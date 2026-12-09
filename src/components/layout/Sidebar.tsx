import React from 'react';
import {
  AudioWaveform,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  GitFork,
  Globe,
  Image,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Plug,
  Scale,
  Settings,
  Sun,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { AppSectionId, Language } from '../../types';
import { BrandLogo } from '../common/BrandLogo';

const NAV_ITEMS: Array<{ id: AppSectionId; icon: React.ComponentType<{ className?: string }>; badgeKey?: string }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'chat', icon: MessageSquare },
  { id: 'compare', icon: Scale },
  { id: 'models', icon: Layers },
  { id: 'providers', icon: Plug },
  { id: 'routers', icon: GitFork },
  { id: 'media', icon: Image },
  { id: 'audio', icon: AudioWaveform },
  { id: 'coding', icon: Code2 },
  { id: 'local', icon: Cpu },
  { id: 'agents', icon: Bot },
  { id: 'rag', icon: Database },
  { id: 'tools', icon: Wrench },
  { id: 'leaderboards', icon: Trophy },
  { id: 'learning', icon: BookOpen },
  { id: 'settings', icon: Settings },
];

export function Sidebar({
  collapsed,
  setCollapsed,
  mobileOpen,
  setMobileOpen,
}: {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const { settings, updateSettings, activeSection, setActiveSection, models } = useApp();
  const readyCount = models.filter((m) => m.availability === 'available').length;

  const isRtl = settings.language === 'ar';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 start-0 z-50 flex flex-col border-e transition-all duration-200
          ${settings.theme === 'dark' ? 'bg-slate-900/95 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}
          ${collapsed ? 'lg:w-18' : 'lg:w-64'}
          ${mobileOpen ? 'translate-x-0 w-72' : isRtl ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Header / Brand */}
        <div className="flex items-center justify-between px-3.5 h-14 border-b border-slate-800/60 dark:border-slate-800">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <BrandLogo size={32} className="shadow-md shadow-indigo-500/20 rounded-xl" />
            {!collapsed && (
              <div className="truncate">
                <div className="font-bold text-sm tracking-tight">{t(settings.language, 'appName')}</div>
                <div className="text-[10px] opacity-65 truncate">
                  {readyCount > 0 ? `${readyCount} API Ready • saifistudio` : 'by saifistudio'}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex p-1.5 rounded-lg hover:bg-slate-800/50 text-slate-400"
            title="Toggle Sidebar"
          >
            {collapsed ? (
              isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
            ) : isRtl ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-slate-800/50 text-slate-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileOpen(false);
                }}
                title={collapsed ? t(settings.language, `nav_${item.id}`) : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors
                  ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                      : settings.theme === 'dark'
                        ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }
                  ${collapsed ? 'justify-center px-2' : ''}
                `}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{t(settings.language, `nav_${item.id}`)}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer Controls: Theme + Language */}
        <div className="p-2.5 border-t border-slate-800/30 space-y-2">
          <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'justify-between gap-2'}`}>
            <button
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/40 text-xs hover:bg-indigo-500/10"
              title="Toggle Theme"
            >
              {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
              {!collapsed && <span>{settings.theme === 'dark' ? 'Light' : 'Dark'}</span>}
            </button>

            <div className="flex items-center gap-1">
              {!collapsed && <Globe className="w-3.5 h-3.5 opacity-60" />}
              <select
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as Language })}
                aria-label="Language"
                className="bg-transparent border border-slate-700/40 rounded-lg px-1.5 py-1 text-xs focus:outline-none"
              >
                <option value="ar" className="text-slate-900">AR</option>
                <option value="en" className="text-slate-900">EN</option>
                <option value="fr" className="text-slate-900">FR</option>
              </select>
            </div>
          </div>

          {!collapsed && (
            <div className="text-center text-[10px] opacity-55 pt-1 border-t border-slate-800/20">
              © 2026 <span className="font-semibold text-indigo-400">saifistudio</span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
