export interface Env {
  ALLOWED_ORIGINS?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  PROXY_ACCESS_TOKEN?: string;
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GROQ_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  HUGGINGFACE_API_KEY?: string;
  ANYAPI_API_KEY?: string;
  MISTRAL_API_KEY?: string;
  COHERE_API_KEY?: string;
  OVHCLOUD_API_KEY?: string;
  SILICONFLOW_API_KEY?: string;
}

const PROVIDER_UPSTREAMS: Record<string, { baseUrl: string; secretKey: keyof Env; style: 'openai' | 'gemini' }> = {
  'google-gemini': {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    secretKey: 'GEMINI_API_KEY',
    style: 'gemini',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    secretKey: 'OPENROUTER_API_KEY',
    style: 'openai',
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    secretKey: 'GROQ_API_KEY',
    style: 'openai',
  },
  'nvidia-nim': {
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    secretKey: 'NVIDIA_API_KEY',
    style: 'openai',
  },
  huggingface: {
    baseUrl: 'https://router.huggingface.co/v1',
    secretKey: 'HUGGINGFACE_API_KEY',
    style: 'openai',
  },
  anyapi: {
    baseUrl: 'https://api.anyapi.ai/v1',
    secretKey: 'ANYAPI_API_KEY',
    style: 'openai',
  },
  mistral: {
    baseUrl: 'https://api.mistral.ai/v1',
    secretKey: 'MISTRAL_API_KEY',
    style: 'openai',
  },
  cohere: {
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    secretKey: 'COHERE_API_KEY',
    style: 'openai',
  },
  llm7: {
    baseUrl: 'https://api.llm7.io/v1',
    secretKey: 'LLM7_API_KEY',
    style: 'openai',
  },
  pollinations: {
    baseUrl: 'https://text.pollinations.ai',
    secretKey: 'POLLINATIONS_API_KEY',
    style: 'openai',
  },
  ovhcloud: {
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    secretKey: 'OVHCLOUD_API_KEY',
    style: 'openai',
  },
  siliconflow: {
    baseUrl: 'https://api.siliconflow.com/v1',
    secretKey: 'SILICONFLOW_API_KEY',
    style: 'openai',
  },
};

// Best-effort in-memory sliding window per Worker isolate
const rateWindow = new Map<string, { count: number; resetAt: number }>();

function corsHeaders(origin: string | null, allowedRaw: string | undefined): Record<string, string> {
  const allowed = (allowedRaw || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin =
    allowed.includes('*') || (origin && allowed.includes(origin)) ? origin || '*' : allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Proxy-Token, X-User-Api-Key',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const headers = corsHeaders(origin, env.ALLOWED_ORIGINS);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    // Optional origin check
    if (origin && env.ALLOWED_ORIGINS && !env.ALLOWED_ORIGINS.includes('*')) {
      const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
      if (!allowed.includes(origin)) {
        return Response.json({ error: 'Origin not allowed' }, { status: 403, headers });
      }
    }

    // Optional proxy access token check
    if (env.PROXY_ACCESS_TOKEN) {
      const provided = request.headers.get('X-Proxy-Token');
      if (provided !== env.PROXY_ACCESS_TOKEN) {
        return Response.json({ error: 'Unauthorized proxy token' }, { status: 401, headers });
      }
    }

    // Basic per-IP rate limit
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limit = Number(env.RATE_LIMIT_PER_MINUTE || '30');
    const now = Date.now();
    const record = rateWindow.get(ip);
    if (!record || now > record.resetAt) {
      rateWindow.set(ip, { count: 1, resetAt: now + 60_000 });
    } else {
      record.count += 1;
      if (record.count > limit) {
        return Response.json({ error: 'Proxy rate limit exceeded' }, { status: 429, headers });
      }
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      const configuredProviders = Object.entries(PROVIDER_UPSTREAMS)
        .filter(([, cfg]) => Boolean(env[cfg.secretKey]))
        .map(([id]) => id);
      return Response.json({ ok: true, configuredProviders }, { headers });
    }

    // Expected path: /proxy/<providerId>/<rest-of-path>
    const match = url.pathname.match(/^\/proxy\/([^/]+)\/(.+)$/);
    if (!match) {
      return Response.json({ error: 'Invalid proxy route. Use /proxy/<providerId>/<endpoint>' }, { status: 400, headers });
    }

    const [, providerId, upstreamPath] = match;
    const provider = PROVIDER_UPSTREAMS[providerId];
    if (!provider) {
      return Response.json({ error: `Unknown provider: ${providerId}` }, { status: 404, headers });
    }

    // User BYOK key (X-User-Api-Key) overrides server secret when supplied;
    // otherwise falls back automatically to server-side Cloudflare Secrets (supports comma-separated multi-keys).
    const serverRaw = (env[provider.secretKey] as string | undefined) || '';
    const clientRaw = request.headers.get('X-User-Api-Key') || '';
    const keyPool = (clientRaw || serverRaw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (keyPool.length === 0 && providerId !== 'ovhcloud') {
      return Response.json(
        { error: `No API key configured on Worker or provided for ${providerId}` },
        { status: 401, headers }
      );
    }

    const requestBodyText =
      request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text();

    const orderedKeys = keyPool.length > 0 ? keyPool : [''];
    let upstreamRes: Response | null = null;

    for (let i = 0; i < orderedKeys.length; i++) {
      const apiKey = orderedKeys[i];
      const targetUrl = new URL(`${provider.baseUrl}/${upstreamPath}`);
      url.searchParams.forEach((v, k) => {
        if (k !== 'key') targetUrl.searchParams.set(k, v);
      });

      const upstreamHeaders = new Headers();
      upstreamHeaders.set('Content-Type', 'application/json');
      if (provider.style === 'gemini') {
        if (apiKey) targetUrl.searchParams.set('key', apiKey);
      } else if (apiKey) {
        upstreamHeaders.set('Authorization', `Bearer ${apiKey}`);
      }

      const attempt = await fetch(targetUrl.toString(), {
        method: request.method,
        headers: upstreamHeaders,
        body: requestBodyText,
      });

      upstreamRes = attempt;
      if (attempt.status !== 429 || i === orderedKeys.length - 1) {
        break;
      }
    }

    if (!upstreamRes) {
      return Response.json({ error: 'Upstream proxy error' }, { status: 502, headers });
    }

    const responseHeaders = new Headers(headers);
    const contentType = upstreamRes.headers.get('Content-Type');
    if (contentType) responseHeaders.set('Content-Type', contentType);

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  },
};
