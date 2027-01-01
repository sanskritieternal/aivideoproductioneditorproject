# Module Audit: `PLUGINS` — GitHub Plugin & LUT Installer

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Broken · IMPROVE · P0**

## 1. Current purpose
Extension browser and installer for pulling `.cube` LUT packs, manifests (`studio-plugin.json`), and downloadable host assets (DCTL, OpenFX, Resolve/Premiere/Nuke installers) from public GitHub repositories (`src/workspaces/PluginsWorkspace.tsx:1-391`, `src/services/pluginService.ts:1-403`, `src/services/pluginAssetState.ts:1-48`).

## 2. Current architecture
- `PluginsWorkspace.tsx` (`391L`): sidebar of installed plugins, inspector detail view, GitHub URL inspect/preview form, featured card list (`FEATURED_PLUGINS`, `pluginService.ts:69-77`), and per-asset `AssetList` (`L75-162`).
- `pluginService.ts` (`403L`): GitHub API/raw fetchers, URL parser (`parseGitHubUrl`, `L165-180`), manifest reader (`L232-244`), tree/release scanner (`inspectGitHubPlugin`, `L260-352`), installer (`installPlugin`, `L359-395`), updater (`updatePlugin`, `L397-403`), and `localStorage` persistence (`INSTALLED_PLUGINS_STORAGE_KEY = 'installed_plugins_v1'`, `L66`).
- `pluginAssetState.ts` (`48L`): pure row-state mapper enforcing `MAX_INSTALL_LUTS = 24` and honest notes explaining that DCTL/OpenFX assets do **not** run inside this editor (`L36-47`).

## 3. Existing functionality
- Inspect `owner/repo` or full `github.com/owner/repo[/tree/branch]` URLs (`parseGitHubUrl`).
- Prefer `studio-plugin.json` / `plugin.json` / `manifest.json`; fallback to recursive Git tree + latest 3 releases + README (`L268-334`).
- Auto-fetch up to `24` `.cube` LUTs on install; add/remove single LUTs afterwards (`addPluginLut`, `L127-149`; `removePluginLut`, `L151-155`).
- Enable/disable plugin (controls `getInstalledPluginLuts()`, `L117-120`), check for updates, uninstall, and link out to `Color` (`onOpenGrading`).
- SHA-256 verification utility exists (`src/utils/sha256Check.ts`) and is **called in `addPluginLut` (`L137`)**.

## 4. Implementation status
- **Broken** — `F-027` (*GitHub Plugin & LUT Installer*, **IMPROVE**, **P0**, target: *Extension & Plugin System*).

## 5. User workflows
- Paste GitHub URL (or click `Get` on Featured Buckswood pack) → `Inspect` → review manifest/assets → `Install` → LUTs appear in `Color` (`POST`).
- Toggle plugin on/off, add/remove individual LUTs from the pack, save DCTL/OFX files for external hosts, check for updates, or uninstall.

## 6. Technical dependencies
- `parseCubeLut` (`src/utils/lut.ts`), `checkSha256` / `normalizeSha256` (`src/utils/sha256Check.ts`), `pluginAssetState.ts`, `appDialogs.notify`, GitHub REST API (`api.github.com`) & `raw.githubusercontent.com`.

## 7. Data dependencies
- `localStorage` key `installed_plugins_v1` storing full `PluginRecord[]` **including entire parsed `CubeLut` float arrays** (`pluginService.ts:107-116`) + README text (up to 12 KB each).
- Event bus: `window.dispatchEvent(new CustomEvent('studio:plugins-changed'))` (`L84`).

## 8. Integration points
- Mounted in `App.tsx:10501-10503` with `onOpenGrading={() => setActiveWorkspace('POST')}`.
- `Color` (`GradingWorkspace` / `color-pro`) consumes `getInstalledPluginLuts()` (`pluginService.ts:117-120`).
- Note: separate from native macOS OpenFX host (`electron/ofx/`), though both handle `.ofx` terminology (clearly disclaimed in `pluginGroupNote`).

