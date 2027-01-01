# 05 — Module-by-Module Deep Audit Index

> Every single discovered module (**64** Workspace IDs + **11** core/platform/backend/native/shared/legacy subsystems = **75** individual deep audits) has its own complete **26-section** audit file inside [`modules/`](modules/).
> Each module file follows the exact 26-section schema: *(1) Purpose, (2) Architecture, (3) Existing functionality, (4) Implementation status, (5) User workflows, (6) Technical dependencies, (7) Data dependencies, (8) Integration points, (9) Existing limitations, (10) Missing functionality, (11) UI/UX problems, (12) Performance concerns, (13) Security concerns, (14) Reliability concerns, (15) Architectural weaknesses, (16) Duplicate/overlapping functionality, (17) Consolidation opportunities, (18) AI automation opportunities, (19) Professional improvement opportunities, (20) Proposed future architecture, (21) Recommended new features, (22) Detailed implementation requirements, (23) Migration & compatibility, (24) Testing requirements, (25) Acceptance criteria, (26) Implementation priority.*

## 1. Core Shell, Projects, Hub & Series (13 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `SHELL_APP` | [`modules/SHELL_APP.md`](modules/SHELL_APP.md) | Partially implemented | REFACTOR | P0/P1 | 11,068L `App.tsx` monolith; 8-project cap; incomplete close reset; `uncaughtException` not logged |
| `DASHBOARD` | [`modules/DASHBOARD.md`](modules/DASHBOARD.md) | Partially implemented | IMPROVE | P2 | `VividHome` misses `autonomousRun`/`recentCountLabel`; provider tile vs list mismatch |
| `PROJECTS` | [`modules/PROJECTS.md`](modules/PROJECTS.md) | Fully implemented | IMPROVE | P1 | 8-project cap; fragile `waitUntil` create flow; `NewProjectModal` dead; symlink `trash-guard` |
| `PROJECT` | [`modules/PROJECT.md`](modules/PROJECT.md) | Fully implemented | REFACTOR | P1 | 6,038L hub + ~4,100L duplicated unused imports across 10 phase files; dead `!teamMode` branch |
| `SERIES` | [`modules/SERIES.md`](modules/SERIES.md) | Broken *(APP-1147)* | IMPROVE | **P0** | Uncommitted `held()` missing `paths` & `stop()` skipping `autonomous.stop()`; stale `storyBible` |
| `MICRODRAMA` | [`modules/MICRODRAMA.md`](modules/MICRODRAMA.md) | Partially implemented | MERGE | P2 | Default tab opens dead `'series'` redirect stub; mobile audio notes-only; unused props |
| `OUTFIT` | [`modules/OUTFIT.md`](modules/OUTFIT.md) | Disconnected | DEPRECATE | P2 | Unreachable route superseded by `ConceptPhase` |
| `SCENE_WALL` | [`modules/SCENE_WALL.md`](modules/SCENE_WALL.md) | Partially implemented | IMPROVE | P2 | Dead standalone guards in `App.tsx`; live phase re-sorts on every text keystroke |
| `BRAND_KIT` | [`modules/BRAND_KIT.md`](modules/BRAND_KIT.md) | Fully implemented | IMPROVE | P2 | Un-debounced slider IPC writes; hardcoded Gemini in `CampaignPanel` |
| `DISTRIBUTION` | [`modules/DISTRIBUTION.md`](modules/DISTRIBUTION.md) | Partially implemented | EXPAND | P1 | Truncated at 8 projects by `App.tsx`; sequential reads; multi-`setStoryBible` loop |
| `TEAM` | [`modules/TEAM.md`](modules/TEAM.md) | Partially implemented | REFACTOR | P2 | Mounts full 6,038L `ProjectHub` just for `TeamPhase`; mislabeled shared spaces |
| `PLUGINS` | [`modules/PLUGINS.md`](modules/PLUGINS.md) | Broken | IMPROVE | **P0** | `installPlugin` skips SHA-256; unvalidated manifest URLs; float LUTs in `localStorage` |
| `LOCAL_AI` | [`modules/LOCAL_AI.md`](modules/LOCAL_AI.md) | Partially implemented | IMPROVE | **P0** | IPv6 `fd/fc` domain SSRF bypass; arbitrary `localModels` delete; plaintext `hfToken`; ext bug |

