# SHOT_MANAGER — Shot & Take Manager

<!-- Fully implemented (F-036) | IMPROVE | P2 | Storyboard & Take System | Unique archived*/notes UI, blocked multi-download loop & shotNumber overwrite in Markdown export -->

## 1. Current purpose
Provides a dedicated, cross-shot take management view for inspecting, searching, reordering, selecting, archiving/restoring, annotating (`shotManagerNote` / `shotManagerCaption`), and exporting picture, video, and voice takes across every shot in the project.

## 2. Entry points and ownership
- **Sidebar route**: `SHOT_MANAGER` in `src/App.tsx:10082-10083` → `ShotTakeManagerWorkspace` (`shotPrompts`, `setShotPrompts`).
- **Owner**: `src/workspaces/ShotTakeManagerWorkspace.tsx` + `src/takeManager/`.

## 3. Core workflows and user journeys
- Browse shots with plain search (`ShotTakeManagerWorkspace.tsx:706-718`), “only multi-take” toggle, and `Ctrl+Shift+F` richer search overlay (`L695-704`).
- Reorder, select active take, archive, or restore takes across `imageVersions`, `videoVersions`, and `voiceoverVersions` (`takeManagerService.ts`).
- Edit **unique** per-shot `shotManagerCaption` (`L296-298`) and `shotManagerNote` (`L317-319`), and inspect/filter `archivedImageVersions` / `archivedVideoVersions` / `archivedVoiceoverVersions` (`L35-57`).
- Open `ExportDialog` (`L601-630`): download selected image/video/audio files, generate `shot-export-report.md`, or copy shot order to clipboard.

## 4. Source files and code footprint
- `src/workspaces/ShotTakeManagerWorkspace.tsx` (820 L; `Measure-Object -Line` reports 759 non-blank lines) — shot cards, archive strips, notes UI, search overlay, `ExportDialog`.
- `src/takeManager/takeManagerService.ts` (163 L) — pure `archiveTake`, `restoreTake`, `reorderTakes`, `selectTake`, `takeCount`.
- `src/takeManager/shotManagerExport.ts` (187 L) — `planShotExport`, `buildExportMarkdownReport`, `buildShotOrderClipboardText`.
- `src/takeManager/shotManagerSearch.ts` (64 L) — overlay search filtering.

## 5. State, persistence, and storage model
- Mutates `shotPrompts` directly through `setShotPrompts` (persisted by `App.tsx` / `projectService.ts` inside `project.json`).
- Note `updateShot` (`ShotTakeManagerWorkspace.tsx:680-688`) prefers `target.shotId` and falls back to object-reference `indexOf` — safe against duplicate `shot` numbers when `shotId` exists.
- `fieldGuide.ts` classifies `archivedImageVersions`, `archivedVideoVersions`, `archivedVoiceoverVersions` as `skipped('media')` and `shotManagerNote` / `shotManagerCaption` as `skipped('set-in-app')`.

## 6. Data contracts and schemas
- Reads/writes `ShotPrompt` fields:
  - Live: `imageVersions`, `videoVersions`, `voiceoverVersions`, `selectedVersionIndex`, `selectedVideoIndex`, `selectedVoiceoverIndex`.
  - Archived (unique UI here): `archivedImageVersions`, `archivedVideoVersions`, `archivedVoiceoverVersions`.
  - Annotations (unique UI here): `shotManagerNote`, `shotManagerCaption`.
- Export plan (`shotManagerExport.ts`): `ShotExportPlanItem` keyed downstream by `String(item.shotNumber)` (`L140,143,158`).

## 7. Cross-module dependencies and integrations
- Shared `ActionBar` (`src/components/calm/CalmParts`).
- Operates on the same `shotPrompts` array mutated by `ProjectHubWorkspace`, `ScriptFlow`, and `SCRIPT_GEN_WIZARD` import.
- No direct AI provider or Electron IPC calls; uses DOM `<a download>` triggers and `navigator.clipboard.writeText`.

## 8. AI, prompt, and model usage
- None (100% deterministic local take management and export).

## 9. IPC, Electron, and external boundaries
- Uses browser `<a download>` (`triggerDownload`, `ShotTakeManagerWorkspace.tsx:582-589`) instead of Electron folder export IPC (`showOpenDialog` / atomic file write / ZIP packager).
- Because Chromium/Electron blocks rapid repeated `<a download>` clicks from a synchronous loop, multi-file export drops files!

## 10. Feature registry alignment
- **`F-036`** (*Shot & Take Manager (Archive, Notes, Reorder)*): `Fully implemented / IMPROVE / P2`. Evidence: `ShotTakeManagerWorkspace.tsx:612,699`; `src/takeManager/shotManagerExport.ts:138-140`.

## 11. Current implementation status
- **Fully implemented** — clean, tested take archiving/notes UI unique in the app; export pipeline has two concrete bugs (blocked download loop and `shotNumber` collision overwrite).

## 12. Verified strengths and reusable assets
- **Unique capability**: the only workspace exposing `archivedImageVersions`/`archivedVideoVersions`/`archivedVoiceoverVersions` and `shotManagerNote`/`shotManagerCaption` editing/filtering (`L35-57,275,296-319`).
- Pure, thoroughly unit-tested `src/takeManager/*` services (`takeManagerService.test.ts` 300 L, `shotManagerExport.test.ts` 171 L, `shotManagerSearch.test.ts` 120 L).
- `Ctrl+Shift+F` search overlay + `shotId`-aware `updateShot` (`L680-688`).

