import { AIModel, AppSettings, ChatMessage, ProviderDefinition, ProviderUserState } from '../../types';
import { classifyApiError } from '../errors/errorClassifier';
import { adaptMessagesForModel } from '../fallback/smartFallback';

export interface CompletionRequest {
  provider: ProviderDefinition;
  providerState?: ProviderUserState;
  model: AIModel;
  messages: ChatMessage[];
  systemPrompt?: string;
  settings: AppSettings;
  signal?: AbortSignal;
  onToken?: (partialText: string) => void;
}

export interface CompletionResponse {
  text: string;
  latencyMs: number;
  isDemo: boolean;
}

export interface ProviderAdapter {
  testConnection(
    provider: ProviderDefinition,
    state: ProviderUserState | undefined,
    settings: AppSettings
  ): Promise<{ ok: boolean; message: string; modelsCount?: number }>;
  fetchModels(
    provider: ProviderDefinition,
    state: ProviderUserState | undefined,
    settings: AppSettings
  ): Promise<AIModel[]>;
  sendChat(req: CompletionRequest): Promise<CompletionResponse>;
}

function shouldUseProxy(provider: ProviderDefinition, settings: AppSettings, hasUserKey: boolean): boolean {
  if (!settings.proxyUrl.trim()) return false;
  if (provider.protocol === 'ollama' || provider.protocol === 'demo') return false;
  if (provider.baseUrl.startsWith('http://localhost') || provider.baseUrl.startsWith('http://127.0.0.1')) {
    return false;
  }
  if (settings.useProxyForAllProviders) return true;
  if (settings.useProxyForCorsProviders && !provider.corsFriendlyInBrowser) return true;
  // Hybrid mode: if user hasn't entered their own key for an api_key provider, route via proxy so server secrets can serve it
  if (!hasUserKey && provider.authMode === 'api_key') return true;
  return false;
}

export function resolveKeyPool(state: ProviderUserState | undefined): string[] {
  if (!state) return [];
  const raw: string[] = [];
  if (state.apiKey?.trim()) raw.push(state.apiKey.trim());
  if (Array.isArray(state.apiKeys)) {
    for (const k of state.apiKeys) {
      const trimmed = k.trim();
      if (trimmed && !raw.includes(trimmed)) raw.push(trimmed);
    }
  }
  return raw;
}