## 9. Existing limitations
- **Security bug (`pluginService.ts:359-372`):** `installPlugin` fetches up to 24 `.cube` files and parses them **without calling `checkSha256(bytes, asset.sha256)`** — bypassing the SHA-256 integrity check that `addPluginLut` enforces at `L137`!
- **Security bug (`pluginService.ts:287-298`):** manifest `assets[].url` and `luts[].url` are pushed verbatim with **zero `https:` or public-host validation** — a malicious `studio-plugin.json` can inject `javascript:`, `file:`, `http://127.0.0.1:...`, or `169.254.169.254` URLs into renderer `fetch()` and `<a href download>` (`PluginsWorkspace.tsx:148`).
- **Storage bug (`pluginService.ts:107-116`):** storing full parsed `CubeLut` 3D float arrays (33³–65³ entries) inside `localStorage` blows through the ~5 MB quota after just a handful of LUTs, and `saveInstalledPlugins` silently swallows quota errors (`console.warn`, `L113`) then still calls `notify()` — showing fake success while losing the install on reload!
- **Branch loss bug (`pluginService.ts:397-403`):** `updatePlugin` constructs `https://github.com/${owner}/${name}` **dropping `plugin.repo.branch`**, silently switching pinned-branch installs back to the default branch!
- **Destructive failed update:** `updatePlugin` overwrites the installed record immediately via `installPlugin`, losing previously downloaded working LUTs if the update hits rate limits, HTTP errors, or malformed files (`U03`).
- `PluginsWorkspace.tsx:148` uses `<a href={asset.url} download>` which does not trigger cross-origin filename downloads reliably in all contexts; no size cap on fetched `.cube` files.

## 10. Missing functionality
- IndexedDB / `<userData>/plugins/` disk storage for LUT binaries and metadata (with quota/error propagation).
- Atomic update staging (download/validate new version first, keep old LUTs intact if update fails).
- Explicit manifest capability badge stating whether a pack only supplies **data** (`.cube`/presets) vs links external **host binaries** (`.ofx`/`.dctl`/installers) (`U03`).
- Optional GitHub token support or local `.cube`/`.zip` offline import to avoid anonymous 60 req/hr API rate limits.

## 11. UI/UX problems
- Silent persistence failure (`saveInstalledPlugins` catches quota error and calls `notify()` anyway) shows `"installed with N LUTs"` when nothing actually saved!
- `PluginsWorkspace.tsx:282` deletes immediately on Trash icon click with no confirmation or undo.
- `status` displays errors in the same plain `<p className="plugin-status">` style as normal info messages (`L326`).

## 12. Performance concerns
- Synchronous `JSON.parse(localStorage.getItem('installed_plugins_v1'))` executes inside `useState` initializer, `subscribePlugins`, and `getInstalledPluginLuts()` (`L95-121`), repeatedly deserializing megabytes of `CubeLut` float arrays on every render/toggle!
- `installPlugin` fetches candidate LUTs sequentially in a `for` loop (`L358-368`) with no `AbortSignal` or size limit.

## 13. Security concerns
- **P0 — Integrity bypass (`pluginService.ts:359-372`):** `installPlugin` skips `checkSha256` even when the manifest provides `sha256`.
- **P0 — Unvalidated manifest URLs (`pluginService.ts:287-298`):** arbitrary schemes (`file:`, `http:`, `javascript:`) and private/loopback/metadata hosts accepted from untrusted third-party GitHub manifests.
- **P1 — Unbounded fetch:** no max byte limit or timeout when downloading `.cube` files during install/add.
- Manifest `homepage` (`L346`) is rendered unchecked as `<a href={selected.homepage} target="_blank">` (`L281`).

## 14. Reliability concerns
- Quota exhaustion in `localStorage` silently drops installed plugins and LUTs with zero error surfaced to UI (`L111-114`).
- `updatePlugin` loses `plugin.repo.branch` (`L398`) and mutates `installed_plugins_v1` inside `installPlugin` before preserving `installedAt`/`enabled` (`L401`), risking partial state if interrupted between the two saves.
- `inspectGitHubPlugin` swallows tree/release API errors silently (`L272-273`), disguising rate limits as empty repos.

## 15. Architectural weaknesses
- `pluginService.ts` conflates GitHub API discovery, security validation, binary LUT fetching, parsing, and persistence inside a single module backed by `localStorage`.
- No future sandboxed Plugin SDK boundary yet (`F-129`, `PKG-24`).

## 16. Duplicate or overlapping functionality
- `installPlugin` (`L359-372`) duplicates LUT fetch/parse logic from `addPluginLut` (`L127-149`) — causing the SHA-256 verification divergence!
- Asset storage reinvents a mini cache separate from `brand-kits` / `store-copy.js` disk persistence.

