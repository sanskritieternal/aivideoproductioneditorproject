# Module Audit: `SHELL_APP` — Electron Desktop Shell, App Host & Navigation

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Fully implemented (`F-001`, `F-004`) / Partially implemented (`F-002`, `F-003`, `F-005`) · REFACTOR / IMPROVE · P0–P2**

## 1. Current purpose
Desktop runtime shell, IPC security boundary, global React state/routing host, single-sidebar navigation system, UI mode/role filtering, design styles, and `Ctrl+K` command palette (`electron/main.js:1-1499`, `src/App.tsx:1-11068`, `src/config/workspaceNav.ts:1-262`, `uiModes.ts:1-223`, `commandPalette.ts:1-71`, `singleSidebarModel.ts:1-42`).

## 2. Current architecture
- **Electron main (`electron/main.js`, `1,499L`):** single-instance lock (`L18-21`), global `ipc-sender-guard.js` (`L25`, `17L`), startup-only `diagnostics-log.js` rotation (`L41`, `17L`), `hang-stack.js` (`62L`), `navigation-guard.js` (`20L`), and sandboxed `BrowserWindow` (`sandbox: true`, `nodeIntegration: false`, `contextIsolation: true`, `webSecurity: true`, `L158-167`).
- **Monolithic renderer host (`src/App.tsx`, `11,068L`):** holds 100+ state hooks, autosave, `recentProjects`, MCP registration, billing bootstrap, `renderProjectHub` (`L9794-9900`, 44+ props), `renderWorkspace` (`L8906`), and workspace `switch` (`L9976`).
- **Navigation config (`src/config/*`):** `workspaceNav.ts` (`262L`) defines `BASE_NAV_GROUPS` (`L57-169`), merges Studio Tools (`L175-189`), and resolves visible tree (`resolveWorkspaceNav`, `L214-262`). `uiModes.ts` (`223L`) defines `beginner`/`advanced`/`pro` sets + `filterWorkspacesForRole` (`L199-205`). `singleSidebarModel.ts` (`42L`) drives pinned/folded groups. `commandPalette.ts` (`71L`) provides fuzzy search over sidebar pages + 2 actions (`settings`, `project`).

## 3. Existing functionality
- Hardened Electron window, main-frame-only IPC guard, strict `https:` external URL guard, renderer crash recovery dialog (`electron/main.js:204-210`), quit-save coordinator (`L180-187`).
- Single sidebar with pinned/folded persistence (`sg_pinned_v1`, `sg_folded_v1`, `sg_mini_v1`), 3 UI modes (Simple/Standard/Pro), Director/Artist role gating (`REVIEW`/`REQUESTS`), Studio Tool auto-injection.
- `Ctrl/Cmd+K` palette with fuzzy scoring (`fuzzyScore`, `commandPalette.ts:32-49`), intentionally yielding `Ctrl+K` on `EDIT` (`L67-69`).
- Redirects for `LOCAL_AI` (`App.tsx:911, 2486`, chrome active flag `L10583, 10817`) and startup `OUTFIT` (`L2984-2986`).

## 4. Implementation status
- **Fully implemented** — `F-001` (*Electron Desktop Shell & Sandbox Security*, **KEEP**, **P0**).
- **Partially implemented** — `F-002` (*Main-Process Crash & Diagnostics Logging*, **IMPROVE**, **P0**).
- **Partially implemented** — `F-003` (*App.tsx Central State & Routing Hub*, **REFACTOR**, **P1**).
- **Fully implemented** — `F-004` (*Single Sidebar, UI Modes & Design Styles*, **KEEP**, **P2**).
- **Partially implemented** — `F-005` (*Ctrl+K Command Palette*, **EXPAND**, **P2**).

## 5. User workflows
- Launch desktop app → restore recent/startup project → switch workspaces via single sidebar, breadcrumb prev/next, or `Ctrl+K` palette.
- Switch UI mode (Simple/Standard/Pro), pin frequent pages, fold groups, toggle light/dark/style theme.
- Inspect crash/hang diagnostics in `<userData>/diagnostics.log` after renderer freezes.

## 6. Technical dependencies
- Electron `45.6.1`, React `18.2`, Vite `8.0.10`, `ipc-sender-guard.js`, `navigation-guard.js`, `diagnostics-log.js`, `hang-stack.js`, `page-load-watch.js`, `quitCoordinator.js`, `secure-network-proxy.js`, `studioToolsRegistry.ts`, `pageHues.ts`.

## 7. Data dependencies
- `localStorage`: `ui_mode_v1`, `sg_pinned_v1`, `sg_folded_v1`, `sg_mini_v1`, `recent_projects_v1` (capped at 8 in `App.tsx:3358,3399`).
- `<userData>/diagnostics.log` (single `.1` rollover at 5 MB, `diagnostics-log.js:4-14`).

