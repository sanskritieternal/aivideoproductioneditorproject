# 03 — Current Architecture Audit

## 1. High-Level Runtime Architecture

```mermaid
flowchart TB
  subgraph Renderer["Renderer Process (Chromium Sandbox — studio.html)"]
    App["src/App.tsx (11,068L God Component)"]
    WS["64 Workspaces (57 built-in + 7 Studio Tools)"]
    Svc["src/services/ (428 flat non-test files, 113K lines)"]
    FX["WebGL2 FX Engine (src/fx/) + 6 Three.js/WebGL Renderers"]
    MCPMod["59 MCP Tool Modules (import.meta.glob)"]
    LS["localStorage (33+ keys) + secretStorage proxy"]
    IDB["IndexedDB (scriptgen, series, voice, motion, ads)"]
    App --> WS
    WS --> Svc
    WS --> FX
    App --> MCPMod
    Svc --> LS
    Svc --> IDB
  end

  subgraph Preload["Preload Bridge (electron/preload.js, 451L)"]
    CB["contextBridge.exposeInMainWorld('electron', ...)"]
  end

  subgraph Main["Electron Main Process (electron/main.js, 1,499L)"]
    Guard["ipc-sender-guard.js (mainFrame only)"]
    SecProxy["secure-network-proxy.js (127.0.0.1:0)"]
    SecStore["secret-store.js (OS safeStorage)"]
    FF["ffmpeg-handler.js (2,364L) + renderers"]
    LocalAI["local-ai.js + local-agents.js (ACP)"]
    MCPsrv["studio-mcp-server.js (127.0.0.1 HTTP)"]
    StoreCopy["store-copy.js (IDB disk mirror)"]
    OFXIPC["ofxHostClient.js (macOS C++ host)"]
  end

  subgraph External["External Services & Optional Cloud"]
    Providers["24 AI Providers (Gemini, Fal, Replicate, xAI, etc.)"]
    Hosted["Vercel api/ + server/byok/ + Supabase (13 tables) + Stripe"]
    CLI["Local CLIs (Ollama, ComfyUI, Claude/Codex/Gemini CLI, uv)"]
  end

  Renderer --> Preload --> Guard --> Main
  Renderer --> SecProxy --> Providers
  Renderer -.-> Hosted
  LocalAI --> CLI
  MCPsrv -.->|"stdio / HTTP"| CLI
```

## 2. Structural Strengths Worth Preserving

1. **Security-conscious Electron fork protections** (`docs/UPSTREAM_DIVERGENCE.md`): `sandbox: true`, `nodeIntegration: false`, `contextIsolation: true`, global `ipc-sender-guard.js`, `navigation-guard.js`, `comfyui-launch-approval.js` (no shell spawn), `project-file-recovery.js` (atomic temp+backup writes), `batch-guard.js`, `export-guard.js`, `tool-target.js`.
2. **Real MCP-first operability**: 59 auto-discovered modules (`import.meta.glob('./mcp/modules/*Tools.ts')`), `useLivePage` pattern, `paidApproval.ts` non-blocking spend gate, loopback-only HTTP + `timingSafeEqual` token check.
3. **Exceptional automated test culture**: **983 test files** across `src/services` (325), `src/scriptgen` (79), `src/workspaces` (78), `src/utils` (63), `src/mcp` (55), `electron/` (148), including build-enforced sync tests (`designTokens.test.ts`, `fieldRoundtrip.test.ts`, `kit.test.ts`, `appVersion.test.ts`, `tasks-sync.test.mjs`).
4. **High-craft vertical domains**: `VoiceStudio` (9 engines, consent, 300 MB self-healing IDB cache), `Sound Pro` (Fairlight/Pro Tools/Studio DAW), `Set Pro` + `Shot Designer` (real photometry, command bus, Blender Z-up export), `Script Generator` (pure TS core, exhaustive `fieldGuide.ts`), `FX Engine` (WebGL2 multi-pass float + CPU parity fixtures).
5. **Local-first portability**: Self-contained project folders with `project.json` v2 + unknown-key passthrough + `media/` assets + zero mandatory cloud login for desktop users.

## 3. Critical Architectural Constraints & Technical Debt

### 3.1 God-File Monoliths
15 source files exceed 2,300 lines, concentrating massive state, UI, network, and side-effect coupling:
- `src/App.tsx` (**11,069L**): Routing, 100+ state hooks, autosave, recent projects, MCP registration, billing bootstrap, shell chrome, ProjectHub 45-prop drilling.
- `src/workspaces/ProjectHubWorkspace.tsx` (**6,039L**) + **~4,100 lines of duplicated unused imports** copied across 10 extracted `*Phase.tsx` files (`WorldbuildingPhase.tsx` is 89% imports; `SceneWallPhase.tsx` is 80%).
- `src/workspaces/ImageGenerationWorkspace.tsx` (**5,744L**) & `VideoGenerationWorkspace.tsx` (**3,067L**): Mix tab UI, model catalogs, Auto routing, prompt shaping, word rules, localStorage history, and giant switch-case dispatchers.
- `src/services/geminiService.ts` (**4,831L**), `replicateService.ts` (**3,529L**), `falAiService.ts` (**3,205L**), `projectAgentTools.ts` (**2,789L**), `src/types.ts` (**2,774L**).
- `src/workspaces/NodeWorkspace.tsx` (**4,761L**), `PhotoWorkspace.tsx` (**3,379L**), `SetDesignWorkspace.tsx` (**3,282L**), `EditWorkspace.tsx` (**2,771L**), `electron/ffmpeg-handler.js` (**2,365L**).

