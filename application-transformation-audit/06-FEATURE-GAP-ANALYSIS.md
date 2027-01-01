# 06 — Feature Gap Analysis (Complete Production Lifecycle)

> Evaluates all 8 minimum studio capability pillars (A–H) from the audit brief, explicitly distinguishing **Existing (verified)** vs **Partial/Broken** vs **Proposed (missing)**.

## A. Development & Pre-Production

| Capability | Current Coverage | Gap / Deficit | Proposed Transformation |
|---|---|---|---|
| Project management | **Strong** (`PROJECTS`, trash recovery, duplicate, rename, atomic save) | Hard cap of **8** recent projects (`App.tsx:3358`); heuristic-only status; no SQLite index | Raise/unify index (50+ / SQLite), persistent project status/tags/archive |
| Production management | **Partial** (12-phase hub, `TaskCenter`) | No call sheets, stripboard, shooting schedules, crew assignment, milestone Gantt | Add Production Management module (`F-122`, `F-135`, P3) |
| Research & knowledge mgmt | **Partial** (`NOTEBOOKLM` 3 tabs, Brave search, SVG graph, MCP bridge) | Ephemeral NotebookLM chat, non-deterministic 420-frame graph, unvalidated hrefs | Persist sessions, deterministic graph, push notes → ScriptGen Step 2 |
| Content strategy / Idea dev | **Strong** (`SCRIPT_GEN_TOPICS`, niche library, trends) | `topicAutoRefill` defaults ON (unexpected spend on mount!) | Opt-in refill, audience/ROI strategy scoring |
| Story, script & screenplay | **Strong but fragmented** (4 surfaces: ScriptGen, ProjectHub, ScriptFlow, Auteur) | ScriptFlow ignores `pipelineTextService` & uses global `localStorage`; Auteur discards `storyBible.script`/`shotPrompts` | Unified Script Core with Wizard/Quick/Auteur modes sharing one script & revision graph |
| Narrative intelligence & structure | **Strong** (`SCRIPT_GEN` structures, Script Doctor, Auteur 5-lens audit) | No cross-episode narrative arc/plot-hole detector across Series | Add Series-level Story Arc & Continuity Analyzer |
| Series universe & episode continuity | **Strong** (`SERIES` 12-step builder, cast-over-time) | Uncommitted APP-1147 `held()`/`stop()` bugs; stale `storyBible` read in `SeriesBuilder` | Fix APP-1147 + unify lore IDs across episodes & Project Hub |
| Character dev, relationships & world-building | **Strong** (`ConceptPhase`, `worldbuildingTypes`, `CharacterChat`) | `worldbuilding*` name collides with 3D `WORLD_GEN`; no relationship graph editor | Rename narrative lore domain, add Character Relationship Graph & Identity UUIDs |
| Visual & style development | **Strong** (`MOODBOARD`, `styleLock`, `filmLookData`, `DESIGN`) | Split-brain moodboard; `projectService` drops `connectors`; no undo | Unified Moodboard + Style DNA tokens injected into every generator |
| Creative briefs & Director's treatment | **Strong** (`DirectorPhase`, `CreativeDNA` 4-level cascade) | Unknown personas silently fall back to `'prestige'`; not read by all generators | Expose DNA override badge everywhere (Image/Video/Nodes/Color/Sound) |
| Audience targeting | **Partial** (`AnalysisWorkspace` Audience Fit) | Doesn't feed platform-specific pacing/hooks automatically to Reel/Export | Connect Audience Profile → Delivery Presets & Script hooks |
| Budgeting & scheduling | **Partial** (cost rates, `spendGuard`, `usageLedger`) | No AI+human production budget planner, phase estimates, or burn-down chart | Project Budget envelope + live phase burn-down (`F-116`, `F-122`) |

## B. Cinematic Planning

