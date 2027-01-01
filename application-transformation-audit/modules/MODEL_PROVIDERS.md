# MODEL_PROVIDERS — Provider Adapters, Capability Registry, Lifecycle & Service Layout

<!-- Module audit | Feature IDs: F-106, F-107, F-108, F-109, F-136 | Priority: P0 -->

## 1. Current purpose
Connects AI Video Production Editor (`4.0.18`) to external and local AI model providers for text, image, video, voice, music, sound, transcription, world, and 3D generation — exposing model capabilities, preference resolution, key checks, deprecation tracking, and verification evidence.

## 2. Entry points & file inventory
- `src/services/` flat directory: **753 files** (`428` source + `325` tests, ~113K lines across `src/services/*`).
- Registry & lifecycle: `src/services/modelCapabilityRegistry.ts` (501L), `src/data/modelLifecycle.ts` (168L, pure data), `src/services/modelProviderRegistry.ts`, `src/services/modelEvidence.ts`, `src/services/modelPrefs.ts`.
- Preferences & key checks: `src/services/appWidePreferredProvider.ts` (131L), `src/services/apiKeyCheck.ts` (164L).
- Transport & failure helpers: `src/services/providerFetch.ts`, `src/services/providerFailure.ts`, `src/services/providerAbort.ts`, `src/services/providerErrorText.ts`.
- Provider adapters (~24 provider files, 56 files named `*Service.ts` including non-provider helpers): `geminiService.ts`, `falAiService.ts`, `falAudioService.ts`, `replicateService.ts`, `xaiService.ts`, `runwayService.ts`, `ltxService.ts`, `higgsfieldService.ts`, `machgenService.ts`, `byteplusService.ts`, `elevenLabsService.ts`, `elevenMusicService.ts`, `comfyUiService.ts`, `drawThingsService.ts`, `localLlmService.ts`, `localModelService.ts`, `veoStudioImage.ts`, etc.

## 3. Current architecture & runtime flow
Catalog records are declared in `modelCapabilityRegistry.ts` (`MODEL_CAPABILITY_RECORDS`, `L174-177`) and dynamically extended at module import time by UI/catalog chunks calling `defineModelCatalog()` (`L186-236`). Actual API dispatch bypasses a single gateway: text, image Auto (`ImageGenerationWorkspace.tsx`), video (`VideoGenerationWorkspace.tsx`), and custom endpoints (`endpointRunner.ts`) each execute provider-specific fetch, retry, polling, and error handling directly.

## 4. Feature inventory & registry IDs
- `F-106` (CENTRALIZE, P0): Unified AI Provider Gateway & Transport (`providerFetch`, `providerFailure`, 24 adapters).
- `F-107` (IMPROVE, P0): Model Capability Registry & Imminent Deprecations (`modelCapabilityRegistry.ts`, `modelLifecycle.ts`, `APP-459`, `APP-913`, `APP-915`).
- `F-108` (EXPAND, P2): Provider Readiness & Key Testing Coverage (`appWidePreferredProvider.ts`, `apiKeyCheck.ts`).
- `F-109` (REFACTOR, P2): Service Directory Modularization (428 flat source files in `src/services/`).
- `F-136` (ADD, P1): Live Multi-Model Verification Harness (`APP-459`).

## 5. Key dependencies & callers
Consumed by nearly every workspace (`ProjectHub`, `ImageGen`, `VideoGen`, `Nodes`, `BulkQueue`, `Sound`, `Voice`, `Avatar`, `Settings`/`ModelsPanel`). Cross-depends on `src/utils/usageTracker.ts`, `src/services/spendGuard.ts`, `src/services/secretStorage.ts`, and `electron/secure-network-proxy.js` / `key-injection.js`.

## 6. Data structures, storage & persistence
- `ModelCapabilityRecord` (`modelCapabilityRegistry.ts:61-80`): key, label, provider, media, tasks, inputs, status, verification, availability, entryPoints, aliases, routes.
- `ModelLifecycleEntry` (`src/data/modelLifecycle.ts:14-29`): provider (`'gemini' | 'fal' | 'elevenlabs'`), `id`, `stops`, `replacement`, `suggestion`, `pageIds`, `source`, `checked` (`'2026-12-23'`, `L34`).
- `APP_WIDE_PROVIDER_PREFERENCE_KEY = 'app_wide_provider_preference_v1'` (`appWidePreferredProvider.ts:26`) in `localStorage`.

## 7. External integrations & IPC/network surfaces
Direct HTTPS calls (via desktop proxy or browser fetch) to Gemini (`generativelanguage.googleapis.com`), fal (`fal.run`/`fal.ai`/`queue.fal.run`), Replicate (`api.replicate.com`), xAI (`api.x.ai`), Runway, LTX, Higgsfield, MachGen, BytePlus Ark, ElevenLabs, Sarvam, Sonauto, Sonilo, WorldLabs, Deepgram, MiniMax, plus LAN servers (Ollama, ComfyUI, Draw Things).

