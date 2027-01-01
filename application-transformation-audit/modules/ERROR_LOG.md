# ERROR_LOG — Redacted Failure Error Log

> Registry: `F-092` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Observability System

## 1. Current purpose
Captures failed generation errors on the user's machine (source, reason, project, shot, model — never prompts or images), redacts secret-like substrings, deduplicates cascading layer reports, and displays plain-English recovery advice via `explainFailure`.

## 2. Entry points & routes
Built-in sidebar workspace `ERROR_LOG` under group `HELP` (all UI modes), hosted by `src/workspaces/ErrorLogWorkspace.tsx` (101L).

## 3. Feature inventory & registry IDs
- `F-092` (`ERROR_LOG`): Live `useSyncExternalStore` error feed (max 300 entries), search, failure-kind filter chips, remediation guidance (`explainFailure`), copy-to-clipboard, and two-click clear.

## 4. Current status & completeness
Fully implemented as a local viewer. Gaps: duplicate diverging `redactSecrets` regex implementations between renderer and main process, `sameFailure` deduplication retains the **shorter** diagnostic text, and there is no file export or read-only MCP tool for agents to inspect recent failures.

## 5. User flows & operator experience
Open Help → Error log, search by shot/model/code (e.g. `shot 8`, `429`), filter by failure title, read "What to do" advice beside the raw redacted message, copy visible entries to clipboard, or click Clear log twice to wipe.

## 6. Architecture & file map
- UI: `src/workspaces/ErrorLogWorkspace.tsx` (101L).
- Service: `src/services/errorLog.ts` (93L), `src/services/providerErrorText.ts` (`explainFailure`).
- Test: `src/services/errorLog.test.ts`.
- Duplicate redactor: `electron/redactSecrets.js` (8L).

## 7. State, persistence & storage
Persists up to `ERROR_LOG_MAX = 300` entries (`REASON_MAX = 1000` chars) in `localStorage` under `studio_error_log_v1` (`src/services/errorLog.ts:15-17,67`). Strips internal `saved-<hex>` project IDs (`:83`) and swallows storage-full errors so logging never breaks failed jobs (`:68`).

## 8. IPC, backend & filesystem boundaries
Pure renderer `localStorage` store; does not read `diagnostics.log` written by Electron main (`electron/main.js:274` using `electron/redactSecrets.js`).

## 9. AI models, routing & spend guards
None. Read-only diagnostics tool with zero AI calls.

## 10. MCP tools & automation surface
None. External MCP agents cannot query recent generation failures directly when debugging runs.

## 11. Dependencies & cross-module coupling
Called from generation/provider failure paths across the renderer (`recordError`). UI consumes `explainFailure` (`src/services/providerErrorText.ts`) and `formatDayTime` (`src/utils/formatDay.ts`).

## 12. Overlap, duplication & consolidation targets
**Duplicate `redactSecrets`:** `src/services/errorLog.ts:21-25` and `electron/redactSecrets.js:5-6` maintain separate regex sets that have drifted:
- `errorLog.ts` redacts `bearer`/`basic`, key-value fields (`api_key`, `token`, `secret`, `authorization`, `password`), prefixes (`sk`, `pk`, `rk`, `r8`, `hf`, `AIza`, `fal`, `vs`), and query params `key|token|sig|signature|X-Amz-*`.
- `electron/redactSecrets.js` redacts only URL query params `key|token|access_token|api_key|apikey|auth`, meaning `errorLog.ts` misses `access_token`, `api_key`, `apikey`, and `auth` in URLs while `redactSecrets.js` misses bearer headers and `sk-`/`AIza` keys!

