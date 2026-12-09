import { useState } from 'react';
import { Menu } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { t } from './i18n/translations';
import { Sidebar } from './components/layout/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { ChatView } from './components/chat/ChatView';
import { CompareArenaView } from './components/compare/CompareArenaView';
import { ModelsLibraryView } from './components/models/ModelsLibraryView';
import { ProvidersView } from './components/providers/ProvidersView';
import { CatalogExplorerView } from './components/catalog/CatalogExplorerView';
import { SettingsView } from './components/settings/SettingsView';
import { BrandLogo } from './components/common/BrandLogo';

function MainShell() {
  const { settings, activeSection } = useApp();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'chat':
        return <ChatView />;
      case 'compare':
        return <CompareArenaView />;
      case 'models':
        return <ModelsLibraryView />;
      case 'providers':
        return <ProvidersView />;
      case 'settings':
        return <SettingsView />;
      case 'routers':
      case 'media':
      case 'audio':
      case 'coding':
      case 'local':
      case 'agents':
      case 'rag':
      case 'tools':
      case 'leaderboards':
      case 'learning':
        return <CatalogExplorerView section={activeSection} />;
      default:
        return <ChatView />;
    }
  };

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex ${
        settings.theme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <Sidebar
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Mobile Top Bar */}
        <header
          className={`lg:hidden h-12 px-3 border-b flex items-center justify-between shrink-0 ${
            settings.theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg hover:bg-slate-800/40"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <BrandLogo size={22} className="rounded-md" />
            <span className="font-bold text-sm">{t(settings.language, `nav_${activeSection}`)}</span>
          </div>
          <span className="w-8" />
        </header>

        <main className="flex-1 min-h-0 overflow-hidden">{renderSection()}</main>

        {/* Global Persistent Footer */}
        <footer
          className={`shrink-0 px-4 py-2 border-t flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[11px] ${
            settings.theme === 'dark'
              ? 'bg-slate-900/90 border-slate-800 text-slate-300'
              : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <BrandLogo size={20} className="rounded-md" />
            <span className="font-semibold">OmniAI Hub</span>
          </div>
          <div>
            {settings.language === 'ar'
              ? 'جميع حقوق الملكية الفكرية محفوظة © 2026 '
              : settings.language === 'fr'
                ? 'Tous droits réservés © 2026 '
                : 'All rights reserved © 2026 '}
            <span className="font-bold text-indigo-400">saifistudio</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
