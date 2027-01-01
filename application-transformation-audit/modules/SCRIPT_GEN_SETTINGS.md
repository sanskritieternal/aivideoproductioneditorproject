# SCRIPT_GEN_SETTINGS — Script Generator Settings & Parity

<!-- Partially implemented (F-031) | IMPROVE | P1 | Script Generator Platform | AI route, old folder import, backup storage & GEN-056 parity -->

## 1. Current purpose
Configures Script Generator execution and durability: choosing App model vs MCP agent (`AiRouteCard`), exporting/restoring full backups and run folders (`StorageCard`), tracking master/check folders (`MasterFolderCard`, `CheckFolderCard`), and performing one-time import of the legacy external generator folder (`Niches`, `Structures`, `Visual_Styles`, `Extras`).

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_GEN_SETTINGS` in `src/App.tsx:10495` → `ScriptGeneratorSettingsWorkspace`.
- **Owner**: Script Generator module (`src/workspaces/script-generator/SettingsWorkspace.tsx`, `SettingsAiStorage.tsx`, `MasterFolderCard.tsx`, `CheckFolderCard.tsx`).

## 3. Core workflows and user journeys
- **AI Route (`AiRouteCard`, `SettingsAiStorage.tsx:13-57`)**: switch `aiRoute` between `'app'` (pipeline text model + “Test the model” button) and `'mcp'` (external agent using `script_generator_*` tools + “Test the MCP bridge” button).
- **Storage (`StorageCard`, `SettingsAiStorage.tsx:60-129`)**: Export everything to JSON, Import a backup with optional `overwrite`, export a single run as package folder (desktop only), toggle `backupBeforeRedo`.
- **Old Generator Folder Import (`SettingsWorkspace.tsx:24-55,80-111`)**: choose folder → preview counts, missing folders, warnings → optional `overwrite` → `applyImportBundle` → append import record (capped at 20, `L44`).
- **Folder Checks**: `MasterFolderCard` (38 L) and `CheckFolderCard` (68 L, `readProjectFolder`) inspect external script/project folders.

## 4. Source files and code footprint
- `src/workspaces/script-generator/SettingsWorkspace.tsx` (135 L) — counts, one-time folder import, import history.
- `src/workspaces/script-generator/SettingsAiStorage.tsx` (129 L) — `AiRouteCard` and `StorageCard`.
- `src/workspaces/script-generator/MasterFolderCard.tsx` (38 L), `CheckFolderCard.tsx` (68 L).
- `src/scriptgen/folderImport.ts` (112 L) — desktop bridge for reading generator & project folders.
- `src/scriptgen/aiRoute.ts` (24 L), `src/scriptgen/backup.ts` (168 L), `src/scriptgen/importers.ts` (414 L).
- Tracker reference: `tracker/SCRIPT_GENERATOR.md:63` (**`GEN-056`**).

## 5. State, persistence, and storage model
- Persists `aiRoute`, `backupBeforeRedo`, `imports[]` (capped at 20), `kitFolder`, etc. inside `settings` store of `ai-video-script-generator` IDB v3 + `diskCopy` (`useLibrary.ts:16`).
- Backups are exported/imported as JSON via Blob download and `<input type="file" accept=".json,application/json">`.
- Read-only guarantee on old generator folder import (`SettingsWorkspace.tsx:82`: “The folder itself is never changed.”).

## 6. Data contracts and schemas
- `AiRoute`: `'app' | 'mcp'` (`src/scriptgen/aiRoute.ts`).
- `Backup` (`src/scriptgen/backup.ts:23,38,67,101,142,156`): includes `niches`, `structures`, `styles`, `extras`, **`music`**, `runs`, `variations`, `channels`, `topics` — though the UI summary string (`SettingsAiStorage.tsx:74`) and Settings count list (`SettingsWorkspace.tsx:71-76`) omit `music`!
- Import log record: `{ at, folder, counts, skipped, warnings }`.

## 7. Cross-module dependencies and integrations
- `SettingsAiStorage.tsx:36` dynamically imports `askStructuredJson` from **`../../services/geminiService`** (bypassing `scriptWriterAsk` used by Runs/Topics/Wizard!).
- Uses `getStudioConnectStatus` / `testStudioConnection` (`src/services/studioConnectService.ts`) for MCP bridge testing.
- Uses `packageFiles` (`src/scriptgen/package.ts`) + `exportPackage` (`packageView.ts`) for exporting a run as a folder.
- Depends on `window.electron` folder bridge (`folderImportAvailable()`, `folderBridge()`).

## 8. AI, prompt, and model usage
- `AiRouteCard` “Test the model” (`SettingsAiStorage.tsx:33-39`) sends a tiny probe via `testModel(askStructuredJson)` (`geminiService`, **not** `scriptWriterAsk` — verify non-Gemini pipeline selections actually work or mismatch!).
- MCP route documents `script_generator_list_runs` and `script_generator_get_run` tools.

## 9. IPC, Electron, and external boundaries
- Desktop-only IPC required for `chooseGeneratorFolder`, `readGeneratorFolder`, `readProjectFolder`, `exportPackage`, and `storeCopy`.
- Browser mode gracefully disables folder import (`SettingsWorkspace.tsx:83-85`) and run-folder export (`SettingsAiStorage.tsx:124`).

## 10. Feature registry alignment
- **`F-031`** (*Script Generator Kit & TS/Python Parity Checker*): `Partially implemented / IMPROVE / P1` — evidence cites `fieldGuide.ts`, `kit.ts`, and `tracker/SCRIPT_GENERATOR.md GEN-056`.

## 11. Current implementation status
- **Partially implemented** — core Settings, backup, AI route switch, and folder import work, but **`GEN-056`** TS/Python checker parity is **On hold** and `SettingsAiStorage.tsx` has a `geminiService` bypass + `music` backup gap.

## 12. Verified strengths and reusable assets
- Safe import preview shows exact counts, missing folders, warnings, and protects edited items unless `overwrite` is explicitly checked.
- `AiRouteCard` gives clear diagnostics for both App model and MCP bridge connectivity.
- `backupBeforeRedo` opt-in protects users from destructive AI brief rewrites.
- `SettingsWorkspace.tsx:44` caps import history at 20 entries so settings never grow unbounded.

## 13. Bugs, broken paths, and silent failures
- **`GEN-056` TS/Python checker parity on hold** (`tracker/SCRIPT_GENERATOR.md:63`): 5 checker parity tests fail on `main` (`01_Makar_Sankranti_Test`, `02_Ekadashi`, `03_Ayurveda_Beyond_Herbs`, `_chapter_test`, `_frame_preview`) complaining `CH-NARRATOR appears in N shots but its sheet is missing: gestureNotes, designNotes`. Cause: tests read real external folders on `D:\AI Video Production Editor Script Generator Main Files\Projects` where uncommitted edits rewrote `5_Shots.md` and `tools/check_project.py` after frozen snapshots were recorded. `GEN-057` also fixed false warnings only in TS (`checker/core.ts`), leaving Python `check_project.py` on `D:` behind.
- **Model-test bypass**: `SettingsAiStorage.tsx:36` imports `askStructuredJson` from `../../services/geminiService` instead of `../../services/scriptWriterAsk`, risking testing the wrong backend or failing when a non-Gemini provider is selected in Settings (`pipelineTextService`).
- **Music count omitted from UI counts & export message**: `backup.ts:38,101,156` backs up and restores `music` properly, but `SettingsWorkspace.tsx:71-76` and `SettingsAiStorage.tsx:74` omit `library.music.length` / `backup.music.length` from displayed counts.
- **Import history log omits `variations` & `music`** (`SettingsWorkspace.tsx:120`).
- **Unbounded file read on backup restore**: `importFile` (`SettingsAiStorage.tsx:79-89`) calls `await file.text()` with no max file-size guard.

## 14. Security, privacy, and URL/input validation
- Backup JSON restore passes user-selected file to `parseBackup`, which should strictly validate IDs/types and reject unsafe URLs in `topic.source` / `research.sources`.
- External folder tests reading `D:\...` tie CI/local tests to machine-local paths outside git.

## 15. Cost, spend-guard, and quota exposure
- “Test the model” fires a live LLM request with no explicit spend-guard check visible in `AiRouteCard` (depends on underlying `geminiService`).
- Folder imports and backup export/restore incur zero AI spend.

## 16. Performance, memory, and scalability issues
- `exportAll` serializes the entire Script Generator IDB database into one in-memory JSON string (`backupText(backup)`), which can spike memory for large run histories.
- `restoreBackup` runs without streaming/progress feedback.

## 17. Duplication and architectural overlap
- Model-test probe overlaps main Settings → Text Model provider test; `SettingsAiStorage.tsx` duplicates `geminiService` import instead of calling `scriptWriterAsk`.
- Old generator folder import overlaps `LibraryWorkspace`’s per-tab `ReimportCard` (`folderReimport.ts`).

## 18. Missing capabilities and UX/accessibility gaps
- No “Clear / Reset Library” or storage byte-usage readout in `StorageCard`.
- No visual indicator of `diskCopy` folder path or last mirror timestamp.
- No warning when `aiRoute === 'mcp'` is active while visiting pages that bypass it (like Topics auto-refill).

## 19. Testing and verification coverage
- `src/scriptgen/aiRoute.test.ts` (40 L), `src/scriptgen/backup.test.ts` (109 L), `src/scriptgen/importers.test.ts` (258 L), `src/scriptgen/folderReimport.test.ts` (138 L).
- **5 parity tests failing on `main` (`GEN-056`)** due to external `D:` repo uncommitted edits.

## 20. Target-state design and ownership
- Switch `AiRouteCard` “Test the model” to `scriptWriterAsk.askStructuredJson` (respecting `pipelineTextService`).
- Replace external `D:` fixtures in unit tests with committed, versioned fixtures inside the repo (or skip live-`D:` parity tests cleanly behind an opt-in env flag).
- Unify parity contract so TS checker is canonical master and Python `check_project.py` is synced from committed snapshots (`GEN-056` / `GEN-057`).

## 21. Consolidation and integration actions
- Coordinate with **`CON-08`** (AI Provider Gateway) so `testModel` probes the exact active provider route with unified failure classification.
- Show `music` counts and `diskCopy` health alongside niches/structures/styles/extras.

## 22. Migration and backward compatibility
- Keep backward compatibility for old backup JSON files missing `music` (treat as empty array).
- Never delete or alter the user's legacy `D:` generator folder.

## 23. Open questions and owner decisions
- **`GEN-056` owner decision**: once uncommitted edits on `D:` are finalized and committed, regenerate frozen Python parity answers and port `GEN-057` (`No factual claim`) to `tools/check_project.py` — or deprecate the Python checker in favor of `src/scriptgen/kit/checkCli.ts`?
- Should `StorageCard` expose the `diskCopy` path and “Restore from disk copy” trigger?

## 24. Risks and edge cases
- Tests depending on a single developer's `D:` drive break CI/clean clones and mask genuine TS checker regressions.
- Importing a huge or corrupted backup JSON with `overwrite: true` could exhaust memory or partially mutate IDB collections if not transactional.

## 25. Acceptance criteria and proof required
- `AiRouteCard` uses `scriptWriterAsk` and succeeds for non-Gemini providers configured in `pipelineTextService`.
- `GEN-056` resolved: all parity tests either pass against committed fixtures or sync cleanly with committed Python checker (`0` failing tests on `main`).
- `StorageCard` explicitly reports `music` counts and enforces a sane file-size limit on backup import.

## 26. Implementation priority
- **P1** — aligns with `F-031` (`GEN-056` parity + `scriptWriterAsk` routing bug + backup `music` verification).
