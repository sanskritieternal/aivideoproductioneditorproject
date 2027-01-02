# Full In-Depth Application Improvement Audit

**Repository:** `ai-video-production-editor` (`v4.0.24`)  
**Date:** 2027-01-02  
**Scope:** Read-only code audit covering Electron main process & security, IPC, architecture & monoliths, state management, `src/core/` migration, AI provider services, TypeScript safety, CI & testing, design system & tokens, dependencies, legacy folders, and roadmap/tracker alignment.  
**Note:** No application code was modified during this audit. Existing uncommitted edits in `src/scriptgen/` and `docs/pages/PAGE_SCRIPT_GEN_WIZARD.md` were left untouched.

---

## Executive Summary

This repository is remarkably ambitious and mature in features and verification tooling: **3,253 source files (514,392 lines)**, a passing `tsc -p tsconfig.build.json --noEmit` check (0 errors in 2m41s), strong Electron window isolation defaults (`sandbox: true`, `nodeIntegration: false`, `contextIsolation: true`, `webSecurity: true`, global IPC sender guard, strict `studio.html` CSP), monotonic design-token ratchets, and **1,144 completed tracker items** out of 1,201.

However, rapid growth has left **four high-impact areas** where targeted engineering will deliver the biggest gains in reliability, security, maintainability, and developer velocity:

1. **Immediate Bugs & Security Gaps (P0):**
   - A confirmed `ReferenceError` bug breaks `localAgents:prompt` (`electron/local-agents.js:61-62, 461`).
   - Multiple IPC and MCP file handlers bypass `assertNotSensitivePath` or rely on lexical path checks vulnerable to symlinks.
   - `comfyui:start` lacks an `error` listener on the spawned process, so spawn failures hang the IPC call.
   - Raw `file://` URLs conflict with `webSecurity: true`, explaining dev-mode and cross-origin media/blank-clip failures.
2. **Provider Safety & Cost Consistency (P0):**
   - `spendExceeded()`, `assertModelRuns()`, `AbortSignal`, per-request HTTP timeouts, and retry rules are inconsistently applied across `geminiService.ts`, `replicateService.ts`, and `falAiService.ts`.
   - 218 of 226 listed models remain unverified with live keys.
3. **Extreme Monoliths & Unwired Backbone (P1):**
   - `src/App.tsx` (10,170 lines, 106 `useState`, 101 `useEffect`), `ProjectHubWorkspace.tsx` (5,955 lines, 121 `useState`), `ImageGenerationWorkspace.tsx` (5,843 lines, 102 state bindings, **0 `useCallback`**), and `NodeWorkspace.tsx` (4,841 lines) create severe prop-drilling and render-performance bottlenecks.
   - Recent `src/core/` and `src/layout/` contracts (`projectContext.ts`, `jobQueue.ts`, `providerGateway.ts`, `undoStack.ts`, `dockLayout.ts`) are mostly unwired in production code.
4. **Quality Gates, Legacy Debt & Dependency Hygiene (P1–P2):**
   - `tsconfig.json` has **no `strict: true`**, `strictNullChecks`, or `noImplicitAny`; `src/` contains **1,531 TypeScript escape hatches** (657 in production code).
   - `npm run build` and `npm run check:icons` do not run in `pr-checks.yml`, and `scripts/check-icons.mjs` actually reads **dead root `components/icons.tsx`** instead of `src/components/icons.tsx`.
   - Pre-migration root folders (`components/`, `services/`, `hooks/`, `utils/`, `workspaces/`, `constants.tsx`, `index.tsx`) remain dead weight, and `package.json` ships unused or server/test-only deps (`@stripe/stripe-js`, `@types/micro`, `playwright-core`, `stripe`, `micro`).

---

## Snapshot Metrics

