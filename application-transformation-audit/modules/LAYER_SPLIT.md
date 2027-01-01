# LAYER_SPLIT — Split into Layers (Subject/BG + Inpaint)

> Registry: `F-084` · Status: **Fully implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Visual Design & Photo Suite

## 1. Current purpose
Segments a flat image into background and foreground object/subject layers using vision detection, background removal (`rembg`), and AI inpainting to fill holes behind removed parts, then hands the resulting layer stack off cleanly to Photo, Design, or Composite.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:112-120` under group `EDITING` with all UI modes enabled, `mcpPrefixes: ['layersplit_']`, and lazy import `../layerSplit/LayerSplitWorkspace`.

## 3. Feature inventory & registry IDs
- `F-084` (`LAYER_SPLIT`): Open bin/disk image (capped at 3,000 px), auto-detect parts via vision model, manually add/remove bounding boxes, cut out layers + inpaint background, hand off to Photo/Design/Composite, and `layersplit_*` MCP tools.

## 4. Current status & completeness
Fully implemented with clean downstream handoffs to Photo, Design, and Compositing. Minor gaps: lacks `src/mcp/modules/layerSplitTools.test.ts`, reads provider keys directly from `localStorage`, and still imports `pictureRoute` from `clippingApp.ts`.

## 5. User flows & operator experience
Open a picture from the media bin or local disk (alpha flattened to white and downscaled above 3,000 px with a note), detect parts or draw boxes manually, run Split (cached for identical boxes), and click Send to Photo, Design, or Composite.

## 6. Architecture & file map
- UI: `src/layerSplit/LayerSplitWorkspace.tsx`, `src/layerSplit/layerSplitIcon.ts`.
- Domain/store: `src/layerSplit/splitApp.ts` (147L), `splitCore.ts`, `splitSession.ts`, `layerDelivery.ts`.
- MCP: `src/mcp/modules/layerSplitTools.ts` (25L, `createLivePageModule`).

## 7. State, persistence & storage
In-memory singleton `splitStore()` (`src/layerSplit/splitApp.ts:86-87`). Outputs persist only when sent to a destination workspace: `PHOTO` adds a raster-layer document to `photoEditor` synced via `ASSISTANT_UNSAVED_ID_KEY` (`:121-127`), `DESIGN` adds media items + updates `designCanvas` extra (`:129-136`), and `COMPOSITING` writes a new composition via `readCompStore`/`writeCompStore` + `upsertComp` (`:137-141`).

## 8. IPC, backend & filesystem boundaries
Pure renderer/canvas pipeline (`ImageData`, `toDataURL('image/png')`) invoking cloud AI services (`replicateService`, `falAiService`, `geminiService`). No dedicated Electron IPC file.

## 9. AI models, routing & spend guards
- Detection (`find`, `splitApp.ts:55-63`): uses `readImageRoute()` + `analyzeImages()` (checking `assertAgentSignedIn('claude-code-agent')` when needed).
- Cutout (`cutOut`, `:64`): `removeBackgroundWithRembg` (Replicate).
- Fill (`fill`, `:65-72`): `nano-banana-2-fal` (fal.ai), `flux-2-pro`, `z-turbo-inpaint`, or `nano-banana` (Replicate).
- Spend (`:73-79`): skips free `find` routes, otherwise enforces `checkSpend`/`recordSpend` per item.

## 10. MCP tools & automation surface
`src/mcp/modules/layerSplitTools.ts:7-25` defines `createLivePageModule` under prefix `layersplit_` with 6 actions: `open_picture`, `find_parts` (paid), `add_part`, `remove_part`, `split` (paid), `send_to` (`photo` | `design` | `composite`).

## 11. Dependencies & cross-module coupling
- Imports `pictureRoute` from `src/clipping/clippingApp.ts:4` (`splitApp.ts:4`, `LayerSplitWorkspace.tsx:2`).
- Reuses `readImageRoute` (`src/analysisTools/routes.ts`), `loadPictureFiles` (`src/analysisTools/pictureIo.ts`), `availableFillModels`/`photoEditor` (`src/workspaces/photo-pro/`), `readCompStore`/`writeCompStore` (`src/mcp/modules/fusionTools.ts`), and `upsertComp` (`src/workspaces/fusion-shared/compPersist.ts`).

## 12. Overlap, duplication & consolidation targets
`hasKey` (`splitApp.ts:50`) reads `localStorage` directly instead of using a shared key-availability helper. `pictureRoute` should move to `src/services/studioRoutes.ts`. `sendLayers` is a model clean handoff pattern worth copying to other creative tools.

## 13. Verified bugs & defects
1. **Untested MCP module:** `src/mcp/modules/layerSplitTools.ts` has no sibling `layerSplitTools.test.ts`.
2. **Routing hub coupling:** Still imports `pictureRoute` from `src/clipping/clippingApp.ts:4`.
3. **Direct key check:** `splitProblem()` (`splitApp.ts:50-52`) inspects `localStorage.getItem('replicate_api_key')` / `fal_api_key` directly, which can drift from hosted/BYOK or proxy key availability.

## 14. Security, privacy & safety risks
Transparent input pixels are flattened to white (`destination-over`) and oversized inputs downscaled to 3,000 px (`MOST_PIXELS`). Paid MCP actions require confirmation and spend-guard approval. No filesystem write surface.

## 15. Performance & scalability risks
`splitApp.ts` holds uncompressed RGBA `Pixels` buffers (up to 3000×3000×4 ≈ 36 MB per layer) in memory and converts full layers to PNG base64 `data:` URLs for Design and Compositing (`:132`). Multiple high-res layers can temporarily spike renderer memory.

## 16. UX, accessibility & design-token compliance
Reports explicit notes when images are downscaled or alpha-flattened (`splitApp.ts:98`). Clean handoff automatically navigates to the target workspace (`ctx.actions.setActiveWorkspace(to)`, `:143`).

## 17. Error handling, resilience & observability
Reuses cached cutouts/fills for unchanged boxes. Throws clear errors when keys are missing, images fail to decode, or the fill model returns empty output (`:70`).

## 18. Testing & verification coverage
`src/layerSplit/layerSplit.test.ts` exists. **Missing:** `src/mcp/modules/layerSplitTools.test.ts` covering the 6 actions, paid markers, and `send_to` destination handoffs.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_LAYER_SPLIT.md`. Matches current Photo/Design/Composite handoff flow.

