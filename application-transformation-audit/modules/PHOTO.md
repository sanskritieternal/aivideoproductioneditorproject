# PHOTO — Photo Pro Layer, Mask & AI Retouch Editor

> Feature IDs: `F-067` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P1**

## 1. Current purpose
Provides non-destructive raster/text/adjustment-layer image editing, selections, masks, smart filters via GPU `FxRenderer` / async OFX, AI inpaint/expand (Replicate/FAL), Gemini neural looks, and Shot Match inside the studio.

## 2. Current architecture
Monolithic shell `src/workspaces/PhotoWorkspace.tsx` (3,378 lines) coordinating pure domain modules in `src/workspaces/photo-pro/` (`compositor.ts` 177L, `pixelStore.ts` 71L, `usePhotoAiLiveCommands.ts`, `fillModels.ts`, `adjustments`, `layerMask`, `selectionOps`, `shotMatch`, `brush`, `paintCompose`).

## 3. Existing functionality
Raster & text layers, adjustment layers, masks, smart filters (`FxRenderer`/OFX), clone/selection/wand tools, Shot Match, AI inpaint/generative fill, canvas expand + fill, Gemini neural looks + local haze/skin looks, resize, PNG export, MCP `photo_*` / `photo_ai_*` live commands.

## 4. Implementation status
**Fully implemented** (`F-067`). Note `photo-pro/fillModels.ts:83` mentions "pass a stub" strictly as a unit-test seam, not a production stub.

## 5. User workflows
Open/import still or send from Asset Library / Layer Split → stack edits/masks/adjustments → run AI fill/expand or Shot Match → export PNG or push back to Media Bin/Timeline.

## 6. Technical dependencies
`src/fx/renderer.ts`, `src/fx/ofx.ts`, `src/services/replicateService.ts`, `falAiService.ts`, `geminiService.ts`, `src/mcp/livePage.ts`.

## 7. Data dependencies
In-memory `PhotoDoc` backed by copy-on-write canvas store `pixelStore.ts` (clean `gc()` zeroing `width/height = 0`), plus temporary object URLs.

## 8. Integration points
`src/App.tsx` workspace switch (`PHOTO`), `LAYER_SPLIT` handoff (`splitApp.ts:121-147`), `ASSET_LIBRARY`, `DESIGN`, `EDIT`, MCP `photo_*` / `photo_ai_*` tools.

## 9. Existing limitations
Huge 3,378L single-file UI shell; **1.6 GB** in-memory undo history cap (`PhotoWorkspace.tsx:133`); synchronous `getImageData` readbacks for non-`look` adjustments; module-level scratch canvases never shrink.

## 10. Missing functionality
Spill-to-disk/IDB undo snapshots, non-destructive RAW/16-bit HDR document pipeline, smart-object linking to project asset UUIDs, shared mask brush reusable inside `IMAGE_GEN`.

## 11. UI/UX problems
Dense 3,378L workspace hinders rapid discovery of AI tools vs traditional tools; no unified take-comparison strip against original/previous AI fill versions; lacks resizable dockable panels across wide/dual monitors.

## 12. Performance concerns
- `PhotoWorkspace.tsx:133`: `HISTORY_BYTE_BUDGET = 1.6 * 1024 * 1024 * 1024` (1.6 GB RAM in renderer).
- `photo-pro/compositor.ts:117`: `JSON.stringify(layer)` used as prefix-cache signature on every frame draw (`volatileId` path).
- `photo-pro/compositor.ts:101`: synchronous `ctx.getImageData(0, 0, w, h)` per non-`look` adjustment layer.
- `photo-pro/compositor.ts:33-35`: module-level `scratch.canvas`, `maskScratch.canvas`, and `measureCtx` stay allocated forever at peak document dimensions.

## 13. Security concerns
AI fill/neural look requests inherit provider key exposure when managed proxy mode is off; unvalidated external image URLs should pass CORS/scheme checks before canvas export.

## 14. Reliability concerns
Unpaired object URLs: `PhotoWorkspace.tsx:969,1524,1666` call `createObjectURL`, while `revokeObjectURL` appears only at `:271` and `:1669` (plus `usePhotoAiLiveCommands.ts:132` relies on unmount cleanup). `handleCloseProject` in `App.tsx:4103-4162` does not reset `photoEditor` state cleanly.

## 15. Architectural weaknesses
Monolith UI (`PhotoWorkspace.tsx`) couples canvas pointer loops, history, AI fills, and MCP hooks; duplicate basename `compositor.ts` collides with `src/playback/compositor.ts`.

## 16. Duplicate or overlapping functionality
Overlaps `DESIGN` (layer/text/PNG export) and `IMAGE_GEN` (needs brush mask/inpaint). Name collision between `photo-pro/compositor.ts` and `playback/compositor.ts`.

## 17. Opportunities for consolidation
Extract reusable `<MaskCanvasOverlay>` shared between `PHOTO`, `IMAGE_GEN` (inpaint/outpaint), and `VIDEO_GEN` (targeted retake); rename `photo-pro/compositor.ts` → `photoLayerCompositor.ts`; keep `PHOTO` UX independent from template-driven `DESIGN`.

## 18. Opportunities for AI automation
Prompt-driven layer-stack recipes, automatic subject/sky/skin masking (feeding `FX_ENGINE` photorealizer too), batch Shot Match across storyboard stills.

## 19. Opportunities for professional improvement
16-bit float working buffer, PSD/EXR layer import/export, adjustment layer curves/HSL GPU shaders eliminating `getImageData`.

## 20. Proposed future architecture
Thin `PhotoWorkspace` shell + `photoDocumentStore` (256 MB RAM + IDB snapshot spill) + GPU-accelerated `photoLayerCompositor` + unified `blobRegistry` + `spendGuard`/`ProviderGateway` AI fill runner.

## 21. Recommended new features
Reusable mask export to `IMAGE_GEN`, non-destructive AI fill layer history (keep prompt/seed/model per fill), Smart Asset link back to storyboard shots, batch resize/retouch.

## 22. Detailed implementation requirements
1. Lower `HISTORY_BYTE_BUDGET` to `256 MB` with optional IDB/disk spill (`PKG-16`).
2. Replace `JSON.stringify(layer)` (`compositor.ts:117`) with monotonic layer revision counters.
3. Route all `createObjectURL` calls (`L969,1524,1666`, `usePhotoAiLiveCommands:132`) through ref-counted `blobRegistry` (`PKG-09`).
4. Shrink/release module-level scratch canvases on document close/unmount and reset `photoEditor` on `handleCloseProject`.
5. Split `PhotoWorkspace.tsx` into Tools / Canvas / Layers / AI-Fill / Inspector modules.

## 23. Migration and compatibility considerations
Keep `PhotoDoc` serialization & `photo_*` / `photo_ai_*` MCP names intact; rename `compositor.ts` with temporary re-export shim until callers update.

## 24. Testing requirements
Existing strong 15 unit test files in `src/workspaces/photo-pro/`. Add tests for: history byte eviction + spill restore, object URL refcount release on replace/unmount, cache invalidation without `JSON.stringify`, and `handleCloseProject` reset.

## 25. Acceptance criteria
Peak RAM stays bounded under 256–350 MB during 50 raster edits on 4K canvas; zero unrevoked blob URLs after closing document; switching projects clears `photoEditor`; existing 15 tests remain green.

## 26. Implementation priority
**P1** (Packages `PKG-09`, `PKG-16`).
