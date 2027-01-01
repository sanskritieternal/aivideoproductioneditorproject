# IMPORT — Media Pro browser and ingest
<!-- Fully implemented | IMPROVE | P2 | Storage key hygiene & decoder/EXR blob cleanup | projectBinKey hashes paths, ExrThumb revokes preview blobs, probeDuration calls load() -->

## 1. Current purpose
Browse local disk folders and project media bins, preview video/audio/image/EXR files, organize items into bins, probe durations, and import assets into the active project (`src/workspaces/media-pro/MediaImportPage.tsx`, 1,280L).

## 2. Current implementation status
Fully implemented (`F-063`, IMPROVE, P2). Core browsing, sorting, filtering, hover-scrub preview, bin persistence, and EXR thumbnails work, with minor lifecycle leaks and raw `localStorage` key construction.

## 3. User workflows
Navigate filesystem or project bins → filter by kind (`video`/`audio`/`image`/`folder`) → inspect hover-scrub thumbnails, waveforms, or EXR previews → assign to bins → import selected items into Media Bin / Timeline.

## 4. Core features
`MediaImportPage` (`src/workspaces/media-pro/MediaImportPage.tsx`), `EntryThumb`/`ExrThumb`/`MediaCard`/`MediaRow`/`Waveform` (`MediaCard.tsx`, 231L), `mediaBrowserModel.ts`, `mediaStore.ts` (93L), and keyboard-driven selection/sorting.

## 5. Architecture and data flow
`ImportWorkspace.tsx` renders `MediaImportPage`. Disk entries map to `file://` URLs via `pathToFileUrl(raw.path)` (`MediaImportPage.tsx:253-261`). Bins and preferences serialize to `window.localStorage` through `mediaStore.ts:43-92`. EXR thumbnails call `useExr(entry.url)` → `loaded.previewUrl()` (`MediaCard.tsx:12,21`).

## 6. Entry points and navigation
Sidebar `IMPORT` (Simple/Std/Pro modes), `src/workspaces/media-pro/MediaImportPage.tsx`, MCP module `src/mcp/modules/mediaTools.ts` (`media_*`).

## 7. Shared systems and dependencies
`src/media/exr/useExr.ts` & `exrLoader.ts` (`MEDIA_EXR`), `src/utils/platformKeys.ts` (`MediaImportPage.tsx:1`), Electron folder/file IPC, and `project.json` Media Bin.

## 8. AI models, providers, and MCP surface
No paid AI calls. MCP module: `src/mcp/modules/mediaTools.ts` (`media_*`, plus `mediaTools.test.ts`).

## 9. Persistence, storage, and schema
`localStorage` stores UI prefs under `'avpe.mediaPage.prefs.v1'` (`mediaStore.ts:43`) and per-project bin assignments under `'avpe.mediaPage.bins.v1:' + (projectPath || projectName || 'untitled')` (`mediaStore.ts:44,81-82`). Raw unhashed absolute paths are embedded verbatim in key names, leaking local filesystem paths and risking long-key bloat/collisions.

## 10. Resource lifecycle, performance, and limits
- **EXR thumbnail blob leak:** `ExrThumb` (`MediaCard.tsx:11-28`) calls `loaded.previewUrl()` (`:21`, creating an unrevoked `URL.createObjectURL(blob)` in `src/media/exr/exrLoader.ts:128`), and its cleanup (`:22-24`) only sets `alive = false` without calling `URL.revokeObjectURL`. Scrolling large EXR folders leaks PNG preview blobs continuously (`F-140`).
- **Media probe release gap:** `probeDuration` (`MediaImportPage.tsx:106-115`) calls `el.removeAttribute('src')` (`:109`) on completion/error/6 s timeout without calling `el.load()`, leaving browser decoder buffers retained longer than needed.
- `pickedUrls` (`MediaImportPage.tsx:280`) properly revokes picked-file object URLs on unmount.
- `stringList(ids, 5000)` (`mediaStore.ts:88`) caps bin ID lists at 5,000 entries.