## 8. Integration points
- Hosts all 64 workspace IDs (57 built-in + 7 Studio Tools), `ProjectHub`, `TeamWorkspace`, `Series` bridge (`App.tsx:9918-9962`), MCP live commands, `TaskCenter`, and global error overlays.
- `electron/main.js` registers all backend IPC modules under `ipc-sender-guard.js`.

## 9. Existing limitations
- **Main-process crash blind spot (`electron/main.js:122-128`):** `uncaughtException` and `unhandledRejection` only call `console.error(...)` — they do **not** call `writeDiagnostics(...)` or exit safely after fatal exceptions!
- **Startup-only log rotation (`electron/main.js:41`):** `rotateIfLarge` runs once at boot, allowing `diagnostics.log` to grow unbounded during long sessions.
- **God-component host (`src/App.tsx:1-11068`):** couples routing, project lifecycle, autosave, collaboration, autonomous queue, MCP wiring, and 44+ prop drill into `ProjectHub` (`L9794-9900`).
- **Residual dead routes/guards:** `OUTFIT` lazy import + switch (`App.tsx:309, 10052`), `SCENE_WALL` guards (`L1309, 3497`), `PROJECT` phase mismatch handling.
- **Narrow Command Palette (`commandPalette.ts:17-27`):** searches only sidebar pages + 2 hardcoded actions (`Settings`, `Open project folder`); cannot jump to projects, shots, characters, assets, presets, or safe commands.
- **Palette shortcut collision:** `Ctrl+K` is disabled on `EDIT` (`commandPalette.ts:67-69`) with no alternate chord (e.g. `Ctrl+P` / `Ctrl+Shift+P`).
- **`pageHues.ts` gaps:** `SCRIPT_GEN_*`, `GUIDE`, `CHANGELOG`, `ERROR_LOG`, `MCP`, and `DESIGN_SYSTEM` omit explicit entries in `PAGE` (`src/config/pageHues.ts:4-14`), relying on group fallback.

## 10. Missing functionality
- Unified `ProjectContext` / Zustand-style store slices with deterministic reset on project close.
- Global search provider feeding `Ctrl+K` (projects, shots, characters, assets, settings sections, actions).
- Mid-session log rotation + secret redaction inside `writeDiagnostics` (`CON-10`).
- Unified route descriptor table asserting parity across sidebar, `uiModes`, `commandPalette`, and MCP navigation (`H02`).

## 11. UI/UX problems
- Pressing `Ctrl+K` on the Edit page splits a clip instead of opening the palette — surprising users with no fallback shortcut hint.
- Deep navigation inside `ProjectHub` phases or open shots is absent from the palette.
- `backgroundThrottling: false` + `disable-renderer-backgrounding` (`electron/main.js:11-13,167`) keeps minimized windows active for renders/MCP but raises idle CPU/battery usage.

## 12. Performance concerns
- `src/App.tsx` (`11,068L`) concentrates 100+ `useState` hooks; high-frequency updates (timeline playhead, autonomous ticks, task progress) risk cascading re-renders across shell chrome and un-memoized workspace switches.
- `renderProjectHub` (`L9794-9900`) allocates inline arrow callbacks (`onRoughCutReady`, `onActivityChange`, `onRunAutonomous`) on every render, defeating child `React.memo`.