## 13. Bugs, broken paths, and silent failures
- **Multi-download loop blocked (`ShotTakeManagerWorkspace.tsx:611-613`)**: `runExport()` fires `triggerDownload(item.sourceUrl, item.exportFileName)` synchronously in a `for (const item of planItems)` loop (plus `downloadText` for the report at `L616`). Chromium/Electron throttles or blocks concurrent automatic downloads after the first 1–2 files, yet `L618` falsely reports `Downloaded ${planItems.length} files`!
- **`shotNumber` overwrite in Markdown export (`src/takeManager/shotManagerExport.ts:140-144,158`)**: `byShotAndKind` uses `const key = String(item.shotNumber)` (and `shot.shot` at `L158`) instead of `shotId` or unique row index. When two shots share the same `shot` number (e.g., appended duplicates or renumbered scenes), the second overwrites the first's exported filenames in `shot-export-report.md`!
- **Cross-origin `<a download>` ignored**: if `item.sourceUrl` is a remote `https:` URL (not same-origin/`blob:`/`file:`), browsers ignore `download` filename and open or download with the server's name.
- **No `useEffect` cleanup for `URL.revokeObjectURL` timeout** (`L596`), minor leak on abrupt close.

## 14. Security, privacy, and URL/input validation
- `escapeMarkdownCell` (`shotManagerExport.ts:121`) escapes `|` pipes only; newlines inside `shotDisplayLabel` break Markdown table rows.
- Validate `item.sourceUrl` scheme before triggering download anchors.

## 15. Cost, spend-guard, and quota exposure
- Zero AI spend. Exporting large batches of high-bitrate video takes to a zip in memory would need streaming on desktop.

## 16. Performance, memory, and scalability issues
- Rendering all shot cards and their media previews at once can become sluggish on 200+ shot feature films with many takes (no virtualization).
- `filtered` recomputes `takeCount` across all shots per keystroke (`L706-718`).

## 17. Duplication and architectural overlap
- Overlaps take selection in `ProjectHub` Shot Cards/Storyboard, though **`archived*`**, **`shotManagerNote`**, and **`shotManagerCaption`** exist *only* here!
- `ExportDialog` duplicates file export UX instead of reusing Electron folder-picker + `fs` write IPC (like `ScriptGenerator` package export).

## 18. Missing capabilities and UX/accessibility gaps
- No desktop “Export to folder…” or `.zip` bundle option.
- No bulk archive/restore across selected shots, no keyboard navigation between takes, no take comparison side-by-side.
- `shotManagerNote` / `shotManagerCaption` are invisible on `ProjectHub` shot cards unless users visit Shot Manager.

## 19. Testing and verification coverage
- Strong pure unit tests: `takeManagerService.test.ts` (300 L), `shotManagerExport.test.ts` (171 L), `shotManagerSearch.test.ts` (120 L).
- Missing: test covering duplicate `shot.shot` numbers in `buildExportMarkdownReport` and live Electron test verifying multi-file export actually writes all N files.

## 20. Target-state design and ownership
- Keep Shot Manager as the canonical take-archive, notes, and batch-export surface (and surface note/archive badge counts inside `ProjectHub` Shot Cards).
- Replace synchronous `<a download>` loop with Electron IPC folder export (with progress + error report per file) or browser ZIP/sequential download fallback.
- Key `buildExportMarkdownReport` by `shotId ?? `${shot.shot}-${index}`` instead of `String(item.shotNumber)`.

## 21. Consolidation and integration actions
- Reuse `shotManagerExport` inside `ExportWorkspace` / `ProjectHub` as a “Shot Assets & Report” export preset instead of maintaining separate download loops.

## 22. Migration and backward compatibility
- Preserve all `archived*`, `shotManagerNote`, and `shotManagerCaption` field names in `ShotPrompt` (no migration needed).
- Retain existing `shot-export-report.md` table columns while preventing row collision.

## 23. Open questions and owner decisions
- Should `shotManagerNote` / `shotManagerCaption` stay local to Shot Manager or appear on `ProjectHub` Shot Cards and `5_Shots.md`?
- Prefer folder export IPC over `.zip` for large video take sets?

## 24. Risks and edge cases
- Triggering `runExport()` on a 50-shot project with 3 takes each currently fires 151 simultaneous browser downloads — silently dropping most while reporting success.
- Duplicate `shot` numbers break both `shot-export-report.md` mapping and `ProjectHub` merge matching.

## 25. Acceptance criteria and proof required
- Extend `shotManagerExport.test.ts` with two shots sharing `shot: 1` (distinct `shotId`s) and verify both rows keep distinct filenames in Markdown.
- Export 10 takes in Electron and confirm all 10 files exist on disk (no silent browser drop), with accurate success/failure counts.

## 26. Implementation priority
- **P2** — aligns with `F-036` (`IMPROVE`). Small, surgical fixes: key Markdown report by `shotId`, escape newlines, and route batch export through Electron folder write IPC.
