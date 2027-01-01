# 27 — Agent-Ready Implementation Packages (`PKG-01`–`PKG-24`)

> Designed for autonomous execution by Codex, Claude Code, or parallel dev agents. Each package specifies **disjoint file ownership boundaries**, **dependencies**, **current evidence**, **required changes**, **migrations**, **tests**, **acceptance criteria**, **risks**, and **completion definition**. Machine-readable version: [`implementation-backlog.json`](implementation-backlog.json).

---

### `PKG-01` · P0 · Wave 1 · Fix Uncommitted Series APP-1147 Bugs
- **Objective:** Close correctness bugs in the uncommitted Season Run wait implementation before commit.
- **Scope:** `SeasonRunStep.tsx`, `SeriesBuilder.tsx`, `autonomousWait.ts`, `App.tsx:9926`.
- **Current refs:** `src/series/SeasonRunStep.tsx:64,72,133,138`, `src/series/SeriesBuilder.tsx:169`, `src/series/autonomousWait.ts:14-49`, `src/App.tsx:9926`.
- **Changes:** Pass active episode `[projectPath]` into `held(paths)` and filter in `App.tsx:9926`; call `projectRef.current?.autonomous?.stop()` unconditionally when stopping an active autonomous step; read `project?.state?.()?.storyBible ?? storyBible` in `SeriesBuilder:169`; record `0` cost when `breakIntoShots` returns `ok: false`.
- **Affected modules:** `SERIES`, `SHELL_APP` (1-line bridge). **Dependencies:** None. **Merge risk:** Check `git status` first (dirty tree!).
- **Migration:** None.
- **Tests:** Extend `src/series/autonomousWait.test.ts` (unrelated project held, stop while running, failed breakIntoShots cost).
- **AC & Done:** Unrelated held project never shows held UI; Stop aborts wait loop promptly; `npm test` + `tsc -p tsconfig.build.json --noEmit` pass; tracker `APP-1147` updated.

### `PKG-02` · P0 · Wave 1 · Electron IPC, Path, Proxy & SSRF Hardening
- **Objective:** Close all desktop main-process security, path-trust, and crash-logging defects.
- **Scope:** Exclusively `electron/*` (excluding `redactSecrets.js`/`key-injection.js` owned by `PKG-03`, `reel-ipc.js` owned by `PKG-05`).
- **Current refs:** `electron/main.js:122-131,422-429,543-544,1018-1105,1323,1437`, `local-ai.js:83,121-156,300-333`, `local-ai-utils.js:21-33`, `secure-network-proxy.js:41-52,161,179,204`, `ofx/registerOfxIpc.js:150-156`, `ffmpeg-handler.js:307-356,460,681-683,1333,2198`, `studio-mcp-server.js:91-106,157,427,532`, `midjourney-agent.js:60,522,645`, `trash-guard.js`, `export-settings.js:198,274,585`, `playback-render.js`, `local-agents.js:68,188,292,496`.
- **Changes:** Fix IPv6 ULA (`net.isIP(host)===6`, block `169.254.*`); gate `localModels:check/delete/openFolder` on approved roots + `assertNotSensitivePath`; `timingSafeEqual` + body size limit + redirect header strip in proxy; ignore renderer `ffmpegPath` in `ofx:bake` + allowlist scan paths; enforce `localOnlyInputs` in `inspectVideoStream`/`prepareVideoProxy`, guard `file://` fallbacks, cap `videoStreamInfoCache`, `workDir` cleanup in `finally`, classic `renderTimeline` runs `exportGuard`; unconditional PDF CSP + `fs.mkdtemp`; `realpathSync` in `trash-guard`; `uncaughtException`/`unhandledRejection` log redacted stacks & safe exit; guard `studioWindow` in `showMessageBox`; native confirm for `localAgents:setPolicy('allow')`; validate `noteProjectFolder` & `resolveFileArgs`; fix `labelForClient` bug; Midjourney popup/nav/permission guards; cap `playbackRender` sessions; fix `fileStem` `".."`.
- **Deps:** None. **Migration:** Verify ComfyUI/OFX/local-model roots still work smoothly for legitimate folders.
- **Tests:** Extend `electron/*.test.js` covering IPv6 domains, `169.254.169.254`, path traversal, symlink trash, `ofx:bake`, proxy body limit, `fileStem "..."`, `labelForClient`.
- **AC & Done:** All security unit tests green; zero regressions in desktop smoke launch.

