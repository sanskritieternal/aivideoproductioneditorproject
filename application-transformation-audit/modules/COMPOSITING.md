# COMPOSITING — Unified CompShell (Fusion / AE / Nuke) & AI VFX

> Feature IDs: `F-069`, `F-070`, `F-071` · Status: **Fully implemented (with duplicate legacy ReactFlow stack)** · Action: **MERGE** (`CON-05`) / **IMPROVE** · Priority: **P1**

## 1. Current purpose
Provides node- and layer-based compositing (Fusion, After Effects, and Nuke paradigms) alongside AI VFX utilities (OpenPose, Wan Animate Replace, Kling O3, H3 Reframe, ArtRelight, and local CorridorKey).

## 2. Current architecture
**Two parallel compositing stacks coexist inside `src/workspaces/CompositingWorkspace.tsx` (1,656L):**
1. **Modern `CompShell` (`fusion-shared/CompShell.tsx`, 559L):** Shared `compModel.ts` + validated `compPersist.ts` (204L, hashed `localStorage` keys + project-extras sync), powering `fusion-pro/FusionView.tsx` + `NodeGraph.tsx` (470L custom SVG/DOM DAG), `fusion-ae/AfterEffectsView.tsx` (908L, `aeOps.ts` 1,094 ne), and `fusion-nuke/NukeView.tsx` (511L, float `nk/*` ops).
2. **Legacy Duplicate Natron ReactFlow Stack:** `src/components/CompositingNodeStudioView.tsx` (1,291L) + `src/components/NatronCompositorPanel.tsx` (679L) wrapping `src/utils/natronCompositorGraph.ts`.

## 3. Existing functionality
Safe recursive-descent expression parser (`fusion-shared/nk/expression.ts`, no `eval`), local **Depth Anything V2 Small** via `onnxruntime-web` (`depthEstimator.ts` 197L), mixed 8-bit/float rendering (`renderComp.ts` 387L), AE layer timeline, Nuke top-down DAG + exercises, AI VFX tabs (`OpenPose`, `Wan Animate Replace`, `Fal Kling O3`, `Fal H3 Reframe`, `ArtRelight`, local `CorridorKey`), MCP `fusion_*`/`nuke_*`/`ae_*`/`compositing_*` tools.

## 4. Implementation status
**Fully implemented** (`F-069`, `F-071`); legacy Natron panels classified **Duplicate** (`F-070`).

## 5. User workflows
Open shot/clip on Composite page → choose Fusion / AE / Nuke view over the same `Composition` → wire roto/merge/grade/depth/3D nodes → or switch to AI VFX tools (CorridorKey, Relight, OpenPose, Reframe) → add result back to Timeline.

## 6. Technical dependencies
`onnxruntime-web`, `reactflow` (legacy panels only), `src/fx/*`, `electron` CorridorKey IPC (`setupCorridorKeyEnvironment`/`runCorridorKey`), `src/mcp/livePage.ts`.

## 7. Data dependencies
`compPersist.ts` hashed `localStorage` + `moduleExtras`, Hugging Face model download cached in `Cache Storage` (`avpe-models-v1`), `corridorKeyRepoPath` in `localStorage`.

## 8. Integration points
`EDIT`, `LAYER_SPLIT` (`splitApp.ts:121-147`), `ASSET_LIBRARY`, `EXPORT` (Nuke/Natron scripts), MCP `fusion_*`/`nuke_*`/`ae_*`/`compositing_*`.

## 9. Existing limitations
- `renderComp.ts` mixes 8-bit Canvas2D nodes with float `nk` nodes (`fromRGBA8`/`toRGBA8` per boundary; 3D nodes render 8-bit).
- Depth Anything V2 fails offline if not pre-cached from Hugging Face (~99 MB).
- German leftover string in `NukeView.tsx:83` (`(deaktiviert)`).

## 10. Missing functionality
True end-to-end 16/32-bit float GPU graph evaluation (no 8-bit boundary clamps), planar/point tracker, roto bezier spline keyframing parity across Fusion/Nuke, native OFX node inside `CompShell`.

## 11. UI/UX problems
Two separate node-graph paradigms on one page confuse operators; 1,656L `CompositingWorkspace.tsx` mixes AI tool forms with `CompShell` chrome.