| Capability | Current Coverage | Gap / Deficit | Proposed Transformation |
|---|---|---|---|
| Scene / Sequence / Shot management | **Strong** (`SceneWall`, `StoryboardPhase`, `ShotManager`, `Series`) | `ShotManager` owns archive/notes exclusively; `SceneWall` dead standalone guards | Unified Shot/Scene card contract + Sequence grouping + archive strip inside Storyboard |
| Storyboarding & Animatics | **Strong** (`StoryboardPhase`, `PREVIS`, `animatic.ts`) | `PREVIS` disconnected from `SetDesign` rooms/props/cameras; no audio track in animatic | Link `PREVIS` directly to `SetDesignState` + voiceover scratch track |
| Camera shots, movements, angles, lenses | **Strong** (`cameraData.ts`, `knowledge/registry.ts`, `ShotDesigner`, `Choreography`) | 5 incompatible coordinate/yaw conventions across 3D/camera tools | Single `CameraPose` + Y-up/`-Z` math core (`F-131`) |
| Lighting, composition, blocking | **Strong** (`LightingPlanEditor` photometry, `planScene.ts`, `lightingData.ts`) | Classic Set Design downgrades `spot`/`area`/`sun` lights; unpersisted sun settings | Retire Classic into Set Pro; single lighting model |
| Expressions, body language, actions | **Strong** (`characterSheetPrompts`: 32 expressions, 12 poses; `previs` 10 actions) | No facial-expression rig preview or emotion-arc timeline across a scene | Link emotion curve → character performance prompts & TTS mood |
| Costume, props, locations, set design | **Strong** (`ConceptPhase` outfits, `SetPro`, `productionLibraries`) | `OUTFIT` orphaned; `productionLibraries` hidden from `AssetLibrary` | Retire `OUTFIT`; surface wardrobe/prop/set sheets in Asset Graph |
| Cinematic continuity & emotional rhythm | **Partial** (`visionReview`, `geminiEmbeddingService`, `CreativeDNA`, `pacing.ts`) | `shotIdentity` misses `visualStyle`/`aspectRatio`/`worldLook`/ref edits; no 180°/eyeline check on rendered video | Full continuity hash + automated cut-to-cut eyeline/wardrobe/lighting drift report |

## C. AI Content Generation

| Capability | Current Coverage | Gap / Deficit | Proposed Transformation |
|---|---|---|---|
| Text / Image / Video generation | **Broad** (226 registry models) | **218/226 models unverified live** (`APP-459`); Auto billing bypasses; broken `APP-913`/`915`; fal deprecations in Jan 2027 | Provider Gateway + Live Verification Harness (`F-106`, `F-107`, `F-136`) |
| Audio / Music / SFX / Voice | **Very Strong** (`VOICE` 9 engines, `SOUND` Lyria/Sonauto/Eleven/Mirelo/SAM/Demucs/Sonilo) | `remoteAudioMastering` stub; Sonilo only in Nodes; missing `spendGuard` in Music/SFX/Demucs/Voice | Unified Audio Generation panel + spend guards everywhere |
| Voice cloning with consent | **Strong** (`VoiceConsentCard`, `characterVoice.checkConsent`) | Main `AvatarWorkspace` talking-avatar tab skips likeness consent | Enforce `LikenessConsentCard` across ALL avatar/swap/lip-sync modes |
| Lip sync & motion control | **Strong** (`LipSyncTab`, `kling-motion`, `wan-replace`, `aurora`, `h3-lipsync`) | `VideoGen` hardcodes `kling-motion` params & `h3-lipsync` ignores prompt | Unify motion/lip-sync controls via shared capability descriptors |
| Character/Env/Style consistency | **Strong** (`characterLocks`, `styleLock`, `filmLook`, turnarounds, `@Name` tags) | `@Name` tags not stripped from ImageGen prompt; `Veo` discards extra element images | Structured subject-token binding mapped cleanly per provider |
| I2I / I2V / V2V / Multi-ref / First+Last | **Broad** (`ImageGen`, `VideoGen`, `momentEdit`) | `grok-video` silently drops local files; `custom-video` ignores endFrame/audio/refs | Pre-flight capability compatibility matrix + auto-upload/bridge |
| Multi-keyframe & Video Extension | **Partial** (start/end frame, Burst Frame, frame chaining) | No 16-keyframe trajectory timeline (vs Luma Ray 3.2); no targeted shot retake UI | Multi-keyframe shot strip (`F-139`) + Targeted Retake (`F-130`) |
| Inpaint/outpaint, upscale, bg replace | **Partial** (`Photo` fill/expand, `Upscale` Replicate/LTX/Ruby, `rembg`) | No mask/inpaint inside `ImageGen`; Upscale drops grain >4K & freezes on 40 MP sharpen | Shared Canvas/Mask component in ImageGen + WebGL/worker sharpen |
| Restoration & 3D World gen | **Partial** (`GFPGAN`/`RestoreFormer` in Nodes, World Labs Marble) | `WorldGen` hides `multi-image` mode; Splat→Mesh disabled stub; `.glb`/`.spz` typed `'image'` | Proper `model`/`splat` media types, expose multi-image, BYOK proxy fix |

