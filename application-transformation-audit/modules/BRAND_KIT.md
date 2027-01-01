# Module Audit: `BRAND_KIT` — Brand Kits & Campaign Generator

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Fully implemented · IMPROVE · P2**

## 1. Current purpose
App-wide channel branding manager storing corner watermark logos, intro/outro video clips, brand identity (colors, fonts, tone, banned words), and a project-scoped multi-asset Campaign Generator (`src/workspaces/BrandKitWorkspace.tsx:1-286`, `src/brand/*` `13` files, `src/services/brandKits.ts:1-203`, `electron/brand-kits.js:1-207`).

## 2. Current architecture
- `BrandKitWorkspace.tsx` (`286L`): desktop-only sidebar/editor with 3 tabs (`logos`, `brand`, `campaign`) and `16:9`/`9:16`/`1:1` live logo placement preview (`L40-44, L190-204`).
- Domain math (`src/services/brandKits.ts`, `203L`): validates kits/corners/limits, computes `placeBrandLogo` & `toExportBrand` so preview and FFmpeg export match pixel-for-pixel.
- Persistence: `src/services/brandKitStore.ts` bridges to `electron/brand-kits.js` (`207L`), storing `<userData>/brand-kits/kits.json` + copied files under `<kitId>/<slot>.<ts>.<ext>`.
- Campaign generator (`src/brand/CampaignPanel.tsx`, `255L` + `campaign.ts`, `campaignRun.ts`): plans posters/stories/thumbnails/videos from a brief, validates numeric claims against brief (`itemProblems`), renders PNG designs (`renderDesignToPng`) and promo videos (`window.electron.promo.render`).

## 3. Existing functionality
- Create/rename/delete brand kits (`MAX_BRAND_KITS = 100`), toggle `"Use in <project>"` storing only `storyBible.brandKitId`.
- Import/replace/remove up to 4 corner logos (PNG/JPG/WEBP ≤20 MB) with size %, 1080p-relative margin px, opacity sliders; import/replace/remove `intro`/`outro` video clips (MP4/MOV/WEBM/M4V ≤2 GB).
- `BrandIdentityPanel`: colors, fonts, tone, audience, about, caption style, banned words, website.
- `CampaignPanel`: AI brief planning, lock/edit/remove items, numeric-claim hallucination guard, own-media override, Design export to Media Bin / open in `DESIGN`, promo video rendering.

## 4. Implementation status
- **Fully implemented** — `F-023` (*Brand Kits & Campaign Generator*, **IMPROVE**, **P2**, target: *Asset & Brand System*).

## 5. User workflows
- Create kit → upload corner logos + tune size/margin/opacity across `16:9`/`9:16`/`1:1` → attach intro/outro clips → configure colors/tone/banned words → bind kit to open project.
- Inside `Campaign` tab (requires open project): write brief with allowed prices/dates → generate plan → edit/lock items → approve & batch-render designs/video → save PNG to Media Bin or open in `DESIGN`.

## 6. Technical dependencies
- `electron/brand-kits.js` (`brandKits:load|save|importAsset`), `BrandLogoOverlay`, `plainPicture`, `designRender`, `window.electron.promo`, `geminiService.generateTextWithGemini3Pro` (`CampaignPanel.tsx:21`), `appDialogs`, `PriceLine`.

## 7. Data dependencies
- App-level disk files: `<userData>/brand-kits/kits.json` (atomic `.tmp` + `renameSync` at `electron/brand-kits.js:119-121`) + `<kitId>/logo-*.ext`, `intro.*`, `outro.*`.
- Project-level: `storyBible.brandKitId` + `mcpExtras.brandCampaigns` (`App.tsx:10444-10455`).