function buildUrlAndHeaders(
  provider: ProviderDefinition,
  endpointPath: string,
  state: ProviderUserState | undefined,
  settings: AppSettings,
  keyOverride?: string
): { url: string; headers: Record<string, string> } {
  const pool = resolveKeyPool(state);
  const idx = state?.activeKeyIndex && state.activeKeyIndex < pool.length ? state.activeKeyIndex : 0;
  const apiKey = keyOverride ?? pool[idx] ?? '';
  const baseUrl = (state?.customBaseUrl?.trim() || provider.baseUrl).replace(/\/+$/, '');
  const cleanPath = endpointPath.replace(/^\/+/, '');
  const useProxy = shouldUseProxy(provider, settings, Boolean(apiKey));

  if (useProxy) {
    const proxyBase = settings.proxyUrl.trim().replace(/\/+$/, '');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    // Only send user's BYOK key to user-configured proxy if they supplied one
    if (apiKey) {
      headers['X-User-Api-Key'] = apiKey;
    }
    return {
      url: `${proxyBase}/proxy/${provider.id}/${cleanPath}`,
      headers,
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (provider.protocol === 'gemini') {
    const sep = cleanPath.includes('?') ? '&' : '?';
    const url = apiKey ? `${baseUrl}/${cleanPath}${sep}key=${encodeURIComponent(apiKey)}` : `${baseUrl}/${cleanPath}`;
    return { url, headers };
  }

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  if (provider.id === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://omniai-hub';
    headers['X-Title'] = 'OmniAI Hub';
  }
  return {
    url: `${baseUrl}/${cleanPath}`,
    headers,
  };
}

async function parseErrorResponse(res: Response, providerName: string): Promise<never> {
  let msg = `HTTP ${res.status} ${res.statusText}`;
  try {
    const text = await res.text();
    if (text) {
      try {
        const json = JSON.parse(text);
        msg = json?.error?.message || json?.message || json?.detail || text;
      } catch {
        msg = text;
      }
    }
  } catch {
    // ignore body read error
  }
  const classified = classifyApiError(new Error(msg), res.status, providerName);
  const err = new Error(classified.rawMessage) as Error & { classified?: typeof classified; httpStatus?: number };
  err.classified = classified;
  err.httpStatus = res.status;
  throw err;
}

const geminiAdapter: ProviderAdapter = {
  async testConnection(provider, state, settings) {
    try {
      const models = await this.fetchModels(provider, state, settings);
      return {
        ok: true,
        message: `Connected (${models.length} models)`,
        modelsCount: models.length,
      };
    } catch (e: unknown) {
      const classified = classifyApiError(e, (e as { httpStatus?: number })?.httpStatus, provider.name);
      return { ok: false, message: classified.titleEn + ': ' + classified.rawMessage };
    }
  },

  async fetchModels(provider, state, settings) {
    const { url, headers } = buildUrlAndHeaders(provider, 'models', state, settings);
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) await parseErrorResponse(res, provider.name);
    const data = await res.json();
    const list: AIModel[] = [];
    for (const m of data.models || []) {
      const methods: string[] = m.supportedGenerationMethods || [];
      if (!methods.includes('generateContent')) continue;
      const rawId = String(m.name || '').replace(/^models\//, '');
      if (!rawId) continue;
      list.push({
        id: `${provider.id}::${rawId}`,
        modelId: rawId,
        name: m.displayName || rawId,
        company: 'Google',
        providerId: provider.id,
        providerName: provider.name,
        type: rawId.includes('pro') || rawId.includes('thinking') ? 'reasoning' : 'multimodal',
        pricingTier: 'free_limited',
        knownLimit: 'Rate-limited free tier in Google AI Studio',
        contextLength: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : null,
        availability: state?.enabled !== false && state?.apiKey ? 'available' : 'needs_key',
        capabilities: ['chat', 'coding', 'reasoning', 'vision', 'files', 'arabic', 'writing', 'long_context', 'multilingual'],
        openWeight: false,
        license: 'Proprietary',
        localRunnable: false,
        noCardVerified: true,
        noPhoneVerified: null,
        supportsStreaming: true,
        supportsImages: true,
        supportsFiles: true,
        supportsAudio: true,
        qualityRank: rawId.includes('flash') ? 93 : 86,
      });
    }
    return list;
  },

  async sendChat({ provider, providerState, model, messages, systemPrompt, settings, signal, onToken }) {
    const start = performance.now();
    const adapted = adaptMessagesForModel(messages, model, systemPrompt);

    const sysMsg = adapted.find((m) => m.role === 'system')?.content;
    const contents = adapted
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const parts: Array<Record<string, unknown>> = [];
        if (m.content) parts.push({ text: m.content });
        if (m.attachments) {
          for (const att of m.attachments) {
            if (att.kind === 'image' && att.dataUrl) {
              const base64 = att.dataUrl.split(',')[1] || '';
              parts.push({
                inlineData: {
                  mimeType: att.mimeType || 'image/png',
                  data: base64,
                },
              });
            }
          }
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: parts.length > 0 ? parts : [{ text: ' ' }],
        };
      });

    const body: Record<string, unknown> = { contents };
    if (sysMsg) {
      body.systemInstruction = { parts: [{ text: sysMsg }] };
    }

    const endpoint = settings.streamResponses
      ? `models/${model.modelId}:streamGenerateContent?alt=sse`
      : `models/${model.modelId}:generateContent`;

    const keyPool = resolveKeyPool(providerState);
    const orderedKeys = keyPool.length > 0 ? keyPool : [''];
    let res: Response | null = null;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < orderedKeys.length; attempt++) {
      const { url, headers } = buildUrlAndHeaders(
        provider,
        endpoint,
        providerState,
        settings,
        orderedKeys[attempt]
      );
      const attemptRes = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
      });
      if (attemptRes.ok) {
        res = attemptRes;
        break;
      }
      if (attemptRes.status === 429 && attempt < orderedKeys.length - 1) {
        lastErr = attemptRes;
        continue;
      }
      await parseErrorResponse(attemptRes, provider.name);
    }
    if (!res) {
      if (lastErr instanceof Response) await parseErrorResponse(lastErr, provider.name);
      throw new Error('Request failed across configured Gemini key pool');
    }

    if (settings.streamResponses && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const chunkText =
              parsed?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
            if (chunkText) {
              fullText += chunkText;
              onToken?.(fullText);
            }
          } catch {
            // ignore partial JSON line
          }
        }
      }
      return { text: fullText, latencyMs: Math.round(performance.now() - start), isDemo: false };
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
    return { text, latencyMs: Math.round(performance.now() - start), isDemo: false };
  },
};

