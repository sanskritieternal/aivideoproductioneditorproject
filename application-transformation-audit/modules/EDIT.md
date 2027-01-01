# EDIT — Edit Pro NLE timeline, multicam, transcript & moment edit
<!-- Fully implemented | REFACTOR | P1 | Monolith split & split-transition parity | EditWorkspace/Timeline decomposed, edit-pro splitClipAt matches cut-pro transitionOut ownership, Ctrl+K unified -->

## 1. Current purpose
Primary non-linear timeline editor combining multi-track video/audio editing, source/program playback, multicam sync, transcript-based editing, moment selection, keyframing, FX stacks, and multi-script ASS captions (`src/workspaces/EditWorkspace.tsx`, 2,771L; `src/components/Timeline.tsx`, 1,985L).

## 2. Current implementation status
Fully implemented (`F-064` REFACTOR P1, `F-065` KEEP P2). Rich feature set works with broad unit test coverage, but UI shells are oversized monoliths and split-transition behavior diverges from `TRIM` (`EDIT-PROBE.md`).

## 3. User workflows
Arrange linked video/audio clips, razor/split/ripple/slip/slide, sync multicam angles, cut by transcript words or AI moments, style multi-script captions, preview real-time composited frames with FX/keyframes, and send timelines to `POST`/`EXPORT`.

## 4. Core features
`EditWorkspace.tsx` (2,771L), `Timeline.tsx` (1,985L), `src/playback/compositor.ts` (1,101L), `src/workspaces/edit-pro/` (32 files incl. `editOps.ts`, `editShortcuts.ts`, `ProDock.tsx`, `KeyframeLane.tsx`, `markers.ts`, `historyLog.ts`), `src/multicam/` (5 files), `src/transcriptEdit/` (6 files), `src/momentEdit/` (4 files), and `src/captionStyles/captionStylesAss.ts` (384L).

## 5. Architecture and data flow
`App.tsx` owns `timelineClips`/`timelineTracks` and passes callbacks (`onSplitClip`, undo/redo) into `EditWorkspace`. `edit-pro/editOps.ts` runs pure clip mutations. `src/playback/compositor.ts` drives live preview frames (with `FX_ENGINE` stack & resolution scaling via `PlaybackResolutionContext.ts`).

## 6. Entry points and navigation
Sidebar `EDIT` (Simple/Std/Pro modes), `src/workspaces/EditWorkspace.tsx`, live command hooks (`useAutoCutLiveCommands.ts`, `useEditLegacyLiveCommands.ts`).

## 7. Shared systems and dependencies
`FX_ENGINE` (`src/fx/`), `src/captionStyles/captionStylesAss.ts` + `electron/caption-fonts.js` (SHA-256 verified font manifest), `src/playback/compositor.ts`, `src/config/commandPalette.ts`, and `src/utils/timecode.ts`.

## 8. AI models, providers, and MCP surface
MCP modules: `timelineTools.ts` (`timeline_*`), `editPanelsTools.ts`, `multicamTools.ts` (`multicam_*`), `transcriptEditTools.ts` (`transcript_edit_*`), `momentEditTools.ts` (`moment_edit_*`), `roughCutTools.ts`, `fxTools.ts` (`fx_*`, `ofx_*`). Transcription/AI cut flows delegate to speech/LLM services.

## 9. Persistence, storage, and schema
Sequences, tracks, clips, keyframes, markers, and FX stacks save inside `project.json`. Dock layout and playback prefs save locally (`proLayout.ts`, `playbackResolution.ts`).

## 10. Resource lifecycle, performance, and limits
Monolithic state in `EditWorkspace.tsx` (2,771L) and `Timeline.tsx` (1,985L) increases re-render blast radius on playhead/scrub ticks. Shuttle/source preview uses `requestAnimationFrame` (`EditWorkspace.tsx:1612-1614`). `Timeline.tsx:1177,1185,1332,1345` attaches and cleans up keyboard, wheel, and `ResizeObserver` listeners.

## 11. Security, privacy, and IPC surface
Caption fonts verified by SHA-256 in `electron/caption-fonts.js:40`. No shell execution directly in `EditWorkspace.tsx`; media playback and export delegate via desktop IPC.

## 12. Error handling and edge cases
`splitClipAt` (`src/workspaces/edit-pro/editOps.ts:33-49`) guards `at` within `(start+EPS, end-EPS)` and retimes right-half keyframes correctly (`:42-47`). `Timeline.tsx:1141` ignores key events inside inputs/textareas/contentEditable.