## 13. Security concerns
- **Strong baseline (`F-001`):** `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, `ipc-sender-guard.js`, `navigation-guard.js`.
- **Gap (`F-002` / `CON-10`):** `writeDiagnostics` (`electron/main.js:43-48`) writes raw strings without calling `redactSecrets`; combined with incomplete redactors across main/renderer, tokens/Bearer headers in stack messages can persist to `diagnostics.log`.
- `safeExternalUrl` (`navigation-guard.js:3-10`) cleanly rejects non-`https:`, credentials, custom ports, and IP literals.

## 14. Reliability concerns
- **High (`F-002`):** `uncaughtException` (`electron/main.js:122-124`) leaves the main process running in potentially corrupted state with zero disk diagnostics record.
- `App.tsx` project close must reset every domain slice atomically; missing resets risk cross-project state leakage (`APP-1136` class).
- `ensureProjectHubAutomation` (`App.tsx:1563-1575`) depends on polling `projectHubAutomationRef.current` up to 10s (`L1557`).

## 15. Architectural weaknesses
- Single 11K-line component acts as router, global store, IPC coordinator, and layout chrome simultaneously.
- Three parallel route lists (`Workspace` union, `BASE_NAV_GROUPS`, `MODE_WORKSPACES`) plus scattered `LOCAL_AI`/`OUTFIT`/`SCENE_WALL` special cases.

## 16. Duplicate or overlapping functionality
- `LOCAL_AI` appears as a sidebar item (`workspaceNav.ts:75`) while redirecting to Settings (`App.tsx:911, 2486`).
- Breadcrumb, sidebar, palette, and MCP navigation each re-interpret allowed workspaces and special cases.

## 17. Opportunities for consolidation
- Define one declarative `ROUTE_REGISTRY` feeding sidebar, `uiModes`, `commandPalette`, `pageHues`, and MCP (`H02`).
- Extract `ShellRouter`, `ProjectStore`, and `WorkspaceHost` out of `App.tsx` (`F-003`).
- Route `writeDiagnostics` through the unified redactor (`CON-10`).

## 18. Opportunities for AI automation
- Natural-language command dispatch inside expanded `Ctrl+K` palette (safe read/navigate actions first, paid actions confirmed).
- Crash-bundle summarizer attaching redacted `diagnostics.log` + recent `errorLog` entries on user report.

## 19. Opportunities for professional improvement
- Add `Ctrl+Shift+P` / `Cmd+Shift+P` universal command palette shortcut active on **every** page including `EDIT`.
- Add explicit React error boundary per workspace so a single crashed workspace never blanks the entire shell.
- Show keyboard shortcut badges inside palette entries and sidebar tooltips.

## 20. Proposed future architecture
Thin `ElectronShell` (sandboxed, redacted rotating logger, clean fatal crash exit) + `ShellRouter` (declarative `ROUTE_REGISTRY`, per-workspace error boundaries) + typed `ProjectStore` / `AppEventBus` (`PKG-20`) + `WorkspaceHost` mounting slim, context-connected workspaces with zero 44-prop drilling.

## 21. Recommended new features
- Universal `Ctrl+Shift+P` palette searching projects, shots, characters, assets, presets, and safe actions.
- Per-workspace error boundary with "Reload page / Copy redacted diagnostics" recovery card.
- Optional "Pause diagnostics export" and one-click redacted support bundle generator.

## 22. Detailed implementation requirements
- **`PKG-02` (`F-002`):** In `electron/main.js:122-128`, write redacted stack traces to `diagnostics.log` inside `uncaughtException` and `unhandledRejection`, flush, show safe dialog/exit cleanly on `uncaughtException`, and call `rotateIfLarge` periodically (or before appending above threshold).
- **`PKG-14` (`F-003`):** Remove dead `OUTFIT` (`L309, 10052`) and `SCENE_WALL` (`L1309, 3497`) code; raise `recentProjects` cap (`L3358, 3399`); extract `ProjectStore` + `ShellRouter` + `WorkspaceHost` incrementally with strict close-reset tests.
- **`PKG-20` (`F-005`):** Expand `commandPalette.ts` with pluggable search providers (projects, shots, characters, assets, presets, actions) and register `Ctrl+Shift+P` globally so `EDIT` retains `Ctrl+K` split without losing palette access.
- Keep `F-001` sandbox flags and `F-004` single-sidebar/mode behavior intact; add explicit `PAGE` hue entries in `pageHues.ts` for `SCRIPT_GEN_*`, `GUIDE`, `CHANGELOG`, `ERROR_LOG`, `MCP`, and `DESIGN_SYSTEM`.

## 23. Migration and compatibility considerations
- Retain redirect aliases for legacy `LOCAL_AI`, `OUTFIT`, and `SCENE_WALL` IDs in startup preferences.
- Preserve existing `localStorage` keys (`ui_mode_v1`, `sg_*`) and all preload IPC channel names behind typed wrappers.

## 24. Testing requirements
- Main-process unit tests: `uncaughtException`/`unhandledRejection` redact + write + rotate mid-session; `ipc-sender-guard` rejects iframe/helper senders; `navigation-guard` rejects `http:`/`data:`/IP literals.
- Renderer tests: route matrix across all 3 UI modes × Director/Artist role agreeing across sidebar/palette/MCP; `EDIT` `Ctrl+K` vs `Ctrl+Shift+P`; project close resets all extracted store slices.

## 25. Acceptance criteria
- `BrowserWindow` runs `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`; non-main frames blocked.
- Fatal exceptions write redacted stacks to `diagnostics.log`; mid-session rotation caps file size.
- `App.tsx` split into `ShellRouter`, `ProjectStore`, `WorkspaceHost` with zero 44-prop drilling into `ProjectHub`.
- Palette searches pages, projects, shots, characters, assets, presets, and safe actions without conflicting with `EDIT` `Ctrl+K`.

## 26. Implementation priority
- **P0 (Effort: S)** for `F-002` crash logging & redaction (`PKG-02`, `PKG-03`); **P1 (Effort: XL)** for `F-003` incremental `App.tsx` split (`PKG-14`); **P2 (Effort: M)** for `F-005` palette expansion (`PKG-20`).
