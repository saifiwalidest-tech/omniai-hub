import { AppSettings, Conversation, ProviderDefinition, ProviderUserState } from '../../types';

const DB_NAME = 'omniai_hub_db';
const DB_VERSION = 1;
const STORE_CONVERSATIONS = 'conversations';

const SETTINGS_KEY = 'omniai_hub_settings_v1';
const PROVIDER_STATES_KEY = 'omniai_hub_provider_states_v1';
const CUSTOM_PROVIDERS_KEY = 'omniai_hub_custom_providers_v1';
const DISCOVERED_MODELS_KEY = 'omniai_hub_discovered_models_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'ar',
  theme: 'dark',
  smartFallback: true,
  demoMode: true,
  streamResponses: true,
  proxyUrl: import.meta.env.VITE_PROXY_URL || '',
  useProxyForCorsProviders: false,
  useProxyForAllProviders: false,
  favoriteModelIds: [
    'google-gemini::gemini-2.5-flash',
    'groq::llama-3.3-70b-versatile',
    'openrouter::openrouter/free',
  ],
  favoriteCatalogIds: [],
  defaultSystemPrompt: '',
};

let memoryConversations: Conversation[] = [];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const store = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadConversations(): Promise<Conversation[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as Conversation[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [...memoryConversations].sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function saveConversation(conversation: Conversation): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.put(conversation);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    const idx = memoryConversations.findIndex((c) => c.id === conversation.id);
    if (idx >= 0) memoryConversations[idx] = conversation;
    else memoryConversations.unshift(conversation);
  }
}

export async function removeConversation(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    memoryConversations = memoryConversations.filter((c) => c.id !== id);
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function loadProviderStates(): Record<string, ProviderUserState> {
  try {
    const raw = localStorage.getItem(PROVIDER_STATES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveProviderStates(states: Record<string, ProviderUserState>): void {
  try {
    localStorage.setItem(PROVIDER_STATES_KEY, JSON.stringify(states));
  } catch {
    // Ignore quota errors
  }
}

export function loadCustomProviders(): ProviderDefinition[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROVIDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomProviders(list: ProviderDefinition[]): void {
  try {
    localStorage.setItem(CUSTOM_PROVIDERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function loadDiscoveredModels<T>(): Record<string, T[]> {
  try {
    const raw = localStorage.getItem(DISCOVERED_MODELS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveDiscoveredModels<T>(data: Record<string, T[]>): void {
  try {
    localStorage.setItem(DISCOVERED_MODELS_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

export function exportConversationAsMarkdown(conv: Conversation): string {
  const lines: string[] = [
    `# ${conv.title}`,
    '',
    `- **Category:** ${conv.category}`,
    `- **Active Model:** ${conv.activeModelId}`,
    `- **Updated:** ${new Date(conv.updatedAt).toISOString()}`,
    '',
    '---',
    '',
  ];
  for (const msg of conv.messages) {
    const roleLabel =
      msg.role === 'user'
        ? 'User'
        : `Assistant (${msg.modelName || msg.modelId || 'Unknown'}${msg.isDemo ? ' [DEMO]' : ''})`;
    lines.push(`### ${roleLabel}`);
    lines.push('');
    lines.push(msg.content);
    lines.push('');
  }
  return lines.join('\n');
}

export function exportConversationAsJson(conv: Conversation): string {
  return JSON.stringify(conv, null, 2);
}
