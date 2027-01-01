# 16 — AI Providers & Model Architecture

## 1. Current Provider Inventory & Verified Fragmentation

24+ provider/engine files exist flat inside `src/services/`. The audit revealed **severe transport, retry, abort, BYOK, and cost-tracking inconsistency**:

| Provider / Engine | Lines | `providerFetch` (Abort) | `recordUsage` | `byokProxy` | `classifyFailure` | Notable Verified Issues |
|---|---:|---:|---:|---:|---:|---|
| `geminiService.ts` | 4,831 | **0** (3 raw `fetch`) | 10 *(65 exports!)* | **0** | **0** | Monolith; uses own `geminiRetry.ts` (59 `withRetry`); no global abort or BYOK proxy. |
| `falAiService.ts` | 3,205 | 4 | 73 | 9 | **0** | Checks `spendGuard('fal')` only (no `recordSpend`); **imminent Jan 2027 deprecations!** |
| `replicateService.ts` | 3,529 | 4 | 109 | 11 | **0** | Uses separate `replicateJob.ts`; `APP-913` Seedance 1.5 Pro 404. |
| `xaiService.ts` | 259 | 1 | 7 | 5 | **0** | `APP-915`: sends `grok-imagine-video` vs docs `grok-imagine-video-1.5`. |
| `runwayService.ts` | 200 | 1 | 5 | **0** | **0** | No `apiKeyCheck` test button; absent from `modelLifecycle`. |
| `ltxService.ts` | 318 | **0** | 8 | 5 (dyn) | **0** | ACES HDR EXR ZIP lacks browser preview; absent from `modelLifecycle`. |
| `byteplusService.ts` | 60 | 2 | 5 | **0** | **0** | `status: 'planned'`; never run with real key (`O-224`). |
| `higgsfieldService.ts` | 200 | 4 | 7 | **0** | **0** | Absent from `modelLifecycle` & `appWidePreferredProvider`. |
| `machgenService.ts` | 210 | 4 | 7 | **0** | **0** | `ImageGen` Auto branch checks `modelId` instead of `resolvedModelId` (`L2714`). |
| `elevenLabsService.ts` | 214 | **0** (2 raw `fetch`) | 8 | 8 | **0** | `catch { duration = 5; }` fallback (`L68-73`); `APP-054` blocked on invalid key. |
| `sonautoService.ts` | 265 | **0** (3 raw `fetch`) | 5 | **0** | **0** | Docs moved to `treblo.com` (`APP-996`); unrevoked blob URLs (`L153-163`); no poll abort. |
| `soniloService.ts` | 614 | **0** | 9 *(approx)* | **0** | **0** | Unrevoked blob URLs (`L294,485`); no poll abort; UI only in `NodeWorkspace`. |
| `falAudioService.ts` | 393 | **0** (3 raw `fetch`) | 9 | 3 | **0** | Strong `uploadOnce` + `providerJobLedger`; raw fetch skips global abort. |
| `worldLabsService.ts` | 645 | **0** (2 raw `fetch`) | 5 | 5 | **0** | `hasWorldLabsApiKey` ignores BYOK proxy, disabling Generate button! |
| `customVideoAdapter.ts` / `Endpoint` | 392 | **0** | **0** | **0** | **0** | Zero usage logging; ignores endFrame/audio/refs. |
| `customEndpoints.ts` | 474 | **0** (1 raw `fetch`) | **0** | **0** | **0** | 8 silent catch blocks; missing from `appWidePreferredProvider`. |
| `veoStudio*.ts` (4 files) | 545 | **0** | **0** | **0** | **0** | Zero usage logging; sole-provider shortcut in `aiProviderDefaults.ts:22`. |
| `comfyUiService.ts` | 598 | **0** (2 raw `fetch`) | **0** | N/A | **0** | `waitForHistory` lacks timeout/abort; `localModelService.ts:233` extension bug. |
| `drawThingsService.ts` | 136 | **0** (1 raw `fetch`) | **0** | N/A | **0** | Local only. |
| `midjourneyAgentService.ts` | 240 | **0** | **0** | N/A | **0** | Uses duplicate `promptModeration.ts`; window lacks nav/popup guards. |
| `visionReviewProviders.ts` | 199 | **0** | **0** | **0** | **0** | `postWithRetry` (`L157-185`) retries exhausted 429s blindly with no timeout/abort! |

## 2. Urgent Time-Sensitive Findings (Relative to Audit Date `2026-12-29`)

