# WORLD_GEN — 3D world generation (World Labs Marble)
<!-- Partially implemented | IMPROVE | P0 | Sandbox & URL validation + proxy clarification | World Labs iframe sandboxed, window.open validated, multi-image wired or hidden, media types corrected -->

## 1. Current purpose
Generate explorable 3D Gaussian-splat and mesh worlds from text, image, or video prompts via World Labs Marble (`src/workspaces/WorldGenerationWorkspace.tsx`, 574L; `src/services/worldLabsService.ts`, 645L). Distinct from narrative lore worldbuilding (`src/data/worldbuildingTypes.ts`, `worldbuildingPresets.ts`, `src/components/ProjectWorldbuildingPanel.tsx`), which belongs to `PROJECT`/Story Bible.

## 2. Current implementation status
Partially implemented (`F-061`, IMPROVE, P0). Single-provider World Labs generation (`marble-1.1-plus`, `marble-1.1`, `marble-1.0`, `marble-1.0-draft`), history, viewer modal, download, and Set Design mesh handoff work; security controls (`iframe` sandbox, `window.open` guard), `multi-image` UI, Splat→Mesh, and media typing have gaps.

## 3. User workflows
Enter text/image/video prompt → poll World Labs operation → preview splat in modal iframe or external tab → download or save `.glb`/`.spz`/panorama/thumbnail to Library → send `.glb` mesh to `SET_DESIGN`.

## 4. Core features
Prompt-mode switcher (`text`/`image`/`video` at `WorldGenerationWorkspace.tsx:286`), history list capped at `WORLD_HISTORY_LIMIT = 50` (`src/services/worldHistory.ts:10`), `worldMeshToSetDesignAsset` (`:112-118`), viewer modal (`WorldGenerationWorkspace.tsx:550-568`), and `world_*` MCP tools (`src/mcp/modules/worldTools.ts`).

## 5. Architecture and data flow
`WorldGenerationWorkspace` calls `worldLabsService.ts`, which dispatches to `https://api.worldlabs.ai/marble/v1` (`:22,209`) or (on web with team ID and no local key) `byokProxyJson` (`:177-205`). Results normalize via `worldHistory.ts` into `WorldGenerationState` and optional `MediaItem` entries.

## 6. Entry points and navigation
Sidebar `WORLD_GEN` (Pro mode), `src/workspaces/WorldGenerationWorkspace.tsx:574`, `src/mcp/modules/worldTools.ts`.

## 7. Shared systems and dependencies
`src/services/worldModelProviderRegistry.ts`, `src/services/worldViewerUrl.ts`, `src/services/byokProxyClient.ts`, `server/byok/vault.js`, `api/byok/proxy.js`, and `SET_DESIGN` asset handoff (`WorldGenerationWorkspace.tsx:239-247`).

## 8. AI models, providers, and MCP surface
**World Labs only** (`WorldModelProviderId = 'worldlabs'` at `worldModelProviderRegistry.ts:3,41-47`). `multi-image` is implemented in `worldLabsService.ts:36,65,506-527` (`generateWorldFromMultiImage`) and listed in `worldModelProviderRegistry.ts:5`, yet **unwired** in the workspace UI (`WorldGenerationWorkspace.tsx:286`). MCP module: `src/mcp/modules/worldTools.ts` (`world_*`).

## 9. Persistence, storage, and schema
Saved in `project.json` as `WorldGenerationState` (`WORLD_HISTORY_LIMIT = 50`, `worldHistory.ts:10`). API key in `localStorage` key `'worldlabs_api_key'` (`worldModelProviderRegistry.ts:45`; `byokProxyClient.ts:46`). `.glb` and `.spz` files are typed `type: 'image'` (`worldHistory.ts:97-98`) because Media Bin lacks a 3D model/splat kind.

## 10. Resource lifecycle, performance, and limits
External URLs returned by World Labs are stored directly (`WorldGenerationWorkspace.tsx:488,504,532-539`) with no local caching, expiry check, or byte-size guard. No WebGL renderer lives inside the workspace itself; rendering is offloaded to the remote iframe viewer.

## 11. Security, privacy, and IPC surface
- **Unsandboxed iframe:** `WorldGenerationWorkspace.tsx:557-561` renders `<iframe title={viewerTitle} src={viewerUrl} ... />` with **no `sandbox` attribute**. (`isWorldViewerUrl` at `src/services/worldViewerUrl.ts:3-7` restricts `handleOpenViewer` to HTTPS `worldlabs.ai` hosts without credentials.)
- **Unchecked `window.open`:** `WorldGenerationWorkspace.tsx:461` calls `window.open(selectedWorld.assets.viewUrl, '_blank', 'noopener,noreferrer')` **without** validating via `isWorldViewerUrl()` (or HTTPS scheme check).
- **BYOK proxy blocked on Electron:** `byokProxyClient.ts:100-104` returns `false` whenever `isElectronRuntime()` is true, so `worldLabsService.ts:177-205` cannot use the hosted BYOK proxy on desktop even though `server/byok/vault.js:3,12,103` and `api/byok/proxy.js:4-6,81,92` allow `worldlabs`.

