# Module Audit: `SERIES` — Multi-Episode Builder & Season Run (APP-1147)

> Base commit `ca9fc3d3` + **uncommitted APP-1147 diff** · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Fully implemented (`F-020`) / Broken (`F-021`) · IMPROVE · P0**

## 1. Current purpose
Multi-episode universe, cast, worldbook, season grid, continuity lock, recap/packaging, and autonomous Season Run orchestrator that generates linked episode project folders (`src/workspaces/SeriesWorkspace.tsx:1-28`, `src/series/*`, `129` files).

## 2. Current architecture
- `SeriesWorkspace.tsx` (`28L`) toggles between `SeriesListPage` and `SeriesBuilder` (`254L`), backed by `useSeries` + `createSeriesStore` (`src/series/store.ts`, `100L`) with serialized mutation queue and `idbBackend.ts` (+ disk copy).
- 12 numbered steps in `SeriesBuilder.tsx:76`: `setup`, `story`, `cast`, `world`, `season`, `episodes`, `review`, `after`, `recap`, `run` (`SeasonRunStep.tsx`, `190L`), `publish`, `cast-time`.
- Autonomous wait module (uncommitted `APP-1147`): `src/series/autonomousWait.ts` (`53L`) + `autonomousWait.test.ts`, wired through `App.tsx:9918-9929` and `SeriesBuilder.tsx:50-51`.
- Episode bridge (`sendEpisode.ts`, `stageGlue.ts`, `timelineBridge.ts`) creates per-episode project folders, copies Set Design/Choreography stages, and refreshes locked words/looks.

## 3. Existing functionality
- Series CRUD, backup JSON export/parse/restore (non-destructive copy-on-conflict; `store.ts:76-100`), "Start from the open project" import (`SeriesBuilder.tsx:188-189`).
- Cast with evolving looks/time skips, structured worldbook (`readWorldbook`), continuity locks, story-so-far propagation, episode shot generation (`episodeShots.ts`).
- `SeasonRunStep` batches episodes through `send → script → setup → shots → concept → storyboard → filming → review`, enforcing a required spending cap (`SeasonRunStep.tsx:157-160`), reading real usage ledger deltas (`usageReading.ts`), and displaying held autonomous state + Resume/Stop (uncommitted `APP-1147`).

## 4. Implementation status
- **Fully implemented** — `F-020` (*Series & Season Multi-Episode Builder*, **IMPROVE**, **P1**, target: *Series Universe System*).
- **Broken** — `F-021` (*Season Run Autonomous Orchestrator (APP-1147)*, **IMPROVE**, **P0**, target: *Workflow Engine*).

## 5. User workflows
- Create series → fill Setup/Story/Cast/World → lay out Season grid & Episodes → send single episode to `PROJECT` (`actions.send`, `SeriesBuilder.tsx:120-150`) or queue multiple episodes in `9. Season run`.
- During Season Run, monitor live status, spending progress bar, held reason, and press Resume/Stop either in `SERIES` or `PROJECTS`.
- Update an open episode project with revised series locks/world slices via `actions.updateOpen` (`SeriesBuilder.tsx:157-171`).

## 6. Technical dependencies
- IndexedDB (`src/series/idbBackend.ts`), `autonomousRun` / `autonomousQueue` (`App.tsx:9918-9929`), `projectService.statProjectSummary`, `geminiService.generateShotImagePrompts` (`SeasonRunStep.tsx:58-59`), `hubPrefs.writeProjectSetupPrefs`, `stageGlue`, `EMPTY_CHOREOGRAPHY_STATE`.

## 7. Data dependencies
- Series store (IDB + disk copy backup), `runForm.ts` external store (preserves form state across tab switches), `seasonRunStore.ts` external store (keeps active run alive while leaving `SERIES`).
- Reads per-episode `project.json` summaries for shot counts and cost ledger deltas (`SeasonRunStep.tsx:54, 102`).
- Writes `storyBible.seriesEpisode` link metadata and `hubPrefs` pause rule on each episode folder.

## 8. Integration points
- Mounted in `App.tsx:10118-10128` via `seriesProjectBridge()`.
- Interacts with `PROJECT` (phase deep-link, stage glue, `makeFinal` 1080p switch), `PROJECTS` (autonomous queue), and `MICRODRAMA` (which redirects its Series tab here).
- MCP exposure: `series_` and `series_universe_` tool modules.

