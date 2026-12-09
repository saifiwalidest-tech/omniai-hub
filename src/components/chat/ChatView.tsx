import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  Image as ImageIcon,
  KeyRound,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { classifyApiError } from '../../services/errors/errorClassifier';
import { rankFallbackModels } from '../../services/fallback/smartFallback';
import { getAdapterForProvider } from '../../services/providers/adapter';
import { exportConversationAsJson, exportConversationAsMarkdown } from '../../services/storage/db';
import { AIModel, ChatAttachment, ChatMessage, ClassifiedError, Conversation } from '../../types';
import { AvailabilityBadge } from '../common/Badges';
import { BrandLogo } from '../common/BrandLogo';
import { MarkdownRenderer } from '../common/MarkdownRenderer';
import { ModelSelectorDropdown } from './ModelSelectorDropdown';

function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ChatView() {
  const {
    settings,
    providers,
    providerStates,
    updateProviderState,
    proxyConfiguredProviders,
    models,
    rateLimitedModelIds,
    markModelRateLimited,
    conversations,
    activeConversation,
    setActiveConversationId,
    createNewConversation,
    upsertConversation,
    deleteConversationById,
    setActiveSection,
  } = useApp();

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [historySearch, setHistorySearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quickKeyInput, setQuickKeyInput] = useState('');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [lastErrorState, setLastErrorState] = useState<{
    error: ClassifiedError;
    failedModel: AIModel;
    userPromptMessages: ChatMessage[];
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeModel = useMemo(
    () => models.find((m) => m.id === activeConversation?.activeModelId) || models[0],
    [activeConversation?.activeModelId, models]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, streamingContent]);

  const filteredConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (!showArchived && c.archived) return false;
      if (showArchived && !c.archived) return false;
      if (q) {
        const hay = `${c.title} ${c.messages.map((m) => m.content).join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [conversations, historySearch, showArchived]);

  const fallbackCandidates = useMemo(() => {
    if (!lastErrorState || !activeConversation) return [];
    return rankFallbackModels(
      lastErrorState.failedModel.id,
      models,
      lastErrorState.userPromptMessages,
      rateLimitedModelIds,
      settings.demoMode
    );
  }, [activeConversation, lastErrorState, models, rateLimitedModelIds, settings.demoMode]);

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const next: ChatAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/')) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        next.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          size: file.size,
          kind: 'image',
          dataUrl,
        });
      } else {
        const textContent = await file.text().catch(() => '');
        next.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'text',
          textContent: textContent.slice(0, 50_000),
        });
      }
    }
    setAttachments((prev) => [...prev, ...next]);
    e.target.value = '';
  };

  const executeCompletion = async (
    conv: Conversation,
    targetModel: AIModel,
    messagesToSend: ChatMessage[],
    fallbackFromName?: string
  ) => {
    const provider = providers.find((p) => p.id === targetModel.providerId);
    if (!provider) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsSending(true);
    setStreamingContent('');
    setLastErrorState(null);

    try {
      const adapter = getAdapterForProvider(provider);
      const response = await adapter.sendChat({
        provider,
        providerState: providerStates[provider.id],
        model: targetModel,
        messages: messagesToSend,
        systemPrompt: conv.systemPrompt || settings.defaultSystemPrompt,
        settings,
        signal: controller.signal,
        onToken: (partial) => setStreamingContent(partial),
      });

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: response.text || '(Empty response)',
        createdAt: Date.now(),
        modelId: targetModel.id,
        modelName: targetModel.name,
        providerId: targetModel.providerId,
        providerName: targetModel.providerName,
        latencyMs: response.latencyMs,
        isDemo: response.isDemo,
        fallbackFromModel: fallbackFromName,
      };

      await upsertConversation({
        ...conv,
        activeModelId: targetModel.id,
        messages: [...messagesToSend, assistantMsg],
      });
      setStreamingContent('');
    } catch (err: unknown) {
      const httpStatus = (err as { httpStatus?: number })?.httpStatus;
      const classified =
        (err as { classified?: ClassifiedError })?.classified ||
        classifyApiError(err, httpStatus, provider.name);

      if (classified.category === 'aborted') {
        if (streamingContent.trim()) {
          const partialMsg: ChatMessage = {
            id: `msg-${Date.now()}-partial`,
            role: 'assistant',
            content: streamingContent,
            createdAt: Date.now(),
            modelId: targetModel.id,
            modelName: targetModel.name,
            providerId: targetModel.providerId,
            providerName: targetModel.providerName,
          };
          await upsertConversation({ ...conv, messages: [...messagesToSend, partialMsg] });
        }
        setStreamingContent('');
        setIsSending(false);
        return;
      }

      if (classified.category === 'rate_limit_temporary' || classified.category === 'daily_quota_exhausted') {
        markModelRateLimited(targetModel.id);
      }

      const nextRateLimited = new Set(rateLimitedModelIds);
      if (classified.category === 'rate_limit_temporary' || classified.category === 'daily_quota_exhausted') {
        nextRateLimited.add(targetModel.id);
      }

      // Check Smart Fallback eligibility (NEVER auto-switch on auth_error or insufficient_credits!)
      const candidates = rankFallbackModels(
        targetModel.id,
        models,
        messagesToSend,
        nextRateLimited,
        settings.demoMode
      );

      if (
        settings.smartFallback &&
        classified.allowAutoFallback &&
        candidates.length > 0 &&
        !fallbackFromName // prevent recursive fallback chains
      ) {
        const bestAlt = candidates[0].model;
        setFallbackNotice(
          settings.language === 'ar'
            ? `تم رصد (${classified.titleAr}) في ${targetModel.name}. انتقلت المحادثة تلقائياً إلى ${bestAlt.name} (${bestAlt.providerName}) مع الحفاظ على السياق.`
            : `Detected (${classified.titleEn}) on ${targetModel.name}. Smart Fallback switched to ${bestAlt.name} (${bestAlt.providerName}) with full context preserved.`
        );
        await executeCompletion(
          { ...conv, activeModelId: bestAlt.id },
          bestAlt,
          messagesToSend,
          targetModel.name
        );
        return;
      }

      setLastErrorState({
        error: classified,
        failedModel: targetModel,
        userPromptMessages: messagesToSend,
      });
      if (classified.shouldOfferFallback && candidates.length > 0) {
        setDropdownOpen(true);
      }
    } finally {
      setIsSending(false);
      abortRef.current = null;
    }
  };

  const handleSend = async () => {
    if (isSending) return;
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;

    let conv = activeConversation;
    if (!conv) {
      conv = createNewConversation(activeModel?.id);
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
      attachments: attachments.length > 0 ? attachments : undefined,
    };

    const nextTitle =
      conv.messages.length === 0 && trimmed
        ? trimmed.slice(0, 42) + (trimmed.length > 42 ? '…' : '')
        : conv.title;

    const updatedConv: Conversation = {
      ...conv,
      title: nextTitle,
      messages: [...conv.messages, userMsg],
    };

    setInput('');
    setAttachments([]);
    setFallbackNotice(null);
    await upsertConversation(updatedConv);
    await executeCompletion(updatedConv, activeModel, updatedConv.messages);
  };

  const handleModelSwitch = async (newModel: AIModel) => {
    if (!activeConversation) return;
    await upsertConversation({ ...activeConversation, activeModelId: newModel.id });
    if (lastErrorState) {
      await executeCompletion(
        { ...activeConversation, activeModelId: newModel.id },
        newModel,
        lastErrorState.userPromptMessages,
        lastErrorState.failedModel.name
      );
    }
  };

  const handleRegenerate = async () => {
    if (!activeConversation || isSending) return;
    const msgs = [...activeConversation.messages];
    if (msgs[msgs.length - 1]?.role === 'assistant') {
      msgs.pop();
    }
    if (msgs.length === 0) return;
    await upsertConversation({ ...activeConversation, messages: msgs });
    await executeCompletion({ ...activeConversation, messages: msgs }, activeModel, msgs);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const isDark = settings.theme === 'dark';

  return (
    <div className="flex h-full overflow-hidden">
      {/* Conversations History Panel */}
      {historyOpen && (
        <div
          className={`w-68 shrink-0 border-e flex flex-col ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
          } hidden md:flex`}
        >
          <div className="p-3 space-y-2 border-b border-slate-800/30">
            <button
              onClick={() => createNewConversation(activeModel?.id)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-sm"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{t(settings.language, 'newChat')}</span>
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute top-2.5 start-2.5 opacity-50" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t(settings.language, 'search')}
                className="w-full ps-8 pe-2.5 py-1.5 text-xs rounded-lg border border-slate-700/30 bg-transparent focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`px-2 py-0.5 rounded ${showArchived ? 'bg-indigo-500/20 text-indigo-400' : 'opacity-70'}`}
              >
                {showArchived
                  ? settings.language === 'ar'
                    ? 'المؤرشفة'
                    : 'Archived'
                  : settings.language === 'ar'
                    ? 'النشطة'
                    : 'Active'}
              </button>
              <span className="opacity-50">{filteredConversations.length}</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredConversations.map((c) => {
              const isActive = c.id === activeConversation?.id;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setActiveConversationId(c.id);
                    setLastErrorState(null);
                  }}
                  className={`group rounded-xl px-2.5 py-2 cursor-pointer text-xs transition ${
                    isActive
                      ? 'bg-indigo-500/15 border border-indigo-500/30'
                      : 'hover:bg-slate-800/30 border border-transparent'
                  }`}
                >
                  {editingTitleId === c.id ? (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        value={editingTitleValue}
                        onChange={(e) => setEditingTitleValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            upsertConversation({ ...c, title: editingTitleValue || c.title });
                            setEditingTitleId(null);
                          }
                        }}
                        autoFocus
                        className="w-full px-1.5 py-0.5 rounded bg-slate-950 border border-indigo-500 text-xs"
                      />
                      <button
                        onClick={() => {
                          upsertConversation({ ...c, title: editingTitleValue || c.title });
                          setEditingTitleId(null);
                        }}
                        className="p-1 text-emerald-400"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium">{c.title}</span>
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTitleId(c.id);
                            setEditingTitleValue(c.title);
                          }}
                          className="p-1 rounded hover:bg-slate-700/40"
                          title={t(settings.language, 'rename')}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            upsertConversation({ ...c, archived: !c.archived });
                          }}
                          className="p-1 rounded hover:bg-slate-700/40"
                          title={t(settings.language, c.archived ? 'unarchive' : 'archive')}
                        >
                          <Archive className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteConversationById(c.id);
                          }}
                          className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                          title={t(settings.language, 'delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="text-[10px] opacity-55 mt-0.5 truncate">
                    {c.messages.length} msgs • {c.activeModelId.split('::')[1] || c.activeModelId}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Chat Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Chat Bar */}
        <div className="h-12 px-3 border-b border-slate-800/30 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setHistoryOpen(!historyOpen)}
              className="hidden md:flex p-1.5 rounded-lg hover:bg-slate-800/30"
              title="Toggle Conversations"
            >
              {historyOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            <button
              onClick={() => createNewConversation(activeModel?.id)}
              className="md:hidden flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 text-white text-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
            </button>
            <div className="truncate text-xs font-semibold">{activeConversation?.title || t(settings.language, 'nav_chat')}</div>
            {activeModel && <AvailabilityBadge status={activeModel.availability} />}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
                settings.smartFallback
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-slate-700/40 opacity-70'
              }`}
            >
              <ArrowRightLeft className="w-3 h-3" />
              {settings.smartFallback ? t(settings.language, 'smartFallbackOn') : t(settings.language, 'smartFallbackOff')}
            </span>

            {activeConversation && (
              <>
                <button
                  onClick={() =>
                    downloadText(
                      `${activeConversation.title.slice(0, 24)}.md`,
                      exportConversationAsMarkdown(activeConversation),
                      'text/markdown'
                    )
                  }
                  className="p-1.5 rounded-lg border border-slate-700/30 hover:bg-slate-800/30"
                  title={t(settings.language, 'exportMd')}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    downloadText(
                      `${activeConversation.title.slice(0, 24)}.json`,
                      exportConversationAsJson(activeConversation),
                      'application/json'
                    )
                  }
                  className="px-2 py-1 rounded-lg border border-slate-700/30 hover:bg-slate-800/30 text-[10px]"
                  title={t(settings.language, 'exportJson')}
                >
                  JSON
                </button>
              </>
            )}
          </div>
        </div>

        {/* Smart Fallback Active Notice */}
        {fallbackNotice && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>{fallbackNotice}</span>
            </div>
            <button onClick={() => setFallbackNotice(null)} className="p-1 opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-4">
              <BrandLogo size={56} className="rounded-2xl shadow-lg shadow-indigo-500/20" />
              <div>
                <h2 className="text-xl font-bold">OmniAI Hub</h2>
                <div className="text-[11px] opacity-60 mt-0.5">© 2026 saifistudio</div>
              </div>
              <p className="text-xs sm:text-sm opacity-75 leading-relaxed">
                {settings.language === 'ar'
                  ? 'تحدث مع مختلف نماذج الذكاء الاصطناعي المجانية من مكان واحد، وانتقل بسلاسة إلى نموذج بديل عند انتهاء الحصة دون فقدان سياق محادثتك.'
                  : settings.language === 'fr'
                    ? 'Discutez avec plusieurs modèles IA gratuits au même endroit et basculez automatiquement si un quota est atteint.'
                    : 'Chat with multiple free AI models from one workspace and seamlessly switch to fallback models on quota limits without losing context.'}
              </p>

              <div className="flex flex-wrap justify-center gap-2">
                <button
                  onClick={() => setActiveSection('providers')}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                >
                  {t(settings.language, 'nav_providers')}
                </button>
                <button
                  onClick={() => setInput('/simulate-429')}
                  className="px-3.5 py-2 rounded-xl border border-slate-700/50 hover:bg-slate-800/40 text-xs"
                >
                  {settings.language === 'ar' ? 'اختبار الانتقال الذكي (/simulate-429)' : 'Test Smart Fallback (/simulate-429)'}
                </button>
              </div>
            </div>
          ) : (
            activeConversation.messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === activeConversation.messages.length - 1;
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 border ${
                      isUser
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-100'
                          : 'bg-white border-slate-200 text-slate-900 shadow-xs'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-700/20 text-[11px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-indigo-400">
                            {msg.modelName || msg.modelId}
                          </span>
                          {msg.providerName && <span className="opacity-60">• {msg.providerName}</span>}
                          {msg.latencyMs !== undefined && <span className="opacity-50">({msg.latencyMs}ms)</span>}
                          {msg.fallbackFromModel && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px]">
                              Fallback from {msg.fallbackFromModel}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {msg.isDemo && (
                      <div className="mb-2 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-medium">
                        {t(settings.language, 'demoBadge')}
                      </div>
                    )}

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-2">
                        {msg.attachments.map((att) =>
                          att.kind === 'image' && att.dataUrl ? (
                            <img
                              key={att.id}
                              src={att.dataUrl}
                              alt={att.name}
                              className="max-h-44 rounded-xl border border-white/20 object-contain"
                            />
                          ) : (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/20 text-[11px]"
                            >
                              <FileText className="w-3 h-3" /> {att.name}
                            </span>
                          )
                        )}
                      </div>
                    )}

                    {isUser ? (
                      <div className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}

                    {!isUser && (
                      <div className="mt-2 pt-2 border-t border-slate-700/20 flex items-center gap-2 text-[11px] opacity-70">
                        <button
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="flex items-center gap-1 hover:text-indigo-400"
                        >
                          {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === msg.id ? t(settings.language, 'copied') : t(settings.language, 'copy')}</span>
                        </button>
                        {isLastAssistant && (
                          <button onClick={handleRegenerate} className="flex items-center gap-1 hover:text-indigo-400">
                            <RefreshCw className="w-3 h-3" />
                            <span>{t(settings.language, 'regenerate')}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Streaming Live Bubble */}
          {isSending && (
            <div className="flex items-start">
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 border ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-indigo-400 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                  <span>{activeModel?.name}</span>
                </div>
                {streamingContent ? (
                  <MarkdownRenderer content={streamingContent} />
                ) : (
                  <div className="text-xs opacity-60 animate-pulse">
                    {settings.language === 'ar' ? 'جاري التوليد...' : 'Generating...'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Classified Error + Fallback Recovery Panel */}
          {lastErrorState && (
            <div className="p-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-rose-400">
                    {settings.language === 'ar'
                      ? lastErrorState.error.titleAr
                      : settings.language === 'fr'
                        ? lastErrorState.error.titleFr
                        : lastErrorState.error.titleEn}
                  </div>
                  <p className="opacity-90">
                    {settings.language === 'ar'
                      ? lastErrorState.error.adviceAr
                      : settings.language === 'fr'
                        ? lastErrorState.error.adviceFr
                        : lastErrorState.error.adviceEn}
                  </p>
                  <div className="text-[10px] opacity-60 font-mono break-all">
                    {lastErrorState.error.rawMessage}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() =>
                    activeConversation &&
                    executeCompletion(activeConversation, lastErrorState.failedModel, lastErrorState.userPromptMessages)
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t(settings.language, 'retry')}</span>
                </button>

                {fallbackCandidates.slice(0, 3).map((cand) => (
                  <button
                    key={cand.model.id}
                    onClick={() => handleModelSwitch(cand.model)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>
                      {cand.model.name} ({cand.model.providerName})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Composer Area */}
        <div className="p-3 border-t border-slate-800/30 space-y-2">
          {/* Inline Quick Key Bar when active model needs a key (or user wants to override with their own key) */}
          {activeModel && activeModel.availability === 'needs_key' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  {settings.language === 'ar'
                    ? `نموذج ${activeModel.name} يحتاج مفتاح API — أدخل مفتاحك الشخصي هنا أو اختر Pollinations المجاني بدون مفتاح:`
                    : `${activeModel.name} requires an API key — paste your personal key here or switch to Zero-Key Pollinations:`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="password"
                  value={quickKeyInput}
                  onChange={(e) => setQuickKeyInput(e.target.value)}
                  placeholder="API Key (sk-..., gsk_..., AIza..., mstrl_...)"
                  className="flex-1 sm:w-52 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-slate-950/60 text-xs font-mono focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const keys = quickKeyInput
                      .split(/[\n,\s]+/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (keys.length === 0) return;
                    updateProviderState(activeModel.providerId, {
                      apiKey: keys[0],
                      apiKeys: keys,
                      enabled: true,
                    });
                    setQuickKeyInput('');
                  }}
                  className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px]"
                >
                  {settings.language === 'ar' ? 'تفعيل' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const zeroKey = models.find((m) => m.id === 'pollinations::openai-fast');
                    if (zeroKey) handleModelSwitch(zeroKey);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-600/50 hover:bg-slate-800/40 text-[11px]"
                >
                  Zero-Key
                </button>
              </div>
            </div>
          )}

          {activeModel && activeModel.availability === 'available' && (
            <div className="flex items-center justify-between px-1 text-[10px] opacity-65">
              <span>
                {providerStates[activeModel.providerId]?.apiKey?.trim() ||
                (providerStates[activeModel.providerId]?.apiKeys?.length ?? 0) > 0
                  ? settings.language === 'ar'
                    ? '🔑 يعمل بمفتاحك الشخصي (BYOK)'
                    : '🔑 Using your personal API key (BYOK)'
                  : proxyConfiguredProviders.includes(activeModel.providerId)
                    ? settings.language === 'ar'
                      ? '☁️ يعمل بمفتاح المنصة عبر الخادم الآمن (ويمكنك وضع مفتاحك في المزودين)'
                      : '☁️ Using Platform Proxy key (you can override with your own key in Providers)'
                    : settings.language === 'ar'
                      ? '⚡ جاهز مباشرة بدون مفتاح API (ويمكنك إضافة مفتاحك في المزودين)'
                      : '⚡ Ready without API key (optional personal key supported)'}
              </span>
            </div>
          )}

          <div
            className={`rounded-2xl border p-2.5 space-y-2 ${
              isDark ? 'bg-slate-900 border-slate-700/70' : 'bg-white border-slate-300 shadow-xs'
            }`}
          >
            {/* Pending Attachments */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-xs"
                  >
                    {att.kind === 'image' ? <ImageIcon className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                    <span className="max-w-[140px] truncate">{att.name}</span>
                    <button
                      onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                      className="hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                settings.language === 'ar'
                  ? 'اكتب رسالتك هنا... (Shift+Enter لسطر جديد)'
                  : settings.language === 'fr'
                    ? 'Écrivez votre message ici... (Shift+Entrée pour nouvelle ligne)'
                    : 'Write your message here... (Shift+Enter for new line)'
              }
              className="w-full resize-none bg-transparent text-sm px-1.5 py-1 focus:outline-none max-h-60"
            />

            {/* Composer Footer: Attachments + Model Selector Dropdown + Send/Stop */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/20">
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={activeModel?.supportsImages ? 'image/*,.txt,.md,.json,.csv,.py,.ts,.js' : '.txt,.md,.json,.csv,.py,.ts,.js'}
                  onChange={handleAttachFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-700/40 hover:bg-indigo-500/10 text-xs"
                  title={
                    activeModel?.supportsImages
                      ? 'Attach images or text files'
                      : 'Attach text/code files (active model does not support images)'
                  }
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {activeModel?.supportsImages
                      ? settings.language === 'ar'
                        ? 'صور وملفات'
                        : 'Files & Images'
                      : settings.language === 'ar'
                        ? 'ملفات نصية'
                        : 'Text Files'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 ms-auto">
                <ModelSelectorDropdown
                  selectedModelId={activeModel?.id || ''}
                  onSelect={handleModelSwitch}
                  isOpen={dropdownOpen}
                  setIsOpen={setDropdownOpen}
                  fallbackCandidates={fallbackCandidates}
                />

                {isSending ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{t(settings.language, 'stop')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={!input.trim() && attachments.length === 0}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t(settings.language, 'send')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
