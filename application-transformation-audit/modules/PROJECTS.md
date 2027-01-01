# Module Audit: `PROJECTS` — Project Index, CRUD & Autonomous Multi-Project Queue

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Fully implemented (with 1 Disconnected modal) · IMPROVE · P1**

## 1. Current purpose
Central project browser and batch runner: lists recent projects with derived status/progress summaries, handles create/open/rename/duplicate/delete (with recovery folder), and orchestrates the autonomous multi-project queue (`src/workspaces/ProjectsTableView.tsx:1-668`, `src/services/autonomousProject.ts:1-214`).

## 2. Current architecture
- `ProjectsTableView.tsx` (`668L`): table UI, status derivation (`deriveStatus`, `L61-66`), inline rename (`L226-247`), two-step delete (`L194-212`), duplicate (`L214-224`), autonomous control strip & per-row table (`L311-394`), and canonical New Project modal (`L557-664`).
- Persistence: `src/services/projectService.ts` (`1,963L`) handles folder pick/probe/summary/meta I/O; `src/services/recentProjectsStore.ts` (`31L`) mirrors `localStorage` `recent_projects_v1` to `<userData>` via Electron IPC.
- Safety: `electron/trash-guard.js` (`45L`) blocks deleting drive roots or folders containing app/data/home paths.
- Autonomous runner: `src/services/autonomousProject.ts` (`214L`) drives MCP project tools (`project_open`, `project_import_package`, `project_generate*`, narration, soundtrack, rough cut, render, output export) with `samePath` guard (`L57-60, L122-124`).
- Orphan: `src/workspaces/project-hub/NewProjectModal.tsx` (`58L`) has zero imports across `src/`.

## 3. Existing functionality
- Create project in `PROJECT`, `MICRODRAMA`, or `NODES`, with narrator voice choice (`ask`/`provider`/`model`) and optional immediate enqueue into Autonomous queue (`ProjectsTableView.tsx:249-275, 557-664`).
- Open folder picker, search/filter (`all`/`pending`/`active`/`paused`/`completed`), bulk checkbox selection (`L163-189, 285-309`).
- Rename (disabled for currently open project to avoid state drift, `L454-462`), duplicate folder alongside original (`App.tsx:3392-3403`), and two-step delete (`Remove from list` vs `Delete files too` moving to `DeletedProjects`; `App.tsx:3368-3376`).
- Autonomous queue controls: Pause, Resume, Stop, Retry, Hold/Release queued, Stop/Skip individual project, Change script folder relink (`L311-394`).

## 4. Implementation status
- **Fully implemented** — `F-007` (*Project CRUD, Trash Recovery & Duplicate*, **IMPROVE**, **P1**, target: *Project Index Service*).
- **Fully implemented** — `F-008` (*Autonomous Multi-Project Queue*, **KEEP**, **P1**, target: *Workflow Engine*).
- **Disconnected** — `F-009` (*Unused ProjectHub NewProjectModal*, **REMOVE**, **P3**, target: *PROJECTS*).

## 5. User workflows
- New project → name + `Start in` + voice choice + optional autonomous run → pick empty folder → save → route to target workspace (`setup` phase in `PROJECT`).
- Batch autonomous run: select N projects → `Run autonomous` → queue executes Script → Concept → Storyboard → Filming → Voice → Music → Rough Cut → Render → Output, holding on `onProblem` or `beforeStep` gates.
- Maintain list: search/filter, inline rename closed project, duplicate saved copy, remove from list or trash safely.

## 6. Technical dependencies
- `projectService.ts` (`statProjectSummary`, `selectProjectFolder`), `recentProjectsStore.ts`, `autonomousProject.ts`, `autonomousQueue.ts`, `electron/trash-guard.js`, `electron/project-duplicate.js`, `electron/recent-projects-store.js`, `src/utils/waitUntil.ts`.

## 7. Data dependencies
- `localStorage` key `recent_projects_v1` mirrored to Electron disk store (`recentProjectsStore.ts:1-31`).
- Per-project `project.json` read via `statProjectSummary(project.path)` on every `recentProjects` change (`ProjectsTableView.tsx:120-137`).
- Project script-folder link used by `autonomousProject.ts:114-116`.

