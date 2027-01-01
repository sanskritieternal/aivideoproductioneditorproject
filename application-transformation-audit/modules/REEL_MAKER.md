# REEL_MAKER — Reel Maker & Ad Studio

> Registry: `F-079` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P1** · Target: Short-Form Production Suite

## 1. Current purpose
Generates voiced, captioned vertical/square/wide reels from a topic, script, website URL, or CSV/XML product catalogue, plus a separate UGC presenter Ad Studio tab producing model-backed multi-variant product videos.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:68-75` under group `CREATE` with all UI modes enabled and lazy import `../reel/ReelMakerPage`. `src/reel/ReelMakerPage.tsx:8-21` renders two tabs (`Reel` / `UGC ads`), keeping `ReelMakerWorkspace` mounted while lazy-loading `AdStudio`.

## 3. Feature inventory & registry IDs
- `F-079` (`REEL_MAKER`): Single reel generation (topic/script/site/catalogue), hook variants, presenter overlay, music bed, batch folder export, and separate UGC Ad Studio (`src/ads/`).

## 4. Current status & completeness
Partially implemented. Core rendering, voice synthesis, claim checking, batch folder allowlisting, and Ad Studio persistence work; however, MCP automation is absent, `ReelMakerWorkspace` bypasses central routing/spend guards, and IPC error cleanup lags behind sibling Studio Tools.

## 5. User flows & operator experience
- **Reel tab:** Choose mode (`topic`, `script`, `site`, `catalogue`), edit script lines, select voice/captions/look/format/music/presenter, preview via shared `drawReelFrame` canvas, render via desktop save dialog or chosen batch folder, then click Add to project.
- **UGC ads tab:** Manage ad sets, presenters, products, and places; run model-backed reference video generation via `src/ads/adStore.ts` that keeps running across page switches.

## 6. Architecture & file map
- UI: `src/reel/ReelMakerPage.tsx`, `src/reel/ReelMakerWorkspace.tsx` (802L), `src/reel/PicturesPanel.tsx`, `src/reel/ReelChannelPicker.tsx`, `src/ads/AdStudio.tsx`, `src/ads/AdReferences.tsx`.
- Domain logic: `src/reel/adScript.ts`, `adSession.ts`, `catalogue.ts`, `catalogueBatch.ts`, `linePlanner.ts`, `pictures.ts`, `presenter.ts`, `presenterFlow.ts`, `reelExport.ts`, `reelMusic.ts`, `reelSession.ts`, `reelTypes.ts`, `reelVoice.ts`, `siteFacts.ts`, `variantRun.ts`, `variants.ts`, `visuals.ts`, `looks/*`; `src/ads/adRules.ts`, `adRun.ts`, `adStore.ts`, `adTypes.ts`.
- Main process: `electron/reel-ipc.js` (200L), `electron/reel-render.js`, `electron/reel-presenter.js`, `electron/reel-visuals.js`.

## 7. State, persistence & storage
Reel state lives in React component memory inside `ReelMakerWorkspace.tsx` (no disk draft persistence, though kept mounted across Reel/UGC tab switches). Ad sets and presenters persist in IndexedDB (with disk-copy wrapper and memory fallback) via `src/ads/adStore.ts:20-22` (`ai-video-ads`, `ai-video-ad-presenters`). Completed `take.url` values are stripped on load at `src/ads/adStore.ts:36`.

## 8. IPC, backend & filesystem boundaries
`electron/reel-ipc.js` registers `reel:chooseFolder`, `reel:cancel`, `reel:presenterAudio`, and `reel:render`, streaming `reel:progress`. Batch outputs restrict writes to session-picked folders (`batchTarget`, `electron/reel-ipc.js:32-38`). Payload caps: `MAX_JOB_BYTES = 400 MB`, `MAX_PRESENTER_BYTES = 150 MB`. `chooseOutput` is reused by Promo, Explainer, and Stickman IPC modules.

## 9. AI models, routing & spend guards
- `src/reel/ReelMakerWorkspace.tsx:64-65` calls `generateMusicWithLyria2` and `generateTextWithGemini3Pro` directly, bypassing `textRoute()` and `spendGuard`.
- By contrast, `src/ads/adStore.ts:83-88` (`askAdText`) correctly routes through `textRoute()` and checks/records spend via `checkSpend`/`recordSpend`.
- Narration uses Edge voices or custom voice endpoints via `pageVoiceReady`/`pageVoiceSettings`; presenter videos call `generateAvatarVideo`.

## 10. MCP tools & automation surface
None. `src/workspaces/studioToolsRegistry.ts:73` declares `mcpPrefixes: []`, leaving Reel Maker and Ad Studio invisible to external MCP agents.

## 11. Dependencies & cross-module coupling
- `src/ads/adStore.ts:9` and `src/ads/AdStudio.tsx:8` import `textRoute` from `src/clipping/clippingApp.ts` (accidental global routing hub).
- Exports `chooseOutput` (`electron/reel-ipc.js`) and `reelMediaItem`/`voiceLines`/`textToLines` (`src/reel/reelSession.ts`) consumed by `PROMO_TEMPLATES` and `EXPLAINER_VIDEOS`.
- Updates Script Generator channel topic usage (`src/reel/ReelMakerWorkspace.tsx:408`).

## 12. Overlap, duplication & consolidation targets
`AUDIO_EXTENSIONS` and `toBuffer` are duplicated across `electron/reel-ipc.js`, `electron/promo-ipc.js`, and `electron/stickman-ipc.js`. Voice narration, caption styling, and ffmpeg muxing overlap with Promo and Explainer and belong in a shared Short-Form Production pipeline.

## 13. Verified bugs & defects
1. **Spend/routing bypass:** `src/reel/ReelMakerWorkspace.tsx:64-65` skips `textRoute()` and `spendGuard` for both script generation and Lyria 2 music calls.
2. **Orphan `.rendering.mp4` leak:** `electron/reel-ipc.js:172-194` writes to `${save.filePath}.rendering.mp4` and renames on success, but lacks `fs.rmSync(partial, { force: true })` in `catch` (unlike `promo-ipc.js:103-105` and `explainer-ipc.js:62-64`).
3. **Missing FLAC MIME mapping:** `electron/reel-ipc.js:40` `AUDIO_EXTENSIONS` omits `'audio/flac': '.flac'` (present in `electron/promo-ipc.js:21`), falling back to `.mp3`.
4. **Silent topic-mark failure:** `src/reel/ReelMakerWorkspace.tsx:408` catches failed `markTopicUsed` saves with an empty handler after a successful render.
5. **Dropped `take.url` on reload:** `src/ads/adStore.ts:36` removes `url` from every saved take when loading from IndexedDB, losing direct replay links after restart.
6. **Missing timeline handoff:** `ReelMakerWorkspace.tsx:67` ignores `onAddToTimeline` (only `AdStudio` receives it in `ReelMakerPage.tsx:18`).

## 14. Security, privacy & safety risks
Batch folder allowlisting (`allowedFolders`) properly blocks arbitrary renderer-supplied output paths. However, site fetching (`readPage.ts`) and presenter likeness handling require provenance/consent tracking on every exported variant; bypassing `spendGuard` allows unbudgeted paid API calls in Reel Maker.

## 15. Performance & scalability risks
`ReelMakerWorkspace.tsx` keeps full audio/music/presenter `Uint8Array` buffers in React state and transfers up to 400 MB over IPC per render; batch and variant runs render sequentially and do not persist intermediate drafts on crash.

## 16. UX, accessibility & design-token compliance
Root uses `overflow-y-auto p-4 lg:flex-row` (`ReelMakerWorkspace.tsx:439`); canvas preview sets `role="img"` and `aria-label`. Unification of error banners, progress labels, and `onAddToTimeline` parity with sibling tools is needed.

## 17. Error handling, resilience & observability
File render success, topic-used update (`:408`), and media-bin insertion (`:415`) are separate milestones with no retry queue when topic persistence fails. `reel:cancel` accurately returns `{ ok: !!controller }` (`electron/reel-ipc.js:140`).

## 18. Testing & verification coverage
Strong unit coverage: 16 test files under `src/reel/` (`adClaims`, `catalogue`, `pictures`, `presenter`, `presenterFlow`, `reel`, `reelExport`, `reelMusic`, `reelSession`, `reelVoice`, `siteFacts`, `variantRun`, `variants`, `visuals`, `looks/dataLooks`, `looks/looks`), `src/ads/ads.test.ts`, and 4 Electron tests (`reel-ipc`, `reel-presenter`, `reel-render`, `reel-visuals`). Gaps: no test asserting `.rendering.mp4` deletion on failure, FLAC extension handling, spend-guard enforcement, or topic-write retry.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_REEL_MAKER.md`. Update it when adding `reel_*` MCP tools, `onAddToTimeline`, and spend-guard error messaging.

## 20. Data migration & compatibility
Keep existing `ai-video-ads` and `ai-video-ad-presenters` IndexedDB records readable; treat missing approval history on legacy ad sets as unknown. Persist stable media/file path references alongside `take.url` rather than stripping playback pointers unconditionally.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Preserve existing reel looks, claim checking, batch allowlisting, and Ad Studio store; harden IPC cleanup, route all AI calls through shared `studioRoutes` + `spendGuard`, and add MCP + timeline parity.

## 22. Target architecture & shared-system reuse
Extract `textRoute`/`hearingRoute`/`pictureRoute` into `src/services/studioRoutes.ts`, share `electron/shortform-ipc-utils.js` (`AUDIO_EXTENSIONS`, `toBuffer`, safe partial-file cleanup), and reuse the common voice/caption/render pipeline with `PROMO_TEMPLATES` and `EXPLAINER_VIDEOS`.

## 23. Concrete implementation changes
1. Route `ReelMakerWorkspace.tsx:64-65` `askText` and `composeMusic` through `studioRoutes` + `checkSpend`/`recordSpend`.
2. Add `'audio/flac': '.flac'` at `electron/reel-ipc.js:40` and delete `partial` in `catch` at `electron/reel-ipc.js:172-194`.
3. Surface failed `markTopicUsed` saves (`:408`) as a retryable warning banner instead of swallowing errors.
4. Persist durable media references or local file paths for Ad Studio takes (`src/ads/adStore.ts:36`) so reloads retain playback.
5. Wire `onAddToTimeline` into `ReelMakerWorkspace.tsx` and add `src/mcp/modules/reelTools.ts` (`reel_*`) updating `studioToolsRegistry.ts:73`.

## 24. Acceptance criteria & verification gate
Unit tests verify: `askText`/`composeMusic` reject when spend limit blocks; `reel:render` deletes `.rendering.mp4` on abort/throw; `audio/flac` maps to `.flac`; failed `markTopicUsed` leaves the rendered MP4 intact and offers retry; `adStore` preserves durable media paths; `reel_*` MCP tools pass module tests.

## 25. Dependencies, risks & rollout notes
Coordinate with `AI_CLIPPING` (`studioRoutes.ts` extraction) and `PROMO_TEMPLATES`/`EXPLAINER_VIDEOS` (shared IPC helper). Low migration risk since render payload schemas stay backward-compatible.

## 26. Implementation priority
**P1** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Unbudgeted paid calls and leaked partial MP4 files affect cost safety and disk hygiene directly.
