# SCRIPT_GEN_RUNS — Script Generator Runs

<!-- Fully implemented (F-029) | IMPROVE | P1 | Script Generator Platform | Run history, search, lineage & durable project receipt -->

## 1. Current purpose
Lists, searches, filters, creates, duplicates, opens, and deletes Script Generator film runs. Each run encapsulates one end-to-end film package (Steps 0–7) from initial topic or natural-language description through project import.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_GEN_RUNS` in `src/App.tsx:10457`, rendering `ScriptGeneratorRunsWorkspace` with `onOpenWizard={() => setActiveWorkspace('SCRIPT_GEN_WIZARD')}`.
- **Active-run pointer**: `src/workspaces/script-generator/currentRun.ts` (`setCurrentRunId` / `useCurrentRunId`).
- **Owner**: Script Generator module (`src/workspaces/script-generator/` + `src/scriptgen/`).

## 3. Core workflows and user journeys
- Create a blank run from topic, niche, approval mode (`step-by-step` / `run-all`), and research mode (`full` / `light` / `none`) (`RunsWorkspace.tsx:39-47`).
- Create a run from free-text film description via AI interpretation (`startFromDescription`, `RunsWorkspace.tsx:49-66`).
- Filter runs by search string, niche, and `RunState` (`RunsWorkspace.tsx:34-37`, `runList.ts:80-86`).
- Open a run in Wizard (`open`), deep-duplicate a run (`copy`), or delete with confirmation (`remove`) (`RunsWorkspace.tsx:68-78`).

## 4. Source files and code footprint
- `src/workspaces/script-generator/RunsWorkspace.tsx` (178 L) — table, creation card, filters, row actions.
- `src/workspaces/script-generator/currentRun.ts` (22 L) — shared active-run ID state.
- `src/workspaces/script-generator/useLibrary.ts` (63 L) — singleton store hook + listener bus.
- `src/scriptgen/runList.ts` — `filterRuns`, `importedText`, `duplicateRun`, `runState`, `stepReached`.
- `src/scriptgen/describeFilm.ts` (186 L) — AI film-description parser (`askDescription`, `runFromDescription`).
- `src/scriptgen/store.ts` (87 L) — generic CRUD repos over `StoreBackend`.

## 5. State, persistence, and storage model
- Backed by `getScriptGenStore()` (`useLibrary.ts:12-21`): IndexedDB `ai-video-script-generator` v3 wrapped in `withKeyedCopy('script-generator', ...)` (`src/services/diskCopyApp.ts:54`) with silent fallback to `createMemoryBackend()` when `indexedDB` throws or is absent.
- `notifyLibraryChanged()` broadcasts reloads to all mounted Script Generator pages.
- Run creation (`RunsWorkspace.tsx:42,57`) writes immediately to `runs` store; `currentRunId` is ephemeral pointer state.

## 6. Data contracts and schemas
- `Run` (`src/scriptgen/types.ts`) stores `brief`, `defaulted`, `snapshots`, `research`, `bible`, `script`, `shots`, `extras`, `approved`, `projectImport`, `researchMode`, `approvalMode`, `createdAt`, `updatedAt`.
- `projectImport` stores human-readable `projectName` (`runList.ts:76`), lacking a stable project path/ID receipt.
- `duplicateRun` (`runList.ts:91-101`) deep-clones via `JSON.parse(JSON.stringify(run))`, generates a new ID, strips step `7` from `approved`, and resets `projectImport: null`.

## 7. Cross-module dependencies and integrations
- Consumes `src/services/pipelineTextService.ts` (`getPipelineTextAvailability`) for description-start button gating.
- Dynamically imports `src/services/scriptWriterAsk.ts` (`askStructuredJson`) in `startFromDescription` (`RunsWorkspace.tsx:54`).
- Calls `contextForRun` (`src/scriptgen/checker/index.ts`) per visible row to compute check badges (`RunsWorkspace.tsx:36`).
- Uses `confirmAction` / `notify` (`src/services/appDialogs.ts`) and shared calm components (`ActionBar`, `StatusLine`).

## 8. AI, prompt, and model usage
- Single AI entry: `startFromDescription` → `askDescription(askStructuredJson, ...)` (`RunsWorkspace.tsx:54-56`).
- Uses `scriptWriterAsk` (pipeline-routed text model); disabled when `!textModel.available`.
- Blank creation, filtering, duplication, and deletion require zero AI calls.

## 9. IPC, Electron, and external boundaries
- Renderer-side persistence writes to IndexedDB and triggers `window.electron.storeCopy` via `withKeyedCopy` (`diskCopyApp.ts:10-21`) when running in Electron.
- No direct network calls or child processes inside `RunsWorkspace.tsx`.

## 10. Feature registry alignment
- **`F-029`** (*Script Generator Runs, Wizard & Library*): registry marks `Fully implemented / IMPROVE / P1` across `src/scriptgen/*` and `src/workspaces/script-generator/*`.
- Note: `SCRIPT_GEN_RUNS` itself has no separate registry ID beyond `F-029`.

## 11. Current implementation status
- **Partially implemented** for production durability (core CRUD works; indexing, lineage, and project-receipt linking are weak).

## 12. Verified strengths and reusable assets
- `duplicateRun` (`runList.ts:91-101`) cleanly clears step `7` approval and `projectImport` so copies never claim an old import succeeded.
- `confirmAction` protects destructive deletion (`RunsWorkspace.tsx:76`).
- Pure `filterRuns`, `runCheck`, and `askDescription` logic run directly under Node test runner.

## 13. Bugs, broken paths, and silent failures
- **Ambiguous import receipt**: `importedText` (`runList.ts:76`) only displays `run.projectImport.projectName`, breaking after project rename or duplicate film titles.
- **Full-table read on single `get`**: `makeRepo.get` (`src/scriptgen/store.ts:45`) calls `backend.getAll(collection)` and scans linearly for one ID.
- **Silent memory fallback**: `useLibrary.ts:15-17` swallows IDB creation errors and swaps to ephemeral `createMemoryBackend()` with no persistent warning banner on Runs.

## 14. Security, privacy, and URL/input validation
- Free-text film descriptions (`RunsWorkspace.tsx:95-99`) may carry confidential story IP; sent to the configured text model with no explicit local-only vs model-bound disclosure badge beyond the button tooltip.
- `duplicateRun` uses `JSON.parse(JSON.stringify(run))`, stripping `undefined` fields without explicit schema validation.

## 15. Cost, spend-guard, and quota exposure
- `startFromDescription` invokes `scriptWriterAsk` directly on button click with no `PriceLine` estimate shown inline.
- Blank start and list operations incur zero spend.

## 16. Performance, memory, and scalability issues
- `useLibrary()` loads *every* collection (`niches`, `structures`, `styles`, `extras`, `music`, `runs`, `settings`) in `Promise.all` (`useLibrary.ts:50`) even when opening Runs alone.
- `checks` memo (`RunsWorkspace.tsx:36`) runs `runCheck` over every filtered run on every render where `library` or filters change.
- Full-run `JSON.parse(JSON.stringify(run))` cloning scales poorly for long-series runs with large `shots`/`research` payloads.

## 17. Duplication and architectural overlap
- Shares `useLibrary()` hydration and run creation helpers with `TopicsWorkspace.tsx` (`runsFromTopic`).
- Overlaps conceptually with `ProjectHub` project list and `ScriptFlow` drafts (`CON-11`), without unified script-document ownership.

## 18. Missing capabilities and UX/accessibility gaps
- No lineage link (`copiedFromRunId`) connecting duplicated runs back to their source or `backupBeforeRedo` copies.
- No durability badge indicating IndexedDB vs disk-copy vs volatile memory fallback.
- No bulk delete/archive, sorting selector, or AI draft-diff summary between duplicate runs.

## 19. Testing and verification coverage
- Covered by unit tests under `src/scriptgen/` (e.g., `runcopy.test.ts`, `runList.test.ts`, `describeFilm.test.ts`); `93` total test files exist across the seven audited module folders.
- No live check confirming Runs UX under IDB failure/memory fallback or duplicate film titles.

## 20. Target-state design and ownership
- Separate lightweight `runSummaries` index (ID, name, niche, step, check counts, receipt, updatedAt) from full `Run` payload loading.
- Persist structured `projectImportReceipt: { projectPath, projectId?, importedAt, revisionHash }` alongside legacy `projectName`.
- Surface a clear durability status indicator (IDB + Disk Copy vs Memory Only).

## 21. Consolidation and integration actions
- Coordinate with **`CON-11`** (Script Platform): expose Script Generator runs as one structured authoring mode alongside Quick (`SCRIPTFLOW`) and Auteur (`AUTEUR_SCRIPT_STUDIO`) under a unified import/receipt contract.

## 22. Migration and backward compatibility
- Keep existing `Run` IDs and `projectImport.projectName`.
- Mark legacy receipts without `projectPath`/`projectId` as “Unconfirmed destination” until matched or re-imported.

## 23. Open questions and owner decisions
- Should `backupBeforeRedo` copies be grouped/collapsed under their parent run in the Runs table?
- Should deleting a run offer an option to trash only the run vs also detach any linked project reference?

## 24. Risks and edge cases
- Opening Runs while `diskCopy` restores missing IDB data could race if a user starts a new run before restoration finishes.
- Calling `store.runs.get(id)` repeatedly during MCP/batch operations magnifies the `getAll` scan cost.

## 25. Acceptance criteria and proof required
- Extend `src/scriptgen/runcopy.test.ts` and `src/scriptgen/runList.test.ts` for duplicate lineage, project rename, identical film titles, and failed IDB persistence fallback.
- Pass when: `store.runs.get(id)` uses keyed IDB lookup instead of `getAll`, copied runs never inherit step 7 approval, and memory fallback renders a visible warning.

## 26. Implementation priority
- **P1** — aligns with `F-029` (IMPROVE). Quick wins: keyed `get(id)`, memory-fallback warning badge, structured import receipt, and lineage ID.
