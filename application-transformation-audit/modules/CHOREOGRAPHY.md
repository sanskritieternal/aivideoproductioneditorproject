# CHOREOGRAPHY — Choreography Sketchbook 3D Camera DSL

<!-- Fully implemented (F-035) | IMPROVE | P2 | Unified 3D Stage Core | 15 MB inline base64 .glb in project.json, playback-cache MP4 export & 4th 3D system -->

## 1. Current purpose
A plain-text 3D camera-choreography DSL workspace: users script shots, blocking, actors, custom `.glb` models, and camera moves inside a live Three.js stage, preview playback with a live-cut/stage map/contact sheet, send camera moves to other tools, and export the animation to MP4.

## 2. Entry points and ownership
- **Sidebar route**: `CHOREOGRAPHY` in `src/App.tsx:10273-10276` → `ChoreographySketchbookWorkspace` (`state={choreographyState}`, `onChange={setChoreographyState}`).
- **Series bridge**: `src/App.tsx:9931` exposes `stage.state.choreography` / `apply` so Series Blueprint can read/write Set Design + Choreography together.
- **Owner**: `src/workspaces/ChoreographySketchbookWorkspace.tsx` + `src/choreography/`.

## 3. Core workflows and user journeys
- Write/edit choreography score DSL (`scoreParser.ts` + `scoreLibrary.ts`), rendered imperatively by `ChoreographyStage` (`ChoreographySketchbookWorkspace.tsx:89,120`).
- Upload self-contained GLB v2 models (`ModelsPanel.tsx` → `addModel` in `glbModel.ts:60-67`).
- Inspect top-down `StageMapView`, `ContactSheetPanel`, `LiveCutPanel`, and `SendMovePanel`.
- Export score animation to MP4 (`exportChoreographyVideo`, `ChoreographySketchbookWorkspace.tsx:279` → `src/choreography/videoExporter.ts`).
- Agent control via `useChoreographyAgent.ts`.

## 4. Source files and code footprint
- `src/workspaces/ChoreographySketchbookWorkspace.tsx` (589 L) — editor, playback, export trigger.
- `src/choreography/choreographyStage.ts` (885 L) — **4th independent Three.js renderer** (`import * as THREE from 'three'` at `L16`).
- `src/choreography/scoreParser.ts` (437 L), `cameraMove.ts` (173 L), `videoExporter.ts` (170 L), `types.ts` (138 L), `glbModel.ts` (68 L), `contactSheet.ts` (63 L), `scoreLibrary.ts` (56 L), `stageMap.ts` (44 L), `liveCut.ts` (41 L), `lens.ts` (25 L).
- UI subpanels (`src/choreography/ui/*.ts(x)`): `useChoreography.ts` (101 L), `SendMovePanel.tsx` (63 L), `useChoreographyAgent.ts` (63 L), `LiveCutPanel.tsx` (59 L), `ModelsPanel.tsx` (52 L), `ContactSheetPanel.tsx` (32 L), `StageMapView.tsx` (28 L), `parts.tsx` (12 L).

## 5. State, persistence, and storage model
- Persisted verbatim inside `project.json` as `choreography` (`src/App.tsx:1092,3610,3706,4008,4144,4207`; `src/services/projectService.ts:16,79,185,220,1628,1891`).
- **15 MB inline base64 `.glb` bloat**: `glbModel.ts:9-12` caps individual models at `5 MB`, count at `6`, and total at **`MAX_ALL_MODEL_BYTES = 15 * 1024 * 1024`**. Because `addModel` encodes raw bytes via `toBase64` (`L53-58,66`) directly into `ChoreographyState.models[]`, **every autosave** serializes up to **~20 MB of base64 JSON** (33% base64 overhead on 15 MB binary) directly into `project.json`!

## 6. Data contracts and schemas
- `ChoreographyModel`: `{ id, fileName, bytes, dataBase64 }` (`glbModel.ts:66`).
- `ChoreographyScore`, `ChoreographyState`, `ExportableStage` (`setTime` + `exportFrameDataURL`).
- `glbProblem(bytes)` (`glbModel.ts:18-44`) validates GLB v2 magic/JSON header, rejects external `uri` references (allowing `data:` only), rejects unknown `extensionsRequired` (no Draco/Basis), and ensures `meshes.length > 0`.

