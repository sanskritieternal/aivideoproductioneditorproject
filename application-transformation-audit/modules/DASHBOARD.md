# Module Audit: `DASHBOARD` — Classic & Vivid Rail Home Dashboard

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented · IMPROVE · P2**

## 1. Current purpose
Landing overview workspace helping creators resume the active project, inspect recent projects, check provider/local-agent readiness, view shot progress by scene, and monitor recent or running jobs (`src/workspaces/DashboardWorkspace.tsx:1-422`).

## 2. Current architecture
- `DashboardWorkspace.tsx` (`422L`) hosts shared hooks (`useConnectedProviders`, `useTaskCenter`, `useSyncExternalStore` on `exportStore`, local-agent probe effect) and switches render layout via `useDesignLayout()` (`L142, L279`).
- Classic layout renders inside `.ws-page` (`L299-419`) using `ActionBar`, `ToolGroup`, `EmptyState`, and `SceneProgressCard`.
- Rail layout delegates to `VividHome.tsx` (`270L`), passing pre-rendered JSX blocks (`recentProjects`, `providers`, `scenes`) plus job-history dial/week charts (`src/services/jobHistory.ts`, `74L`; `src/services/homeSummary.ts`, `60L`).
- `dashboardCounts.ts` (`24L`) enforces `RECENT_PROJECT_LIMIT = 6` and formats `countLabel` (`"6 of 8"` when open project or cap hides entries).

## 3. Existing functionality
- Open folder / New project actions (`L301-310`), 4 stat tiles (recent count, shots filmed, active jobs + `autonomousRun`, providers connected; `L312-331`).
- Active project progress meters (Setup, Production, Delivery) via `calculateProjectProgress` (`L154-160, L333-364`).
- `SceneProgressCard` grouped by scene when `shotPrompts.length > 0` (`L366-370`).
- Recent project cards with inline two-step delete (`Remove from list` vs `Delete files too`) and inline error capture (`L174-243`).
- `VividHome` adds 24-hour job clock SVG `Dial`, `Waiting for you` actionable queue, `Film progress` steps, and 7-day bar chart (`VividHome.tsx:66-267`).

## 4. Implementation status
- **Partially implemented** — `F-006` (*Classic & Vivid Rail Home Dashboard*, **IMPROVE**, **P2**, target: *Studio Home*).

## 5. User workflows
- Cold launch → check provider & local-agent status → resume open project (`onOpenWorkspace('PROJECT')`) or open a recent project card.
- Delete a stale recent project from the card list (either unlink or trash folder to `DeletedProjects`).
- In Vivid rail mode, resolve blocked items directly from `Waiting for you` (Settings, Retry task, or target workspace).

## 6. Technical dependencies
- React `18.2`, `useDesignLayout` (`src/services/designStyle.ts`), `calculateProjectProgress` (`src/services/projectProgress.ts`), `useTaskCenter`, `exportStore`, `KEY_CARDS` (`src/services/providerKeyCards.ts`, `100L`), `localAgentsService`, `jobHistory`, `homeSummary`, `SceneProgressCard`.

## 7. Data dependencies
- `localStorage`: checks presence of each `KEY_CARDS` storage key (`L108-110`) and receives `recentProjects` (capped at 8 in `App.tsx:3358,3399`).
- In-memory props from `App.tsx:9977-9995`: `shotPrompts`, `references`, `timelineClipCount`, `autonomousRun`, `apiKeyReady`.
- Electron IPC (optional): `listLocalAgents()` (`L147-152`) and `onDeleteProject`.

## 8. Integration points
- Mounted in `App.tsx:9977-9995`.
- Navigates to `PROJECTS` (`New project`), `PROJECT` (`Resume` / `SceneProgressCard`), `Settings`, and arbitrary workspaces from `VividHome` waiting items (`VividHome.tsx:117-121`).
- Shares `onDeleteProject` handler with `ProjectsTableView` (`App.tsx:3368`).

## 9. Existing limitations
- `PROVIDER_CHECKS` (`DashboardWorkspace.tsx:46-52`) hardcodes only 5 keys (Gemini, Replicate, ElevenLabs, Fal, Runway), whereas the stat tile (`L326`) counts `KEY_CARDS.length + localAgents.length` — numbers mismatch visibly.
- `VividHome` branch (`L279-297`) omits `autonomousRun` and `recentCountLabel` (both computed at `L131, L166`), hiding live autonomous run status and `"6 of 8"` reconciliation in rail layout.
- Key check (`L108-110`) tests only non-empty `localStorage` string presence; cannot detect revoked keys, exhausted quota, or failed probes.
- Classic `Recent activity` rows (`L395-408`) are non-interactive — clicking a task cannot open its owning project or retry.

## 10. Missing functionality
- Last-verified probe timestamp, scope, and age for provider health (read-only cache shared with Settings).
- Locally derived "next blocked step" recommendation linking straight to the owning phase/project.
- Privacy toggle to mask project titles and folder paths on presentation/stream screens.
- Keyboard resume shortcut and deep-linking from failed tasks to `ERROR_LOG` or owning project.

## 11. UI/UX problems
- Dual diverging layouts (`DashboardWorkspace` classic vs `VividHome` rail) create feature drift (`autonomousRun`, `recentCountLabel`, `Recent activity` vs `Dial`).
- Hardcoded 5-row provider list implies only 5 providers exist even when other configured `KEY_CARDS` increment the top counter.
- `providersBody` wraps all rows in one giant `<button>` (`L248`), hindering per-provider keyboard focus, status screen-reader semantics, and targeted Settings deep links.

