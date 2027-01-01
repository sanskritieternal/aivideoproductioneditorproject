# SCRIPT_CUE_TIMELINE — Script Cue Timeline & Reference Video Sync

<!-- Partially implemented (F-034) | IMPROVE | P1 | Script & QA Verification | Dead blob: saved in project.json, name collision with services/cueTimeline.ts, MatchReportPanel pre-response spend -->

## 1. Current purpose
Loads a reference video (local file or URL) and lets users mark time-coded script cues (dialogue, action, camera, shot, audio, VFX, transition, environment), resync cues to edited scripts, inspect review scores, and run AI video-vs-script verification (`MatchReportPanel`) with optional handoff to Requests.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_CUE_TIMELINE` in `src/App.tsx:10417-10420` → `ScriptCueTimelineWorkspace` (`state={cueTimelineState}`, `onChange={setCueTimelineState}`, `shotPrompts`, `scriptText`, `onCreateRequest`).
- **Owner**: `src/workspaces/ScriptCueTimelineWorkspace.tsx` + `src/cueTimeline/`.

## 3. Core workflows and user journeys
- Load reference video file (`handleFileChosen`, `ScriptCueTimelineWorkspace.tsx:154-158`) or URL (`handleLoadUrl`, `L160-164`).
- Create cues manually, from highlighted screenplay text (`textOffsetWithin`), via AI (`generateCuesFromScript`), or auto-fill from shot reviews (`autoFillCuesFromReviews`).
- Switch across 4 views: `list`, `timeline`, `cards`, `compact` with loop-active, follow-playback, timing buffers, and script resync (`realignCues`).
- Run **`MatchReportPanel`** (`src/cueTimeline/MatchReportPanel.tsx:1-231`): sends clip to Gemini video model (`askVideoJson`), reviews `shown` / `partly` / `missing` suggestions, confirms suggested cue times, and creates Requests for missing parts (`send`).

## 4. Source files and code footprint
- `src/workspaces/ScriptCueTimelineWorkspace.tsx` (749 L) — main workspace, video player, 4 views, JSON import/export.
- `src/cueTimeline/MatchReportPanel.tsx` (231 L) — video-vs-script AI verification + `useLivePage('cueTimeline', ...)`.
- `src/cueTimeline/cueTimelineService.ts` (282 L) — pure cue CRUD, buffering, resync, grouping, JSON import/export.
- `src/cueTimeline/matchReport.ts` (196 L), `src/cueTimeline/aiCueGenerator.ts` (156 L), `src/cueTimeline/types.ts` (100 L).
- **Name collision**: `src/services/cueTimeline.ts` (250 L) is a *completely different* service (music/SFX/transition/clip timeline placement used by ScriptFlow and Cue Plan)!

## 5. State, persistence, and storage model
- Saved directly inside `project.json` as `cueTimeline` (`src/App.tsx:4007,4206`; `src/services/projectService.ts:78,184,219,1627,1890`).
- **Dead `blob:` persistence bug**: `handleFileChosen` (`ScriptCueTimelineWorkspace.tsx:154-158`) stores `URL.createObjectURL(file)` verbatim in `state.videoSource`. `projectService.ts:1627` writes that `blob:` URL straight into `project.json` without copying the file to project media or clearing it — and `projectService.ts:1890` reloads the dead `blob:` URL in future sessions (plus never calls `URL.revokeObjectURL` on replace/unmount!).
- `MatchReportPanel` maintains `latest` ref so slow AI responses merge onto current cues rather than stale clicks.

## 6. Data contracts and schemas
- `CueTimelineState` (`src/cueTimeline/types.ts`): `videoSource: { kind: 'file' | 'url'; url: string; fileName?: string }`, `cues: ScriptCue[]`, `timingBuffers`, `matchReport`.
- **`src/services/cueTimeline.ts` collision**: shares the exact concept name “cueTimeline” with `src/cueTimeline/cueTimelineService.ts` while operating on `TimelineClip` / `TimelineTrack` / `ShotSpan` (audio/transition placement) rather than `ScriptCue`.

## 7. Cross-module dependencies and integrations
- `ScriptCueTimelineWorkspace.tsx:29` imports `askStructuredJson` directly from `../services/geminiService` (not `scriptWriterAsk` / `pipelineTextService`, even though `L30` imports `getPipelineTextAvailability`!).
- `MatchReportPanel.tsx:7-9` imports `askVideoJson` (`geminiService`), `planAnalysisRoute` (`analysisRouting.ts`), `checkSpend`/`recordSpend` (`spendGuard.ts`), `PriceLine`, and `useLivePage('cueTimeline', ...)` (MCP live-page control).
- Calls `onCreateRequest` to push missing script parts into Requests workspace.

## 8. AI, prompt, and model usage
- `generateCuesFromScript` uses `geminiService.askStructuredJson` (hardcoded import, bypassing non-Gemini text selection).
- `MatchReportPanel` restricts model options to `GEMINI_MODEL.textFlash` / `GEMINI_MODEL.textPro` (`L19-22`) at 2 fps (≤ 60 s) or 1 fps (> 60 s), capped at `MAX_MATCH_PARTS`.
- Only confirms times/statuses into real cues when the user explicitly clicks Confirm (good human-in-the-loop safety).

## 9. IPC, Electron, and external boundaries
- No dedicated Electron IPC; relies on browser `File` → `blob:` URLs or external `http:`/`https:` video URLs.
- `handleLoadUrl` (`ScriptCueTimelineWorkspace.tsx:160-164`) does **not** validate protocol (`http:`/`https:` only), whereas `MatchReportPanel`'s live-page `loadVideo` action (`L115`) *does* validate `/^https?:\/\//i`.