const openaiCompatibleAdapter: ProviderAdapter = {
  async testConnection(provider, state, settings) {
    try {
      const models = await this.fetchModels(provider, state, settings);
      return {
        ok: true,
        message: `Connected (${models.length} models)`,
        modelsCount: models.length,
      };
    } catch (e: unknown) {
      const classified = classifyApiError(e, (e as { httpStatus?: number })?.httpStatus, provider.name);
      return { ok: false, message: classified.titleEn + ': ' + classified.rawMessage };
    }
  },

  async fetchModels(provider, state, settings) {
    const { url, headers } = buildUrlAndHeaders(
      provider,
      provider.modelsPath || 'models',
      state,
      settings
    );
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) await parseErrorResponse(res, provider.name);
    const data = await res.json();
    const items = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    return items.slice(0, 120).map((m: Record<string, unknown>): AIModel => {
      const id = String(m.id || m.name || '');
      const pricing = m.pricing as Record<string, unknown> | undefined;
      const isFreeOpenRouter =
        id.endsWith(':free') ||
        id === 'openrouter/free' ||
        (pricing && String(pricing.prompt) === '0' && String(pricing.completion) === '0');
      const ctx = typeof m.context_length === 'number' ? m.context_length : null;
      return {
        id: `${provider.id}::${id}`,
        modelId: id,
        name: String(m.name || id),
        company: id.includes('/') ? id.split('/')[0] : provider.name,
        providerId: provider.id,
        providerName: provider.name,
        type: id.toLowerCase().includes('code') || id.toLowerCase().includes('coder') ? 'code' : id.toLowerCase().includes('r1') || id.toLowerCase().includes('reason') ? 'reasoning' : 'text',
        pricingTier: isFreeOpenRouter ? 'free_limited' : provider.pricingTier,
        knownLimit: isFreeOpenRouter ? '$0/token (rate-limited)' : provider.knownLimits || null,
        contextLength: ctx,
        availability: state?.enabled !== false ? 'available' : 'disabled',
        capabilities: ['chat', 'coding', 'writing', ...(ctx && ctx >= 64000 ? (['long_context'] as const) : [])],
        openWeight: /llama|qwen|deepseek|mistral|gemma|phi/i.test(id),
        license: null,
        localRunnable: /llama|qwen|deepseek|mistral|gemma|phi/i.test(id),
        noCardVerified: provider.noCardVerified,
        noPhoneVerified: provider.noPhoneVerified,
        supportsStreaming: true,
        supportsImages: /vision|vl|multimodal|gemini|gpt-4o/i.test(id),
        supportsFiles: true,
        supportsAudio: false,
        qualityRank: isFreeOpenRouter ? 82 : 78,
      };
    });
  },

  async sendChat({ provider, providerState, model, messages, systemPrompt, settings, signal, onToken }) {
    const start = performance.now();
    const adapted = adaptMessagesForModel(messages, model, systemPrompt);

    const apiMessages = adapted.map((m) => {
      if (m.role === 'user' && m.attachments?.some((a) => a.kind === 'image' && a.dataUrl)) {
        const contentParts: Array<Record<string, unknown>> = [{ type: 'text', text: m.content || ' ' }];
        for (const att of m.attachments) {
          if (att.kind === 'image' && att.dataUrl) {
            contentParts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
          }
        }
        return { role: m.role, content: contentParts };
      }
      return { role: m.role, content: m.content };
    });

    const payload = {
      model: model.modelId,
      messages: apiMessages,
      stream: settings.streamResponses,
    };

    const keyPool = resolveKeyPool(providerState);
    const startIdx =
      providerState?.activeKeyIndex && providerState.activeKeyIndex < keyPool.length
        ? providerState.activeKeyIndex
        : 0;
    const orderedKeys =
      keyPool.length > 0
        ? [...keyPool.slice(startIdx), ...keyPool.slice(0, startIdx)]
        : [''];

    let res: Response | null = null;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < orderedKeys.length; attempt++) {
      const candidateKey = orderedKeys[attempt];
      const { url, headers } = buildUrlAndHeaders(
        provider,
        provider.chatPath || 'chat/completions',
        providerState,
        settings,
        candidateKey
      );
      const attemptRes = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal,
      });

      if (attemptRes.ok) {
        res = attemptRes;
        break;
      }

      // Only rotate to next key in pool on 429 rate-limit / quota errors; never loop on 401/402/403
      if (attemptRes.status === 429 && attempt < orderedKeys.length - 1) {
        lastErr = attemptRes;
        continue;
      }

      await parseErrorResponse(attemptRes, provider.name);
    }

    if (!res) {
      if (lastErr instanceof Response) {
        await parseErrorResponse(lastErr, provider.name);
      }
      throw new Error('Request failed across configured key pool');
    }

    if (settings.streamResponses && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const chunk = trimmed.slice(5).trim();
          if (!chunk || chunk === '[DONE]') continue;
          try {
            const parsed = JSON.parse(chunk);
            const delta = parsed?.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              onToken?.(fullText);
            }
          } catch {
            // ignore incomplete JSON line
          }
        }
      }
      if (!fullText) {
        // Fallback if stream yielded no delta
        return { text: '', latencyMs: Math.round(performance.now() - start), isDemo: false };
      }
      return { text: fullText, latencyMs: Math.round(performance.now() - start), isDemo: false };
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { text, latencyMs: Math.round(performance.now() - start), isDemo: false };
  },
};

