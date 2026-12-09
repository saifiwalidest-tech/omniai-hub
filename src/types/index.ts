export type Language = 'ar' | 'en' | 'fr';
export type ThemeMode = 'dark' | 'light';

export type AppSectionId =
  | 'dashboard'
  | 'chat'
  | 'compare'
  | 'models'
  | 'providers'
  | 'routers'
  | 'media'
  | 'audio'
  | 'coding'
  | 'local'
  | 'agents'
  | 'rag'
  | 'tools'
  | 'leaderboards'
  | 'learning'
  | 'settings';

export type PricingTier =
  | 'free'
  | 'free_limited'
  | 'trial_credit'
  | 'paid'
  | 'open_weight_local'
  | 'unavailable_unverified';

export type ModelCapability =
  | 'chat'
  | 'coding'
  | 'reasoning'
  | 'vision'
  | 'files'
  | 'audio'
  | 'arabic'
  | 'research'
  | 'writing'
  | 'long_context'
  | 'local'
  | 'agents'
  | 'rag'
  | 'video'
  | 'multilingual';

export interface CatalogSection {
  id: string;
  order: number;
  icon: string;
  ar: string;
  en: string;
  fr: string;
  appSection: AppSectionId;
  count: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  url: string;
  repoUrl: string | null;
  sectionId: string;
  sectionName: string;
  sectionNameAr: string;
  appSection: AppSectionId;
  description: string;
  pricingTier: PricingTier;
  license: string | null;
  contextWindow: string | null;
  stars: string | null;
  capabilities: string[];
  noCardMentioned: boolean;
  hasCautionNote: boolean;
  lastChecked: string;
}

export type ProviderId =
  | 'pollinations'
  | 'google-gemini'
  | 'openrouter'
  | 'groq'
  | 'nvidia-nim'
  | 'huggingface'
  | 'anyapi'
  | 'mistral'
  | 'cohere'
  | 'llm7'
  | 'ovhcloud'
  | 'siliconflow'
  | 'ollama-local'
  | 'lmstudio-local'
  | 'demo'
  | `custom-${string}`;

export type ProviderAuthMode = 'api_key' | 'optional_key' | 'local_none' | 'demo';
export type ConnectionStatus = 'unconfigured' | 'connected' | 'error' | 'disabled' | 'testing' | 'demo';

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  nameAr: string;
  protocol: 'gemini' | 'openai-compatible' | 'cohere' | 'ollama' | 'demo';
  baseUrl: string;
  chatPath?: string;
  modelsPath?: string;
  officialUrl: string;
  apiKeyUrl: string;
  descriptionAr: string;
  descriptionEn: string;
  descriptionFr: string;
  pricingTier: PricingTier;
  knownLimits: string;
  noCardVerified: boolean | null;
  noPhoneVerified: boolean | null;
  authMode: ProviderAuthMode;
  corsFriendlyInBrowser: boolean;
  corsNote?: string;
  isCustom?: boolean;
}

export interface ProviderUserState {
  providerId: ProviderId;
  apiKey: string;
  apiKeys?: string[];
  activeKeyIndex?: number;
  enabled: boolean;
  customBaseUrl?: string;
  status: ConnectionStatus;
  lastTestedAt?: string;
  lastError?: string;
  discoveredModelsCount?: number;
}

export type ModelAvailability = 'available' | 'needs_key' | 'rate_limited' | 'disabled' | 'demo' | 'unknown';

export interface AIModel {
  id: string; // e.g. "google-gemini::gemini-2.5-flash"
  modelId: string; // API model string, e.g. "gemini-2.5-flash"
  name: string;
  company: string;
  providerId: ProviderId;
  providerName: string;
  type: 'text' | 'multimodal' | 'code' | 'reasoning' | 'audio' | 'image';
  pricingTier: PricingTier;
  knownLimit: string | null; // null => "غير معروف"
  contextLength: number | null; // null => "غير معروف"
  availability: ModelAvailability;
  capabilities: ModelCapability[];
  openWeight: boolean;
  license: string | null;
  localRunnable: boolean;
  noCardVerified: boolean | null;
  noPhoneVerified: boolean | null;
  supportsStreaming: boolean;
  supportsImages: boolean;
  supportsFiles: boolean;
  supportsAudio: boolean;
  qualityRank: number; // 1-100 internal heuristic for fallback sorting
  notes?: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'text' | 'file';
  dataUrl?: string; // base64 for image
  textContent?: string; // extracted text for txt/md/json/csv/code
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
  modelId?: string;
  modelName?: string;
  providerId?: ProviderId;
  providerName?: string;
  latencyMs?: number;
  isDemo?: boolean;
  attachments?: ChatAttachment[];
  error?: ClassifiedError;
  fallbackFromModel?: string;
}

export type ConversationCategory = 'general' | 'coding' | 'research' | 'writing' | 'comparison' | 'archived';

export interface Conversation {
  id: string;
  title: string;
  category: ConversationCategory;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  activeModelId: string;
  systemPrompt?: string;
  messages: ChatMessage[];
}

export type ErrorCategory =
  | 'rate_limit_temporary'
  | 'daily_quota_exhausted'
  | 'auth_error'
  | 'insufficient_credits'
  | 'cors_or_network'
  | 'model_not_found'
  | 'context_too_long'
  | 'server_error'
  | 'aborted'
  | 'unknown';

export interface ClassifiedError {
  category: ErrorCategory;
  httpStatus?: number;
  rawMessage: string;
  titleAr: string;
  titleEn: string;
  titleFr: string;
  adviceAr: string;
  adviceEn: string;
  adviceFr: string;
  shouldOfferFallback: boolean;
  allowAutoFallback: boolean;
  allowAutoRetry: boolean;
}

export interface FallbackCandidate {
  model: AIModel;
  score: number;
  reasons: string[];
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  smartFallback: boolean;
  demoMode: boolean;
  streamResponses: boolean;
  proxyUrl: string;
  useProxyForCorsProviders: boolean;
  useProxyForAllProviders: boolean;
  favoriteModelIds: string[];
  favoriteCatalogIds: string[];
  defaultSystemPrompt: string;
}
