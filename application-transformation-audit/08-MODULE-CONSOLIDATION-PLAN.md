# 08 — Module Consolidation Plan

> Every consolidation proposal (`CON-01`–`CON-14`) is backed by verified code evidence from [`07-DUPLICATION-AND-OVERLAP-ANALYSIS.md`](07-DUPLICATION-AND-OVERLAP-ANALYSIS.md) and stored machine-readably in [`feature-consolidation-map.json`](feature-consolidation-map.json).

## 1. Consolidation Portfolio Summary

| ID | Proposal | Action | Priority | Target System | Primary Benefit |
|---|---|---|---|---|---|
| `CON-01` | Retire `OutfitWorkspace` into `ConceptPhase` | DEPRECATE/MERGE | P2 | Character Identity System | Eliminates dead unreachable 354L route |
| `CON-02` | Merge `storyBible.moodboard` & `categorizedMoodboard` | MERGE | **P0** | Unified Visual Moodboard | Stops silent hiding of ScriptPhase images & dropped connectors |
| `CON-03` | Merge Set Design Classic into Set Pro (`setDesignBus`) | MERGE | **P0** | Unified 3D Stage Core | Fixes Python injection, undo/redo desync, dual renderers/clients |
| `CON-04` | Retire Legacy 2D `SceneMap` & unify `setDesignAdapter` | DEPRECATE/CENTRALIZE | P2 | Unified 3D Stage Core | Removes hidden DOM, GPU leaks, dup Euler/FOV math |
| `CON-05` | Retire `CompositingNodeStudioView` & `NatronCompositorPanel` | MERGE | P1 | CompShell (Fusion/AE/Nuke) | Removes 2 extra ReactFlow graphs & copy-pasted keyers |
| `CON-06` | Extract `src/timeline/clipOps.ts` | CENTRALIZE | P1 | Shared Timeline Core | Fixes transition/keyframe/min-length drift across 3 `editOps.ts` |
| `CON-07` | Unify 104 prompt builders & 2 word-rule engines | CENTRALIZE | P1 | Prompt Intelligence System | Kills double-shaping, restores creative intent, adds diff/versions |
| `CON-08` | Unify 5 model catalogs, 4 retry loops & transport | CENTRALIZE | **P0** | AI Provider Gateway | Fixes Auto billing bypass, aborts, error classification, usage |
| `CON-09` | Extract `studioRoutes.ts` & `studio-ipc-helpers.js` | CENTRALIZE | P1 | Short-Form Tool Core | Breaks `clippingApp`/`reel` cross-tool hub coupling & `.rendering.mp4` leak |
| `CON-10` | Unify 4 secret redactors & expand key-injection | CENTRALIZE | **P0** | Security Redaction Core | Stops Bearer/key leakage to `diagnostics.log` |
| `CON-11` | Integrate `ScriptFlow` & `Auteur` with `ScriptGen`/`Hub` | MERGE/EXPAND | P1 | Unified Script Platform | Fixes global localStorage, wrong text model, disconnected script/shots |
| `CON-12` | Reuse `useLibraryAssets.ts` inside `AssetLibraryWorkspace` | CENTRALIZE | P1 | Central Asset Management | Eliminates dup asset mappers; fixes packs & sort |
| `CON-13` | Unify interchange track/NTSC/disabled helper | CENTRALIZE | **P0** | Interchange Engine Core | Fixes OTIO/VFX disabled-clip & NTSC rounding bugs |
| `CON-14` | Decouple `TeamWorkspace` & drop dead `SCENE_WALL` guards | REFACTOR | P2 | Collaboration / Hub | Stops mounting 6,038L ProjectHub just for Team tab |

## 2. Detailed Consolidation Blueprints

