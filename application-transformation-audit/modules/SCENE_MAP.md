# SCENE_MAP — Camera blocking and lighting floor plan
<!-- Partially implemented | IMPROVE | P2 | Unified 3D stage & math delegation | Legacy hidden DOM retired and setDesignAdapter delegates to setdesign/coords + cameraMath -->

## 1. Current purpose
Provide interactive 2D top-down camera blocking and lighting floor plans backed by the shared `SetDesignState` document (`src/workspaces/SceneMapWorkspace.tsx:19-23`, `src/shotdesigner/`).

## 2. Current implementation status
Partially implemented (`F-058` Fully implemented / IMPROVE, `F-059` Deprecated / DEPRECATE). Shot Designer Camera Plan and Lighting Plan are live; the legacy pixel-based 2D/3D Scene Map remains mounted hidden inside the same workspace DOM (`SceneMapWorkspace.tsx:291-293,396`).

## 3. User workflows
Place cameras, characters, props, lights, and axis lines on a metered floor plan; adjust FOV, focal length, and lighting coverage; inspect blocking from an overhead 2D or legacy 3D view; push blocking edits back into `SetDesignState`.

## 4. Core features
`ScenePlanEditor` (`SceneMapWorkspace.tsx:21`), `LightingPlanEditor` (`:22,291`), `StageState` read/write adapter (`src/scene/setDesignAdapter.ts:1-269`), and legacy prefab 3D viewer `SceneMap3DView` (`src/components/SceneMap3DView.tsx`, 480L).

## 5. Architecture and data flow
`readStageHost()` projects `SetDesignState.cameras`, `'person'` assets, and `stage` metadata into yaw/pitch/roll `StageState`; `writeStageHost()` merges updates back while preserving 3D-owned fields (`setDesignAdapter.ts:12-14,38-70`). When Shot Designer views are active, the legacy `.scene-map-content` tree (including `SceneMap3DView`) stays mounted with `display: 'none'` (`SceneMapWorkspace.tsx:293`).

## 6. Entry points and navigation
Sidebar `SCENE_MAP` (Std/Pro modes), `src/workspaces/SceneMapWorkspace.tsx` (873L), `src/shotdesigner/ui/ScenePlanEditor`, `src/shotdesigner/ui/LightingPlanEditor`.

## 7. Shared systems and dependencies
Three.js + `OrbitControls` (`SceneMap3DView.tsx:2-3`), `src/scene/stageModel.ts`, `src/setdesign/` (`coords.ts`, `cameraMath.ts`, `sceneModel.ts` — target delegation, currently duplicated), and `project.json` `setDesign` slice.

## 8. AI models, providers, and MCP surface
MCP modules `src/mcp/modules/sceneMapTools.ts` (`scene_map_*`) and `sceneLightingTools.ts` (`scene_lighting_*`). No direct paid generation provider inside this workspace.

## 9. Persistence, storage, and schema
Single-source storage inside `SetDesignState` (`src/scene/setDesignAdapter.ts:5-10`): cameras in `cameras`, actors as `'person'` assets, blocking metadata (`axisLine`, `cameraFollow`, `cameraColors`) in `stage`.

## 10. Resource lifecycle, performance, and limits
Keeping `.scene-map-content` mounted under `display: 'none'` (`SceneMapWorkspace.tsx:293`) keeps the `SceneMap3DView` WebGL context, `OrbitControls`, and floor/prefab meshes alive even while the user works in 2D Shot Designer. `SceneMap3DView.tsx:47-171,235` allocates box/cone/cylinder/sphere/capsule/plane geometries, materials, and `THREE.CanvasTexture` (`:171`), yet cleanup (`:326-332`) calls `controls.dispose()` without traversing/disposing geometries, materials, or textures.

## 11. Security, privacy, and IPC surface
No dedicated Electron IPC surface. `src/shotdesigner/session.ts:211` attaches a live debug/test hook `(window as unknown as { __avpeSceneMap?: unknown }).__avpeSceneMap = { getSession, historyState, getHost: () => getHost(...) }` in production builds.

## 12. Error handling and edge cases
Unit-scale comment mismatch in `SceneMap3DView.tsx`: header states `100 px/m` (`:10`), while constant `PIXELS_PER_METRE = 50` (`:13`) doubles spatial coordinates relative to the documented scale.

