# SET_DESIGN — Set construction and virtual camera
<!-- Partially implemented | MERGE | P0 | Shared stage and Blender export hardening | Classic and Set Pro share one light/export/AI path with escaped Python generation -->

## 1. Current purpose
Author 3D blocking sets, props, cameras, lighting, HDRIs, and shot-composition snapshots on a shared `SetDesignState` project document (`src/workspaces/SetDesignWorkspace.tsx:3263-3281`).

## 2. Current implementation status
Partially implemented (`F-056` Fully implemented / KEEP, `F-057` Partially implemented / MERGE). Set Pro (`src/workspaces/set-pro/`) is the default Blender-style UI; Classic (`SetDesignWorkspace.tsx`, 3,282L) remains embedded as its `Classic` tab (`src/workspaces/set-pro/SetProWorkspace.tsx:51`).

## 3. User workflows
Block scenes with primitives or imported `.glb`/`.gltf`/`.obj`/`.fbx` models, browse CC0/Sketchfab assets, apply AI set mutations or Rodin/Trellis blockouts, animate keyframes, capture storyboard framing snapshots, and export Blender scripts.

## 4. Core features
Outliner, 3D viewport, properties editor, animation timeline, HDRI environment binding (`SetDesignWorkspace.tsx:366`), CC0 libraries (`src/setdesign/libraries/providers/{ambientCg,polyHaven,sketchfab,smithsonian}.ts`), and full-scene Blender 4.2+/5.x export (`src/setdesign/blenderExport.ts:234-253`).

## 5. Architecture and data flow
`SetDesignWorkspaceShell` (`SetDesignWorkspace.tsx:3268-3279`) wraps `<SetProWorkspace classic={<SetDesignWorkspace {...props} />} />`. Both mutate `setDesign`; Set Pro drives `src/setdesign/sceneBuilder.ts` (684L) via `bus.ts`/`commands.ts`, while Classic runs an imperative Three.js scene loop (`SetDesignWorkspace.tsx:950`).

## 6. Entry points and navigation
Sidebar `SET_DESIGN` (Pro mode), `src/workspaces/SetDesignWorkspace.tsx:3281`, `src/workspaces/set-pro/SetProWorkspace.tsx:67`, and MCP live commands (`setdesign.classic.*` at `SetDesignWorkspace.tsx:2128-2178`).

## 7. Shared systems and dependencies
Three.js, `RectAreaLightUniformsLib` (`src/setdesign/sceneBuilder.ts:15,318`), `src/scene/sharedSun.ts` (`SetDesignWorkspace.tsx:79`), `src/scene/setDesignAdapter.ts` (shared with `SCENE_MAP`), `src/services/projectService.ts`, and `src/services/secretStorage.ts` (`sketchfab_token`).

## 8. AI models, providers, and MCP surface
Classic calls `setDesignAIMutationService` (`SetDesignWorkspace.tsx:1158`), Rodin (`:1200`), World Labs, and `sketchfabService.ts` (`:69,1310`). Set Pro uses `src/setdesign/libraries/` plus `builderCommands.ts`/`agentTools.ts`. MCP modules: `src/mcp/modules/setdesignTools.ts` (`setdesign_*`, calling `searchSketchfabModels` at `:186-187`) and `setdesignLibraryTools.ts`.

## 9. Persistence, storage, and schema
Persisted in `project.json` under `SetDesignState` (`src/types.ts:424-495`: `assets`, `cameras`, `lights`, `world`, `cameraPath`, `animation`, `stage`). API token `sketchfab_token` stored in `localStorage` (`SetDesignWorkspace.tsx:312,330`; `sketchfabService.ts:36`).

## 10. Resource lifecycle, performance, and limits
`handleImportFile` (`SetDesignWorkspace.tsx:1031-1043`) creates a blob URL tracked in `objectUrlsRef` and pushes that same URL to `onAddGeneratedMedia` (`:1036`). Deleting the asset (`:1091-1093`) or unmounting Classic (`:994,997`) revokes it, breaking any Media Bin consumer referencing it (`F-140`). `MAX_KEYS_PER_TRACK = 2000`, `MAX_DURATION_S = 3600` (`src/setdesign/sceneAnimation.ts:24-25`).

## 11. Security, privacy, and IPC surface
`buildBlenderImportScript` (`SetDesignWorkspace.tsx:1487-1529`) escapes only `\` and `'` (`:1490-1493`), omitting `\n`/`\r` — a malicious asset name or URL injects arbitrary Python into generated `.py` scripts. Both exporters also emit `urllib.request.urlretrieve(source, ...)` for `http(s)` URLs (`SetDesignWorkspace.tsx:1509`; `blenderExport.ts:210`).

## 12. Error handling and edge cases
`buildBlenderImportScript` drops non-model primitives and omits embedded `data:`/`blob:` handling (whereas `blenderExport.ts:44-47` explicitly skips them with a print notice). Classic `handleImportFile` records imported 3D models with `type: 'image'` (`SetDesignWorkspace.tsx:1039`).

