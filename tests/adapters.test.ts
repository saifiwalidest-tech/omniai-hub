import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_MODELS, BUILTIN_PROVIDERS } from '../src/data/providers';
import { DEFAULT_SETTINGS } from '../src/services/storage/db';
import { getAdapterForProvider } from '../src/services/providers/adapter';
import { ChatMessage } from '../src/types';

describe('Provider Adapters & Demo Sandbox', () => {
  it('DemoAdapter streams a clearly labeled simulated response and throws 429 on /simulate-429', async () => {
    const demoProvider = BUILTIN_PROVIDERS.find((p) => p.id === 'demo')!;
    const demoModel = BUILTIN_MODELS.find((m) => m.id === 'demo::omniai-demo-flash')!;
    const adapter = getAdapterForProvider(demoProvider);

    const streamedChunks: string[] = [];
    const okMessages: ChatMessage[] = [
      { id: 'u1', role: 'user', content: 'مرحبا كيف حالك؟', createdAt: Date.now() },
    ];
    const res = await adapter.sendChat({
      provider: demoProvider,
      model: demoModel,
      messages: okMessages,
      settings: DEFAULT_SETTINGS,
      onToken: (text) => streamedChunks.push(text),
    });

    expect(res.isDemo).toBe(true);
    expect(res.text).toContain('Demo Mode');
    expect(streamedChunks.length).toBeGreaterThan(1);

    await expect(
      adapter.sendChat({
        provider: demoProvider,
        model: demoModel,
        messages: [{ id: 'u2', role: 'user', content: '/simulate-429', createdAt: Date.now() }],
        settings: DEFAULT_SETTINGS,
      })
    ).rejects.toMatchObject({ httpStatus: 429 });
  });

  it('OpenAICompatibleAdapter classifies upstream 429 & 401 errors properly via mocked fetch', async () => {
    const groqProvider = BUILTIN_PROVIDERS.find((p) => p.id === 'groq')!;
    const groqModel = BUILTIN_MODELS.find((m) => m.id === 'groq::llama-3.3-70b-versatile')!;
    const adapter = getAdapterForProvider(groqProvider);

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Rate limit exceeded per minute' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      adapter.sendChat({
        provider: groqProvider,
        providerState: { providerId: 'groq', apiKey: 'gsk_test', enabled: true, status: 'connected' },
        model: groqModel,
        messages: [{ id: 'u1', role: 'user', content: 'hi', createdAt: Date.now() }],
        settings: { ...DEFAULT_SETTINGS, streamResponses: false },
      })
    ).rejects.toMatchObject({
      httpStatus: 429,
      classified: { category: 'rate_limit_temporary', allowAutoFallback: true },
    });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      adapter.sendChat({
        provider: groqProvider,
        providerState: { providerId: 'groq', apiKey: 'bad', enabled: true, status: 'error' },
        model: groqModel,
        messages: [{ id: 'u1', role: 'user', content: 'hi', createdAt: Date.now() }],
        settings: { ...DEFAULT_SETTINGS, streamResponses: false },
      })
    ).rejects.toMatchObject({
      httpStatus: 401,
      classified: { category: 'auth_error', allowAutoFallback: false, allowAutoRetry: false },
    });

    vi.unstubAllGlobals();
  });
});