### `CON-02` — Unified Visual Moodboard (**P0**)
- **Involved:** `MoodboardWorkspace.tsx`, `ProjectHub/ScriptPhase.tsx` (`useMoodboard.ts`), `ProjectResearchPanel.tsx`, `projectService.ts`.
- **Evidence:** `ScriptPhase` reads/writes `storyBible.moodboard`; `MoodboardWorkspace` reads legacy only when categorized is absent, then `updateBoard` (`L161`) initializes an empty `categorizedMoodboard` hiding all legacy items; `projectService.ts:1284-1287,1823-1831` drops `connectors`.
- **Preserve:** ScriptPhase quick-upload + PDF extraction + auto-link to Concepts; MoodboardWarehouse infinite canvas, 15 categories, notes, connectors, Wikimedia/video-frame research.
- **Remove:** Separate legacy writes in `useMoodboard.ts`.
- **Add:** Pure `ensureCategorizedMoodboard(storyBible)` helper, undo/redo, per-item save-failure tolerance.
- **Target Architecture:** Single `storyBible.categorizedMoodboard` (schema v2 compatible); `ScriptPhase` renders a compact filtered view over `"Uncategorized"` / category tabs.
- **Migration & Backward Compat:** On load (and before any write), idempotently migrate `storyBible.moodboard[]` items into `categorizedMoodboard.items` with category `'uncategorized'` and preserve `moodboard` read-only until v3 migration.
- **Risks:** Duplicate items if migration runs twice → guard via deterministic migrated ID prefix `legacy-mb-<id>`.
- **Acceptance Criteria:** Upload in `ScriptPhase` appears immediately in `MoodboardWorkspace`; editing another board preserves it; saving/reloading keeps all `connectors`.

### `CON-03` — Set Design Classic → Set Pro (**P0**)
- **Involved:** `SetDesignWorkspace.tsx` (3,281L), `src/workspaces/set-pro/*`, `src/setdesign/*`, `services/sketchfabService.ts`, `services/setDesignAIMutationService.ts`.
- **Evidence:** Classic bypasses `setDesignBus`, runs inline Three.js (`ACESFilmic`), downgrades `spot`/`area`/`sun` lights, injects raw strings into Python Blender export (`L1495-1536`), revokes blob URLs on unmount, uses stale async `nextState` in AI Director, duplicates Sketchfab & primitive sizing.
- **Preserve:** AI blockout (`hunyuan3d-v3`/`trellis-2`/`rodin`), HDRI/sky/sun presets, `cameraPath` spline recorder, World Labs quick button, Sketchfab search.
- **Remove:** `buildBlenderImportScript`, `src/services/sketchfabService.ts`, `src/services/setDesignAIMutationService.ts`, Classic WebGL renderer & inline primitive sizes.
- **Add:** Set Pro tabs for **AI Blockout / World** and **Environment/Sky**, routing all mutations through `setDesignBus` (undoable); one canonical primitive dimension table; unified `blenderExport.ts` with `https:`-only URL download checks.
- **Migration:** Auto-convert legacy `SetDesignState.cameraPath` keyframes into `SetDesignState.animation` camera track on load (keeping `cameraPath` read-only fallback).
- **Acceptance Criteria:** Zero `setDesignBus` bypasses; Blender export produces valid Z-up Python free of newline injection; `spot`/`area` lights render identically across all tabs.

### `CON-05` — Legacy ReactFlow Natron Panels → CompShell (**P1**)
- **Involved:** `CompositingNodeStudioView.tsx`, `NatronCompositorPanel.tsx`, `fusion-shared/CompShell.tsx`, `fusion-pro/NodeGraph.tsx`.
- **Preserve:** Natron `.ntp`/script export (`natronCompositorGraph.ts`), AI VFX nodes (OpenPose, Depth, Relight, CorridorKey).
- **Remove:** Duplicate ReactFlow canvas instances and copy-pasted chroma key/canvas helpers (`L100-140` vs `L26-60`).
- **Migration:** Convert saved Natron ReactFlow graph JSON into `Composition` node schema via one-time loader adapter.
- **Acceptance Criteria:** Single node-graph renderer on the Composite page; Natron export parity test passes.

### `CON-06` — Shared `src/timeline/clipOps.ts` (**P1**)
- **Involved:** `edit-pro/editOps.ts`, `cut-pro/editOps.ts`, `sound-pro/editOps.ts`, `transcriptEdit/cutPlan.ts`, `momentEdit/momentPlan.ts`.
- **Preserve:** Distinct tool UX — NLE lift/extract (`edit-pro`), Cut-page smart insert/overwrite/roll/slip/slide (`cut-pro`), DAW grid/shuffle/spot (`sound-pro`).
- **Standardize:** `MIN_CLIP_LENGTH`, `splitClip` handling of `transitionOut`/`transitionIn`, `keyframes` shifting, `speedOf`, `sourceInOf`/`sourceOutOf`.
- **Acceptance Criteria:** All 3 workspaces import core math from `src/timeline/clipOps.ts`; unit tests verify identical split invariants across video & audio clips.