## 8. Integration points
- Mounted in `App.tsx:10444-10455`; hands off generated items to `Media Bin` and `DESIGN` (`onOpenDesign`).
- Consumed by export pipeline via `toExportBrand(kit)` (`brandKits.ts:198-202`) and `Concept → Brand Kit` (`ConceptBrandKitPanel.tsx`).
- Renders promo shorts via `window.electron.promo.render` (`CampaignPanel.tsx:26`).

## 9. Existing limitations
- **Data-loss risk on asset replacement (`electron/brand-kits.js:145-151`):** `importAsset` deletes all existing files starting with `${slot}.` **before** calling `fs.copyFileSync(sourcePath, target)`! If copying fails (disk full, read error, interrupted write), the original logo or clip is destroyed.
- **Un-debounced disk writes (`BrandKitWorkspace.tsx:46-53, 224-226`):** `NumberField` triggers `replaceKit` → IPC `brandKits:save` → `writeKits` + `pruneFiles` on every single slider `onChange` tick!
- **Uncontrolled kit name (`L175-179`):** uses `defaultValue={kit.name}` saved only on `onBlur` or `Enter`; clicking another tab, button, or closing before blur can lose the edit silently.
- **Hardcoded Gemini text provider (`CampaignPanel.tsx:21`):** `askText` imports `generateTextWithGemini3Pro` directly instead of unified `pipelineTextService`.
- **Desktop-only:** Web builds hit an empty placeholder (`L123-131`).
- **Missing project guard on campaign image base64:** `CampaignPanel.tsx:113` converts logo via `getBase64FromUrl` without handling missing/unreadable file errors gracefully before starting paid batch.

## 10. Missing functionality
- Atomic staged asset replacement with verification and rollback (`D01`).
- Safe-area overlays for vertical social UIs inside the `9:16` logo preview.
- Brand kit import/export archive (`.zip` / portable kit bundle) for team sharing across machines.
- Multi-logo support or logo choice in `CampaignPanel` (currently hardcodes `kit.logos[0]`, `L92, L113`).

## 11. UI/UX problems
- Uncontrolled name field shows no dirty/saved state and risks silent reversion on blur-bypass.
- Rapid slider dragging causes synchronous IPC + `fs.readdirSync` thrash (`pruneFiles`) creating perceptible jitter.
- `CampaignPanel` (`L181`) offers only a single logo (`logos[0]`) with no selector when a kit has multiple corner logos.

## 12. Performance concerns
- Every slider drag step triggers full JSON rewrite of all ≤100 kits plus directory scan across every kit folder in `electron/brand-kits.js:156-176`.
- `DesignThumb` (`CampaignPanel.tsx:33-38`) re-renders PNG via `renderDesignToPng` whenever `mediaItems` reference changes, even if unrelated media was added.

## 13. Security concerns
- Good baseline: `electron/brand-kits.js:35-38, 134-142` validates `ID_PATTERN`, slot rules, extensions, size caps (20 MB/2 GB), and `isInside(root, file)`.
- Gap: `isInside` uses `path.resolve` without `realpathSync` (symlink check), and `cleanAsset` only checks `exists(file)` rather than verifying regular file + real path inside `root`.

## 14. Reliability concerns
- **High (`D01`):** `importAsset` deletes the previous slot asset before copying the new one (`electron/brand-kits.js:147-151`), risking permanent loss on copy failure.
- `writeKits` runs `pruneFiles` unconditionally on every save (`L187`); a transient validation drop or partial client array would immediately delete unreferenced logo/clip files on disk with no undo/recovery!

## 15. Architectural weaknesses
- `BrandKitWorkspace` couples IPC persistence directly to every controlled slider event without optimistic local draft + debounced save.
- `CampaignPanel` bypasses `pipelineTextService` and `spendGuard` (calls `drawPlainPicture` + `generateTextWithGemini3Pro` directly).
- `electron/brand-kits.js` duplicates `cleanBrandIdentity` rules from `src/services/brandIdentity.ts`.

