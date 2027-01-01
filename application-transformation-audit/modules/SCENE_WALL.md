# Module Audit: `SCENE_WALL` — Scene Wall Card Board (Phase + Dead Route Guards)

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented · IMPROVE · P2**

## 1. Current purpose
Visual reel-and-scene card board for long-form scripts, supporting drag-and-drop reordering, scene parking, duplication, renumbering, linked shot-number tracking, and script-context syncing inside `ProjectHub` (`src/workspaces/SceneWallWorkspace.tsx:1-964`, `src/workspaces/project-hub/SceneWallPhase.tsx:1-527`).

## 2. Current architecture
- `SceneWallPhase.tsx` (`527L`) is a thin `ProjectHub` phase wrapper — **419 of its 527 lines (80%) are unused copied header imports** (actual code starts at `L420`).
- `SceneWallWorkspace.tsx` (`964L`) owns the interactive reel/scene card board, drag-and-drop move logic (`moveSceneWallScene`), `rebalanceOrders` (`L135`), scene CRUD (`L160-222`), reel creation (`L224-239`), and renumbering (`L246-262`).
- Data model & normalization live in `src/data/sceneWallTypes.ts` (`764L`).
- **Dead standalone route guards remain in `src/App.tsx:1309`** (`workspace !== 'SCENE_WALL' || sceneWallEnabled`) and **`App.tsx:3497-3499`** (`if (activeWorkspace === 'SCENE_WALL') setActiveWorkspace('PROJECT', ...)`), even though `SCENE_WALL` is absent from `workspaceNav.ts`, `uiModes.ts`, and `renderWorkspace`.

## 3. Existing functionality
- Toggle Scene Wall Pro on/off inside `ProjectHub` (`SceneWallPhase.tsx:450-480`).
- Sync reels/scenes from script context (`handleDeepSyncSceneWallFromScript`) and generate outfits for characters (`handleGenerateSceneWallOutfits`).
- Add/edit/duplicate/remove/park scenes, add/edit reels, renumber scenes by board order, reset wall (`confirmAction` at `L413`), and jump directly into a scene in Storyboard (`handleOpenSceneInStoryboard`).

## 4. Implementation status
- **Partially implemented** — `F-019` (*Scene Wall Card Board (Phase + Dead Route)*, **IMPROVE**, **P2**, target: *Cinematic Planning Suite*); consolidation `CON-14`.

## 5. User workflows
- Inside `PROJECT` → activate Scene Wall Pro → sync from script → organize scenes across reels or Parking area via drag-and-drop → renumber board → click scene to filter Storyboard/Filming.
- Duplicate a scene card to split/iterate beats, then adjust slugline, notes, VFX label, or linked shots.

## 6. Technical dependencies
- `src/data/sceneWallTypes.ts` (`createSceneWallSceneCard`, `moveSceneWallScene`, `createDefaultSceneWallState`, `remapLinkedShotNumbers`), `confirmAction` (`src/services/appDialogs.ts`), `ActionBar` / `EmptyState`.

## 7. Data dependencies
- Reads/writes `sceneWallState` (`App.tsx:1094`) stored in `project.json`.
- Remaps `linkedShotNumbers` when shots renumber (`App.tsx:1261`).
- Also supplies chapter markers to `MarketingPhase.tsx:449` (`sceneWallState?.reels`).

## 8. Integration points
- Rendered solely through `ProjectHubWorkspace.tsx:515` → `SceneWallPhase.tsx` → `SceneWallWorkspace.tsx`.
- Dead standalone guards remain in `App.tsx:1309` and `App.tsx:3497-3499`.
- Cross-links to `StoryboardPhase` via `handleOpenSceneInStoryboard` and `MarketingPhase` chapters.

## 9. Existing limitations
- **Unnecessary full reorder on text edits (`SceneWallWorkspace.tsx:160-170`):** `updateScene` runs `rebalanceOrders(nextScenes)` on every keystroke/patch even for `slugline`, `notes`, or `vfxLabel` changes!
- **Destructive unconfirmed delete (`L172-179`):** `removeScene` immediately deletes a card without `confirmAction` or undo (unlike `Reset Scene Wall` at `L413`).
- **Ambiguous duplicate linking (`L181-204`):** `duplicateScene` copies `linkedShotNumbers: [...source.linkedShotNumbers]` verbatim, silently attaching two different scenes to the same shot numbers with no warning or stable shot-ID link (`K02`).
- **80% import bloat (`SceneWallPhase.tsx:1-419`):** 419 lines of copied unused imports from `ProjectHubWorkspace.tsx` extraction.
- **Dead guards (`App.tsx:1309, 3497`):** leftover standalone workspace checks that can never match normal navigation.

## 10. Missing functionality
- Undo/redo stack for drag-and-drop moves, deletes, renumbering, and bulk syncs.
- Stable `shotId` references (instead of numeric `linkedShotNumbers` only) so duplicating/renumbering keeps links unambiguous (`K02`).
- Conflict badge showing when two cards claim the same shot.

