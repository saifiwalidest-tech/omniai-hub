import { ClassifiedError, ErrorCategory } from '../../types';

export function classifyApiError(
  error: unknown,
  httpStatus?: number,
  providerName?: string
): ClassifiedError {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return {
      category: 'aborted',
      rawMessage: 'Request aborted by user.',
      titleAr: 'تم إيقاف التوليد',
      titleEn: 'Generation stopped',
      titleFr: 'Génération arrêtée',
      adviceAr: 'تم إيقاف الطلب بناءً على رغبتك.',
      adviceEn: 'Generation was cancelled.',
      adviceFr: 'La génération a été annulée.',
      shouldOfferFallback: false,
      allowAutoFallback: false,
      allowAutoRetry: false,
    };
  }

  const rawMessage =
    error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error);
  const low = rawMessage.toLowerCase();

  // 1. Authentication / Invalid Key (401 / 403) - NEVER auto-retry or silently switch
  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    low.includes('invalid api key') ||
    low.includes('incorrect api key') ||
    low.includes('api_key_invalid') ||
    low.includes('unauthorized') ||
    low.includes('authentication')
  ) {
    return {
      category: 'auth_error',
      httpStatus,
      rawMessage,
      titleAr: 'خطأ في المصادقة أو مفتاح API',
      titleEn: 'Authentication / API Key Error',
      titleFr: 'Erreur d’authentification / Clé API',
      adviceAr: `تحقق من صحة مفتاح API الخاص بـ ${providerName || 'المزود'} في صفحة المزودين. لن يقوم النظام بإعادة المحاولة تلقائياً لحماية حسابك.`,
      adviceEn: `Verify your API key for ${providerName || 'this provider'}. Automatic retries are disabled for auth errors.`,
      adviceFr: `Vérifiez votre clé API pour ${providerName || 'ce fournisseur'}. Aucune tentative automatique ne sera effectuée.`,
      shouldOfferFallback: true,
      allowAutoFallback: false,
      allowAutoRetry: false,
    };
  }

  // 2. Insufficient credits / billing (402) - NEVER loop
  if (
    httpStatus === 402 ||
    low.includes('insufficient') ||
    low.includes('credit') ||
    low.includes('balance') ||
    low.includes('payment required') ||
    low.includes('billing')
  ) {
    return {
      category: 'insufficient_credits',
      httpStatus,
      rawMessage,
      titleAr: 'نفاد الرصيد أو يتطلب شحناً',
      titleEn: 'Insufficient Credits / Billing Required',
      titleFr: 'Crédits insuffisants / Paiement requis',
      adviceAr: `هذا الحساب أو النموذج لدى ${providerName || 'المزود'} يفتقر إلى رصيد كافٍ. يمكنك اختيار نموذج مجاني بديل يدوياً أو شحن الرصيد.`,
      adviceEn: `Insufficient balance on ${providerName || 'this provider'}. Switch manually to a free model or top up credits.`,
      adviceFr: `Solde insuffisant sur ${providerName || 'ce fournisseur'}. Choisissez un modèle gratuit manuellement.`,
      shouldOfferFallback: true,
      allowAutoFallback: false,
      allowAutoRetry: false,
    };
  }

  // 3. Daily quota exhausted vs temporary rate limit (429 / RESOURCE_EXHAUSTED)
  const isQuotaOrRate =
    httpStatus === 429 ||
    low.includes('429') ||
    low.includes('rate limit') ||
    low.includes('rate_limit') ||
    low.includes('too many requests') ||
    low.includes('quota') ||
    low.includes('resource_exhausted') ||
    low.includes('tokens per day') ||
    low.includes('requests per day');

  if (isQuotaOrRate) {
    const isDaily =
      low.includes('daily') ||
      low.includes('per day') ||
      low.includes('rpd') ||
      low.includes('tpd') ||
      low.includes('quota exceeded') ||
      low.includes('exceeded your current quota');

    const category: ErrorCategory = isDaily ? 'daily_quota_exhausted' : 'rate_limit_temporary';
    return {
      category,
      httpStatus: httpStatus || 429,
      rawMessage,
      titleAr: isDaily ? 'انتهت الحصة اليومية المجانية' : 'تجاوز حد الطلبات المؤقت (Rate Limit)',
      titleEn: isDaily ? 'Daily Free Quota Exhausted' : 'Temporary Rate Limit Reached (429)',
      titleFr: isDaily ? 'Quota journalier épuisé' : 'Limite de requêtes temporaire (429)',
      adviceAr: isDaily
        ? `استنفد ${providerName || 'هذا المزود'} حصته اليومية. انتقل إلى نموذج بديل لمواصلة نفس المحادثة دون فقدان السياق.`
        : `تم الوصول إلى حد الطلبات في الدقيقة لدى ${providerName || 'المزود'}. يمكنك الانتظار قليلاً أو الانتقال فوراً لنموذج بديل.`,
      adviceEn: isDaily
        ? `Daily quota exhausted on ${providerName || 'provider'}. Switch to an alternative model to preserve context and continue.`
        : `Temporary rate limit reached on ${providerName || 'provider'}. Wait briefly or switch to a fallback model.`,
      adviceFr: isDaily
        ? `Quota journalier épuisé sur ${providerName || 'ce fournisseur'}. Basculez vers un modèle alternatif.`
        : `Limite temporaire atteinte sur ${providerName || 'ce fournisseur'}. Patientez ou basculez vers un modèle alternatif.`,
      shouldOfferFallback: true,
      allowAutoFallback: true,
      allowAutoRetry: !isDaily,
    };
  }

  // 4. Context too long
  if (
    low.includes('context length') ||
    low.includes('maximum context') ||
    low.includes('too many tokens') ||
    low.includes('token limit')
  ) {
    return {
      category: 'context_too_long',
      httpStatus,
      rawMessage,
      titleAr: 'المحادثة أطول من سياق النموذج',
      titleEn: 'Context Window Exceeded',
      titleFr: 'Fenêtre de contexte dépassée',
      adviceAr: 'انتقل إلى نموذج بسياق أطول (مثل Gemini 2.5 Flash بسياق 1M) أو ابدأ محادثة جديدة.',
      adviceEn: 'Switch to a long-context model (e.g. Gemini 2.5 Flash 1M) or trim older messages.',
      adviceFr: 'Passez à un modèle à long contexte (ex: Gemini 2.5 Flash 1M).',
      shouldOfferFallback: true,
      allowAutoFallback: true,
      allowAutoRetry: false,
    };
  }

  // 5. Model not found / deprecated
  if (httpStatus === 404 || low.includes('model not found') || low.includes('does not exist')) {
    return {
      category: 'model_not_found',
      httpStatus: httpStatus || 404,
      rawMessage,
      titleAr: 'النموذج غير متوفر أو تغيّر معرفه',
      titleEn: 'Model Not Found or Unavailable',
      titleFr: 'Modèle introuvable ou indisponible',
      adviceAr: 'اضغط "جلب النماذج" في صفحة المزود لتحديث القائمة أو اختر نموذجاً بديلاً.',
      adviceEn: 'Click "Fetch Models" on the provider card to refresh live IDs or pick another model.',
      adviceFr: 'Actualisez les modèles du fournisseur ou choisissez un autre modèle.',
      shouldOfferFallback: true,
      allowAutoFallback: false,
      allowAutoRetry: false,
    };
  }

  // 6. CORS or Network error
  if (
    low.includes('failed to fetch') ||
    low.includes('networkerror') ||
    low.includes('cors') ||
    low.includes('load failed')
  ) {
    return {
      category: 'cors_or_network',
      httpStatus,
      rawMessage,
      titleAr: 'تعذر الاتصال المباشر (شبكة أو سياسة CORS)',
      titleEn: 'Network or Browser CORS Restriction',
      titleFr: 'Erreur réseau ou restriction CORS',
      adviceAr:
        'بعض المزودين (مثل NVIDIA NIM أو localhost دون إعداد CORS) يمنعون الطلبات المباشرة من المتصفح. استخدم خادم Cloudflare Worker Proxy في الإعدادات أو اختر مزوداً يدعم المتصفح مباشرة.',
      adviceEn:
        'Some providers block direct browser CORS calls. Configure the optional Cloudflare Worker Proxy in Settings or switch to a browser-friendly provider.',
      adviceFr:
        'Certains fournisseurs bloquent CORS depuis le navigateur. Configurez le Proxy Cloudflare Worker ou changez de fournisseur.',
      shouldOfferFallback: true,
      allowAutoFallback: false,
      allowAutoRetry: true,
    };
  }

  // 7. Server error (5xx)
  if (httpStatus && httpStatus >= 500) {
    return {
      category: 'server_error',
      httpStatus,
      rawMessage,
      titleAr: `خطأ مؤقت من خادم المزود (${httpStatus})`,
      titleEn: `Upstream Provider Server Error (${httpStatus})`,
      titleFr: `Erreur serveur du fournisseur (${httpStatus})`,
      adviceAr: 'المزود يواجه ضغطاً تقنياً حالياً. يمكنك إعادة المحاولة أو الانتقال لنموذج بديل.',
      adviceEn: 'Upstream provider returned a server error. Retry or switch to another provider.',
      adviceFr: 'Le serveur distant rencontre une erreur. Réessayez ou changez de fournisseur.',
      shouldOfferFallback: true,
      allowAutoFallback: true,
      allowAutoRetry: true,
    };
  }

  return {
    category: 'unknown',
    httpStatus,
    rawMessage,
    titleAr: 'حدث خطأ أثناء الاتصال بالنموذج',
    titleEn: 'Model Request Error',
    titleFr: 'Erreur lors de la requête',
    adviceAr: rawMessage,
    adviceEn: rawMessage,
    adviceFr: rawMessage,
    shouldOfferFallback: true,
    allowAutoFallback: false,
    allowAutoRetry: true,
  };
}