## 16. Duplicate or overlapping functionality
- `BrandKit` identity colors/fonts overlap partially with `DESIGN` templates and `ProjectHub/DirectorPhase` style specs.
- `CampaignPanel` calls `window.electron.promo.render` overlapping `PromoWorkspace` (`PROMO_TEMPLATES`).

## 17. Opportunities for consolidation
- Route `CampaignPanel` text generation through `pipelineTextService` and spend tracking through `spendGuard` (`PKG-10`, `PKG-12`).
- Extract shared kit asset staging helper under `D01` recovery semantics alongside `project-file-recovery.js`.

## 18. Opportunities for AI automation
- Auto-extract brand palette & tone from an uploaded logo or website URL.
- Enforce `bannedWords` automatically across `CampaignPanel` AND `ScriptPhase` / `SCRIPT_GEN` outputs.

## 19. Opportunities for professional improvement
- Debounced save with explicit `"Saved"` / `"Saving…"` / `"Save failed — Retry"` indicator.
- Portable `.brandkit` export/import bundle so teams share kits cleanly.
- Support selecting which kit logo (light/dark variant) each campaign format uses.

## 20. Proposed future architecture
Optimistic local `BrandKitEditor` buffer with 200ms debounced atomic saves (`kits.json` temp+rename + versioned revision before delayed pruning), atomic stage-verify-swap asset replacement in `electron/brand-kits.js`, `realpath` containment, and `CampaignPanel` running through unified `pipelineTextService` + `spendGuard`.

## 21. Recommended new features
- Light/dark logo variants per corner/kit.
- Team-shareable `.brandkit` zip export/import.
- Undo/soft-delete recovery for deleted kits/assets (deferred prune).

## 22. Detailed implementation requirements
- **Atomic replacement (`D01`, `electron/brand-kits.js:145-151`):** Copy `sourcePath` to new timestamped temp file FIRST, verify size/readability, persist updated `kits.json` atomically, and only THEN retire unreferenced previous slot files (or defer prune).
- **Debounce sliders (`BrandKitWorkspace.tsx:46-53, 224-226`):** Keep optimistic local state for `sizePercent`/`marginPx`/`opacity` and flush `saveBrandKits` after 200ms debounce (plus flush on unmount).
- **Controlled kit name (`L175-179`):** Convert `defaultValue` to controlled `value` synced via debounced save / explicit save-on-change so edits never vanish without blur.
- **Provider routing (`CampaignPanel.tsx:21`):** Replace `generateTextWithGemini3Pro` with `pipelineTextService` so user-selected LLM/local model is honored.
- Add `realpathSync` check inside `electron/brand-kits.js:35-38` `isInside` and memoize `DesignThumb` by serialized design + referenced media URLs only.

## 23. Migration and compatibility considerations
- Keep `<userData>/brand-kits/kits.json` v1 schema and existing `storyBible.brandKitId` references unchanged; keep old logo/clip files until verified reopen.
- Do not break `toExportBrand` contract consumed by FFmpeg export.

## 24. Testing requirements
- Failure-injection tests (`D01`): simulate copy error, disk-full, and `kits.json` write failure during logo/clip replacement — assert original asset survives intact.
- Component tests: rapid slider changes coalesce into 1 debounced `saveBrandKits` call; renaming kit and immediately switching tabs persists new name.
- Unit test: `CampaignPanel` routes text planning through mocked `pipelineTextService` (non-Gemini).

## 25. Acceptance criteria
- Failed asset replacement or metadata save preserves original logo/clip and all project references on disk.
- Slider updates debounce at 200ms (no IPC save per drag tick).
- Kit name input is controlled with zero blur-loss.
- `CampaignPanel` uses `pipelineTextService` instead of hardcoded Gemini-only call.

## 26. Implementation priority
- **P0** for atomic asset replacement (`D01` / `electron/brand-kits.js:145-151`); **P2 (Effort: S)** for debounced sliders, controlled name, and `pipelineTextService` routing (`PKG-18`).