## 10. Feature registry alignment
- **`F-034`** (*Script Cue Timeline & Reference Video Sync*): `Partially implemented / IMPROVE / P1`. Evidence: `ScriptCueTimelineWorkspace.tsx:131,154,160`; `src/cueTimeline/MatchReportPanel.tsx:78-80`.

## 11. Current implementation status
- **Partially implemented** — cue editing, script resync, MCP live-page hooks, and human-confirmed Match Report are solid, but saved `blob:` URLs break every project reopen, spend is booked pre-response, and module naming collides.

## 12. Verified strengths and reusable assets
- Human-in-the-loop `MatchReportPanel`: AI times remain suggestions until confirmed, never overwriting existing user cues, with clean handoff to Requests.
- `useLivePage('cueTimeline', ...)` exposes structured inspection and actions to agents safely.
- `latest` ref guards against lost cue edits during long video-model runs.

## 13. Bugs, broken paths, and silent failures
- **Dead `blob:` URL saved in `project.json`**: `handleFileChosen` (`ScriptCueTimelineWorkspace.tsx:154-158`) stores transient `URL.createObjectURL(file)` in persisted state; `projectService.ts:1627,1890` saves and reloads it verbatim without copying the asset into `media/` or stripping `blob:`! Reopening the project leaves a broken video player (Match Report even special-cases the failure string at `MatchReportPanel.tsx:86`!).
- **Memory leak**: `ScriptCueTimelineWorkspace.tsx` never revokes previous `blob:` URLs on file change or unmount.
- **Pre-response spend (`MatchReportPanel.tsx:78-80`)**: `recordSpend({ provider: 'gemini' })` executes *inside* the callback immediately before `askVideoJson` (`L81`), permanently deducting budget on failed fetches (including dead `blob:` URLs!), network errors, or timeouts!
- **Unvalidated URL input in `handleLoadUrl`** (`ScriptCueTimelineWorkspace.tsx:160-164`): accepts arbitrary schemes (unlike `MatchReportPanel.tsx:115`).
- **Hardcoded `geminiService.askStructuredJson`** (`ScriptCueTimelineWorkspace.tsx:29`) ignores non-Gemini `pipelineTextService` selection.
- **Module name collision**: `src/services/cueTimeline.ts` (audio/SFX/transition timeline placer) vs `src/cueTimeline/cueTimelineService.ts` (script cue annotations).

## 14. Security, privacy, and URL/input validation
- Enforce `https:`/`http:` check in `handleLoadUrl` matching `MatchReportPanel.tsx:115`.
- Validate imported cue JSON (`importCuesJson`) size and schema bounds.