## 2. Pre-Production, Script, Planning & Knowledge (13 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `SCRIPT_GEN_RUNS` | [`modules/SCRIPT_GEN_RUNS.md`](modules/SCRIPT_GEN_RUNS.md) | Fully implemented | IMPROVE | P1 | `store.get(id)` full-table `getAll()` scan; `diskCopy` missing delete tombstones |
| `SCRIPT_GEN_TOPICS` | [`modules/SCRIPT_GEN_TOPICS.md`](modules/SCRIPT_GEN_TOPICS.md) | Broken | IMPROVE | P1 | `topicAutoRefill` defaults ON (auto-spends on mount!); unvalidated `source` href |
| `SCRIPT_GEN_WIZARD` | [`modules/SCRIPT_GEN_WIZARD.md`](modules/SCRIPT_GEN_WIZARD.md) | Fully implemented | IMPROVE | P1 | Async unmount flush race; strong `fieldGuide` & roundtrip tests |
| `SCRIPT_GEN_LIBRARY` | [`modules/SCRIPT_GEN_LIBRARY.md`](modules/SCRIPT_GEN_LIBRARY.md) | Fully implemented | KEEP/IMPROVE | P1 | IDB v3 + `diskCopy`; reloads all 7 stores on any change |
| `SCRIPT_GEN_SETTINGS` | [`modules/SCRIPT_GEN_SETTINGS.md`](modules/SCRIPT_GEN_SETTINGS.md) | Partially implemented | IMPROVE | P1 | `GEN-056`: 5 TS/Python parity tests failing on `main` |
| `AUTEUR_SCRIPT_STUDIO` | [`modules/AUTEUR_SCRIPT_STUDIO.md`](modules/AUTEUR_SCRIPT_STUDIO.md) | Partially implemented | EXPAND | P1 | Bridges `savedDocuments` to Series, **discards** `shotPrompts`/`storyBibleScript`; pre-call spend |
| `SCRIPTFLOW` | [`modules/SCRIPTFLOW.md`](modules/SCRIPTFLOW.md) | Broken | MERGE | P1 | Ignores `pipelineTextService`; global `localStorage` leaks across projects; `sceneNumber` clash |
| `SCRIPT_CUE_TIMELINE` | [`modules/SCRIPT_CUE_TIMELINE.md`](modules/SCRIPT_CUE_TIMELINE.md) | Partially implemented | IMPROVE | P1 | Dead `blob:` persisted to `project.json`; name clash w/ `services/cueTimeline.ts` |
| `CHOREOGRAPHY` | [`modules/CHOREOGRAPHY.md`](modules/CHOREOGRAPHY.md) | Fully implemented | IMPROVE | P2 | Up to 15 MB inline base64 `.glb` in `project.json`; MP4 saved in temp cache; 4th 3D system |
| `SHOT_MANAGER` | [`modules/SHOT_MANAGER.md`](modules/SHOT_MANAGER.md) | Fully implemented | IMPROVE | P2 | Only UI for `archived*`/notes; blocked multi-download loop; dup `shotNumber` report overwrite |
| `NOTEBOOKLM` | [`modules/NOTEBOOKLM.md`](modules/NOTEBOOKLM.md) | Partially implemented | IMPROVE | P2 | Unvalidated hrefs; 420-frame rAF jitter; ephemeral NotebookLM chat; `knowledge/` ≠ NotebookLM |
| `MOODBOARD` | [`modules/MOODBOARD.md`](modules/MOODBOARD.md) | Broken | IMPROVE | **P0** | `projectService` drops `connectors`; hides legacy `ScriptPhase` items; double wheel listener |
| `ASSET_LIBRARY` | [`modules/ASSET_LIBRARY.md`](modules/ASSET_LIBRARY.md) | Partially implemented | REFACTOR | P1 | Duplicates `useLibraryAssets`; no-op `recent` sort; placeholder pack slot; uncaught quota |

