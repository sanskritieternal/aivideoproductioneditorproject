# MCP — Local AI Video Studio MCP Server & Paid Guard

> Registry: `F-093` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P0** · Target: AI Agent Orchestrator

## 1. Current purpose
Exposes the live editor's state and actions to external agents (Claude Code, Codex, Claude Desktop, Cursor) over a localhost-only MCP Streamable HTTP + REST server with bearer token auth, user-controlled paid-tool approval, and a live in-app catalog browser.

## 2. Entry points & routes
Built-in sidebar workspace `MCP` under group `HELP` (all UI modes), hosted by `src/workspaces/McpWorkspace.tsx` (93L) + `StudioConnectPanel`. Backend runs in `electron/studio-mcp-server.js` (639L) + `electron/studio-mcp-stdio.js` (111L).

## 3. Feature inventory & registry IDs
- `F-093` (`MCP`): 59 modules in `src/mcp/modules/` (~607 literal tool names, 71 marked `cost: 'paid'`, 13 using `createLivePageModule`), localhost `127.0.0.1:47820` server, stdio bridge, discovery file (`studio-connect.json`), `paidApproval.ts` gate, and live `McpWorkspace` catalog.

## 4. Current status & completeness
Fully implemented and widely used, with strong localhost auth and non-queueing paid approval (APP-422). Critical security/correctness hardening remains: `resolveFileArgs` lacks `sensitive-paths.js` checks, `labelForClient` receives an object at line 427, HTTP body limit is 200 MB with no rate limiting, `shortenDataUrls` breaks data-URL-returning tools, `McpWorkspace` has a stale `useMemo` dep, and 9 MCP modules lack sibling `.test.ts` files.

## 5. User flows & operator experience
Open Help → MCP to copy connection config, inspect live activity, search tools, and filter by `All`, `Read only`, `Changes the project`, `Costs credits`, or `Deletes`. First paid tool call triggers a native editor dialog; subsequent calls wait/return immediately without queueing.

## 6. Architecture & file map
- Main process: `electron/studio-mcp-server.js` (639L), `electron/studio-mcp-stdio.js` (111L), `electron/tool-target.js`, `electron/sensitive-paths.js`.
- Renderer registry: `src/mcp/toolModules.ts` (184L), `src/mcp/paidApproval.ts` (70L), `src/mcp/paidGuard.ts`, `src/mcp/livePageTools.ts`, `src/mcp/modules/*.ts` (59 modules).
- UI: `src/workspaces/McpWorkspace.tsx` (93L), `src/components/StudioConnectPanel.tsx`, `src/services/mcpCatalog.ts`.

## 7. State, persistence & storage
Server bearer token saves to `userData/studio-connect.json` with mode `0o600` (`studio-mcp-server.js:559`), and discovery info writes to `~/.ai-video-production-editor/studio-connect.json` (overridable via `STUDIO_CONNECT_FILE`, `:27`). Paid approval holds session-only in memory (`paidApproval.ts:19-24`).

## 8. IPC, backend & filesystem boundaries
`studioTools:register` pins `toolHost = _event.sender` (`studio-mcp-server.js:56-65`); calls return via `studioTools:result`. HTTP enforces `Origin` rejection and `Host` allowlist (`127.0.0.1`/`localhost`, `:531-535`), timing-safe token check (`:459-466`), 15-min call timeout (`:22`), and caller-disconnect check (`:437`). `resolveFileArgs` (`:91-106`) converts local media paths to `file://` URLs.

## 9. AI models, routing & spend guards
`collectStudioTools` (`src/mcp/toolModules.ts:135-138`) invokes `gatePaidTool(tool.name)` for every `cost: 'paid'` call with `confirm === true`. `paidApproval.ts:55-69` checks `spendGuard`, prompts a human once per session, refuses/discards concurrent calls immediately (`waiting`/`refused`, zero queueing), and calls `recordSpend`.

## 10. MCP tools & automation surface
59 modules register 607 literal tool names (plus built-in UI automation tools `BUILTIN_TOOLS` in `studio-mcp-server.js`). Reads live from `listStudioToolModules()` + `otherTools` prop (`McpWorkspace.tsx:29-33`).

## 11. Dependencies & cross-module coupling
Every tool-enabled workspace registers into `toolModules.ts`. `McpWorkspace` subscribes via `useSyncExternalStore` (`McpWorkspace.tsx:25`). `electron/studio-mcp-server.js` should reuse `electron/sensitive-paths.js` (present in repo, currently unused here).

## 12. Overlap, duplication & consolidation targets
`livePageTools.ts:68,75,108,114` still calls `shortenDataUrls` directly even though `toolModules.ts:151-152` now applies it centrally (redundant comment noted at `livePageTools.ts:42`).

