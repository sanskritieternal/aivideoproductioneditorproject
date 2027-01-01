# 21 — Target Product Blueprint: Enterprise AI Filmmaking Studio

> Defines what **AI Video Production Editor** should become—preserving its local-first GPL-3.0 soul, 983 tests, MCP operability, and high-craft engines while eliminating monoliths, fragmentation, security holes, and workflow disconnects.

## 1. Product Vision & Positioning

**A local-first, model-agnostic, MCP-native AI Filmmaking & Post-Production Studio** where solo directors, indie teams, and agencies move seamlessly from *idea → universe → script → 3D virtual stage → generative shots → pro NLE/comp/color/sound finishing → verified delivery* — with full creative control, complete provenance, predictable spend, and zero cloud lock-in.

## 2. Target Architectural Blueprint

```mermaid
flowchart TB
  subgraph UX["1. Studio Experience Layer (6 Calm Modes + Dockable Workbenches)"]
    Home["Home\nDashboard · Projects · Series · Distribution · Inbox"]
    Dev["Develop\nScript Studio (Wizard/Quick/Auteur) · Research · Visual Board"]
    Plan["Plan\nProject Hub · Unified 3D Stage (Set/Map/Light/Previs/DSL) · Shot/Take"]
    Create["Create\nImage Workbench · Video Workbench · Node Graph · Bulk · Avatar · Voice · Design · World · Short-Form Tools"]
    Post["Post\nImport · Cut · Edit · Photo · Upscale · CompShell · Color · Sound DAW · B-Roll · Layers · VR360"]
    Ship["Review & Ship\nAnalysis · Review · Requests · QC Gate & Export"]
  end

  subgraph Core["2. Studio Core & Shared Domain Layer"]
    PC["ProjectContext + EventBus + Global Undo"]
    ID["Character Identity & Series Universe"]
    AG["Central Asset & Reference Graph (UUID + Provenance)"]
    PE["Prompt Intelligence & Tiered Policy Engine"]
    CE["Continuity & Creative DNA Engine"]
    S3D["Canonical 3D Stage & CameraPose Core"]
    TL["Shared Timeline clipOps & Interchange Core"]
    QC["Unified Quality & Delivery Gate"]
  end

  subgraph Exec["3. Execution, AI & Intelligence Layer"]
    AO["Multi-Agent Supervisor (10 Specialist Roles) + Scoped MCP"]
    GW["AI Provider Gateway + Immutable Capability Registry"]
    JQ["Durable Job Queue + Abort Bus + Rate Limiter"]
    COST["Usage Ledger + Persistent Project Budgets"]
    SEC["Secret Vault (Managed Key-Injection) + Unified Redactor + Blob Registry"]
  end

  subgraph Store["4. Storage, Native & Optional Cloud Layer"]
    PJ["Portable Project Bundle\n(project.json v3 + content-addressed assets/)"]
    DB["Local Studio Index (SQLite FTS5 / Unified IDB Fallback)"]
    NAT["Native Media Layer\n(FFmpeg + WebGL2/ACEScg + Cross-Platform OpenFX + Local ML/ONNX)"]
    CLD["Optional Hardened Cloud Tier\n(Supabase RLS/RPC + BYOK Proxy + Team Sync)"]
  end

  UX --> Core
  Core --> Exec
  Exec --> Store
```

## 3. Core Architectural Invariants (Non-Negotiable Rules Going Forward)

