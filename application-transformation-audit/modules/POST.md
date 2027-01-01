# POST — Color Pro GPU Node Grading & Scopes

> Feature IDs: `F-072`, `F-123` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P2**

## 1. Current purpose
Provides DaVinci-style GPU node-based color grading, real-time BT.709 scopes, `.cube` LUT import/export, grade gallery stills, AI colorist match/prompt grading, and legacy audio psychoacoustics tab.

## 2. Current architecture
Two generations coexist:
1. **Modern GPU suite:** `src/workspaces/GradingWorkspace.tsx` (146L) → `src/workspaces/color-pro/ColorPage.tsx` (579L), `nodeStack.ts` (160L mapping serial nodes directly onto `clip.fxStack` `avpe.primary-grade`), `NodeEditor.tsx` (147L), `scopes.ts` (156L), `cubeExport.ts` (46L), `gallery.ts` (125L), `primaryGradeParity.ts` (80L dev-only check).
2. **Legacy utilities:** `src/utils/colorGrading.ts` (247L), `colorWheels.ts` (232L), `lut.ts` (190L), `openColorIO.ts` (214L).

## 3. Existing functionality
Serial GPU grade node strip, Lift/Gamma/Gain/Offset wheels, curves/HSL/film look presets, BT.709 waveform/parade/vectorscope/histogram + numeric `scopeStats`, `.cube` 1D/3D LUT import & 33³ export (warns when spatial masks/qualifiers/blur/sizing dropped), grade gallery (capped 60 stills), AI colorist analysis/reference match/prompt grade, MCP `color_*`/`color_ai_*` tools.

## 4. Implementation status
**Fully implemented** (`F-072`), with partial HDR/OCIO foundation (`F-123`).

## 5. User workflows
Select timeline clip → build serial grade nodes or apply Film Look / `.cube` LUT → check scopes → save still to gallery or copy grade across scene → run AI match-to-reference → export `.cube` or render via `EXPORT`.

## 6. Technical dependencies
`src/fx/effects/primaryGrade`, `src/fx/effects/acesTransform`, `src/fx/effects/filmEmulation`, `src/utils/lut.ts`, `src/mcp/livePage.ts`.

## 7. Data dependencies
Grade nodes live directly on `clip.fxStack`; gallery persists in `localStorage` (60 stills max, strips >60K-float LUTs, drops thumbnails on quota); `.cube` LUTs via `PLUGINS` (`installed_plugins_v1`).

## 8. Integration points
`EDIT` shared timeline/viewer, `FX_ENGINE` (`avpe.primary-grade`, `acesTransform`), `PLUGINS` LUT installer, `EXPORT` (baked grades / OCIO manifest), `SOUND` / `AudioAnalyzerPanel`, MCP `color_*`/`color_ai_*`.

## 9. Existing limitations
- `colorGrading.ts` `FILM_LUTS` are **CSS filter deltas** (`brightness`/`contrast`/`saturate`/`hueRotate`), NOT real LUTs or film curves!
- `colorWheels.ts:103` explicitly notes `"sRGB-ish, no gamma linearisation for speed"`.
- `openColorIO.ts` is a **sidecar JSON manifest generator only** (real ACES 1.3 transform sits in `src/fx/effects/acesTransform`).
- `lut.ts:105-107`: `sample1d` calls `sampleChannel` 3× discarding two channels each time.
- Gallery lives in `localStorage` instead of IDB/project bundle.

## 10. Missing functionality
End-to-end 16-bit ACEScg HDR grading pipeline (`F-123`), parallel/layer mixer nodes, tracking power windows, shot-to-shot auto-balance across an entire scene, automated `primaryGrade` GPU-vs-CPU CI parity fixture.

## 11. UI/UX problems
Legacy `AudioAnalyzerPanel` sits inside the Color workspace (`GradingWorkspace.tsx`); CSS-filter `FILM_LUTS` share "LUT" terminology with real `.cube` & spectral `filmEmulation` looks.

## 12. Performance concerns
`sample1d` redundant calls; 8-bit canvas scopes readback overhead on 4K frames; gallery thumbnail serialization in `localStorage`.

## 13. Security concerns
AI colorist requests run via provider keys (add `spendGuard` consistency); verify `.cube` file size/parse limits on import (already safe numeric parse; verify `PLUGINS` SHA-256 fix).

## 14. Reliability concerns
`primaryGradeParity.ts` is dev-only (not run in CI); `openColorIO.ts` manifest-only nature can mislead colorists expecting live OCIO display transforms in Color Page.

## 15. Architectural weaknesses
Parallel legacy (`colorGrading.ts` / `colorWheels.ts`) and modern (`color-pro/*` / `src/fx/*`) color engines confuse contributors and duplicate scope math.

## 16. Duplicate or overlapping functionality
Scope histogram/waveform computation duplicated between `colorWheels.ts` and `color-pro/scopes.ts`; 3 look systems (`FILM_LUTS` CSS filters, `.cube` LUTs, spectral `filmEmulation`).

## 17. Opportunities for consolidation
Delete/delegate `colorWheels.ts` scope computation to `color-pro/scopes.ts`; clearly relabel legacy CSS `FILM_LUTS` as quick preview presets & `openColorIO.ts` as sidecar manifest helper; move `AudioAnalyzerPanel` into `ANALYSIS` or `SOUND`.

## 18. Opportunities for AI automation
Auto-match an entire scene's AI-generated clips (from disparate models: Kling/Veo/Seedance/Luma) to a single Hero Look still with CreativeDNA lighting intent awareness.

## 19. Opportunities for professional improvement
True scene-linear ACEScg node pipeline (`F-123`), HDR PQ/HLG scopes (nits waveform), qualifier/mask GPU acceleration, project-scoped grade stills synced with team collaboration.

## 20. Proposed future architecture
Unified GPU ACEScg grading graph on `clip.fxStack` → single `scopes.ts` engine → project-stored gallery/powergrades → real OCIO config binding shared with `EXPORT` & `CompShell`.

## 21. Recommended new features
Scene-wide auto-match to reference shot, HDR nit scopes, PowerGrade library reusable across projects, automated `primaryGrade` & `acesTransform` CI parity tests.

## 22. Detailed implementation requirements
1. Deduplicate scope helpers between `colorWheels.ts` and `color-pro/scopes.ts`.
2. Optimize `lut.ts:105-107` `sample1d` lookup (single pass).
3. Relabel CSS `FILM_LUTS` and `openColorIO.ts` manifest-only output honestly in UI/docs.
4. Move `color-pro/gallery.ts` off `localStorage` into IDB / project folder.
5. Add `primaryGrade` & `acesTransform` parity fixtures in `src/fx/effects/`.

## 23. Migration and compatibility considerations
Keep legacy `ClipFilters` (`colorGrading`/`colorWheels`) readable so older timelines render identically; keep `color_*` / `color_ai_*` MCP tools stable.

## 24. Testing requirements
Existing `colorPro.test.ts`, `cubeExport.test.ts`, `openColorIO.test.ts`. Add standalone tests for `lut.ts`, `colorWheels.ts`, `scopes.ts`, and `primaryGrade`/`acesTransform` parity.

## 25. Acceptance criteria
Zero duplicated scope math; `sample1d` executes single pass; gallery survives 60+ stills without `localStorage` quota errors; UI distinguishes CSS quick looks vs real `.cube`/ACES transforms.

## 26. Implementation priority
**P2** (plus HDR pipeline in `PKG-23`).