## 12. Performance concerns
- `VividHome` `useNow` ticks every 30s (`VividHome.tsx:92-98`), re-rendering the full dashboard and SVG dial continuously when idle.
- `useConnectedProviders` scans all `KEY_CARDS` in `localStorage` synchronously on every window `focus` event (`L115`), adding minor churn when switching apps.

## 13. Security concerns
- Displays raw folder basenames/titles in cards with no presentation-mode redaction.
- Reads raw `localStorage.getItem(card.storageKey)` (`L109`) only to check truthiness, touching secret-proxy entries unnecessarily when a boolean capability summary would suffice.

## 14. Reliability concerns
- Untested or recently failed keys display green `"Connected"` (`L263-264`), misleading users before paid runs.
- `listLocalAgents()` silently swallows errors (`.catch(() => undefined)`, `L150`), making IPC failures indistinguishable from "no agents installed".
- `autonomousRun` waiting state is invisible in rail mode (`VividHome.tsx` never receives it).

## 15. Architectural weaknesses
- `DashboardWorkspace` mixes data fetching, layout branching, card rendering, and inline delete confirmation state (`confirmingDelete`, `deleting`, `deleteError`) in one component instead of sharing a read-only `StudioHomeModel`.
- Static `PROVIDER_CHECKS` duplicates `KEY_CARDS` metadata.

## 16. Duplicate or overlapping functionality
- Recent-project card rendering and delete confirmation duplicate `ProjectsTableView.tsx:194-212, 463-502`.
- Provider presence polling overlaps `ApiKeyModal` / Settings connection status logic.

## 17. Opportunities for consolidation
- Share a single `useProviderStatusSummary()` read-only hook (boolean presence + last probe result/age, never raw keys) with Settings.
- Share `RecentProjectActions` / delete confirmation dialog with `ProjectsTableView`.
- Unify classic and Vivid rail stats into one headless `useDashboardSummary` selector so neither layout drops fields.

## 18. Opportunities for AI automation
- Zero-cost local heuristic "Next best action" banner deriving blocked steps (missing refs, unframed shots, failed clips, stale export) from `projectProgress` and `taskCenter`.

## 19. Opportunities for professional improvement
- Show explicit connection states: `Verified`, `Configured (untested)`, `Failed`, `Quota exhausted`, `Not set` with relative age (`"checked 2h ago"`).
- Add project pin/favorite ordering, thumbnail previews, and clickable task rows that open the owning project/phase.
- Add "Safe to share screen" redaction toggle.

## 20. Proposed future architecture
Headless `useStudioHomeState()` selector reading `ProjectIndexService` (expanded >8 cap), `ProviderStatusCache` (no secret values), `TaskCenter` (with `projectPath`), and `JobHistory`, feeding thin Classic and Vivid Rail presenters sharing identical metric/health/action primitives.

## 21. Recommended new features
- Verified provider badge with age + single-click re-check (never auto-probing on mount).
- Deep-linked task activity rows (open owning project, shot, or Error log).
- Pinned projects row and optional disk/cache usage indicator.

## 22. Detailed implementation requirements
- Pass `autonomousRun` and `recentCountLabel` to `VividHome` (`DashboardWorkspace.tsx:279-297`) and display autonomous state in both layouts.
- Replace `PROVIDER_CHECKS` (`L46-52`) with `KEY_CARDS`-derived summary sorted by configured-first, matching the stat tile denominator (`L326`).
- Split `providersBody` (`L248`) into accessible list rows with explicit per-provider Settings links.
- Read verification metadata (`status`, `checkedAt`, `scope`) from a shared provider health store; never infer `"Connected"` from string presence alone.
- Bind `TaskRecord.projectPath` so clicking a task opens its owning project; preserve `recentProjectsView` consistency (`dashboardCounts.ts:17-24`).

## 23. Migration and compatibility considerations
- Unknown probe age/status for existing installs must render `"Configured (untested)"` without failing or auto-calling paid APIs on launch.
- Preserve `dashboardCounts.test.ts` contract and both Classic and Vivid Rail layouts; no `project.json` schema changes required.

## 24. Testing requirements
- Unit tests: `recentProjectsView` with 0/6/8/50 projects; provider summary mapping covering absent, configured-untested, verified, failed, and managed modes; `VividHome` rendering `autonomousRun: 'waiting'`.
- Integration/UI tests: offline launch, delete missing folder inline error, keyboard navigation through provider rows, dark/light at 1600px and 1024px (`scripts/audit-ui-pages.mjs`).

## 25. Acceptance criteria
- `VividHome` displays `autonomousRun` and `recentCountLabel` matching classic mode.
- Provider health row list denominator equals `KEY_CARDS.length + localAgents.length`.
- Untested keys and recently failed probes never display `"Connected"` / verified green.
- Clicking a task opens its owning project (or surfaces a clear missing-folder message if renamed/moved).

## 26. Implementation priority
- **P2 (Effort: S)** — Quick reliability/UX win under `PKG-18` / `U03`; pairs naturally with raising `recentProjects` cap (`F-007`) and unifying `ProviderStatusCache` (`PKG-10`).
