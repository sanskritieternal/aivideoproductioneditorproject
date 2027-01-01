# 22 — Future Module & Functionality Hierarchy

> Maps the clean target navigation & internal code hierarchy from today's 64 scattered pages and 428 flat `src/services/` files into **8 domain-oriented studio pillars**.

## 1. Future User-Facing Studio Hierarchy (6 Modes + Global Drawer)

```text
AI Video Production Studio
├── 1. HOME
│   ├── Dashboard (Live activity, approvals, budget burn, quick resume)
│   ├── Projects (Indexed 1,000+ local/cloud projects, archive, tags, templates)
│   ├── Series Universe (Seasons, episode matrix, shared cast/lore canon, Season Run)
│   └── Distribution & Publishing (Cross-project calendar, YouTube, social connectors)
│
├── 2. DEVELOP
│   ├── Script Studio  [Modes: Wizard Package | Quick Flow | Auteur Grammar]
│   │   ├── Topics & Strategy (Opt-in AI ideation, trend scoring)
│   │   ├── Story Bible & Lore (Renamed from colliding "worldbuilding")
│   │   ├── Revisions, Branching & Script Doctor
│   │   └── Auto Scene Breakdown & Stripboard (P3)
│   ├── Research Hub (Web dossiers, deterministic Knowledge Graph, persistent NotebookLM)
│   └── Visual Board (Unified Moodboard canvas + Palette/Style DNA tokens)
│
├── 3. PLAN
│   ├── Project Hub (Slimmed phase shell: Setup → Director → Concept/Identity → Storyboard → Filming)
│   ├── Character & Identity Vault (Turnarounds, outfits, ages, voice casting, consent records)
│   ├── Unified 3D Stage  [Views: Set Pro | Camera Plan | Lighting | Previs Animatic | Choreography DSL]
│   ├── Scene Wall (Ordered beats, VFX IDs, shot card grouping)
│   └── Shot & Take Manager (Active + archived takes, notes, folder/ZIP export)
│
├── 4. CREATE
│   ├── Image Workbench (4-zone canvas, mask/inpaint, compare strip, IDB history, ComfyUI)
│   ├── Video Workbench (4-zone viewer, multi-keyframe strip, retake, history, real cancel)
│   ├── Workflow Nodes (Unified model IDs, video-safe ports, spend/policy gates, local/cloud)
│   ├── Bulk Queue (Virtualized 5,000+ rows, batch policy preflight, CSV/JSON export)
│   ├── Avatar & Performance (Unified talking/lip-sync/swap + uniform consent + Character Chat)
│   ├── Voice Studio (9 engines, casting, pronunciation, consent, 300MB cache, spend guard)
│   ├── Design Canvas (Templates, brand kits, undo/redo, full typography inspector)
│   ├── World Gen (Text/image/multi-image/video 3D worlds, model3d/splat assets, sandboxed viewer)
│   └── Short-Form Tools  [Reel & Ads | Promo & Motion | Explainer | AI Clipping | Music Video]
│
├── 5. POST
│   ├── Import & Media Pool (Content-addressed assets, EXR/proxy ingest, UUID metadata)
│   ├── Cut (Fast Trim page over shared clipOps)
│   ├── Edit (Multitrack NLE, multicam, transcript/moment edit, ASL/rhythm overlay, captions)
│   ├── Photo (Layer/mask/smart-filter retouch w/ spilled disk history)
│   ├── Upscale & Restoration (Cloud HDR/RIFE + GPU/worker local sharpen & grain)
│   ├── Composite (Unified CompShell: Fusion | AE | Nuke | AI VFX | Natron export)
│   ├── Color (GPU ACEScg node grading, scopes, .cube, Film Look)
│   ├── Sound DAW (Fairlight | Pro Tools | Studio + unified AI music/SFX/stem/mastering)
│   └── Specialty Tools  [B-roll Finder | Split into Layers | VR/360 Viewer]
│
├── 6. REVIEW & SHIP
│   ├── Analysis (Viewer reaction, pace compare, prompt extractors — 100% MCP)
│   ├── Review (Director approvals, markups, Vision/Continuity QC drafts)
│   ├── Requests (Artist checklist, linked tasks, full printable PDF/JSON)
│   └── Export & Delivery QC (FCPXML/OTIO/AAF/VFX/EDL/Social, mandatory Delivery Check)
│
├── GLOBAL PERSISTENT SURFACES
│   ├── Command & Search Omnibox (Ctrl+K — pages, shots, assets, scripts, presets, actions)
│   ├── AI Studio Crew Drawer (10 scoped specialist roles + approval checkpoints)
│   └── Activity, Notification & Approval Inbox (Jobs, errors, deprecations, budgets)
│
└── SYSTEM & HELP (Drawer / Settings)
    ├── Settings & Providers (Managed Key-Injection Vault, Local AI, Key Tests, Budgets, Defaults)
    ├── Plugins & Extensions (Verified LUTs -> Sandboxed Plugin SDK v1)
    ├── Team & Collaboration (Decoupled sync, presence, RBAC, audit trail)
    ├── MCP & Automation (Live tool catalog, permissions, paid approval policy)
    ├── Error Log & Diagnostics (Unified redactor, export bundle)
    └── Guide · Changelog · Design System
```

## 2. Target Repository Folder Structure (`src/` & `electron/`)

```text
src/
├── core/                 # ProjectContext, EventBus, CommandUndo, SettingsStore, SearchIndex, BlobRegistry
├── providers/            # AI Provider Gateway, Transport, Immutable Registry, Lifecycle, Manifests, 24 thin adapters
├── prompts/              # 7-stage PromptEngine, ModelPromptProfiles, TieredPolicy, PromptVersionStore
├── continuity/           # CreativeDNA, ShotIdentity, ContextComposer, VisionReview, EmbeddingAdapter
├── assets/               # UUID AssetGraph, MediaTypes (incl. model3d/splat), Packs, ProductionLibraries, useLibraryAssets
├── identity/             # CharacterIdentity, Turnarounds, Outfits, VoiceCast, ConsentVault
├── script/               # Unified ScriptDocument core + scriptgen/, auteurScript/, scriptFlow/
├── series/               # Universe, Seasons, Autonomous SeasonRun
├── stage3d/              # Canonical Y-up/-Z CameraPose, SetPro, ShotDesigner, Previs, Choreography adapters
├── timeline/             # Shared clipOps.ts, playback/, captionStyles/, interchangeCore.ts
├── jobs/                 # Durable JobQueue, SpendGuard, UsageLedger, CostRates (single source)
├── agents/               # 10-Role Multi-Agent Supervisor + split domain tools + MCP bridge
├── fx/ & media/exr/ & vr/
├── workspaces/           # Thin UI shells consuming core/domain modules (no >800L monoliths!)
└── shared/security/      # Unified redactSecrets & safeExternalHref (shared/compiled with electron/)

electron/
├── security/             # ipc-sender-guard, secure-network-proxy, key-injection, secret-store, sensitive-paths, navigation-guard, trash-guard
├── media/                # ffmpeg-handler, studio-ipc-helpers, playback-cache/render, ofx/
├── ai/                   # local-ai, local-agents, midjourney-agent, studio-mcp-server
└── app/                  # main.js (slim lifecycle), preload.js, updater, diagnostics, project-file-recovery
```

*(Migration note: Move files incrementally per package boundaries — keep import shims while relocating so all 983 tests stay green at every step!)*
