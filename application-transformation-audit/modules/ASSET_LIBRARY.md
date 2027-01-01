# ASSET_LIBRARY — Central Asset Library & JSON Asset Packs

<!-- Partially implemented (F-041) | REFACTOR/CENTRALIZE | P1 | Central Asset Management (CON-12) | Duplicates useLibraryAssets.ts, sort='recent' no-op, placeholder slot, unvalidated pack URLs, uncaught quota throw, localAssetLibrary* absent -->

## 1. Current purpose
Central browser for all reusable media across the open project and recent projects (images, videos, audio, references, shots, generated assets), Unsplash stock search/import, quick handoff to Photo/Composite/Edit, and built-in or user-imported JSON Asset Packs (HDRIs, stock presets, lookdev presets).

## 2. Entry points and ownership
- **Sidebar route**: `ASSET_LIBRARY` in `src/App.tsx:10060-10061` → `AssetLibraryWorkspace`.
- **Owner**: `src/workspaces/AssetLibraryWorkspace.tsx` + `src/data/assetPacks.ts`.
- **Canonical hook duplicated here**: `src/hooks/useLibraryAssets.ts` (exists but is bypassed by `AssetLibraryWorkspace.tsx`!).
- **Confirmed absent**: **`localAssetLibrary*`** does **not** exist anywhere in `src/` or `electron/` (verified via `git ls-files '*localAssetLibrary*'` and `git grep -n "localAssetLibrary"`; referenced only in historical upstream-divergence docs, e.g., `docs/UPSTREAM_DIVERGENCE.md:57` noting it is upstream-only).

## 3. Core workflows and user journeys
- Browse/search/filter assets across collections (`all`, `image`, `video`, `audio`, `reference`, `shots`, `generated`, `stock`, `packs`), density (`small`/`medium`/`large`), and sort (`recent`/`name`/`project`) (`AssetLibraryWorkspace.tsx:85-87,274-292,576-577`).
- Load assets from other `recentProjects` on desktop via `loadProjectFromFolder` (`L230-258`).
- Search Unsplash stock, preview, download, or add to project (`renderStock`, `L448-482`).
- Browse built-in packs (`BUILTIN_ASSET_PACKS`: Poly Haven HDRIs, Unsplash presets, lookdev presets) and import/remove/export custom JSON pack manifests (`renderPacks`, `L484-520`, `L397,411,416`).

## 4. Source files and code footprint
- `src/workspaces/AssetLibraryWorkspace.tsx` (673 L; 627 non-blank) — workspace UI, duplicated asset mappers, recent-project loader, stock/pack UIs.
- `src/hooks/useLibraryAssets.ts` (266 L; 247 non-blank) — existing reusable hook with identical `toAssetIdSegment`, `buildAssetIdPrefix`, `mapMediaAssets`, `mapReferenceAssets`, `mapShotAssets`!
- `src/data/assetPacks.ts` (492 L; 459 non-blank) — pack schema, built-in packs, manifest normalizer, `localStorage` load/save.

## 5. State, persistence, and storage model
- Current-project assets derive from props; recent-project assets deserialize full `project.json` files from disk via `Promise.allSettled(candidates.map(loadProjectFromFolder))` (`AssetLibraryWorkspace.tsx:238-246`).
- Imported asset packs persist in global `localStorage` under `IMPORTED_ASSET_PACKS_STORAGE_KEY` via `saveImportedAssetPacks` (`src/data/assetPacks.ts:486-492`).
- **Uncaught quota throw**: `saveImportedAssetPacks` calls `storage.setItem(...)` with **no `try/catch`**, and callers at `AssetLibraryWorkspace.tsx:397,411,416` do **not** catch `QuotaExceededError` — importing a large manifest crashes the state updater/action!

## 6. Data contracts and schemas
- `LibraryAsset` (duplicated between `AssetLibraryWorkspace.tsx:95-130` and `useLibraryAssets.ts:7-22`; note `useLibraryAssets` preserves extra fields like `duration`, `trimInSeconds`, `trimOutSeconds`, `prompt`).
- `AssetPack` / `AssetPackItem` (`src/data/assetPacks.ts:28-56`): `url`, `downloadUrl`, `previewUrl`, `sourcePageUrl`, `sourceUrl`, `packSourceUrl`, `packDownloadUrl`.
- Placeholder item: **`model-pack-slot-production-props`** (`src/data/assetPacks.ts:343-351`) — non-actionable dummy entry tagged `['model', 'props', 'placeholder']` with no `url`, `downloadUrl`, or `stockPreset`.

