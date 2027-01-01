# REQUESTS — Artist Change Requests & Printable Report

> Registry: `F-089` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Unified Review & QC Hub

## 1. Current purpose
Displays change requests issued on the Director Review page as per-shot artist tasks with status filters (`open`, `in_progress`, `done`), missing-asset indicators, JSON export, and printable HTML/PDF report export.

## 2. Entry points & routes
Built-in sidebar workspace `REQUESTS` under group `REVIEW` (`Std`/`Pro` modes, role-gated), hosted by `src/workspaces/RequestsWorkspace.tsx` (144L).

## 3. Feature inventory & registry IDs
- `F-089` (`REQUESTS`): Status filter chips with task counts, per-shot task status dropdowns, missing-asset badges, JSON export, printable HTML report, and `requests_*` MCP tools.

## 4. Current status & completeness
Fully implemented. Clean, concise UI using `app-page-scroll` and shared `reviewLogic.ts` reducers. Gaps: printable HTML report omits task statuses, missing assets, and annotation previews; `useMemo` suppresses `react-hooks/exhaustive-deps`.

## 5. User flows & operator experience
Filter tasks by status chip, inspect request details (`Level`, `Place`, `Evidence`, `Effect`, `Fix`), see which shots miss `image`/`sketch`/`video`, update task status dropdowns, or export JSON / print HTML report.

## 6. Architecture & file map
- UI: `src/workspaces/RequestsWorkspace.tsx` (144L), `src/workspaces/requestsFilter.ts`.
- Shared logic: `src/services/reviewLogic.ts` (298L — `summarizeRequests`, `missingShotAssets`, `buildRequestsExport`, `buildRequestsReportHtml`, `setShotTaskStatus`).
- MCP: `REQUESTS_TOOL_MODULE` inside `src/mcp/modules/reviewTools.ts:305+`.

## 7. State, persistence & storage
Reads/writes `reviewData` (`changeRequests`, `shotTasks`) and reads `shotPrompts` + `storyBible.title` through props. Exports download locally (`director-requests-<timestamp>.json`) or open `printHtml(html)` (`RequestsWorkspace.tsx:44-58`).

## 8. IPC, backend & filesystem boundaries
Pure renderer component; uses browser `Blob` download and `printHtml` helper (`src/utils/helpers.ts`). No dedicated Electron IPC file.

## 9. AI models, routing & spend guards
None. All filtering, counting, and report generation are deterministic local transforms.

## 10. MCP tools & automation surface
Exposed via `REQUESTS_TOOL_MODULE` (`requests_*` prefix) inside `src/mcp/modules/reviewTools.ts:305+`, sharing `reviewLogic.ts` so UI and agents mutate tasks identically.

## 11. Dependencies & cross-module coupling
Tightly shares `src/services/reviewLogic.ts` with `REVIEW`. `buildRequestsReportHtml` (`reviewLogic.ts:263-298`) relies on `escapeHtml` and `requestDetailRows` from the same module.

## 12. Overlap, duplication & consolidation targets
`REQUESTS` and `REVIEW` form two views over the same `ReviewData` entity and already share `reviewLogic.ts` and `reviewTools.ts`; keep them unified under the Review & QC Hub.

## 13. Verified bugs & defects
1. **Incomplete printable HTML report:** `src/services/reviewLogic.ts:263-298` (`buildRequestsReportHtml`) renders `type`, `targetName`, `action`, `note`, `requestDetailRows`, and `affectedShots`, but omits per-shot `tasks` statuses, `missingShotAssets(shot)` warnings, and `shotAnnotations` markup previews (all of which appear or belong in the artist handoff).
2. **Suppressed `exhaustive-deps` warning:** `src/workspaces/RequestsWorkspace.tsx:24-28` passes `{ ...reviewData, changeRequests, shotTasks }` into `summarizeRequests` while disabling `react-hooks/exhaustive-deps` and omitting `reviewData` from the dependency array.

## 14. Security, privacy & safety risks
`buildRequestsReportHtml` (`reviewLogic.ts:251-252,268-272`) properly escapes all user-controlled fields via `escapeHtml`. If annotation images are embedded later, validate MIME/data-URL prefixes strictly to prevent HTML injection.

## 15. Performance & scalability risks
Small DOM footprint; memoized filtering and counting (`RequestsWorkspace.tsx:31-38`). Embedding large annotation PNGs into printable HTML could increase print-dialog memory; render thumbnail previews when added.

## 16. UX, accessibility & design-token compliance
Properly wrapped in `app-page-scroll` (`RequestsWorkspace.tsx:61`), uses `ActionBar` and `EmptyState` calm components, `role="group"` / `aria-pressed` filter chips (`:71-82`). Note: task status `<select>` (`:124-130`) lacks an explicit `aria-label` tying it to the shot number.

## 17. Error handling, resilience & observability
Empty states distinguish "No requests yet" from "No tasks with this status" (`:86-91`). `URL.revokeObjectURL` cleans up after JSON export (`:52`).

## 18. Testing & verification coverage
Shared reducer coverage exists via `src/mcp/modules/reviewTools.test.ts`. Add targeted unit tests for `buildRequestsReportHtml` covering escaped HTML, task statuses, missing assets, and annotation previews.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_REQUESTS.md`. Update when the printable report gains task statuses, missing assets, and annotation thumbnails.

## 20. Data migration & compatibility
No schema change required; enriching `buildRequestsReportHtml` only adds optional arguments (`shotPrompts`, `shotAnnotations`) with safe defaults for existing callers.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Small polish pass to make the printable report complete for artist handoffs, clean up `useMemo` deps, and label task selects for accessibility.

## 22. Target architecture & shared-system reuse
Pass `shotPrompts` and `reviewData.shotAnnotations` (or pre-enriched summary rows) directly into `buildRequestsReportHtml` from `RequestsWorkspace.tsx:56` so JSON export, screen UI, and HTML PDF show identical task/asset/markup facts.

## 23. Concrete implementation changes
1. Extend `buildRequestsReportHtml` (`src/services/reviewLogic.ts:263-298`) to render per-shot task status badges, `missingShotAssets` indicators, and safe thumbnail `<img>` previews of matching `shotAnnotations`.
2. Clean up `useMemo` at `src/workspaces/RequestsWorkspace.tsx:24-28` by passing `{ changeRequests, shotTasks }` (or proper `reviewData` deps) without disabling `react-hooks/exhaustive-deps`.
3. Add `aria-label={`Status for shot ${task.shotNumber}`}` on `<select>` at `RequestsWorkspace.tsx:124`.

## 24. Acceptance criteria & verification gate
Unit tests verify `buildRequestsReportHtml` escapes HTML, displays each shot's task status, lists missing assets, and renders safe annotation thumbnails when supplied. Zero `exhaustive-deps` disable comments remain in `RequestsWorkspace.tsx`.

## 25. Dependencies, risks & rollout notes
Coordinate thumbnail URL handling with `REVIEW` if annotations migrate to project disk paths. Very low risk.

## 26. Implementation priority
**P2** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Clean, quick improvement to artist handoff completeness.
