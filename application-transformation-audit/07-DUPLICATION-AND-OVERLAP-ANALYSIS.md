# 07 — Duplication & Overlap Analysis

> Every overlap below is verified directly against source files in `f:\ai-video-production-editor` (v4.0.18).

## 1. Module-Level Overlap Map

| Domain | Overlapping Modules / Files | Evidence of Duplication | Risk / Cost | Verdict |
|---|---|---|---|---|
| **Character Outfits** | `OutfitWorkspace.tsx` vs `project-hub/ConceptPhase.tsx` + `useConceptPhase.ts` | `OUTFIT` is missing from `workspaceNav`/`uiModes`; `App.tsx:2984` redirects startup to `PROJECT`; `ConceptPhase` does full AI outfit/angle/swimsuit gen. | Dead code (354L), maintenance confusion | **Retire `OUTFIT`** (`CON-01`) |
| **Moodboard** | `MoodboardWorkspace.tsx` (`categorizedMoodboard`) vs `ProjectHub/ScriptPhase.tsx` (`useMoodboard.ts`, `storyBible.moodboard`) | Zero cross-reads; editing in `MoodboardWorkspace` creates empty categorized board hiding all `ScriptPhase` uploads (`L161`). | **Active silent data hiding** + dropped `connectors` | **Merge onto one board** (`CON-02`) |
| **Set Design 3D** | `SetDesignWorkspace.tsx` (Classic, 3,281L) vs `src/workspaces/set-pro/*` + `src/setdesign/*` | 2 WebGL renderers (ACESFilmic vs AgX), 2 Blender exporters (Classic has Python injection + wrong axes), 2 Sketchfab clients, 2 AI mutation engines, 2 primitive specs (`sphere` 1.2m vs 1.0m, `plane` 3×3 vs 2×2), 2 World Labs UIs, 3 animation tracks (`animation`, `cameraPath`, `stage.animation`). | Desynced undo/redo, injection bug, GPU leaks | **Merge Classic into Set Pro** (`CON-03`) |
| **Scene Map** | Legacy 2D `sceneMapTypes.ts` + `SceneMap3DView.tsx` vs Shot Designer (`src/shotdesigner/*`, `src/scene/*`) | Legacy pixel canvas kept hidden via `display:'none'` (`SceneMapWorkspace.tsx:286`); `setDesignAdapter.ts:15-16` duplicates `coords.ts` & `cameraMath.ts`. | GPU leak, stale math, hidden DOM | **Deprecate Legacy 2D** (`CON-04`) |
| **Compositing Node Graphs** | `CompositingNodeStudioView.tsx` (1,291L) + `NatronCompositorPanel.tsx` (679L) vs `fusion-pro/NodeGraph.tsx` (470L) | Identical canvas/chroma-key helpers copy-pasted verbatim (`CompositingNodeStudioView.tsx:100-140` == `NatronCompositorPanel.tsx:26-60`); 2 extra ReactFlow instances! | Double bugs, bloated bundle | **Merge into CompShell** (`CON-05`) |
| **Script Authoring** | `ScriptGenerator` vs `ProjectHub/ScriptPhase` vs `ScriptFlow` vs `AuteurScriptStudio` | 4 separate script editors & template/snapshot systems; ScriptFlow uses global `localStorage` & ignores `pipelineTextService`; Auteur only bridges `savedDocuments` to Series. | Duplicate data entry, lost edits across projects | **Unify Script Core + modes** (`CON-11`) |
| **Series vs Microdrama** | `MicrodramaWorkspace.tsx` vs `SeriesWorkspace.tsx` | Microdrama default tab `'series'` is now a redirect stub to `SERIES`; reuses `src/series/*` helpers directly. | Confusing UX landing on redirect stub | **Keep as template/flow over Hub/Series** |
| **Team vs Project Hub** | `TeamWorkspace.tsx` vs `ProjectHubWorkspace.tsx` (`TeamPhase`) | `TeamWorkspace` mounts the ENTIRE 6,038L `ProjectHubWorkspace` just to display `TeamPhase`. | Unnecessary hook/render blast radius | **Decouple `TeamPhase`** (`CON-14`) |
| **Scene Wall** | Dead standalone `SCENE_WALL` guards (`App.tsx:1309,3497`) vs `ProjectHub/SceneWallPhase.tsx` | Missing from nav/modes/switch; dead leftover guards remain. | Dead code noise | **Clean dead guards** (`CON-14`) |
| **3D Spatial / Camera Tools** | `SET_DESIGN` vs `SCENE_MAP` vs `PREVIS` vs `CHOREOGRAPHY` vs `WORLD_GEN` | **6 separate WebGL/Three.js renderers**; 5 incompatible coordinate/yaw/camera models (`-Z` vs `+Z`, CW vs CCW, `{x,y,z}` vs `[x,y,z]`, 36×20.25mm hardcoded). | Impossible seamless handoff between tools | **Keep distinct UX modes; share ONE 3D/CameraPose contract** |
| **Image / Video / Avatar / Bulk / Nodes Dispatch** | 5 separate model catalogs & switches (`ImageGen`, `VideoGen`, `NodeWorkspace`, `bulkQueueRoutes`, `ProjectHub`) | Different model lists, label-keyed Node switches, conflicting Auto routers (`pickImageModel` vs `smartModelRouter`), inconsistent `wordRules`/`spendGuard` enforcement. | Billing bypasses, dropped params, drift | **Centralize Provider Gateway & Registry** (`CON-08`) |
| **Avatar vs Voice vs Sound** | ElevenLabs TTS in `AvatarWorkspace` & `VoiceStudio`; `kling-motion` in `VideoGen` & `Avatar`; `Sonilo` in `Nodes` only | Duplicated voice pickers/fetches; `VideoGen` hardcodes `kling-motion` params that `Avatar` exposes properly; Sonilo hidden from `SoundBrowser`. | Inconsistent UX, duplicate bugs | **Share VoicePicker & Audio Dispatch** |
| **Asset Browsing** | `AssetLibraryWorkspace.tsx` vs `src/hooks/useLibraryAssets.ts` (8 consumers) | Copy-pasted `toAssetIdSegment`, `mapMediaAssets`, `mapReferenceAssets`, `mapShotAssets`. | Drift between pickers & Library | **Reuse `useLibraryAssets`** (`CON-12`) |
| **Review vs Requests vs Eval** | `ReviewWorkspace` / `RequestsWorkspace`, `Auteur EvalView` / `CueTimeline MatchReportPanel`, `VisionReview` / `AnalysisWorkspace` | `Review` & `Requests` cleanly share `reviewLogic.ts` (GOOD — keep!). **Bad dup:** `EvalView` & `MatchReportPanel` duplicate `askVideoJson` eval; `VisionReview` ignores `AnalysisWorkspace` routing & doesn't feed `Review`. | Duplicated spend bugs, siloed QC | **Keep Review/Requests split; unify AI Eval** |
| **Legacy Root Folders** | Root `components/`, `services/`, `workspaces/`, `hooks/`, `utils/`, `index.tsx`, `constants.tsx` (56 files) | Unimported copies from before move into `src/` (incl. 278 KB stale `ProjectHubWorkspace.tsx`). **Note:** `api/` IS live-wired! | Agents/grep edit wrong file | **Update docs; revisit O-240** |