## 13. Verified bugs, gaps, and defects
- Python injection via unescaped newlines in `buildBlenderImportScript` (`SetDesignWorkspace.tsx:1490-1493,1528`) vs `blenderExport.ts:16`.
- Classic `buildLight` (`SetDesignWorkspace.tsx:251-270`) supports only `ambient`, `point`, and directional — dropping `spot` and `area` lights rendered by Set Pro (`src/setdesign/sceneBuilder.ts:505-515`).
- Shared blob URL revoked prematurely on Classic unmount/delete (`SetDesignWorkspace.tsx:997,1036,1092`).
- Classic imports `.glb`/`.gltf`/`.obj`/`.fbx` as Media Bin `type: 'image'` (`:1039`).
- Snapshot handoff passes camera data (`:1437-1442`), but `App.tsx` drops the pose when storing the shot reference (per existing stub audit).

## 14. Duplication and overlap
- Two Blender exporters: `buildBlenderImportScript` (`SetDesignWorkspace.tsx:1487`) vs `buildBlenderScript` (`src/setdesign/blenderExport.ts:234`).
- Two Sketchfab clients: `src/services/sketchfabService.ts:42,76` (Classic + MCP) vs `src/setdesign/libraries/providers/sketchfab.ts:57` (Set Pro).
- Two AI mutation surfaces: `setDesignAIMutationService` (`SetDesignWorkspace.tsx:1158`) vs `src/setdesign/builderCommands.ts` / `agentTools.ts`.
- Three animation track schemas on one document: `SetDesignState.cameraPath` (`src/types.ts:424,473`, `src/setdesign/cameraPath.ts`), `SetDesignState.animation` (`src/types.ts:475`, `src/setdesign/sceneAnimation.ts:3`), and `StageAnimation.tracks` (`src/scene/stageModel.ts`).

## 15. Deprecated, legacy, or disconnected paths
Classic tab (`SetDesignWorkspace.tsx:3264-3265`) duplicates viewport, lighting, Sketchfab, and Blender export.

## 16. Feature registry mapping
`F-056` (Set Pro 3D Studio, P2, KEEP), `F-057` (Classic Legacy Tab, P0, MERGE), `F-131` (Unified 3D Scene Graph & Camera Pose Contract, P2), `F-140` (Centralized Blob URL Lifecycle, P1).

## 17. Tests and verification status
13 test files in `src/setdesign/` (`agentTools`, `builderTools`, `cameraMath`, `coords`, `keymap`, `layoutTools`, `libraries/libraries`, `numberExpression`, `sceneAnimation`, `sceneGroups`, `sceneShapes`, `sceneTextures`, `timelineMath`). **Static inspection only** for Classic Python injection, lighting parity, and blob lifecycle; no live Blender execution run.

## 18. Missing capabilities
Unified animation track across camera path/set/stage, preview-and-approve diff for AI mutations with spend estimate, spot/area light parity in Classic, and dedicated `'model'` media type in Media Bin.

## 19. Transformation recommendation
**MERGE** (`F-057`) Classic utilities into Set Pro (`F-056`) and retire `buildBlenderImportScript` immediately in favor of `blenderExport.ts:buildBlenderScript`.

## 20. Target architecture
Single `sceneBuilder.ts` renderer, single `blenderExport.ts` generator using JSON-encoded string literals (`JSON.stringify` or strict repr escaping), single Sketchfab library provider, unified animation track model, and project-scoped asset store (`F-120`, `F-140`).

## 21. Cross-module integration points
Feeds `SCENE_MAP` (shared `setDesign` document), receives meshes from `WORLD_GEN` (`worldMeshToSetDesignAsset`) and storyboard camera links from `PROJECT`, and exposes `setdesign_*` tools to `MCP`.

## 22. Migration and compatibility plan
Keep `SetDesignState.cameraPath` and `stage.animation` readable via lazy migration into `SetDesignState.animation`; map legacy `sketchfab_token` via `secretStorage.ts`; keep Classic available read-only behind a feature flag until Rodin/World Labs/HDRI panels move to Set Pro.

## 23. Acceptance criteria
Zero unescaped newlines or quotes in generated Blender scripts; `spot` and `area` lights render consistently in all tabs; deleting a set asset never revokes a still-referenced Media Bin blob URL; single Sketchfab and Blender export code path.

## 24. Required tests and proof
Add injection-payload test for `blenderExport.ts` (asset name with `\nimport os`); add Classic/Pro spot+area light unit test; add unmount/delete blob-refcount test; extend `src/setdesign/sceneAnimation.test.ts` for migration from `cameraPath` and `stage.animation`.

## 25. Risks, effort, and dependencies
**Risk:** Medium (breaking Classic users during tab consolidation). **Effort:** M (P0 security fix: S; full merge: L). **Dependencies:** `F-131` (3D Scene Graph), `F-140` (Blob Lifecycle), `MEDIA_BIN` model media type.

## 26. Implementation priority
**P0** for `buildBlenderImportScript` removal/escaping (`F-057`); **P1** for blob lifecycle & Classic/Pro light parity; **P2** for consolidating 3 animation schemas, Sketchfab/AI clients, and Classic tab retirement.