## 7. Cross-module dependencies and integrations
- Consumes `loadProjectFromFolder` (`projectService.ts`), `hasUnsplashAccessKey` / Unsplash search, and `onEditVideo` / `onAddStockImage` / `onAddMedia` callbacks from `App.tsx`.
- `src/data/productionLibraries.ts` (costume/prop/sound/cut presets read by `src/knowledge/registry.ts`) is not surfaced here (`CON-12`).

## 8. AI, prompt, and model usage
- None (no AI search/tagging; `localAssetLibrary.ts` / `localAssetSearch` from upstream is **absent** in this repo).

## 9. IPC, Electron, and external boundaries
- Desktop-only: `window.electron.project` gates cross-project asset scanning (`AssetLibraryWorkspace.tsx:230-234`).
- External links/downloads triggered via `window.open(url, '_blank', 'noopener,noreferrer')` (`L435`), `triggerDownload(item.downloadUrl, ...)` (`L431`), and `<a href={selectedPack.sourceUrl}>` (`L504`).

## 10. Feature registry alignment
- **`F-041`** (*Central Asset Library & JSON Asset Packs*): `Partially implemented / REFACTOR / P1`. Evidence: `AssetLibraryWorkspace.tsx:95,250,291,435,504`; `src/data/assetPacks.ts:349,491`.
- Consolidation blueprint: **`CON-12`** (*Reuse `useLibraryAssets.ts` inside `AssetLibraryWorkspace`*, **P1**).

## 11. Current implementation status
- **Partially implemented** — usable cross-project browser + stock + packs, but duplicates `useLibraryAssets.ts`, ships a broken `sort='recent'` option, includes a placeholder pack item, leaves pack URLs unvalidated, and lacks quota-safe persistence.

## 12. Verified strengths and reusable assets
- `src/hooks/useLibraryAssets.ts` is already extracted, cleaner, and richer (`duration`, `trimInSeconds`, `trimOutSeconds`, `prompt`) than the inline copy in `AssetLibraryWorkspace.tsx`.
- `Promise.allSettled` isolates individual unreadable recent project folders (`L238`), keeping readable folders visible.
- Keyboard navigation (arrows, space quick-look, escape) improves browsing ergonomics (`L307+`).
- `normalizeAssetPackManifest` validates manifest object/item types cleanly (aside from URL protocols).

## 13. Bugs, broken paths, and silent failures
- **Duplicates `useLibraryAssets.ts`**: `AssetLibraryWorkspace.tsx:95-130` copy-pastes `toAssetIdSegment`, `buildAssetIdPrefix`, `mapMediaAssets`, `mapReferenceAssets`, `mapShotAssets` instead of consuming `src/hooks/useLibraryAssets.ts:52-80`.
- **`sort='recent'` is a pure no-op**: `<select>` offers `<option value="recent">Recent first</option>` (`AssetLibraryWorkspace.tsx:576-577`), but `filteredAssets` (`L287-291`) only sorts for `sort === 'name'` and `sort === 'project'`, returning `list` unchanged for `'recent'`!
- **Placeholder item shipped in UI**: `model-pack-slot-production-props` (`src/data/assetPacks.ts:343-351`) appears as a dead card in `BUILTIN_ASSET_PACKS` with no URL, preset, or download action.
- **Unvalidated pack URLs**: `normalizeAssetPackManifest` (`src/data/assetPacks.ts:404-430`) accepts any string for `sourceUrl` (defaulting to `local://${id}`!), `url`, `downloadUrl`, `previewUrl`, and `sourcePageUrl`. `AssetLibraryWorkspace.tsx:431,435,504` then executes `triggerDownload`, `window.open`, and `<a href={selectedPack.sourceUrl}>` with zero `http:`/`https:` check!
- **Uncaught `localStorage` quota throw**: `saveImportedAssetPacks` (`src/data/assetPacks.ts:486-492`) and its callers (`AssetLibraryWorkspace.tsx:397,411,416`) never catch `QuotaExceededError`.
- **Silent partial-load ambiguity**: `L250` only sets `loadError` if *every* recent project failed (`results.some(rejected) && next.length === 0`); partial failures vanish silently, looking like an empty folder.