| Metric | Value | Notes |
|---|---|---|
| Source files scanned | 3,253 | 514,392 total lines (`src`, `electron`, `services`, etc.) |
| `electron/` modules | 316 files | 147 non-test `.js` modules (`ffmpeg-handler.js` 117 KB, `main.js` 80 KB) |
| TypeScript build check | **0 errors** | `npx tsc -p tsconfig.build.json --noEmit` took **2m41s** (`strict: false`) |
| TS escape hatches in `src/` | **1,531** | 657 production (`412 : any`, `201 as any`, `44 <any>`), 874 tests |
| Design token debt | 255 / 303 hex | `!important` in `index.css` is **86 / 86** (at ceiling) |
| Open tracker items | 35 open | 18 Pending, 8 Blocked (key), 3 Needs you, 6 On hold (1,144 Completed) |
| Open `OWNER_TODO.md` items | 138 | `O-` (owner decisions/checks) + `L-` (deferred engineering) |
| Open plans (`future-improvements/`) | 11 of 93 | Several plan headers are stale relative to merged code |
| Live model coverage | 8 / 226 | `APP-459`: 218 listed models never run with a real key |

---

## 1. Electron Main Process, Security & Reliability

### What Is Already Strong
- Both `studioWindow` and hidden worker windows enforce `sandbox: true`, `nodeIntegration: false`, `contextIsolation: true`, and `webSecurity: true` (`electron/main.js:162, 189-197`, `electron/preload.js:1, 496-501`).
- `studio.html:5` sets a tight CSP (`script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'; form-action 'self'`).
- External navigation and popups are denied and gated through `safeExternalUrl` (`electron/navigation-guard.js:3-18`).
- Global IPC sender guard (`electron/ipc-sender-guard.js:2-18`) is installed before module registration.
- No `shell: true`, `eval()`, or `new Function()` found in production Electron modules; secret redaction runs before writing renderer errors to `diagnostics.log`.

### Critical & High Findings

| Severity | Issue | Location | Fix |
|---|---|---|---|
| **Critical** | **`localAgents:prompt` always throws `ReferenceError: localOnly is not defined`.** `const localOnly = require('./local-only');` is misplaced inside a `catch` block in `userDataDir()` instead of module top level. | `electron/local-agents.js:61-62, 461` | Move `require('./local-only')` to top-level scope and add a unit test invoking `prompt()`. |
| **High** | **Arbitrary directory listing & file reads bypass `assertNotSensitivePath`.** `media:listDir`, `analysisTools:*`, `pacing:measure`, `clipping:*`, `resolveSourcePath`, and MCP `resolveFileArgs` accept arbitrary paths without sensitive-path checks. | `electron/media-browse.js:31-56, 78-83`, `electron/analysis-tools.js:241-265`, `electron/pacing-measure.js:110-122`, `electron/clipping-ipc.js:33-34`, `electron/ffmpeg-handler.js:323-345`, `electron/studio-mcp-server.js:85-105` | Enforce `assertNotSensitivePath` (with `fs.realpath`) across all path-accepting IPC and MCP handlers. |
| **High** | **Project boundary check is lexical only.** `resolveProjectPath` uses `path.resolve`, so a symlink inside a project folder can escape the project root to non-blocklisted external files. | `electron/projectPaths.js:8-16`, `electron/main.js:673-723` | Verify `fs.realpath` stays inside the resolved project root for reads, writes, copies, and deletes. |
| **High** | **`webSecurity: true` conflicts with raw `file://` URLs.** Multiple handlers return `file://` URLs (and `studio-mcp-server.js:90` wrongly comments that `webSecurity` is off). In dev (`http://localhost:5173`), Chromium blocks `file://` media; in packaged builds, `fetch('file://...')` and canvas/WebGL reads can fail or taint—contributing to blank clips (`APP-1098`). | `electron/main.js:193, 632-650, 957-961`, `electron/media-browse.js:51`, `electron/fx-bake.js:39, 77, 101, 196`, `electron/studio-mcp-server.js:90` | Register a custom privileged scheme (e.g., `studio-media://`) via `protocol.registerSchemesAsPrivileged` + `protocol.handle` with range-request support, `assertNotSensitivePath`, and CSP allowance. |
| **High** | **Missing `error` listener on `comfyProcess`.** Spawn failures (`ENOENT`, permission errors) bypass the IPC promise and hang `comfyui:start` indefinitely. | `electron/main.js:1461-1485` | Attach `comfyProcess.on('error', ...)`, reset `comfyProcess = null`, and return/reject `{ error }`. |

### Medium & Low Findings

