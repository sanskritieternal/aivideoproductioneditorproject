# SCRIPT_GEN_LIBRARY — Script Generator Library & Generator Kit

<!-- Fully implemented (F-029) / Partially implemented (F-031) | IMPROVE | P1 | Script Generator Platform | IDB v3 + diskCopy, libraryMusic, libraryStylePresets & kit/ -->

## 1. Current purpose
Hosts the app-owned master rulebook for the Script Generator: niches, structures, visual styles (with variations), shot presets, music styles, extras definitions, word rules, and the Generator Kit exporter (`src/scriptgen/kit/`) that keeps the app, folder layout, and chat/Claude skill exports synchronized.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_GEN_LIBRARY` in `src/App.tsx:10494` → `ScriptGeneratorLibraryWorkspace` (`onOpenWizard`).
- **Cross-app consumers**: `src/services/libraryMusic.ts` (Project shot editor music cues) and `src/services/libraryStylePresets.ts` (Image Gen / World style picker).
- **Owner**: Script Generator module (`src/workspaces/script-generator/LibraryWorkspace.tsx` + tabs + `src/scriptgen/kit/`).

## 3. Core workflows and user journeys
- Eight tabs (`LibraryWorkspace.tsx:19,27-36`): `niches`, `structures`, `styles`, `presets`, `music`, `extras`, `words`, `kit`.
- Optional per-tab `ReimportCard` (“Import from D:”) appears only for kinds in `REIMPORT_KINDS` (`LibraryWorkspace.tsx:26,47,52`).
- **`KitTab`** (`KitTab.tsx:1-104`): chooses kit folder on desktop, writes the Script Format kit (`writeKitToFolder`), toggles `kitAutoWrite` (default ON: `!== false` at `L36`), and downloads standalone skill `.md` or Claude skill `.zip` (`L39-40`).
- Music & Style presets lazily hydrate via `loadLibraryMusic()` and `loadLibraryStylePresets()` when other workspaces open.

## 4. Source files and code footprint
- `src/workspaces/script-generator/LibraryWorkspace.tsx` (68 L) — tab shell + empty/error banners.
- `src/workspaces/script-generator/useLibrary.ts` (63 L) — singleton store + 5 idempotent seed steps + listener bus.
- Tab components: `NichesTab.tsx` (111 L), `StructuresTab.tsx` (181 L), `StylesTab.tsx` (236 L), `PresetsTab.tsx` (123 L), `MusicTab.tsx` (98 L), `ExtrasTab.tsx` (195 L), `WordRulesTab.tsx` (94 L), `KitTab.tsx` (104 L), `ReimportCard.tsx` (118 L), `kitWriter.ts` (62 L).
- Storage: `src/scriptgen/idbBackend.ts` (49 L), `src/scriptgen/store.ts` (87 L), `src/services/diskCopyApp.ts` (63+ L).
- Cross-app bridges: `src/services/libraryMusic.ts` (36 L), `src/services/libraryStylePresets.ts` (74 L).
- Kit generator: `src/scriptgen/kit/{kit.ts (175 L), scriptFormatKit.ts (133 L), presetIds.ts (53 L), zip.ts (57 L), checkCli.ts (36 L), kitDocs.ts (5 L), kit.test.ts (86 L), scriptFormatKit.test.ts (150 L)}` + `src/scriptgen/kit/docs/**`.

## 5. State, persistence, and storage model
- **IDB v3**: `src/scriptgen/idbBackend.ts:5-8` defines database `ai-video-script-generator`, `VERSION = 3` (v1 Library, v2 `runs`, v3 `music`), 7 object stores: `niches`, `structures`, `styles`, `extras`, `music`, `runs`, `settings`. Uses `createReopeningDatabase` (`src/services/idbReopen.ts`) to recover closed connections.
- **`diskCopy`**: `useLibrary.ts:16` wraps `createIdbBackend` with `withKeyedCopy('script-generator', 'Script Generator', ['niches','structures','styles','extras','music','runs','settings'], ...)` (`diskCopyApp.ts:54`) mirroring collections to disk in Electron and restoring missing IDB data automatically.
- **Seeding on load**: `useLibrary.ts:45-49` sequentially runs `seedLibraryIfEmpty`, `fillVariationLinesIfNeeded`, `addCinematicGenresIfNeeded`, `addSocialExtrasIfNeeded`, `seedMusicIfNeeded`, swallowing errors individually.
- **Cross-app caches**: `libraryMusic.ts:8-24` and `libraryStylePresets.ts:11-44` cache results in module globals and reset `loading = null` on a `setTimeout(..., 0)` so subsequent opens re-read edits.

## 6. Data contracts and schemas
- Stored entities implement `Stamped` (`id`, `name`, `origin`, `edited`, `updatedAt`). `saveEdit` (`store.ts:47-51`) marks `origin === 'import'` items as `edited: true` so re-imports skip user edits.
- `KitFile` (`kit.ts:13`), `KIT_DOCS` (`kit.ts:21-37` — 15 master docs under `kit/docs/`), `nicheToMarkdown`, `structureToMarkdown`, `stylesToMarkdown`, `extraToMarkdown`.
- `libraryStylePresets.ts:51` maps Library styles to `sg-*` look IDs and `${styleId}--${variationId}` variation presets.

## 7. Cross-module dependencies and integrations
- `libraryMusic.ts` dynamically imports `useLibrary.ts` and `scriptgen/music.ts` for shot-card music pickers.
- `libraryStylePresets.ts` dynamically imports `useLibrary.ts`, `scriptgen/seed.ts`, and `scriptgen/styleLooks.ts` for Image Gen & World style pickers.
- `KitTab.tsx` reads `APP_VERSION` (`src/config/appVersion.ts`), `folderBridge()` (`packageView.ts`), and `kitDocs.ts`.
- `WordRulesTab.tsx` manages Script Generator word rules (separate engine risk noted in `CON-07` / prompt-policy audit).

## 8. AI, prompt, and model usage
- No direct LLM calls in Library tabs; produces prompt-facing assets (look lines, avoid lines, music cue words, word rules, skill Markdown) consumed by Wizard, Image Gen, and external chat/Claude agents.

## 9. IPC, Electron, and external boundaries
- Desktop-only: `withKeyedCopy` (`window.electron.storeCopy`), `folderBridge().selectFolder` and `writeKitToFolder` (`KitTab.tsx:42-59`), and `ReimportCard` (“Import from D:”).
- Browser fallback: downloads `.md` / `.zip` via Blob URL (`KitTab.tsx:12-20`) and persists to IDB (or silent memory fallback).

## 10. Feature registry alignment
- **`F-029`** (*Script Generator Runs, Wizard & Library*): `Fully implemented / IMPROVE / P1`.
- **`F-031`** (*Script Generator Kit & TS/Python Parity Checker*): `Partially implemented / IMPROVE / P1`.

## 11. Current implementation status
- **Fully implemented** for local editing, IDB v3 + diskCopy persistence, cross-app style/music bridges, and kit generation; **Partially implemented** for cache invalidation reactivity and D:/kit parity.

## 12. Verified strengths and reusable assets
- Single-source-of-truth `kit/` architecture verified by `kit.test.ts` (86 L, 5 tests) and `scriptFormatKit.test.ts` (150 L); `kit.ts` enforces zero drift between app data and exported Markdown/skill zip.
- `saveEdit` edit-protection flag preserves user customizations across re-imports.
- `diskCopy` protects users against browser/Electron profile IndexedDB loss.
- `idbBackend.ts` uses additive-only `VERSION` upgrades and `createReopeningDatabase`.

## 13. Bugs, broken paths, and silent failures
- **Hardcoded label `"Import from D:"`**: `LibraryWorkspace.tsx:47` names the button for the author's local `D:` drive rather than a generic folder picker.
- **Silent seed failure swallowing**: `useLibrary.ts:45-49` silently catches all 5 seed functions; users can see an empty Library with no diagnostic reason.
- **Stale cross-app caches**: `libraryMusic.ts` and `libraryStylePresets.ts` never subscribe to `notifyLibraryChanged()`; already-mounted Image Gen / Shot Editor views keep stale `cache` until remounted.
- **No error banner on `kitAutoWrite`**: `KitTab.tsx:36` defaults auto-write ON (`!== false`), risking unexpected disk writes whenever Library/app version changes if a folder is set.
- **No `get(id)` index lookup**: `store.ts:45` scans full collection on `get(id)` and `freeId(name)`.

## 14. Security, privacy, and URL/input validation
- `KitTab` writes files only inside the user-selected `kitFolder` and preserves user-edited files (`kept` list).
- Verify `stylesToMarkdown` / `extraToMarkdown` pipe escaping (`replace(/\|/g, '/')`) avoids breaking Markdown tables (already handled in `kit.ts:74,89`).

## 15. Cost, spend-guard, and quota exposure
- Zero AI spend inside Library.
- Storage quota risk is modest (text rules), though `styles` variations + large run snapshots share the same `ai-video-script-generator` IDB database.

## 16. Performance, memory, and scalability issues
- `useLibrary()` runs all 5 seed checks and loads all 7 collections (including every `Run`) on every Library tab switch/mutation via `notifyLibraryChanged()`.
- `libraryStylePresets.ts` re-runs `seedLibraryIfEmpty` and `getAll` on every fresh picker mount (`setTimeout(..., 0)` clears `loading` immediately).
- `claudeSkillZip` builds the zip synchronously on the main thread (`KitTab.tsx:40`).

## 17. Duplication and architectural overlap
- `WordRulesTab` sits adjacent to the app's main word-rules engine (`CON-07` recommends unifying word-rule engines).
- `libraryStylePresets` injects `sg-*` presets alongside static app style catalogs (verify single style-resolution path).

## 18. Missing capabilities and UX/accessibility gaps
- No search/filter across niches/styles/music tabs at the shell level.
- No diff preview before `writeKitToFolder` overwrites files.
- No durability badge on Library showing `diskCopy` health or memory fallback.

## 19. Testing and verification coverage
- Covered by `src/scriptgen/kit/kit.test.ts` (86 L), `scriptFormatKit.test.ts` (150 L), `libraryEdit.test.ts` (66 L), `music` tests, `cinematicGenres.test.ts` (94 L).
- Missing unit tests for `libraryMusic.ts` / `libraryStylePresets.ts` cache invalidation after edits.

## 20. Target-state design and ownership
- Keep `src/scriptgen/` Library + `kit/` as the canonical single master of Script Generator rules and style/music libraries.
- Subscribe `libraryMusic` / `libraryStylePresets` to `notifyLibraryChanged()` (or revision counter) so edits reflect live across open workspaces.
- Rename `"Import from D:"` to `"Import from folder…"`.

## 21. Consolidation and integration actions
- Coordinate with **`CON-07`** to unify `WordRulesTab` rules with the shared prompt-policy engine.
- Maintain `kit.test.ts` + `fieldGuide.ts` linkage as mandatory CI checks whenever `src/types.ts` changes.

## 22. Migration and backward compatibility
- Keep IDB database name `ai-video-script-generator` and additive-only version bumps (v4+ for future run-summary index).
- Keep `sg-*` preset IDs stable so existing projects using Library styles do not break.

## 23. Open questions and owner decisions
- Should `kitAutoWrite` default to `false` (explicit click) or keep `true` once the user selects a folder?
- Should `music` styles live solely in Script Generator Library or migrate to the Sound/Music module?

## 24. Risks and edge cases
- Concurrent writes across multiple windows using `ai-video-script-generator` trigger `onblocked` (`idbBackend.ts:24`) with no retry/broadcast channel.
- If `diskCopy` is stale relative to a newer IDB store, confirm timestamp/version precedence prevents reverting edits.

## 25. Acceptance criteria and proof required
- `src/scriptgen/kit/kit.test.ts` and `scriptFormatKit.test.ts` pass green.
- Editing a music style or visual style reflects immediately in `useLibraryMusic()` / `useLibraryStylePresets()` without reload.
- `store.ts` `get(id)` uses direct IDB lookup and `"Import from D:"` copy is generalized.

## 26. Implementation priority
- **P1** — aligns with `F-029` / `F-031`. High leverage because Library + `kit/` feeds Wizard, Image Gen, Shot Editor, and external agents simultaneously.
