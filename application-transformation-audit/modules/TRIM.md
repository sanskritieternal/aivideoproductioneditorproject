# TRIM — Cut page / fast assembly and trim editor
<!-- Fully implemented | IMPROVE | P2 | Shared editOps boundary math & cleanup | cut-pro reuses shared splitClip with edit-pro, dead void sN removed, cut_page_state_v1 scoped/migrated -->

## 1. Current purpose
Fast DaVinci Cut-style assembly and trimming workspace featuring a media pool, switchable source-clip/source-tape/timeline viewer, smart edit buttons, dual overview+detail timeline, and dual-frame trim editor (`src/workspaces/TrimWorkspace.tsx`, 720L).

## 2. Current implementation status
Fully implemented (`F-066`, IMPROVE, P2). Smart edits, source tape, blade/trim/close-up ops, and MCP live commands work cleanly; clip-split logic diverges from `EDIT`, and minor dead code (`void sN`) remains.

## 3. User workflows
Import/sort media pool → scrub Source Tape → insert via Smart Insert, Append, Ripple Overwrite, Close Up, or Place on Top → blade at playhead or slip/trim edit points in dual-frame view → hand off sequence to `EDIT`/`POST`/`EXPORT`.

## 4. Core features
Pure editing engine `src/workspaces/cut-pro/editOps.ts` (677L: `smartInsert`, `appendToEnd`, `rippleOverwrite`, `closeUp`, `placeOnTop`, `sourceOverwrite`, `bladeAt`, `applyTrim`, `buildSourceTape`), `useMediaAssets.ts`, and `TrimWorkspace.tsx` (720L).

## 5. Architecture and data flow
`TrimWorkspace` receives `SharedSequenceProps` (`TrimWorkspace.tsx:13`), dispatches named commands into `cut-pro/editOps.ts` pure functions (e.g., `bladeAt` at `:251`), and emits updated clip/track arrays back to `App.tsx`.

## 6. Entry points and navigation
Sidebar `TRIM` (Std/Pro modes), `src/workspaces/TrimWorkspace.tsx`, MCP module `src/mcp/modules/cutTools.ts` (`cut_*`) plus live commands `cut.state.get` / `cut.state.set` (`TrimWorkspace.tsx:7`).

## 7. Shared systems and dependencies
`src/components/EditorPageShell.tsx` (`SharedSequenceProps`), `src/utils/timecode.ts` (`TrimWorkspace.tsx:14`), `src/mcp/liveCommands.ts` (`:15`). Separate `editOps.ts` from `EDIT` (`edit-pro/editOps.ts`).

## 8. AI models, providers, and MCP surface
No paid AI calls. MCP module: `src/mcp/modules/cutTools.ts` (`cut_*`, with `cutTools.test.ts`).

## 9. Persistence, storage, and schema
Timeline clips/tracks persist in `project.json` via `App.tsx`. Workspace UI prefs persist in `window.localStorage` under `'cut_page_state_v1'` (`TrimWorkspace.tsx:47,60,95`), debounced and guarded with a silent `catch { /* storage full / blocked */ }` (`:95`).

## 10. Resource lifecycle, performance, and limits
Debounced `localStorage` write timer in `TrimWorkspace.tsx:95`; `useMediaAssets.ts` manages async queues (`:71,102`). Smaller component surface (720L) than `EditWorkspace` (2,771L).

## 11. Security, privacy, and IPC surface
No direct shell/IPC execution in `TrimWorkspace.tsx`; media import delegates through `props.onAddMedia` (`:40,619`).

## 12. Error handling and edge cases
`cut-pro/editOps.ts` returns typed `EditResult` / `isEditFailure` (`TrimWorkspace.tsx:17`) on blocked operations (e.g. locked tracks, invalid ranges). `cut_page_state_v1` write errors are swallowed silently (`TrimWorkspace.tsx:95`).

## 13. Verified bugs, gaps, and defects
- **Split `transitionOut` drift vs `EDIT` (`EDIT-PROBE.md`):** `cut-pro/editOps.ts:197-212` correctly calls `delete (left as CutClip).transitionOut;` (`:206`), and `closeUp` deletes `transitionOut` (`:339`), whereas `edit-pro/editOps.ts:33-49` copies `transitionOut` onto both halves — users get different transition plans depending on which page performs the split.
- **Dead code:** leftover unused expression `void sN;` at `src/workspaces/cut-pro/editOps.ts:519`.
- **Silent storage failure:** `cut_page_state_v1` (`TrimWorkspace.tsx:95`) swallows quota/blocked storage exceptions without warning or fallback note.

## 14. Duplication and overlap
`cut-pro/editOps.ts` (677L) duplicates `splitClip`, `cropClip`, and `shiftKeyframes` (`:191-220`) from `edit-pro/editOps.ts` (334L) (`:25-60`).

## 15. Deprecated, legacy, or disconnected paths
`void sN;` dead expression (`cut-pro/editOps.ts:519`).

## 16. Feature registry mapping
`F-066` (Trim / Cut Page, P2, IMPROVE), `F-064` (Edit Pro NLE, P1), `F-138` (Global Undo/Redo Command Bus, P2).

## 17. Tests and verification status
`src/mcp/modules/cutTools.test.ts` plus `EDIT-PROBE.md` Node verification of `bladeAt` (`cut-pro/editOps.ts:391`) confirming Cross Fade and Fade to Black stay only on the original outgoing cut. UI dual-frame trim unverified live.

## 18. Missing capabilities
Shared pure clip-ops library with `EDIT`, versioned/validated `cut_page_state_v1` schema helper, and explicit `transitionOut` policy option if a user ever requests splitting a transition.

## 19. Transformation recommendation
**IMPROVE** (`F-066`): extract shared `splitClip`/`cropClip`/`shiftKeyframes` with `EDIT`, remove `void sN;` (`cut-pro/editOps.ts:519`), and surface/log storage errors for `cut_page_state_v1`.

## 20. Target architecture
`TrimWorkspace` imports core boundary-safe primitives from `src/timeline/core/editOps.ts` (keeping Cut-page-only policies like `smartInsert`, `sourceOverwrite`, `closeUp`, and `buildSourceTape` inside `cut-pro/`), wired through `F-138`.

## 21. Cross-module integration points
Shares live sequence state with `EDIT`, `POST`, and `EXPORT`; uses `EDIT-PROBE.md` fixtures against `electron/export-extras.js:planTransitions`.

## 22. Migration and compatibility plan
Preserve `cut_page_state_v1` reader (with schema guard + optional rename to `avpe.cutPage.state.v1` later) and keep existing `cut-pro/editOps.ts` function signatures intact.

## 23. Acceptance criteria
`EDIT` and `TRIM` call the exact same `splitClip` implementation; zero `void sN` dead expressions remain; `cut_page_state_v1` handles corrupt JSON and reports quota errors cleanly.

## 24. Required tests and proof
Add `src/workspaces/cut-pro/editOps.test.ts` covering the 3 `EDIT-PROBE.md` transition fixtures, `closeUp` transition stripping, locked tracks, and `shiftKeyframes` edge cases.

## 25. Risks, effort, and dependencies
**Risk:** Low (well-isolated pure functions). **Effort:** S. **Dependencies:** `EDIT` (`F-064`) shared `editOps` extraction.

## 26. Implementation priority
**P2** (`F-066`), paired directly with the **P1** `EDIT` split-transition unification so both workspaces share one `splitClip` implementation.
