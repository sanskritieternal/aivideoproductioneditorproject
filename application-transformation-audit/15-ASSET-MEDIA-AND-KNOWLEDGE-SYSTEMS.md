# 15 — Asset, Media & Knowledge Systems

## 1. Central Asset & Media Library Audit

- **`AssetLibraryWorkspace.tsx` (673L)** — *Partially implemented*: Browses current project media/refs/shots, Unsplash stock, JSON asset packs, and desktop recent projects.
  - **Code duplication:** Re-implements `toAssetIdSegment`, `buildAssetIdPrefix`, `mapMediaAssets`, `mapReferenceAssets`, `mapShotAssets` instead of importing `src/hooks/useLibraryAssets.ts` (already reused by **8** other workspaces!).
  - **No-op sorting:** `sort === 'recent'` (`L291`) returns unsorted array because `createdAt` is never populated in any mapper.
  - **Placeholder slot:** `src/data/assetPacks.ts:349` (`model-pack-slot-production-props`) is a disabled placeholder button with no asset manifest.
  - **Unexposed library:** `src/data/productionLibraries.ts` (76L — costume, prop, sound, cut presets) is consumed by `src/knowledge/registry.ts` but **hidden** from `AssetLibraryWorkspace`.
  - **Non-existent assumed file:** `src/services/localAssetLibrary*` does **not** exist in this repo.
  - **Security & reliability:** `normalizeAssetPackManifest` accepts arbitrary URL schemes (`window.open` at `L435`, `<a href>` at `L504`); `saveImportedAssetPacks` (`assetPacks.ts:491`) writes to `localStorage['imported_asset_packs_v1']` with **no `try/catch`**; partial recent-project load failures fail silently (`L250`).
- **Media Type System Defect (`src/types.ts`):** `MediaItem.type` only covers `'video' | 'image' | 'audio'`. Consequently, `WORLD_GEN` (`worldHistory.ts:100-108`) and `SET_DESIGN` (`SetDesignWorkspace.tsx:1037,1776`, `SetProWorkspace.tsx:136`) store **`.glb` 3D meshes and `.spz` Gaussian splats as `type: 'image'`**, polluting image pickers and previews!
- **3D CC0 Asset Libraries (`src/setdesign/libraries/`):** Strong unified registry (Poly Haven, ambientCG, Sketchfab, Smithsonian) with license metadata, ZIP extraction via `fflate`, and `<project>/assets/3d/...` storage. Gaps: Draco meshes rejected (no decoder), `MAX_TOTAL_BYTES` (600 MB) only checked when `file.size` is known, downloads buffered in memory instead of streamed via IPC; duplicate legacy `src/services/sketchfabService.ts` still exists.

## 2. Media Processing Subsystems

| Subsystem | Location | Status | Verified Gaps / Risks |
|---|---|---|---|
| **FFmpeg Timeline / Proxy / Delivery** | `electron/ffmpeg-handler.js` (2,364L), `export-settings.js`, `export-guard.js` | Strong | `inspectVideoStream` & `prepareVideoProxy` miss `-protocol_whitelist`; `resolveSourcePath` falls back to unguarded `file://`; unbounded `videoStreamInfoCache`; `workDir` leak on sync throw; classic `renderTimeline` skips `exportGuard`; `fileStem` `".."` edge case; verify `ffmpeg-static` in `asarUnpack`. |
| **Studio Tool Renderers** | `electron/studio-render.js`, `{reel,promo,explainer,stickman,clipping}-render.js` | Solid reuse | `reel-ipc.js:172-194` leaks partial `.rendering.mp4` on cancel/error & lacks `audio/flac`; `promo`/`explainer`/`stickman` cancel returns hardcoded `{ ok: true }`. |
| **Playback Compositor & Render Cache** | `src/playback/*`, `electron/playback-cache.js`, `playback-render.js` | Solid | `playbackRender:start` has no concurrent session cap; `playback-cache.js` has 8 silent catch blocks; `Choreography` writes exported MP4 into this auto-pruned 7-day cache! |
| **WebGL2 Multi-Pass FX Engine** | `src/fx/*` (9 effects) | Strong | `MAX_DIMENSION = 4096` silently downscales >4K; `sharedFailed` permanently kills previews after 1 init error; `photorealizer/model.ts:11` CoreML mask stub; `ofx.ts` never calls `destroyInstance`; `vr360Reframe` lacks `cpu.ts`/parity tests; `fxLab.ts:114` unescaped `innerHTML`. |
| **OpenEXR Codec** | `src/media/exr/*` | Partial | Custom codec supports `NONE/RLE/ZIPS/ZIP/PXR24`; **missing `PIZ`, `B44(A)`, `DWAA/DWAB`** (`exrCompression.ts:3`). Three.js fallback handles scan-line `PIZ/DWAA/DWAB` only, dropping `UINT` & non-RGBA AOVs. **6-entry LRU = 780 MB–multi-GB**; unrevoked blob URL leak (`exrLoader.ts:128`); German error strings. |
| **Native OpenFX Host** | `native/ofx-host/*`, `electron/ofx/*` | Partial (macOS-only) | `Makefile` uses `xcrun clang++` & `/Library/OFX/Plugins`; no `.exe`/Windows/Linux build. **`ofx:bake` (`registerOfxIpc.js:150-156`) trusts caller `ffmpegPath`, `input`, `output`, `bundlePath`.** |
| **Depth Anything V2 (Local AI)** | `src/workspaces/fusion-shared/depthEstimator.ts` | Solid | Downloads ~99 MB ONNX from Hugging Face with **no SHA-256/SRI verification**; offline failure if uncached. |
| **Whisper / OCR / Audio DSP** | `sherpa-onnx-node`, `tesseract.js`, `audioMastering`, `multicam/align.ts` | Strong | `remoteAudioMasteringProvider.ts` is an unconfigured stub; `APP-137`/`APP-139` diarization & Hindi/Gujarati follow-ups open. |