### `PKG-03` · P0 · Wave 1 · Unified Secret Redaction & Key-Injection Expansion
- **Objective:** Consolidate 4 inconsistent redactors & eliminate plaintext `hfToken` storage.
- **Files:** `electron/redactSecrets.js`, `electron/key-injection.js`, `src/services/errorLog.ts`, `src/services/secretStorage.ts`, `src/services/localModelService.ts`, `src/services/veoStudioImage.ts`, `src/services/visionReviewProviders.ts`.
- **Changes:** Shared redactor covering `Bearer`/`Basic`, KV, query params (`key`, `token`, `access_token`, `api_key`, `apikey`, `auth`, `sig`, `signature`, `X-Amz-*`), and prefixes (`sk`, `pk`, `rk`, `r8`, `hf`, `AIza`, `fal`, `vs`, `ghp`, `github_pat`, `xai`); expand `key-injection.js` `RULES` to cover all 20+ providers (restricting swap to auth headers); migrate `hfToken` from `local_models_settings_v1` into `safeStorage`; fix `localModelService.ts:233` boolean precedence bug; route `comfyJson` via `localHttp`.
- **Deps:** None. **Migration:** Auto-migrate existing `hfToken` on startup before removing plaintext field.
- **Tests:** Redaction matrix test (zero secret leaks); `localModelService.test.ts` classifying `images/out.mp4` as `video: true`.
- **AC & Done:** One redactor used across main & renderer; `local_models_settings_v1` contains zero tokens.

### `PKG-04` · P0 · Wave 1 · Hosted API, BYOK Proxy, Stripe & Embed SDK Security
- **Objective:** Lock down live Vercel `api/`, `server/byok/`, Embed SDK, and web HTML entrypoints.
- **Files:** `api/**`, `server/byok/**`, `src/sdk/**`, `packages/storyboard-embed-sdk/**`, `docs/LEGACY_ROOT_FOLDERS.md`, `vercel.json`, `index.html`, `landing*.html`, `embed.html`, `pricing.html`, `docs.html`, `portal.html`, `src/portal/services/auth.ts`.
- **Changes:** Remove/disable demo auth/projects/teams stubs; `redirect: 'manual'` + DNS public-IP validation + port/cred rejection in `api/byok/proxy.js` & `server/byok/vault.js`; HKDF/scrypt key derivation (dual-read migration for existing ciphertexts); atomic SQL daily-cap check; origin allowlist + `owner`/`admin` role check on Stripe endpoints; atomic Postgres RPC for `api/usage/record.js` reading `server/byok/pricing.js`; fail-closed Embed `postMessage` (`origin`, `token`, `event.source`, `crypto` RNG, `validateMessages: true`, no query-string secret); reconcile `'library'` vs `'worldbuilding'`; add web CSP, drop stale React 19 importmaps & CDN Tailwind/PDF.js 2.16, align `4.0.18` & repo URL, remove `example.com` redirects & prod mock portal owner fallback; update `LEGACY_ROOT_FOLDERS.md`.
- **Deps:** None. **Migration:** Dual-read BYOK ciphertext migration; add Supabase SQL migration script.
- **Tests:** Add `api/`, `server/byok/`, and `packages/storyboard-embed-sdk/` tests (SSRF, redirect, double-spend mock, postMessage attacks).
- **AC & Done:** Zero demo tokens or open redirects reachable; Embed SDK rejects forged/missing-token messages; `docs/LEGACY_ROOT_FOLDERS.md` accurate.

