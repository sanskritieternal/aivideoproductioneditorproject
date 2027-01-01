# UPSCALE — Upscale Pro Cloud Orchestrator & HDR Color Science

> Feature IDs: `F-068` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P1**

## 1. Current purpose
Orchestrates cloud-based image/video upscaling, frame interpolation (RIFE), and SDR→HDR Color Science conversions (LTX ACES EXR, Runway Ruby BT.2020) with local pre/post processing and folder export.

## 2. Current architecture
Clean modular split: `src/workspaces/UpscaleWorkspace.tsx` (830L), `upscaleModels.ts` (184L), `upscaleOps.ts` (742L), `upscaleRuntime.ts` (547L). Dispatches directly to `replicateService.ts`, `ltxService.ts`, and `runwayService.ts`.

## 3. Existing functionality
- Replicate image: `crystal`, `clarity`, `topaz`, `real-esrgan` (limits 8192–12288 px, 4–8×).
- Replicate video: `topaz-video`, `bria-video` (up to 7680 px / 8K), `crystal-video`.
- Frame interpolation: `sczhou/rife` (2×).
- Color Science HDR: `ltx` (`video-to-video-hdr`, ACES HDR returning EXR ZIP) & `runway-ruby` (`ruby`, BT.2020 SDR→HDR up to 30s / 4096 px).
- Local image resize/crop, CPU 3×3 unsharp mask, GPU `OPTICS_LAB` grain, batch queue & folder save.

## 4. Implementation status
**Partially implemented** (`F-068`): cloud models wired, but local video post-processing and codec settings are preview-only/ignored, LTX EXR ZIP has no browser preview (`UpscaleWorkspace.tsx:379`), and a persistent `localStorage` mock toggle (`avpe.upscalePro.mock`) exists.

## 5. User workflows
Add inputs via file/URL/Library/Media Bin → choose enhance model, scale, interpolation, HDR Color Science, and post tweaks → run queue → preview/compare → add to Media Bin or save to output folder.

## 6. Technical dependencies
`replicateService.ts`, `ltxService.ts`, `runwayService.ts`, `src/fx/renderer.ts` (`OPTICS_LAB`), `electron.writeProjectFile`, `src/mcp/livePage.ts`.

## 7. Data dependencies
Queue inputs in component state, `settings.export.outputFolder` and `avpe.upscalePro.mock` in `localStorage`, hardcoded fallback cost rates in `upscaleModels.ts:171-183` (incl. 2% margin).

## 8. Integration points
`src/App.tsx` (`UPSCALE`), `EDIT` / `ASSET_LIBRARY` handoff (`upscaleSeed`), `upscale_` / `upscale_ai_` MCP tools.

## 9. Existing limitations
- **Video sharpening & grain are preview-only** (not baked into cloud output; warned at `upscaleOps.ts:340-342`).
- **H.265/ProRes settings ignored** for cloud video (always H.264 MP4; warned at `upscaleOps.ts:343-345`).
- **GPU grain capped at `FX_MAX = 4096`** (`upscaleRuntime.ts:242`) — silently skipped for >4K outputs even though models target 8K–12K.
- **LTX ACES EXR ZIP** cannot be previewed in browser.
- **German leftover** filename suffix `_vorschau` (`upscaleRuntime.ts:516`).

## 10. Missing functionality
Local open-weight upscaler option (Real-ESRGAN / ComfyUI / FFmpeg `zscale`), background worker/WebGL sharpen, real FFmpeg video encode honoring H.265/ProRes/grain/sharpen, before/after wipe compare player.

## 11. UI/UX problems
Settings imply video grain/sharpen/ProRes apply even when cloud skips them (only small warnings); no live estimated cost/time breakdown sourced from unified `defaultCostRates.ts`; `removeInput` leaves blobs live until unmount.

## 12. Performance concerns
- `upscaleOps.ts:688-712`: CPU 3×3 `unsharpMask` capped at `SHARPEN_MAX_PIXELS = 40_000_000` runs synchronously on the main thread (~156 MB copy on 39 MP frame — freezes UI!).
- `upscaleRuntime.ts:175`: `captureRange` uses real-time `MediaRecorder` WebM @ 40 Mbps (slow, fails cross-origin).
- Module-level `postRenderer` (`FxRenderer`) is never disposed.