## 3. Generative Media, Nodes & Bulk (8 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `IMAGE_GEN` | [`modules/IMAGE_GEN.md`](modules/IMAGE_GEN.md) | Partially implemented | REDESIGN | P1 | Auto billing bypass & double shaping; `qwen-max-fal-edit` bug; `handleReuse` compounds; `blob:` history |
| `VIDEO_GEN` | [`modules/VIDEO_GEN.md`](modules/VIDEO_GEN.md) | Partially implemented | REDESIGN | P1 | No history; Auto billing bypass & hidden refs; eager MP4 base64; `grok` drops local files |
| `NODES` | [`modules/NODES.md`](modules/NODES.md) | Partially implemented | REFACTOR | **P0** | `Sampler` placeholder; `output`/`filter`/`chroma`/`blend` runtime throws; no spend/word guards |
| `BULK_QUEUE` | [`modules/BULK_QUEUE.md`](modules/BULK_QUEUE.md) | Fully implemented | IMPROVE | P1 | Missing `wordRulesGate`; 4 false-ready preflights; `!` crash risk; `1000` vs `5000` msg |
| `AVATAR` | [`modules/AVATAR.md`](modules/AVATAR.md) | Partially implemented | IMPROVE | **P0** | Main tab skips consent/spend/word rules; `SwapTab:63` revokes caller's shared blob URL |
| `VOICE` | [`modules/VOICE.md`](modules/VOICE.md) | Fully implemented | IMPROVE | P2 | Strongest generator; missing `sarvam` label, `spendGuard`, and `duration = 5` fallback |
| `SOUND` | [`modules/SOUND.md`](modules/SOUND.md) | Fully implemented | IMPROVE | P1 | Pro DAW; `remoteAudioMastering` stub; Music/SFX/Demucs skip `spendGuard`; blob leaks |
| `DESIGN` | [`modules/DESIGN.md`](modules/DESIGN.md) | Partially implemented | IMPROVE | P2 | No undo; `generateLayer` skips guards; rotation-blind resize; `slice(0,24)` assets |

## 4. 3D, Spatial, World, VR & Post/VFX/Media (16 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `SET_DESIGN` | [`modules/SET_DESIGN.md`](modules/SET_DESIGN.md) | Partially implemented | MERGE | **P0** | Classic bypasses `setDesignBus`, Python injection Blender export, blob revoke, spot/area lights |
| `SCENE_MAP` | [`modules/SCENE_MAP.md`](modules/SCENE_MAP.md) | Fully implemented | IMPROVE | P2 | Modern Shot Designer great; legacy 2D hidden DOM & GPU leak; dup adapter math |
| `PREVIS` | [`modules/PREVIS.md`](modules/PREVIS.md) | Partially implemented | EXPAND | P2 | Disconnected `+Z`/tuples; Mixamo base64 in JSON; uncontrolled move select; 30 Hz `setTimeout` |
| `WORLD_GEN` | [`modules/WORLD_GEN.md`](modules/WORLD_GEN.md) | Partially implemented | IMPROVE | **P0** | `.glb`/`.spz` typed `'image'`; unsandboxed iframe; BYOK blocked; Splat→Mesh stub |
| `VR_360` | [`modules/VR_360.md`](modules/VR_360.md) | Fully implemented | IMPROVE | **P0** | `vr_spherical_metadata` OOM/path risk; WebGL2 unmount leak; no `cpu.ts`/parity |
| `IMPORT` | [`modules/IMPORT.md`](modules/IMPORT.md) | Fully implemented | IMPROVE | P2 | Raw project bin key; EXR thumb blob leak; probe cleanup missing `.load()` |
| `EDIT` | [`modules/EDIT.md`](modules/EDIT.md) | Fully implemented | REFACTOR | P1 | 2,770L shell + 1,984L Timeline; `clipOps` drift; `Ctrl+K` collision |
| `TRIM` | [`modules/TRIM.md`](modules/TRIM.md) | Fully implemented | IMPROVE | P2 | `cut-pro/editOps.ts` split `transitionOut` drift; dead `void sN` |
| `PHOTO` | [`modules/PHOTO.md`](modules/PHOTO.md) | Fully implemented | IMPROVE | P1 | 3,378L monolith; **1.6 GB** `HISTORY_BYTE_BUDGET`; `JSON.stringify` cache key; blob leaks |
| `UPSCALE` | [`modules/UPSCALE.md`](modules/UPSCALE.md) | Partially implemented | IMPROVE | P1 | Silent `localStorage` mock toggle; >4K grain dropped; 40 MP UI freeze; blob leaks |
| `COMPOSITING` | [`modules/COMPOSITING.md`](modules/COMPOSITING.md) | Fully implemented | MERGE | P1 | Modern `CompShell` + dup ReactFlow Natron panels; Depth Anything V2 lacks SRI |
| `POST` | [`modules/POST.md`](modules/POST.md) | Fully implemented | IMPROVE | P2 | GPU nodes/scopes great; legacy CSS `FILM_LUTS`, dup scopes, manifest-only OCIO |
| `EXPORT` | [`modules/EXPORT.md`](modules/EXPORT.md) | Partially implemented | IMPROVE | **P0** | `clip.disabled` & NTSC rate bugs in OTIO/VFX; Python `# WARNING` newline injection |
| `FX_ENGINE` | [`modules/FX_ENGINE.md`](modules/FX_ENGINE.md) | Partially implemented | IMPROVE | P1 | `photorealizer` CoreML stub; 4K cap; `ofx.ts` leak; `fxLab` unescaped `innerHTML` |
| `MEDIA_EXR` | [`modules/MEDIA_EXR.md`](modules/MEDIA_EXR.md) | Partially implemented | IMPROVE | P1 | Missing native `PIZ`/`B44`/`DWAA`; multi-GB 6-entry LRU; blob leak; German strings |
| `NATIVE_OFX` | [`modules/NATIVE_OFX.md`](modules/NATIVE_OFX.md) | Partially implemented | IMPROVE | **P0** | **`ofx:bake` trusts caller `ffmpegPath`/paths**; **macOS-only** `Makefile` |

