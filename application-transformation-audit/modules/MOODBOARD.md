# MOODBOARD — Categorized Moodboard Infinite Canvas

<!-- Broken (F-040) | IMPROVE | P0 | Unified Visual Moodboard (CON-02) | Dropped connectors on save/load, legacy moodboard split-brain, double wheel listener, nested span role=button -->

## 1. Current purpose
An infinite pan/zoom visual moodboard canvas organized into category boards (lighting, composition, custom boards, etc.), supporting image/text cards, connectors between items, marquee multi-select, drag-to-board recategorization, Wikimedia Commons search, and video-frame extraction.

## 2. Entry points and ownership
- **Sidebar route**: `MOODBOARD` in `src/App.tsx:10438-10439` → `MoodboardWorkspace`.
- **Assistant tool**: `researchMoodboardFrames` (`src/App.tsx:7322,8079-8185`) writes into `storyBible.categorizedMoodboard` (`addMoodboardResearchItems`, `L7044-7084`).
- **Competing legacy writer**: `src/workspaces/project-hub/useMoodboard.ts:56,64,67,76,420` (used by `ProjectHub/ScriptPhase.tsx`) still reads/writes **`storyBible.moodboard`**!
- **Owner**: `src/workspaces/MoodboardWorkspace.tsx` + `src/data/moodboardTypes.ts` + `src/services/moodboardResearchService.ts`.

## 3. Core workflows and user journeys
- Pan/zoom canvas (pinch, Ctrl/Cmd+wheel, zoom buttons), marquee select, drag/resize/z-order cards, quick-add URL or text notes, draw directional connectors between cards (`connectFrom`).
- Create/rename/delete custom category boards (`mood-sidebar`, `MoodboardWorkspace.tsx:940-970`) and drag selected cards onto sidebar boards.
- Research import drawer (`L971-980+`): search Wikimedia Commons or extract still frames from direct video URLs.
- Preview full image with fallback state when remote images fail CORS/hotlink (`failedImageIds`, `L123`).

## 4. Source files and code footprint
- `src/workspaces/MoodboardWorkspace.tsx` (1,298 L; 1,217 non-blank) — canvas, sidebar, research drawer, modals.
- `src/data/moodboardTypes.ts` (199 L) — `CategorizedMoodboard`, `MoodboardItem`, `createDefaultCategorizedMoodboard`.
- `src/services/moodboardResearchService.ts` (204 L) — Wikimedia Commons & video-frame research.
- `src/workspaces/project-hub/useMoodboard.ts` (420+ L) — legacy `storyBible.moodboard` writer.
- Persistence: `src/services/projectService.ts:1255-1287` (save) and `:1819-1832` (load).

## 5. State, persistence, and storage model
- Stored inside `storyBible.categorizedMoodboard` (and legacy `storyBible.moodboard`) in `project.json`.
- **P0 data loss — `connectors` dropped on EVERY save & load**:
  - Save (`src/services/projectService.ts:1284-1287`): writes `{ categories: catMoodboard.categories, items: savedItems }` — **`connectors` is completely omitted!**
  - Load (`src/services/projectService.ts:1823-1831`): reconstructs `{ categories: ..., items: ... }` — **`connectors` is completely omitted again!**
- **P0 split-brain**: `MoodboardWorkspace.tsx:142-156` reads legacy `storyBible.moodboard` *only* when `storyBible.categorizedMoodboard` is falsy; the very first edit runs `updateBoard` (`L158-163`), initializing `createDefaultCategorizedMoodboard()` (**empty `items`!**) and **silently hiding every legacy `ScriptPhase` image forever**!

## 6. Data contracts and schemas
- `CategorizedMoodboard`: `{ categories, items, connectors? }`.
- Legacy `storyBible.moodboard`: `Array<{ id, url, label? }>`.
- `fieldGuide.ts`: `categorizedMoodboard` is `written` (Script Generator writes notes into it); `moodboard` is `skipped('legacy')`.

