# REVIEW — Director Review, Annotations & Naming Templates

> Registry: `F-088` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P1** · Target: Unified Review & QC Hub

## 1. Current purpose
Provides the director-facing review screen for scoring/commenting on the concept, shots, and videos, attaching flattened markup annotations to shot assets, issuing change requests (auto-generating shot tasks), and configuring project file-naming templates.

## 2. Entry points & routes
Built-in sidebar workspace `REVIEW` (label `Director`) under group `REVIEW` (`Std`/`Pro` modes, role-gated), hosted by `src/workspaces/ReviewWorkspace.tsx` (761L).

## 3. Feature inventory & registry IDs
- `F-088` (`REVIEW`): Feedback scores/notes (`directorFeedback`), change requests (`changeRequests`), shot tasks (`shotTasks`), canvas markup annotations (`shotAnnotations`), project naming templates, and `review_*` MCP tools.

## 4. Current status & completeness
Partially implemented. Core review reducers, markup saving, naming templates, and `reviewTools.ts` work cleanly. Gaps: `ReviewWorkspace` lacks `app-page-scroll`, legacy `ReviewData` fields sit unused/unrendered, `review_get_annotation_image` is broken by central `shortenDataUrls`, and Vision Review findings are disconnected from Director Review.

## 5. User flows & operator experience
Filter shot assets (images/sketches/videos), click to preview or draw markup annotations, score shots 1–10 with notes, create structured change requests (`must`/`should`/`small`, place/evidence/effect/fix/shots), and set the project naming template.

## 6. Architecture & file map
- UI: `src/workspaces/ReviewWorkspace.tsx` (761L).
- Shared logic: `src/services/reviewLogic.ts` (298L).
- Types: `src/types.ts:2346-2356` (`ReviewData`).
- MCP: `src/mcp/modules/reviewTools.ts` (364L, houses both `review_*` and `REQUESTS_TOOL_MODULE`).
- Disconnected sibling: `src/services/visionClipReview.ts`, `visionReview.ts`, `visionReviewHistory.ts`, `visionReviewProviders.ts`.

## 7. State, persistence & storage
Stored on the project's `reviewData` (`ReviewData`) and `namingTemplates`. Flattened annotation PNGs save inline as `imageUrl` data URLs inside `shotAnnotations` (`reviewTools.ts:227`, `reviewLogic.ts:177-196`).

## 8. IPC, backend & filesystem boundaries
Pure renderer state and project-JSON persistence; no dedicated Electron IPC handler. `review_set_annotation` converts non-data URLs via `urlToPayload` + `payloadToDataUrl` (`reviewTools.ts:227`).

## 9. AI models, routing & spend guards
No direct AI calls inside `ReviewWorkspace.tsx`. Automated visual QC lives separately in `src/services/visionClipReview.ts` / `visionReview.ts` with zero integration back into `ReviewWorkspace.tsx` or `reviewData.changeRequests`.

## 10. MCP tools & automation surface
`src/mcp/modules/reviewTools.ts` registers `review_*` tools (incl. annotation CRUD, feedback, change requests, and naming templates) plus `REQUESTS_TOOL_MODULE`. `review_get_annotation_image` (`:251-269`) promises to return the markup image as a data URL (or saved path).

## 11. Dependencies & cross-module coupling
Shares `src/services/reviewLogic.ts` directly with `REQUESTS` (`RequestsWorkspace.tsx`) and `src/mcp/modules/reviewTools.ts`. Naming templates feed file-saving paths across generation/export tools.

## 12. Overlap, duplication & consolidation targets
`ReviewData` (`src/types.ts:2346-2356`) carries 5 legacy fields (`reviewSets`, `variants`, `comments`, `decisions`, `tasks`) normalized in `reviewLogic.ts:29-33` but never rendered in `ReviewWorkspace.tsx`. Vision Review findings overlap conceptually with director change requests and should feed them as draft requests.