const ollamaAdapter: ProviderAdapter = {
  async testConnection(provider, state, settings) {
    try {
      const models = await this.fetchModels(provider, state, settings);
      return { ok: true, message: `Ollama running (${models.length} local models)`, modelsCount: models.length };
    } catch (e: unknown) {
      const classified = classifyApiError(e, undefined, provider.name);
      return { ok: false, message: classified.titleEn + ' — Ensure Ollama is running with OLLAMA_ORIGINS=*' };
    }
  },

  async fetchModels(provider, state) {
    const base = (state?.customBaseUrl?.trim() || provider.baseUrl).replace(/\/+$/, '');
    const res = await fetch(`${base}/api/tags`);
    if (!res.ok) await parseErrorResponse(res, provider.name);
    const data = await res.json();
    return (data.models || []).map((m: { name: string }): AIModel => ({
      id: `${provider.id}::${m.name}`,
      modelId: m.name,
      name: `${m.name} (Local)`,
      company: 'Ollama Local',
      providerId: provider.id,
      providerName: provider.name,
      type: m.name.includes('coder') ? 'code' : 'text',
      pricingTier: 'open_weight_local',
      knownLimit: 'Unlimited local hardware',
      contextLength: null,
      availability: 'available',
      capabilities: ['chat', 'coding', 'local'],
      openWeight: true,
      license: 'Open-Weight',
      localRunnable: true,
      noCardVerified: true,
      noPhoneVerified: true,
      supportsStreaming: true,
      supportsImages: /llava|vision|gemma3|qwen2\.5vl/i.test(m.name),
      supportsFiles: true,
      supportsAudio: false,
      qualityRank: 75,
    }));
  },

  async sendChat({ provider, providerState, model, messages, systemPrompt, settings, signal, onToken }) {
    const start = performance.now();
    const base = (providerState?.customBaseUrl?.trim() || provider.baseUrl).replace(/\/+$/, '');
    const adapted = adaptMessagesForModel(messages, model, systemPrompt);

    const ollamaMsgs = adapted.map((m) => ({
      role: m.role,
      content: m.content,
      images: m.attachments
        ?.filter((a) => a.kind === 'image' && a.dataUrl)
        .map((a) => a.dataUrl!.split(',')[1])
        .filter(Boolean),
    }));

    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model.modelId,
        messages: ollamaMsgs,
        stream: settings.streamResponses,
      }),
      signal,
    });
    if (!res.ok) await parseErrorResponse(res, provider.name);

    if (settings.streamResponses && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed?.message?.content) {
              fullText += parsed.message.content;
              onToken?.(fullText);
            }
          } catch {
            // ignore
          }
        }
      }
      return { text: fullText, latencyMs: Math.round(performance.now() - start), isDemo: false };
    }

    const data = await res.json();
    return { text: data?.message?.content || '', latencyMs: Math.round(performance.now() - start), isDemo: false };
  },
};