### `PKG-05` · P0 · Wave 1 · Data-Loss Fixes: Moodboard, Plugins, SwapTab, AIAssistant & Studio Tools
- **Objective:** Stop active silent data loss, quota blowups, runaway loops, and unguarded fetches.
- **Files:** `src/services/projectService.ts`, `src/services/projectSchema.ts`, `src/workspaces/MoodboardWorkspace.tsx`, `src/workspaces/project-hub/useMoodboard.ts`, `src/services/pluginService.ts`, `src/workspaces/avatar/SwapTab.tsx`, `src/components/AIAssistant.tsx`, `src/components/LiveConversation.tsx`, `electron/reel-ipc.js`, `src/broll/brollApp.ts`, `src/musicVideo/musicVideoApp.ts`, `src/workspaces/explainer/ExplainerWorkspace.tsx`.
- **Changes:** Round-trip `categorizedMoodboard.connectors` & `thumbnailUrl` safely (per-item fetch catch); `ensureCategorizedMoodboard()` migration; remove duplicate `onWheel`, fix nested `span[role=button]`, add undo/redo; add `cueTimeline`/`choreography`/`auteurScript` to `KNOWN_PROJECT_KEYS`; enforce SHA-256 + `https:` public host in `installPlugin`, move LUTs to IDB, preserve branch on update; `ownsUploadUrl` in `SwapTab`; bounded `maxSteps` + `AbortController` in `AIAssistant:701`, remove `onScroll` `localStorage` write (`L1185`), check `geminiKeyReady`, handle local-agent image & stale closure, `AudioWorkletNode`; `reel-ipc.js` `.rendering.mp4` cleanup + `audio/flac`; `filePathOf()` in `brollApp:28`; per-project `musicVideo` draft key; content-hash autosave sig in `ExplainerWorkspace:209`.
- **Deps:** None. **Migration:** Idempotent `legacy-mb-<id>` moodboard migration.
- **Tests:** Round-trip `projectService` connectors test; `pluginService` SHA-256/URL/quota tests; `SwapTab` URL ownership test; `AIAssistant` loop-cap test; `reel-ipc` cancel cleanup test; `brollApp` POSIX test.
- **AC & Done:** All 8 defect classes resolved with regression tests.

### `PKG-06` · P0 · Wave 1 · Urgent Jan 2027 Deprecations, Cost Ledger, Interchange & VR Hardening
- **Objective:** Address imminent fal shutdowns (`2027-01-03`/`04`/`16`), cost invariant bug, auto-spend on mount, interchange bugs, and VR OOM.
- **Files:** `src/services/modelLifecycle.ts`, `src/services/modelCapabilityRegistry.ts`, `src/utils/usageCost.ts`, `src/utils/generationPricing.ts`, `src/data/defaultCostRates.ts`, `src/services/batchEstimate.ts`, `src/workspaces/script-generator/TopicsWorkspace.tsx`, `src/utils/interchangeCore.ts` *(new)*, `src/utils/fcpxmlExport.ts`, `openTimelineIOExport.ts`, `openTimelineIOImport.ts`, `vfxHandoffManifest.ts`, `vfxScriptExport.ts`, `src/workspaces/ExportWorkspace.tsx`, `src/mcp/modules/vrTools.ts`, `src/vr/Vr360Viewer.tsx`.
- **Changes:** Update fal replacements/warnings for `aurora`, `wan 2.1/2.2`, `topaz`; resolve `APP-913` & `APP-915`; make `MODEL_CAPABILITY_RECORDS` immutable; fix `NO_GENERAL_RATE` in `summarizeByScene`; unify `resolveCostRate` + `1.02` margin + exact `batchEstimate` lookup + stale Nov 1 text; default `topicAutoRefill` to `false` + sanitize `source` href; extract `interchangeCore.ts` (rational NTSC, `clip.disabled`, track activity, newline-safe `# WARNING`); fix OTIO import `speed`; route `ExportWorkspace` formats through `interchangeBuild`; bound & contain `vr_spherical_metadata` + dispose WebGL2 in `Vr360Viewer`.
- **Deps:** None. **Tests:** `usageCost` `NO_GENERAL_RATE` invariant test; NTSC & `clip.disabled` tests for all exporters; `vfxScriptExport` newline test; `vrTools` size/path test.
- **AC & Done:** Zero imminent unaddressed fal shutdowns; `summarizeByScene === summarizeUsage` holds; Topics makes 0 calls on mount.

