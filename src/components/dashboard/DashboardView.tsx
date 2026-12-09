import {
  Activity,
  ArrowUpRight,
  Layers,
  MessageSquare,
  Plug,
  Scale,
  Star,
  Zap,
} from 'lucide-react';
import catalogRaw from '../../data/catalog.json';
import sectionsRaw from '../../data/sections.json';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { CatalogItem, CatalogSection } from '../../types';
import { AvailabilityBadge, PricingBadge } from '../common/Badges';
import { BrandLogo } from '../common/BrandLogo';

const catalog = catalogRaw as CatalogItem[];
const sections = sectionsRaw as CatalogSection[];

export function DashboardView() {
  const {
    settings,
    models,
    providers,
    providerStates,
    conversations,
    setActiveSection,
    setActiveConversationId,
    createNewConversation,
  } = useApp();

  const readyModels = models.filter((m) => m.availability === 'available');
  const favoriteModels = models.filter((m) => settings.favoriteModelIds.includes(m.id));
  const connectedProviders = providers.filter((p) => providerStates[p.id]?.status === 'connected');
  const isDark = settings.theme === 'dark';

  const cardCls = `rounded-2xl border p-4 ${
    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
  }`;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 overflow-y-auto h-full">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo size={38} className="rounded-xl shadow-md shadow-indigo-500/20" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">{t(settings.language, 'nav_dashboard')}</h1>
            <p className="text-xs sm:text-sm opacity-70 mt-0.5">{t(settings.language, 'appTagline')}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              createNewConversation();
              setActiveSection('chat');
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{t(settings.language, 'newChat')}</span>
          </button>
          <button
            onClick={() => setActiveSection('compare')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700/40 hover:bg-indigo-500/10 text-xs font-semibold"
          >
            <Scale className="w-4 h-4" />
            <span>{t(settings.language, 'nav_compare')}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={cardCls}>
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{settings.language === 'ar' ? 'النماذج المدمجة' : 'Chat Models'}</span>
            <Layers className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold mt-2">{models.length}</div>
          <div className="text-[11px] text-emerald-400 mt-1">
            {readyModels.length} {settings.language === 'ar' ? 'جاهز بمفتاح API' : 'API Ready'}
          </div>
        </div>

        <div className={cardCls}>
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{settings.language === 'ar' ? 'مزودو API' : 'API Providers'}</span>
            <Plug className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold mt-2">{providers.length}</div>
          <div className="text-[11px] opacity-70 mt-1">
            {connectedProviders.length} {settings.language === 'ar' ? 'متصل ومختبر' : 'Verified Connected'}
          </div>
        </div>

        <div className={cardCls}>
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{settings.language === 'ar' ? 'قاعدة الموارد (21 قسماً)' : 'Catalog Resources'}</span>
            <Activity className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-bold mt-2">{catalog.length}</div>
          <div className="text-[11px] opacity-70 mt-1">
            {sections.length} {settings.language === 'ar' ? 'أقسام مصنفة' : 'Categories'}
          </div>
        </div>

        <div className={cardCls}>
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{settings.language === 'ar' ? 'المحادثات المحفوظة' : 'Saved Chats'}</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold mt-2">{conversations.length}</div>
          <div className="text-[11px] opacity-70 mt-1">IndexedDB Local</div>
        </div>
      </div>

      {/* Main Grid: Favorite Models + Provider Health + Recent Chats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Favorite Models */}
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>{settings.language === 'ar' ? 'النماذج المفضلة' : 'Favorite Models'}</span>
            </h2>
            <button
              onClick={() => setActiveSection('models')}
              className="text-xs text-indigo-400 hover:underline"
            >
              {t(settings.language, 'all')}
            </button>
          </div>
          <div className="space-y-2">
            {favoriteModels.slice(0, 5).map((m) => (
              <div
                key={m.id}
                onClick={() => {
                  createNewConversation(m.id);
                  setActiveSection('chat');
                }}
                className="p-2.5 rounded-xl border border-slate-700/30 hover:border-indigo-500/50 cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{m.name}</div>
                  <div className="text-[11px] opacity-65 truncate">{m.providerName}</div>
                </div>
                <AvailabilityBadge status={m.availability} />
              </div>
            ))}
          </div>
        </div>

        {/* Provider Status */}
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Plug className="w-4 h-4 text-cyan-400" />
              <span>{settings.language === 'ar' ? 'حالة المزودين' : 'Provider Status'}</span>
            </h2>
            <button
              onClick={() => setActiveSection('providers')}
              className="text-xs text-indigo-400 hover:underline"
            >
              {settings.language === 'ar' ? 'إدارة' : 'Manage'}
            </button>
          </div>
          <div className="space-y-2">
            {providers.slice(0, 6).map((p) => {
              const st = providerStates[p.id];
              const status = p.id === 'demo' ? (settings.demoMode ? 'demo' : 'disabled') : st?.status || 'unconfigured';
              return (
                <div
                  key={p.id}
                  onClick={() => setActiveSection('providers')}
                  className="p-2 rounded-xl border border-slate-700/20 hover:bg-indigo-500/5 cursor-pointer flex items-center justify-between text-xs"
                >
                  <span className="font-medium truncate">{p.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] ${
                      status === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : status === 'error'
                          ? 'bg-rose-500/15 text-rose-400'
                          : status === 'demo'
                            ? 'bg-indigo-500/15 text-indigo-400'
                            : 'bg-slate-500/15 text-slate-400'
                    }`}
                  >
                    {status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Conversations */}
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-indigo-400" />
              <span>{settings.language === 'ar' ? 'المحادثات الأخيرة' : 'Recent Conversations'}</span>
            </h2>
            <button
              onClick={() => setActiveSection('chat')}
              className="text-xs text-indigo-400 hover:underline"
            >
              {t(settings.language, 'nav_chat')}
            </button>
          </div>
          <div className="space-y-2">
            {conversations.slice(0, 5).map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  setActiveConversationId(c.id);
                  setActiveSection('chat');
                }}
                className="p-2.5 rounded-xl border border-slate-700/30 hover:border-indigo-500/50 cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{c.title}</div>
                  <div className="text-[10px] opacity-60">
                    {c.messages.length} msgs • {new Date(c.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Latest Catalog Highlights (from attached awesome-free-models database) */}
      <div className={cardCls}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">
            {settings.language === 'ar' ? 'أبرز النماذج والأدوات في قاعدة البيانات المرجعية' : 'Featured Open-Weight & Free Resources'}
          </h2>
          <span className="text-[11px] opacity-60">Source check: Dec 2, 2026</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {catalog.slice(0, 6).map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="p-3 rounded-xl border border-slate-700/30 hover:border-indigo-500/50 transition space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">{item.name}</span>
                <PricingBadge tier={item.pricingTier} />
              </div>
              <p className="text-[11px] opacity-75 line-clamp-2">{item.description}</p>
            </a>
          ))}
        </div>
      </div>

      {/* Copyright Footer */}
      <footer className="pt-2 pb-4 text-center text-xs opacity-60">
        {settings.language === 'ar'
          ? 'جميع حقوق الملكية الفكرية محفوظة © 2026 saifistudio — OmniAI Hub'
          : settings.language === 'fr'
            ? 'Tous droits réservés © 2026 saifistudio — OmniAI Hub'
            : 'Copyright © 2026 saifistudio — OmniAI Hub. All rights reserved.'}
      </footer>
    </div>
  );
}