### 3.2 Layered Architecture Violations (77 Two-Module Cycles)
Deterministic import-graph scanning (`module-dependencies.json`) found **77 cross-module cycles** and **inverted dependencies**:
- `src-services` imports from UI workspaces (`ws-project-hub`: 5 refs, `ws-script-generator`: 2, `ws-sound-pro`: 2) and from `src-mcp` (10).
- `src-data` imports from `ws-project-hub` (2), `ws-top` (1), and `src-services` (20).
- `src-fx` imports from `ws-color-pro` (2).
- `src-types.ts` imports back from `src-services` (17).
- `src/services/` is **flat** (428 non-test files, 113,351 lines) with only 1 subdirectory (`audioMastering/`).
- Accidental utility hubs: `src/clipping/clippingApp.ts` (AI routing imported by 5 unrelated Studio Tools) and `src/reel/` (voice/mix helpers imported by 4 sibling tools).

### 3.3 Five Fragmented Persistence Tiers (Split-Brain Risk)
1. **Project folder `project.json` v2 + `media/`** (`projectService.ts`, 1,963L) — omits `cueTimeline`/`choreography`/`auteurScript` from `KNOWN_PROJECT_KEYS` (`projectSchema.ts`), drops `categorizedMoodboard.connectors`, embeds up to 15 MB `.glb` binaries (Choreography), Mixamo clips (Previs), dead `blob:` URLs (Cue Timeline), and uncapped manual snapshots (Auteur).
2. **IndexedDB + Electron `store-copy.js` mirror** — used independently by ScriptGen, Series, Motion, Ads, Voice Lines, Voice Answers (no unified IDB abstraction; `diskCopy` lacks delete tombstones; web build has no mirror).
3. **`localStorage` (33+ literal keys)** — misused for project-scoped state (`ScriptFlow` scenes/drafts!), global mutable draft (`music_video_draft_v1`), megabyte image history (`ImageGen` 6 MB/project), full parsed `CubeLut` float arrays (`Plugins`), `hfToken` plaintext (`local_models_settings_v1`), and full chat threads + base64 images rewritten on `onScroll` (`AIAssistant`!).
4. **Encrypted OS Keychain (`safeStorage`) via `Storage.prototype` monkey-patch** (`secretStorage.ts`) — secrets remain readable in renderer memory whenever managed mode is off (default), and `storageGuard.ts` adds a *second* `Storage.prototype.setItem` monkey-patch!
5. **Optional Hosted Supabase PostgreSQL (13 tables)** — disconnected from desktop offline usage, with stale duplicate pricing in `api/usage/record.js`.

### 3.4 Multiple Competing Rendering, Node & Editing Engines
- **6 separate 3D/WebGL renderers** (Set Pro AgX, Set Classic ACESFilmic, SceneMap3DView, PrevisEngine, ChoreographyStage, Vr360Viewer) with **5 incompatible coordinate/yaw conventions**.
- **4 (+1) node-graph UIs** (NodeWorkspace ReactFlow, CompositingNodeStudioView ReactFlow, NatronCompositorPanel ReactFlow with copy-pasted chroma keyer, fusion-pro SVG/DOM DAG, color-pro serial strip).
- **3 divergent `editOps.ts` files** (`edit-pro`, `cut-pro`, `sound-pro`) with inconsistent split/transition/min-length rules.
- **29 duplicate source basenames** in `src/` (incl. two `compositor.ts`, two `Timeline.tsx`, two `idbBackend.ts`, two `store.ts`, two `projectExtras.ts`).

### 3.5 Cross-Cutting Reliability & Observability Gaps
- **429 silent / comment-only `catch` blocks** across 247 source files (`playback-cache.js`: 8, `customEndpoints.ts`: 8, `generationLanes.ts`: 8, `ffmpeg-handler.js`: 7, `geminiEmbeddingService.ts`: 7).
- **No unified durable job queue**: `taskCenter.ts` loses callbacks on restart (50-item cap, 10m TTL); `nodeJobQueue.ts` and `bulkQueueRunner.ts` are separate.
- **No unified abort/cancel bus**: only 7 of 24 provider files adopt `providerFetch`; `Stop waiting` in ImageGen/VideoGen/Nodes/ProjectHub leaves billed remote calls running.
- **Double `Storage.prototype.setItem` monkey-patching** (`secretStorage.ts` + `storageGuard.ts`) creates fragile install-order coupling.
- **Unscoped global leaks & blob-URL leaks** across 9+ modules (`exrLoader`, `upscaleRuntime`, `PhotoWorkspace`, `SetDesign`, `Previs`, `CueTimeline`, `SwapTab`, `sonauto`, `sonilo`).
- **Build & Packaging gap**: `scripts/build-main.js` ships unminified main-process JS with sourcemaps because `NODE_ENV=production` is unset; zero auto-update mechanism despite uploading `latest*.yml`; Windows builds unsigned.

## 4. Target Modernization Principle (Incremental Strangler, Not Rewrite)

Preserve the **983 tests**, **security fork guards**, **MCP architecture**, and **high-craft domain engines** (`Voice`, `Sound Pro`, `Set Pro`, `Shot Designer`, `ScriptGen`, `FX Engine`). Modernize incrementally by introducing typed shared cores (`ProjectContext`, `AI Provider Gateway`, `PromptCompiler`, `Unified Spend/Job Queue`, `clipOps`, `Unified 3D Stage Contract`, `Asset Graph`) and peeling slices out of `App.tsx`, `ProjectHubWorkspace.tsx`, `ImageGen`, `VideoGen`, and `NodeWorkspace` with contract tests at every seam.
