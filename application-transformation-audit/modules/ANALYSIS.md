# ANALYSIS — Viewer Reaction, Pace & Prompt Extraction Tools

> Registry: `F-086` · Status: **Partially implemented** · Action: **EXPAND** · Priority: **P2** · Target: Unified Review & QC Hub

## 1. Current purpose
Provides five analytical tabs: neurocinematic viewer-reaction analysis (Quick Scan, Deep Analysis, Audio Psychoacoustics, Audience Fit), bulk image-to-prompt extraction, video master prompt synthesis, video shot breakdown, and reference-vs-episode pace comparison.

## 2. Entry points & routes
Built-in sidebar workspace `ANALYSIS` under group `REVIEW` (`Std`/`Pro` modes), hosted by `src/workspaces/AnalysisWorkspace.tsx` (1,094L).

## 3. Feature inventory & registry IDs
- `F-086` (`ANALYSIS`): 5 tabs (`reaction`, `image`, `master`, `breakdown`, `pace`) defined at `src/workspaces/AnalysisWorkspace.tsx:1044-1051`.

## 4. Current status & completeness
Partially implemented. Viewer Reaction and Audience Fit have full MCP tools, and Compare Pace has a local FFmpeg MCP tool; however, three tabs (`Image to prompt`, `Video master prompt`, `Video breakdown`) lack MCP modules, `ViewerReactionAnalysis` ignores live `localStorage` model updates from `analysis_set_models`, and `pacingTools.ts` lacks a unit test.

## 5. User flows & operator experience
Opened tabs stay mounted via `hidden` (`AnalysisWorkspace.tsx:1058-1089`) so in-progress batch runs persist when switching tabs. `ImageToPromptTool` and `VideoMasterPromptTool` can push outputs to Bulk Queue; `VideoBreakdownTool` links to the open project's Storyboard; `ComparePaceTool` compares local reference videos against the episode plan.

## 6. Architecture & file map
- Host: `src/workspaces/AnalysisWorkspace.tsx` (1,094L).
- Sub-tools: `src/analysisTools/ImageToPromptTool.tsx`, `VideoMasterPromptTool.tsx`, `VideoBreakdownTool.tsx`, `ComparePaceTool.tsx`, `VideoSourceBox.tsx`, `batchRunner.ts`, `csv.ts`, `framePlanner.ts`, `guards.ts`, `imageToPrompt.ts`, `masterPrompt.ts`, `pacing.ts`, `pictureIo.ts`, `projectLink.ts`, `routes.ts`, `shotTable.ts`, `toolUi.tsx`, `useImageRoute.ts`.
- MCP: `src/mcp/modules/analysisTools.ts` (243L), `src/mcp/modules/pacingTools.ts` (53L).

## 7. State, persistence & storage
Viewer-reaction video/script/result live in app-lifted props (mapped to `analysis` project extra in MCP); audience fields live in `storyBible`. Model IDs (`analysis_model_quick_v1`, `analysis_model_deep_v1`, `analysis_model_audio_v1`) persist in `localStorage` (`AnalysisWorkspace.tsx:128-147`, `analysisTools.ts:20`).

## 8. IPC, backend & filesystem boundaries
Uses `window.electron.pacing.measure` for free local FFmpeg pace measurement (`pacingTools.ts:8,44`) and `window.electron.analysisTools` for frame extraction/cut detection. Deep video and audio analysis upload media to Gemini.

## 9. AI models, routing & spend guards
- `planAnalysisRoutes` (`src/services/analysisRouting.ts`) resolves per-pass readiness across local vision vs Gemini (`analysisTools.ts:53-59`).
- Deep video and audio psychoacoustics require Gemini; quick scan and audience fit support local/agent fallbacks.
- All paid MCP tools in `analysisTools.ts` are wrapped in `guardPaidTools` (`:243`). `analysis_compare_pace` is free/local.

## 10. MCP tools & automation surface
- `src/mcp/modules/analysisTools.ts` (9 tools): `analysis_get`, `analysis_set_source`, `analysis_clear_video`, `analysis_set_models`, `analysis_run_quick` (paid), `analysis_run_deep` (paid), `analysis_run_audio` (paid), `analysis_set_target_audience`, `analysis_run_audience_fit` (paid).
- `src/mcp/modules/pacingTools.ts` (1 tool): `analysis_compare_pace` (free local FFmpeg).
- **Missing MCP coverage:** `image` (Image to prompt), `master` (Video master prompt), `breakdown` (Video breakdown).

## 11. Dependencies & cross-module coupling
- `src/analysisTools/routes.ts` (`readImageRoute`, `IMAGE_MODEL_FLASH`) and `pictureIo.ts` are reused by `AI_CLIPPING` and `LAYER_SPLIT`.
- Links directly to Bulk Queue, Settings, and Project Storyboard via props (`AnalysisWorkspace.tsx:45-52`).

