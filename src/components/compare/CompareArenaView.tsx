import { useState } from 'react';
import { Clock, Play, Scale } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { classifyApiError } from '../../services/errors/errorClassifier';
import { getAdapterForProvider } from '../../services/providers/adapter';
import { ChatMessage } from '../../types';
import { AvailabilityBadge, PricingBadge } from '../common/Badges';
import { MarkdownRenderer } from '../common/MarkdownRenderer';

interface ArenaResult {
  modelId: string;
  status: 'idle' | 'loading' | 'done' | 'error';
  text: string;
  latencyMs?: number;
  errorMsg?: string;
  isDemo?: boolean;
}

export function CompareArenaView() {
  const { settings, models, providers, providerStates } = useApp();
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const ready = models.filter((m) => m.availability === 'available' || m.availability === 'demo');
    return ready.slice(0, 2).map((m) => m.id);
  });
  const [prompt, setPrompt] = useState('');
  const [concurrent, setConcurrent] = useState(true);
  const [results, setResults] = useState<Record<string, ArenaResult>>({});
  const [running, setRunning] = useState(false);

  const toggleModel = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const runSingle = async (modelId: string, userMessages: ChatMessage[]) => {
    const model = models.find((m) => m.id === modelId);
    const provider = model ? providers.find((p) => p.id === model.providerId) : undefined;
    if (!model || !provider) return;

    setResults((prev) => ({
      ...prev,
      [modelId]: { modelId, status: 'loading', text: '' },
    }));

    try {
      const adapter = getAdapterForProvider(provider);
      const res = await adapter.sendChat({
        provider,
        providerState: providerStates[provider.id],
        model,
        messages: userMessages,
        settings,
        onToken: (partial) => {
          setResults((prev) => ({
            ...prev,
            [modelId]: { modelId, status: 'loading', text: partial },
          }));
        },
      });
      setResults((prev) => ({
        ...prev,
        [modelId]: {
          modelId,
          status: 'done',
          text: res.text,
          latencyMs: res.latencyMs,
          isDemo: res.isDemo,
        },
      }));
    } catch (e: unknown) {
      const classified = classifyApiError(e, (e as { httpStatus?: number })?.httpStatus, provider.name);
      setResults((prev) => ({
        ...prev,
        [modelId]: {
          modelId,
          status: 'error',
          text: '',
          errorMsg: `${classified.titleEn}: ${classified.rawMessage}`,
        },
      }));
    }
  };

  const handleRun = async () => {
    if (!prompt.trim() || selectedIds.length === 0 || running) return;
    setRunning(true);
    const userMessages: ChatMessage[] = [
      { id: `arena-${Date.now()}`, role: 'user', content: prompt.trim(), createdAt: Date.now() },
    ];

    if (concurrent) {
      await Promise.all(selectedIds.map((id) => runSingle(id, userMessages)));
    } else {
      for (const id of selectedIds) {
        await runSingle(id, userMessages);
      }
    }
    setRunning(false);
  };

  const isDark = settings.theme === 'dark';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 overflow-y-auto h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Scale className="w-5 h-5 text-indigo-400" />
            <span>{t(settings.language, 'nav_compare')}</span>
          </h1>
          <p className="text-xs opacity-70 mt-0.5">
            {settings.language === 'ar'
              ? 'أرسل نفس السؤال إلى 2–4 نماذج وقارن الإجابات، زمن الاستجابة، وحالة الطلب جنباً إلى جنب.'
              : 'Send one prompt to 2–4 models and compare answers, latency, status, and known pricing side-by-side.'}
          </p>
        </div>
      </div>

      {/* Model Pickers */}
      <div
        className={`rounded-2xl border p-4 space-y-3 ${
          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="text-xs font-semibold">
          {settings.language === 'ar' ? 'اختر النماذج للمقارنة (حتى 4 نماذج):' : 'Select up to 4 models to compare:'}
        </div>
        <div className="flex flex-wrap gap-2">
          {models.map((m) => {
            const active = selectedIds.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => toggleModel(m.id)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'border-slate-700/40 hover:border-indigo-500/40'
                }`}
              >
                <span>{m.name}</span>
                <span className="text-[10px] opacity-70">({m.providerName})</span>
              </button>
            );
          })}
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            settings.language === 'ar'
              ? 'اكتب سؤالك الموحد هنا للمقارنة بين النماذج...'
              : 'Enter a single prompt to compare across selected models...'
          }
          className="w-full rounded-xl border border-slate-700/40 bg-transparent p-3 text-sm focus:outline-none focus:border-indigo-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={concurrent}
              onChange={(e) => setConcurrent(e.target.checked)}
              className="accent-indigo-500"
            />
            <span>
              {settings.language === 'ar'
                ? 'إرسال متزامن (أوقف التزامن لاحترام حدود الطلبات الصارمة)'
                : 'Concurrent requests (uncheck to run sequentially for strict rate limits)'}
            </span>
          </label>

          <button
            onClick={handleRun}
            disabled={running || !prompt.trim() || selectedIds.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? (settings.language === 'ar' ? 'جاري التنفيذ...' : 'Running...') : (settings.language === 'ar' ? 'مقارنة الآن' : 'Compare Now')}</span>
          </button>
        </div>
      </div>

      {/* Side-by-side Result Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {selectedIds.map((id) => {
          const model = models.find((m) => m.id === id);
          const res = results[id];
          if (!model) return null;

          return (
            <div
              key={id}
              className={`rounded-2xl border p-4 flex flex-col gap-3 min-h-[260px] ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="border-b border-slate-800/30 pb-2.5 space-y-1.5">
                <div className="font-bold text-sm">{model.name}</div>
                <div className="text-[11px] opacity-65">{model.providerName}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <PricingBadge tier={model.pricingTier} />
                  <AvailabilityBadge status={model.availability} />
                </div>
                <div className="flex items-center justify-between text-[10px] opacity-70 pt-1">
                  <span>{model.knownLimit || t(settings.language, 'unknown')}</span>
                  {res?.latencyMs !== undefined && (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Clock className="w-3 h-3" /> {res.latencyMs}ms
                    </span>
                  )}
                </div>
              </div>

              {res?.isDemo && (
                <div className="px-2 py-1 rounded bg-amber-500/15 text-amber-400 text-[10px]">
                  {t(settings.language, 'demoBadge')}
                </div>
              )}

              <div className="flex-1 overflow-y-auto text-xs">
                {!res || res.status === 'idle' ? (
                  <div className="opacity-50 italic">
                    {settings.language === 'ar' ? 'بانتظار الإرسال...' : 'Waiting for prompt...'}
                  </div>
                ) : res.status === 'error' ? (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400">
                    {res.errorMsg}
                  </div>
                ) : (
                  <MarkdownRenderer content={res.text || '...'} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