### `PKG-07` · P0 · Wave 2 · Set Design Classic Security & World Gen Hardening
- **Files:** `src/workspaces/SetDesignWorkspace.tsx`, `src/setdesign/blenderExport.ts`, `src/workspaces/WorldGenerationWorkspace.tsx`, `src/services/worldHistory.ts`, `src/types.ts` (`MediaItemType`).
- **Deps:** `PKG-03`. **Changes:** Replace `buildBlenderImportScript` with `blenderExport.ts` (`https:`-only downloads); fix Classic `spot`/`area`/`sun` lights & blob revoke & stale async `nextState`; add `model3d`/`splat` media types; sandbox Marble `<iframe>`, validate `window.open` with `isWorldViewerUrl`, fix BYOK proxy gate, expose `multi-image` mode, hide/remove Splat→Mesh stub.
- **Tests:** `blenderExport.test.ts` (newline escape, Y→Z, URL check); `WorldGen` BYOK & URL tests.
- **AC & Done:** Zero Python injection; valid `.glb`/`.spz` typing; World Labs works over managed proxy.

### `PKG-08` · P0 · Wave 2 · Node Space Port Contract, Guards & BulkQueue Polish
- **Files:** `src/workspaces/NodeWorkspace.tsx`, `src/data/nodePortTypes.ts`, `src/workspaces/BulkQueueWorkspace.tsx`, `src/services/bulkQueueRunner.ts`, `src/services/bulkQueueRoutes.ts`, `src/mcp/toolModules.ts`, `src/mcp/modules/reviewTools.ts`.
- **Deps:** `PKG-02`. **Changes:** Make `output` accept `['image','video','audio']` and align `filter`/`chroma`/`blend` runtime vs port types; wire `spendGuard` + `gatePrompt` into graph run; mark `Sampler` migration-only; add unattended word-rules preflight + accurate key readiness + remove `!` assertion + fix `1000`/`5000` cap msg in `BulkQueue`; fix `review_get_annotation_image` vs `shortenDataUrls`.
- **Tests:** Port-vs-executor contract test; `bulkQueueRoutes` preflight test; `reviewTools.test.ts` calling `review_get_annotation_image`.
- **AC & Done:** Zero runtime port throws; zero unguarded paid Node runs.

### `PKG-09` · P1 · Wave 2 · Unified Blob Lifecycle & Inline Binary Extraction
- **Files:** `src/utils/blobRegistry.ts`, `src/services/projectService.ts`, `src/workspaces/ScriptCueTimelineWorkspace.tsx`, `src/choreography/glbModel.ts`, `src/workspaces/PrevisWorkspace.tsx`, `src/media/exr/exrLoader.ts`, `src/workspaces/upscale-pro/upscaleRuntime.ts`, `src/workspaces/PhotoWorkspace.tsx`, `src/workspaces/media-pro/MediaCard.tsx`.
- **Deps:** `PKG-05`. **Changes:** Ref-counted `blobRegistry`; extract Choreography `.glb` & Previs Mixamo clips to `media/models/`; stop saving dead `blob:` URLs in `CueTimeline` (revoke cleanly); revoke EXR/Upscale/Photo/MediaCard blobs; cap EXR LRU by bytes; gate `avpe.upscalePro.mock` to dev/explicit UI flag; move `unsharpMask` off main thread & fix >4K grain cap.
- **AC & Done:** Adding 5 MB GLB adds <500 B to `project.json`; zero `blob:` persisted; zero unrevoked blob leaks in touched modules.

### `PKG-10` · P1 · Wave 3 · Unified AI Provider Gateway & Live Verification Harness
- **Files:** `src/core/providerGateway.ts` *(new)*, `src/services/{gemini,falAi,replicate,xai,runway,ltx,higgsfield,machgen,elevenLabs,sonauto,sonilo,falAudio,worldLabs,customEndpoints,comfyUi}Service.ts`, `visionReviewProviders.ts`, `providerFailure.ts`, `appWidePreferredProvider.ts`, `apiKeyCheck.ts`.
- **Deps:** `PKG-06`. **Changes:** Wrap all 24 adapters in `executeProviderRequest` (`providerFetch` AbortSignal, timeout, quota-aware `classifyFailure`/`withProviderRetry`, BYOK proxy support, explicit `UsageTag`); expand `appWidePreferredProvider` & `apiKeyCheck` to all integrated providers; split `geminiService.ts` (4,831L) by domain; add opt-in Live Model Verification Harness (`F-136`).
- **AC & Done:** 0 unguarded raw `fetch` calls in provider adapters; `providerFailure` active across all 24; Cancel aborts HTTP immediately.