## 12. Overlap, duplication & consolidation targets
`ANALYSIS_MODEL_PRO`, `ANALYSIS_MODEL_FLASH`, and `MODEL_KEYS` are duplicated between `src/workspaces/AnalysisWorkspace.tsx:16-17,129-131` and `src/mcp/modules/analysisTools.ts:18-21`. `LEGACY_ANALYSIS_MODEL_MAP` (`AnalysisWorkspace.tsx:18-26`) is defined but not applied when loading stored model IDs at `:128-135`.

## 13. Verified bugs & defects
1. **Stale model IDs vs `analysis_set_models`:** `AnalysisWorkspace.tsx:128-135` reads `analysis_model_*_v1` only on mount (`[]`), ignoring `storage` events or custom events emitted when `analysis_set_models` updates `localStorage` (`analysisTools.ts:155-169`). Lines 137-147 write React's stale state back on change.
2. **Unused legacy model map:** `LEGACY_ANALYSIS_MODEL_MAP` (`AnalysisWorkspace.tsx:18-26`) is declared at module top but never consulted inside the mount read (`:128-135`).
3. **3 tabs lack MCP tools:** `image`, `master`, and `breakdown` tabs cannot be invoked by agents.
4. **Untested MCP module:** `src/mcp/modules/pacingTools.ts` has no sibling `pacingTools.test.ts` (note: `src/analysisTools/pacing.test.ts` covers the pure math).

## 14. Security, privacy & safety risks
Local FFmpeg pace analysis (`analysis_compare_pace`) uploads zero bytes. `analysis_run_quick` defaults `autoUpgradeDeep` off to avoid surprise second paid calls. Ensure `analysis_set_source` and `analysis_compare_pace` respect sensitive-path guards alongside MCP server hardening.

## 15. Performance & scalability risks
`AnalysisWorkspace.tsx` is 1,094 lines mixing UI and orchestration; keeping all 5 tabs mounted in DOM (`hidden`) after visiting them retains decoded video/frame states and memory until leaving the workspace.

## 16. UX, accessibility & design-token compliance
Tabs use proper `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`, and `aria-labelledby` (`AnalysisWorkspace.tsx:1058-1089`).

## 17. Error handling, resilience & observability
`analysis_get` exposes per-pass `routes` readiness with `reason`/`warning` so agents fail cleanly before sending media. `ViewerReactionAnalysis` tracks `isMountedRef` and `deepRunIdRef` for safe cancellation of deep upgrades (`:171-174`).

## 18. Testing & verification coverage
`src/analysisTools/analysisTools.test.ts`, `src/analysisTools/pacing.test.ts`, and `src/mcp/modules/analysisTools.test.ts` (verify via MCP test run) exist. **Missing:** `src/mcp/modules/pacingTools.test.ts` and tests verifying live sync between `analysis_set_models` and `AnalysisWorkspace`.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_ANALYSIS.md`. Update when adding MCP tools for the remaining 3 tabs and syncing model-ID updates.

## 20. Data migration & compatibility
Apply `LEGACY_ANALYSIS_MODEL_MAP` when reading `analysis_model_*_v1` so older saved IDs (`gemini-2.0-*`, `gemini-2.5-*`, `gemini-3-*`) migrate seamlessly to current model IDs.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**EXPAND** — Add MCP coverage for Image to prompt, Video master prompt, and Video breakdown; unify model-ID constants/sync; add `pacingTools.test.ts`.

## 22. Target architecture & shared-system reuse
Extract shared model config (`ANALYSIS_MODEL_KEYS`, defaults, legacy mapping, and change notification event) into `src/services/analysisRouting.ts` so `AnalysisWorkspace.tsx` and `analysisTools.ts` share a single source of truth.

## 23. Concrete implementation changes
1. Centralize `MODEL_KEYS`, defaults, and `LEGACY_ANALYSIS_MODEL_MAP` in `src/services/analysisRouting.ts`, emitting a change event when `analysis_set_models` writes.
2. Subscribe `AnalysisWorkspace.tsx:128-147` to that event (and `storage`) and apply legacy migration on read.
3. Add MCP modules/tools for `image`, `master`, and `breakdown` tabs (reusing `src/analysisTools/` pure logic).
4. Add `src/mcp/modules/pacingTools.test.ts` covering bridge-missing errors, `MAX_REFERENCES`, storyboard fallback, and description formatting.

## 24. Acceptance criteria & verification gate
Tests verify: calling `analysis_set_models` updates a mounted `ViewerReactionAnalysis`; legacy IDs map cleanly; `pacingTools.test.ts` passes; new MCP tools for `image`, `master`, and `breakdown` run via stubbed services.

## 25. Dependencies, risks & rollout notes
Coordinate path checks with `MCP` (`resolveFileArgs`). Low migration risk; preserves existing `analysis_model_*_v1` keys.

## 26. Implementation priority
**P2** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Closes agent parity across 3 Analysis tabs and eliminates silent model-ID drift.