## 13. Security concerns
- **Silent mock bypass (`upscaleRuntime.ts:69-75`):** `localStorage.getItem('avpe.upscalePro.mock') === '1'` or `window.__AVPE_UPSCALE_MOCK__ === true` silently replaces every paid call with `sleep(1200/900)` returning input unchanged across sessions (UI badge at `UpscaleWorkspace.tsx:669` helps, but any script can toggle it).
- `saveToFolder` (`upscaleRuntime.ts:348`) passes `settings.export.outputFolder` straight to `electron.writeProjectFile` as base64 without sensitive-path check.

## 14. Reliability concerns
- **Unrevoked blob URL leaks:** `upscaleRuntime.ts:310` (`finalizeImage`) and `:448` (`captureRange`) call `URL.createObjectURL(blob)` with **zero `revokeObjectURL` calls anywhere in `upscale-pro/`**. `UpscaleWorkspace.tsx:264` only revokes input URLs on unmount, not on `removeInput`.
- Note imminent fal/Topaz deprecation risk (`modelLifecycle.ts:93-94`: `fal-ai/topaz/upscale/*` `2027-01-16`).

## 15. Architectural weaknesses
Duplicates fallback pricing (`upscaleModels.ts:171-183`) instead of reading canonical cost registry; bypasses `ProviderGateway` & unified `JobQueue`; lacks `spendGuard`.

## 16. Duplicate or overlapping functionality
Overlaps `NODES` (`upscale` and `rife` nodes calling the same Replicate APIs) and `EXPORT` (transcoding/H.265/ProRes).

## 17. Opportunities for consolidation
Share `upscaleModels.ts` descriptors with `NodeWorkspace` `upscale`/`rife` nodes and `ModelCapabilityRegistry`; delegate video grain/sharpen/H.265/ProRes finalization to `electron/ffmpeg-handler.js` when local finishing is requested.

## 18. Opportunities for AI automation
Auto-recommend enhance model based on input noise/resolution/compression score; auto-detect HDR delivery target from project color pipeline.

## 19. Opportunities for professional improvement
Tiled WebGL2 grain & sharpen removing 4K cap; native/WASM EXR frame sequence viewer for LTX ACES output; split-screen zoomable compare viewer.

## 20. Proposed future architecture
Thin queue UI → `ProviderGateway` (Replicate/LTX/Runway/Local ComfyUI) → optional FFmpeg/WebGL2 finishing pass (real H.265/ProRes/grain/sharpen) → `blobRegistry` + unified `JobQueue`.

## 21. Recommended new features
Local Real-ESRGAN/FFmpeg upscale option, EXR sequence thumbnail/preview, split-wipe compare player, pre-spend job estimate wired to `spendGuard`.

## 22. Detailed implementation requirements
1. Restrict `avpe.upscalePro.mock` (`upscaleRuntime.ts:69-75`) to dev builds or explicit in-app confirmation flag.
2. Route all blob URLs through `blobRegistry` and revoke on `removeInput`/job clear (`PKG-09`).
3. Move `unsharpMask` to Web Worker or WebGL2 shader; support tiled GPU grain above `4096 px`.
4. Replace `_vorschau` (`upscaleRuntime.ts:516`) with `_preview`.
5. Validate `outputFolder` via `sensitive-paths.js` in main process; unify cost rates with `defaultCostRates.ts`.
6. Check `modelLifecycle.ts` replacements for `topaz` before `2027-01-16`.

## 23. Migration and compatibility considerations
Keep `upscale_*` and `upscale_ai_*` MCP names and existing `settings` JSON keys compatible; ignore unknown legacy fields safely.

## 24. Testing requirements
Currently only `briaVideo.test.ts` and `upscaleOps.test.ts`. Add tests for: `upscaleRuntime` mock-gate restriction, blob revocation on `removeInput`/finalize, >4K grain tiling/warning, and cost-rate single-source parity.

## 25. Acceptance criteria
Zero blob leaks after running 10 upscale jobs; UI remains responsive during 39 MP sharpen; video post-settings either bake cleanly via FFmpeg or disable clearly when cloud-only; mock mode cannot persist accidentally in production builds.

## 26. Implementation priority
**P1** (Packages `PKG-09`, `PKG-10`).