## 5. Studio Tools, Review, Help, Assistant & MCP (16 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `REEL_MAKER` | [`modules/REEL_MAKER.md`](modules/REEL_MAKER.md) | Partially implemented | IMPROVE | P1 | `mcpPrefixes: []`; bypasses `spendGuard`/`textRoute`; `.rendering.mp4` leak; no FLAC |
| `PROMO_TEMPLATES` | [`modules/PROMO_TEMPLATES.md`](modules/PROMO_TEMPLATES.md) | Partially implemented | IMPROVE | P2 | `mcpPrefixes: []`; template switch resets sound/values; no `onAddToTimeline` |
| `EXPLAINER_VIDEOS` | [`modules/EXPLAINER_VIDEOS.md`](modules/EXPLAINER_VIDEOS.md) | Partially implemented | IMPROVE | P1 | `mcpPrefixes: []`; bypasses `spendGuard`/`textRoute`; `.bytes.length` autosave bug |
| `AI_CLIPPING` | [`modules/AI_CLIPPING.md`](modules/AI_CLIPPING.md) | Fully implemented | REFACTOR | P2 | `clippingApp.ts` accidental global hub for 5 tools; shared `runItems` counter |
| `B_ROLL` | [`modules/B_ROLL.md`](modules/B_ROLL.md) | Partially implemented | IMPROVE | P2 | `url.slice(8)` POSIX bug; missing `brollTools.test.ts` |
| `LAYER_SPLIT` | [`modules/LAYER_SPLIT.md`](modules/LAYER_SPLIT.md) | Fully implemented | IMPROVE | P2 | Clean handoff; missing `layerSplitTools.test.ts` |
| `MUSIC_VIDEO` | [`modules/MUSIC_VIDEO.md`](modules/MUSIC_VIDEO.md) | Partially implemented | IMPROVE | P2 | Clean direct-store MCP; global `music_video_draft_v1` clobbers across projects |
| `ANALYSIS` | [`modules/ANALYSIS.md`](modules/ANALYSIS.md) | Partially implemented | EXPAND | P2 | 3/5 tabs lack MCP; model IDs read only on mount; missing `pacingTools.test.ts` |
| `AI_ASSISTANT` | [`modules/AI_ASSISTANT.md`](modules/AI_ASSISTANT.md) | Broken | REFACTOR | **P0** | Unbounded `while(true)` (`L701`); `onScroll` full `localStorage` write (`L1185`); `!apiKeyReady` bug |
| `REVIEW` | [`modules/REVIEW.md`](modules/REVIEW.md) | Partially implemented | IMPROVE | P1 | Missing `app-page-scroll`; dead legacy `ReviewData` fields; annotation MCP broken |
| `REQUESTS` | [`modules/REQUESTS.md`](modules/REQUESTS.md) | Fully implemented | IMPROVE | P2 | Shares `reviewLogic.ts` cleanly; HTML report omits statuses/annotations/missing assets |
| `GUIDE` | [`modules/GUIDE.md`](modules/GUIDE.md) | Fully implemented | KEEP | P3 | Build-time `import.meta.glob` + live presets |
| `CHANGELOG` | [`modules/CHANGELOG.md`](modules/CHANGELOG.md) | Fully implemented | KEEP | P3 | Reads `CHANGELOG.md` + `APP_VERSION` directly |
| `ERROR_LOG` | [`modules/ERROR_LOG.md`](modules/ERROR_LOG.md) | Fully implemented | IMPROVE | P2 | Dup `redactSecrets`; substring dedupe keeps shorter reason; no export/MCP tool |
| `MCP` | [`modules/MCP.md`](modules/MCP.md) | Fully implemented | IMPROVE | **P0** | `resolveFileArgs` path gap; `labelForClient` bug; memo bug; `shortenDataUrls` |
| `DESIGN_SYSTEM` | [`modules/DESIGN_SYSTEM.md`](modules/DESIGN_SYSTEM.md) | Fully implemented | IMPROVE | P3 | Hand-written partial token list; `pageHues` omits Help IDs |