### `PKG-11` · P1 · Wave 3 · Unified Prompt Intelligence & Creative Policy Engine
- **Files:** `src/services/promptCompiler.ts`, `src/utils/modelPromptGuides.ts`, `src/services/promptStyle.ts`, `src/services/wordRules.ts`, `wordRulesGate.ts`, `wordRulesStore.ts`, `promptModeration.ts`, `src/data/prompt_templates.json`.
- **Deps:** `PKG-06`. **Changes:** Build 7-stage `PromptEngine` (Plain/Structured/Blueprint/Auteur/Hybrid + model-first resolution + diff + immutable version hash); merge `wordRules` + `promptModeration` into Tiered Policy Engine (safety hard-block vs optional provider advisory hint); remove meaning-inverting starter rows (`injured child→resting child`, etc.) & sentence deletion; stop empty-replacement words aborting unattended runs.
- **AC & Done:** Zero double-shaping; dramatic intent preserved; single compiler adopted by all generators in Wave 4.

### `PKG-12` · P1 · Wave 3 · Unified Persistent Spend Guard & Project Budgets
- **Files:** `src/services/spendGuard.ts`, `src/workspaces/{Sound,Avatar,VoiceStudio,Design}Workspace.tsx`, `src/reel/ReelMakerWorkspace.tsx`, `src/explainer/ExplainerWorkspace.tsx`.
- **Deps:** `PKG-06`. **Changes:** Canonical `provider:model` keys; persist session/project/daily totals; fail closed (or require confirm) on unpriced models when `maxCost > 0`; wire all unguarded paid surfaces (`Sound` music/SFX/Demucs, `Avatar`, `Voice`, `Design` `generateLayer`, `Reel`, `Explainer`).
- **AC & Done:** Every paid entry point respects user spend caps across restarts.

### `PKG-13` · P1 · Wave 4 · ImageGen & VideoGen 4-Zone Studio Redesign + IDB History
- **Files:** `src/workspaces/ImageGenerationWorkspace.tsx`, `VideoGenerationWorkspace.tsx`, `src/workspaces/imageGen/*`, `src/services/comfyUiService.ts`, `src/App.tsx:5623`.
- **Deps:** `PKG-09`, `PKG-10`, `PKG-11`, `PKG-12`. **Changes:** Split monoliths into 4-zone workbenches (Ref Tray, Live Viewer/Mask/Compare, Inspector w/ Diff, IDB Take Filmstrip); resolve Auto *before* billing/ref-limit/shaping/evidence; fix `qwen-max-fal-edit`, `@Name` stripping, lazy MP4 encoding, `grok-video` local file check, Veo extra refs, `kling-motion` controls & audio toggles; fix `Animate` handoff (transfer prompt + auto-switch I2V); eliminate `handleReuse` compounding; real HTTP abort; mask/inpaint & compare strip; ComfyUI `response.ok` & timeout.
- **AC & Done:** Pure `resolveImageRequest` / `resolveVideoRequest` unit-tested; zero billing bypass or compounding reuse; history survives reload with zero `blob:` URLs.