## 7. Cross-module dependencies and integrations
- `ProjectHub/ScriptPhase.tsx` via `useMoodboard.ts` writes legacy `storyBible.moodboard`.
- `App.tsx` `researchMoodboardFrames` assistant tool and `NotebookLMWorkspace` (`onOpenMoodboard`) target `categorizedMoodboard`.
- `projectService.ts` extracts remote/data/blob images to `media/images/moodboard/<cat>/<id>.<ext>` during save (`L1270-1283`).

## 8. AI, prompt, and model usage
- No direct LLM calls inside `MoodboardWorkspace.tsx` (AI research enters via `App.tsx:8079` `researchMoodboardFrames` assistant tool).

## 9. IPC, Electron, and external boundaries
- Remote Wikimedia search and video-frame extraction (`moodboardResearchService.ts`).
- `projectService.ts:1272` calls `fetchAsset(item.url, api)` for any `http:`/`https:`/`data:`/`blob:`/`file:` item during save; one failing CORS/404 image can abort the moodboard save loop (`L1260-1283` has no per-item `try/catch`!).

## 10. Feature registry alignment
- **`F-040`** (*Categorized Moodboard Infinite Canvas*): **`Broken` / `IMPROVE` / `P0`**. Evidence: `MoodboardWorkspace.tsx:142,161,711,736,949,959`; `src/services/projectService.ts:1255-1287,1823-1831`.
- Consolidation blueprint: **`CON-02`** (*Unified Visual Moodboard*, **P0**).

## 11. Current implementation status
- **Broken (P0 data loss)** — active connector deletion on every project save/load, silent hiding of legacy `ScriptPhase` moodboard images, double wheel handler, and invalid nested interactive HTML.

## 12. Verified strengths and reusable assets
- Rich canvas feature set: 15+ category boards, marquee select, drag-to-board, Wikimedia Commons + video-frame import, per-category viewport memory (`viewportsRef`).
- `failedImageIds` gracefully explains CORS/hotlink broken images instead of blank icons.
- `fieldGuide.ts` already recognizes `categorizedMoodboard` as canonical and `moodboard` as `legacy`.

## 13. Bugs, broken paths, and silent failures
- **P0 — `connectors` silently dropped on save (`projectService.ts:1284-1287`) AND load (`L1823-1831`)**: users wire relationships between reference cards, save, reopen, and every connector vanishes permanently.
- **P0 — Legacy `storyBible.moodboard` split-brain**: `useMoodboard.ts:56,64,67,76,420` writes `storyBible.moodboard`. `MoodboardWorkspace.tsx:142-156` shows those items only while `categorizedMoodboard` is absent, then `updateBoard` (`L158-163`) writes `updater(prev.categorizedMoodboard || createDefaultCategorizedMoodboard())`, discarding all legacy items from view!
- **Double wheel listener (`MoodboardWorkspace.tsx:711,727-737,1063`)**: both React `onWheel={handleWheel}` (`L1063`) AND native `stage.addEventListener('wheel', handler, { passive: false })` (`L736`) run the exact same zoom/pan math on every wheel event — **doubling** scroll speed and zoom factor (calling `setViewport` and `zoomAround` twice per tick!).
- **Nested interactive `<span role="button">` (`MoodboardWorkspace.tsx:959`)**: the custom-board delete control is a `<span role="button">` nested *inside* `<button className="mood-sidebar__item">` (`L943-968`), invalid HTML/ARIA with broken keyboard access (no `tabIndex`, no `onKeyDown` Enter/Space).
- **Per-item save fragility**: `projectService.ts:1272` has no per-item error isolation inside the `for` loop — a single unreachable external URL aborts saving the remaining moodboard images.