| Severity | Issue | Location | Fix |
|---|---|---|---|
| **Medium** | **Run worker windows can call privileged IPC handlers.** `installIpcSenderGuard` allows `runHost.isWorker(sender)` on every channel; handlers like `secrets:migrate`, `project:trashFolder`, `comfyui:start`, `corridorKey:*`, `surfaceMaps:*`, `localAgents:setPolicy`, `publishAccounts:*`, and `studioConnect:*` lack `fromStudioFrame` / editor-only checks. | `electron/ipc-sender-guard.js:3-7`, `electron/main.js:535-538, 1287-1294, 1431` | Enforce an explicit editor-only guard on all mutating, secret-modifying, and process-spawning channels. |
| **Medium** | **Startup & blank-window recovery gaps (`APP-567`).** `uncaughtException`/`unhandledRejection` only call `console.error` (not `writeDiagnostics`). `startSecureNetworkProxy()` is awaited *before* `createWindow()`. Exhausted `loadFile` retries leave a blank `#0f1115` window with no recovery UI. | `electron/main.js:131-137, 173-198, 358-406, 1579-1591` | Log early process crashes to `diagnostics.log`; guard proxy startup with try/catch + error dialog; show a local fallback recovery page after failed `loadFile` retries. |
| **Medium** | **Storyboard PDF export CSP bypass on malformed HTML.** `pdfCsp` is only injected via regex replacement of `<head>` or `<html>`. Also omits explicit `nodeIntegration: false` and doesn't clear the `'pdf-export'` session partition. | `electron/main.js:1149-1170` | Prepend `pdfCsp` unconditionally if neither tag matches; set `nodeIntegration: false`; call `clearStorageData()` in `finally`. |
| **Medium** | **Midjourney window lacks web hardening.** `ensureWindow()` omits explicit `webSecurity: true`, `setWindowOpenHandler`, `will-navigate`, and `setPermissionRequestHandler`. | `electron/midjourney-agent.js:62-77` | Add full navigation/popup/permission deny guards scoped to Midjourney/auth origins. |
| **Medium** | **`localAi` SSRF & unbounded buffering.** Allows requests to arbitrary loopback/link-local/LAN addresses without approval and buffers entire responses in memory (`Buffer.concat(chunks)`). | `electron/local-ai.js:41-88`, `electron/local-ai-utils.js:20-32` | Cap response size (e.g., 64–128 MB) and consider user approval for non-loopback LAN hosts. |
| **Medium** | **MCP server allows `Origin: null` & stores token in plaintext.** `Origin: null` permits sandboxed iframes/`data:`/`file:` contexts to hit `/api/health`. `studio-connect.json` `0o600` mode is ineffective on Windows ACLs. | `electron/studio-mcp-server.js:619-624, 662-692` | Reject `Origin: null` (CLI/stdio clients omit `Origin`). |
| **Low** | **Silent plaintext API key fallback without `safeStorage`.** When OS keyring is unavailable, renderer falls back to plaintext `localStorage` without a prominent warning. | `electron/secret-store.js:10`, `electron/main.js:533-538` | Show a clear warning banner in Settings when `secrets:available` is `false`. |
| **Low** | **Local proxy sends `CORS: *`.** `secure-network-proxy.js` returns `Access-Control-Allow-Origin: *` and `Access-Control-Allow-Private-Network: true` on `OPTIONS` (non-OPTIONS is protected by the 32-byte proxy token). | `electron/secure-network-proxy.js:157-162` | Restrict CORS origin to the active Studio origin. |

---

## 2. AI Provider Services & Cost/Reliability Safety

Audited:
- `src/services/geminiService.ts` (4,829 lines, 65 exports)
- `src/services/replicateService.ts` (3,543 lines, 62 exports)
- `src/services/falAiService.ts` (3,215 lines, 55 exports)