### `PKG-14` · P1 · Wave 4 · ProjectHub Slimming, Dead Route Cleanup & Team Decoupling
- **Files:** `src/App.tsx`, `src/workspaces/ProjectHubWorkspace.tsx`, `src/workspaces/project-hub/*.tsx`, `OutfitWorkspace.tsx`, `TeamWorkspace.tsx`, `MicrodramaWorkspace.tsx`.
- **Deps:** `PKG-01`, `PKG-05`. **Changes:** Strip ~4,100L unused copied imports across 10 phase files; delete dead `NewProjectModal`, `!teamMode` branch, `OUTFIT` route (redirect to `PROJECT`), standalone `SCENE_WALL` guards; mount `TeamPhase` directly from `TeamWorkspace`; fix `Microdrama` default tab & unused props; raise `recentProjects` cap (8 → 50+), fix `handleCloseProject` stale resets & `handleCreateNewProject` `waitUntil`; route `WorldbuildingPhase` via `pipelineTextService` & `MarketingPhase` via `modelCatalogs`.
- **AC & Done:** Zero dead routes/unused imports; Team mounts without ProjectHub; Distribution sees >8 projects.

### `PKG-15` · P1 · Wave 4 · Script Platform Unification (`ScriptGen` + `ScriptFlow` + `Auteur`)
- **Files:** `src/scriptgen/*`, `src/workspaces/script-generator/*`, `src/workspaces/ScriptFlowWorkspace.tsx`, `src/workspaces/AuteurScriptStudioWorkspace.tsx`, `src/auteurScript/*`, `src/services/cueTimeline.ts` *(rename)*, `tracker/SCRIPT_GENERATOR.md`.
- **Deps:** `PKG-10`, `PKG-11`. **Changes:** Single-key IDB `get()` + `diskCopy` tombstones; resolve `GEN-056` parity; switch `ScriptFlow` to `pipelineTextService` + per-project storage + fix `sceneNumber` append offset; add explicit Import/Push bridge between `Auteur` and `storyBible.script`/`shotPrompts`, confirm Library delete, 60s snapshot throttle, post-dispatch spend; share video-script eval helper between `Auteur EvalView` & `CueTimeline MatchReportPanel`; resolve `cueTimeline.ts` name clash.
- **AC & Done:** All 3 authoring modes share `ProjectScriptDocument` without cross-project leaks; `GEN-056` green.

### `PKG-16` · P1 · Wave 4 · Shared `clipOps.ts`, Natron Merge, Photo Memory & FX Fixes
- **Files:** `src/timeline/clipOps.ts` *(new)*, `src/workspaces/{edit-pro,cut-pro,sound-pro}/editOps.ts`, `CompositingNodeStudioView.tsx`, `NatronCompositorPanel.tsx`, `CompositingWorkspace.tsx`, `fusion-shared/depthEstimator.ts`, `PhotoWorkspace.tsx`, `photo-pro/compositor.ts`, `src/fx/{renderer,bake,ofx}.ts`, `src/fx/dev/fxLab.ts`.
- **Deps:** `PKG-09`. **Changes:** Extract unified `clipOps.ts`; migrate & retire duplicate ReactFlow Natron panels into `CompShell`; verify SHA-256/SRI on Depth Anything V2 ONNX; lower `Photo` RAM budget (256 MB) + spill to IDB + structural cache key; guard CorridorKey path; allow `FxRenderer` retry, call `destroyInstance`, escape `fxLab` HTML; add `vr360Reframe` `cpu.ts`/parity tests.
- **AC & Done:** Single node-graph renderer on Composite; uniform split/transition/keyframe behavior across Edit/Cut/Sound.

### `PKG-17` · P1 · Wave 4 · Studio Tools Core (`studioRoutes`/`ipc-helpers`) & 100% MCP Parity
- **Files:** `src/services/studioRoutes.ts` *(new)*, `electron/studio-ipc-helpers.js` *(new)*, `src/clipping/clippingApp.ts`, `src/reel/*`, `electron/{reel,promo,explainer,stickman}-ipc.js`, `src/mcp/modules/{reel,promo,explainer,analysisExtra}Tools.ts` *(new)*, `src/mcp/modules/*.test.ts`, `src/workspaces/AnalysisWorkspace.tsx`, `src/workspaces/McpWorkspace.tsx`.
- **Deps:** `PKG-12`. **Changes:** Break `clippingApp`/`reel` cross-tool hub coupling; share IPC helpers; add MCP modules for `REEL_MAKER`, `PROMO_TEMPLATES`, `EXPLAINER_VIDEOS`, and 3 `ANALYSIS` tabs; live-sync `Analysis` model IDs; add tests for `brollTools`, `layerSplitTools`, `musicVideoTools`, `pacingTools`; enforce `mcpPrefixes` validation in `studioToolsRegistry.test.ts`; fix `McpWorkspace` memo deps; add `onAddToTimeline` parity.
- **AC & Done:** Zero `mcpPrefixes: []` gaps; every MCP module has `.test.ts`.