## 14. Security, privacy, and URL/input validation
- Quick-add URL and research URL imports should validate `https:`/`http:` (or safe `data:image/`/`blob:`) before rendering or calling `fetchAsset`.
- `fetchAsset` on arbitrary user-entered `file:` or internal URLs relies on Electron/service guards — restrict strictly.

## 15. Cost, spend-guard, and quota exposure
- Zero direct AI spend; remote image downloads consume bandwidth and project disk space.

## 16. Performance, memory, and scalability issues
- Firing `zoomAround` / `setViewport` **twice** per wheel tick doubles React re-renders during trackpad pan/zoom.
- `MoodboardWorkspace.tsx` is a 1,298-line monolith holding canvas, sidebar, research panel, and modals in one file.

## 17. Duplication and architectural overlap
- Dual moodboard data model (`storyBible.moodboard` vs `storyBible.categorizedMoodboard`), targeted by **`CON-02`**.
- Duplicate wheel logic (`handleWheel` at `L711` vs `handler` at `L727`).
- Wikimedia/image research overlaps `ProjectResearchPanel` (`NOTEBOOKLM`).

## 18. Missing capabilities and UX/accessibility gaps
- No undo/redo for card moves, deletes, or connector changes.
- Nested `<span role="button">` lacks keyboard activation and `aria-label`.
- No migration toast informing users that legacy `ScriptPhase` images were merged into `Uncategorized`.

## 19. Testing and verification coverage
- Missing roundtrip test in `projectService` verifying `categorizedMoodboard.connectors` survives save → load.
- Missing unit test for idempotent `ensureCategorizedMoodboard(storyBible)` migration and single wheel-event delta.

## 20. Target-state design and ownership
- Implement **`CON-02`**: one canonical `storyBible.categorizedMoodboard` with pure `ensureCategorizedMoodboard(storyBible)` migrating legacy `storyBible.moodboard` items deterministically (`id: legacy-mb-<id>`, category `'uncategorized'`).
- Preserve `connectors` in both save and load paths of `projectService.ts`, with per-item `try/catch` tolerance on `fetchAsset`.
- Remove duplicate React `onWheel={handleWheel}` (`L1063`), keeping only the non-passive native listener.
- Replace `<button>` + nested `<span role="button">` (`L943-968`) with a flex row holding sibling `<button>` controls.

## 21. Consolidation and integration actions
- **`CON-02`**: refactor `src/workspaces/project-hub/useMoodboard.ts` to read/write `storyBible.categorizedMoodboard` (`'uncategorized'` / filtered view) and stop writing legacy `storyBible.moodboard`.

## 22. Migration and backward compatibility
- Run `ensureCategorizedMoodboard` idempotently on load and before any `updateBoard` write; guard with `legacy-mb-<id>` prefix so migration never duplicates.
- Retain `storyBible.moodboard` read-only until v3 project schema cleanup.

## 23. Open questions and owner decisions
- When deleting a custom category board, should contained items move to `uncategorized` (safe) or be deleted after confirmation?
- Keep `connectors` cross-category or strictly same-category?

## 24. Risks and edge cases
- Existing projects where a user edited `MoodboardWorkspace` after uploading in `ScriptPhase` still hold orphaned legacy URLs in `storyBible.moodboard` — `ensureCategorizedMoodboard` will safely restore them once on load!
- Removing `onWheel` without verifying `stageRef.current` exists on mount could drop wheel events if conditional rendering hides the stage.

## 25. Acceptance criteria and proof required
- Save → reload roundtrip test preserves 100% of `categorizedMoodboard.connectors`.
- Uploading an image in `ScriptPhase` appears immediately in `MoodboardWorkspace` and survives editing another board.
- Single wheel event produces exactly `1×` pan/zoom delta (not `2×`).
- Custom-board delete button is a valid sibling `<button>` with `aria-label` (0 nested interactive elements).

## 26. Implementation priority
- **P0** — matches `F-040` and **`CON-02`**. Ship connector persistence, legacy migration, wheel dedup, and ARIA button fix immediately.