## 8. Integration points
- Mounted in `App.tsx:10003-10029`; delegates CRUD to `handleCreateNewProject` (`L3744-3799`), `handleDeleteRecentProject` (`L3368-3376`), `handleRenameRecentProject` (`L3382-3390`), `handleDuplicateRecentProject` (`L3392-3403`).
- Autonomous queue state shared with `DASHBOARD` and `SERIES` (`SeasonRunStep.tsx` via `App.tsx:9918-9929`).
- `DistributionWorkspace` consumes the same `recentProjects` array (`App.tsx:9996-10002`).

## 9. Existing limitations
- `App.tsx:3358` and `L3399` hard-cap `recentProjects` with `.slice(0, 8)`, silently dropping older projects from `PROJECTS`, `DASHBOARD`, `TEAM`, and `DISTRIBUTION` (which tries `.slice(0, 50)`).
- `electron/trash-guard.js:11-43` uses `path.resolve` without `fs.realpathSync`, so symlinks or Windows junctions pointing to protected paths (home/app/userData) are not caught.
- `handleCreateNewProject` (`App.tsx:3775-3782`) relies on double `nextPaint()` + `waitUntil(() => projectPathRef.current === null)` + `saveProjectAtRef.current(...)` to flush React state before saving the new folder.
- `deriveStatus` (`ProjectsTableView.tsx:61-66`) guesses `paused` using a 14-day heuristic because no explicit project status field exists.
- `autonomousProject.ts:100` checks `tools[tool]` truthiness and skips missing tools with a log note; word-rule reviews during unattended runs rely on downstream tool gating rather than a queue preflight.
- `src/workspaces/project-hub/NewProjectModal.tsx` (`58L`) is completely unused dead code.

## 10. Missing functionality
- Persistent project index (≥50 or uncapped projects) with tags/groups/status, pinning, sort columns, and thumbnail cache.
- Autonomous queue preflight summarizing missing keys, unlinked script folders, word-rule flags, and estimated spend before starting.
- Explicit project archive/status metadata and recovery UI for `DeletedProjects`.

## 11. UI/UX problems
- Two-line path display and inline delete/duplicate messages squeeze table action columns on 1024px viewports (`ProjectsTableView.tsx:480-544`).
- Creating a project shows no warning if the chosen folder contains unrelated non-project files.
- `autonomousControl.status === 'pausing'` still renders `Resume` (`L319`), which is ambiguous while the current step drains.

## 12. Performance concerns
- `useEffect` (`ProjectsTableView.tsx:120-137`) runs `Promise.all(recentProjects.map(statProjectSummary))` on every `recentProjects` mutation (even rename/reorder); scaling past 8 projects without caching or concurrency limits will stall IPC on HDD/network folders.
- `autonomousProject.ts:157,175` saves the entire `project.json` after every shot chunk (default `chunkSize = 8`).

## 13. Security concerns
- **High:** `electron/trash-guard.js:11-24` does not resolve symlinks/junctions via `realpath` before `isInside(resolved, entry.path)`, risking trashing protected target directories if a symlinked project path is passed.
- `handleRenameRecentProject` (`App.tsx:3382`) must ensure path validation stays inside the project folder only (no symlink escape).

## 14. Reliability concerns
- Fragile `waitUntil(() => projectPathRef.current === null)` timing in `handleCreateNewProject` (`App.tsx:3781-3782`) can fail under slow renders or React batching delays (historical APP-1136 class of cross-project save bugs).
- A stale folder entry in `recentProjects` is never validated as matching the expected project ID when dispatching commands (`I02`).

## 15. Architectural weaknesses
- `recentProjects` doubles as both MRU history (capped at 8) and the studio's global project catalog for Distribution and Team.
- `handleCreateNewProject` builds projects by mutating global React hooks instead of constructing a pure snapshot object and writing it directly via `projectService`.

## 16. Duplicate or overlapping functionality
- `src/workspaces/project-hub/NewProjectModal.tsx` (`58L`) duplicates `ProjectsTableView.tsx:557-664` and is never imported (`F-009`).
- Recent-project deletion and list UI duplicate `DashboardWorkspace.tsx:174-243`.

