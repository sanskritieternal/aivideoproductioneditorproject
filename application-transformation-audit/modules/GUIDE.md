# GUIDE — Live Build-Bundled Guide & Tutorial Hub

> Registry: `F-090` · Status: **Fully implemented** · Action: **KEEP** · Priority: **P3** · Target: Help & Documentation

## 1. Current purpose
Serves in-app documentation (writer/user/tutorial guides, page-by-page docs, generated Reference docs, diagrams, preset ID tables, and What's New) directly from repository Markdown at build time, with optional published bundle updates and dev-only guide sync.

## 2. Entry points & routes
Built-in sidebar workspace `GUIDE` under group `HELP` (all UI modes), hosted by `src/workspaces/GuideWorkspace.tsx` (383L).

## 3. Feature inventory & registry IDs
- `F-090` (`GUIDE`): Build-time globbed Markdown docs, search, preset ID generator tables, interactive diagrams, optional remote bundle fetch, sync timeline, and dev-only `/__guide-sync` trigger.

## 4. Current status & completeness
Fully implemented and well-engineered. Reads directly from source documents and live app presets so it cannot drift from shipped behavior.

## 5. User flows & operator experience
Browse sections (`Writing a package`, `Using the app`, `Tutorials`, `Pages: ...`, `Reference`), search docs, copy preset ID tables or blocks, view diagrams, and check "What's New" since `guide_last_seen_version_v1`. In dev builds only, users can run Guide Sync to refresh generated reference files.

## 6. Architecture & file map
- UI: `src/workspaces/GuideWorkspace.tsx` (383L), `src/components/GuideDiagrams.tsx`.
- Registry & config: `src/data/guideRegistry.ts` (17L), `src/data/guideHistory.ts`, `src/config/guideSource.ts` (6L).
- Services: `src/services/guideDocs.ts`, `guideBundle.ts`, `guidePresets.ts`, `guideHistory.ts`, `guideSync.ts` (88L).

## 7. State, persistence & storage
Stores `guide_last_seen_version_v1` (`GuideWorkspace.tsx:15`), optional test override `guide_bundle_url_override` (`:32`), and dev sync keys `guide_sync_prompt_version_v1` / `guide_sync_last_result_v1` (`guideSync.ts:9-10`) in `localStorage`.

## 8. IPC, backend & filesystem boundaries
Build-time Vite `import.meta.glob` (`src/data/guideRegistry.ts:9-10`) bundles `docs/*.md`, `docs/pages/*.md`, `docs/reference/*.md`, and `CHANGELOG.md`. Optional live bundle check uses `GUIDE_BUNDLE_URL` (`src/config/guideSource.ts:6`, currently `''` — no network request). Dev-only sync posts to `/__guide-sync` (`guideSync.ts:8`, gated by `import.meta.env?.DEV` at `:13`).

## 9. AI models, routing & spend guards
None. Zero AI calls or spend exposure.

## 10. MCP tools & automation surface
None (`mcpPrefixes` not applicable). Documentation is static/bundled read-only UI.

## 11. Dependencies & cross-module coupling
Reads `WORKSPACE_NAV_GROUPS` (`GuideWorkspace.tsx:314`) to group `docs/pages/PAGE_*.md` entries dynamically by sidebar section. Exports `GUIDE_CHANGELOG` consumed by `CHANGELOG` (`ChangelogWorkspace.tsx:3`).

## 12. Overlap, duplication & consolidation targets
Clean shared registry (`guideRegistry.ts`) feeds both `GUIDE` and `CHANGELOG`. No duplication.

## 13. Verified bugs & defects
No functional bugs identified in inspected files. Minor hardening note: `guide_bundle_url_override` in `localStorage` (`GuideWorkspace.tsx:32`) allows pointing the live bundle check at arbitrary URLs if modified outside tests (keep URL validation strict if `GUIDE_BUNDLE_URL` is ever enabled).

## 14. Security, privacy & safety risks
With `GUIDE_BUNDLE_URL = ''`, the Guide makes zero external network requests. Markdown renders via `react-markdown` (no `dangerouslySetInnerHTML`), and dev sync endpoints are hidden/disabled in packaged builds (`import.meta.env?.DEV`).

## 15. Performance & scalability risks
Large generated reference pages are incrementally chunked (`BLOCKS_AT_FIRST = 40`, `BLOCKS_PER_STEP = 40` at `GuideWorkspace.tsx:60-61`), and plain table cells bypass `ReactMarkdown` (`PLAIN_CELL` check at `:54-58`) so rendering stays responsive.

## 16. UX, accessibility & design-token compliance
Uses `ActionBar`, `guide-nav` landmark (`aria-label="Guide pages"`), heading `h2` mapping so the ActionBar owns the single `h1`, and progressive chunk rendering.

## 17. Error handling, resilience & observability
Gracefully falls back to built-in docs when a published bundle is unreachable (`checkState === 'offline'`, `GuideWorkspace.tsx:297`), wraps `localStorage` access in `try/catch`, and preserves the last good guide on failed dev sync.

## 18. Testing & verification coverage
Tests live across `guideDocs`/`guideBundle`/`guideSync` conventions; CI enforces every sidebar page has a matching `docs/pages/PAGE_<ID>.md` (per `CLAUDE.md`).

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_GUIDE.md`. Matches current implementation (`import.meta.glob`, presets, optional bundle, dev-only sync).

## 20. Data migration & compatibility
Versioned `localStorage` keys fail gracefully on private/full storage. Zero schema migration risk.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**KEEP** — Exemplary build-time-coupled documentation hub requiring no architectural change.

## 22. Target architecture & shared-system reuse
Continue reusing `guideRegistry.ts` as the single build-time loader for `GUIDE` and `CHANGELOG`, and keep `docs/pages/PAGE_*.md` enforced by tests.

## 23. Concrete implementation changes
1. No urgent code changes needed.
2. Optionally restrict `guide_bundle_url_override` (`GuideWorkspace.tsx:32`) to dev/test builds or HTTPS/localhost origins if remote bundle publishing is turned on later.

## 24. Acceptance criteria & verification gate
Guide continues to load offline with zero network calls when `GUIDE_BUNDLE_URL` is `''`, matches all `docs/pages/*.md` entries against `WORKSPACE_NAV_GROUPS`, and keeps `/__guide-sync` hidden in packaged builds.

## 25. Dependencies, risks & rollout notes
Zero blocking dependencies; keep `import.meta.glob` patterns aligned when adding new doc folders.

## 26. Implementation priority
**P3** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Maintain as-is; already meets target architecture.