## 9. Existing limitations
- **Bug (`APP-1147` uncommitted, `App.tsx:9926`):** `autonomous.held()` calls `heldReason(autonomousHoldRef.current, autonomousSnapshotRef.current)` **without passing active episode `paths`**, so any unrelated paused project in the queue falsely shows as held on the Season Run page.
- **Bug (`APP-1147` uncommitted, `SeasonRunStep.tsx:136`):** `stop()` calls `if (held) projectRef.current?.autonomous?.stop();` — stopping while the project's autonomous run is actively working (not held, or within the 1s poll window) leaves the underlying autonomous queue running!
- **Bug (`SeasonRunStep.tsx:66-74`):** `breakIntoShots` returns `cost: 0.06` on failure when the episode project fails to open (`L66`) or fails to save in time (`L74`), charging planning cost despite aborting/failing — inconsistent with `L113`.
- **Stale closure (`SeriesBuilder.tsx:169`):** `setReferences((now) => refreshLocks(storyBible, now, fresh).references)` reads closure-captured `storyBible` instead of fresh `project.state()?.storyBible`, risking stale lock refresh after async `change()`.
- `breakIntoShots` (`SeasonRunStep.tsx:58-59`) dynamically imports `geminiService.generateShotImagePrompts` directly instead of unified `pipelineTextService`.
- `SeasonRunStep.tsx:108-115` treats `concept` as launching the whole autonomous pipeline (`storyboard`, `filming`, `review`) in one dispatch; a cap covering only early steps can dispatch combined downstream autonomous stages (`S01`).

## 10. Missing functionality
- Stage-bounded autonomous dispatch (or upfront full-pipeline budget reservation enforcing hard caps before dispatching `AUTONOMOUS_FIRST`).
- Exact per-episode held-path scoping and active-run ID tracking between `seasonRunStore` and `autonomousQueue`.
- Explicit save acknowledgment after `project.apply` before starting `runAutonomous` (replacing fixed 25×1s polling loop at `SeasonRunStep.tsx:69-73`).

## 11. UI/UX problems
- `12` horizontal chip tabs (`SeriesBuilder.tsx:76, 224`) wrap awkwardly on 1024px displays.
- `SeasonRunStep` shows planning estimates (`WEIGHTS` defaulting to `$25`/episode, `L20-21`) alongside real ledger figures without a clear `Estimated` vs `Measured` badge distinction.
- `held` polls every 1000ms (`SeasonRunStep.tsx:133`) rather than subscribing to `autonomousRun` events, causing up to 1s UI lag after clicking Resume/Stop.

## 12. Performance concerns
- `store.ts:57` implements `get(id)` as `(await list()).find(...)` — reading & parsing every series record on every single-series read/update!
- `breakIntoShots` polls `statProjectSummary` every 1s for up to 25s (`L69-73`), and `waitForAutonomousEnd` polls every 1s for up to 6 hours (`autonomousWait.ts:36-38`).
- `same()` in backup restore (`store.ts:90`) compares full `JSON.stringify` of entire series trees.

## 13. Security concerns
- Backup restore (`store.ts:80-87`) validates `kind` and `version <= 2`, but trusts arbitrary nested keys (`...data` spread at `L27, L32, L34`) without size caps or prototype-safe field filtering.
- Episode `send` writes `hubPrefs` keyed by lowercased folder path without symlink normalization.

## 14. Reliability concerns
- **P0:** Uncommitted `APP-1147` diff contains the missing `paths` filter (`App.tsx:9926`), conditional `stop()` bug (`SeasonRunStep.tsx:136`), and failure-path `cost: 0.06` (`L66, L74`) — must be fixed before committing/releasing!
- `actions.send` (`SeriesBuilder.tsx:132-141`) calls `project.createNew` then `project.apply` then `writeProjectHubUiPrefs` without rolling back on mid-flight error.
- Unbounded `store.ts` disk-copy mirror lacks tombstones (shared IDB tier gap).

## 15. Architectural weaknesses
- `SeasonRunStep` mixes React component state, direct `projectService` polling, `geminiService` dynamic imports, and run-orchestration glue (`stepFn` inside render body).
- Two parallel run coordinators (`seasonRunStore.ts` + `autonomousQueue.ts`) communicate only via polling refs in `App.tsx:9918-9929`.
- `series/` (`129` files) has grown into a mini-application with flat organization (no `steps/`, `store/`, `bridge/` subfolders).