### `PKG-18` · P1 · Wave 4 · Asset Library, Distribution, Brand Kit, Shot Manager & Research
- **Files:** `src/workspaces/AssetLibraryWorkspace.tsx`, `src/data/assetPacks.ts`, `src/workspaces/DistributionWorkspace.tsx`, `src/publishing/YouTubeUploadPanel.tsx`, `src/workspaces/BrandKitWorkspace.tsx`, `src/brand/CampaignPanel.tsx`, `src/workspaces/ShotTakeManagerWorkspace.tsx`, `src/takeManager/shotManagerExport.ts`, `src/components/{ProjectResearchPanel,KnowledgeGraphPanel,NotebookLMPanel}.tsx`, `src/workspaces/ReviewWorkspace.tsx`, `src/workspaces/RequestsWorkspace.tsx`.
- **Deps:** `PKG-14`. **Changes:** Reuse `useLibraryAssets.ts`, real `recent` sort, remove placeholder pack, validate pack URLs, move packs to IDB; parallel `Distribution` reads & batched `setStoryBible`; debounce `BrandKit` sliders & use `pipelineTextService` in `CampaignPanel`; desktop folder export + `shotId` report key + `NearViewport` in `ShotManager`; `safeExternalHref`, deterministic `KnowledgeGraph`, persistent `NotebookLM` notes bridge; `Review` `app-page-scroll`, full `Requests` PDF HTML.
- **AC & Done:** Zero duplicated asset mappers, unvalidated links, or blocked multi-download loops.

### `PKG-19` · P1 · Wave 5 · Build, Signing, Auto-Update & CI Expansion
- **Files:** `scripts/build-main.js`, `package.json`, `scripts/run-tests.mjs`, `.github/workflows/{pr-checks,desktop-release}.yml`, `electron/entitlements.mac.plist`, `electron/updater.js` *(new)*.
- **Deps:** `PKG-02`, `PKG-04`. **Changes:** Set `NODE_ENV=production` in desktop build; verify `ffmpeg-static` in `asarUnpack`; move `stripe`/`micro`/`@types/micro`/`playwright-core` out of runtime `dependencies`; implement signed `electron-updater` (or drop `latest*.yml` until ready); configure Windows code signing; review macOS entitlements; expand CI to cover `api/`, `server/byok/`, `packages/storyboard-embed-sdk/`, `check-release-env.mjs`, and `npm run build`.
- **AC & Done:** Clean release artifact verified signed & update-checked; CI catches backend/SDK regressions.

### `PKG-20` · P2 · Wave 5 · `ProjectContext`, `EventBus`, Global Undo, `Ctrl+K` & Inbox
- **Files:** `src/core/*`, `src/config/commandPalette.ts`, `src/services/taskCenter.ts`, `src/services/errorLog.ts`, `src/workspaces/DesignWorkspace.tsx`.
- **Deps:** `PKG-14`. **Changes:** Typed reactive project store removing `App.tsx` prop drilling; typed `EventBus`; global undo contract (adding undo to `Moodboard`, `Design`, `Previs`, `Auteur` Library, `SceneWall`); omnibox `Ctrl+K` (resolving Edit conflict); unified Notification/Activity/Error Inbox + MCP read tool for `errorLog`.
- **AC & Done:** Zero stale cross-page state; `Ctrl+K` finds shots/assets/scripts/commands cleanly.

