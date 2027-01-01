# 02 — Current Application Inventory

> Complete functional inventory of **AI Video Production Editor** (`v4.0.18`, base commit `ca9fc3d3506e88f5f0e6335ac6a495bac0f3567d`, Electron `45.6.1`, React `18.2.0`, Vite `8.0.10`, TypeScript `5.2.2`, GPL-3.0-or-later).
> See [`04-COMPLETE-FEATURE-REGISTRY.md`](04-COMPLETE-FEATURE-REGISTRY.md) for the stable `F-001`–`F-140` status/decision matrix and [`01-REPOSITORY-COVERAGE-MANIFEST.md`](01-REPOSITORY-COVERAGE-MANIFEST.md) for per-file coverage.

## 1. Entrypoints & Runtime Surfaces

| Surface | Entry / Config | Target | Notes |
|---|---|---|---|
| Desktop App (Electron) | `electron/main.js` (1,499L) + `vite.desktop.config.ts` → `studio.html` | Windows (NSIS, unsigned), macOS (universal, signed/notarized in CI tags), Linux (AppImage) | Sandbox enabled, `contextIsolation: true`, `ipc-sender-guard.js`, `secure-network-proxy.js` |
| Web Studio & Marketing Site | `vite.config.ts` (18 HTML entrypoints incl. `index.html`, `landing*.html`, `pricing.html`, `docs.html`, `portal.html`, `embed.html`) | Vercel (`vercel.json`) | Web HTML pages lack CSP and still carry stale React 19 importmaps |
| Hosted API / BYOK Proxy | `api/` (17 files) + `server/byok/` (4 files) | Vercel Serverless Functions | **LIVE-WIRED** from `src/` (contradicts `docs/LEGACY_ROOT_FOLDERS.md`) |
| Public Embed SDK | `packages/storyboard-embed-sdk/` (7 files) + `src/sdk/` (5 files) | iframe `postMessage` bridge | Excluded from CI & `scripts/run-tests.mjs` |
| Native OpenFX Host | `native/ofx-host/` (18 C++ files + 21 OpenFX 1.5 headers) + `electron/ofx/` | **macOS-only** (`Makefile` uses `xcrun clang++`) | Child-process plugin isolation; `ofx:bake` needs IPC hardening |
| Local MCP Server | `electron/studio-mcp-server.js` (639L) + `studio-mcp-stdio.js` (111L) | `127.0.0.1` HTTP + stdio bridge | 59 modules in `src/mcp/modules/` (~607 literal tool names, 71 paid-annotated) |
| Dev Labs (non-shipped) | `fx-lab.html`, `sound-lab.html` | Local Vite dev only | Omitted from `vite.config.ts` build |

## 2. Sidebar Navigation & All 64 Workspace IDs (`57` Built-in + `7` Studio Tools)

Source of truth: `src/types.ts` (`Workspace` union), `src/config/workspaceNav.ts` (`BASE_NAV_GROUPS`), `src/config/uiModes.ts` (`MODE_WORKSPACES`), `src/workspaces/studioToolsRegistry.ts` (`STUDIO_TOOLS`).