## D. Prompt Intelligence

- **Existing:** 104 prompt builders, `modelPromptGuides.ts` (15 guides), `promptStyle.ts` (17 families), `promptCompiler.ts`, `cameraPromptCompiler.ts`, `wordRules.ts` + `wordRulesGate.ts`, `promptModeration.ts`, `prompt_templates.json`.
- **Critical Gaps:**
  - `compilePrompt` has **only 1 caller**; `ImageGen`/`VideoGen` double-shape under Auto.
  - **Overly restrictive rules strip creative intent**: `wordRules.ts` turns `"injured child"` → `"resting child"`, `"desperate child"` → `"hopeful child"`; `promptModeration.ts` deletes entire dramatic sentences; empty-replacement words abort unattended runs.
  - **Missing:** immutable prompt versioning, diff preview (raw → structured → provider-adapted → policy-reviewed), A/B prompt-to-output evaluation, context-injection inspector showing *exact* locked tokens & references sent.

## E. Asset & Creative Library

- **Existing:** `ASSET_LIBRARY`, `useLibraryAssets.ts` (8 consumers), `assetPacks.ts`, `productionLibraries.ts`, `knowledge/registry.ts`, `brandKits.ts`, `setdesign/libraries/*` (Poly Haven, ambientCG, Sketchfab, Smithsonian).
- **Critical Gaps:** No central UUID **Asset & Reference Graph** (`F-120`); no cross-project usage/provenance ("used in 4 shots across 2 episodes"); `AssetLibrary` duplicates `useLibraryAssets.ts` and has a placeholder pack slot + no-op `recent` sort; no global semantic/tag search; `.glb`/`.spz` mistyped as `'image'`; `localAssetLibrary` absent.

## F. Production & Post-Production

- **Existing:** `EDIT` (multitrack NLE, multicam, transcript edit, moment edit, render cache, captions/ASS RTL+Devanagari), `TRIM` (Cut page), `COMPOSITING` (Fusion/AE/Nuke + AI VFX), `POST` (Color Pro GPU nodes + scopes), `SOUND` (Fairlight/Pro Tools/Studio DAW), `EXPORT` (FCPXML, OTIO, EDL, XMEML, SRT/VTT, Nuke/Natron scripts, Delivery Check).
- **Critical Gaps:** 3 divergent `editOps.ts`; `clip.disabled` & NTSC rate bugs in OTIO/VFX interchange; **AAF export missing** (`L-04`); **OpenEXR** lacks native PIZ/B44/DWAA/AOVs & HDR 16-bit end-to-end grading (`F-123`); **OpenFX macOS-only** (`F-133`); **no built-in motion-graphics keyframe curve editor unified with Export**; **no direct social publishing** beyond private YouTube (`F-025`).

## G. AI Intelligence & Automation

- **Existing:** Single `AIAssistant` copilot + `LiveConversation`, `StudioAgent` strip (resumable project run), `AutonomousProject` multi-project runner, `SeasonRun`, `agentRegistry.ts` (3 built-in + 6 unverified), 59 MCP modules, `local-agents.js` (Claude/Codex/Gemini ACP).
- **Critical Gaps:** No coordinated **10-role Multi-Agent Studio Orchestrator** (`F-121`); unbounded `while(true)` loop & `onScroll` localStorage stall in `AIAssistant`; no centralized human-approval inbox across agents; no automated self-healing retry/fallback graph; no unified Pre-Delivery QC Gate (`F-126`).

## H. Platform & Administration

- **Existing:** Multi-provider BYOK + optional managed proxy/key-injection, `safeStorage` secrets, `errorLog`, `taskCenter`, `spendGuard`, `usageTracker`, Supabase team schema (13 tables), `DESIGN_SYSTEM`, `GUIDE`, `CHANGELOG`, `MCP`, CI workflows.
- **Critical Gaps:** **No auto-update** (`electron-updater` missing); **unsigned Windows builds**; live-exposed vulnerable `api/` + `server/byok/` endpoints; **no enterprise RBAC / immutable audit log / encrypted backup bundle** (`F-128`); **no sandboxed Plugin SDK** (`F-129`); **no unified Notification & Activity Center** (`F-134`); **weak observability** (429 silent catches, `uncaughtException` not logged to `diagnostics.log`).
