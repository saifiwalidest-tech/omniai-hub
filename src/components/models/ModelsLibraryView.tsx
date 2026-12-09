import { useMemo, useState } from 'react';
import { CheckSquare, MessageSquare, Search, Square, Star, Table2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { AIModel, ModelCapability } from '../../types';
import { AvailabilityBadge, PricingBadge } from '../common/Badges';
import { formatContext } from '../chat/ModelSelectorDropdown';

const DISCOVERY_FILTERS: Array<{ id: string; labelAr: string; labelEn: string; test: (m: AIModel) => boolean }> = [
  { id: 'free', labelAr: 'مجاني / مجاني بحدود', labelEn: 'Free / Free Tier', test: (m) => m.pricingTier === 'free' || m.pricingTier === 'free_limited' },
  { id: 'no_card', labelAr: 'لا يحتاج بطاقة (موثق)', labelEn: 'No Card (Verified)', test: (m) => m.noCardVerified === true },
  { id: 'no_phone', labelAr: 'لا يحتاج هاتف (موثق)', labelEn: 'No Phone (Verified)', test: (m) => m.noPhoneVerified === true },
  { id: 'api_ready', labelAr: 'API متصل وجاهز', labelEn: 'API Ready', test: (m) => m.availability === 'available' },
  { id: 'local', labelAr: 'تشغيل محلي', labelEn: 'Local Runnable', test: (m) => m.localRunnable },
  { id: 'arabic', labelAr: 'يدعم العربية', labelEn: 'Arabic', test: (m) => m.capabilities.includes('arabic') },
  { id: 'coding', labelAr: 'يدعم البرمجة', labelEn: 'Coding', test: (m) => m.capabilities.includes('coding') },
  { id: 'reasoning', labelAr: 'التفكير والاستدلال', labelEn: 'Reasoning', test: (m) => m.capabilities.includes('reasoning') },
  { id: 'vision', labelAr: 'يدعم الصور', labelEn: 'Vision', test: (m) => m.supportsImages },
  { id: 'files', labelAr: 'يدعم الملفات', labelEn: 'Files', test: (m) => m.supportsFiles },
  { id: 'audio', labelAr: 'يدعم الصوت', labelEn: 'Audio', test: (m) => m.supportsAudio },
  { id: 'research', labelAr: 'مناسب للبحث', labelEn: 'Research', test: (m) => m.capabilities.includes('research') },
  { id: 'writing', labelAr: 'مناسب للكتابة', labelEn: 'Writing', test: (m) => m.capabilities.includes('writing') },
  { id: 'long_context', labelAr: 'المهام الطويلة (Long Context)', labelEn: 'Long Context', test: (m) => m.capabilities.includes('long_context') },
];

export function ModelsLibraryView() {
  const { settings, models, toggleFavoriteModel, createNewConversation, setActiveSection } = useApp();
  const [query, setQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [openWeightFilter, setOpenWeightFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareTable, setShowCompareTable] = useState(false);

  const toggleFilter = (id: string) => {
    setActiveFilters((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (onlyFavorites && !settings.favoriteModelIds.includes(m.id)) return false;
      if (openWeightFilter === 'open' && !m.openWeight) return false;
      if (openWeightFilter === 'closed' && m.openWeight) return false;
      for (const fId of activeFilters) {
        const def = DISCOVERY_FILTERS.find((x) => x.id === fId);
        if (def && !def.test(m)) return false;
      }
      if (q) {
        const hay = `${m.name} ${m.modelId} ${m.company} ${m.providerName} ${m.license || ''} ${m.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeFilters, models, onlyFavorites, openWeightFilter, query, settings.favoriteModelIds]);

  const comparedModels = useMemo(() => models.filter((m) => compareIds.includes(m.id)), [compareIds, models]);
  const isDark = settings.theme === 'dark';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 overflow-y-auto h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            {settings.language === 'ar' ? 'مكتبة ومحرك اكتشاف النماذج' : 'AI Models & Discovery Engine'}
          </h1>
          <p className="text-xs opacity-70 mt-0.5">
            {settings.language === 'ar'
              ? 'ابحث وصفِّ النماذج حسب القدرات والترخيص والتوفر الحقيقي، أو قارن المواصفات جنباً إلى جنب.'
              : 'Discover and filter models by verified capabilities, license, and availability, or compare specs side-by-side.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {compareIds.length >= 2 && (
            <button
              onClick={() => setShowCompareTable(!showCompareTable)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Table2 className="w-4 h-4" />
              <span>
                {t(settings.language, 'compareSpecs')} ({compareIds.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Weight Filter */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute top-2.5 start-3 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(settings.language, 'search')}
            className={`w-full ps-9 pe-3 py-2 rounded-xl border text-xs ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300'
            }`}
          />
        </div>

        <select
          value={openWeightFilter}
          onChange={(e) => setOpenWeightFilter(e.target.value as 'all' | 'open' | 'closed')}
          className={`px-3 py-2 rounded-xl border text-xs ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300'
          }`}
        >
          <option value="all">{settings.language === 'ar' ? 'كل الأوزان (مفتوح ومغلق)' : 'All Weights'}</option>
          <option value="open">{settings.language === 'ar' ? 'مفتوح الأوزان (Open-Weight)' : 'Open-Weight Only'}</option>
          <option value="closed">{settings.language === 'ar' ? 'مغلق المصدر' : 'Closed / Proprietary'}</option>
        </select>

        <button
          onClick={() => setOnlyFavorites(!onlyFavorites)}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs ${
            onlyFavorites ? 'bg-amber-500/20 border-amber-500/40 text-amber-400' : 'border-slate-700/40'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-amber-400' : ''}`} />
          <span>{settings.language === 'ar' ? 'المفضلة' : 'Favorites'}</span>
        </button>
      </div>

      {/* Discovery Chips */}
      <div className="flex flex-wrap gap-1.5">
        {DISCOVERY_FILTERS.map((f) => {
          const active = activeFilters.includes(f.id);
          return (
            <button
              key={f.id}
              onClick={() => toggleFilter(f.id)}
              className={`px-2.5 py-1 rounded-full border text-[11px] transition ${
                active
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : isDark
                    ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              {settings.language === 'ar' ? f.labelAr : f.labelEn}
            </button>
          );
        })}
      </div>

      {/* Side-by-Side Specs Table */}
      {showCompareTable && comparedModels.length >= 2 && (
        <div
          className={`rounded-2xl border p-4 overflow-x-auto ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">{t(settings.language, 'compareSpecs')}</h2>
            <button onClick={() => setShowCompareTable(false)} className="text-xs text-indigo-400">
              {t(settings.language, 'cancel')}
            </button>
          </div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-700/30">
                <th className="p-2 text-start opacity-60">Spec</th>
                {comparedModels.map((m) => (
                  <th key={m.id} className="p-2 text-start font-bold">
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/20">
              <tr>
                <td className="p-2 opacity-70">{t(settings.language, 'provider')}</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">{m.providerName}</td>
                ))}
              </tr>
              <tr>
                <td className="p-2 opacity-70">{t(settings.language, 'contextLength')}</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">{formatContext(m.contextLength, settings.language)}</td>
                ))}
              </tr>
              <tr>
                <td className="p-2 opacity-70">{t(settings.language, 'usageLimit')}</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">{m.knownLimit || t(settings.language, 'unknown')}</td>
                ))}
              </tr>
              <tr>
                <td className="p-2 opacity-70">License</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">{m.license || t(settings.language, 'unknown')}</td>
                ))}
              </tr>
              <tr>
                <td className="p-2 opacity-70">No Card / No Phone</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">
                    Card: {m.noCardVerified === true ? 'Not required' : t(settings.language, 'unknown')} • Phone:{' '}
                    {m.noPhoneVerified === true
                      ? 'Not required'
                      : m.noPhoneVerified === false
                        ? 'Required'
                        : t(settings.language, 'unknown')}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-2 opacity-70">{t(settings.language, 'capabilities')}</td>
                {comparedModels.map((m) => (
                  <td key={m.id} className="p-2">{m.capabilities.join(', ')}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Models Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filtered.map((m) => {
          const isFav = settings.favoriteModelIds.includes(m.id);
          const isChecked = compareIds.includes(m.id);
          return (
            <div
              key={m.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{m.name}</div>
                    <div className="text-[11px] opacity-65">
                      {m.company} • {m.providerName}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => toggleCompare(m.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-800/30"
                      title={t(settings.language, 'compareSpecs')}
                    >
                      {isChecked ? <CheckSquare className="w-4 h-4 text-indigo-400" /> : <Square className="w-4 h-4 opacity-50" />}
                    </button>
                    <button
                      onClick={() => toggleFavoriteModel(m.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-800/30"
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : 'opacity-40'}`} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <PricingBadge tier={m.pricingTier} />
                  <AvailabilityBadge status={m.availability} />
                  {m.openWeight && (
                    <span className="px-2 py-0.5 text-[10px] rounded-full border border-violet-500/30 bg-violet-500/10 text-violet-400">
                      Open-Weight
                    </span>
                  )}
                </div>

                <div className="text-[11px] space-y-1 opacity-80 pt-1">
                  <div>
                    {t(settings.language, 'contextLength')}: <strong>{formatContext(m.contextLength, settings.language)}</strong>
                  </div>
                  <div>
                    {t(settings.language, 'usageLimit')}: <strong>{m.knownLimit || t(settings.language, 'unknown')}</strong>
                  </div>
                  <div>
                    License: <strong>{m.license || t(settings.language, 'unknown')}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-1">
                  {m.capabilities.map((cap: ModelCapability) => (
                    <span key={cap} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800/50 text-slate-300">
                      {cap}
                    </span>
                  ))}
                </div>
              </div>

              <button
                onClick={() => {
                  createNewConversation(m.id);
                  setActiveSection('chat');
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{settings.language === 'ar' ? 'ابدأ محادثة بهذا النموذج' : 'Chat with Model'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