## 8. Security, privacy & trust boundaries
- `apiKeyCheck.ts:45,66` redacts only the exact `key` string via `replaceAll(key, '[key]')` rather than a unified secret redactor (`F-100`).
- `appWidePreferredProvider.ts` does not block silently substituting a paid cloud route when private references are attached unless caller-guarded.
- Distributed provider dispatch increases the chance a new adapter skips `key-injection.js` or `secure-network-proxy.js` allowlists.

## 9. Correctness bugs & broken paths
- **Readonly array mutation at import time** (`modelCapabilityRegistry.ts:174,196-234`): `MODEL_CAPABILITY_RECORDS` is typed `readonly ModelCapabilityRecord[]`, yet `defineModelCatalog()` casts and mutates elements in place (`L202`) and calls `.push()` (`L216`) keyed only by `alias` + `media` (`L196-197`) — making resolved capability records **chunk load-order dependent** and vulnerable to cross-provider alias collisions.
- **Imminent provider deprecations** (`src/data/modelLifecycle.ts:94-112`, `CHECKED = '2026-12-23'`):
  - **`2027-01-03`**: `fal-ai/creatify/aurora` (`aurora-fal`, `L94`).
  - **`2027-01-04`**: whole Wan 2.1/2.2 endpoint regex `FAL_WAN` (`FAL_WAN_STOPS`, `L111-112`).
  - **`2027-01-16`**: `fal-ai/topaz/upscale/image` and `fal-ai/topaz/upscale/video` (`L98-99`).
  - Also soon: `2027-01-30` `gemini-2.5-{flash,pro}-preview-tts` (`L82-83`) and `2027-01-31` `music_v1` (`L107`).
- **Known live-endpoint mismatches** (`tracker/APP.md`):
  - `APP-913` (`L719`): `bytedance/seedance-1.5-pro` returns HTTP `404` on Replicate (blocked on key).
  - `APP-915` (`L721`): xAI video sends `grok-imagine-video`, while xAI docs specify `grok-imagine-video-1.5` (blocked on key).
  - `APP-459` (`L466`): **218 of 226** integrated models have never been run with a real API key.
- **Incomplete key/provider readiness**: `appWidePreferredProvider.ts:112-119` (`getConfiguredProviderIds`) checks only a subset of provider keys (`gemini_api_key`, `fal_api_key`, `replicate_api_key`, `xai_api_key`, etc. — audit counts 8 keys total), omitting newer providers and `customEndpoints`. `apiKeyCheck.ts:9,31-34` supports only **4 providers** (`gemini`, `replicate`, `elevenlabs`, `xai`), leaving fal, Runway, LTX, Higgsfield, MachGen, Sonauto, etc. untestable in Settings.

## 10. Performance, limits & resource management
428 flat source files in `src/services/` degrade editor navigation, import graphs (77 module cycles noted in `F-109`), and Vite chunk boundaries. Only 10 non-test files import `providerFetch` (7 provider service adapters: `byteplusService`, `falAiService`, `higgsfieldService`, `machgenService`, `replicateService`, `runwayService`, `xaiService`, plus `convertToSvgClient`, `providerAbort`, `shotRunControl`), leaving most of the 24 provider files without centralized abort/timeout plumbing.

## 11. Error handling, retries & observability
**Zero provider adapters import `providerFailure.ts`**! Only 4 files import it (`batchRun.ts`, `bulkQueueRunner.ts`, `providerErrorText.ts`, `storyboardBatchGuards.ts`). Retry loops are fragmented across 4+ separate implementations (`visionReviewProviders.ts`, `geminiService`, queue runners, etc.) instead of one quota-aware `withProviderRetry` honoring `Retry-After`.

## 12. Cost, billing & spend-guard implications
Bypassing a unified gateway means providers inconsistently call `recordUsage()` and `spendGuard`, and Auto selection can quote/attribute under an alias instead of the resolved provider route. Calling sunsetted `2027-01` endpoints wastes retries and breaks active batch queues.

## 13. Duplication, overlap & drift
- Transport fragmented across ~24 provider files (only 7 use `providerFetch`, 0 use `providerFailure`).
- Provider metadata split across `modelCapabilityRegistry.ts`, `modelProviderRegistry.ts`, `src/data/modelLifecycle.ts`, `appWidePreferredProvider.ts`, `apiKeyCheck.ts`, `electron/key-injection.js`, and `server/byok/vault.js`.
- `modelLifecycle.ts:12` tracks only 3 providers (`gemini`, `fal`, `elevenlabs`), omitting Replicate, xAI, Runway, LTX, Higgsfield, MachGen, BytePlus, Sarvam, Sonauto, Sonilo, WorldLabs, Deepgram, MiniMax.

## 14. Documentation & contract drift
Models display as `integrated` while `APP-459` confirms 218/226 lack live-key runs. `modelCapabilityRegistry.ts:170` carefully distinguishes `fixture-verified`, which must remain surfaced truthfully in UI pickers.

