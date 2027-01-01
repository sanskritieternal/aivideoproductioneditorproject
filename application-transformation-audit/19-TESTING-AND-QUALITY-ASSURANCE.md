# 19 — Testing & Quality Assurance Audit

## 1. Current Test Inventory (Verified)

The repository has an **exceptionally strong automated test foundation — 983 test files total** (`node scripts/run-tests.mjs` via `node:test` + `node:assert`):

| Directory | Test Files | Highlights |
|---|---:|---|
| `src/services/` | **325** | Provider helpers, voice stack, wordRules, storageGuard, schema, taskCenter, spendGuard, bulkQueue, reviewLogic |
| `electron/` | **148** | Security guards (`ipc-sender-guard`, `secure-network-proxy`, `navigation-guard`, `trash-guard`, `redactSecrets`), FFmpeg, captions, MCP, local AI, OFX |
| `src/scriptgen/` | **79** | `fieldRoundtrip.test.ts`, `fieldFiles.test.ts`, `kit.test.ts`, checker parity *(5 failing! `GEN-056`)* |
| `src/workspaces/` | **78** | Pure logic in `edit-pro`, `cut-pro`, `photo-pro`, `color-pro`, `sound-pro`, `export-pro`, `project-hub`, `designTokens`, calm-page checks |
| `src/utils/` | **63** | `smartModelRouter`, `fcpxml`, `openTimelineIO`, `vfxHandoff`, `designCanvas`, `usageTracker` |
| `src/mcp/` | **55** | End-to-end harness (`createMcpHarness`) calling real tool registry with stubbed providers |
| `src/data/` | **33** | Model catalogs, camera rules, cinematic presets, `nodeCapabilityAudit`, `assetPacks`, `upstreamDivergence` |
| `src/series/` | **32** | Season run, auteur bridge, universe, `autonomousWait.test.ts` *(untracked)* |
| `src/reel/` | **16** | Reel timing, voice, ads |
| `src/fx/` | **14** | Shader/CPU parity fixtures (5 of 9 effects!) |
| `src/config/` | **13** | `designTokens.test.ts`, `appVersion.test.ts`, `workspaceNav.test.ts`, `uiModesNavDrift.test.ts` |
| `src/setdesign/` | **13** | `coords`, `cameraMath`, `agentTools`, `sceneAnimation`, `libraries` |
| Other (`auteurScript`, `i18n`, `promo`, `explainer`, `playback`, `shotdesigner`, `choreography`, `scene`, `captionStyles`, `clipping`, `cueTimeline`, `takeManager`, `scripts/`) | **~69** | Core parsers, alignment, retargeting, `tasks-sync.test.mjs` |

> **Honesty Note:** Tests were **inventoried and read statically** during this read-only audit; `npm test` was **not** executed during this pass. Known failing tests recorded in `tracker/SCRIPT_GENERATOR.md` (`GEN-056`): 5 TS/Python parity checker tests fail on `main` due to uncommitted edits in an external Script Generator folder.

## 2. Critical Verified Testing Blind Spots