## 13. Verified bugs & defects
1. **Missing `app-page-scroll`:** `src/workspaces/ReviewWorkspace.tsx:266` wraps the page in `<div className="studio-workspace review-workspace h-full overflow-y-auto px-6 py-6">` instead of `app-page-scroll`, diverging from CLAUDE.md layout rules.
2. **`review_get_annotation_image` broken by `shortenDataUrls`:** `src/mcp/modules/reviewTools.ts:251-269` returns `{ annotation, imageUrl: entry.imageUrl ?? null }`, but `collectStudioTools` (`src/mcp/toolModules.ts:84-99,151-152`) replaces any `data:` string over 2,000 characters with a text placeholder (`"(embedded ..., too large to inline...)"`), breaking agent image retrieval.
3. **Unrendered legacy `ReviewData` fields:** `reviewSets`, `variants`, `comments`, `decisions`, and `tasks` (`src/types.ts:2347-2351`, `reviewLogic.ts:29-33`) are initialized on every project but ignored by `ReviewWorkspace.tsx`.
4. **Disconnected Vision Review:** `src/services/visionClipReview.ts` / `visionReview.ts` have zero references in `ReviewWorkspace.tsx`; QC findings cannot flow directly into review requests or tasks.

## 14. Security, privacy & safety risks
Inline data URL annotations inflate project JSON and risk hitting serialization limits on heavy markup sessions. `review_get_annotation_image` should avoid leaking raw arbitrary disk paths outside the project folder when returning saved paths.

## 15. Performance & scalability risks
Storing flattened annotation PNGs as base64 data URLs inside `project.json` slows autosave/load and duplicates memory in React state.

## 16. UX, accessibility & design-token compliance
Root lacks `app-page-scroll` (`ReviewWorkspace.tsx:266`), causing inconsistent scrollbar styling and spacing compared to `RequestsWorkspace.tsx:61`. Preview uses clickable `<video>`/`<img>` cards (`:247-261`); keyboard activation should match button semantics.

## 17. Error handling, resilience & observability
`reviewLogic.ts` validates non-empty target names (`:124`) and missing task IDs (`:170`). `reviewTools.ts` validates shot existence and annotation presence (`:223,246,266`).

## 18. Testing & verification coverage
`src/mcp/modules/reviewTools.test.ts` exists. Gaps: no test asserting `review_get_annotation_image` returns a usable MCP image block or disk path after `collectStudioTools` executes `shortenDataUrls`, and no layout check ensuring `ReviewWorkspace` uses `app-page-scroll`.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_REVIEW.md`. Update once Vision Review draft requests and saved annotation paths land.

## 20. Data migration & compatibility
Keep legacy `ReviewData` fields accepted on load during migration so older projects open cleanly; confirm whether any external tool or Script Generator field guide (`src/scriptgen/fieldGuide.ts`) references them before removal.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Fix `app-page-scroll`, repair `review_get_annotation_image` output via MCP image block or disk path, reconcile legacy `ReviewData` fields, and bridge Vision Review findings as draft requests.

## 22. Target architecture & shared-system reuse
Persist shot annotation PNGs on disk under project media/review assets (referencing relative path/URL), return `__mcpContent` image blocks (like `project_view_image`, noted at `studio-mcp-server.js:441`), and pipe `VisionReviewResult` issues into `addChangeRequest` as unapproved drafts.

## 23. Concrete implementation changes
1. Add `app-page-scroll` at `src/workspaces/ReviewWorkspace.tsx:266` (verify dark/light at 1600 and 1024 px).
2. Fix `review_get_annotation_image` (`src/mcp/modules/reviewTools.ts:251-269`) to save/return a project file path or emit an MCP `__mcpContent` image block bypassing `shortenDataUrls`.
3. Audit/reconcile unused `ReviewData` fields (`reviewSets`, `variants`, `comments`, `decisions`, `tasks`) with `src/types.ts:2347-2351` and `reviewLogic.ts:29-33`.
4. Add a one-click import from `visionClipReview` history findings into draft `changeRequests`.

## 24. Acceptance criteria & verification gate
`review_get_annotation_image` returns readable image content (never the placeholder string) through `collectStudioTools`. `ReviewWorkspace` scrolls through `app-page-scroll`. Vision Review findings convert cleanly into reviewable change requests.

## 25. Dependencies, risks & rollout notes
Coordinate MCP image-block handling with `MCP` (`toolModules.ts`). Low risk; preserve backward compatibility for existing inline annotations on load.

## 26. Implementation priority
**P1** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Broken MCP annotation retrieval and missing layout compliance affect core director-agent workflows.
