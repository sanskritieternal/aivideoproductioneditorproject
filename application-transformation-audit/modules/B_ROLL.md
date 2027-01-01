# B_ROLL — B-roll Finder (Stock & AI Clips)

> Registry: `F-083` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Short-Form Production Suite

## 1. Current purpose
Reads spoken lines from a timeline clip or project script, lets the user search free stock video (Pexels/Pixabay) or generate AI B-roll clips, and places chosen clips on a track above the main timeline clip with provenance metadata.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:103-111` under group `EDITING` with all UI modes enabled, `mcpPrefixes: ['broll_']`, and lazy import `../broll/BrollWorkspace`.

## 3. Feature inventory & registry IDs
- `F-083` (`B_ROLL`): Read clip/script lines, transcribe missing speech, AI visual suggestions per line, stock video search & download with attribution/licence, AI video generation, timeline placement above main clip, and `broll_*` MCP tools.

## 4. Current status & completeness
Partially implemented. Core workflow, stock downloads, spend checks, and MCP tool definitions are wired; however, a Windows-only `file:///` slice breaks POSIX local clip transcription, and `brollTools.ts` lacks a unit test.

## 5. User flows & operator experience
Select a timeline clip (or project script), optionally hear speech or ask AI to suggest B-roll queries per line, search Pexels/Pixabay, download and place clips above the main track, or generate an AI clip into the media bin and place it via `place_again`.

## 6. Architecture & file map
- UI: `src/broll/BrollWorkspace.tsx`, `src/broll/brollIcon.ts`.
- Domain/store: `src/broll/brollApp.ts` (84L), `brollLines.ts`, `brollSession.ts`, `brollTypes.ts`, `stockProviders.ts`.
- MCP: `src/mcp/modules/brollTools.ts` (28L, `createLivePageModule`).

## 7. State, persistence & storage
Singleton `brollStore()` (`src/broll/brollApp.ts:82-83`) holds in-memory session state. Downloaded stock videos are saved locally by `window.electron.stockVideo.download` with source, author, licence, and URL metadata attached to placed media items.

## 8. IPC, backend & filesystem boundaries
Uses `window.electron.stockVideo` (`download`, `onProgress`) for fetching stock files and `window.electron.clipping.audioPart` (`brollApp.ts:44,50`) for extracting audio ranges before transcription. Falls back to `transcribeClipWordTimings(media)` if not a local path or outside Electron (`:46`).

## 9. AI models, routing & spend guards
`brollApp.ts:68-75` routes `hear` through `hearingRoute(0)`, `text` through `textRoute()`, and video generation through `spendProvider(routeId)` (`fal`, `gemini`, or custom), enforcing `checkSpend`/`recordSpend`. `videoPrice()` displays cost estimates before paid video generation; custom endpoints are labeled free/unknown.

## 10. MCP tools & automation surface
`src/mcp/modules/brollTools.ts:7-28` registers 9 live-page tools (`broll_get_state`, `broll_set_settings` plus 9 actions): `read_clip`, `read_script`, `hear_clip` (paid), `suggest` (paid), `choose_line`, `search`, `place_video` (`producesMedia`), `place_again`, `make_clip` (paid).

## 11. Dependencies & cross-module coupling
- Imports `hearingRoute`, `textRoute` from `src/clipping/clippingApp.ts:3` (`brollApp.ts:3`, `BrollWorkspace.tsx:3`).
- Imports `planParts`, `joinParts`, `wordsOfPart` from `src/clipping/transcriptParts.ts` and `localFileUrl` from `src/clipping/clipTypes.ts`.
- Uses `getBulkRoute`/`routesFor` (`src/services/bulkQueueRoutes.ts`).

## 12. Overlap, duplication & consolidation targets
Should import `hearingRoute`/`textRoute` from the extracted `src/services/studioRoutes.ts` and replace its ad-hoc `localPath` URL parser with a shared cross-platform `filePathOf()` utility handling both Windows (`file:///C:/...`) and POSIX (`file:///Users/...`).

