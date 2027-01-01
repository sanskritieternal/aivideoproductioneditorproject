# PREVIS — 3D previs script-to-animatic studio
<!-- Partially implemented | EXPAND | P2 | Unified 3D stage & binary asset storage | PrevisState connects to SetDesignState, Mixamo clips move out of project.json, and GPU leaks close -->

## 1. Current purpose
Generate quick 3D animated blocking and WebM animatics from storyboard shots using mannequin rigs, camera moves, imported Mixamo FBX/GLB clips, and Trellis 2 props (`src/workspaces/PrevisWorkspace.tsx`, 474L; `src/previs/PrevisEngine.ts`, 308L).

## 2. Current implementation status
Partially implemented MVP (`F-060`, EXPAND, P2). Core mannequin playback, shot framing, JPEG capture, and real-time WebM recording work, but data is isolated from `SET_DESIGN` / `SCENE_MAP`, assets bloat `project.json`, and several UI/resource bugs remain.

## 3. User workflows
Build previs scenes from storyboard shots, adjust shot size/angle/camera move/duration, assign built-in or Mixamo actions to actors, generate Trellis 2 `.glb` props from images, scrub/play preview, and record a WebM animatic to the Media Bin.

## 4. Core features
`buildPrevisFromStoryboard`, `cameraForShot`, `applyMove`, `detectMove` (`src/previs/staging.ts`), `PrevisEngine` (`src/previs/PrevisEngine.ts:40-307`), Mixamo FBX/GLB retargeting (`PrevisWorkspace.tsx:211-222`), Trellis 2 prop generation (`:230-239`), and `recordAnimatic` (`PrevisEngine.ts:271-299`).

## 5. Architecture and data flow
`PrevisWorkspace` owns local playback state and drives a Three.js `PrevisEngine` instance (`WebGLRenderer` with `preserveDrawingBuffer: true` at `PrevisEngine.ts:52`). Scenes use a standalone `PrevisState` (`src/previs/types.ts`) storing raw `[x, y, z]` tuples and `-Z`/`+Z` ad-hoc conventions (`position: [0, 0, -1.5]` at `PrevisWorkspace.tsx:236`) unrelated to `SetDesignState`.

## 6. Entry points and navigation
Sidebar `PREVIS` (Std/Pro modes), `src/workspaces/PrevisWorkspace.tsx:42`, MCP module `src/mcp/modules/previsTools.ts` (`previs_*`).

## 7. Shared systems and dependencies
Three.js + `GLTFLoader` (`PrevisEngine.ts:2,48`), `fileToBase64` (`PrevisWorkspace.tsx:13`), `generate3dWithFalTrellis2` (`:235`), `MediaRecorder` (`PrevisEngine.ts:277`). Does **not** reuse `src/setdesign/sceneBuilder.ts` or `src/scene/stageModel.ts`.

## 8. AI models, providers, and MCP surface
Fal Trellis 2 image-to-3D (`PrevisWorkspace.tsx:235`); MCP `previs_*` tools in `src/mcp/modules/previsTools.ts` (including live shot move updates at `:304`).

## 9. Persistence, storage, and schema
`PrevisState` is saved inline in `project.json`. `importClip` (`PrevisWorkspace.tsx:211-221`) converts uploaded Mixamo `.fbx`/`.glb` binaries via `fileToBase64(file)` (`:214`) into `data:...;base64,...` URLs (`:216`) embedded straight into `state.clips` (`:220-221`), causing massive `project.json` bloat and slow autosaves.

## 10. Resource lifecycle, performance, and limits
- **30 Hz `setTimeout` loops:** preview playback (`PrevisWorkspace.tsx:136`) and `recordAnimatic` (`PrevisEngine.ts:292`) use `window.setTimeout(tick, 1000 / 30)` instead of `requestAnimationFrame` or deterministic frame stepping, causing timer jitter and dropped frames.
- **GPU leaks:** `PrevisEngine.dispose()` (`:301-306`) stops mixer actions and clears `setGroup`/`propGroup`, but fails to dispose `actorGroup` mannequin meshes/materials and label `THREE.SpriteMaterial` / `THREE.CanvasTexture` objects (`:31`).
- **Blob leak:** `recordAnimatic` (`PrevisWorkspace.tsx:201-202`) calls `URL.createObjectURL(blob)` and hands it to `onAddMedia` with no revocation lifecycle (`F-140`).

## 11. Security, privacy, and IPC surface
Loads arbitrary `prop.modelUrl` (`PrevisEngine.ts:164`) via `GLTFLoader` without URL/scheme allowlisting or file-size/polycount caps; no dedicated IPC handler.