| Sidebar Group | Workspace ID | Label | UI Modes | Primary Source | MCP Prefix | Module File |
|---|---|---|---|---|---|---|
| **Project** (`PROJECTS`) | `DASHBOARD` | Dashboard | Simple/Std/Pro | `DashboardWorkspace.tsx`, `VividHome.tsx` | `workspace_` | [`modules/DASHBOARD.md`](modules/DASHBOARD.md) |
| Project | `PROJECTS` | Projects | Simple/Std/Pro | `ProjectsTableView.tsx` | `project_` | [`modules/PROJECTS.md`](modules/PROJECTS.md) |
| Project | `DISTRIBUTION` | Distribution | Simple/Std/Pro | `DistributionWorkspace.tsx`, `src/publishing/*` | `publish_` | [`modules/DISTRIBUTION.md`](modules/DISTRIBUTION.md) |
| Project | `PROJECT` | Project work | Simple/Std/Pro | `ProjectHubWorkspace.tsx` (6,038L) + `project-hub/` | `project_`, `storyboard_` | [`modules/PROJECT.md`](modules/PROJECT.md) |
| Project | `MICRODRAMA` | Microdrama | Simple/Std/Pro | `MicrodramaWorkspace.tsx` | — | [`modules/MICRODRAMA.md`](modules/MICRODRAMA.md) |
| Project | `SERIES` | Series | Simple/Std/Pro | `SeriesWorkspace.tsx` + `src/series/*` (129 files) | `series_`, `series_universe_` | [`modules/SERIES.md`](modules/SERIES.md) |
| Project | `ASSET_LIBRARY` | Library | Std/Pro | `AssetLibraryWorkspace.tsx` | — | [`modules/ASSET_LIBRARY.md`](modules/ASSET_LIBRARY.md) |
| Project | `MOODBOARD` | Moodboard | Std/Pro | `MoodboardWorkspace.tsx` | — | [`modules/MOODBOARD.md`](modules/MOODBOARD.md) |
| Project | `BRAND_KIT` | Brand Kit | Simple/Std/Pro | `BrandKitWorkspace.tsx` + `src/brand/*` | — | [`modules/BRAND_KIT.md`](modules/BRAND_KIT.md) |
| Project | `NOTEBOOKLM` | Research | Std/Pro | `NotebookLMWorkspace.tsx` + `ProjectResearchPanel` | — | [`modules/NOTEBOOKLM.md`](modules/NOTEBOOKLM.md) |
| Project | `TEAM` | Team | Simple/Std/Pro | `TeamWorkspace.tsx` → `TeamPhase` | — | [`modules/TEAM.md`](modules/TEAM.md) |
| Project | `PLUGINS` | Plugins | Simple/Std/Pro | `PluginsWorkspace.tsx`, `pluginService.ts` | — | [`modules/PLUGINS.md`](modules/PLUGINS.md) |
| Project | `LOCAL_AI` | Local AI | Simple/Std/Pro | **Settings redirect** (`settingsSection='local'`) | — | [`modules/LOCAL_AI.md`](modules/LOCAL_AI.md) |
| **Script Generator** | `SCRIPT_GEN_RUNS` | Runs | Std/Pro | `workspaces/script-generator/` + `src/scriptgen/` | `script_gen_` | [`modules/SCRIPT_GEN_RUNS.md`](modules/SCRIPT_GEN_RUNS.md) |
| Script Generator | `SCRIPT_GEN_TOPICS` | Topics | Std/Pro | `TopicsWorkspace.tsx` | `script_gen_` | [`modules/SCRIPT_GEN_TOPICS.md`](modules/SCRIPT_GEN_TOPICS.md) |
| Script Generator | `SCRIPT_GEN_WIZARD` | Wizard | Std/Pro | `WizardWorkspace.tsx` | `script_gen_` | [`modules/SCRIPT_GEN_WIZARD.md`](modules/SCRIPT_GEN_WIZARD.md) |
| Script Generator | `SCRIPT_GEN_LIBRARY` | Library | Std/Pro | `LibraryWorkspace.tsx` | `script_gen_` | [`modules/SCRIPT_GEN_LIBRARY.md`](modules/SCRIPT_GEN_LIBRARY.md) |
| Script Generator | `SCRIPT_GEN_SETTINGS` | Generator settings | Std/Pro | `SettingsWorkspace.tsx` | `script_gen_` | [`modules/SCRIPT_GEN_SETTINGS.md`](modules/SCRIPT_GEN_SETTINGS.md) |
| **Scene Tools** | `AUTEUR_SCRIPT_STUDIO` | Auteur Script Studio | Std/Pro | `AuteurScriptStudioWorkspace.tsx` + `src/auteurScript/` | `auteur_script_` | [`modules/AUTEUR_SCRIPT_STUDIO.md`](modules/AUTEUR_SCRIPT_STUDIO.md) |
| Scene Tools | `CHOREOGRAPHY` | Choreography Sketchbook | Std/Pro | `ChoreographySketchbookWorkspace.tsx` + `src/choreography/` | `choreography_` | [`modules/CHOREOGRAPHY.md`](modules/CHOREOGRAPHY.md) |
| Scene Tools | `SCRIPT_CUE_TIMELINE` | Script Cue Timeline | Std/Pro | `ScriptCueTimelineWorkspace.tsx` + `src/cueTimeline/` | `cue_timeline_` | [`modules/SCRIPT_CUE_TIMELINE.md`](modules/SCRIPT_CUE_TIMELINE.md) |
| Scene Tools | `SHOT_MANAGER` | Shot & Take Manager | Std/Pro | `ShotTakeManagerWorkspace.tsx` + `src/takeManager/` | — | [`modules/SHOT_MANAGER.md`](modules/SHOT_MANAGER.md) |
| **Create** (`CREATE`) | `SCRIPTFLOW` | ScriptFlow Gen | Simple/Std/Pro | `ScriptFlowWorkspace.tsx`, `scriptFlow.ts` | `script_flow_` | [`modules/SCRIPTFLOW.md`](modules/SCRIPTFLOW.md) |
| Create | `BULK_QUEUE` | Bulk queue | Simple/Std/Pro | `BulkQueueWorkspace.tsx`, `bulkQueue*.ts` | `bulk_queue_` | [`modules/BULK_QUEUE.md`](modules/BULK_QUEUE.md) |
| Create | `IMPORT` | Import | Simple/Std/Pro | `ImportWorkspace.tsx` → `media-pro/` | `media_` | [`modules/IMPORT.md`](modules/IMPORT.md) |
| Create | `DESIGN` | Design | Simple/Std/Pro | `DesignWorkspace.tsx` | `design_` | [`modules/DESIGN.md`](modules/DESIGN.md) |
| Create | `IMAGE_GEN` | Images | Simple/Std/Pro | `ImageGenerationWorkspace.tsx` (5,743L) + `imageGen/` | `image_gen_` | [`modules/IMAGE_GEN.md`](modules/IMAGE_GEN.md) |
| Create | `VIDEO_GEN` | Video | Simple/Std/Pro | `VideoGenerationWorkspace.tsx` (3,066L) | `video_gen_` | [`modules/VIDEO_GEN.md`](modules/VIDEO_GEN.md) |
| Create | `NODES` | Nodes | Std/Pro | `NodeWorkspace.tsx` (4,760L) + `nodes/` | `nodes_` | [`modules/NODES.md`](modules/NODES.md) |
| Create | `SET_DESIGN` | Set Design | Pro | `SetDesignWorkspace.tsx` (3,281L) + `set-pro/` + `src/setdesign/` | `setdesign_` | [`modules/SET_DESIGN.md`](modules/SET_DESIGN.md) |
| Create | `SCENE_MAP` | Scene Map | Std/Pro | `SceneMapWorkspace.tsx` + `src/shotdesigner/` + `src/scene/` | `scene_map_`, `scene_lighting_` | [`modules/SCENE_MAP.md`](modules/SCENE_MAP.md) |
| Create | `PREVIS` | 3D Previs | Std/Pro | `PrevisWorkspace.tsx` + `src/previs/` | `previs_` | [`modules/PREVIS.md`](modules/PREVIS.md) |
| Create | `WORLD_GEN` | World | Pro | `WorldGenerationWorkspace.tsx`, `worldLabsService.ts` | `world_` | [`modules/WORLD_GEN.md`](modules/WORLD_GEN.md) |
| Create | `AVATAR` | Avatar | Std/Pro | `AvatarWorkspace.tsx` + `avatar/` + `characterChat/` | `avatar_`, `character_chat_` | [`modules/AVATAR.md`](modules/AVATAR.md) |
| Create | `VOICE` | Voice | Simple/Std/Pro | `VoiceStudioWorkspace.tsx` (1,961L) + 54 `voice*` services | `voice_` | [`modules/VOICE.md`](modules/VOICE.md) |
| Create | `SOUND` | Sound | Simple/Std/Pro | `SoundWorkspace.tsx` + `sound-pro/` | `sound_` | [`modules/SOUND.md`](modules/SOUND.md) |
| Create *(Studio Tool)* | `REEL_MAKER` | Reel Maker | All | `src/reel/` + `src/ads/` | **None (`[]`)** | [`modules/REEL_MAKER.md`](modules/REEL_MAKER.md) |
| Create *(Studio Tool)* | `PROMO_TEMPLATES` | Promo Templates | All | `src/promo/` + `src/motion/` | **None (`[]`)** | [`modules/PROMO_TEMPLATES.md`](modules/PROMO_TEMPLATES.md) |
| Create *(Studio Tool)* | `EXPLAINER_VIDEOS` | Explainer Videos | All | `src/explainer/` | **None (`[]`)** | [`modules/EXPLAINER_VIDEOS.md`](modules/EXPLAINER_VIDEOS.md) |
| Create *(Studio Tool)* | `AI_CLIPPING` | AI Clipping | All | `src/clipping/` | `clipping_` | [`modules/AI_CLIPPING.md`](modules/AI_CLIPPING.md) |
| Create *(Studio Tool)* | `MUSIC_VIDEO` | Music Video | All | `src/musicVideo/` | `music_video_` | [`modules/MUSIC_VIDEO.md`](modules/MUSIC_VIDEO.md) |
| **Edit** (`EDITING`) | `EDIT` | Timeline | Simple/Std/Pro | `EditWorkspace.tsx` (2,770L) + `edit-pro/` + `Timeline.tsx` | `timeline_`, `edit_`, `fx_`, `ofx_`, `multicam_`, `transcript_edit_`, `moment_edit_` | [`modules/EDIT.md`](modules/EDIT.md) |
| Edit | `PHOTO` | Photo | Std/Pro | `PhotoWorkspace.tsx` (3,378L) + `photo-pro/` | `photo_`, `photo_ai_` | [`modules/PHOTO.md`](modules/PHOTO.md) |
| Edit | `UPSCALE` | Upscale | Std/Pro | `UpscaleWorkspace.tsx` + `upscale-pro/` | `upscale_`, `upscale_ai_` | [`modules/UPSCALE.md`](modules/UPSCALE.md) |
| Edit | `COMPOSITING` | Composite | Std/Pro | `CompositingWorkspace.tsx` + `fusion-*` | `fusion_`, `nuke_`, `ae_`, `compositing_` | [`modules/COMPOSITING.md`](modules/COMPOSITING.md) |
| Edit | `TRIM` | Trim | Std/Pro | `TrimWorkspace.tsx` + `cut-pro/` | `cut_` | [`modules/TRIM.md`](modules/TRIM.md) |
| Edit | `POST` | Color | Std/Pro | `GradingWorkspace.tsx` + `color-pro/` | `color_`, `color_ai_` | [`modules/POST.md`](modules/POST.md) |
| Edit *(Studio Tool)* | `B_ROLL` | B-roll Finder | All | `src/broll/` | `broll_` | [`modules/B_ROLL.md`](modules/B_ROLL.md) |
| Edit *(Studio Tool)* | `LAYER_SPLIT` | Split into Layers | All | `src/layerSplit/` | `layersplit_` | [`modules/LAYER_SPLIT.md`](modules/LAYER_SPLIT.md) |
| **Review** (`REVIEW`) | `ANALYSIS` | Analysis | Std/Pro | `AnalysisWorkspace.tsx` + `src/analysisTools/` | `analysis_`, `pacing_` (3 tabs missing) | [`modules/ANALYSIS.md`](modules/ANALYSIS.md) |
| Review | `AI_ASSISTANT` | AI Assistant | Simple/Std/Pro | `src/components/AIAssistant.tsx` (1,333L) | — | [`modules/AI_ASSISTANT.md`](modules/AI_ASSISTANT.md) |
| Review | `REVIEW` | Director | Std/Pro *(role)* | `ReviewWorkspace.tsx` + `reviewLogic.ts` | `review_` | [`modules/REVIEW.md`](modules/REVIEW.md) |
| Review | `REQUESTS` | Requests | Std/Pro *(role)* | `RequestsWorkspace.tsx` + `requestsFilter.ts` | `requests_` | [`modules/REQUESTS.md`](modules/REQUESTS.md) |
| **Deliver** (`DELIVERY`) | `EXPORT` | Export | Simple/Std/Pro | `ExportWorkspace.tsx` + `export-pro/` | `export_`, `export_ai_` | [`modules/EXPORT.md`](modules/EXPORT.md) |
| **Help** (`HELP`) | `GUIDE` | Guide | Simple/Std/Pro | `GuideWorkspace.tsx` + `guideRegistry.ts` | — | [`modules/GUIDE.md`](modules/GUIDE.md) |
| Help | `CHANGELOG` | Changelog | Simple/Std/Pro | `ChangelogWorkspace.tsx` | — | [`modules/CHANGELOG.md`](modules/CHANGELOG.md) |
| Help | `ERROR_LOG` | Error log | Simple/Std/Pro | `ErrorLogWorkspace.tsx` + `errorLog.ts` | — | [`modules/ERROR_LOG.md`](modules/ERROR_LOG.md) |
| Help | `MCP` | MCP | Simple/Std/Pro | `McpWorkspace.tsx` + `src/mcp/` | — | [`modules/MCP.md`](modules/MCP.md) |
| Help | `DESIGN_SYSTEM` | Design system | Pro | `DesignSystemWorkspace.tsx` + `designStyles.ts` | — | [`modules/DESIGN_SYSTEM.md`](modules/DESIGN_SYSTEM.md) |
| **Not in Sidebar** | `OUTFIT` | *(orphaned)* | None | `OutfitWorkspace.tsx` (superseded by ConceptPhase) | — | [`modules/OUTFIT.md`](modules/OUTFIT.md) |
| **Not in Sidebar** | `SCENE_WALL` | *(phase-only)* | ProjectHub `scene_wall` | `SceneWallWorkspace.tsx` (dead guards in `App.tsx`) | — | [`modules/SCENE_WALL.md`](modules/SCENE_WALL.md) |