### `CON-07` — Prompt Intelligence & Policy Unification (**P1**)
- **Involved:** `promptCompiler.ts`, `modelPromptGuides.ts`, `promptStyle.ts`, `wordRules*.ts`, `promptModeration.ts`, `ImageGen`, `VideoGen`, `ProjectHub`, `ScriptFlow`.
- **Preserve:** Plain / Smart / Blueprint / Auteur / Hybrid authoring freedoms; per-model formatting guides; opt-in safety review modal.
- **Remove:** Duplicate `promptModeration.ts` sentence deletion, double shaping under Auto, meaning-inverting `STARTER_ROWS` (`injured child → resting child`, etc.).
- **Add:** Layered `compilePrompt(intent, targetModel, context, policy)` pipeline producing `{ raw, structured, adapted, policyNotes, diff, versionHash }`; distinguish *Safety hard-block* vs *Provider advisory hint*.
- **Acceptance Criteria:** Zero double-shaping; raw intent preserved on history reuse; unattended runs warn/skip instead of throwing on empty-replacement rows.

### `CON-08` — Unified AI Provider Gateway & Capability Registry (**P0**)
- **Involved:** All 24 provider files, 5 workspace dispatchers, 4 retry loops, `modelCapabilityRegistry.ts`, `modelLifecycle.ts`.
- **Preserve:** Every provider adapter's protocol specifics (Gemini, Fal, Replicate, xAI, Runway, LTX, Higgsfield, MachGen, ElevenLabs, Sarvam, Sonauto, Sonilo, ComfyUI, VEO Studio, Custom endpoints).
- **Add:** Single `executeProviderRequest()` wrapper providing: (1) `AbortSignal` + timeout, (2) quota-aware `classifyFailure` / `withProviderRetry`, (3) optional BYOK proxy routing, (4) `spendGuard` check/commit on canonical `provider:model` key, (5) `recordUsage` with explicit `UsageTag`. Make `MODEL_CAPABILITY_RECORDS` immutable via builder function.
- **Migration:** Roll out incrementally behind adapter facade starting with `geminiService.ts`, `falAiService.ts`, `replicateService.ts`, and `visionReviewProviders.ts`.
- **Acceptance Criteria:** 0 direct unguarded `fetch(` calls in providers; Auto resolves *before* billing/ref-limit/shaping; `providerFailure.ts` invoked by all 24 adapters.

### `CON-09` — Studio Tools Routing & IPC Core (**P1**)
- **Involved:** `src/clipping/clippingApp.ts`, `src/reel/*`, `electron/{reel,promo,explainer,stickman}-ipc.js`.
- **Target:** `src/services/studioRoutes.ts` (shared `textRoute`/`hearingRoute`/`pictureRoute`) + `electron/studio-ipc-helpers.js` (shared `toBuffer`, audio staging, partial `.rendering.mp4` cleanup, uniform cancel return `{ ok: boolean }`, MIME table incl. `audio/flac`).
- **Acceptance Criteria:** Zero `ads/motion/broll/layerSplit/musicVideo` imports from `../clipping/clippingApp`; partial render cleanup tested for all 4 IPC modules.

### `CON-10`, `CON-11`, `CON-12`, `CON-13`, `CON-14` (Summary Specs)
- **`CON-10` (Security Redaction, P0):** One pure regex redactor package shared between `electron/` (CommonJS or build-emitted) and `src/` + `key-injection.js` covering all 20+ keys.
- **`CON-11` (Script Platform, P1):** Preserve all 3 writing styles (**Wizard** structured package, **Quick/ScriptFlow** paste-to-scenes, **Auteur** bracket grammar) as views over a shared `ProjectScriptDocument` with explicit Import/Push sync to `storyBible.script`/`shotPrompts` and `pipelineTextService`.
- **`CON-12` (Asset Library, P1):** Replace duplicated mappers in `AssetLibraryWorkspace.tsx` with `useLibraryAssets.ts`; surface `productionLibraries`; move imported packs from `localStorage` to IDB; delete `model-pack-slot-production-props` placeholder.
- **`CON-13` (Interchange Engine, P0):** One `src/utils/interchangeCore.ts` providing `createTrackActivityResolver`, exact rational NTSC timebase math, `clip.disabled` filtering, and newline-safe script escaping; `ExportWorkspace.tsx` delegates 100% of formats to `interchangeBuild.ts`.
- **`CON-14` (Team & SceneWall, P2):** Mount `TeamPhase` directly from `TeamWorkspace` without instantiating `ProjectHubWorkspace`; remove dead `SCENE_WALL` workspace guards in `App.tsx:1309,3497` and `OUTFIT` route (`CON-01`).

*(See [`24-MIGRATION-AND-BACKWARD-COMPATIBILITY.md`](24-MIGRATION-AND-BACKWARD-COMPATIBILITY.md) for phased compatibility guarantees and rollback paths.)*