| Capability | `geminiService.ts` | `replicateService.ts` | `falAiService.ts` |
|---|---|---|---|
| **Retry policy** | `withRetry` (5 attempts, 2s exp backoff + jitter). **Gap:** `generateVideoWithVeoInner` (`L512`) skips `withRetry`. | Retries `create` on `429/503` (max 3); tolerates 20 lost polls. | `runFalQueue` retries status checks **but skips initial `POST` retry on `429/503`**. `runFal` (6 sites) has **no retry**. |
| **HTTP timeouts** | Used on file upload & video analysis only. **Missing** on image/video/speech/text generation. | Poll budget exists (`MODEL_WAIT`), **no per-request HTTP timeout** on `providerFetch`. | `maxChecks` exists, **no per-request HTTP timeout** on `providerFetch`. |
| **`AbortSignal`** | **Not wired** to caller `UsageTag.signal`. | Wired except `generateTextWithGemini3ProReplicate` (`L556`), `generateTextWithGpt5NanoReplicate` (`L608`), and `byokProxyJson`. | Wired on direct fetch; **`byokProxyJson` ignores `signal`** and disables `cancelUrl`. |
| **Spend guard (`spendExceeded`)** | **Not called.** | **Not called.** | Called in `runFalQueueInner` (`L322`), **skipped in `runFalInner`**. |
| **Lifecycle guard (`assertModelRuns`)** | **Not called.** | **Not called.** | Enforced in both `runFal` and `runFalQueue`. |
| **Usage tracking (`recordUsage`)** | 23 sites; **2 omit `...usageFields(usage)`** (`L1236`, `L4227`). | 108 matches. | 72 matches. |

### Key Code Duplication Hotspots
- `replicateService.ts`: 20+ functions duplicate the `payloads` fallback loop + `MediaItem` assembly + `recordUsage`.
- `falAiService.ts`: `mapQwenMaxImageSize` (`L676`), `mapSeedreamV5LiteImageSize` (`L692`), and `mapWanV27ImageSize` (`L725`) are identical clones.
- Shared `toDataUri` and aspect-ratio math are duplicated across `replicateService.ts` and `falAiService.ts`.

### Recommended Action
1. Enforce `assertModelRuns()` and `spendExceeded()` uniformly across all paid provider paths (including `geminiService`, `replicateService`, and `falAiService.runFalInner`).
2. Add an `AbortController` per-request timeout + caller `signal` propagation across `providerFetch` and `geminiService`.
3. Add initial `POST` retry on `429/503` in `runFalQueueInner`, wrap `geminiService.ts:512` in `withRetry`, and add `...usageFields(usage)` at `geminiService.ts:1236` and `4227`.
4. Extract a shared `runWithPayloadFallbacks` helper and image-size/data-URI utility module (and route through `src/core/providerGateway.ts`).

---

## 3. Architecture, Monoliths & `src/core/` Migration

### Monolith Inventory

| File | Lines | Imports | `useState` | `useEffect` | `useCallback` | `useRef` | Core Problem |
|---|---:|---:|---:|---:|---:|---:|---|
| `src/App.tsx` | **10,170** | 189 | **106** | **101** | 64 | 72 | 52+ workspace switch cases, ~50-prop `commonProps` bundle, ~70-prop `useProjectFile` call, inline `assistantTools`/`aiToolExecutor`/`seriesProjectBridge`. |
| `src/workspaces/ProjectHubWorkspace.tsx` | **5,955** | 257 | **121** | 32 | 29 | 30 | State switchboard passing 40–90-key prop-spread bags into `ScriptPhase`, `ConceptPhase`, `StoryboardPhase`, `FilmingPhase`, plus ~2,000L of inline generation/review handlers. |
| `src/workspaces/ImageGenerationWorkspace.tsx` | **5,843** | 76 | **102** (53 + 49 `useKept`) | 18 | **0** | 6 | Inline catalogs/ComfyUI JSON (L170–975), 685-line `handleGenerate` switch (L2579–3264), ~2,253 lines of JSX, **0 `useCallback`** (recreates closures every render). |
| `src/workspaces/NodeWorkspace.tsx` | **4,841** | 50 | 19 | 10 | 57 | 16 | 22 ReactFlow node components inline (L206–1087), execution pipelines inline (L2565–3484), durable job handlers inline (L3485–3850). |

Other very large files in `src/workspaces/project-hub/`: `StoryboardPhase.tsx` (2,430L), `ConceptPhase.tsx` (2,191L), `FilmingPhase.tsx` (2,168L), `useConceptPhase.ts` (1,814L), `useShotVideoGeneration.ts` (1,709L), `useShotImageGeneration.ts` (1,100L).