### `PKG-21` · P2 · Wave 5 · Durable Job Queue, `project.json` v3, Continuity & QC Gate
- **Files:** `src/core/jobQueue.ts`, `src/services/{projectSchema,taskCenter,nodeJobQueue,geminiEmbeddingService,projectAgentTools,shotIdentity,shotContextComposer,reviewLogic}.ts`, `src/core/qcGate.ts`.
- **Deps:** `PKG-10`, `PKG-13`. **Changes:** Durable IDB/disk Job Queue with per-provider concurrency caps & restart inspection; `project.json` v3 migrations (UUIDs, asset paths, backup first); split `geminiEmbeddingService` (1,278L) & `projectAgentTools` (2,788L); include `visualStyle`/`aspectRatio`/`worldLook`/ref edits in `shotIdentity` hash; dedupe `shotContext` by `referenceId`; unified Pre-Delivery QC Gate linking `export-guard`, `visionClipReview`, `voiceQc`, `deliveryFindings`, and `ReviewWorkspace`.
- **AC & Done:** Interrupted batches recover cleanly without double-billing; QC Gate catches drift before Export.

### `PKG-22` · P2 · Wave 6 · Unified 3D Stage Core & Spatial Convergence
- **Files:** `src/stage3d/*`, `src/setdesign/*`, `src/scene/*`, `src/shotdesigner/*`, `src/previs/*`, `src/choreography/*`, `src/workspaces/SceneMapWorkspace.tsx`.
- **Deps:** `PKG-07`, `PKG-09`. **Changes:** Canonical Y-up meters / `-Z` `CameraPose` & single animation track; delegate `setDesignAdapter` math to `coords`/`cameraMath`; retire legacy pixel 2D `SceneMap` & `SceneMap3DView`; enable `Previs` to load real `SetDesign` rooms/props/lights/audio; fix `Previs` controlled camera-move select, `rAF`/offline render & GPU disposal; export `Choreography` moves cleanly to `SetDesign`/`Previs`.
- **AC & Done:** Coordinate-roundtrip test passes across all 4 spatial modules + VR conversion helper.

### `PKG-23` · P2 · Wave 6 · Dockable Workspaces, UUID Asset Graph, HDR EXR & A11y CI
- **Files:** `src/layout/*`, `src/assets/assetGraph.ts`, `src/media/exr/*`, `src/fx/effects/acesTransform/*`, `scripts/audit-ui-pages.mjs`, `src/workspaces/DesignSystemWorkspace.tsx`.
- **Deps:** `PKG-20`, `PKG-21`. **Changes:** Resizable dockable panels + layout presets across Image/Video/Nodes/Post; UUID Asset Graph tracking provenance/licenses/cross-project refs; native/WASM OpenEXR (`PIZ`/`B44`/`DWAA`/AOVs) + tiled >4K ACEScg HDR pipeline; `axe-core` WCAG AA CI gate; dynamic token list in `DesignSystemWorkspace`.
- **AC & Done:** Zero critical `axe-core` violations; HDR EXR round-trip preserves AOVs & dynamic range.

### `PKG-24` · P2–P4 · Wave 7 · Strategic Expansion (Multi-Agent, SQLite, OFX, Enterprise)
- **Sub-packages (execute as independent PRs after `PKG-21`/`PKG-23`):**
  - `PKG-24a` (P2): 10-Role Multi-Agent Studio Orchestrator (`F-121`) + Targeted In-Shot Retake (`F-130`).
  - `PKG-24b` (P3): Local SQLite FTS5 Project/Asset Index (`F-137`) + Semantic Search (`F-132`).
  - `PKG-24c` (P3): Live-Action Script Breakdown/Stripboard/Budget/Call Sheets (`F-122`, `F-135`).
  - `PKG-24d` (P3): Multi-Keyframe (16+) Video Control (`F-139`) + AAF Export (`F-074`) + Direct Social Publishing (`F-025`).
  - `PKG-24e` (P3): CMake Cross-Platform Windows/Linux OpenFX Host (`F-133`) + Photorealizer real segmentation (`F-076`).
  - `PKG-24f` (P4): Interactive Story Export (`F-127`) + Enterprise RBAC/Immutable Audit/Encrypted Backup (`F-128`) + Sandboxed Plugin SDK (`F-129`).
- **AC & Done:** Each sub-package ships with full tests, docs/page guide updates (per `CLAUDE.md`), and tracker updates.