## 13. Verified bugs & defects
1. **POSIX `file://` parsing bug:** `src/broll/brollApp.ts:28` computes `url.startsWith('file:///') ? decodeURIComponent(url.slice(8)) : ''`. On macOS/Linux, `file:///Users/a/v.mp4` becomes `Users/a/v.mp4` (missing leading `/`), causing `clipping.audioPart` to fail on local paths.
2. **Untested MCP module:** `src/mcp/modules/brollTools.ts` has no sibling `brollTools.test.ts`.
3. **Unscoped `runItems` / hub coupling:** Depends on `clippingApp.ts` hub and omits `runItems` tracking on multi-line batch operations.

## 14. Security, privacy & safety risks
Stock downloads delegate to main-process `stockVideo.download` rather than unrestricted renderer writes; paid actions are marked `cost: 'paid'` in `brollTools.ts` and guarded by `paidGuard`/`paidApproval`. Keep attribution/licence metadata attached to every placed stock clip.

## 15. Performance & scalability risks
`hear` iterates audio parts sequentially (`for (const part of plan)` at `brollApp.ts:49-53`) rather than respecting cloud provider concurrency; long clips without saved word timings block line reading until complete.

## 16. UX, accessibility & design-token compliance
`brollTools.ts` exposes live-page state via `createLivePageModule` so UI and agent actions share handlers; `PriceLine` shows cost estimates prior to AI clip generation.

## 17. Error handling, resilience & observability
`fetchFile` unsubscribes progress listeners in `finally` (`brollApp.ts:40`). `hear` throws explicit errors when `clipping.audioPart` fails (`:51`), and `makeVideo` checks `route.unavailableReason()` before spending (`:64-65`).

## 18. Testing & verification coverage
`src/broll/broll.test.ts` exists. **Missing:** `src/mcp/modules/brollTools.test.ts` and a cross-platform test verifying `localPath` on Windows (`file:///C:/dir/a%20b.mp4`), POSIX (`file:///Users/a/v.mp4`), and non-file URLs.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_B_ROLL.md`. Verify no docs promise macOS/Linux chunked transcription until the `url.slice(8)` fix lands.

## 20. Data migration & compatibility
No persistent schema changes required; fixing `localPath` fixes runtime path resolution without altering saved media URLs.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Small, targeted fixes for POSIX path correctness, routing decoupling, and MCP unit test coverage.

## 22. Target architecture & shared-system reuse
Reuse shared `filePathOf(url)` (matching `fileURLToPath` semantics without Node-only imports in renderer), shared `src/services/studioRoutes.ts`, and `createLivePageModule` testing helpers.

## 23. Concrete implementation changes
1. Replace `localPath` in `src/broll/brollApp.ts:28` with a cross-platform `filePathOf()` helper preserving leading `/` on POSIX while stripping `/` before Windows drive letters (`/^\/[A-Za-z]:/`).
2. Add `src/mcp/modules/brollTools.test.ts` covering all 9 actions, paid annotations, and stubbed live handlers.
3. Switch `brollApp.ts:3` and `BrollWorkspace.tsx:3` imports to `src/services/studioRoutes.ts`.

## 24. Acceptance criteria & verification gate
Unit tests verify: `filePathOf('file:///Users/a/v.mp4') === '/Users/a/v.mp4'`, `filePathOf('file:///C:/a/v.mp4') === 'C:/a/v.mp4'`, non-`file://` returns `''`, and `brollTools.test.ts` passes in `npm test`.

## 25. Dependencies, risks & rollout notes
Depends only on adding/reusing `filePathOf` and `studioRoutes.ts`. Trivial rollout with zero migration risk.

## 26. Implementation priority
**P2** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Quick cross-platform bug fix plus MCP test gap closure.
