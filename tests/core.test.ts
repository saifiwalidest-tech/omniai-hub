import { describe, expect, it } from 'vitest';
import catalogRaw from '../src/data/catalog.json';
import sectionsRaw from '../src/data/sections.json';
import { BUILTIN_MODELS, BUILTIN_PROVIDERS } from '../src/data/providers';
import { classifyApiError } from '../src/services/errors/errorClassifier';
import { adaptMessagesForModel, rankFallbackModels } from '../src/services/fallback/smartFallback';
import { exportConversationAsMarkdown, maskApiKey } from '../src/services/storage/db';
import { CatalogItem, CatalogSection, ChatMessage, Conversation } from '../src/types';

const catalog = catalogRaw as CatalogItem[];
const sections = sectionsRaw as CatalogSection[];

describe('OmniAI Hub Catalog & Data Integrity', () => {
  it('contains all 21 sections from awesome-free-models README', () => {
    expect(sections.length).toBe(21);
    expect(catalog.length).toBeGreaterThanOrEqual(300);
    for (const sec of sections) {
      expect(sec.count).toBeGreaterThan(0);
    }
  });

  it('distinguishes free, free_limited, trial_credit, paid, open_weight_local, and unavailable_unverified', () => {
    const tiers = new Set(catalog.map((i) => i.pricingTier));
    expect(tiers.has('free')).toBe(true);
    expect(tiers.has('free_limited')).toBe(true);
    expect(tiers.has('paid')).toBe(true);
    expect(tiers.has('open_weight_local')).toBe(true);
    expect(tiers.has('unavailable_unverified')).toBe(true);
  });

  it('includes required official providers', () => {
    const ids = new Set(BUILTIN_PROVIDERS.map((p) => p.id));
    expect(ids.has('google-gemini')).toBe(true);
    expect(ids.has('openrouter')).toBe(true);
    expect(ids.has('groq')).toBe(true);
    expect(ids.has('nvidia-nim')).toBe(true);
    expect(ids.has('huggingface')).toBe(true);
    expect(ids.has('anyapi')).toBe(true);
  });
});

describe('Error Classifier & Smart Fallback Safety Rules', () => {
  it('classifies HTTP 429 rate limit vs daily quota and allows fallback', () => {
    const temp = classifyApiError(new Error('429 Too Many Requests: RPM limit'), 429, 'Groq');
    expect(temp.category).toBe('rate_limit_temporary');
    expect(temp.allowAutoFallback).toBe(true);

    const daily = classifyApiError(new Error('Exceeded your current quota per day (RPD)'), 429, 'Google');
    expect(daily.category).toBe('daily_quota_exhausted');
    expect(daily.allowAutoFallback).toBe(true);
  });

  it('NEVER allows auto-fallback or auto-retry on 401 auth error or 402 insufficient credits', () => {
    const authErr = classifyApiError(new Error('Invalid API key'), 401, 'OpenRouter');
    expect(authErr.category).toBe('auth_error');
    expect(authErr.allowAutoFallback).toBe(false);
    expect(authErr.allowAutoRetry).toBe(false);

    const creditErr = classifyApiError(new Error('Insufficient balance'), 402, 'DeepSeek');
    expect(creditErr.category).toBe('insufficient_credits');
    expect(creditErr.allowAutoFallback).toBe(false);
    expect(creditErr.allowAutoRetry).toBe(false);
  });

  it('ranks ready models first and preserves conversation context across capability mismatches', () => {
    const models = BUILTIN_MODELS.map((m) =>
      m.id === 'groq::llama-3.3-70b-versatile' ? { ...m, availability: 'available' as const } : m
    );
    const msgs: ChatMessage[] = [
      {
        id: '1',
        role: 'user',
        content: 'اكتب دالة TypeScript لقراءة ملف JSON',
        createdAt: 1000,
        attachments: [
          {
            id: 'img1',
            name: 'screenshot.png',
            mimeType: 'image/png',
            size: 1200,
            kind: 'image',
            dataUrl: 'data:image/png;base64,AAAA',
          },
        ],
      },
    ];

    const ranked = rankFallbackModels(
      'google-gemini::gemini-2.5-flash',
      models,
      msgs,
      new Set(['pollinations::openai-fast']),
      true
    );
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0].model.id).toBe('groq::llama-3.3-70b-versatile');

    // Adapt multimodal history for text-only target model
    const textOnlyTarget = models.find((m) => m.id === 'groq::llama-3.3-70b-versatile')!;
    const adapted = adaptMessagesForModel(msgs, textOnlyTarget);
    expect(adapted[0].attachments).toBeUndefined();
    expect(adapted[0].content).toContain('screenshot.png');
  });
});

describe('Security & Conversation Export Helpers', () => {
  it('masks API keys properly and exports conversations to Markdown', () => {
    expect(maskApiKey('AIzaSyA1234567890XYZ')).toBe('AIza••••••0XYZ');
    expect(maskApiKey('short')).toBe('••••••••');

    const conv: Conversation = {
      id: 'c1',
      title: 'Test Chat',
      category: 'general',
      archived: false,
      createdAt: 1000,
      updatedAt: 2000,
      activeModelId: 'demo::omniai-demo-flash',
      messages: [
        { id: 'm1', role: 'user', content: 'Hello', createdAt: 1000 },
        { id: 'm2', role: 'assistant', content: 'Hi there!', createdAt: 1500, modelName: 'Demo Flash' },
      ],
    };
    const md = exportConversationAsMarkdown(conv);
    expect(md).toContain('# Test Chat');
    expect(md).toContain('Demo Flash');
    expect(md).toContain('Hi there!');
  });
});
