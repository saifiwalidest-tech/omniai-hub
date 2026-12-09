import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  Search,
  Star,
  Volume2,
  Wand2,
} from 'lucide-react';
import catalogRaw from '../../data/catalog.json';
import sectionsRaw from '../../data/sections.json';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { AppSectionId, CatalogItem, CatalogSection, PricingTier } from '../../types';
import { PricingBadge } from '../common/Badges';

const catalog = catalogRaw as CatalogItem[];
const sections = sectionsRaw as CatalogSection[];

export function CatalogExplorerView({ section }: { section: AppSectionId }) {
  const { settings, toggleFavoriteCatalog, setActiveSection } = useApp();
  const [query, setQuery] = useState('');
  const [subSectionFilter, setSubSectionFilter] = useState<string>('all');
  const [pricingFilter, setPricingFilter] = useState<PricingTier | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Interactive Pollinations Image Studio helper (free no-key preview API)
  const [imagePrompt, setImagePrompt] = useState('');
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);

  // Interactive Browser Web Speech TTS tester for Audio Studio
  const [ttsText, setTtsText] = useState('مرحباً بك في OmniAI Hub — تجربة النطق الصوتي المحلي.');

  const relevantSections = useMemo(
    () => sections.filter((s) => s.appSection === section),
    [section]
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (item.appSection !== section) return false;
      if (subSectionFilter !== 'all' && item.sectionId !== subSectionFilter) return false;
      if (pricingFilter !== 'all' && item.pricingTier !== pricingFilter) return false;
      if (onlyFavorites && !settings.favoriteCatalogIds.includes(item.id)) return false;
      if (q) {
        const hay = `${item.name} ${item.description} ${item.license || ''} ${item.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [onlyFavorites, pricingFilter, query, section, settings.favoriteCatalogIds, subSectionFilter]);

  const isDark = settings.theme === 'dark';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 overflow-y-auto h-full">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t(settings.language, `nav_${section}`)}</h1>
          <p className="text-xs opacity-70 mt-0.5">
            {settings.language === 'ar'
              ? 'بيانات مستخرجة من قاعدة البيانات المرجعية مع تمييز المجاني، المحدود، التجريبي، والمدفوع أو غير المؤكد.'
              : 'Curated directory from the reference catalog with clear separation between free, limited, trial, paid, and unverified status.'}
          </p>
        </div>

        {section === 'local' && (
          <button
            onClick={() => setActiveSection('providers')}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            {settings.language === 'ar' ? 'ربط Ollama / LM Studio المحلي' : 'Connect Local Ollama / LM Studio'}
          </button>
        )}
      </div>

      {/* Specialized Interactive Panel for Image & Video Studio */}
      {section === 'media' && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            isDark ? 'bg-slate-900/80 border-indigo-500/30' : 'bg-white border-indigo-200'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <ImageIcon className="w-4 h-4 text-indigo-400" />
            <span>
              {settings.language === 'ar'
                ? 'مولّد الصور السريع المجاني (عبر Pollinations.ai دون مفتاح API)'
                : 'Quick Free Image Generator (via Pollinations.ai — No API key required)'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              placeholder={
                settings.language === 'ar'
                  ? 'اكتب وصف الصورة بالإنجليزية للحصول على أدق نتيجة...'
                  : 'Describe the image you want to generate...'
              }
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent text-xs"
            />
            <button
              onClick={() => {
                if (!imagePrompt.trim()) return;
                setGeneratedImageUrl(
                  `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePrompt.trim())}?nologo=true&seed=${Date.now()}`
                );
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{settings.language === 'ar' ? 'توليد صورة' : 'Generate Image'}</span>
            </button>
          </div>
          {generatedImageUrl && (
            <div className="pt-2">
              <img
                src={generatedImageUrl}
                alt="Generated via Pollinations.ai"
                className="max-h-72 rounded-xl border border-slate-700/40 object-contain"
              />
            </div>
          )}
        </div>
      )}

      {/* Specialized Interactive Panel for Audio Studio */}
      {section === 'audio' && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            isDark ? 'bg-slate-900/80 border-cyan-500/30' : 'bg-white border-cyan-200'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Volume2 className="w-4 h-4 text-cyan-400" />
            <span>
              {settings.language === 'ar'
                ? 'اختبار التحويل الفوري للنص إلى كلام (Web Speech API المحلي في المتصفح)'
                : 'Instant Browser Text-to-Speech Tester (Web Speech API)'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent text-xs"
            />
            <button
              onClick={() => {
                if ('speechSynthesis' in window && ttsText.trim()) {
                  window.speechSynthesis.cancel();
                  const utter = new SpeechSynthesisUtterance(ttsText);
                  utter.lang = /[\u0600-\u06FF]/.test(ttsText) ? 'ar-SA' : 'en-US';
                  window.speechSynthesis.speak(utter);
                }
              }}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
            >
              {settings.language === 'ar' ? 'تشغيل الصوت' : 'Speak'}
            </button>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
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

        {relevantSections.length > 1 && (
          <select
            value={subSectionFilter}
            onChange={(e) => setSubSectionFilter(e.target.value)}
            className={`px-3 py-2 rounded-xl border text-xs ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300'
            }`}
          >
            <option value="all">{t(settings.language, 'all')} ({relevantSections.reduce((a, b) => a + b.count, 0)})</option>
            {relevantSections.map((s) => (
              <option key={s.id} value={s.id}>
                {settings.language === 'ar' ? s.ar : settings.language === 'fr' ? s.fr : s.en} ({s.count})
              </option>
            ))}
          </select>
        )}

        <select
          value={pricingFilter}
          onChange={(e) => setPricingFilter(e.target.value as PricingTier | 'all')}
          className={`px-3 py-2 rounded-xl border text-xs ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300'
          }`}
        >
          <option value="all">{t(settings.language, 'all')}</option>
          <option value="free">{t(settings.language, 'free')}</option>
          <option value="free_limited">{t(settings.language, 'free_limited')}</option>
          <option value="trial_credit">{t(settings.language, 'trial_credit')}</option>
          <option value="open_weight_local">{t(settings.language, 'open_weight_local')}</option>
          <option value="paid">{t(settings.language, 'paid')}</option>
          <option value="unavailable_unverified">{t(settings.language, 'unavailable_unverified')}</option>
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

      {/* Results Count */}
      <div className="text-xs opacity-65">
        {items.length} {settings.language === 'ar' ? 'عنصر' : 'items'}
      </div>

      {/* Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {items.map((item) => {
          const isFav = settings.favoriteCatalogIds.includes(item.id);
          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{item.name}</div>
                    <div className="text-[10px] opacity-60 mt-0.5">
                      {settings.language === 'ar' ? item.sectionNameAr : item.sectionName}
                    </div>
                  </div>
                  <button
                    onClick={() => toggleFavoriteCatalog(item.id)}
                    className="p-1 rounded-lg hover:bg-slate-800/30"
                  >
                    <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : 'opacity-40'}`} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <PricingBadge tier={item.pricingTier} />
                  {item.license && (
                    <span className="px-2 py-0.5 text-[10px] rounded-full border border-slate-700/40 opacity-85">
                      {item.license}
                    </span>
                  )}
                  {item.contextWindow && (
                    <span className="px-2 py-0.5 text-[10px] rounded-full bg-indigo-500/15 text-indigo-300">
                      {item.contextWindow}
                    </span>
                  )}
                  {item.stars && (
                    <span className="px-2 py-0.5 text-[10px] rounded-full bg-amber-500/15 text-amber-300">
                      {item.stars}
                    </span>
                  )}
                </div>

                {item.hasCautionNote && (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {settings.language === 'ar'
                        ? 'ملاحظة: راجع الوصف حول التوفر أو التغييرات الحديثة'
                        : 'Caution: verify current availability / recent changes'}
                    </span>
                  </div>
                )}

                <p className="text-xs opacity-80 leading-relaxed">{item.description}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/30 text-xs">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-400 hover:underline font-medium"
                >
                  <span>{t(settings.language, 'officialSite')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {item.repoUrl && item.repoUrl !== item.url && (
                  <a
                    href={item.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 opacity-75 hover:opacity-100"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Repo</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