1. **No Workspace Imports in `src/services/`, `src/data/`, `src/fx/`, or `src/types.ts`.** Strict one-way dependency rule enforced by CI check: `UX → Domain Cores → Infrastructure → Shared Types`.
2. **Resolve Model First, Compile Once, Bill Accurately.** No dispatch, billing check, reference truncation, or prompt adaptation may ever inspect `'auto'`. Every paid request flows through `AI Provider Gateway` with an `AbortSignal`, timeout, quota-aware retry, canonical `provider:model` spend check, and explicit `UsageTag`.
3. **Zero Silent Data Loss or Ephemeral URLs in Projects.** `project.json` v3 forbids `blob:` strings and >16 KB inline binaries via save-time validation. Every asset lives in `assets/` referenced by UUID + relative path + SHA-256.
4. **One Source of Truth per Concern.** One `ensureCategorizedMoodboard`, one `setDesignBus`, one `CameraPose`, one `clipOps`, one `interchangeCore`, one `PromptEngine`, one `redactSecrets`, one `useLibraryAssets`, one `CompShell`, one `studioRoutes`/`studio-ipc-helpers`.
5. **Creative Freedom + Explicit Consent.** Never silently rewrite dramatic intent or delete sentences. Hard-block genuine safety/consent violations; make provider phrasing hints optional and diffable. Enforce `VoiceConsentCard` and `LikenessConsentCard` uniformly across every cloning/avatar/swap/lip-sync path.
6. **100% MCP & Automation Parity.** Every Studio Tool and Analysis tab registers typed, tested, scoped MCP tools with consistent `paidApproval` and `confirm` semantics — tested by `studioToolsRegistry.test.ts`.
7. **Security Fail-Closed at Every Boundary.** Main-frame-only IPC, managed key injection default, `realpath` + `sensitive-paths` checks, `-protocol_whitelist` everywhere, `timingSafeEqual`, SRI/SHA-256 on downloads, fail-closed Embed `postMessage`, hardened or detached `api/`.

## 4. Module Ownership & Lifecycle Boundaries

| Domain | Owns | Publishes Events / Contracts | Consumes |
|---|---|---|---|
| **Project & Universe Core** | Project lifecycle, Series canon, Lore UUIDs, Recent index | `project.opened/closed/saved`, `series.updated` | Storage, Asset Graph |
| **Script Platform** | Wizard / Quick / Auteur editors, scene breakdown, revisions | `script.committed`, `scenes.extracted` | Research, Universe, PromptEngine |
| **Identity & Asset Graph** | Characters, outfits, voices, props, environments, media, LUTs, GLBs, provenance | `asset.created/updated/deleted`, `identity.locked` | Storage, Blob Registry |
| **3D Stage & Planning** | Set Pro, Camera Plan, Lighting Plan, Previs, Choreography DSL, Storyboard | `stage.poseChanged`, `shot.planned`, `guide.exported` | Asset Graph, Identity, Knowledge |
| **Generation Workbenches** | Image/Video/Audio/Avatar/World/Design/Short-Form/Bulk/Nodes | `generation.queued/done/failed`, `take.approved` | PromptEngine, ProviderGateway, JobQueue |
| **Post & Finishing** | Import, Cut, Edit, Photo, Upscale, CompShell, Color, Sound DAW, FX/EXR/OFX | `timeline.changed`, `render.done` | `clipOps`, Native Media, Asset Graph |
| **Review, QC & Delivery** | Analysis, Vision/Audio QC, Director Review, Requests, Export, Distribution | `review.created`, `qc.passed/failed`, `delivery.exported` | `interchangeCore`, EventBus |
| **AI Studio Crew & Platform** | 10 Specialist Agents, MCP Server, Settings, Plugins, Security, Observability | `agent.proposed`, `approval.requested`, `budget.alert` | All scoped MCP tools |

## 5. Extension & Future Scalability Strategy

- **Plugin SDK v1 (`F-129`, P4):** Sandboxed manifest + declared permissions (`read:assets`, `register:node`, `register:exporter`, `register:provider`), running untrusted logic out-of-process or in isolated Workers — replacing raw GitHub JSON downloads.
- **Scale Beyond Desktop:** Local SQLite FTS5 index handles 1,000+ projects & 100,000+ assets effortlessly on desktop; same domain contracts sync cleanly to optional self-hosted/cloud Postgres + S3 + Hocuspocus Yjs collaboration for multi-artist studios without forcing solo creators onto the cloud.
- **Hardware/OS Parity:** CMake OpenFX build (`F-133`) for Windows/Linux + WebGPU/ONNX local inference abstractions (`DirectML`, `CoreML`, `CUDA`, `ROCm`, `Vulkan`) + signed Windows installers and verified `electron-updater` auto-updates.