## 12. Error handling and edge cases
- **Uncontrolled camera-move select:** `PrevisWorkspace.tsx:441` renders `<select defaultValue={detectMove(selectedShot.description)} ...>`, so switching shots retains the previous shot's selected dropdown label instead of syncing to the active shot.
- Failed `prop.modelUrl` loads silently substitute a red box (`PrevisEngine.ts:174`) without surfacing an error banner.
- `settle()` uses an arbitrary `160 ms` `setTimeout` (`PrevisWorkspace.tsx:247`).

## 13. Verified bugs, gaps, and defects
- Disconnected `PrevisState` tuple schema (`src/previs/types.ts`, `PrevisWorkspace.tsx:236`).
- Base64 Mixamo `.fbx`/`.glb` binaries persisted inline in `project.json` (`PrevisWorkspace.tsx:214-221`).
- Uncontrolled `defaultValue` on camera-move `<select>` (`PrevisWorkspace.tsx:441`).
- 30 Hz `setTimeout` scheduling in playback and recording (`PrevisWorkspace.tsx:136`; `PrevisEngine.ts:292`).
- GPU leak of `actorGroup` and label `CanvasTexture` in `PrevisEngine.dispose()` (`:31,301-306`); unrevoked WebM blob URL (`PrevisWorkspace.tsx:201-202`).
- `PrevisActor.modelUrl` (`src/previs/types.ts:24`) is completely ignored — `PrevisEngine.ts` reads only `prop.modelUrl` (`:159-174`).

## 14. Duplication and overlap
Maintains its own Three.js renderer, lighting, camera math, and prop loader separate from `SET_DESIGN` (`src/setdesign/sceneBuilder.ts`) and `SCENE_MAP` (`SceneMap3DView.tsx`).

## 15. Deprecated, legacy, or disconnected paths
`PrevisActor.modelUrl` (`src/previs/types.ts:24`) is disconnected/unwired. `PrevisState` itself is disconnected from `SetDesignState` (`F-131`).

## 16. Feature registry mapping
`F-060` (3D Previs Script-to-Animatic MVP, P2, EXPAND), `F-131` (Unified 3D Scene Graph & Camera Pose Contract, P2), `F-140` (Centralized Blob URL Lifecycle, P1).

## 17. Tests and verification status
2 test files in `src/previs/` (logic/staging). **Static inspection only** for Mixamo bloat, uncontrolled select, GPU leaks, ignored `actor.modelUrl`, and WebM recording timing.

## 18. Missing capabilities
Shared set/actor geometry with `SET_DESIGN`, project-folder binary asset storage for Mixamo clips, deterministic offline WebM/MP4 animatic export, and actor GLB loading.

## 19. Transformation recommendation
**EXPAND** (`F-060`) by migrating storage onto `F-131` (`SetDesignState` / shared stage graph), storing Mixamo clips as project files, and fixing the immediate UI/timer/disposal defects.

## 20. Target architecture
Thin timeline/blocking UI over `src/setdesign/sceneBuilder.ts` with file-backed asset IDs (`F-120`), controlled shot-move state, `requestAnimationFrame` preview, and deterministic frame-stepped export via FFmpeg/WebCodecs.

## 21. Cross-module integration points
Reads storyboard shots from `PROJECT`, outputs WebM animatics to `IMPORT`/Media Bin, shares props with `WORLD_GEN`/Trellis 2, and should merge spatial coordinates with `SET_DESIGN` and `SCENE_MAP`.

## 22. Migration and compatibility plan
On project load, convert legacy inline `data:` Mixamo clips to `<project>/assets/previs/` files while keeping read support for old tuple-based `PrevisState` snapshots.

## 23. Acceptance criteria
Switching shots updates camera-move `<select>`; Mixamo import never writes base64 into `project.json`; `PrevisEngine.dispose()` disposes all actor meshes and sprite textures; `actor.modelUrl` either loads or is removed from the schema; preview runs via `rAF`.

## 24. Required tests and proof
Add component test verifying controlled camera-move select across shot switches; add unit test asserting Mixamo import writes a file ref rather than `data:`; add Three.js disposal spy test for `actorGroup` + `CanvasTexture`; add adapter test mapping `PrevisState` ↔ `SetDesignState`.

## 25. Risks, effort, and dependencies
**Risk:** Medium (breaking saved `PrevisState` blocking scenes during coordinate unification). **Effort:** M–L (quick bug fixes: S). **Dependencies:** `F-131` (Unified 3D Scene Graph), `F-120` (Asset Graph), `F-140` (Blob Lifecycle).

## 26. Implementation priority
**P1** for Mixamo base64 extraction, uncontrolled select, and GPU/blob leaks; **P2** for `PrevisState` unification with `SET_DESIGN` and deterministic animatic export.