## 13. Verified bugs, gaps, and defects
- **Split `transitionOut` drift (reproduced in `EDIT-PROBE.md`):** `edit-pro/editOps.ts:33-49` spreads `...clip` onto both `left` and `right` halves (`:40-41`), duplicating an outgoing Cross Fade or Fade to Black onto the newly created interior cut — unlike `cut-pro/editOps.ts:206` which deletes `left.transitionOut`.
- **`Cmd/Ctrl+K` collision:** Edit claims `Cmd/Ctrl+K` for "Split clip at playhead" (`EditWorkspace.tsx:495,1843`; `Timeline.tsx:1448`), while `src/config/commandPalette.ts:68-71` suppresses the global Command Palette only when `activeWorkspace === 'EDIT'` (`!event.defaultPrevented && activeWorkspace !== 'EDIT'`), causing inconsistent workspace shortcut behavior.
- Separate `window` keydown listeners across `EditWorkspace.tsx:846-858` and `Timeline.tsx:1143-1177` (hard-coding `Ctrl+C/X/V/D`) complicate shortcut conflict handling.
- Large monolith files (`EditWorkspace.tsx` 2,771L, `Timeline.tsx` 1,985L) impede isolated testing and maintenance.

## 14. Duplication and overlap
- Clip split/crop/keyframe retiming math duplicated between `src/workspaces/edit-pro/editOps.ts` (334L) and `src/workspaces/cut-pro/editOps.ts` (677L).
- Playback/timeline UI shared partially with `TRIM` and `POST` (`ColorPage.tsx:21` mounts `Timeline`).

## 15. Deprecated, legacy, or disconnected paths
Classic vs Pro shortcut comments persist (`EditWorkspace.tsx:848,1843`, `Timeline.tsx:1448`: `C` vs `Cmd/Ctrl+K`).

## 16. Feature registry mapping
`F-064` (Edit Pro NLE, Multicam, Transcript & Moment Edit, P1, REFACTOR), `F-065` (Caption Styles & Multi-Script ASS Rendering, P2, KEEP), `F-138` (Global Undo/Redo Command Bus, P2).

## 17. Tests and verification status
Strong unit coverage across `src/workspaces/edit-pro/*.test.ts` (10+ tests), `src/multicam/multicam.test.ts`, `src/transcriptEdit/{cutPlan,hearClip}.test.ts`, `src/momentEdit/momentEdit.test.ts`, `src/playback/` (6 tests), `src/captionStyles/` (3 tests). **Reproduced live in Node** (`EDIT-PROBE.md`) that `splitLinkedClips` duplicates `transitionOut` onto interior cuts; UI rendering unverified.

## 18. Missing capabilities
Shared pure timeline-ops package unifying `EDIT`/`TRIM`, single keyboard command dispatcher (resolving `Cmd/Ctrl+K`), modularized `EditWorkspace`/`Timeline` sub-components, and frame-accurate proxy/cache controls.

## 19. Transformation recommendation
**REFACTOR** (`F-064`) monoliths into focused controllers/panels and centralize clip mutation primitives with `TRIM`; **KEEP** (`F-065`) caption ASS engine.

## 20. Target architecture
Shared `src/timeline/core/editOps.ts` (boundary-owning `splitClip`, `cropClip`, `retimeKeyframes`), unified shortcut registry respecting `commandPalette.ts`, decomposed `SourceMonitor` / `ProgramMonitor` / `TimelineCanvas` / `EditPanelHost`, and `F-138` command bus.

## 21. Cross-module integration points
Shares `Timeline` & clip model with `TRIM`, `POST`, and `EXPORT`; renders `FX_ENGINE` + `VR_360` stacks via `src/playback/compositor.ts`; consumes media from `IMPORT`.

## 22. Migration and compatibility plan
Keep `edit-pro/editOps.ts` exports as thin wrappers re-exporting shared `timeline/core/editOps.ts` with identical signatures; preserve Pro `Cmd/Ctrl+K` opt-in or rebind cleanly with a shortcut migration notice.

## 23. Acceptance criteria
Splitting a clip with `transitionOut` in Edit and Trim produces identical desktop `planTransitions` output (no phantom transition on the interior cut); single keyboard registry owns `Cmd/Ctrl+K` without ad-hoc workspace checks; `EditWorkspace.tsx` and `Timeline.tsx` split below 600L shells.

## 24. Required tests and proof
Add the 3 `EDIT-PROBE.md` fixtures (no transition, Cross Fade, Fade to Black) to both `editOps.test.ts` and `cut-pro`; add shortcut matrix test verifying `Cmd/Ctrl+K` across `EDIT` vs other pages; compare exported transition frames in a disposable desktop render.

## 25. Risks, effort, and dependencies
**Risk:** Medium–High (touching the central NLE editor risks regressions in selection/linked audio/undo). **Effort:** L (split transition fix: S; monolith refactor: XL). **Dependencies:** `TRIM` (`F-066`), `EXPORT` (`electron/export-extras.js`), `F-138`.

## 26. Implementation priority
**P1** for `splitClipAt` `transitionOut` parity fix and monolith refactoring (`F-064`); **P2** for shortcut unification (`Cmd/Ctrl+K`) and keeping ASS captions (`F-065`).