## 11. Security, privacy, and IPC surface
Raw project paths stored in `localStorage` keys (`mediaStore.ts:81-82`). Uses desktop IPC directory listings converted via `pathToFileUrl`; no direct shell execution in this page.

## 12. Error handling and edge cases
`probeDuration` guards non-finite durations and times out after 6 s (`MediaImportPage.tsx:110,112`). `mediaStore.ts:46-63` parses/writes `localStorage` safely. `ExrThumb` calls `onFail()` when `useExr` errors or `previewUrl()` rejects (`MediaCard.tsx:15,21`).

## 13. Verified bugs, gaps, and defects
- Unhashed raw filesystem path in `projectBinKey` (`src/workspaces/media-pro/mediaStore.ts:81-82`).
- EXR thumbnail blob URL never revoked in `ExrThumb` (`src/workspaces/media-pro/MediaCard.tsx:21-24`).
- `probeDuration` omits `el.load()` after `el.removeAttribute('src')` (`src/workspaces/media-pro/MediaImportPage.tsx:109`).
- `Waveform` (`MediaCard.tsx:44`) is a deterministic pseudo-waveform seeded from filename rather than decoded audio samples.

## 14. Duplication and overlap
Bin membership lives in `localStorage` (`mediaStore.ts`) rather than inside `project.json` / `F-120` Asset Graph, so bins do not travel with portable project archives or team sharing.

## 15. Deprecated, legacy, or disconnected paths
None.

## 16. Feature registry mapping
`F-063` (Media Pro Browser & Import, P2, IMPROVE), `F-120` (Centralized Asset Graph, P1), `F-140` (Centralized Blob URL Lifecycle, P1).

## 17. Tests and verification status
`src/workspaces/media-pro/mediaBrowserModel.test.ts`, `src/mcp/modules/mediaTools.test.ts`. **Static inspection only** for EXR blob leak, `probeDuration`, and `projectBinKey`.

## 18. Missing capabilities
Portable project-persisted bins (instead of machine-local `localStorage`), real audio waveform peaks cache, dedicated 3D/splat media kind filter (for `SET_DESIGN`/`WORLD_GEN`), and centralized EXR thumbnail cache with eviction.

## 19. Transformation recommendation
**IMPROVE** (`F-063`): hash `projectBinKey` (with migration read), revoke EXR preview blobs on unmount (or cache/refcount in `exrLoader.ts`), and add `el.load()` in `probeDuration`.

## 20. Target architecture
Virtual-list browser fed by `F-120` Asset Graph, main-process metadata/waveform/thumbnail probe worker, and `F-140` refcounted blob URL registry for EXR/picked-file previews.

## 21. Cross-module integration points
Feeds `EDIT`, `TRIM`, `PHOTO`, `POST`, `UPSCALE`, and `COMPOSITING` media pools; calls `MEDIA_EXR` (`useExr`, `exrLoader.ts`) for EXR cards.

## 22. Migration and compatibility plan
Read hashed `projectBinKey` first, falling back once to legacy raw-path key (`avpe.mediaPage.bins.v1:<raw>`), migrating and deleting the raw entry automatically.

## 23. Acceptance criteria
No raw filesystem path written into new `localStorage` keys; scrolling and unmounting 50 EXR cards revokes all created preview blob URLs; `probeDuration` calls `el.load()` after `removeAttribute('src')`.

## 24. Required tests and proof
Add `mediaStore.test.ts` testing hashed key generation + legacy migration; add `ExrThumb` unmount test asserting `URL.revokeObjectURL` call; add `probeDuration` test asserting `el.load()` runs on load, error, and timeout.

## 25. Risks, effort, and dependencies
**Risk:** Low (small, localized fixes). **Effort:** S. **Dependencies:** `MEDIA_EXR` (`F-077`) and `F-140` (Blob URL Lifecycle).

## 26. Implementation priority
**P1** for `ExrThumb` blob leak and `probeDuration` `.load()`; **P2** for hashing `projectBinKey` and moving bins into the project document (`F-120`).