## 13. Verified bugs & defects
1. **Unchecked `resolveFileArgs` paths:** `electron/studio-mcp-server.js:91-106` checks `fs.existsSync(absolute)` and converts any local path under media/folder keys into `file://` URLs without calling `electron/sensitive-paths.js`, risking local credential/system file probing.
2. **`labelForClient` object bug:** `electron/studio-mcp-server.js:427` passes `sessions.get(context.sessionId) || null` (which is `{ name, contextId }`, see `:439`) to `labelForClient(name)` (`:47-51`), matching regexes against `"[object Object]"` and storing the raw object as `client`.
3. **200 MB body limit & no rate limiting:** `readBody` (`studio-mcp-server.js:157-167`) allows 200 MB JSON bodies per request, and `handleRequest` (`:528-545`) applies zero per-session/global request throttling.
4. **`McpWorkspace` memo bug:** `src/workspaces/McpWorkspace.tsx:32` depends on `[modulesChanged, otherTools.length]`, failing to rebuild the catalog when `otherTools` swaps entries while keeping the same array length.
5. **`shortenDataUrls` breaks binary/data-URL tools:** `src/mcp/toolModules.ts:84-99,151-152` replaces every `data:` string > 2,000 chars with text, breaking tools like `review_get_annotation_image`.
6. **Untested MCP modules:** 9 modules in `src/mcp/modules/` lack sibling `.test.ts` files (`brollTools`, `layerSplitTools`, `musicVideoTools`, `pacingTools` in this audit slice; plus `characterChatTools`, `multicamTools`, `previsTools`, `publishTools`, `videoGenTools`). Four have indirect coverage (`pacing.test.ts`, `characterChat.test.ts`, `musicVideoStore.test.ts`, `youtube.test.ts`).

## 14. Security, privacy & safety risks
Localhost binding, DNS-rebinding `Origin`/`Host` guards, `0o600` token storage, timing-safe auth, and non-queueing human paid approval are strong baselines. Adding `sensitive-paths.js` validation to `resolveFileArgs`, lowering the JSON body cap, and adding rate limits close the remaining attack surface.

## 15. Performance & scalability risks
200 MB buffered request bodies (`Buffer.concat(chunks)`) can spike main-process RAM under malformed/large calls. `sessions` caps at 200 entries (`:517`).

## 16. UX, accessibility & design-token compliance
Properly wrapped in `app-page-scroll` (`McpWorkspace.tsx:39`), uses `ActionBar`, `app-filter-row`, token chips (`pk-chip--accent`, `--warn`, `--danger`), and native `<details>` accordions.

## 17. Error handling, resilience & observability
Unknown top-level tool arguments trigger a non-fatal `_unknownParameters` warning (`toolModules.ts:148-152`). Error messages strip inline `data:` blobs and truncate at 2,000 chars (`studio-mcp-server.js:445-446`).

## 18. Testing & verification coverage
50/59 MCP modules have sibling `.test.ts` files; `electron/studio-mcp-server.test.js`, `studio-mcp-stdio.test.js`, and `mcp-client-pin.test.js` exist. **Close gaps:** add sibling tests for the 4 slice modules (`brollTools`, `layerSplitTools`, `musicVideoTools`, `pacingTools`) and remaining 5 untested modules, plus tests for `labelForClient`, `resolveFileArgs` sensitive-path blocking, and body/rate limits.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_MCP.md`. Reflect exact module/tool counts dynamically (never hand-written in `McpWorkspace`).

## 20. Data migration & compatibility
Zero saved-project migration needed; preserve `/mcp`, `/api`, `studio-connect.json`, and `STUDIO_CONNECT_FILE` contracts.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Strong security model overall; harden `resolveFileArgs`, fix `labelForClient` and `McpWorkspace` memo bug, tighten body/rate limits, support MCP image blocks, and close module test gaps.

## 22. Target architecture & shared-system reuse
Wire `electron/sensitive-paths.js` into `resolveFileArgs`, standardize image-returning tools on `__mcpContent` image blocks (bypassing `shortenDataUrls`), and enforce a shared MCP module test checklist in CI.

## 23. Concrete implementation changes
1. Reject paths matched by `electron/sensitive-paths.js` inside `resolveFileArgs` (`electron/studio-mcp-server.js:91-106`).
2. Fix `labelForClient` call at `studio-mcp-server.js:427` to pass `(sessions.get(context.sessionId) || {}).name || null`.
3. Lower `readBody` limit (`:162`, e.g. 20 MB unless explicitly chunked) and add simple sliding-window rate limiting in `handleRequest` (`:528-545`).
4. Change `McpWorkspace.tsx:32` deps from `otherTools.length` to `otherTools`.
5. Remove redundant `shortenDataUrls` calls in `livePageTools.ts` and support `__mcpContent` / explicit opt-out for image-returning tools.
6. Add sibling `.test.ts` suites for the untested modules (starting with `brollTools`, `layerSplitTools`, `musicVideoTools`, `pacingTools`).

## 24. Acceptance criteria & verification gate
Tests verify: sensitive paths fail `resolveFileArgs`; built-in tool activity logs show `'Claude Code'`/`'Codex'` instead of raw objects; oversized bodies return 413/400; `McpWorkspace` updates when `otherTools` replaces items of equal length; all untested slice modules pass `.test.ts`.

## 25. Dependencies, risks & rollout notes
Unblocks `REVIEW` (`review_get_annotation_image`), `ANALYSIS`, `B_ROLL`, `LAYER_SPLIT`, and `MUSIC_VIDEO` test parity. Very low compatibility risk.

## 26. Implementation priority
**P0** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Central agent security boundary controlling local filesystem resolution, paid spend approvals, and 600+ live tools.
