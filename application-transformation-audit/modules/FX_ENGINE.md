# FX_ENGINE — WebGL2 Multi-Pass Float FX Engine & Bake

> Feature IDs: `F-075`, `F-076` · Status: **Partially implemented** · Action: **IMPROVE** / **INVESTIGATE** · Priority: **P1**

## 1. Current purpose
Provides real-time and offline GPU-accelerated float image/video effects (film emulation, optics, lens physics, grading, ACES 1.3 transform, deband, VR/360 reframe) with CPU reference implementations for parity verification and FFmpeg baking.

## 2. Current architecture
`src/fx/renderer.ts` (460L WebGL2 engine), `registry.ts` (170L, 9 effects), `bake.ts` (357L), `ofx.ts` (299L host bridge), plus `src/fx/effects/<name>/{index,model,cpu,shader,parity}.ts` and dev harness `src/fx/dev/fxLab.ts`.

## 3. Existing functionality
9 registered effects with WebGL2/CPU parity matrix:
- Full parity + fixtures (`cpu`, `shader`, `parity`, `test`, `__fixtures__`): `deband`, `fakeDiagnostic`, `filmEmulation`, `lensPhysics`, `photorealizer`.
- Partial parity: `opticsLab` (no `parity.ts`), `primaryGrade` (dev-only `color-pro/primaryGradeParity.ts`, no fixtures), `acesTransform` (no `parity.ts` or fixtures), `vr360Reframe` (**shader only** — no `cpu.ts`, `parity.ts`, tests, or fixtures).

## 4. Implementation status
**Partially implemented** (`F-075`); `photorealizer` CoreML mask provider is a confirmed **Placeholder** (`F-076`, `src/fx/effects/photorealizer/model.ts:10-11,45`).

## 5. User workflows
Attach FX instances onto `clip.fxStack` (via `EDIT`, `POST`, `PHOTO`, `UPSCALE`, or `VR_360` UI) → preview live via shared `FxRenderer` → keyframe parameters → bake via `bake.ts` during `EXPORT` or `UPSCALE`.

## 6. Technical dependencies
WebGL2 context, `electron/fx-bake.js`, `electron/ofx/*` (`NATIVE_OFX`), `src/vr/*`, `src/media/exr/*`.

## 7. Data dependencies
Serializable `FxStack` attached to `TimelineClip` / `PhotoDoc`; film spectral LUT data; baked frame temp cache.

## 8. Integration points
`EDIT`, `POST` (`color-pro/nodeStack.ts`), `PHOTO` (smart filters), `UPSCALE` (`OPTICS_LAB` grain), `EXPORT` (`bake.ts`), `COMPOSITING`, `VR_360`, MCP `fx_*`.

## 9. Existing limitations
- `renderer.ts:41`: `MAX_DIMENSION = 4096` silently downscales >4K images/frames.
- `bake.ts:157`: `nativeChainFor` **throws** if any OFX effect has `mix < 0.9999` (no partial-mix OFX export!).
- `photorealizer/model.ts:10-11`: `(the CoreML mask provider is a stub)` — always renders constant `PHOTOREALIZER_DEFAULT_MASKS = { skin: 0, plastic: 1, highlight: 1, edge: 0, detail: 1 }` (`L45`).
- `registry.ts:46-48` overrides `adjustmentLayerGuard: true` → `false` for new instances (preventing fades-to-black from turning transparent).

## 10. Missing functionality
Tiled rendering for >4K / 8K / 12K frames, partial-mix OFX export blend, real local ONNX/CoreML segmentation masks for `photorealizer`, `vr360Reframe` CPU fallback + tests.

## 11. UI/UX problems
Photorealizer exposes skin/plastic/edge sliders implying dynamic per-subject masking when masks are actually constants; silent downscale above 4096 px gives no user warning.

## 12. Performance concerns
`MAX_DIMENSION = 4096` forces silent quality loss on 6K/8K masters; `ofx.ts:242` keyframed OFX falls back to frame-by-frame IPC `renderStackAsync`.

## 13. Security concerns
**Dev-only XSS (`src/fx/dev/fxLab.ts:114`):** Writes `el.innerHTML` with unescaped `r.name` (includes `error.message`).

## 14. Reliability concerns
- `renderer.ts:449`: `sharedFailed = true` **permanently disables shared WebGL2 previews** after a single init failure (no retry on context restore!).
- `ofx.ts:242,258`: module-level `asyncRenderer` is never disposed and `instanceId` (`${instance.id}@${width}x${height}`) never calls `destroyInstance` — unbounded native host memory leak across resizes/clips!
- Note dependency inversion: `src-fx` imports from `ws-color-pro` (2 refs in `module-dependencies.json`).

## 15. Architectural weaknesses
Missing CI parity coverage on 4 of 9 effects; no shared tiled renderer; layer inversion (`src-fx` → `ws-color-pro`).

## 16. Duplicate or overlapping functionality
`opticsLab` sensor grain used by `Upscale` duplicates preview-only noise logic; `vr360Reframe` duplicates sphere math conventions separately from `stageModel.ts`.

## 17. Opportunities for consolidation
Break `src-fx` → `ws-color-pro` inversion; share `FxRenderer` tiled pipeline across `EDIT`, `POST`, `PHOTO`, `UPSCALE`, and `EXPORT` (eliminating `postRenderer` leak in `upscaleRuntime.ts`).

## 18. Opportunities for AI automation
Real local ONNX segmentation masks (shared across `photorealizer`, `PHOTO`, `COMPOSITING`, and `IMAGE_GEN` masking) replacing the CoreML stub.

## 19. Opportunities for professional improvement
Tiled 16/32-bit float ACEScg execution supporting 8K–12K frames; WebGL context-lost auto-recovery; native partial-mix OFX blending pass.

## 20. Proposed future architecture
Tiled WebGL2/WebGPU float `FxEngine` (zero `src-fx` → workspace imports) + explicit host resource lifecycle (`destroyInstance` + context recovery) + real pluggable segmentation provider.

## 21. Recommended new features
8K+ tiled shader runner, real segmentation masks for `photorealizer`, `vr360Reframe` CPU reference, preflight warning for partial-mix OFX before export.

## 22. Detailed implementation requirements
1. Reset/retry `sharedFailed` on `webglcontextrestored` / explicit retry (`PKG-16`).
2. Track and invoke `destroyInstance` on resize/clip-change/unmount in `ofx.ts:258` (`PKG-16`).
3. Support partial-mix OFX export blend or fail preflight cleanly with actionable warning (`bake.ts:157`).
4. Escape `r.name` / use `textContent` in `fxLab.ts:114`.
5. Either plug real local mask model into `photorealizer` (`PKG-24e`) or label masks honestly as fixed presets (`F-076`).
6. Add `parity.ts` / fixtures for `opticsLab`, `primaryGrade`, `acesTransform`, and `vr360Reframe` (`cpu.ts`).

## 23. Migration and compatibility considerations
Keep all `avpe.*` effect IDs and `adjustmentLayerGuard` migration behavior intact so existing timelines render identically.

## 24. Testing requirements
Existing 14 test files in `src/fx/`. Add parity tests for remaining 4 effects, `ofx.ts` `destroyInstance` lifecycle test, context-recovery test, and `bake.ts` partial-mix preflight test.

## 25. Acceptance criteria
Resizing an OFX clip destroys old native instance IDs; WebGL preview recovers after simulated context loss; `fxLab` contains zero raw `innerHTML` interpolation; CI checks parity across all 9 effects.

## 26. Implementation priority
**P1** (`F-075`, Package `PKG-16`); `F-076` **P3** (`PKG-24e`).