## 12. Performance concerns
Repeated 8-bit↔float copies at mixed node boundaries in `renderComp.ts`; two extra ReactFlow bundles kept for legacy Natron views; ~99 MB ONNX model download/init latency.

## 13. Security concerns
- **Unverified ONNX model download (`fusion-shared/depthEstimator.ts`):** Downloads ~99 MB from Hugging Face with **no SHA-256/SRI integrity check**.
- **Arbitrary local repo path (`CompositingWorkspace.tsx:125,396,445,464,1029`):** `corridorKeyRepoPath` read from `localStorage`/text input and sent to `setupCorridorKeyEnvironment`/`runCorridorKey` — needs `sensitive-paths.js` guard + native approval dialog (matching `comfyui-launch-approval.js`!).

## 14. Reliability concerns
No unit tests for `depthEstimator.ts`, `renderComp.ts`, `render3d.ts`, `CompositingNodeStudioView.tsx`, or `NatronCompositorPanel.tsx`. Copy-pasted chroma keyer creates drift risk.

## 15. Architectural weaknesses
**4 (+1) node-graph systems across the app** (`NodeWorkspace` ReactFlow, `CompositingNodeStudioView` ReactFlow, `NatronCompositorPanel` ReactFlow, `fusion-pro/NodeGraph.tsx` SVG/DOM, plus `color-pro/NodeEditor.tsx`).

## 16. Duplicate or overlapping functionality
**Verbatim copy-paste** of `loadCanvasImage`, `clampByte`, `parseHexColor`, `copyToCanvas`, and `applyChromaKey` between `CompositingNodeStudioView.tsx:100-140` and `NatronCompositorPanel.tsx:26-60`, both wrapping the same `natronCompositorGraph.ts`.

## 17. Opportunities for consolidation (`CON-05`)
Retire `CompositingNodeStudioView.tsx` and `NatronCompositorPanel.tsx` into `CompShell` / `fusion-pro/NodeGraph.tsx`, keeping Natron script export compatibility via an adapter over `Composition`.

## 18. Opportunities for AI automation
Auto-generate Depth/Normal/Mask AOVs for every shot sent to Composite; AI Assistant node-graph wiring recipes via `fusion_*`/`nuke_*` MCP tools.

## 19. Opportunities for professional improvement
Unified scene-linear float pipeline matching `FX_ENGINE` ACES 1.3; interactive viewer gizmos for transform/tracker/corner-pin; GPU-accelerated matte refinement.

## 20. Proposed future architecture
Single `CompShell` (tabs: Fusion DAG / Nuke DAG / AE Layers / AI VFX Tools) consuming one float `Composition` graph, exporting cleanly to `.nk`/Natron/OTIO, with SRI-verified local ML models and `ProviderGateway` AI nodes.

## 21. Recommended new features
Point/planar tracker, spline roto masks shared with `PHOTO`/`VIDEO_GEN` retake, OCIO viewer LUT selector, EXR multi-AOV channel shuffle node.

## 22. Detailed implementation requirements
1. Build `NatronGraph -> Composition` converter and retire both duplicate ReactFlow Natron panels (`PKG-16`).
2. Add pinned SHA-256 hash verification in `depthEstimator.ts` before caching/loading ONNX.
3. Require native approval dialog + `sensitive-paths` guard for `corridorKeyRepoPath` (`PKG-16`).
4. Translate `(deaktiviert)` (`NukeView.tsx:83`).
5. Add unit tests for `renderComp.ts`, `depthEstimator.ts` (mocked fetch/hash fail), and Natron conversion.

## 23. Migration and compatibility considerations
Auto-migrate any saved Natron ReactFlow JSON via loader adapter; keep `compositing_*`, `fusion_*`, `nuke_*`, `ae_*` MCP names working.

## 24. Testing requirements
Existing `aeOps`, `nukeModel`, `compModel`, `compModelExt`, `compPersist`, `nodeSearch`, `scene3d`, `nk/nk` tests. Add tests for `renderComp`, `depthEstimator` SRI check, `render3d`, and Natron adapter.

## 25. Acceptance criteria
Only **one** node-graph renderer exists on the Composite page; tampered ONNX model fails verification cleanly; CorridorKey setup prompts native approval for changed repo path; Natron export parity passes.

## 26. Implementation priority
**P1** (Package `PKG-16`).