## 13. Verified bugs & defects
1. **Dedupe keeps shorter diagnostic text:** `src/services/errorLog.ts:44` sets `reason: old.reason.length <= next.reason.length ? old.reason : next.reason`, discarding the more informative error message when two layers report the same failure within `SAME_FAILURE_MS` (60 s).
2. **Loose substring dedupe collision:** `sameFailure` (`errorLog.ts:29-34`) merges any two failures within 60 s sharing a 20+ char substring (unless both specify different `shot` numbers), risking collapsing distinct failures.
3. **Diverging `redactSecrets` implementations:** Renderer (`errorLog.ts:21-25`) misses `access_token|api_key|apikey|auth` query params; main (`electron/redactSecrets.js:5-6`) misses headers and key prefixes.
4. **No file export or read-only MCP tool:** Users can only copy text (`ErrorLogWorkspace.tsx:33-40`); agents have no `error_log_list` tool.

## 14. Security, privacy & safety risks
Unifying both `redactSecrets` implementations closes real leakage gaps for URL `access_token`/`apikey` parameters in the renderer log and bearer/`sk-`/`AIza` secrets in Electron `diagnostics.log`.

## 15. Performance & scalability risks
Bounded to 300 × 1,000-char entries (~300 KB max) and paginated to `PAGE = 30` rows (`ErrorLogWorkspace.tsx:7`). Negligible performance overhead.

## 16. UX, accessibility & design-token compliance
Properly wrapped in `app-page-scroll` (`ErrorLogWorkspace.tsx:43`), uses `ActionBar`, `role="status"` on copy feedback (`:64`), `role="group"` / `aria-pressed` filter buttons (`:65-75`), and two-click clear protection (`:56-62`).

## 17. Error handling, resilience & observability
Fails safe on corrupt JSON or full `localStorage` (`errorLog.ts:58-68`). `explainFailure` converts raw codes into actionable steps.

## 18. Testing & verification coverage
`src/services/errorLog.test.ts` and `electron/redactSecrets.test.js` exist. Add tests verifying: unified redaction catches all header/prefix/query patterns, `addToErrorLog` keeps the **longer** reason, and distinct errors sharing only a generic prefix do not collapse.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_ERROR_LOG.md`. Update when adding file export and the read-only MCP tool.

## 20. Data migration & compatibility
Existing `studio_error_log_v1` entries remain 100% compatible; no schema change needed.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Unify secret redaction, fix `sameFailure` / merged-reason selection, add JSON/text file export, and expose a read-only MCP diagnostic tool.

## 22. Target architecture & shared-system reuse
Extract one shared secret-redaction rule module imported by both `src/services/errorLog.ts` and `electron/redactSecrets.js`, covering headers, key-value fields, known API key prefixes, and all URL query credential params.

## 23. Concrete implementation changes
1. Unify `redactSecrets` across `src/services/errorLog.ts:21-25` and `electron/redactSecrets.js:5-6` so both cover the union of all secret patterns (incl. `access_token|api_key|apikey|auth`, `sig|signature|X-Amz-*`, headers, and key prefixes).
2. Flip `src/services/errorLog.ts:44` to retain the **longer** diagnostic `reason` (`old.reason.length >= next.reason.length ? old.reason : next.reason`) and tighten `sameFailure` (`:29-34`) to also match `source` or normalized HTTP status/code before substring-merging.
3. Add a Download/Export button in `src/workspaces/ErrorLogWorkspace.tsx` (JSON/TXT) and a read-only `error_log_list` MCP tool module.

## 24. Acceptance criteria & verification gate
Tests verify: unified redactor catches `Bearer`, `sk-`, `AIza`, `?access_token=`, `?api_key=`, `?X-Amz-Signature=`; dedupe keeps the longer diagnostic text and preserves distinct failures; `error_log_list` returns redacted entries with zero write/delete flags.

## 25. Dependencies, risks & rollout notes
Low risk; keep CommonJS/ESM compatibility for the shared redactor between Electron (`require`) and Vite (`import`).

## 26. Implementation priority
**P2** (Effort: **S**, Complexity: **Low**, Risk: **Low**) — Quick security hygiene win (redaction parity) plus better debugging diagnostics for users and agents.