| Risk Area | Missing Coverage | Bug That Slipped Through Because of Gap |
|---|---|---|
| **Auto-routing & Request Assembly UI** | Zero tests for `ImageGenerationWorkspace.tsx`, `VideoGenerationWorkspace.tsx`, `NodeWorkspace.tsx`, `BulkQueueWorkspace.tsx`, `AvatarWorkspace.tsx`, `DesignWorkspace.tsx` | Auto billing bypass, double prompt shaping, `qwen-max-fal-edit` wrong fn, `output`/`filter`/`chroma`/`blend` runtime throws, `SwapTab` URL revoke! |
| **4 Untested MCP Modules** | `brollTools.ts`, `layerSplitTools.ts`, `musicVideoTools.ts`, `pacingTools.ts` + `review_get_annotation_image` never called in `reviewTools.test.ts` | `review_get_annotation_image` broken by `shortenDataUrls`! |
| **CI Scope Exclusions (`scripts/run-tests.mjs`, `pr-checks.yml`)** | Excludes **`api/`**, **`server/byok/`**, **`packages/storyboard-embed-sdk/`**, `npm run build`, `check-release-env.mjs`, `npm audit` | Vulnerable Vercel API, drifted billing pricing, Embed SDK bypasses, `'library'` vs `'worldbuilding'` drift! |
| **Security & Fuzzing Gaps** | No automated tests for `pluginService.ts` (SHA-256/URL), `local-ai.js` IPv6 domain bypass, `ofx:bake` path trust, `secure-network-proxy` body cap, `vfxScriptExport` newline injection, `buildBlenderImportScript` injection | P0 security vulnerabilities S-4 through S-9! |
| **Persistence Round-Trip Gaps** | No round-trip test for `categorizedMoodboard.connectors`, `cueTimeline` blob URLs, `choreography` GLB size, `ScriptFlow` project switch, `projectSchema` `KNOWN_PROJECT_KEYS` | Silent `connectors` loss & cross-project `localStorage` leaks! |
| **FX Parity Gaps** | `opticsLab`, `primaryGrade` (dev-only check), `acesTransform`, and `vr360Reframe` (no `cpu.ts`!) lack automated parity tests in `src/fx/` | Drift between preview GPU and offline export! |
| **Real Provider Verification (`APP-459`)** | **218 of 226** models never verified with live API keys; no recorded contract-fixture replay harness | `APP-913` (404), `APP-915` (renamed model), imminent Jan 2027 fal shutdowns! |
| **Missing Core Service Tests** | No unit tests for `worldLabsService.ts`, `worldHistory.ts`, `blenderExport.ts`, `previsTools.ts`, `sarvamVoice.ts`, `voiceLineStoreIdb.ts`, `sonautoService.ts`, `falAudioService.ts`, `comfyUiService.ts`, `wordRulesGate.ts`, `projectResearchService.ts`, `notebookLMService.ts`, `MoodboardWorkspace`, `AssetLibraryWorkspace`, `useLibraryAssets.ts`, `editSound/mediaSound.ts`, `depthEstimator.ts`, `renderComp.ts`, `glbModel.ts`, `liveCut.ts`, `lens.ts` | Uncaught regressions in retries, storage eviction, blob leaks, and coordinate math! |
| **Accessibility & Visual Regression** | `scripts/audit-ui-pages.mjs` checks overflow/themes, NOT `axe-core` WCAG AA, keyboard traps, or modal focus scope | Nested `span[role=button]` in Moodboard, non-focusable KnowledgeGraph nodes, global shortcut collisions! |
| **Cost/Budget Invariants** | No test covering `summarizeByScene` with `elevenlabs:music_v2_5:audio` (`NO_GENERAL_RATE`) or `spendGuard` across unpriced models | `usageCost.ts:132` violates its own docstring invariant! |

## 3. Target QA Pyramid & Release Gate Strategy

1. **Contract & Invariant Tests (PR-blocking, fast):**
   - `nodePortTypes` ↔ `NodeWorkspace` executor `allowedKinds` contract test.
   - `summarizeByScene` === `summarizeUsage` invariant across all `NO_GENERAL_RATE` models.
   - `resolveImageRequest` / `resolveVideoRequest` pure tests with `modelId === 'auto'`, excess refs, local files, missing keys, word rules, and reuse round-trip.
   - `projectService` round-trip covering **every** field (incl. `moodboard.connectors`, `cueTimeline`, `choreography`, `auteurScript`, zero `blob:` assertion).
   - `studioToolsRegistry.test.ts` validating `mcpPrefixes` match real registered tools + every module has a `.test.ts`.
   - Security regression suite: `api/` SSRF/auth, `local-ai-utils` IPv6 domains, `pluginService` SHA-256/`https:`, `blenderExport`/`vfxScriptExport` newline escaping, Embed SDK fail-closed `postMessage`.
   - Shared coordinate-roundtrip test across `coords.ts`, `setDesignAdapter.ts`, `previs/staging.ts`, `choreography/cameraMove.ts`, and `vr/sphere.ts`.
2. **CI Expansion (`pr-checks.yml`):** Add `api/`, `server/byok/`, `packages/storyboard-embed-sdk/` typechecks/tests, `check-release-env.mjs`, `npm run build` smoke, and `npx tsc` check on `src/types.ts` invariants. Resolve `GEN-056` so `main` stays green.
3. **UI, E2E & Accessibility (`Playwright`):** Expand `scripts/audit-ui-pages.mjs` with `axe-core` critical-violation gate, keyboard tab-order check, dark/light at `1600`/`1024`, and mocked end-to-end golden flows (`Idea→Script→Storyboard→Image→Video→Timeline→Export`).
4. **Opt-In Live Model Verification (`F-136`):** Weekly/release-gated smoke harness (never run automatically without budget flag!) recording HTTP schema snapshots and updating `verification` & `lastVerifiedAt` in `ModelCapabilityRegistry`.
