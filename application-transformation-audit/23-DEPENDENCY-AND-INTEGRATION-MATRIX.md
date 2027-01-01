# 23 — Dependency & Integration Matrix

> Machine-readable adjacency graph & cycles: [`module-dependencies.json`](module-dependencies.json)
> Extracted deterministically across all non-test JS/TS/TSX imports in `src/` and `electron/`.

## 1. Coupling Snapshot

| Metric | Value |
|---|---:|
| Module groups tracked | 127 |
| Cross-module import edges | 564 |
| Two-module dependency cycles | **77** |
| Duplicate source basenames in `src/` | **29** |
| Literal `ipcMain` handlers | 244 (244 unique) |
| Literal `ipcRenderer` calls | 268 (265 unique) |
| Registered MCP modules (`src/mcp/modules/`) | 59 (~607 literal tool names, 71 paid) |

## 2. Current Architecture Coupling Diagram

```mermaid
flowchart LR
  App["src/App.tsx (11,068L)"] --> Hub["ws-project-hub (1,650 refs out)"]
  App --> WsTop["ws-top (1,003 refs out)"]
  App --> Services["src-services (2,277 refs in)"]
  App --> MCP["src-mcp (388 refs out)"]
  Hub -.->|"INVERSION (5 refs)"| Services
  Services -->|"INVERSION (5 refs)"| Hub
  Services -->|"INVERSION (2 refs)"| SG["ws-script-generator"]
  Services -->|"INVERSION (2 refs)"| SP["ws-sound-pro"]
  Services -->|"INVERSION (10 refs)"| MCP
  Data["src-data"] -->|"INVERSION (2 refs)"| Hub
  FX["src-fx"] -->|"INVERSION (2 refs)"| Color["ws-color-pro"]
  Clip["src-clipping"] -->|"hub coupling"| StudioTools["ads/motion/broll/layerSplit/musicVideo"]
  Reel["src-reel"] -->|"hub coupling"| StudioTools
```

## 3. Highest Fan-Out Modules (Most Coupled Outbound)

| Module | Outbound Import Refs | Distinct Target Modules |
|---|---:|---:|
| `ws-project-hub` | 1650 | 16 |
| `ws-top` | 1003 | 51 |
| `src-components` | 575 | 24 |
| `src-mcp` | 388 | 34 |
| `src-services` | 374 | 19 |
| `ws-script-generator` | 256 | 11 |
| `src-App.tsx` | 203 | 26 |
| `src-data` | 166 | 8 |
| `src-series` | 144 | 11 |
| `electron` | 94 | 8 |
| `src-utils` | 86 | 10 |
| `src-shotdesigner` | 81 | 4 |
| `src-scriptgen` | 78 | 7 |
| `ws-fusion-pro` | 66 | 9 |
| `ws-color-pro` | 58 | 7 |
| `ws-sound-pro` | 56 | 8 |
| `ws-set-pro` | 50 | 7 |
| `src-motion` | 47 | 9 |
| `src-reel` | 42 | 10 |
| `src-hooks` | 37 | 4 |

## 4. Highest Fan-In Modules (Core Hubs / Blast Radius)

| Module | Inbound Import Refs |
|---|---:|
| `src-services` | 2277 |
| `src-types.ts` | 659 |
| `src-components` | 604 |
| `src-utils` | 556 |
| `src-data` | 324 |
| `src-scriptgen` | 194 |
| `src-assets` | 144 |
| `src-mcp` | 107 |
| `src-fx` | 99 |
| `ws-fusion-shared` | 98 |
| `ws-top` | 91 |
| `ws-project-hub` | 69 |
| `src-setdesign` | 64 |
| `src-scene` | 62 |
| `src-captionStyles` | 59 |
| `src-reel` | 58 |
| `src-config` | 56 |
| `src-hooks` | 55 |
| `src-series` | 42 |
| `ws-edit-pro` | 42 |

## 5. Top 35 Two-Module Cycles ( Architectural Inversions Flagged )