## 15. Test coverage & verification gaps
325 `.test.ts` files sit beside 428 source files in `src/services/`, and `src/data/modelLifecycle.test.ts` prevents referencing stopped Gemini models, yet there is no load-order permutation test proving `defineModelCatalog()` determinism, no cross-provider collision test, and no opt-in live-model smoke suite (`F-136`).

## 16. CI, build & release coverage
Unit tests run in `pr-checks.yml`, including `modelLifecycle.test.ts`, which catches stopped Gemini IDs statically. Live-key verification cannot run in PR CI without secrets; needs a scheduled/manual opt-in workflow (`F-136`).

## 17. Compatibility & migration risks
Reorganizing 428 flat `src/services/` files into domain folders breaks relative imports and concurrent branches unless done via scripted codemod with temporary barrel re-exports. Switching `MODEL_CAPABILITY_RECORDS` to pure pre-declared descriptors must keep legacy saved `aliases` working so old projects open cleanly.

## 18. Missing capabilities & industry gaps
Missing single provider gateway adapter interface (`quote`, `dispatch`, `poll`, `cancel`, `recordUsage`, `evidence`), live multi-model smoke harness (`F-136`), lifecycle monitoring for all integrated providers (not just 3), and deterministic capability resolution independent of UI chunk imports.

## 19. Recommended target architecture
Replace import-time mutation with pure immutable provider descriptors compiled into one frozen registry keyed by `(provider, modelId, task)`. Route all 24 provider files through one `ProviderGateway` combining `providerFetch` (AbortSignal + timeout), `providerFailure` (quota-aware retry), `spendGuard`, `withUsageTag`, `redactSecrets`, optional BYOK proxy routing, and `modelEvidence` updates. Reorganize `src/services/` into domain folders (`providers/`, `prompts/`, `continuity/`, `voice/`, `project/`, `cost/`, `media/`, `agents/`).

## 20. Consolidation & decoupling plan
1. Immediately migrate/hide the `2027-01-03/04/16` fal endpoints (`modelLifecycle.ts:94-112`) and confirm `APP-913` / `APP-915`.
2. Freeze `MODEL_CAPABILITY_RECORDS` using static descriptors (removing `defineModelCatalog` in-place mutation).
3. Migrate all remaining provider adapters onto `providerFetch` + `providerFailure` + mandatory `recordUsage`.
4. Expand `getConfiguredProviderIds` and `apiKeyCheck.ts` to cover all active providers + custom endpoints.
5. Execute staged folder refactor of `src/services/` (`F-109`) after pending security/P0 fixes land.

## 21. UX / operator / developer experience impact
Users see truthful key-test status, honest verification badges (`live-output-verified` vs `fixture-verified` vs `not-verified`), and clear sunset warnings before jobs hit HTTP 404/410. Engineers navigate 8 domain folders instead of 753 flat files.

## 22. AI & agent integration opportunities
A unified capability + lifecycle + health registry lets Studio agents and Auto pickers shortlist models deterministically using compatibility, privacy, price, deprecation date, and live success rate (`F-121`).

## 23. Concrete acceptance criteria
- Zero provider adapters bypass `providerFetch` and `providerFailure` (24/24 migrated).
- `MODEL_CAPABILITY_RECORDS` is deeply immutable with zero import-time mutation; import-order permutation test passes.
- `2027-01-03` Aurora, `2027-01-04` Wan 2.1/2.2, and `2027-01-16` Topaz fal sunsets handled/migrated before cutoff; `APP-913` & `APP-915` verified with keys (`O-30`).
- `getConfiguredProviderIds` covers all integrated providers + `customEndpoints`; `apiKeyCheck.ts` covers fal, Runway, LTX, Higgsfield, MachGen, Sonauto (or displays explicit "no free ping endpoint" status).
- `modelLifecycle.ts` covers beyond 3 providers; `F-136` smoke harness records live-verified timestamps.
- `src/services/` split into domain subdirectories with zero circular workspace inversions.

## 24. Verification & proof plan
Run `node --test` on `modelCapabilityRegistry.test.ts` (adding shuffled import-order & alias-collision tests), `modelLifecycle.test.ts` (simulated date `2027-01-17`), and transport contract tests verifying `AbortSignal`, `429 Retry-After`, and `recordUsage` across all adapters. Execute `F-136` smoke runner manually with owner keys (`O-30`) for `APP-459`/`APP-913`/`APP-915`.

## 25. Dependencies, blockers & open owner questions
- Real API keys (`O-30`) block `APP-459` (218/226 models), `APP-913` (Replicate Seedance), and `APP-915` (xAI Grok name).
- Coordinate `src/services/` folder move (`F-109`) with active feature branches to avoid massive merge conflicts.

## 26. Implementation priority
**P0** for `2027-01-03/04/16` fal deprecations, `modelCapabilityRegistry` mutation fix, and `providerFetch`/`providerFailure` transport unification (`F-106`, `F-107`). **P1** for `F-136` live verification harness. **P2** for `F-108` key-check expansion and `F-109` directory modularization.