## 12. Error handling and edge cases
Splat→Mesh button renders disabled with `"Mesh conversion is not available in the World Labs API yet."` / `"Convert Splat → Mesh (Coming soon)"` (`WorldGenerationWorkspace.tsx:523-527`). `worldHistory.ts:12-13` accepts only `'text' | 'image' | 'video'`, omitting `'multi-image'`.

## 13. Verified bugs, gaps, and defects
- Unsandboxed `<iframe src={viewerUrl}>` (`WorldGenerationWorkspace.tsx:557-561`).
- Unchecked `window.open(selectedWorld.assets.viewUrl, ...)` (`WorldGenerationWorkspace.tsx:461`) bypasses `isWorldViewerUrl()`.
- `.glb` meshes and `.spz` splats mistyped as `type: 'image'` (`worldHistory.ts:97-98`; `WorldGenerationWorkspace.tsx:227-230,478,496`).
- `multi-image` API implemented (`worldLabsService.ts:506-527`) but unwired in UI (`WorldGenerationWorkspace.tsx:286`) and `worldHistory.ts:13`.
- Splat→Mesh button is an unimplemented stub (`WorldGenerationWorkspace.tsx:523-527`).
- Single-provider lock-in (`worldModelProviderRegistry.ts:3`) and desktop BYOK proxy disabled (`byokProxyClient.ts:102`).

## 14. Duplication and overlap
Distinct from narrative lore (`src/data/worldbuildingTypes.ts`, `worldbuildingPresets.ts`, `ProjectWorldbuildingPanel.tsx`), though naming confuses reviewers — rename docs/labels to distinguish "3D Worlds" vs "Story Worldbuilding". Also invoked indirectly from Classic `SET_DESIGN` (`handleGenerateWorld` at `SetDesignWorkspace.tsx:1728`).

## 15. Deprecated, legacy, or disconnected paths
`MARBLE_MODELS.MINI` alias (`worldLabsService.ts:30`) and `LegacyWorldModelId` (`worldModelProviderRegistry.ts:13`). `generateWorldFromMultiImage` (`worldLabsService.ts:506`) is disconnected from UI.

## 16. Feature registry mapping
`F-061` (World Labs 3D World Generation, P0, IMPROVE), `F-120` (Centralized Asset Graph, P1), `F-131` (Unified 3D Scene Graph, P2).

## 17. Tests and verification status
`src/services/worldModelProviderRegistry.test.ts`, `src/services/worldViewerUrl.test.ts`, `src/mcp/modules/worldTools.test.ts`. **Static inspection only** for iframe sandbox, `window.open`, and live World Labs calls (requires API key).

## 18. Missing capabilities
Multi-image prompt UI, real Splat→Mesh pipeline or removal of dead stub, proper `'model'`/`'splat'` media types, local download/caching of expiring URLs, second world provider, and Electron BYOK proxy decision.

## 19. Transformation recommendation
**IMPROVE** (`F-061`): add `sandbox` + URL validation immediately (P0), wire or remove `multi-image` and Splat→Mesh stub, and add proper 3D media types.

## 20. Target architecture
Shared 3D World job runner returning typed `'model'`/`'splat'`/`'panorama'` assets (`F-120`), sandboxed viewer iframe (or local Three.js splat renderer), and strict HTTPS allowlist covering both iframe and external open.

## 21. Cross-module integration points
Sends `.glb` assets into `SET_DESIGN` (`worldMeshToSetDesignAsset`), shares provider registry with `PROJECT` hub, and clarifies separation from `worldbuilding*` lore in `PROJECT`/`SERIES`.

## 22. Migration and compatibility plan
Keep `LegacyWorldModelId` mapping and continue reading historical `type: 'image'` `.glb`/`.spz` entries via extension inference (`inferModelFormat`, `worldHistory.ts:108`) when migrating Media Bin items.

## 23. Acceptance criteria
Viewer iframe carries minimal `sandbox="allow-scripts allow-same-origin"` (or stricter after live test); `window.open` refuses non-HTTPS / disallowed hosts; `.glb`/`.spz` store explicit 3D asset kinds; `multi-image` works end-to-end or is hidden; no stub button misleads users.

## 24. Required tests and proof
Extend `worldViewerUrl.test.ts` for `javascript:`/`data:`/`http:` rejection and wire it to `window.open`; add `worldHistory.test.ts` covering `multi-image` and 3D media kind; add component test asserting iframe `sandbox` attribute.

## 25. Risks, effort, and dependencies
**Risk:** Medium (strict iframe `sandbox` flags can break World Labs WebGL viewer — must check live). **Effort:** S (P0 hardening), M (multi-image + media type). **Dependencies:** Media Bin 3D type, World Labs API key for live check.

## 26. Implementation priority
**P0** for iframe `sandbox` and `window.open` validation (`F-061`); **P1** for `multi-image` wiring / stub cleanup and desktop BYOK proxy policy; **P2** for proper 3D media typing and multi-provider support.