## 7. Cross-module dependencies and integrations
- **Playback-cache MP4 export coupling**: `src/choreography/videoExporter.ts:46-52` hijacks `window.electron.playbackCache.render` (`electron/playback-render.js`, originally built for the Edit page's render cache) and stores finished MP4s in the **temporary render cache folder** (`L53-59`: kept for a week, not inside project media!).
- Depends on `three` directly and Series `stage` bridge (`App.tsx:9931`).
- **4th 3D system**: runs completely independently alongside (1) `SetDesignWorkspace.tsx` (Classic Three.js), (2) `src/workspaces/set-pro/*` (Set Pro / `setDesignBus`), and (3) `SceneMapWorkspace.tsx` / `PrevisWorkspace.tsx` (`CON-03` / `CON-04`).

## 8. AI, prompt, and model usage
- No direct paid LLM calls in `glbModel.ts` or `videoExporter.ts`; score authoring is deterministic DSL text with MCP agent hooks (`useChoreographyAgent.ts`).

## 9. IPC, Electron, and external boundaries
- Desktop-only MP4 export calls `window.electron.playbackCache.render.{start,frame,finish,cancel}` and `playbackCache.list()` (`videoExporter.ts:46-59`); unavailable in browser mode.
- GLB loader blocks external `uri` fetches (`glbModel.ts:31-37`), preventing SSRF/local-file exfiltration via crafted `.glb` files.

## 10. Feature registry alignment
- **`F-035`** (*Choreography Sketchbook 3D Camera DSL*): `Fully implemented / IMPROVE / P2`. Evidence: `ChoreographySketchbookWorkspace.tsx:1-648`; `src/choreography/glbModel.ts:12`; `videoExporter.ts:52`.

## 11. Current implementation status
- **Fully implemented** and well-tested as a standalone DSL tool, with architectural debt in persistence (inline base64 GLBs), export storage (ephemeral playback cache), and 3D engine fragmentation (4th Three.js stack).

## 12. Verified strengths and reusable assets
- Exemplary `.glb` binary security validation (`glbModel.ts:18-44`) — magic header, version, bounds, JSON walk blocking non-`data:` URIs, compression whitelist, mesh check.
- Clean decoupled `ExportableStage` interface allows full headless unit testing (`videoExporter.test.ts`, 180 L).
- Rich pure-logic test suite (`scoreParser.test.ts` 495 L, `choreographyStage.test.ts` 231 L, `cameraMove.test.ts` 198 L, `scoreLibrary.test.ts` 88 L).
- Defensive WebGL construction (`choreographyStage.ts:334`).

## 13. Bugs, broken paths, and silent failures
- **Autosave bloat / freeze risk (`glbModel.ts:12,66`)**: embedding up to 15 MB binary (~20 MB base64) inside `project.json` causes slow `JSON.stringify`, heavy IPC payloads, and oversized project files on **every** autosave even when the models did not change.
- **Ephemeral MP4 export destination (`videoExporter.ts:52-59`)**: writing exported MP4s to `window.electron.playbackCache` means rendered videos live in a 7-day rolling cache directory unless the user manually saves a copy before cleanup.
- **Frame-capture bottleneck**: `videoExporter.ts:64-97` converts each frame PNG data URL → `Image` → `<canvas>` → JPEG bytes per frame via `rAF`, risking slow exports and background-tab throttling.
- **4th disconnected 3D renderer**: lighting, lens math, coordinate conventions, and camera presets drift separately from Set Pro, Set Design Classic, and Previs/Scene Map (`CON-03` / `CON-04`).

## 14. Security, privacy, and URL/input validation
- GLB validation is notably strong (no external URIs, strict header checks).
- Double-check `data:` URI recursion depth (`depth > 60` guard already present at `glbModel.ts:32`) and huge JSON chunk allocation before `JSON.parse` (capped indirectly by `MAX_MODEL_BYTES = 5 MB`).

## 15. Cost, spend-guard, and quota exposure
- Zero AI credit spend; local CPU/GPU/disk usage only (large `project.json` files increase disk/backup/sync footprint).

## 16. Performance, memory, and scalability issues
- Storing base64 GLBs in React state (`choreographyState`) + `project.json` triples RAM usage during save (state string + JSON snapshot + decoded `Uint8Array` + GPU buffers).
- Keeping 4 separate Three.js WebGL contexts/loaders risks hitting browser WebGL context limits when switching between Set Design, Scene Map, Previs, and Choreography.

## 17. Duplication and architectural overlap
- 4th 3D system alongside `SetDesignWorkspace.tsx` (Classic), `set-pro/*`, and `SceneMapWorkspace.tsx` / `PrevisWorkspace.tsx`.
- Camera/lens math (`cameraMove.ts`, `lens.ts`) should converge with the Unified 3D Stage Core (`CON-03`/`CON-04`).
- `playbackCache.render` is reused cleverly but couples Choreography exports to Edit-page cache retention policies.

## 18. Missing capabilities and UX/accessibility gaps
- No “Save directly to project `media/exports/`” button (relies on cache URL).
- No Draco/Meshopt GLB support (validly refused today with clear message).
- No shared asset reference to models already imported in Set Design / Asset Library.

## 19. Testing and verification coverage
- Very strong pure test suite: `scoreParser.test.ts` (495 L), `choreographyStage.test.ts` (231 L), `cameraMove.test.ts` (198 L), `videoExporter.test.ts` (180 L), `scoreLibrary.test.ts` (88 L).
- Missing: autosave latency benchmark with 15 MB of GLBs and test verifying exported MP4 survives cache TTL cleanup.

## 20. Target-state design and ownership
- Store uploaded `.glb` binaries as content-addressed files under `media/models/<hash>.glb` (saving only `{ id, fileName, bytes, relativePath, sha256 }` in `project.json` — matching `projectService.ts` asset extraction for images/video/audio!).
- Promote MP4 frame export to a dedicated non-cache export IPC (or save directly to project/chosen path via dialog).
- Keep the DSL parser and `SendMovePanel` as a lightweight authoring mode targeting the Unified 3D Stage Core (`CON-03`/`CON-04`).

## 21. Consolidation and integration actions
- Coordinate with **`CON-03`** / **`CON-04`** (Unified 3D Stage Core) to share GLB loader, lens math, and WebGL lifecycle pooling across Set Pro, Previs, Scene Map, and Choreography.

## 22. Migration and backward compatibility
- On project save, migrate inline `dataBase64` models out to `media/models/*.glb` and retain `relativePath` (keeping read fallback for old `dataBase64` projects).
- Preserve existing score DSL syntax so Series blueprints (`App.tsx:9931`) remain compatible.

## 23. Open questions and owner decisions
- Should Choreography merge as a “DSL Camera” tab inside Set Pro, or stay a standalone workspace sharing the Unified 3D Stage Core?
- Should exported MP4s default to adding a `MediaItem` inside the project bin automatically?

## 24. Risks and edge cases
- Opening a legacy `project.json` with 20 MB base64 `choreography.models` in memory spikes heap during migration.
- Exporting while Electron window is occluded can stall `requestAnimationFrame` (`videoExporter.ts:66`), freezing progress indefinitely.

## 25. Acceptance criteria and proof required
- Saving a project with 3 × 5 MB GLBs keeps `project.json` under 100 KB (`dataBase64` extracted to `media/models/*.glb`).
- Exported MP4 is written to user-selected/project media path and remains playable after `playbackCache` purge.
- Shared lens/camera math test agrees with Set Pro within tolerance.

## 26. Implementation priority
- **P2** — aligns with `F-035` (`IMPROVE`). Priority #1 inside this module: externalize base64 `.glb` blobs out of `project.json` before users hit autosave stalls.
