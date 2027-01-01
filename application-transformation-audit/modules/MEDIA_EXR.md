# MEDIA_EXR — OpenEXR Decoder/Encoder & LRU Cache

> Feature IDs: `F-077`, `F-123` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P1**

## 1. Current purpose
Provides pure-JS/hybrid OpenEXR decoding, encoding, metadata inspection, and LRU thumbnail/frame caching for HDR VFX, LTX ACES output, and ACEScg finishing workflows.

## 2. Current architecture
`src/media/exr/` (17 source files + 1 test + 5 binary fixtures): `exrCompression.ts`, `exrDecode.ts`, `exrRead.ts`, `exrLoader.ts`, `index.ts`. Hybrid design pairs a custom codec with a Three.js `EXRLoader` fallback.

## 3. Existing functionality
- Native JS decode + encode: `NONE`, `RLE`, `ZIPS`, `ZIP`, `PXR24` (scan-line & tiled level-0, single- & multi-part, HALF/FLOAT/UINT).
- Three.js fallback (`exrRead.ts:59-236`): **scan-line** `PIZ`, `DWAA`, `DWAB`.

## 4. Implementation status
**Partially implemented** (`F-077`, `F-123`): confirmed missing codecs in `exrCompression.ts:3-4,211` (`PIZ`, `B44(A)`, `DWAA/DWAB`, `HTJ2K`).

## 5. User workflows
Import `.exr` plate via `IMPORT` (`MediaCard.tsx:14` EXR thumbnail), inspect/grade in `POST`/`COMPOSITING`, or receive EXR ZIP sequences from LTX ACES in `UPSCALE`.

## 6. Technical dependencies
Three.js `EXRLoader`, browser `Blob`/`URL.createObjectURL`, `src/workspaces/media-pro/MediaCard.tsx`, `src/fx/effects/acesTransform`.

## 7. Data dependencies
In-memory LRU frame cache (`exrLoader.ts:138`, `MAX_ENTRIES = 6`), binary `.exr` files / fixtures.

## 8. Integration points
`IMPORT`, `EDIT`, `POST`, `COMPOSITING`, `UPSCALE` (LTX HDR ZIP output).

## 9. Existing limitations
- `B44`/`B44A` and `HTJ2K` rejected outright (`exrRead.ts:67-68`).
- **Tiled** `PIZ`/`DWAA`/`DWAB` unsupported (`exrRead.ts:199`).
- `PIZ` fallback **drops `UINT` channels** (`exrRead.ts:218`).
- `DWAA`/`DWAB` fallback **only reads `R, G, B, A, Y`** — all arbitrary AOV/pass layers are dropped (`exrRead.ts:231`).
- **German leftover error strings:** `exrCompression.ts:218` (`'Unkomprimierter EXR-Block ist zu kurz.'`), `exrDecode.ts:209` (`'EXR-Bildfenster ist leer.'`), `exrLoader.ts:40` (`'Leere Antwort'`).

## 10. Missing functionality
Full native/WASM OpenEXR decoding (`PIZ`, `B44(A)`, `DWAA/DWAB`, tiled, mipmaps, arbitrary AOVs, `UINT`), EXR sequence reader for LTX ACES ZIPs, EXR writer for graded 16-bit HDR master export.

## 11. UI/UX problems
Dropping AOVs/UINT channels happens without clear layer-loss UI summary; German errors leak into an English UI; LTX ACES EXR ZIPs lack preview player.

## 12. Performance concerns
- **`exrLoader.ts:138`:** LRU cache capped by **entry count (`MAX_ENTRIES = 6`)**, NOT byte size — ~130 MB per 4K float RGBA layer means **~780 MB+ single-layer, multi-GB for multi-layer EXRs**!
- Decoding executes in main renderer thread unless offloaded to worker.

## 13. Security concerns
Ensure untrusted/corrupted `.exr` headers enforce max dimensions/allocation caps before allocating float arrays (prevent zip-bomb / header OOM DoS).

## 14. Reliability concerns
- **Unbounded blob URL leak (`exrLoader.ts:128,154-158`):** `previewUrl()` calls `URL.createObjectURL(blob)` and **never calls `revokeObjectURL` on cache eviction**! `MediaCard.tsx:14` also creates unrevoked EXR thumb URLs.

## 15. Architectural weaknesses
Split between custom JS codec and partial Three.js fallback yields inconsistent channel/compression support; `src/media/exr/index.ts` flagged unimported in static scan (likely dynamic/barrel consumer).

## 16. Duplicate or overlapping functionality
Overlaps Three.js `EXRLoader` used directly elsewhere (e.g., HDRI env maps in `SetDesign`).

## 17. Opportunities for consolidation
Adopt one WASM OpenEXR build (or native Electron OpenEXR helper) powering `IMPORT`, `COMPOSITING`, `POST`, `UPSCALE` LTX ZIPs, and `SetDesign` HDR/EXR textures consistently.

## 18. Opportunities for AI automation
Auto-tag EXR AOV passes (`depth`, `normal`, `crypto`, `diffuse`, `specular`) into `CompShell` Shuffle nodes and AI Relight guides.

## 19. Opportunities for professional improvement
End-to-end 16-bit ACEScg HDR pipeline (`F-123`) matching Luma Ray 3.2 EXR output + DaVinci Resolve finishing without 8-bit clamping.

## 20. Proposed future architecture
Worker-based WASM/native OpenEXR codec + byte-bounded LRU cache (`256 MB`) + ref-counted `blobRegistry` + unified EXR sequence reader for LTX/Render export.

## 21. Recommended new features
EXR sequence viewer, AOV channel selector in `MediaCard` / `CompShell`, byte-budget cache setting, 16-bit EXR export option in `EXPORT`.

## 22. Detailed implementation requirements
1. Switch `exrLoader.ts:138` LRU cap from `MAX_ENTRIES = 6` to byte budget (e.g. `256 MB`) and call `revokeObjectURL` via `blobRegistry` on eviction (`PKG-09`).
2. Translate German error strings (`exrCompression.ts:218`, `exrDecode.ts:209`, `exrLoader.ts:40`).
3. Enforce max width/height/channel allocation guard on header parse.
4. Plan WASM/native OpenEXR replacement supporting `PIZ`/`B44`/`DWAA`/tiled/AOVs/UINT (`PKG-23`).
5. Warn visibly when Three.js fallback drops `UINT` or non-RGBA AOVs.

## 23. Migration and compatibility considerations
Keep existing `exrLoader` public API and 5 binary fixtures intact; new WASM codec should pass all existing `exr.test.ts` cases plus multi-AOV DWAA/PIZ fixtures.

## 24. Testing requirements
Existing `src/media/exr/exr.test.ts` + 5 fixtures (`dwaa_half`, `multipart_piz`, `multipart_zip`, `piz_float`, `piz_half`). Add byte-cap eviction + blob revoke test, malformed header OOM guard test, and AOV warning test.

## 25. Acceptance criteria
Loading 20 4K EXRs keeps cache ≤256 MB with zero leaked blob URLs; zero German error strings remain; multi-AOV DWAA files either preserve AOVs or explicitly warn.

## 26. Implementation priority
**P1** (cache/blob/error fixes `PKG-09`); full codec/HDR in **P2** (`PKG-23`).