## 16. Duplicate or overlapping functionality
- `Series` overlaps `MicrodramaWorkspace` (`series` tab stub) and `ProjectHub` worldbuilding/lore (`WorldbuildingPhase`).
- `breakIntoShots` duplicates `ProjectHub/useScriptBreakdown.ts` shot-breakdown logic.

## 17. Opportunities for consolidation
- Keep `SERIES` and `PROJECT` separate (intentional universe vs single-film split per `feature-consolidation-map.json`), linked cleanly via `seriesProjectBridge`.
- Fold `MicrodramaWorkspace`'s vertical template/preset helpers into Series/Project templates (`F-022`).
- Route `breakIntoShots` through unified `pipelineTextService` and shared shot breakdown service.

## 18. Opportunities for AI automation
- Automated continuity audit across episodes (flagging cast age/look contradictions, unresolved `openSecrets`, worldbook drift) before `SeasonRunStep` dispatches.
- Auto-estimated per-episode cost forecast computed from actual script length & shot count rather than fixed `$25` weight splits.

## 19. Opportunities for professional improvement
- Subscription-based live run progress showing exact active episode, active step, live cost vs hard cap, and per-episode logs.
- Explicit diff preview before `updateOpen` pushes series lock/worldbook updates into an episode project.
- Subfolders organizing `src/series/` by domain (`model/`, `store/`, `bridge/`, `steps/`).

## 20. Proposed future architecture
Push-based `SeasonRunOrchestrator` owning a scoped `episodePath` binding to the unified durable `JobQueue` (zero 1s polling), enforcing upfront budget reservation across all dispatched stages, using direct keyed IDB `get(id)`, and reading fresh `ProjectContext` state during `updateOpen` and `breakIntoShots`.

## 21. Recommended new features
- Per-episode budget cap override and cost reconciliation view.
- Multi-episode dependency graph showing which locked assets/recaps feed each episode.
- Uncommitted-changes/backup reminder banner before destructive season runs.

## 22. Detailed implementation requirements
- **Immediate (`PKG-01`):**
  1. Pass active episode `[activePath]` to `autonomous.held(paths)` in `App.tsx:9926` and track active episode path in `seasonRunStore`.
  2. Change `SeasonRunStep.tsx:136` to unconditionally call `projectRef.current?.autonomous?.stop()` when `working` (or if active run belongs to this series).
  3. Return `cost: 0` (or only measured usage delta) on `breakIntoShots` failure/timeout branches (`SeasonRunStep.tsx:66, 74`).
  4. In `SeriesBuilder.tsx:169`, read fresh `const latestBible = project?.state?.()?.storyBible ?? storyBible` before calling `refreshLocks`.
- Replace `store.ts:57` `list().find()` with direct keyed backend `get(id)`.
- Guard `AUTONOMOUS_FIRST` (`S01`) so unpriceable stages or insufficient remaining cap block dispatch before filming begins.
- Replace fixed 25×1s save polling with awaited save-receipt callback from `project.apply`.

## 23. Migration and compatibility considerations
- Keep `backup` JSON v2 schema and `readSeries` worldbook migration intact; mark legacy checkpoints from older builds for explicit confirmation before resume.
- Preserve existing `seriesEpisode` links inside episode `project.json` files.

## 24. Testing requirements
- Unit tests: `autonomousWait.test.ts` verifying `heldReason` ignores paused unrelated paths; `stop()` kills active un-held runs; `breakIntoShots` failure returns `cost: 0`; `refreshLocks` uses fresh bible; `S01` concept-only budget blocks combined autonomous dispatch.
- Integration: live check of `APP-1147` with pause rules `Before each step` and `Before spending` on a 2-episode test series.

## 25. Acceptance criteria
- `autonomous.held(paths)` filters strictly to the active episode path.
- Clicking `Stop` on Season Run always stops an active underlying autonomous run (held or running).
- Failed `breakIntoShots` records `0` cost unless actual usage ledger delta was read.
- `SeriesBuilder.updateOpen` reads fresh `storyBible` from project state.
- A season budget covering only concept cannot dispatch combined downstream autonomous stages.

## 26. Implementation priority
- **P0 (Effort: S)** for `APP-1147` fixes (`PKG-01`, Wave 1 — currently broken in uncommitted working tree); **P1 (Effort: M)** for `store.ts` keyed `get(id)`, `S01` stage budgeting, and `pipelineTextService` routing.