## 17. Opportunities for consolidation
- Delete `src/workspaces/project-hub/NewProjectModal.tsx` immediately.
- Extract one `createProjectSnapshot(name, startIn, options)` helper shared by `ProjectsTableView`, `SeriesBuilder`, and `ScriptGeneratorWizard`.
- Promote `recentProjectsStore` into a persistent `ProjectIndexService` (JSON index / SQLite in Wave 7) storing project UUID, path, status, tags, and cached summary.

## 18. Opportunities for AI automation
- Autonomous batch preflight agent checking script folder completeness, missing reference descriptions, likely word-rule triggers, and total estimated spend per project before queuing.

## 19. Opportunities for professional improvement
- Sortable/filterable grid + table views with poster thumbnails, tags/groups (`projectGroup`/`projectSubgroup` already exist at `L465`), disk size, and last-cost totals.
- In-app `DeletedProjects` trash bin browser with one-click Restore.
- Explicit lifecycle states (`Active`, `On Hold`, `Delivered`, `Archived`).

## 20. Proposed future architecture
`ProjectIndexService` (stable project UUID, path, group/tags, cached summary, explicit status, ≥50/unlimited capacity) backed by `<userData>/projects-index.json` (later SQLite `F-122`), decoupled from active-editor state; pure snapshot builder for project creation; symlink-safe `trash-guard.js`; durable `AutonomousQueue` integrated with unified `JobQueue` and `wordRules` preflight.

## 21. Recommended new features
- Batch preflight modal (script/keys/cost/word-rules) before `Run autonomous`.
- Trash recovery drawer inside `PROJECTS`.
- Project templates (Film, Microdrama, Commercial, Documentary, Nodes Graph).

## 22. Detailed implementation requirements
- Raise `.slice(0, 8)` cap in `App.tsx:3358,3399` to `>=50` (and separate `MRU` display limit from index size).
- Resolve `fs.realpathSync` (with safe fallback on ENOENT) on both `folderPath` and `protectedPaths` in `electron/trash-guard.js:31-42`.
- Refactor `handleCreateNewProject` (`App.tsx:3744-3799`) to write an explicit clean snapshot object directly via `projectService` without relying on `nextPaint`/`waitUntil` flush synchronization.
- Remove dead `src/workspaces/project-hub/NewProjectModal.tsx`.
- Debounce/cache `statProjectSummary` reads per `path + mtime` in `ProjectsTableView.tsx:120-137`.
- Add project UUID check alongside `samePath` in `autonomousProject.ts:122-124`.

## 23. Migration and compatibility considerations
- Keep reading legacy `localStorage` `recent_projects_v1` array and existing `<userData>` mirror; backfill UUID/summary lazily on first scan.
- Keep `ProjectsTableView` props and `autonomousControl` contract compatible with `SERIES` (`SeasonRunStep`).

## 24. Testing requirements
- Unit tests: `trash-guard.js` with symlink/junction pointing to protected directory and drive root; `createProjectSnapshot` isolation when another project is open; `recentProjectsStore` with 60 entries; `autonomousProject.ts` path mismatch abort & word-rule hold/resume/stop.
- Integration: rename/duplicate/delete on closed & open projects, failed rename leaving lists consistent.

## 25. Acceptance criteria
- Recent/index cap supports `>=50` projects end-to-end across `PROJECTS`, `DASHBOARD`, and `DISTRIBUTION`.
- `trash-guard.js` resolves symlinks and refuses protected targets.
- `handleCreateNewProject` writes a clean snapshot with zero `waitUntil` hacks and never leaks prior project state.
- `src/workspaces/project-hub/NewProjectModal.tsx` is deleted; autonomous queue handles hold/stop/skip/retry cleanly with no silent hangs.

## 26. Implementation priority
- **P1 (Effort: M)** — Core fixes under `PKG-02` (`trash-guard` realpath), `PKG-14` (`recentProjects` cap + snapshot creation + delete dead modal), and `PKG-18` (cached summary scan + Distribution visibility).
