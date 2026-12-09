import { ModelAvailability, PricingTier } from '../../types';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';

export function PricingBadge({ tier }: { tier: PricingTier }) {
  const { settings } = useApp();
  const styles: Record<PricingTier, string> = {
    free: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    free_limited: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    trial_credit: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    paid: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    open_weight_local: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    unavailable_unverified: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border ${styles[tier]}`}>
      {t(settings.language, tier)}
    </span>
  );
}

export function AvailabilityBadge({ status }: { status: ModelAvailability }) {
  const { settings } = useApp();
  const labels: Record<ModelAvailability, { ar: string; en: string; fr: string; cls: string }> = {
    available: {
      ar: 'متاح وجاهز',
      en: 'Ready',
      fr: 'Prêt',
      cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    },
    needs_key: {
      ar: 'يحتاج API Key',
      en: 'Needs Key',
      fr: 'Clé requise',
      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    },
    rate_limited: {
      ar: 'محدود مؤقتاً (429)',
      en: 'Rate Limited',
      fr: 'Limité (429)',
      cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    },
    disabled: {
      ar: 'معطّل',
      en: 'Disabled',
      fr: 'Désactivé',
      cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    },
    demo: {
      ar: 'تجريبي Demo',
      en: 'Demo',
      fr: 'Démo',
      cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    },
    unknown: {
      ar: 'غير مؤكد',
      en: 'Unverified',
      fr: 'Non vérifié',
      cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    },
  };

  const info = labels[status] || labels.unknown;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border ${info.cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {info[settings.language]}
    </span>
  );
}