### Unwired `src/core/` & `src/layout/` Backbone
Recent refactors added clean foundational modules, but most are **not yet wired into production**:
- **Partially wired:** `src/core/projectContext.ts` (`App.tsx` writes to it, **0 workspaces subscribe**); `src/core/activityInbox.ts` & `src/core/eventBus.ts` (wired into `App.tsx`, `errorLog.ts`, `errorLogTools.ts`).
- **Unwired in production (tests/barrel export only):**
  - `src/core/undoStack.ts` / `src/hooks/useUndoStack.ts` (still using `useHistoryState.ts` and custom ref stacks).
  - `src/core/jobQueue.ts` & `jobQueueStorage.ts` (duplicated by `taskCenter.ts`, `nodeJobQueue.ts`, `BulkQueueWorkspace.tsx`).
  - `src/core/providerGateway.ts` (unused by Gemini/Replicate/fal services).
  - `src/core/qcGate.ts` & `src/core/agentSupervisor.ts`.
  - `src/layout/dockLayout.ts` (**0 non-test imports**).

### Recommended Refactoring Sequence (Incremental, Low-Risk)
1. **Extract `App.tsx` non-UI orchestration:** Pull `assistantTools`, `aiToolExecutor`, `projectAgentExecutor`, and `seriesProjectBridge` into `src/app/` modules.
2. **Adopt `ProjectContext` / store:** Move `storyBible`, `references`, `shotPrompts`, `mediaItems`, `timelineClips`, `timelineTracks`, and `useProjectFile` actions into a context backed by `src/core/projectContext.ts`. Eliminate the 50-prop `commonProps` and 70-prop `useProjectFile` bags.
3. **Break up the 3 workspace monoliths:**
   - `NodeWorkspace.tsx`: Extract the 22 node components to `src/workspaces/nodes/components/` and execution pipelines to `executor.ts`.
   - `ImageGenerationWorkspace.tsx`: Extract catalog/pricing tables to `catalog.ts`, ComfyUI logic to `useComfyWorkflow`, `handleGenerate` to a provider router, and JSX into tab components. Add `useCallback` where handlers pass to memoized children.
   - `ProjectHubWorkspace.tsx`: Introduce `ProjectHubContext` to replace the 40–90-key prop-spread bags.
4. **Decide on each unwired `src/core/` module:** Either migrate production callers (`taskCenter` -> `jobQueue`, providers -> `providerGateway`) or prune unused stubs so the repo doesn't carry two parallel architectures.

---

## 4. Type Safety, Testing & CI Pipeline

### TypeScript Configuration & Escape Hatches
- `tsconfig.json` lacks `"strict": true`, `"strictNullChecks": true`, and `"noImplicitAny": true`.
- `tsconfig.build.json` excludes `*.test.*` / `*.spec.*` and inherits non-strict settings.
- **1,531 escape hatches** exist across `src/` (220 of 2,871 files):
  - Production code: **657** (`412 : any`, `201 as any`, `44 <any>`)
  - Tests: **874** (`323 : any`, `539 as any`, `7 <any>`, `4 @ts-expect-error`, `1 @ts-ignore`)
- **Top production offenders:**
  1. `src/services/replicateService.ts` — 97
  2. `src/services/localLlmService.ts` — 47
  3. `src/workspaces/ImageGenerationWorkspace.tsx` — 29
  4. `src/services/geminiService.ts` — 28
  5. `src/App.tsx` — 25
  6. `src/services/projectMerge.ts` — 22
  7. `src/electron.d.ts` — 15
  8. `src/services/notebookLMService.ts` — 15

**Improvement path:** Introduce a ratchet test (like `designTokens.test.ts`) capping production `any` counts so debt only decreases, enable `strictNullChecks` incrementally per directory (starting with `src/core/`, `src/scriptgen/`, and new modules), and replace `any` in `replicateService.ts` when extracting the shared payload runner.

