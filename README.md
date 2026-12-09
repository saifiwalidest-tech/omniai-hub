# OmniAI Hub

**OmniAI Hub** is a unified, local-first web application for chatting with free and open-weight AI models, comparing outputs side-by-side, exploring a curated 21-section AI ecosystem catalog (328 entries parsed from `awesome-free-models`), and seamlessly switching to fallback models when free API quotas are reached.

---

## Key Capabilities

- **Unified AI Chat + Footer Model Selector Dropdown**:
  - Multi-conversation sidebar with search, rename, archive, delete, and export (Markdown & JSON) stored locally in **IndexedDB**.
  - Streaming replies, Markdown + GFM tables + code blocks, copy/regenerate actions, image & text file attachments (adapted per model capabilities).
  - Footer model dropdown next to the Send button with search and filters by Provider, Specialty, and Availability, displaying known usage limits and context windows (showing `Unknown` rather than inventing figures).
- **Smart Error Classification & Smart Fallback**:
  - Distinguishes temporary rate limits (`429`), daily quota exhaustion, authentication errors (`401`/`403`), insufficient balance (`402`), CORS/network errors, and context length issues.
  - Never auto-retries or silently switches on authentication or credit errors.
  - When **Smart Fallback** is enabled in Settings, automatically transfers full conversation context to the best configured alternative model on quota/rate-limit errors with clear user notification.
  - Built-in **Demo Sandbox** mode (try `/simulate-429` in chat to test Smart Fallback without any API keys).
- **Provider Adapter Architecture**:
  - Official adapters for **Google AI Studio / Gemini**, **OpenRouter**, **Groq**, **NVIDIA NIM**, **Hugging Face Inference Providers**, **AnyAPI**, **Mistral AI**, **Cohere**, **OVHcloud AI Endpoints**, **SiliconFlow**, **Ollama (Local)**, **LM Studio (Local)**, plus runtime **Custom OpenAI-Compatible Providers**.
- **Model Discovery Engine & Multi-Model Arena**:
  - Filter models by verified traits (free tier, no credit card, no phone, API ready, Arabic, coding, reasoning, vision, files, audio, research, writing, long context, local runnable), favorite models, compare specs in a table, or run side-by-side prompt comparisons.
- **Multilingual & Responsive SaaS UI**:
  - Arabic (default RTL), English (LTR), and French (LTR), with Dark & Light themes.

---

## Security Model: BYOK vs Backend Proxy

1. **Client-Side BYOK (GitHub Pages Mode)**:
   - API keys are stored only in your browser's `localStorage` and are **never** hardcoded in HTML/JS or committed to GitHub.
   - **Honest limitation**: Browser storage (even if obfuscated or encrypted client-side) is accessible to scripts running in the same origin (XSS or malicious browser extensions). Only use free/scoped personal keys in BYOK mode.
2. **Optional Backend Proxy (`worker/` — Cloudflare Worker)**:
   - A separate, standalone Cloudflare Worker project is provided in `worker/`.
   - Stores provider API keys securely in Cloudflare Secrets (`wrangler secret put`), enforces allowed CORS origins, optional `PROXY_ACCESS_TOKEN`, and per-IP rate limiting, and resolves browser CORS blocks (e.g., NVIDIA NIM / AnyAPI).

---

## Local Development

```bash
npm install
npm run dev
```

Run TypeScript check, Vitest unit tests, and production build:

```bash
npm run lint
npm test
npm run build
```

---

## Setting Up API Providers

1. Open **Free API Providers** in the sidebar.
2. Click **Get API Key** on any provider (e.g. Google AI Studio, OpenRouter, Groq).
3. Paste your key (kept locally in your browser) and click **Test Connection** or **Fetch Models**.
4. For **Ollama Local** from an HTTPS site (like GitHub Pages), launch Ollama with CORS enabled (`OLLAMA_ORIGINS=* ollama serve`).

---

## Deploying to GitHub Pages

1. Push the `omniai-hub/` contents as your GitHub repository root.
2. In GitHub Repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. On every push to `main`/`master`, `.github/workflows/deploy.yml` runs `npm run lint`, `npm test`, and builds with `VITE_BASE_PATH=/<repo-name>/` before deploying to GitHub Pages.

---

## Deploying the Optional Cloudflare Worker Proxy (`worker/`)

```bash
cd worker
npm install
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put NVIDIA_API_KEY
npx wrangler secret put PROXY_ACCESS_TOKEN
npx wrangler deploy
```

Then paste your Worker URL into **Settings → Optional Backend Proxy** in OmniAI Hub.

---

## Intellectual Property & Credits

- **Copyright © 2026 `saifistudio`** — OmniAI Hub. All rights reserved.