| Module A | Module B | A→B | B→A | Severity |
|---|---|---:|---:|---|
| `src-services` | `ws-project-hub` | 5 | 909 | **high** |
| `src-services` | `src-types.ts` | 148 | 17 | **medium** |
| `src-data` | `ws-project-hub` | 2 | 114 | **high** |
| `src-services` | `src-utils` | 104 | 8 | **medium** |
| `src-mcp` | `src-services` | 99 | 10 | **medium** |
| `src-data` | `src-services` | 20 | 71 | **medium** |
| `src-services` | `ws-script-generator` | 2 | 66 | **high** |
| `ws-project-hub` | `ws-top` | 10 | 53 | **medium** |
| `src-scene` | `src-shotdesigner` | 3 | 55 | **medium** |
| `src-types.ts` | `src-utils` | 1 | 53 | **medium** |
| `src-scriptgen` | `src-services` | 45 | 8 | **medium** |
| `src-types.ts` | `ws-top` | 2 | 47 | **high** |
| `src-data` | `ws-top` | 1 | 39 | **high** |
| `src-series` | `src-types.ts` | 33 | 1 | **medium** |
| `src-fx` | `ws-color-pro` | 2 | 29 | **high** |
| `src-mcp` | `src-utils` | 23 | 6 | **medium** |
| `src-mcp` | `ws-top` | 1 | 27 | **medium** |
| `src-services` | `ws-sound-pro` | 2 | 24 | **high** |
| `src-data` | `src-scriptgen` | 1 | 21 | **medium** |
| `src-mcp` | `ws-sound-pro` | 19 | 2 | **medium** |
| `src-mcp` | `ws-fusion-shared` | 16 | 4 | **medium** |
| `src-config` | `ws-top` | 4 | 15 | **medium** |
| `src-auteurScript` | `src-series` | 1 | 16 | **medium** |
| `src-motion` | `src-promo` | 16 | 1 | **medium** |
| `src-data` | `src-utils` | 7 | 9 | **medium** |
| `src-components` | `src-config` | 13 | 1 | **medium** |
| `src-knowledge` | `ws-project-hub` | 1 | 12 | **medium** |
| `src-mcp` | `src-setdesign` | 11 | 2 | **medium** |
| `electron` | `src-services` | 10 | 2 | **medium** |
| `src-data` | `src-types.ts` | 9 | 3 | **medium** |
| `src-hooks` | `ws-project-hub` | 1 | 11 | **medium** |
| `src-mcp` | `ws-photo-pro` | 8 | 3 | **medium** |
| `src-series` | `ws-top` | 1 | 9 | **medium** |
| `src-auteurScript` | `src-services` | 8 | 1 | **medium** |
| `src-components` | `ws-edit-pro` | 7 | 2 | **medium** |

> **Critical inversions to eliminate:**
> - `src-services` → `ws-project-hub` (5 refs), `ws-script-generator` (2 refs), `ws-sound-pro` (2 refs), `src-mcp` (10 refs)
> - `src-data` → `ws-project-hub` (2 refs), `ws-top` (1 ref), `src-services` (20 refs)
> - `src-types.ts` → `src-services` (17 type-only back-edges)
> - `src-fx` → `ws-color-pro` (2 refs)
> - `src-ads`, `src-motion`, `src-broll`, `src-layerSplit`, `src-musicVideo` → `src-clipping/clippingApp.ts` (accidental global routing hub)

## 6. Duplicate Source Basenames in `src/` (29)