## 15. Cost, spend-guard, and quota exposure
- `MatchReportPanel` displays `<PriceLine />` (`L193`) and checks `checkSpend({ provider: 'gemini' })` (`L73`) — good — but calls `recordSpend` **before** the API call succeeds (`L80`), and ignores model-specific unit cost between Flash and Pro!
- `generateCuesFromScript` bypasses `spendGuard` entirely.

## 16. Performance, memory, and scalability issues
- Unrevoked `blob:` references retain file handles/memory for the lifetime of the window.
- `reorderCues` and `groupCuesByCategory` re-run on state change (cheap unless cue counts reach thousands).
- Sending high-resolution long videos via `askVideoJson` relies on `fps = 2` (≤ 60 s) / `1` (> 60 s) with no file-size or duration warning.

## 17. Duplication and architectural overlap
- Confusing naming collision between `src/services/cueTimeline.ts` (should rename to `audioCuePlacement.ts` / `timelineCuePlacer.ts`) and `src/cueTimeline/cueTimelineService.ts`.
- Video-vs-script AI check duplicates `AUTEUR_SCRIPT_STUDIO`’s `EvalView` / `checkClip` (`useAuteurStudio.ts:178-193`).

## 18. Missing capabilities and UX/accessibility gaps
- No “Copy video into project folder” vs “Link local path (desktop)” option, nor a clear “Relink missing video” prompt when `fileName` is known after reopen.
- `lastSyncedScriptRef` (`ScriptCueTimelineWorkspace.tsx:131`) tracks only the in-memory first script seen per mount rather than persisting the baseline script hash with `cueTimelineState`.

## 19. Testing and verification coverage
- Strong pure unit tests: `src/cueTimeline/cueTimelineService.test.ts` (461 L), `aiCueGenerator.test.ts` (115 L), `matchReport.test.ts` (88 L).
- Missing tests for `projectService.ts` `blob:` stripping/copying, `handleLoadUrl` scheme rejection, and failed `check()` spend rollback.

## 20. Target-state design and ownership
- Persist local reference videos via project asset copy or desktop `filePath` reference (never write raw `blob:` to `project.json`); keep `fileName` so missing files prompt a clean Relink picker.
- Rename `src/services/cueTimeline.ts` → `src/services/soundCuePlacement.ts` to end the collision permanently.
- Move `recordSpend` to post-response settlement (or reserve → release on throw) inside the unified AI Gateway (`CON-08`).

## 21. Consolidation and integration actions
- Share video-vs-script check runner with `AUTEUR_SCRIPT_STUDIO` (`EvalView`).
- Route `generateCuesFromScript` through `scriptWriterAsk` / `CON-08`.
- Persist `lastSyncedScriptHash` so script-drift detection survives reloads.

## 22. Migration and backward compatibility
- On project load (`projectService.ts:1890`), detect `videoSource?.url?.startsWith('blob:')`, convert to `{ kind: 'file', url: '', fileName, missing: true }`, and show a “Relink video” banner instead of broken media.

## 23. Open questions and owner decisions
- Should reference videos picked on desktop be copied into `media/reference/` (bloat risk) or linked via bookmark/local path?
- Merge `MatchReportPanel` and Auteur `EvalView` into one shared “Check Clip Against Script” component?

## 24. Risks and edge cases
- Triggering `MatchReportPanel` after reopening a project with a stale `blob:` URL currently charges `recordSpend` before throwing “no longer open” (`MatchReportPanel.tsx:80,86`).
- Long project scripts exceeding `MAX_MATCH_PARTS` require manual selection before checking.

## 25. Acceptance criteria and proof required
- Save/reopen test confirms **zero** `blob:` URLs written into `project.json`; missing local videos display a clean Relink button without console errors.
- Test confirms throwing `askVideoJson` leaves `spendGuard` balance unchanged (no pre-response burn).
- `src/services/cueTimeline.ts` renamed cleanly with all imports updated and `tsc` green.

## 26. Implementation priority
- **P1** — aligns with `F-034` (`IMPROVE`). Fix dead `blob:` save/reload and pre-response `recordSpend` first, then rename colliding `services/cueTimeline.ts`.