## 14. Security, privacy, and URL/input validation
- **High (unvalidated external pack URLs)**: importing a malicious JSON pack manifest can inject `javascript:`/`file:` URLs into `window.open` (`L435`), `triggerDownload` (`L431`), and `<a href>` (`L504`). Add strict `https:`/`http:` validation inside `normalizeAssetPackManifest` and UI click/anchor guards (suppress `local://` as clickable `<a href>`!).
- Confirm `loadProjectFromFolder` respects project path boundaries and does not leak unauthorized folders.

## 15. Cost, spend-guard, and quota exposure
- Zero AI spend. `localStorage` quota overflow on imported JSON packs is unguarded (`L491`).

## 16. Performance, memory, and scalability issues
- Full deserialization of every recent project's `project.json` on every mount (`L238-246`) competes with active editing and grows linearly with project count and file size.
- No asset index cache or incremental watcher (`localAssetLibrary*` absent).
- URL reconstruction across projects loses provenance/license metadata if copied loosely.

## 17. Duplication and architectural overlap
- **`CON-12`**: inline asset mappers (`AssetLibraryWorkspace.tsx:95-130`) duplicate `src/hooks/useLibraryAssets.ts:52-80`.
- Asset packs ignore `src/data/productionLibraries.ts` presets.

## 18. Missing capabilities and UX/accessibility gaps
- No persisted `updatedAt` / `createdAt` timestamp on `LibraryAsset` to actually power `sort='recent'`.
- No license/credit/parent-revision tracking when reusing stock items between Library and Import.
- No “Partial load: N of M folders failed” warning banner.

## 19. Testing and verification coverage
- Missing unit tests for `normalizeAssetPackManifest` rejecting `javascript:`/`file:`/`local:` clickable URLs, `saveImportedAssetPacks` quota handling, and `sort='recent'` ordering.
- Confirm `localAssetLibrary*` absence remains accurate (do not reference non-existent local AI search service).

## 20. Target-state design and ownership
- Execute **`CON-12`**: replace duplicated mappers and loader inside `AssetLibraryWorkspace.tsx` with `useLibraryAssets.ts`.
- Move imported packs from `localStorage` to IndexedDB (with `try/catch` quota/error messaging) and delete/hide `model-pack-slot-production-props`.
- Implement real `createdAt`/`modifiedAt` metadata on `LibraryAsset` (or remove `'recent'` until backed by indexed timestamps).
- Add one indexed read model retaining `parentMediaId`, `revision`, `license`, `contentHash`, and copy-vs-link choice.

## 21. Consolidation and integration actions
- **`CON-12`**: single source `useLibraryAssets.ts` across Asset Library and any quick-pick drawers.
- Surface `src/data/productionLibraries.ts` items cleanly inside Packs if useful.

## 22. Migration and backward compatibility
- On first load after migrating imported packs to IDB, read legacy `IMPORTED_ASSET_PACKS_STORAGE_KEY` from `localStorage`, sanitize URLs via `normalizeAssetPackManifest`, and migrate once.
- Preserve existing `BUILTIN_ASSET_PACKS` IDs except removing dead placeholder `model-pack-slot-production-props`.

## 23. Open questions and owner decisions
- Should the project evaluate porting upstream's optional `localAssetLibrary.ts` (Ludwigs Library local search, `UP-008`, `docs/UPSTREAM_DIVERGENCE.md:57`) later as a P3 opt-in plugin, or keep a built-in SQLite/IDB asset index?
- For `local://` pack `sourceUrl`, display plain text label instead of anchor?

## 24. Risks and edge cases
- Two recent folders with identical filenames can confuse users unless `projectName` + parent folder path/hash are preserved.
- Revoked/offline stock or recent folder causes dead previews if copy-vs-link isn't tracked.

## 25. Acceptance criteria and proof required
- `AssetLibraryWorkspace.tsx` imports `useLibraryAssets.ts` with 0 duplicated `map*Assets` functions.
- `sort='recent'` produces deterministic timestamp-ordered results.
- `model-pack-slot-production-props` removed; malformed/non-HTTP pack URLs rejected cleanly (`local://` never clickable).
- Simulated `QuotaExceededError` shows a friendly warning without throwing uncaught.
- Partial folder-load failures report exact count failed alongside loaded assets.

## 26. Implementation priority
- **P1** — matches `F-041` and **`CON-12`**. Fix pack URL validation + quota `try/catch` first, then converge on `useLibraryAssets.ts` and IDB pack storage.