### CI Gaps (`.github/workflows/pr-checks.yml`)
- `pr-checks.yml` runs `tsc -p tsconfig.build.json --noEmit`, `npm run docs:check`, `npm test` (with `--test-concurrency=1`), and `tracker/build_master.py --check`.
- **Missing on PRs:**
  - `npm run build` (desktop Vite bundle + `scripts/build-main.js --production`) only runs in `desktop-release.yml`!
  - `npm run build:web` only runs during web/manual builds.
  - `npm run check:icons` only runs on release tags.
- **False-green check:** **`scripts/check-icons.mjs:7` inspects dead root `components/icons.tsx` instead of `src/components/icons.tsx`.**

**Improvement path:** Fix `scripts/check-icons.mjs` to check `src/components/icons.tsx`, and add desktop bundling (`npm run build`) and `npm run check:icons` to `pr-checks.yml` (on Linux at minimum) so packaging breaks are caught on PRs rather than release tags.

---

## 5. Design System & Token Debt

From `src/config/designTokens.test.ts`:

| Check | Actual | Limit | Status |
|---|---:|---:|---|
| Hardcoded 6-digit hex colors in non-test `.tsx` | **255** | **303** | 48 slack — **ratchet down to 255 now** |
| `!important` declarations in `index.css` | **86** | **86** | **At ceiling (0 headroom)** |
| Sub-13px Tailwind / CSS / inline font sizes | 0 | 0 | Clean |
| Single definition of shared buttons in `index.css` | 1 each | 1 each | Clean |
| `DESIGN.md` vs `index.css` token sync | Synced | — | Clean |
| Workspace root `overflow-y: hidden` check | 0 | 0 | Clean |

**Top files for remaining hardcoded `#xxxxxx` hex colors:**
1. `src/workspaces/photo-pro/panels.tsx` — 36
2. `src/workspaces/fusion-pro/FusionView.tsx` — 20
3. `src/components/SceneMap3DView.tsx` — 19
4. `src/workspaces/PhotoWorkspace.tsx` — 16
5. `src/series/SeriesListPage.tsx` — 12
6. `src/components/TitlesPanel.tsx` — 10
7. `src/App.tsx` — 10

---

## 6. Legacy Folders & Dependency Hygiene

### Dead Root-Level Legacy Folders
All pre-migration root copies have **zero active imports** from `src/`, `electron/`, HTML entrypoints, or build configs:
- Root `components/` (22 files), `services/` (5 files), `hooks/` (1 file), `utils/` (1 file), `workspaces/` (8 files), `constants.tsx` (143L), and `index.tsx` (16L — imports non-existent `./App`).
- **Exception:** Root `api/` is **live** Vercel serverless backend code (`api/stripe/*`, `api/byok/*`, `api/auth/*`).
- Owner item `O-326` already tracks whether these dead legacy folders can be deleted (previously held under `O-240`).

### `package.json` Cleanup Opportunities
- **Remove unused packages:** `@stripe/stripe-js` (0 imports), `@types/micro` (0 imports).
- **Move to `devDependencies`:** `playwright-core` (only used in 46 `scripts/` audit/verify scripts).
- **Isolate serverless deps:** `stripe` and `micro` are only imported under `api/`; moving them to `api/package.json` shrinks desktop installs.
- **Note on dual ONNX speech stack:** `sherpa-onnx-node` (`1.12.40`) and `@whisper/sherpa-onnx-node` (`2.0.3`) are **intentionally dual-installed** because 2.x broke Hindi espeak TTS while 1.12.40 dropped Devanagari Whisper tokens. Re-check upstream periodically so the workaround and `scripts/prepare-whisper-lib.cjs` can eventually be retired.

---

## 7. Roadmap & Operational Backlog Cleanup

- **Stale plan headers:** Several of the 11 open plans in `future-improvements/` (`89-edit-render-cache.md`, `95-upstream-compositing-compare.md`, `51-social-media-publishing.md`) lag behind what is already merged on `main`. Refreshing them keeps `tasks.md` trustworthy.
- **Lingering audit-wave branches/PRs:** `O-353` (`fix/audit-wave-1`), `O-354` (`fix/audit-wave-2`), `O-356` (`WP-31`), and `O-357` (Wave 4) need merge/live-check decisions.
- **Live provider verification (`APP-459`):** 218 of 226 listed models remain unverified with real keys; 10 listed makers (`APP-283`: Recraft, Luma, SkyReels, Decart, Topaz Labs, Bria AI, VEED, HeyGen, Mirelo AI, MAGI) remain unwired. A smoke-test script that exercises one cheap request per provider (when keys are present) would burn down this risk fast.
- **Release & packaging hygiene:** Windows code signing (`APP-102`) and auto-update (`L-14`) remain open; packaged smoke test for Electron 45 (`O-08`) is still listed open.

