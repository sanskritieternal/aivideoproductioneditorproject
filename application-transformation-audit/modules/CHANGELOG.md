# CHANGELOG — Live Release History Viewer

> Registry: `F-091` · Status: **Fully implemented** · Action: **KEEP** · Priority: **P3** · Target: Help & Documentation

## 1. Current purpose
Renders the app's searchable, filterable release history directly from `CHANGELOG.md` and `package.json` version (`APP_VERSION`), ensuring displayed notes never drift from the shipped build.

## 2. Entry points & routes
Built-in sidebar workspace `CHANGELOG` under group `HELP` (all UI modes), hosted by `src/workspaces/ChangelogWorkspace.tsx` (72L).

## 3. Feature inventory & registry IDs
- `F-091` (`CHANGELOG`): Live `GUIDE_CHANGELOG` viewer, text search, change-kind filter (`CHANGE_KINDS`), pagination (`PAGE = 15`), and current-version badge (`APP_VERSION`).

## 4. Current status & completeness
Fully implemented. Zero hand-written release entries, clean pagination, proper `app-page-scroll` layout, and automated sync enforcement via `appVersion.test.ts`.

## 5. User flows & operator experience
Open Help → Changelog, search releases (e.g. voice, export, version number), filter by kind of change, inspect Markdown-formatted release groups, and click "Show older releases" to load 15 more at a time.

## 6. Architecture & file map
- UI: `src/workspaces/ChangelogWorkspace.tsx` (72L).
- Data & filter: `src/data/guideRegistry.ts` (`GUIDE_CHANGELOG`), `src/config/appVersion.ts` (`APP_VERSION`), `src/services/changelogView.ts` (`CHANGE_KINDS`, `filterChangelog`).

## 7. State, persistence & storage
Pure ephemeral React state (`query`, `kind`, `shown`). Zero `localStorage`, IndexedDB, or disk writes.

## 8. IPC, backend & filesystem boundaries
Build-time bundled via `import.meta.glob('../../CHANGELOG.md')` in `src/data/guideRegistry.ts:10`. Zero IPC or network calls.

## 9. AI models, routing & spend guards
None. Zero AI calls or spend exposure.

## 10. MCP tools & automation surface
None. Read-only help view.

## 11. Dependencies & cross-module coupling
Reuses `GUIDE_CHANGELOG` from `src/data/guideRegistry.ts` (shared with `GUIDE`), `APP_VERSION` from `src/config/appVersion.ts`, and `ActionBar` from `src/components/calm/CalmParts.tsx`.

## 12. Overlap, duplication & consolidation targets
None. Properly obeys `CLAUDE.md` rule prohibiting hand-written changelog lists in components.

## 13. Verified bugs & defects
None verified in `ChangelogWorkspace.tsx:1-72`.

## 14. Security, privacy & safety risks
Renders Markdown through `react-markdown` without raw HTML injection. Zero credentials, external URLs, or local file access.

## 15. Performance & scalability risks
Paginated to `PAGE = 15` entries at a time (`ChangelogWorkspace.tsx:8,43`), keeping DOM size small even as `CHANGELOG.md` grows across releases.

## 16. UX, accessibility & design-token compliance
Uses `app-page-scroll`, `app-page`, `ActionBar`, `app-filter-row` with `role="group"` / `aria-pressed`, labeled search input, and token-based `app-card` / `guide-badge` classes (`ChangelogWorkspace.tsx:18-65`).

## 17. Error handling, resilience & observability
Displays a clear empty message ("No release matches. Try fewer words.") when filters return zero entries (`:42`).

## 18. Testing & verification coverage
Backed by `src/config/appVersion.test.ts` (verifies `CHANGELOG.md` matches `package.json` version with zero gaps, per `CLAUDE.md`).

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_CHANGELOG.md`. Fully aligned with shipped code.

## 20. Data migration & compatibility
Stateless viewer; no migration needed.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**KEEP** — Clean reference implementation of a live build-derived Help page.

## 22. Target architecture & shared-system reuse
Preserve direct `GUIDE_CHANGELOG` + `APP_VERSION` wiring with zero component-level hardcoding.

## 23. Concrete implementation changes
None required.

## 24. Acceptance criteria & verification gate
Continues rendering `GUIDE_CHANGELOG` and `APP_VERSION` directly with zero hard-coded entries, passing `src/config/appVersion.test.ts`.

## 25. Dependencies, risks & rollout notes
Zero risk or blocking dependencies.

## 26. Implementation priority
**P3** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Complete and clean; no changes needed.
