# Bring Your Own Key (BYOK) Provider Setup Guide

AI Video Production Editor is built around a Bring-Your-Own-Key (BYOK) model. All generation requests are made directly from your machine to the respective AI providers using your own API credentials.

This guide explains where and how to configure your API keys, how supported providers fit into the production workflow, and important security and billing details.

---

## 1. Where to Enter Your Keys

### Option A: In the Application Settings (All Providers)
1. Open the application (Desktop or Web).
2. Go to **Settings → AI providers** in the sidebar.
3. Paste your credentials into the corresponding provider fields (Gemini, FAL, Replicate, xAI, ElevenLabs, Runway, LTX, World Labs, Sonauto, Sonilo, MachGen, Higgsfield, Brave Search, Unsplash).
4. Click **Save**.

> **Where keys are stored:** Keys entered locally in the UI are stored exclusively in your browser/webview `localStorage` on your local device. When using direct BYOK keys, requests communicate directly with each provider without passing through any intermediary server. (In the web version configured with team keys, requests route through `/api/byok/proxy` as implemented in [`src/services/byokProxyClient.ts`](../src/services/byokProxyClient.ts)).

### Option B: Local Environment Variable (`.env.local`)
A key is never read from `.env.local`: every `VITE_` value is written into the built pages, so anyone could read it. Enter keys in the app under **Settings → AI providers**. The documentation chat on the website asks each visitor for their own key.

---

## 2. Supported Providers Overview

For a comprehensive matrix of supported models and features, see [`docs/model-providers.md`](model-providers.md).