## 6. Platform, Backend, AI, Prompts, Continuity, Cost & Legacy (9 Modules)

| Module | File | Status | Action | Priority | Headline Finding |
|---|---|---|---|---|---|
| `ELECTRON_BACKEND` | [`modules/ELECTRON_BACKEND.md`](modules/ELECTRON_BACKEND.md) | Partially implemented | IMPROVE | **P0** | `proxy`, `local-ai`, `ofx`, `ffmpeg`, `main.js`, `midjourney`, `redactSecrets` findings |
| `HOSTED_PORTAL_API` | [`modules/HOSTED_PORTAL_API.md`](modules/HOSTED_PORTAL_API.md) | Broken | REDESIGN | **P0** | Live Vercel `api/` demo stubs, SSRF, SHA-256 vault, Stripe open redirect, race, stale HTML |
| `EMBED_SDK` | [`modules/EMBED_SDK.md`](modules/EMBED_SDK.md) | Broken | IMPROVE | **P0** | `postMessage` origin/token/source bypasses; `'library'` vs `'worldbuilding'`; outside CI |
| `LEGACY_ROOT` | [`modules/LEGACY_ROOT.md`](modules/LEGACY_ROOT.md) | Deprecated | DEPRECATE | P3 | 56 unimported stale copies (excl. live `api/`); update `LEGACY_ROOT_FOLDERS.md` |
| `BUILD_RELEASE` | [`modules/BUILD_RELEASE.md`](modules/BUILD_RELEASE.md) | Partially implemented | EXPAND | P1 | `NODE_ENV` unset; unsigned Windows; zero auto-update; CI excludes `api/`/`server/`/`packages/` |
| `MODEL_PROVIDERS` | [`modules/MODEL_PROVIDERS.md`](modules/MODEL_PROVIDERS.md) | Partially implemented | CENTRALIZE | **P0** | 0/24 `providerFailure`, 7/24 `providerFetch`, readonly mutation, Jan 2027 fal shutdowns |
| `PROMPT_SYSTEM` | [`modules/PROMPT_SYSTEM.md`](modules/PROMPT_SYSTEM.md) | Broken | CENTRALIZE | P1 | 104 builders; `compilePrompt` 1 caller; meaning-inverting `wordRules` + `promptModeration` |
| `CONTINUITY_MEMORY` | [`modules/CONTINUITY_MEMORY.md`](modules/CONTINUITY_MEMORY.md) | Partially implemented | IMPROVE | P1 | `geminiEmbeddingService` 0 retry/abort; `visionReviewProviders` blind 429 retry; 63 tools |
| `COST_DATA` | [`modules/COST_DATA.md`](modules/COST_DATA.md) | Broken | CENTRALIZE | **P0** | `usageCost:132` `NO_GENERAL_RATE` bug; `spendGuard` fail-open/namespaces; 5 storage tiers |
