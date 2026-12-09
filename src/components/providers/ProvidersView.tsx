import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { resolveKeyPool } from '../../services/providers/adapter';
import { maskApiKey } from '../../services/storage/db';
import { PricingBadge } from '../common/Badges';

export function ProvidersView() {
  const {
    settings,
    providers,
    providerStates,
    updateProviderState,
    deleteProviderKey,
    testProviderConnection,
    fetchProviderModels,
    addCustomProvider,
    removeCustomProvider,
    models,
  } = useApp();

  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [poolOpenFor, setPoolOpenFor] = useState<Record<string, boolean>>({});
  const [poolInputFor, setPoolInputFor] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Custom provider form
  const [customName, setCustomName] = useState('');
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [customSiteUrl, setCustomSiteUrl] = useState('');
  const [customLimits, setCustomLimits] = useState('');

  const handleTest = async (providerId: typeof providers[number]['id']) => {
    setTestingId(providerId);
    await testProviderConnection(providerId);
    setTestingId(null);
  };

  const handleFetchModels = async (providerId: typeof providers[number]['id']) => {
    setFetchingId(providerId);
    await fetchProviderModels(providerId);
    setFetchingId(null);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customBaseUrl.trim()) return;
    addCustomProvider({
      name: customName.trim(),
      nameAr: customName.trim(),
      protocol: 'openai-compatible',
      baseUrl: customBaseUrl.trim(),
      officialUrl: customSiteUrl.trim() || customBaseUrl.trim(),
      apiKeyUrl: customSiteUrl.trim() || customBaseUrl.trim(),
      descriptionAr: 'مزود متوافق مع OpenAI أضافه المستخدم.',
      descriptionEn: 'User-added OpenAI-compatible provider.',
      descriptionFr: 'Fournisseur compatible OpenAI ajouté par l’utilisateur.',
      pricingTier: 'free_limited',
      knownLimits: customLimits.trim() || '',
      noCardVerified: null,
      noPhoneVerified: null,
      authMode: 'api_key',
      corsFriendlyInBrowser: true,
    });
    setCustomName('');
    setCustomBaseUrl('');
    setCustomSiteUrl('');
    setCustomLimits('');
    setShowAddForm(false);
  };

  const isDark = settings.theme === 'dark';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 overflow-y-auto h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t(settings.language, 'nav_providers')}</h1>
          <p className="text-xs opacity-75 mt-1">
            {settings.language === 'ar'
              ? 'أضف مفاتيحك الخاصة (BYOK) محلياً أو استخدم خادم Proxy. لا يتم إرسال أي مفتاح لأي طرف ثالث دون موافقتك.'
              : 'Configure official provider adapters with BYOK local storage or your optional Cloudflare Worker Proxy.'}
          </p>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span>{t(settings.language, 'addCustomProvider')}</span>
        </button>
      </div>

      {/* Add Custom Provider Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustom}
          className={`rounded-2xl border p-4 space-y-3 ${
            isDark ? 'bg-slate-900 border-indigo-500/40' : 'bg-white border-indigo-300'
          }`}
        >
          <div className="text-sm font-bold">{t(settings.language, 'addCustomProvider')}</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Provider Name (e.g. DeepSeek, Cerebras, 9Router)"
              className="px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            />
            <input
              required
              type="url"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="OpenAI-Compatible Base URL (e.g. https://api.deepseek.com/v1)"
              className="px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            />
            <input
              type="url"
              value={customSiteUrl}
              onChange={(e) => setCustomSiteUrl(e.target.value)}
              placeholder="Official Website / Docs URL (optional)"
              className="px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            />
            <input
              value={customLimits}
              onChange={(e) => setCustomLimits(e.target.value)}
              placeholder="Known Limits (optional)"
              className="px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-700/40 text-xs"
            >
              {t(settings.language, 'cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              {t(settings.language, 'save')}
            </button>
          </div>
        </form>
      )}

      {/* Provider Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {providers.map((p) => {
          const st = providerStates[p.id] || {
            providerId: p.id,
            apiKey: '',
            enabled: true,
            status: 'unconfigured',
          };
          const revealed = Boolean(revealedKeys[p.id]);
          const providerModels = models.filter((m) => m.providerId === p.id);
          const desc =
            settings.language === 'ar'
              ? p.descriptionAr
              : settings.language === 'fr'
                ? p.descriptionFr
                : p.descriptionEn;

          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 space-y-3 ${
                !st.enabled ? 'opacity-65' : ''
              } ${isDark ? 'bg-slate-900/75 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}
            >
              {/* Top Row */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-bold text-sm">{settings.language === 'ar' ? p.nameAr : p.name}</h2>
                    <PricingBadge tier={p.pricingTier} />
                  </div>
                  <div className="text-[11px] opacity-60 font-mono mt-0.5">{p.baseUrl}</div>
                </div>

                <div className="flex items-center gap-2">
                  {p.id !== 'demo' && (
                    <button
                      onClick={() => updateProviderState(p.id, { enabled: !st.enabled })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        st.enabled
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-slate-700/30 border-slate-600 text-slate-400'
                      }`}
                    >
                      {st.enabled ? t(settings.language, 'enabled') : t(settings.language, 'disabled')}
                    </button>
                  )}
                  {p.isCustom && (
                    <button
                      onClick={() => removeCustomProvider(p.id)}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                      title={t(settings.language, 'delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs opacity-80 leading-relaxed">{desc}</p>

              {/* CORS Notice if applicable */}
              {p.corsNote && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{p.corsNote}</span>
                </div>
              )}

              {/* Limits & Official Links */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
                <span>
                  {t(settings.language, 'usageLimit')}:{' '}
                  <strong>{p.knownLimits || t(settings.language, 'unknown')}</strong>
                </span>

                <div className="flex items-center gap-3">
                  <a
                    href={p.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-400 hover:underline"
                  >
                    <span>{t(settings.language, 'officialSite')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {p.apiKeyUrl && (
                    <a
                      href={p.apiKeyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                    >
                      <span>{t(settings.language, 'getApiKey')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* API Key Input */}
              {(p.authMode === 'api_key' || p.authMode === 'optional_key') && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-3.5 h-3.5 absolute top-2.5 start-3 opacity-50" />
                      <input
                        type={revealed ? 'text' : 'password'}
                        value={st.apiKey}
                        onChange={(e) =>
                          updateProviderState(p.id, {
                            apiKey: e.target.value,
                            status: e.target.value.trim() ? st.status : 'unconfigured',
                          })
                        }
                        placeholder={t(settings.language, 'apiKeyPlaceholder')}
                        autoComplete="off"
                        className="w-full ps-8 pe-9 py-2 rounded-xl border border-slate-700/40 bg-transparent text-xs font-mono focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setRevealedKeys((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                        className="absolute top-2 end-2.5 opacity-60 hover:opacity-100"
                      >
                        {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {st.apiKey && (
                      <button
                        type="button"
                        onClick={() => deleteProviderKey(p.id)}
                        className="p-2 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/15"
                        title={t(settings.language, 'delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {st.apiKey && !revealed && (
                    <div className="text-[10px] opacity-55 font-mono">Saved locally: {maskApiKey(st.apiKey)}</div>
                  )}

                  {/* Multi-Key Rotation Pool */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPoolOpenFor((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                        className="inline-flex items-center gap-1.5 text-indigo-400 hover:underline"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          {settings.language === 'ar'
                            ? `مجمع المفاتيح المتعددة (${resolveKeyPool(st).length} مفتاح — تدوير تلقائي عند 429)`
                            : `Multi-Key Pool (${resolveKeyPool(st).length} keys — auto-rotate on 429)`}
                        </span>
                      </button>
                    </div>

                    {poolOpenFor[p.id] && (
                      <div className="mt-2 p-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-2">
                        <p className="text-[10px] opacity-75">
                          {settings.language === 'ar'
                            ? 'الصق مفاتيح متعددة (مفتاح في كل سطر أو مفصولة بفاصلة). تُحفظ محلياً في المتصفح فقط ويدور النظام بينها تلقائياً عند حدوث 429.'
                            : 'Paste multiple keys (one per line or comma-separated). Stored locally in your browser only and auto-rotated on 429.'}
                        </p>
                        <textarea
                          rows={3}
                          value={poolInputFor[p.id] ?? ''}
                          onChange={(e) => setPoolInputFor((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="mstrl_...&#10;mstrl_..."
                          className="w-full p-2 rounded-lg border border-slate-700/40 bg-transparent text-[11px] font-mono focus:outline-none focus:border-indigo-500"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const raw = poolInputFor[p.id] || '';
                              const parsed = raw
                                .split(/[\n,\s]+/)
                                .map((s) => s.trim())
                                .filter(Boolean);
                              if (parsed.length === 0) return;
                              const merged = Array.from(new Set([...resolveKeyPool(st), ...parsed]));
                              updateProviderState(p.id, {
                                apiKey: st.apiKey || merged[0],
                                apiKeys: merged,
                                status: st.status === 'unconfigured' ? 'unconfigured' : st.status,
                              });
                              setPoolInputFor((prev) => ({ ...prev, [p.id]: '' }));
                            }}
                            className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold"
                          >
                            {settings.language === 'ar' ? 'إضافة إلى المجمع' : 'Add to Pool'}
                          </button>

                          {resolveKeyPool(st).length > 0 && (
                            <span className="text-[10px] opacity-70 font-mono">
                              {resolveKeyPool(st)
                                .slice(0, 3)
                                .map((k) => maskApiKey(k))
                                .join(' · ')}
                              {resolveKeyPool(st).length > 3 ? ` (+${resolveKeyPool(st).length - 3})` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Local URL Override for Ollama/LM Studio */}
              {p.authMode === 'local_none' && (
                <input
                  type="url"
                  value={st.customBaseUrl ?? p.baseUrl}
                  onChange={(e) => updateProviderState(p.id, { customBaseUrl: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-700/40 bg-transparent text-xs font-mono"
                />
              )}

              {/* Actions: Test + Fetch Models + Connection Status */}
              {p.id !== 'demo' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTest(p.id)}
                      disabled={testingId === p.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-medium"
                    >
                      <Wifi className={`w-3.5 h-3.5 ${testingId === p.id ? 'animate-pulse' : ''}`} />
                      <span>{t(settings.language, 'testConnection')}</span>
                    </button>

                    <button
                      onClick={() => handleFetchModels(p.id)}
                      disabled={fetchingId === p.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700/40 hover:bg-slate-800/40 text-xs"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${fetchingId === p.id ? 'animate-spin' : ''}`} />
                      <span>{t(settings.language, 'fetchModels')}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    {st.status === 'connected' && (
                      <span className="flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t(settings.language, 'connected')}</span>
                      </span>
                    )}
                    {st.status === 'error' && (
                      <span className="flex items-center gap-1 text-rose-400">
                        <AlertCircle className="w-4 h-4" />
                        <span>{t(settings.language, 'error')}</span>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {st.lastError && (
                <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-400 break-words">
                  {st.lastError}
                </div>
              )}

              {/* Available Models Summary */}
              <div className="pt-2 border-t border-slate-800/30">
                <div className="text-[11px] opacity-70 mb-1.5">
                  {settings.language === 'ar' ? 'النماذج المتوفرة:' : 'Known / Discovered Models:'} ({providerModels.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {providerModels.slice(0, 8).map((m) => (
                    <span
                      key={m.id}
                      className="px-2 py-0.5 rounded-lg bg-slate-800/50 text-[10px] border border-slate-700/40"
                    >
                      {m.name}
                    </span>
                  ))}
                  {providerModels.length > 8 && (
                    <span className="px-2 py-0.5 text-[10px] opacity-60">+{providerModels.length - 8} more</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
