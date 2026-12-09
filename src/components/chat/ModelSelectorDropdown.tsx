import { useMemo, useState } from 'react';
import { Check, ChevronDown, Filter, Search, Sparkles, Star, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { AIModel, FallbackCandidate } from '../../types';
import { AvailabilityBadge, PricingBadge } from '../common/Badges';

interface ModelSelectorDropdownProps {
  selectedModelId: string;
  onSelect: (model: AIModel) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  fallbackCandidates?: FallbackCandidate[];
}

export function formatContext(ctx: number | null, lang: 'ar' | 'en' | 'fr'): string {
  if (!ctx) return t(lang, 'unknown');
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(1)}M`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K`;
  return String(ctx);
}

export function ModelSelectorDropdown({
  selectedModelId,
  onSelect,
  isOpen,
  setIsOpen,
  fallbackCandidates = [],
}: ModelSelectorDropdownProps) {
  const { models, providers, settings, toggleFavoriteModel } = useApp();
  const [query, setQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [capabilityFilter, setCapabilityFilter] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'ready'>('all');

  const selectedModel = models.find((m) => m.id === selectedModelId) || models[0];

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (availabilityFilter === 'ready' && m.availability !== 'available' && m.availability !== 'demo') {
        return false;
      }
      if (providerFilter !== 'all' && m.providerId !== providerFilter) return false;
      if (capabilityFilter !== 'all' && !m.capabilities.includes(capabilityFilter as AIModel['capabilities'][number])) {
        return false;
      }
      if (q) {
        const hay = `${m.name} ${m.modelId} ${m.company} ${m.providerName} ${m.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [availabilityFilter, capabilityFilter, models, providerFilter, query]);

  const sortedModels = useMemo(() => {
    return [...filteredModels].sort((a, b) => {
      const aFav = settings.favoriteModelIds.includes(a.id) ? 1 : 0;
      const bFav = settings.favoriteModelIds.includes(b.id) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      const aReady = a.availability === 'available' ? 2 : a.availability === 'demo' ? 1 : 0;
      const bReady = b.availability === 'available' ? 2 : b.availability === 'demo' ? 1 : 0;
      if (aReady !== bReady) return bReady - aReady;
      return b.qualityRank - a.qualityRank;
    });
  }, [filteredModels, settings.favoriteModelIds]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all max-w-[260px] sm:max-w-xs
          ${
            settings.theme === 'dark'
              ? 'bg-slate-800/90 border-slate-700 hover:border-indigo-500 text-slate-100'
              : 'bg-slate-100 border-slate-300 hover:border-indigo-500 text-slate-900'
          }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            selectedModel?.availability === 'available'
              ? 'bg-emerald-400'
              : selectedModel?.availability === 'demo'
                ? 'bg-indigo-400'
                : selectedModel?.availability === 'rate_limited'
                  ? 'bg-rose-400'
                  : 'bg-amber-400'
          }`}
        />
        <span className="truncate">{selectedModel?.name || t(settings.language, 'selectModel')}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div
            className={`absolute bottom-full mb-2 end-0 z-50 w-[min(94vw,640px)] max-h-[75vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden
              ${
                settings.theme === 'dark'
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
          >
            {/* Header & Search */}
            <div className="p-3 border-b border-slate-800/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <span>
                    {settings.language === 'ar'
                      ? 'النماذج المتاحة والبدائل الذكية'
                      : settings.language === 'fr'
                        ? 'Modèles & Alternatives Intelligentes'
                        : 'Models & Smart Alternatives'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-800/40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute top-2.5 start-3 opacity-50" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(settings.language, 'search')}
                  className="w-full ps-8 pe-3 py-1.5 text-xs rounded-xl border border-slate-700/40 bg-transparent focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Filter row */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Filter className="w-3.5 h-3.5 opacity-60" />
                <select
                  value={providerFilter}
                  onChange={(e) => setProviderFilter(e.target.value)}
                  className="rounded-lg border border-slate-700/40 bg-transparent px-2 py-1"
                >
                  <option value="all" className="text-slate-900">
                    {t(settings.language, 'provider')}: {t(settings.language, 'all')}
                  </option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id} className="text-slate-900">
                      {p.name}
                    </option>
                  ))}
                </select>

                <select
                  value={capabilityFilter}
                  onChange={(e) => setCapabilityFilter(e.target.value)}
                  className="rounded-lg border border-slate-700/40 bg-transparent px-2 py-1"
                >
                  <option value="all" className="text-slate-900">
                    {t(settings.language, 'capabilities')}: {t(settings.language, 'all')}
                  </option>
                  <option value="coding" className="text-slate-900">Coding</option>
                  <option value="reasoning" className="text-slate-900">Reasoning</option>
                  <option value="vision" className="text-slate-900">Vision / Images</option>
                  <option value="arabic" className="text-slate-900">Arabic</option>
                  <option value="long_context" className="text-slate-900">Long Context</option>
                </select>

                <button
                  type="button"
                  onClick={() => setAvailabilityFilter(availabilityFilter === 'all' ? 'ready' : 'all')}
                  className={`px-2 py-1 rounded-lg border transition ${
                    availabilityFilter === 'ready'
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                      : 'border-slate-700/40 opacity-80'
                  }`}
                >
                  {availabilityFilter === 'ready'
                    ? settings.language === 'ar'
                      ? 'الجاهزة فقط'
                      : 'Ready Only'
                    : settings.language === 'ar'
                      ? 'عرض الكل'
                      : 'Showing All'}
                </button>
              </div>
            </div>

            {/* Smart Fallback Suggestions Section (if active) */}
            {fallbackCandidates.length > 0 && (
              <div className="p-2.5 bg-amber-500/10 border-b border-amber-500/20 space-y-1.5">
                <div className="text-[11px] font-semibold text-amber-400">
                  {t(settings.language, 'fallbackSuggestions')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {fallbackCandidates.slice(0, 4).map((cand) => (
                    <button
                      key={cand.model.id}
                      type="button"
                      onClick={() => {
                        onSelect(cand.model);
                        setIsOpen(false);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-[11px] font-medium"
                    >
                      <span>{cand.model.name}</span>
                      <span className="opacity-70">({cand.model.providerName})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Model list */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/20">
              {sortedModels.length === 0 ? (
                <div className="p-6 text-center text-xs opacity-60">
                  {settings.language === 'ar' ? 'لا توجد نماذج مطابقة للتصفية.' : 'No matching models.'}
                </div>
              ) : (
                sortedModels.map((m) => {
                  const isSelected = m.id === selectedModelId;
                  const isFav = settings.favoriteModelIds.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        onSelect(m);
                        setIsOpen(false);
                      }}
                      className={`p-3 cursor-pointer transition hover:bg-indigo-500/10 ${
                        isSelected ? 'bg-indigo-500/15' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs">{m.name}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/30 opacity-80">
                              {m.type}
                            </span>
                            <PricingBadge tier={m.pricingTier} />
                            <AvailabilityBadge status={m.availability} />
                          </div>
                          <div className="text-[11px] opacity-70 mt-0.5">
                            {m.company} • {m.providerName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteModel(m.id);
                          }}
                          className="p-1 rounded hover:bg-slate-700/30 shrink-0"
                          title="Favorite"
                        >
                          <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : 'opacity-40'}`} />
                        </button>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] opacity-75">
                        <span>
                          {t(settings.language, 'contextLength')}:{' '}
                          <strong>{formatContext(m.contextLength, settings.language)}</strong>
                        </span>
                        <span>
                          {t(settings.language, 'usageLimit')}:{' '}
                          <strong>{m.knownLimit || t(settings.language, 'unknown')}</strong>
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {m.capabilities.slice(0, 6).map((cap) => (
                          <span
                            key={cap}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800/40 dark:bg-slate-800 text-slate-300"
                          >
                            {cap}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