## 2. Code-Level & Infrastructure Duplications

| Duplicated Mechanism | Exact Locations | Divergence Verified |
|---|---|---|
| **`editOps.ts` (×3)** | `src/workspaces/edit-pro/editOps.ts`, `cut-pro/editOps.ts`, `sound-pro/editOps.ts` | Split drops `transitionOut` in `cut-pro` only; `MIN_CLIP_LENGTH` = `1/48s` vs `0.05s` vs `0.04s`; `sound-pro` ignores keyframes. |
| **`redactSecrets` (×4)** | `electron/redactSecrets.js`, `src/services/errorLog.ts`, `veoStudioImage.ts`, `visionReviewProviders.ts` | `electron/redactSecrets.js` misses `Bearer`/`Basic` and key prefixes (`sk-`, `AIza`, `r8_`, `hf_`), leaking secrets to `diagnostics.log`! |
| **Prompt Builders (×104)** | Across `src/services/`, `src/utils/`, workspaces, `scriptgen/` | `promptCompiler.ts` (`compilePrompt`) has **1 caller**; `ImageGen`/`VideoGen` double-shape under Auto. |
| **Word-Rule / Moderation Engines (×2)** | `src/services/wordRules.ts` + `wordRulesGate.ts` vs `src/services/promptModeration.ts` | Separate synonym lists; `promptModeration` deletes whole sentences; `wordRules` turns `"injured child"` → `"resting child"`. |
| **Provider Retry Loops (×4)** | `geminiRetry.ts`, `replicateJob.ts`, `providerFailure.ts` (0 provider callers!), `visionReviewProviders.ts:157` | `visionReviewProviders` retries exhausted 429s with no timeout/abort. |
| **`createTrackActivityResolver` (×3+1)** | `fcpxmlExport.ts:75`, `openTimelineIOExport.ts:112`, `vfxHandoffManifest.ts:62`, `interchangeCompatibility.ts:14` | `clip.disabled` filtered in FCPXML only; NTSC truncated with `Math.round()` in OTIO/VFX. |
| **Cost Margin & Rate Lookup (×3)** | `defaultCostRates.ts:5` (`withMargin`), `generationPricing.ts:3` (`BILLING_MARGIN_MULTIPLIER`), `api/usage/record.js` (stale copy!) | `api/usage/record.js` drifts from `server/byok/pricing.js` (e.g. Sonauto `0.06` vs `0.05`); `usageCost.ts:132` drops `NO_GENERAL_RATE`. |
| **Studio Tool IPC / Routing** | `src/clipping/clippingApp.ts`, `src/reel/*`, `electron/{reel,promo,explainer,stickman}-ipc.js` | `toBuffer` & audio file prep duplicated; `reel-ipc` misses `.rendering.mp4` cleanup & `audio/flac`; cancel returns inconsistent shapes. |
| **Scopes Computation (×2)** | `src/utils/colorWheels.ts` vs `src/workspaces/color-pro/scopes.ts` | Duplicate histogram/waveform calculations. |
| **`Storage.prototype.setItem` Monkey-Patch (×2)** | `src/services/secretStorage.ts` vs `src/services/storageGuard.ts` | Fragile install-order coupling wrapping the same browser global. |
| **29 Duplicate Basenames in `src/`** | Full list in [`23-DEPENDENCY-AND-INTEGRATION-MATRIX.md`](23-DEPENDENCY-AND-INTEGRATION-MATRIX.md) | Worst confusers: `compositor.ts` (×2), `Timeline.tsx` (×2), `idbBackend.ts` (×2), `store.ts` (×2), `projectExtras.ts` (×2), `src/cueTimeline/` vs `src/services/cueTimeline.ts`. |
| **4,100+ Lines Copy-Pasted Imports** | 10 files in `src/workspaces/project-hub/*Phase.tsx` | `WorldbuildingPhase.tsx` 412/461 lines (89%) are imports; `SceneWallPhase.tsx` 420/527 (80%). |

## 3. Intentional Overlaps to PRESERVE (Do NOT Merge!)

Over-consolidation damages usability. Preserve these distinct creative workflows while sharing underlying data/services:
- **`VOICE` vs `SOUND`**: Voice casting/pronunciation/TTS batching ≠ multitrack DAW mixing/mastering.
- **`REVIEW` vs `REQUESTS`**: Director approval surface ≠ Artist task checklist (already share `reviewLogic.ts`).
- **`EDIT` vs `TRIM`**: Full timeline NLE ≠ Fast DaVinci Cut-page workflow (share `clipOps.ts`).
- **`DESIGN` vs `PHOTO`**: Template-based typography/social layouts ≠ Raster layer/mask/filter retouching.
- **`SERIES` vs `PROJECT`**: Multi-episode show universe ≠ Single-film production hub.
- **`WORLD_GEN` vs `SET_DESIGN`**: Generative 3D world/splat synthesis ≠ Deterministic 3D blocking/camera/light stage.
- **`CHOREOGRAPHY` vs `PREVIS` vs `SET_DESIGN`**: Text-score DSL ≠ Automated script-to-animatic ≠ Full PBR set editor (unify the *data contract*, keep distinct *interaction modes*).
