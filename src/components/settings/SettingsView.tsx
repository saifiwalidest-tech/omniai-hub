import { useState } from 'react';
import { ArrowRightLeft, Check, Globe, Lock, Server, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { Language } from '../../types';

export function SettingsView() {
  const { settings, updateSettings, clearRateLimited } = useApp();
  const [proxyTestMsg, setProxyTestMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const testProxy = async () => {
    if (!settings.proxyUrl.trim()) return;
    try {
      const url = `${settings.proxyUrl.trim().replace(/\/+$/, '')}/health`;
      const res = await fetch(url);
      const data = await res.json();
      setProxyTestMsg(
        data.ok
          ? `Connected! Configured Worker secrets: ${(data.configuredProviders || []).join(', ') || 'none'}`
          : 'Worker responded but returned ok=false'
      );
    } catch (e: unknown) {
      setProxyTestMsg(e instanceof Error ? e.message : 'Failed to connect to proxy');
    }
  };

  const isDark = settings.theme === 'dark';
  const cardCls = `rounded-2xl border p-5 space-y-4 ${
    isDark ? 'bg-slate-900/75 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
  }`;

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-5 overflow-y-auto h-full">
      <div>
        <h1 className="text-xl font-bold">{t(settings.language, 'nav_settings')}</h1>
      </div>

      {/* Smart Fallback & Chat Behavior */}
      <div className={cardCls}>
        <h2 className="text-sm font-bold flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-indigo-400" />
          <span>Smart Fallback — الانتقال الذكي التلقائي</span>
        </h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold">Smart Fallback — الانتقال الذكي التلقائي</div>
            <p className="text-xs opacity-70 mt-0.5">
              {settings.language === 'ar'
                ? 'عند حدوث خطأ 429 أو انتهاء الحصة اليومية، ينتقل النظام تلقائياً إلى أفضل نموذج بديل مهيأ بمفتاح API صالح مع إشعارك ونقل السياق. لا ينتقل تلقائياً عند أخطاء المصادقة أو نفاد الرصيد.'
                : 'On HTTP 429 / quota exhaustion, automatically switch to the best available configured model with visible notification and context transfer. Never auto-retries auth or credit errors.'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.smartFallback}
            onChange={(e) => updateSettings({ smartFallback: e.target.checked })}
            className="w-4 h-4 accent-indigo-500 mt-1"
          />
        </label>

        <label className="flex items-start justify-between gap-4 cursor-pointer pt-2 border-t border-slate-800/30">
          <div>
            <div className="text-xs font-semibold">
              {settings.language === 'ar' ? 'تفعيل الوضع التجريبي (Demo Sandbox)' : 'Enable Demo Sandbox Mode'}
            </div>
            <p className="text-xs opacity-70 mt-0.5">
              {settings.language === 'ar'
                ? 'يتيح تجربة المحادثة والانتقال الذكي دون مفاتيح API مع وسم الردود بوضوح كمحاكاة.'
                : 'Allows testing chat and Smart Fallback without API keys (clearly labeled as simulated).'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.demoMode}
            onChange={(e) => updateSettings({ demoMode: e.target.checked })}
            className="w-4 h-4 accent-indigo-500 mt-1"
          />
        </label>

        <label className="flex items-start justify-between gap-4 cursor-pointer pt-2 border-t border-slate-800/30">
          <div>
            <div className="text-xs font-semibold">
              {settings.language === 'ar' ? 'البث المباشر للردود (Streaming)' : 'Stream Responses'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.streamResponses}
            onChange={(e) => updateSettings({ streamResponses: e.target.checked })}
            className="w-4 h-4 accent-indigo-500 mt-1"
          />
        </label>

        <div className="pt-2 border-t border-slate-800/30 flex items-center justify-between">
          <span className="text-xs opacity-75">
            {settings.language === 'ar' ? 'إعادة تعيين قائمة النماذج المحدودة مؤقتاً (429)' : 'Reset session rate-limited model cooldowns'}
          </span>
          <button
            onClick={() => {
              clearRateLimited();
              setSavedToast(true);
              setTimeout(() => setSavedToast(false), 1500);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-700/40 hover:bg-slate-800/40 text-xs"
          >
            {savedToast ? <Check className="w-3.5 h-3.5 inline text-emerald-400" /> : 'Reset 429 Cooldowns'}
          </button>
        </div>
      </div>

      {/* Language & Appearance */}
      <div className={cardCls}>
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Globe className="w-4 h-4 text-cyan-400" />
          <span>{settings.language === 'ar' ? 'اللغة والمظهر' : 'Language & Appearance'}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block mb-1.5 opacity-75">Language / اللغة</label>
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as Language })}
              className="w-full px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            >
              <option value="ar" className="text-slate-900">العربية (RTL)</option>
              <option value="en" className="text-slate-900">English (LTR)</option>
              <option value="fr" className="text-slate-900">Français (LTR)</option>
            </select>
          </div>

          <div>
            <label className="block mb-1.5 opacity-75">Theme / المظهر</label>
            <select
              value={settings.theme}
              onChange={(e) => updateSettings({ theme: e.target.value as 'dark' | 'light' })}
              className="w-full px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent"
            >
              <option value="dark" className="text-slate-900">Dark Mode</option>
              <option value="light" className="text-slate-900">Light Mode</option>
            </select>
          </div>
        </div>
      </div>

      {/* Backend Proxy (Cloudflare Worker) & Honest Security Documentation */}
      <div className={cardCls}>
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Server className="w-4 h-4 text-emerald-400" />
          <span>{settings.language === 'ar' ? 'الوسيط الخلفي الآمن (Cloudflare Worker Proxy)' : 'Optional Backend Proxy (Cloudflare Worker)'}</span>
        </h2>

        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2 text-xs">
          <div className="font-bold text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{t(settings.language, 'securityNoticeTitle')}</span>
          </div>
          <p className="opacity-85 leading-relaxed">
            {settings.language === 'ar'
              ? '١) وضع BYOK المحلي: تُحفظ مفاتيحك في LocalStorage بمتصفحك ولا تُرفع إلى GitHub أبداً. لكن تخزين المتصفح (حتى لو مُشفّر) يظل عرضة نظرياً لإضافات المتصفح أو هجمات XSS، لذا لا ندّعي أنه آمن تماماً. ٢) وضع Backend Proxy (المشروع المنفصل في مجلد worker/): تبقى المفاتيح داخل Cloudflare Secrets على الخادم ولا تصل للمتصفح مطلقاً، كما يحل قيود CORS لبعض المزودين مثل NVIDIA NIM.'
              : '1) Local BYOK: Keys remain in your browser LocalStorage and are never committed to GitHub, but browser storage is never 100% immune to malicious extensions or XSS. 2) Backend Proxy (separate worker/ project): API keys live strictly in Cloudflare Worker Secrets and never touch the browser, while also solving CORS restrictions for providers like NVIDIA NIM.'}
          </p>
        </div>

        <div className="space-y-2 text-xs">
          <label className="block opacity-75">Cloudflare Worker Proxy URL</label>
          <div className="flex gap-2">
            <input
              type="url"
              value={settings.proxyUrl}
              onChange={(e) => updateSettings({ proxyUrl: e.target.value })}
              placeholder="https://omniai-hub-proxy.<your-subdomain>.workers.dev"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-700/40 bg-transparent font-mono"
            />
            <button
              onClick={testProxy}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              Test Proxy
            </button>
          </div>
          {proxyTestMsg && <div className="text-[11px] text-emerald-400">{proxyTestMsg}</div>}
        </div>

        <div className="space-y-2 pt-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.useProxyForCorsProviders}
              onChange={(e) => updateSettings({ useProxyForCorsProviders: e.target.checked })}
              className="accent-indigo-500"
            />
            <span>
              {settings.language === 'ar'
                ? 'استخدام Proxy تلقائياً للمزودين ذوي قيود CORS (مثل NVIDIA NIM / AnyAPI)'
                : 'Use Proxy automatically for CORS-restricted providers (NVIDIA NIM, AnyAPI)'}
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.useProxyForAllProviders}
              onChange={(e) => updateSettings({ useProxyForAllProviders: e.target.checked })}
              className="accent-indigo-500"
            />
            <span>
              {settings.language === 'ar'
                ? 'توجيه جميع مزودي السحابة عبر Proxy (لإخفاء المفاتيح في الخادم)'
                : 'Route all cloud providers through Backend Proxy'}
            </span>
          </label>
        </div>
      </div>

      {/* Danger / Reset */}
      <div className={cardCls}>
        <h2 className="text-sm font-bold flex items-center gap-2 text-rose-400">
          <Lock className="w-4 h-4" />
          <span>{settings.language === 'ar' ? 'إدارة البيانات المحلية' : 'Local Data Management'}</span>
        </h2>
        <button
          onClick={() => {
            if (window.confirm('Clear all saved API keys from LocalStorage?')) {
              localStorage.removeItem('omniai_hub_provider_states_v1');
              window.location.reload();
            }
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 text-rose-400 hover:bg-rose-500/15 text-xs font-semibold"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{settings.language === 'ar' ? 'حذف جميع مفاتيح API من المتصفح' : 'Delete All Saved API Keys'}</span>
        </button>
      </div>
    </div>
  );
}