*(Note: `ScriptWorkspace.tsx` is a 14-line stub redirecting to Project; not in `Workspace` union.)*

## 3. Non-Page Core, Media, AI & Platform Subsystems

| Subsystem | Location | Size / Scope | Role | Module File |
|---|---|---|---|---|
| Shell & Navigation | `src/App.tsx`, `src/config/*` | 11,068L + 29 config files | Monolithic host, state, routing, MCP registration, modes | [`modules/SHELL_APP.md`](modules/SHELL_APP.md) |
| Electron Backend & Security | `electron/` | 139 JS + 148 tests (244 IPC handlers) | Main process, sandboxing, proxy, FFmpeg, local AI/agents, MCP | [`modules/ELECTRON_BACKEND.md`](modules/ELECTRON_BACKEND.md) |
| WebGL2 FX Engine | `src/fx/` | 152 src + 14 tests | Multi-pass float shaders, 9 effects, bake pipeline | [`modules/FX_ENGINE.md`](modules/FX_ENGINE.md) |
| OpenEXR Codec | `src/media/exr/` | 17 src + 1 test + 5 fixtures | Native JS (`NONE/RLE/ZIP/PXR24`) + Three.js fallback | [`modules/MEDIA_EXR.md`](modules/MEDIA_EXR.md) |
| Native OpenFX Host | `native/ofx-host/`, `electron/ofx/` | 18 C++ + 21 headers | macOS-only out-of-process OpenFX 1.5 host | [`modules/NATIVE_OFX.md`](modules/NATIVE_OFX.md) |
| VR/360 Subsystem | `src/vr/`, `src/fx/effects/vr360Reframe/` | 4 src + 2 tests + MCP `vr_*` | Equirectangular reframe FX, WebGL2 viewer, MP4 metadata | [`modules/VR_360.md`](modules/VR_360.md) |
| AI Providers & Registry | `src/services/*` | 24 provider files + registries | Gemini, Fal, Replicate, xAI, Runway, LTX, Higgsfield, MachGen, BytePlus, ElevenLabs, Sarvam, Sonauto, Sonilo, World Labs, ComfyUI, Draw Things, Midjourney, Custom/VEO Studio | [`modules/MODEL_PROVIDERS.md`](modules/MODEL_PROVIDERS.md) |
| Prompt Intelligence | `src/services/prompt*`, `wordRules*`, `src/knowledge/` | 104 prompt builders + 2 rule engines | Compilation, style/camera/character locks, word rules, moderation | [`modules/PROMPT_SYSTEM.md`](modules/PROMPT_SYSTEM.md) |
| Continuity & Memory | `creativeDnaService`, `geminiEmbeddingService`, `visionReview*`, `projectAgentTools` | 1,278L + 2,788L + vision helpers | 4-level DNA, embeddings, shot review, 63 `project_*` tools | [`modules/CONTINUITY_MEMORY.md`](modules/CONTINUITY_MEMORY.md) |
| Cost, Spend & Persistence | `usageTracker`, `usageCost`, `spendGuard`, `projectSchema`, `storageGuard`, `taskCenter` | 5 storage tiers, 13 SQL tables | Billing/usage ledger, spend limits, project.json v2, IDB+disk copy | [`modules/COST_DATA.md`](modules/COST_DATA.md) |
| Hosted Portal & API | `api/`, `server/byok/`, `src/portal/`, `src/landing/` | 17 API + 4 BYOK + 16 portal | Live Vercel serverless BYOK proxy, Stripe, Supabase portal | [`modules/HOSTED_PORTAL_API.md`](modules/HOSTED_PORTAL_API.md) |
| Embed SDK | `packages/storyboard-embed-sdk/`, `src/sdk/` | 12 files | Iframe storyboard embedding SDK | [`modules/EMBED_SDK.md`](modules/EMBED_SDK.md) |
| Legacy Root Copies | `components/`, `services/`, `workspaces/`, `hooks/`, `utils/`, `index.tsx`, `constants.tsx` | 56 files (excl. live `api/`) | Unimported stale copies retained per O-240 | [`modules/LEGACY_ROOT.md`](modules/LEGACY_ROOT.md) |
| Build, CI & Release | `.github/`, `scripts/`, `package.json` | 3 workflows, 166 scripts | Build, test runner, macOS signing, unsigned Windows, no auto-update | [`modules/BUILD_RELEASE.md`](modules/BUILD_RELEASE.md) |

## 4. Open Tracker Snapshot (Live Repo Status)

- **`tracker/APP.md` (940 rows):** `890` Completed, `15` Closed, **`35` Open** (`20` Pending, `7` Blocked [key], `5` On hold, `3` Needs you). Notable active blockers: `APP-459` (218/226 models never run live), `APP-913` (Seedance 1.5 Pro 404), `APP-915` (Grok model name drift), `APP-567` (unreproduced blank-window hang), `APP-1098` (intermittent blank clip), `APP-1147` (uncommitted Season Run wait logic).
- **`tracker/SCRIPT_GENERATOR.md` (87 rows):** `78` Completed, `7` Closed, **`2` Open** (`GEN-006` Blocked [key], `GEN-056` On hold — 5 TS/Python parity tests failing on `main`).
- **`tracker/OWNER_TODO.md` (240 rows):** `110` Done, **`113` Open**, `16` Later, `1` Blocked (`O-318`).
