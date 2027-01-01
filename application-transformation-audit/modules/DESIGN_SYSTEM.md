# DESIGN_SYSTEM — Design System Viewer & Token Enforcement Tests

> Registry: `F-094` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P3** · Target: Design System

## 1. Current purpose
Displays live CSS design tokens (colours, type scale, spacing, radii), design-style switchers (Vivid/Calm/Classic), shared button variants, and UI rules directly inside the running app, backed by automated regression tests enforcing shrinking raw-hex and `!important` caps.

## 2. Entry points & routes
Built-in sidebar workspace `DESIGN_SYSTEM` under group `HELP` (`Pro` mode), hosted by `src/workspaces/DesignSystemWorkspace.tsx` (172L).

## 3. Feature inventory & registry IDs
- `F-094` (`DESIGN_SYSTEM`): Live theme (`dark`/`light`) and design-style switcher, live `getComputedStyle` token viewer, button samples, design rules, `pageHues.ts` color mapping, and `designTokens.test.ts` CI guardrails.

## 4. Current status & completeness
Fully implemented with strong CI enforcement. Minor drift: `DesignSystemWorkspace.tsx` hand-lists a partial subset of CSS tokens instead of reading from stylesheets/config, and `pageHues.ts` omits explicit entries for Help (and Script Generator / Previs) pages, relying on group fallbacks.

## 5. User flows & operator experience
Open Help → Design system (Pro mode), toggle Dark/Light theme, switch app design style (saved locally), inspect computed CSS variable values, and review button rules before building UI.

## 6. Architecture & file map
- UI: `src/workspaces/DesignSystemWorkspace.tsx` (172L).
- Config & service: `src/config/designStyles.ts`, `src/services/designStyle.ts`, `src/config/pageHues.ts` (21L).
- Enforcement & docs: `src/config/designTokens.test.ts` (105L), `index.css`, `DESIGN.md`.

## 7. State, persistence & storage
Selected design style persists via `saveDesignStyle(id)` (`DesignSystemWorkspace.tsx:76`) and applies to `document.body`; theme delegates to `onSelectTheme`. Token values are read dynamically on `requestAnimationFrame` via `getComputedStyle(document.body)` (`:51-62`).

## 8. IPC, backend & filesystem boundaries
Pure renderer UI reading live DOM styles. `designTokens.test.ts` runs in Node (`node:test`) scanning `src/**/*.tsx`, `src/**/*.css`, `index.css`, and `DESIGN.md`.

## 9. AI models, routing & spend guards
None. Zero AI calls or spend exposure.

## 10. MCP tools & automation surface
None. Read/preview settings workspace.

## 11. Dependencies & cross-module coupling
Consumes `DESIGN_STYLES` (`src/config/designStyles.ts`) and `ActionBar` (`src/components/calm/CalmParts.tsx`). `src/config/pageHues.ts` maps workspace/group IDs to Vivid hue tokens (`violet`, `blue`, `teal`, `green`, `amber`, `pink`).

## 12. Overlap, duplication & consolidation targets
`COLOURS` (12 items), `TYPE` (7), `SPACE` (5), and `RADII` (3) in `src/workspaces/DesignSystemWorkspace.tsx:12-34` are hand-maintained arrays rather than derived from `index.css` / `designStyles.ts`, violating the spirit of `CLAUDE.md` ("do not add hand-written lists").

## 13. Verified bugs & defects
1. **Partial hand-written token list:** `src/workspaces/DesignSystemWorkspace.tsx:12-34` hard-codes 12 colour, 7 type, 5 space, and 3 radius variable names; newly added CSS tokens never appear on the page automatically.
2. **Missing explicit page hue keys:** `src/config/pageHues.ts:4-14` omits Help pages (`GUIDE`, `CHANGELOG`, `ERROR_LOG`, `MCP`, `DESIGN_SYSTEM`), `PREVIS`, and `SCRIPT_GEN_*` IDs (they silently fall back to `hueOfGroup(groupId)` at `:21`, so all Help items share `violet`).
3. **Remaining legacy CSS debt:** `src/config/designTokens.test.ts:12` still permits `hexColoursInComponents: 317` and `importantInIndexCss: 86` (ratcheted down over time; must only decrease).

## 14. Security, privacy & safety risks
None. Strictly local CSS inspection and style preference persistence.

## 15. Performance & scalability risks
`useTokens` reads computed properties inside one `requestAnimationFrame` on theme/style changes (`DesignSystemWorkspace.tsx:53-59`). Negligible runtime cost.

## 16. UX, accessibility & design-token compliance
Properly wrapped in `app-page-scroll` (`DesignSystemWorkspace.tsx:78`), uses `ActionBar`, `role="group"` / `aria-pressed` on theme and style buttons (`:81-96`), and checks root overflow rules globally via `designTokens.test.ts:88-105`.

## 17. Error handling, resilience & observability
`designTokens.test.ts` enforces: no new hard-coded hex colors in `.tsx`, no font sizes under `13px`, single definitions of `.app-button`/`.app-primary`/`.app-secondary`/`.app-quiet`, `DESIGN.md` table parity with `index.css` & default style, and no hidden vertical overflow on `*Workspace.tsx` roots (exempting only `brand-kit`).

## 18. Testing & verification coverage
Strong automated test suite in `src/config/designTokens.test.ts:1-105` (9 assertions). Note: no test checks that `DesignSystemWorkspace` displays every token listed in `DESIGN.md` / `designStyles.ts`.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_DESIGN_SYSTEM.md`; token reference lives in `DESIGN.md` (verified against `index.css` by test).

## 20. Data migration & compatibility
Zero project schema impact; CSS variable names remain stable.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Derive displayed token lists directly from `index.css` / `designStyles.ts`, optionally assign explicit hues in `pageHues.ts`, and keep ratcheting down `LIMITS` in `designTokens.test.ts`.

## 22. Target architecture & shared-system reuse
Expose structured token metadata from `src/config/designTokens.ts` (or inspect `document.styleSheets` / `index.css` via raw/glob check) shared by `DesignSystemWorkspace.tsx`, `DESIGN.md` sync test, and UI docs.

## 23. Concrete implementation changes
1. Replace the hand-written `COLOURS`/`TYPE`/`SPACE`/`RADII` arrays (`DesignSystemWorkspace.tsx:12-34`) with a live list derived from `styleVariables` / `DESIGN.md` token metadata so new tokens appear automatically.
2. Add explicit entries to `src/config/pageHues.ts:4-14` for Help pages (`GUIDE`, `CHANGELOG`, `ERROR_LOG`, `MCP`, `DESIGN_SYSTEM`) if distinct Vivid hues are desired, plus `PREVIS` and `SCRIPT_GEN_*`.
3. Continue lowering `hexColoursInComponents` (317) and `importantInIndexCss` (86) in `src/config/designTokens.test.ts:12` opportunistically as workspaces are refactored.

## 24. Acceptance criteria & verification gate
Test asserts every `--app-*` token declared in `DESIGN.md` / `index.css` appears in `DesignSystemWorkspace`. `designTokens.test.ts` passes with caps strictly `<= 317` and `<= 86`.

## 25. Dependencies, risks & rollout notes
Pure UI/test hygiene improvement with zero runtime migration risk. Verify UI in dark and light modes at 1600 and 1024 px (`node scripts/audit-ui-pages.mjs`).

## 26. Implementation priority
**P3** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Automated guardrails already work; polish eliminates partial token listing and Help hue gaps.