## 11. UI/UX problems
- High-density drag-and-drop columns overflow awkwardly on 1024px displays with limited keyboard-only reorder controls.
- Single-card delete has zero confirmation or "Undo delete" toast, contrasting sharply with the guarded reset button.

## 12. Performance concerns
- Running `rebalanceOrders(nextScenes)` (sorting + rewriting all cards' order fields) inside `updateScene` (`L169`) on every text edit causes $O(n \log n)$ array cloning and triggers full `sceneWallState` autosave dirtying on large 120-scene boards.

## 13. Security concerns
- No direct network/IPC/HTML injection exposure; script sync uses upstream `analyzeScriptForSceneWallChunk` (must respect unified provider/redaction policies).

## 14. Reliability concerns
- Duplicating a card then renumbering shots can silently mutate both cards' `linkedShotNumbers` or orphan links.
- No undo buffer means an accidental single-card delete loses slugline, notes, VFX label, and shot card breakdowns permanently (until manual snapshot restore).

## 15. Architectural weaknesses
- `SceneWallWorkspace` lives at `src/workspaces/` top level despite being phase-only, contributing to confusion with dead `App.tsx` route guards.
- Massive copied import header in `SceneWallPhase.tsx:1-419` inflates parse/maintenance cost.
- `sceneWallTypes.ts` (`764L`) carries both types and mutation logic without a clean command/undo layer.

## 16. Duplicate or overlapping functionality
- `SceneWall` shot-card metadata partially overlaps `StoryboardPhase` shot list and `ScriptPhase` scene outline.
- `SceneWallPhase.tsx` header copies the exact same ~415 imports as 9 other `*Phase.tsx` files (`ProjectHub` extraction debt).

## 17. Opportunities for consolidation
- **`CON-14`:** Delete dead `SCENE_WALL` guards in `App.tsx:1309, 3497-3499`.
- Strip 419 lines of dead imports from `SceneWallPhase.tsx` (`PKG-14`).
- Bind cards to the shared `ShotIdentity` / `UndoRedo` service (`I02`, `K02`, `PKG-20`).

## 18. Opportunities for AI automation
- Auto-cluster ungrouped shots into reels/acts with pacing-duration estimates.
- Detect continuity gaps or duplicate sluglines across cards with one-click cleanup suggestions.

## 19. Opportunities for professional improvement
- Keyboard drag-move shortcuts (`Alt+Up/Down`, `Alt+Left/Right` across reels).
- Card color coding by act/location/time-of-day, duration rollups per reel, and compact index-card vs board-table view toggle.
- Explicit `"Shared shot link"` indicator when two cards reference the same shot.

## 20. Proposed future architecture
Phase-only `SceneWallBoard` backed by typed `ProjectContext` + command-based `Undo/Redo` stack, referencing stable `shotIds` alongside display `sceneNumber`/`linkedShotNumbers`, with zero top-level `SCENE_WALL` workspace route code.

## 21. Recommended new features
- Undo/redo toast bar for card delete, move, duplicate, and renumber.
- Reel duration & completion progress badges (framed/filmed %).
- Filter by character, location, VFX label, or parked status.

## 22. Detailed implementation requirements
- Remove dead `SCENE_WALL` guards from `App.tsx:1309` and `App.tsx:3497-3499`.
- Strip unused imports from `src/workspaces/project-hub/SceneWallPhase.tsx:1-419`.
- In `SceneWallWorkspace.tsx:160-170`, skip `rebalanceOrders` unless `order`, `reelId`, or `parked` is in `patch`.
- Guard `removeScene` (`L172-179`) with `confirmAction` or a 10s undo buffer.
- On `duplicateScene` (`L181-204`), either clear `linkedShotNumbers` by default or mark shared links explicitly with a warning badge and copy stable `shotId` references (`K02`).

## 23. Migration and compatibility considerations
- Retain `sceneWall` JSON shape and `linkedShotNumbers` fallback for existing projects; backfill `linkedShotIds` lazily on load/edit without breaking older readers.
- Remove `'SCENE_WALL'` from `Workspace` union only after confirming zero stored startup prefs reference it (or redirect `'SCENE_WALL' → 'PROJECT'` `'scene_wall'`).

## 24. Testing requirements
- Unit tests: `updateScene` text-only patch does not invoke `rebalanceOrders` or mutate sibling `order` values; `removeScene` requires confirm or restores cleanly via undo; `duplicateScene` surfaces shared shot links explicitly after renumbering.
- UI test: Scene Wall inside `ProjectHub` at 1024px & 1600px, dark/light modes.

## 25. Acceptance criteria
- Dead standalone `SCENE_WALL` guards removed from `App.tsx:1309, 3497`.
- `SceneWallPhase.tsx` stripped of unused copied imports (~400L removed).
- `rebalanceOrders` skipped on text-only edits.
- Single-card delete has confirmation or undo.
- Duplicate + renumber keeps shot identities explicit and preserves links without silent confusion.

## 26. Implementation priority
- **P2 (Effort: S)** — Cleanups in `PKG-14` (`CON-14`); shot-identity linking under `K02`.