| Provider | Getting Your Key | Production Role in Editor |
|---|---|---|
| **Google Gemini** | [Google AI Studio](https://aistudio.google.com/app/apikey) | Script breakdown, director analysis, shot planning, scene continuity review, and native Gemini image/Veo video models. |
| **FAL (fal.ai)** | [fal.ai Dashboard](https://fal.ai/dashboard/api-keys) | High-speed video generation (Kling, Seedance, Wan, MiniMax, LTX, PixVerse) and image generation (FLUX.3, GPT Image, Ideogram, Seedream). |
| **Replicate** | [replicate.com/account/api-tokens](https://replicate.com/account/api-tokens) | Image generation (Flux, Qwen, Z-Image), audio separation (Demucs), and upscaling. |
| **xAI (Grok)** | [xAI Console](https://console.x.ai/) | Grok image and video generation. |
| **ElevenLabs** | [elevenlabs.io Settings](https://elevenlabs.io/app/settings/api-keys) | Voiceover (text to speech with your custom voice list). |
| **Runway** | [Runway Developer Portal](https://dev.runwayml.com) | Ruby: SDR video to true HDR (Post). |
| **LTX** | [LTX Console](https://console.ltx.video) | Color Science upscale to ACES HDR EXR. |
| **World Labs** | [World Labs Platform](https://platform.worldlabs.ai/) | Spatial and 3D world representations. |
| **Sonauto & Sonilo** | Provider consoles | Background music and soundtrack generation. |
| **MachGen** | [machgen.ai](https://www.machgen.ai) | Fast open-weights video and image models (MiniMax H3 Turbo, LTX Pro, Wan). Key format: `MGA_<key_id>:<secret>`. |
| **Higgsfield** | [console.higgsfield.ai](https://console.higgsfield.ai) | Soul Cinema, DoP, and secondary host for shared video vendor models. Key format: `KEY_ID:KEY_SECRET`. |
| **Brave Search & Unsplash** | Developer portals | Web research and stock reference photography. |

### Existing VEO Studio connection for pipeline images

The desktop editor can reuse a configured VEO Studio connection for images as well as video. In **Settings > AI providers > Custom endpoints > Main video connection**, select VEO Studio and save its loopback URL and key locally. Then select **VEO Studio Nano Banana Pro** in Concept, Storyboard or Marketing. No additional Gemini key is used for this selection.

Text prompts use `/v1/image/text`; reference-based renders use `/v1/image/image`, with at most ten PNG/JPEG/WEBP references. Jobs are polled before downloading from approved Google media hosts without forwarding API credentials. Original image quality is used. Cinemascope renders use a supported native ratio and are cropped by the editor; 2:3 marketing posters use 3:4 input and a final 2:3 crop.

This connection does not provide standalone speech synthesis, 3D meshes or World Labs worlds. Pipeline shot voiceover currently uses ElevenLabs; the environment Hunyuan3D/Rodin/Trellis engines use fal.ai; explorable Marble worlds use World Labs. Configure those providers separately to verify their generated outputs.

### Keyless Local AI Options
Prefer running locally without external API keys or recurring costs? The editor also supports local models via:
- **Ollama / LM Studio** for local LLM scriptwriting and analysis
- **ComfyUI** for local image and video workflows
- **Draw Things** for macOS Apple Silicon acceleration

Refer to [`docs/local-ai.md`](local-ai.md) for full setup instructions.

---

## 3. Important Security & Privacy Notice

> [!WARNING]
> **NEVER commit API keys or `.env.local` to Git.**
> - Keep `.env.local` listed in `.gitignore` at all times.
> - Never paste real API keys into issue reports, pull requests, discussion boards, or Discord/chat channels.
> - If you accidentally commit or expose an API key, revoke and regenerate it immediately in that provider's console.

The application core is open-source (GPL-3.0) and designed to preserve your privacy:
- Your projects, scripts, storyboards, and assets remain as plain files on your local drive.
- For local BYOK keys, requests communicate directly from your device to the provider's API endpoints using the keys you configure.

---

## 4. Provider Billing & Costs

### Output verification labels

The Studio separates provider setup from output verification:

- **Live output verified** means a real provider or local engine returned an artifact through a documented Studio entry point and the evidence includes relevant decode/persistence checks.
- **Fixture tested; live output unverified** means controlled request/response tests pass, but no real provider artifact is claimed.
- **Integrated; live output unverified** means the route is wired but has not passed the provider-output release gate.
- **Blocked** means the current session lacks the required provider configuration or local setup. The Studio stops before submission and does not silently switch providers.
- **Unsupported or deprecated** routes must not be treated as production-ready.

Adding a key makes a route available to attempt. It does not change its verification label. Open **Settings → AI providers → Model capability and output verification** to see the current inventory and evidence summary. Never run a paid verification merely to change a label unless you have explicitly approved that provider usage.

> [!IMPORTANT]
> **Provider usage is billed directly by each provider for BYOK.**
> - When using your own keys (BYOK), the open-source editor does **not** charge any usage fees, markups, or subscription fees.
> - Every generation (generating a script, rendering an image, synthesizing audio, or rendering a video clip) consumes credits or incurs charges directly on your account with that specific provider.
> - (Note: The hosted web version with managed team keys applies a 2% margin on raw usage as documented in [`docs/model-pricing-reference.md`](model-pricing-reference.md)).
> - Check each provider's dashboard to monitor your spend and establish usage limits or alerts:
>   - [Google Cloud / AI Studio Billing](https://console.cloud.google.com/billing)
>   - [fal.ai Usage & Billing](https://fal.ai/dashboard/billing)
>   - [Replicate Billing](https://replicate.com/account/billing)
>   - [xAI Billing](https://console.x.ai/billing)
>   - [ElevenLabs Subscription & Usage](https://elevenlabs.io/app/subscription)
> - For estimated model generation costs per second/image, consult [`docs/model-pricing-reference.md`](model-pricing-reference.md).


VEO Studio also appears in the pipeline Relight model selector. Character angle views use portrait 3:4 rather than the storyboard's cinematic crop; narrative character reference prompts are not replayed as turnaround scenes. Image generation is still subject to visual review: a successful job does not establish correct identity, framing or continuity.