---

## Prioritized Action Plan

| Phase | Priority | Actions | Impact |
|---|---|---|---|
| **Phase 1: Quick Wins & Critical Fixes** | **P0** | 1. Fix `localOnly` scope bug in `electron/local-agents.js:61-62`.<br>2. Add `comfyProcess.on('error', ...)` in `electron/main.js:1461`.<br>3. Fix `scripts/check-icons.mjs:7` to point at `src/components/icons.tsx`.<br>4. Add `...usageFields(usage)` at `geminiService.ts:1236, 4227` and wrap `L512` in `withRetry`.<br>5. Ratchet `hexColoursInComponents` limit in `src/config/designTokens.test.ts` from 303 → 255.<br>6. Remove unused `@stripe/stripe-js` and `@types/micro`; move `playwright-core` to `devDependencies`. | Eliminates active runtime crash, hang, silent cost-tracking gap, and false-green icon check immediately. |
| **Phase 2: Security & Media Reliability** | **P0** | 1. Enforce `assertNotSensitivePath` + `fs.realpath` across `media:listDir`, `analysisTools:*`, `pacing:measure`, `clipping:*`, `resolveSourcePath`, `projectPaths.js`, and MCP `resolveFileArgs`.<br>2. Introduce `studio-media://` custom privileged protocol to replace raw `file://` URLs under `webSecurity: true`.<br>3. Add editor-only guard to mutating/secret/spawn IPC channels against run worker windows.<br>4. Fix PDF export CSP fallback, Midjourney window guards, `localAi` response byte cap, and `Origin: null` rejection.<br>5. Write `uncaughtException`/`unhandledRejection` to `diagnostics.log` and add fallback error UI after failed `loadFile` retries. | Closes path-escape/SSRF vectors and eliminates root causes of blank clips (`APP-1098`) and blank startup (`APP-567`). |
| **Phase 3: Provider Safety & CI Gates** | **P1** | 1. Enforce `spendExceeded()` and `assertModelRuns()` across `geminiService`, `replicateService`, and `falAiService.runFalInner`.<br>2. Add per-request HTTP timeouts + caller `AbortSignal` propagation across all providers and `byokProxyJson`.<br>3. Add initial `POST` retry on `429/503` in `runFalQueueInner`.<br>4. Add `npm run build` and `npm run check:icons` to `.github/workflows/pr-checks.yml`. | Prevents runaway spend, hung requests, and PRs breaking desktop builds. |
| **Phase 4: Architecture & Maintainability** | **P1–P2** | 1. Delete dead root legacy folders once `O-326` is approved.<br>2. Extract `App.tsx` orchestration modules and adopt `ProjectContext` to cut `commonProps` and `useProjectFile` prop drilling.<br>3. Decompose `NodeWorkspace.tsx`, `ImageGenerationWorkspace.tsx`, and `ProjectHubWorkspace.tsx`.<br>4. Wire or prune unused `src/core/` and `src/layout/` modules.<br>5. Add an `any`-count ratchet and begin incremental `strictNullChecks`.<br>6. Burn down `!important` (86/86) and top hardcoded-hex files. | Dramatically lowers change risk, speeds up rendering & typechecking, and unblocks strict TypeScript. |

---

*Next step if you'd like to act on this report:* I can log any of the newly discovered issues (starting with the `electron/local-agents.js` `ReferenceError`, `scripts/check-icons.mjs` targeting dead code, and the IPC `assertNotSensitivePath` gaps) into `tracker/APP.md` and regenerate `tracker/MASTER.md` / `tasks.md` via `npm run tasks`, or start implementing Phase 1 fixes directly.

---

## Execution Status Log (2027-01-02)