`src/services/modelLifecycle.ts` (covers **only 3 providers**: `gemini`, `fal`, `elevenlabs`; last checked `2026-12-23`) shows **imminent fal shutdown dates in days**:
- **`2027-01-03` (5 days):** `fal-ai/creatify/aurora` (`L89`)
- **`2027-01-04` (6 days):** `fal-ai/wan-*` 2.1 / 2.2 family (`L106`)
- **`2027-01-16` (18 days):** `fal-ai/topaz/upscale/*` (`L93-94`)

Additionally:
- **`APP-459`:** **218 of 226** models marked `integrated` have **never been run with a real API key** (`modelCapabilityRegistry.ts` static records: 15 `not-verified`, 4 `fixture-verified`, 1 `live-output-verified`).
- **`APP-913`:** `bytedance/seedance-1.5-pro` returns HTTP 404 on Replicate.
- **`APP-915`:** App sends `grok-imagine-video` while xAI docs specify `grok-imagine-video-1.5`.
- **`APP-996`:** Sonauto developer docs moved to `treblo.com` (needs live key check).
- **`APP-283`:** 10 listed makers remain `status: 'planned'` (Recraft, Luma, SkyReels, Decart, Topaz direct, Bria, VEED, HeyGen, MAGI, plus BytePlus/Amazon/Sakana/Xiaomi).

## 3. Registry & Routing Architecture Defects

1. **Mutating a `readonly` Export (`modelCapabilityRegistry.ts:174-236`):** `defineModelCatalog` casts and mutates `MODEL_CAPABILITY_RECORDS` via `.push()` and index replacement across **11 call sites** at import time — order-dependent bugs and impossible tree-shaking/SSR isolation.
2. **5 Competing Model Catalogs:** `ImageGen` switch, `VideoGen` switch + `falVideoCatalog`, `NodeWorkspace` display-label switches, `bulkQueueRoutes.ts` narrow subset, and `ProjectHub` `modelCatalogs.ts`.
3. **2 Competing Auto Routers:** `pickImageModel`/`pickVideoModel` vs `smartModelRouter.ts` (which has DE/EN keywords and only checks 4 of 24 providers!).
4. **`appWidePreferredProvider.ts:111-127` lags reality:** Only checks 8 localStorage keys (`gemini`, `fal`, `replicate`, `xai`, `elevenlabs`, `sarvam`, `sonauto`, `local_llm_config_v1`) + VEO Studio — misses Runway, LTX, Higgsfield, MachGen, WorldLabs, Sonilo, Deepgram, OpenAI, Anthropic, OpenRouter, DeepSeek, Moonshot, Zai, DashScope, Mistral, MiniMax, and `customEndpoints`.
5. **`apiKeyCheck.ts:9-35`:** Live key test button works for **only 4 providers** (`gemini`, `replicate`, `elevenlabs`, `xai`).
6. **`providerFailure.ts` dead on the shelf:** Unified `classifyFailure` / `withProviderRetry` has **0 imports** across all 24 provider files!

## 4. Target AI Provider Gateway Architecture (`F-106`, `F-107`, `F-136`)

```mermaid
flowchart LR
  Callers["ImageGen / VideoGen / Nodes / BulkQueue / Hub / Studio Tools / Agents"] --> Router["Capability Router\n(Resolves EXACT modelId FIRST)"]
  Router --> GW["AI Provider Gateway (executeProviderRequest)"]
  GW --> Pre["1. Preflight: key/proxy + capability compatibility + spendGuard + policy"]
  Pre --> Transport["2. Transport: providerFetch (AbortSignal + timeout + key-injection proxy)"]
  Transport --> Retry["3. Resilience: classifyFailure + quota-aware withProviderRetry"]
  Retry --> Post["4. Accounting: explicit UsageTag -> UsageLedger + ModelEvidence"]
  GW --> Adapters["Thin Protocol Adapters (Gemini, Fal, Replicate, xAI, Runway, LTX, Local, Custom)"]
```

**Design rules:**
- **Immutable Capability Registry** built once from declarative JSON/TS manifests (`src/providers/manifests/*.ts`) — zero import-time `.push()` mutations.
- **Single Declarative Capability Descriptor** drives UI controls (audio toggle, frame slots, ref limit, aspect/size options), Auto routing, `BulkQueue` routes, `NodeWorkspace` ports (no display-label switches!), and pre-flight validation.
- **Lifecycle Monitoring + Live Verification Harness (`F-136`):** Expand `modelLifecycle.ts` to all active providers with automated deprecation warnings in the Activity Center + opt-in fixture/live smoke tests tracking `lastVerifiedAt` and schema drift.
- **Safe Local-First Fallback:** Offer *explicit user-approved* fallback proposals when a model returns 404/deprecated/out-of-quota (showing cost & quality delta) — never silently substitute a different paid model.