| Basename | Count | Paths |
|---|---:|---|
| `ChannelStrip.tsx` | 2 | `src/workspaces/script-generator/ChannelStrip.tsx`, `src/workspaces/sound-pro/ui/ChannelStrip.tsx` |
| `ModelsPanel.tsx` | 2 | `src/choreography/ui/ModelsPanel.tsx`, `src/components/ModelsPanel.tsx` |
| `Timeline.tsx` | 2 | `src/components/Timeline.tsx`, `src/workspaces/set-pro/Timeline.tsx` |
| `commands.ts` | 4 | `src/setdesign/commands.ts`, `src/shotdesigner/commands.ts`, `src/workspaces/export-pro/commands.ts`, `src/workspaces/sound-pro/commands.ts` |
| `compositor.ts` | 2 | `src/playback/compositor.ts`, `src/workspaces/photo-pro/compositor.ts` |
| `cpu.ts` | 8 | `src/fx/effects/acesTransform/cpu.ts`, `src/fx/effects/deband/cpu.ts`, `src/fx/effects/fakeDiagnostic/cpu.ts`, `src/fx/effects/filmEmulation/cpu.ts`, `src/fx/effects/lensPhysics/cpu.ts` … |
| `editOps.ts` | 3 | `src/workspaces/cut-pro/editOps.ts`, `src/workspaces/edit-pro/editOps.ts`, `src/workspaces/sound-pro/editOps.ts` |
| `filmLook.ts` | 2 | `src/scriptgen/checker/filmLook.ts`, `src/services/filmLook.ts` |
| `glsl.ts` | 2 | `src/fx/glsl.ts`, `src/vr/glsl.ts` |
| `guideHistory.ts` | 2 | `src/data/guideHistory.ts`, `src/services/guideHistory.ts` |
| `helpers.ts` | 2 | `src/utils/helpers.ts`, `src/workspaces/fusion-shared/nk/helpers.ts` |
| `idbBackend.ts` | 2 | `src/scriptgen/idbBackend.ts`, `src/series/idbBackend.ts` |
| `index.ts` | 13 | `src/fx/effects/acesTransform/index.ts`, `src/fx/effects/deband/index.ts`, `src/fx/effects/fakeDiagnostic/index.ts`, `src/fx/effects/filmEmulation/index.ts`, `src/fx/effects/lensPhysics/index.ts` … |
| `index.tsx` | 2 | `src/index.tsx`, `src/portal/index.tsx` |
| `lut.ts` | 2 | `src/fx/effects/filmEmulation/spectral/lut.ts`, `src/utils/lut.ts` |
| `mcpModel.ts` | 2 | `src/previs/mcpModel.ts`, `src/workspaces/photo-pro/mcpModel.ts` |
| `model.ts` | 9 | `src/fx/effects/acesTransform/model.ts`, `src/fx/effects/deband/model.ts`, `src/fx/effects/fakeDiagnostic/model.ts`, `src/fx/effects/filmEmulation/model.ts`, `src/fx/effects/lensPhysics/model.ts` … |
| `pacing.ts` | 2 | `src/analysisTools/pacing.ts`, `src/workspaces/export-pro/pacing.ts` |
| `parity.ts` | 5 | `src/fx/effects/deband/parity.ts`, `src/fx/effects/fakeDiagnostic/parity.ts`, `src/fx/effects/filmEmulation/parity.ts`, `src/fx/effects/lensPhysics/parity.ts`, `src/fx/effects/photorealizer/parity.ts` |
| `parts.tsx` | 2 | `src/auteurScript/ui/parts.tsx`, `src/choreography/ui/parts.tsx` |
| `projectExtras.ts` | 2 | `src/mcp/projectExtras.ts`, `src/series/projectExtras.ts` |
| `projectLink.ts` | 2 | `src/analysisTools/projectLink.ts`, `src/workspaces/script-generator/projectLink.ts` |
| `registry.ts` | 4 | `src/fx/registry.ts`, `src/knowledge/registry.ts`, `src/setdesign/libraries/registry.ts`, `src/workspaces/fusion-shared/nk/registry.ts` |
| `shader.ts` | 9 | `src/fx/effects/acesTransform/shader.ts`, `src/fx/effects/deband/shader.ts`, `src/fx/effects/fakeDiagnostic/shader.ts`, `src/fx/effects/filmEmulation/shader.ts`, `src/fx/effects/lensPhysics/shader.ts` … |
| `store.ts` | 2 | `src/scriptgen/store.ts`, `src/series/store.ts` |
| `supabase.ts` | 2 | `src/lib/supabase.ts`, `src/types/supabase.ts` |
| `types.ts` | 12 | `src/auteurScript/types.ts`, `src/choreography/types.ts`, `src/cueTimeline/types.ts`, `src/fx/types.ts`, `src/previs/types.ts` … |
| `ui.tsx` | 2 | `src/workspaces/script-generator/ui.tsx`, `src/workspaces/set-pro/ui.tsx` |
| `zip.ts` | 2 | `src/scriptgen/kit/zip.ts`, `src/setdesign/libraries/zip.ts` |

## 7. IPC & Integration Channel Reconciliation

- **Literal `ipcMain` channels:** 244 unique.
- **5 `storeCopy:*` channels** (`write`, `remove`, `read`, `restoring`, `setRestoring`) are registered via helper `handle(...)` in `electron/store-copy.js:79-83` (not missing!).
- **17 push event channels** (`app:beforeClose`, `export:progress`, `clipping:progress`, `explainer:progress`, `localAgents:event`, `localAi:streamEvent`, `localModels:progress`, `localVoice:progress`, `midjourney:event`, `nodes:finishProgress`, `ofx:bake-progress`, `promo:progress`, `reel:progress`, `stickman:progress`, `stockVideo:progress`, `studioTools:call`, `youtube:progress`) are main→renderer `webContents.send(...)` channels.
- **`secrets:changed`** is registered in `electron/main.js:483` as an `ipcMain.on` listener.
- **Real cross-process risk:** `ofx:bake`, `localModels:check/delete/openFolder`, `studio-mcp-server.js:resolveFileArgs`, and `ffmpeg-handler.js:resolveSourcePath` lack consistent path/executable containment (see [`18-PERFORMANCE-SECURITY-AND-RELIABILITY.md`](18-PERFORMANCE-SECURITY-AND-RELIABILITY.md)).