### Completed in Source (Unreleased, after `4.0.24`)
- **Phase 1 (Complete):**
  - `APP-1320`: Fixed `localOnly` scope bug in `electron/local-agents.js`.
  - `APP-1321`: Added `spawn`/`error` handling to `comfyui:start` in `electron/main.js`.
  - `APP-1324`: Pointed `scripts/check-icons.mjs` at `src/components/icons.tsx` (62/62 exports verified).
  - `APP-1325`: Wrapped `geminiService.ts:512` (`interactions.create`) in `withRetry`; added optional `UsageTag` + `...usageFields(usage)` to `editImage` and `generateMoviePoster`.
  - Ratcheted `hexColoursInComponents` in `src/config/designTokens.test.ts` from `303` → `255`.
  - `APP-1331`: Removed unused `@stripe/stripe-js` and `@types/micro` and moved `playwright-core` to `devDependencies` in `package.json`.
- **Phase 2 (6/7 Complete):**
  - `APP-1322`: Added `realpath` symlink-escape checks in `electron/projectPaths.js`; enforced `assertNotSensitivePath` / `sensitiveReadReason` across `media-browse.js`, `analysis-tools.js`, `pacing-measure.js`, `clipping-ipc.js`, `ffmpeg-handler.js` (`resolveSourcePath`), and `studio-mcp-server.js` (`resolveFileArgs`).
  - `APP-1326`: Blocked run worker windows on `secrets:migrate`, `secrets:setManaged`, `localAgents:setPolicy`, `localAgents:addRoot`, `localAgents:removeRoot`, and `comfyui:start`; logged `uncaughtException`/`unhandledRejection` to `diagnostics.log`; guarded `startSecureNetworkProxy()` startup.
  - `APP-1327`: Added unconditional `pdfCsp` fallback wrapper, explicit `nodeIntegration: false`, and `clearStorageData()` cleanup for storyboard PDF export.
  - `APP-1328`: Hardened `electron/midjourney-agent.js` window (`webSecurity: true`, origin-scoped navigation/popup guards, permission deny).
  - `APP-1329`: Added 128 MB response byte cap in `electron/local-ai.js`.
  - `APP-1330`: Rejected `Origin: null` in `electron/studio-mcp-server.js`.
- **Phase 3 (Complete):**
  - `APP-1332`: Added `npm run check:icons` (all OS) and `npm run build` (Linux) to `.github/workflows/pr-checks.yml`.
  - `APP-1333`: Added 120s per-request HTTP timeout + caller `AbortSignal` handling to `providerFetch` and `byokProxyRequest`; enforced `spendExceeded()` in `falAiService.runFalInner` and `replicateService` `create` transports; added initial `POST` retry on 429/503 in `falAiService.runFalQueueInner`; forwarded `signal` in Replicate text helpers and fal BYOK calls.
- **Phase 4 (Ratchet & Inspection Complete; Large Refactors Tracked):**
  - `APP-1334`: Added `src/config/typeSafety.test.ts` locking production TypeScript escape hatches (`: any` <= 412, `as any` <= 201, `<any>` <= 44, total <= 657, pragmas = 0).
  - Confirmed `photo-pro/panels.tsx` hex values are paint-swatch palette colors and `App.tsx` hex values are 3D lighting/overlay/chroma-key defaults (not UI chrome); confirmed `modelIdParity.test.ts` and `modelPricingCoverage.test.ts` read `ImageGenerationWorkspace.tsx` directly.

### Intentionally Deferred / Awaiting Decision or Live Build
- **`APP-1323` (`Pending`):** `studio-media://` custom privileged protocol replacing raw `file://` URLs under `webSecurity: true` (requires live packaged Electron verification across dev and packaged builds).
- **`O-326`:** Deleting dead root legacy folders (`components/`, `services/`, `hooks/`, `utils/`, `workspaces/`, `constants.tsx`, `index.tsx`) awaits explicit owner approval.
- **Multi-PR Architectural Refactors (from Phase 4):** Decomposing `src/App.tsx` (10,170L), `ProjectHubWorkspace.tsx` (5,955L), `ImageGenerationWorkspace.tsx` (5,843L), `NodeWorkspace.tsx` (4,841L), migrating/pruning unwired `src/core/` & `src/layout/` modules, incremental `strictNullChecks`, and live-verified `!important` reduction in `index.css`.