## 17. Opportunities for consolidation
- Extract one shared `fetchAndVerifyLut(asset)` helper used by **both** `installPlugin` and `addPluginLut`.
- Store plugin packs + raw `.cube` files in unified IDB / `<userData>/plugins/` storage (mirrored via Electron `store-copy` pattern or `brand-kits` pattern) instead of `localStorage`.

## 18. Opportunities for AI automation
- Auto-tag/preview installed LUTs on a sample project frame (color mood description + best-fit scene tags) without uploading assets externally.

## 19. Opportunities for professional improvement
- Local `.cube` / folder drag-and-drop install (works fully offline, zero GitHub dependency).
- Show explicit `"Data pack (runs in Color)"` vs `"External host files"` badges and SHA-256 verification status (`Verified`, `No checksum listed`, `Mismatch — blocked`).
- Confirmation dialog on Uninstall and rollback-safe Update flow.

## 20. Proposed future architecture
Validated `PluginRegistryService` storing metadata in IDB + `.cube` files on disk (`<userData>/plugins/<id>/`), enforcing strict `https:` public-host validation + SHA-256 verification + byte/timeout limits via shared `fetchAndVerifyLut`, atomic version-staged updates with rollback, and clean separation from the future sandboxed Plugin SDK (`F-129`, `PKG-24`).

## 21. Recommended new features
- Offline local `.cube` / plugin ZIP importer.
- Before/after LUT preview swatch on a project still before adding to Color.
- Explicit `"Check SHA-256 / Trust source"` summary during Inspect preview.

## 22. Detailed implementation requirements
- **Immediate P0 (`PKG-05`, `F-027`):**
  1. Add `validatePublicHttpsUrl(url)` rejecting non-`https:`, credentials, loopback/private/link-local IPs (`localhost`, `127.*`, `10.*`, `172.16-31.*`, `192.168.*`, `169.254.*`, `::1`, IPv6 ULA/link-local) and apply to manifest `assets`, `luts`, and `homepage` (`pluginService.ts:287-298, 346`).
  2. Share `fetchAndVerifyLut(asset)` enforcing `checkSha256(bytes, asset.sha256)`, byte cap (e.g. 15 MB), and timeout inside **both** `installPlugin` (`L359-372`) and `addPluginLut` (`L127-149`).
  3. Move `CubeLut` storage out of `localStorage` into IDB / `<userData>/plugins/`; propagate save failures honestly instead of swallowing errors (`L111-114`).
  4. Preserve `plugin.repo.branch` in `updatePlugin` (`L398`): append `/tree/${encodeURIComponent(plugin.repo.branch)}` (or pass `{ owner, name, branch }` directly), stage new LUTs before replacing old record so failed updates preserve working state, and preserve `enabled`/`installedAt` atomically in a single write.
- Add `confirmAction` on uninstall (`PluginsWorkspace.tsx:282`) and explicit data-vs-host badges (`U03`).

## 23. Migration and compatibility considerations
- One-time migration reading existing `localStorage['installed_plugins_v1']` into IDB/disk store, preserving `enabled` flags, `pluginLutId` (`${pluginId}:${assetId}`), and Color LUT references; remove heavy `luts` payload from `localStorage` after verified write.
- Keep `FEATURED_PLUGINS` and `studio-plugin.json` v1 manifest shape supported.

## 24. Testing requirements
- Security unit tests: `installPlugin` rejects mismatched SHA-256; manifest URL validator rejects `http:`, `javascript:`, `file:`, `127.0.0.1`, `169.254.169.254`, IPv6 ULA; oversized `.cube` aborted.
- Reliability tests: `updatePlugin` preserves non-default `branch` and preserves prior LUTs when fetch fails mid-update; storage failure surfaces error (no fake `"installed"` status); migrate 50 large LUTs without hitting `localStorage` quota.

## 25. Acceptance criteria
- `installPlugin` enforces SHA-256 identically to `addPluginLut`.
- All manifest asset/LUT/homepage URLs are restricted to `https:` public hosts.
- LUT binaries/arrays live in IDB/disk (never `localStorage`), with real write-failure propagation.
- `updatePlugin` retains `plugin.repo.branch` and preserves existing installed LUTs on failed update.
- Catalog clearly distinguishes data packs from external host installers/plugins.

## 26. Implementation priority
- **P0 (Effort: S)** — Immediate Wave 1 security & data-loss fix (`PKG-05`).
