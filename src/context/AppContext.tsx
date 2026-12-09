import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BUILTIN_MODELS, BUILTIN_PROVIDERS } from '../data/providers';
import { getAdapterForProvider } from '../services/providers/adapter';
import {
  DEFAULT_SETTINGS,
  loadConversations,
  loadCustomProviders,
  loadDiscoveredModels,
  loadProviderStates,
  loadSettings,
  removeConversation,
  saveConversation,
  saveCustomProviders,
  saveDiscoveredModels,
  saveProviderStates,
  saveSettings,
} from '../services/storage/db';
import {
  AIModel,
  AppSectionId,
  AppSettings,
  Conversation,
  ConversationCategory,
  ProviderDefinition,
  ProviderId,
  ProviderUserState,
} from '../types';

interface AppContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  activeSection: AppSectionId;
  setActiveSection: (sec: AppSectionId) => void;
  providers: ProviderDefinition[];
  providerStates: Record<string, ProviderUserState>;
  updateProviderState: (providerId: ProviderId, patch: Partial<ProviderUserState>) => void;
  deleteProviderKey: (providerId: ProviderId) => void;
  addCustomProvider: (def: Omit<ProviderDefinition, 'id' | 'isCustom'>) => ProviderDefinition;
  removeCustomProvider: (providerId: ProviderId) => void;
  testProviderConnection: (providerId: ProviderId) => Promise<{ ok: boolean; message: string }>;
  fetchProviderModels: (providerId: ProviderId) => Promise<{ ok: boolean; count: number; message?: string }>;
  models: AIModel[];
  proxyConfiguredProviders: string[];
  rateLimitedModelIds: Set<string>;
  markModelRateLimited: (modelId: string) => void;
  clearRateLimited: (modelId?: string) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  activeConversation: Conversation | null;
  setActiveConversationId: (id: string | null) => void;
  createNewConversation: (modelId?: string, category?: ConversationCategory) => Conversation;
  upsertConversation: (conv: Conversation) => Promise<void>;
  deleteConversationById: (id: string) => Promise<void>;
  toggleFavoriteModel: (modelId: string) => void;
  toggleFavoriteCatalog: (catalogId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeSection, setActiveSection] = useState<AppSectionId>('chat');
  const [customProviders, setCustomProviders] = useState<ProviderDefinition[]>(() => loadCustomProviders());
  const [providerStates, setProviderStates] = useState<Record<string, ProviderUserState>>(() => loadProviderStates());
  const [discoveredByProvider, setDiscoveredByProvider] = useState<Record<string, AIModel[]>>(() =>
    loadDiscoveredModels<AIModel>()
  );
  const [proxyConfiguredProviders, setProxyConfiguredProviders] = useState<string[]>([]);
  const [rateLimitedModelIds, setRateLimitedModelIds] = useState<Set<string>>(() => new Set());
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  // Apply RTL/LTR and dark/light theme on documentElement
  useEffect(() => {
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    if (settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [settings.language, settings.theme]);

  // Probe configured Backend Proxy health to discover server-side preconfigured keys
  useEffect(() => {
    const proxy = settings.proxyUrl.trim().replace(/\/+$/, '');
    if (!proxy) {
      setProxyConfiguredProviders([]);
      return;
    }
    let cancelled = false;
    fetch(`${proxy}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.configuredProviders)) {
          setProxyConfiguredProviders(data.configuredProviders);
        }
      })
      .catch(() => {
        if (!cancelled) setProxyConfiguredProviders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.proxyUrl]);

  // Load conversations from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    loadConversations().then((list) => {
      if (!mounted) return;
      if (list.length > 0) {
        setConversations(list);
        setActiveConversationId(list[0].id);
      } else {
        const initial: Conversation = {
          id: `conv-${Date.now()}`,
          title: settings.language === 'ar' ? 'محادثة جديدة' : 'New Conversation',
          category: 'general',
          archived: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          activeModelId: 'pollinations::openai-fast',
          messages: [],
        };
        setConversations([initial]);
        setActiveConversationId(initial.id);
        saveConversation(initial);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const providers = useMemo(() => [...BUILTIN_PROVIDERS, ...customProviders], [customProviders]);

  const updateProviderState = useCallback((providerId: ProviderId, patch: Partial<ProviderUserState>) => {
    setProviderStates((prev) => {
      const existing: ProviderUserState = prev[providerId] || {
        providerId,
        apiKey: '',
        enabled: true,
        status: 'unconfigured',
      };
      const updated = { ...existing, ...patch };
      const next = { ...prev, [providerId]: updated };
      saveProviderStates(next);
      return next;
    });
  }, []);

  const deleteProviderKey = useCallback((providerId: ProviderId) => {
    setProviderStates((prev) => {
      const existing = prev[providerId];
      if (!existing) return prev;
      const next = {
        ...prev,
        [providerId]: {
          ...existing,
          apiKey: '',
          apiKeys: [],
          activeKeyIndex: 0,
          status: 'unconfigured' as const,
          lastError: undefined,
        },
      };
      saveProviderStates(next);
      return next;
    });
  }, []);

  const addCustomProvider = useCallback((def: Omit<ProviderDefinition, 'id' | 'isCustom'>) => {
    const newProvider: ProviderDefinition = {
      ...def,
      id: `custom-${Date.now()}` as ProviderId,
      isCustom: true,
    };
    setCustomProviders((prev) => {
      const next = [...prev, newProvider];
      saveCustomProviders(next);
      return next;
    });
    return newProvider;
  }, []);

  const removeCustomProvider = useCallback((providerId: ProviderId) => {
    setCustomProviders((prev) => {
      const next = prev.filter((p) => p.id !== providerId);
      saveCustomProviders(next);
      return next;
    });
  }, []);

  const testProviderConnection = useCallback(
    async (providerId: ProviderId) => {
      const provider = providers.find((p) => p.id === providerId);
      if (!provider) return { ok: false, message: 'Provider not found' };
      const state = providerStates[providerId];
      updateProviderState(providerId, { status: 'testing', lastError: undefined });
      const adapter = getAdapterForProvider(provider);
      const res = await adapter.testConnection(provider, state, settings);
      updateProviderState(providerId, {
        status: res.ok ? 'connected' : 'error',
        lastTestedAt: new Date().toISOString(),
        lastError: res.ok ? undefined : res.message,
        discoveredModelsCount: res.modelsCount,
      });
      return { ok: res.ok, message: res.message };
    },
    [providers, providerStates, settings, updateProviderState]
  );

  const fetchProviderModels = useCallback(
    async (providerId: ProviderId) => {
      const provider = providers.find((p) => p.id === providerId);
      if (!provider) return { ok: false, count: 0, message: 'Provider not found' };
      const state = providerStates[providerId];
      const adapter = getAdapterForProvider(provider);
      try {
        const fetched = await adapter.fetchModels(provider, state, settings);
        setDiscoveredByProvider((prev) => {
          const next = { ...prev, [providerId]: fetched };
          saveDiscoveredModels(next);
          return next;
        });
        updateProviderState(providerId, {
          status: 'connected',
          discoveredModelsCount: fetched.length,
          lastTestedAt: new Date().toISOString(),
          lastError: undefined,
        });
        return { ok: true, count: fetched.length };
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Failed to fetch models';
        updateProviderState(providerId, { status: 'error', lastError: msg });
        return { ok: false, count: 0, message: msg };
      }
    },
    [providers, providerStates, settings, updateProviderState]
  );

  // Merge builtin models with dynamically discovered models and compute live availability
  const models = useMemo(() => {
    const map = new Map<string, AIModel>();
    for (const m of BUILTIN_MODELS) {
      map.set(m.id, m);
    }
    for (const list of Object.values(discoveredByProvider)) {
      for (const m of list) {
        if (!map.has(m.id)) {
          map.set(m.id, m);
        }
      }
    }

    const proxyActive = Boolean(settings.proxyUrl.trim());
    return Array.from(map.values()).map((model) => {
      const pDef = providers.find((p) => p.id === model.providerId);
      const pState = providerStates[model.providerId];
      let availability = model.availability;

      if (model.providerId === 'demo') {
        availability = settings.demoMode ? 'demo' : 'disabled';
      } else if (pState && !pState.enabled) {
        availability = 'disabled';
      } else if (rateLimitedModelIds.has(model.id)) {
        availability = 'rate_limited';
      } else if (pDef?.authMode === 'local_none') {
        availability = pState?.status === 'connected' ? 'available' : 'unknown';
      } else if (pDef?.authMode === 'optional_key') {
        availability = pDef.corsFriendlyInBrowser || pState?.apiKey || proxyActive ? 'available' : 'unknown';
      } else if (
        pState?.apiKey?.trim() ||
        (pState?.apiKeys && pState.apiKeys.some((k) => k.trim())) ||
        (proxyActive && proxyConfiguredProviders.includes(model.providerId))
      ) {
        availability = 'available';
      } else {
        availability = 'needs_key';
      }

      return { ...model, availability };
    });
  }, [discoveredByProvider, providers, providerStates, proxyConfiguredProviders, rateLimitedModelIds, settings]);

  const markModelRateLimited = useCallback((modelId: string) => {
    setRateLimitedModelIds((prev) => {
      const next = new Set(prev);
      next.add(modelId);
      return next;
    });
  }, []);

  const clearRateLimited = useCallback((modelId?: string) => {
    setRateLimitedModelIds((prev) => {
      if (!modelId) return new Set();
      const next = new Set(prev);
      next.delete(modelId);
      return next;
    });
  }, []);

  const upsertConversation = useCallback(async (conv: Conversation) => {
    const updated = { ...conv, updatedAt: Date.now() };
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      const next = exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    await saveConversation(updated);
  }, []);

  const createNewConversation = useCallback(
    (modelId?: string, category: ConversationCategory = 'general') => {
      const firstAvailable =
        models.find((m) => m.availability === 'available') ||
        models.find((m) => m.availability === 'demo') ||
        models[0];
      const conv: Conversation = {
        id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: settings.language === 'ar' ? 'محادثة جديدة' : settings.language === 'fr' ? 'Nouvelle discussion' : 'New Chat',
        category,
        archived: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        activeModelId: modelId || firstAvailable?.id || 'demo::omniai-demo-flash',
        systemPrompt: settings.defaultSystemPrompt || undefined,
        messages: [],
      };
      setConversations((prev) => [conv, ...prev]);
      setActiveConversationId(conv.id);
      saveConversation(conv);
      return conv;
    },
    [models, settings.defaultSystemPrompt, settings.language]
  );

  const deleteConversationById = useCallback(
    async (id: string) => {
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== id);
        if (activeConversationId === id) {
          setActiveConversationId(filtered[0]?.id || null);
        }
        return filtered;
      });
      await removeConversation(id);
    },
    [activeConversationId]
  );

  const toggleFavoriteModel = useCallback((modelId: string) => {
    setSettings((prev) => {
      const exists = prev.favoriteModelIds.includes(modelId);
      const favoriteModelIds = exists
        ? prev.favoriteModelIds.filter((x) => x !== modelId)
        : [...prev.favoriteModelIds, modelId];
      const next = { ...prev, favoriteModelIds };
      saveSettings(next);
      return next;
    });
  }, []);

  const toggleFavoriteCatalog = useCallback((catalogId: string) => {
    setSettings((prev) => {
      const exists = prev.favoriteCatalogIds.includes(catalogId);
      const favoriteCatalogIds = exists
        ? prev.favoriteCatalogIds.filter((x) => x !== catalogId)
        : [...prev.favoriteCatalogIds, catalogId];
      const next = { ...prev, favoriteCatalogIds };
      saveSettings(next);
      return next;
    });
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const value: AppContextValue = {
    settings,
    updateSettings,
    activeSection,
    setActiveSection,
    providers,
    providerStates,
    updateProviderState,
    deleteProviderKey,
    addCustomProvider,
    removeCustomProvider,
    testProviderConnection,
    fetchProviderModels,
    models,
    proxyConfiguredProviders,
    rateLimitedModelIds,
    markModelRateLimited,
    clearRateLimited,
    conversations,
    activeConversationId,
    activeConversation,
    setActiveConversationId,
    createNewConversation,
    upsertConversation,
    deleteConversationById,
    toggleFavoriteModel,
    toggleFavoriteCatalog,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export { DEFAULT_SETTINGS };