const demoAdapter: ProviderAdapter = {
  async testConnection() {
    return { ok: true, message: 'Demo Sandbox Active (Simulated)', modelsCount: 2 };
  },

  async fetchModels() {
    return [];
  },

  async sendChat({ model, messages, signal, onToken }) {
    const start = performance.now();
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const prompt = lastUser?.content || '';

    // Allow users/tests to trigger an authentic simulated 429 error to verify Smart Fallback!
    if (prompt.trim().toLowerCase().includes('/simulate-429')) {
      const err = new Error('Simulated HTTP 429: Free tier rate limit / daily quota exceeded for testing Smart Fallback.') as Error & {
        httpStatus?: number;
      };
      err.httpStatus = 429;
      throw err;
    }

    const hasArabic = /[\u0600-\u06FF]/.test(prompt);
    const contextCount = messages.filter((m) => m.role !== 'system').length;
    const simulatedText = hasArabic
      ? `> **[وضع العرض التجريبي Demo Mode]** — هذا رد محاكى من \`${model.name}\` وليس من API حقيقي. أضف مفتاح API مجاني في قسم **مزودو API** لتشغيل الردود الحقيقية.\n\n**ملخص السياق المستلم:** ${contextCount} رسائل في المحادثة.\n\nتلقيت رسالتك:\n> ${prompt.slice(0, 180)}\n\n💡 **تلميح لاختبار الانتقال الذكي (Smart Fallback):** أرسل \`/simulate-429\` لمحاكاة انتهاء الحصة ومشاهدة انتقال المحادثة تلقائياً إلى النموذج البديل مع الحفاظ على كامل السياق!`
      : `> **[DEMO MODE]** — Simulated response from \`${model.name}\`. Add a free API key in **Free API Providers** for live inference.\n\n**Preserved conversation turns:** ${contextCount}\n\nReceived prompt: \`${prompt.slice(0, 160)}\`\n\n💡 **Tip:** Send \`/simulate-429\` to test error classification and Smart Fallback context transfer!`;

    // Stream word by word cleanly
    let current = '';
    const tokens = simulatedText.split(' ');
    for (const tok of tokens) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      current += (current ? ' ' : '') + tok;
      onToken?.(current);
      await new Promise((r) => setTimeout(r, 18));
    }

    return { text: simulatedText, latencyMs: Math.round(performance.now() - start), isDemo: true };
  },
};

export function getAdapterForProvider(provider: ProviderDefinition): ProviderAdapter {
  switch (provider.protocol) {
    case 'gemini':
      return geminiAdapter;
    case 'ollama':
      return ollamaAdapter;
    case 'demo':
      return demoAdapter;
    case 'openai-compatible':
    case 'cohere':
    default:
      return openaiCompatibleAdapter;
  }
}