## 3. Knowledge Systems (Two Distinct Domains Currently Conflated)

1. **Cinematic Knowledge Registry (`src/knowledge/registry.ts`):** Pure, well-tested domain library encoding **13 preset families** (`shotType`, `lighting`, `camera`, `lens`, `movement`, `composition`, `weather`, `eyeline`, `screenSide`, `costume`, `prop`, `sound`, `cut`), **19 conflict rules**, and prompt phrase builders. *Keep & elevate* as the single semantic source for all filmmaking presets (`F-039`).
2. **Research & External Knowledge (`NOTEBOOKLM` workspace):**
   - *Internal Research* (`ProjectResearchPanel`): Brave Search → max 12 `researchReports` dossiers → Moodboard import. Unvalidated `<a href={hit.url}>`, hotlinked external thumbnails.
   - *Knowledge Graph* (`KnowledgeGraphPanel`): Custom SVG graph over reports/links/topics. Uses `Math.random()` positions, runs 420-frame React `forceRender` loop, zero keyboard access, unvalidated `selected.url`, mixes DE/EN stopwords.
   - *NotebookLM MCP* (`NotebookLMPanel` + `electron/mcp-client.js`): Pinned `notebooklm-mcp-server==0.1.15` via `uv`. Ephemeral chat/notebook selection; cannot push answers back to `researchSources` / ScriptGen Step 2.

## 4. Target Central Asset & Reference Graph (`F-120`)

Introduce one project- and studio-aware **Asset Graph** (backed by `media/` files + SQLite index `F-137` on desktop):

- **Expanded `MediaItemType`:** `'image' | 'video' | 'audio' | 'model3d' | 'splat' | 'lut' | 'document' | 'font' | 'subtitle' | 'motion'`.
- **Canonical Asset Record:** `{ id: uuid, kind, path, sha256, mime, bytes, width, height, duration, fps, colorSpace, projectId, createdAt, updatedAt, tags[], license, sourceKind, provenance: { modelId, provider, promptVersionId, seed, parentIds[], consentId } }`.
- **Explicit Reference Edges:** `used_in_shot`, `anchors_character`, `anchors_environment`, `used_in_episode`, `derived_from`, `packed_in_bundle` — enabling instant **"Where is this used?"**, safe delete impact warnings, cross-project reuse, and automatic stale-shot detection when a character reference image is edited (`shotIdentity.ts:14` gap closed!).
- **Central Blob Lifecycle Registry (`F-140`):** Ref-counted URL acquisition/revocation fixing all 9+ confirmed leak sites (`exrLoader`, `upscaleRuntime`, `PhotoWorkspace`, `SetDesign`, `Previs`, `CueTimeline`, `SwapTab`, `sonauto`, `sonilo`).