## 20. Data migration & compatibility
No persistent schema owned by Layer Split; destination workspaces persist standard raster layers, `designCanvas` items, and compositions.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Keep the clean Photo/Design/Composite handoff intact; add `layerSplitTools.test.ts`, switch to `studioRoutes.ts`, and replace direct `localStorage` key checks.

## 22. Target architecture & shared-system reuse
Reuse `src/services/studioRoutes.ts` and shared provider key-readiness helpers (`hasProviderKey`) so BYOK/proxy setups work consistently.

## 23. Concrete implementation changes
1. Add `src/mcp/modules/layerSplitTools.test.ts` verifying all 6 actions and `send_to` enum validation with stubbed live handlers.
2. Replace `src/clipping/clippingApp` import (`splitApp.ts:4`, `LayerSplitWorkspace.tsx:2`) with `src/services/studioRoutes.ts`.
3. Replace inline `hasKey` (`splitApp.ts:50-52`) with shared provider availability checks.

## 24. Acceptance criteria & verification gate
`layerSplitTools.test.ts` passes in `npm test`; `splitProblem` recognizes hosted/configured keys; Photo, Design, and Composite handoffs stay unchanged.

## 25. Dependencies, risks & rollout notes
Minimal dependency on `studioRoutes.ts` extraction; very low risk.

## 26. Implementation priority
**P2** (Effort: **XS**, Complexity: **Low**, Risk: **Low**) — Mature tool needing primarily test coverage and minor decoupling.