## 13. Verified bugs, gaps, and defects
- Legacy 2D/3D DOM kept mounted when hidden (`SceneMapWorkspace.tsx:293,396`), wasting a WebGL context and memory.
- GPU resource leak on unmount in `SceneMap3DView.tsx:326-332` (no geometry/material/`CanvasTexture` disposal).
- Production global exposure `window.__avpeSceneMap` (`src/shotdesigner/session.ts:211`).
- Duplicate rotation/FOV math noted explicitly in `src/scene/setDesignAdapter.ts:16-17`.
- Scale mismatch comment (`100 px/m` at `:10`) vs code (`PIXELS_PER_METRE = 50` at `:13`).

## 14. Duplication and overlap
- `setDesignAdapter.ts:77-84` re-implements camera Euler↔yaw/pitch/roll conversion and FOV math instead of calling `src/setdesign/coords.ts` and `src/setdesign/cameraMath.ts` (explicitly deferred at `:16-17`).
- Legacy pixel 2D/3D Scene Map overlaps directly with Shot Designer (`F-058`) and Set Pro viewport (`F-056`).

## 15. Deprecated, legacy, or disconnected paths
`F-059`: `src/data/sceneMapTypes.ts` and `src/components/SceneMap3DView.tsx` are marked deprecated; legacy UI stays mounted behind `display: 'none'` (`SceneMapWorkspace.tsx:293`).

## 16. Feature registry mapping
`F-058` (Shot Designer Camera/Lighting Plan, P2, IMPROVE), `F-059` (Legacy Pixel 2D Scene Map & SceneMap3DView, P2, DEPRECATE), `F-131` (Unified 3D Scene Graph & Camera Pose Contract, P2).

## 17. Tests and verification status
4 test files in `src/scene/`, plus `src/mcp/modules/sceneMapTools.test.ts` and `sceneLightingTools.test.ts`. **Static inspection only** for WebGL disposal leak and hidden-DOM context retention.

## 18. Missing capabilities
Unmount-on-hide rendering for legacy view, single math source shared with `SET_DESIGN`, and direct 3D camera preview using Set Pro's `sceneBuilder.ts` instead of prefab `SceneMap3DView`.

## 19. Transformation recommendation
**IMPROVE** `F-058` and **DEPRECATE** `F-059`: unmount legacy Scene Map when unused (then remove after migration), delegate `setDesignAdapter.ts` math to `src/setdesign/`, and gate `window.__avpeSceneMap` behind dev/test flags.

## 20. Target architecture
Shot Designer 2D plan + shared `sceneBuilder.ts` 3D preview reading/writing one `SetDesignState` schema via `src/setdesign/coords.ts` and `cameraMath.ts`.

## 21. Cross-module integration points
Shares `setDesign` document with `SET_DESIGN`, supplies lighting/camera plans to `SHOT_MANAGER` / `PROJECT`, and exposes `scene_map_*` and `scene_lighting_*` to `MCP`.

## 22. Migration and compatibility plan
Retain one-way import for existing pixel `SceneMapScene` records into `SetDesignState.stage` before deleting `SceneMap3DView.tsx` and `sceneMapTypes.ts`.

## 23. Acceptance criteria
Switching to Shot Designer creates zero hidden WebGL contexts; `setDesignAdapter.ts` imports rotation/FOV helpers from `src/setdesign/`; `window.__avpeSceneMap` is undefined in packaged production builds; `SceneMap3DView` (while retained) disposes every GPU buffer/material/texture.

## 24. Required tests and proof
Add round-trip parity test comparing `setDesignAdapter.ts` vs `src/setdesign/coords.ts` + `cameraMath.ts`; add unmount disposal spy test if `SceneMap3DView.tsx` remains; verify `window.__avpeSceneMap` is absent when `NODE_ENV=production`.

## 25. Risks, effort, and dependencies
**Risk:** Low–Medium (subtle yaw/pitch sign regressions if adapter math changes without golden fixtures). **Effort:** S–M. **Dependencies:** `SET_DESIGN` (`F-056`, `F-131`).

## 26. Implementation priority
**P2** overall (`F-058`, `F-059`); quick **P1** hygiene win to unmount hidden `SceneMap3DView`, dispose GPU objects, and guard `window.__avpeSceneMap`.
