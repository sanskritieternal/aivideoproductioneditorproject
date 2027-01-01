# 25 — Prioritized Master Backlog

> Machine-readable exports: [`feature-registry.json`](feature-registry.json) · [`implementation-backlog.json`](implementation-backlog.json) · [`feature-comparison.csv`](feature-comparison.csv)
> Effort labels use T-shirt sizing (`XS`, `S`, `M`, `L`, `XL`) rather than invented calendar hours where repository evidence does not support exact hour estimates.

## Priority Scale

- **P0 — Critical blocker:** Security vulnerabilities, silent data loss, billing/spend bypass, broken uncommitted code, imminent model deprecations (`2027-01-03`/`04`).
- **P1 — High-impact improvement:** Core workflow unifications, monolith/history fixes, Auto-routing accuracy, missing MCP parity, build/CI hardening.
- **P2 — Important enhancement:** Shared 3D/undo/event bus systems, dockable workspaces, QC gate, advanced editing/research polish.
- **P3 — Advanced capability:** AAF export, cross-platform Win/Linux OFX, SQLite index, budgeting/call sheets, direct social publishing.
- **P4 — Future innovation:** Interactive stories, enterprise RBAC/audit logs, sandboxed Plugin SDK.

## P0 Items (26)

| ID | Module | Capability | Action | Effort | U/B/T Impact | Complexity | Dep/Mig Risk | Confidence | Package(s) |
|---|---|---|---|---|---|---|---|---|---|
| F-001 | `SHELL_APP` | Electron Desktop Shell & Sandbox Security | **KEEP** | Low | H/H/H | Low | L/L | High | PKG-02 |
| F-002 | `SHELL_APP` | Main-Process Crash & Diagnostics Logging | **IMPROVE** | S | H/M/H | Low | L/L | High | PKG-02 |
| F-021 | `SERIES` | Season Run Autonomous Orchestrator (APP-1147) | **IMPROVE** | S | H/H/H | Low | L/L | High | PKG-01 |
| F-027 | `PLUGINS` | GitHub Plugin & LUT Installer | **IMPROVE** | S | M/M/H | Low | L/L | High | PKG-05 |
| F-028 | `LOCAL_AI` | Local AI Models, ComfyUI & CLI Agents | **IMPROVE** | M | H/M/H | Medium | L/L | High | PKG-03 |
| F-040 | `MOODBOARD` | Categorized Moodboard Infinite Canvas | **IMPROVE** | M | H/M/H | Medium | L/L | High | PKG-05 |
| F-047 | `NODES` | Node Space Graph Canvas, Recipes & Resume Queue | **REFACTOR** | L | H/H/H | High | M/M | High | PKG-08 |
| F-050 | `AVATAR` | Talking Avatar, Lip Sync & Character Swap | **IMPROVE** | M | H/H/H | Medium | L/L | High | PKG-05 |
| F-057 | `SET_DESIGN` | Set Design Classic Legacy Tab | **MERGE** | L | H/M/H | High | M/M | High | PKG-07 |
| F-061 | `WORLD_GEN` | World Labs 3D World Generation | **IMPROVE** | M | M/M/H | Medium | L/L | High | PKG-07 |
| F-062 | `VR_360` | VR/360 Reframe FX, Viewer & Metadata Tool | **IMPROVE** | S | M/L/H | Low | L/L | High | PKG-06 |
| F-073 | `EXPORT` | Deliver / Export Pro & Interchange (FCPXML/OTIO/VFX) | **IMPROVE** | M | H/H/H | Medium | L/L | High | PKG-06 |
| F-078 | `NATIVE_OFX` | Native OpenFX Host C++ Binary & IPC | **IMPROVE** | L | M/H/H | High | L/L | High | PKG-02 |
| F-087 | `AI_ASSISTANT` | AI Production Copilot & Live Conversation | **REFACTOR** | M | H/H/H | Medium | L/L | High | PKG-05 |
| F-093 | `MCP` | Local AI Video Studio MCP Server & Paid Guard | **IMPROVE** | M | H/H/H | Medium | L/L | High | PKG-02 |
| F-095 | `ELECTRON_BACKEND` | Secret Store & Key-Injection Proxy | **EXPAND** | M | H/H/H | Medium | L/L | High | PKG-02, PKG-03 |
| F-096 | `ELECTRON_BACKEND` | FFmpeg Timeline Render, Proxy & Delivery Guard | **IMPROVE** | M | H/M/H | Medium | L/L | High | PKG-02 |
| F-097 | `ELECTRON_BACKEND` | PDF Storyboard Export Sandbox | **IMPROVE** | XS | M/L/H | Low | L/L | High | PKG-02 |
| F-098 | `ELECTRON_BACKEND` | Local Agents (Claude/Codex/Gemini ACP) Security | **IMPROVE** | S | M/M/H | Low | L/L | High | PKG-02 |
| F-099 | `ELECTRON_BACKEND` | Midjourney Browser Agent Isolation | **IMPROVE** | S | M/L/H | Low | L/L | High | PKG-02 |
| F-100 | `ELECTRON_BACKEND` | Unified Secret Redaction Utility | **CENTRALIZE** | S | H/H/H | Low | L/L | High | PKG-03 |
| F-101 | `HOSTED_PORTAL_API` | Hosted BYOK Proxy, Billing, Auth & Stripe API | **REDESIGN** | L | H/H/H | High | L/M | High | PKG-04 |
| F-103 | `EMBED_SDK` | Storyboard Embed SDK & Host PostMessage Bridge | **IMPROVE** | M | M/H/H | Medium | L/M | High | PKG-04 |
| F-106 | `MODEL_PROVIDERS` | Unified AI Provider Gateway & Transport | **CENTRALIZE** | XL | H/H/H | High | H/M | High | PKG-10 |
| F-107 | `MODEL_PROVIDERS` | Model Capability Registry & Imminent Deprecations | **IMPROVE** | M | H/H/H | Medium | L/M | High | PKG-06 |
| F-115 | `COST_DATA` | Usage Ledger & Accurate Cost Attribution | **IMPROVE** | M | H/H/H | Medium | L/L | High | PKG-06 |

## P1 Items (46)

| ID | Module | Capability | Action | Effort | U/B/T Impact | Complexity | Dep/Mig Risk | Confidence | Package(s) |
|---|---|---|---|---|---|---|---|---|---|
| F-003 | `SHELL_APP` | App.tsx Central State & Routing Hub | **REFACTOR** | XL | M/H/H | High | H/M | High | PKG-14 |
| F-007 | `PROJECTS` | Project CRUD, Trash Recovery & Duplicate | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-14 |
| F-008 | `PROJECTS` | Autonomous Multi-Project Queue | **KEEP** | M | H/H/M | Medium | M/L | High | PKG-14 |
| F-010 | `PROJECT` | Project Hub 12-Phase Production Pipeline | **REFACTOR** | L | H/H/H | High | M/L | High | PKG-14 |
| F-011 | `PROJECT` | Project Hub Script Phase | **IMPROVE** | M | H/M/M | Medium | M/L | High | PKG-14 |
| F-013 | `PROJECT` | Project Hub Concept, Characters & Turnarounds | **CENTRALIZE** | L | H/H/H | High | M/M | High | PKG-14 |
| F-014 | `PROJECT` | Project Hub Storyboard & Continuity Review | **IMPROVE** | L | H/H/H | Medium | M/L | High | PKG-14 |
| F-015 | `PROJECT` | Project Hub Filming & Frame Chaining | **IMPROVE** | M | H/H/H | Medium | M/L | High | PKG-14 |
| F-020 | `SERIES` | Series & Season Multi-Episode Builder | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-01 |
| F-024 | `DISTRIBUTION` | Cross-Project Distribution & YouTube Upload | **EXPAND** | M | H/H/M | Medium | L/L | High | PKG-18 |
| F-029 | `SCRIPT_GEN` | Script Generator Runs, Wizard & Library | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-15 |
| F-030 | `SCRIPT_GEN` | Script Generator Topics Auto-Refill | **IMPROVE** | XS | H/M/M | Low | L/L | High | PKG-06 |
| F-031 | `SCRIPT_GEN` | Script Generator Kit & TS/Python Parity Checker | **IMPROVE** | S | M/M/H | Low | L/L | High | PKG-15 |
| F-032 | `AUTEUR_SCRIPT_STUDIO` | Auteur Script Grammar Studio & Co-Writer | **EXPAND** | M | H/M/M | Medium | L/L | High | PKG-15 |
| F-033 | `SCRIPTFLOW` | ScriptFlow Quick Script-to-Prompts & Rough Cut | **MERGE** | M | H/M/H | Medium | M/L | High | PKG-15 |
| F-034 | `SCRIPT_CUE_TIMELINE` | Script Cue Timeline & Reference Video Sync | **IMPROVE** | M | M/L/M | Medium | L/L | High | PKG-09 |
| F-041 | `ASSET_LIBRARY` | Central Asset Library & JSON Asset Packs | **REFACTOR** | M | H/M/M | Medium | L/L | High | PKG-18 |
| F-042 | `IMAGE_GEN` | Image Generation Studio (Generate/Relight/Photoreal/Director/LoRA) | **REDESIGN** | XL | H/H/H | High | M/M | High | PKG-13 |
| F-043 | `IMAGE_GEN` | Image Generation History Persistence | **REFACTOR** | M | H/M/H | Medium | L/L | High | PKG-13 |
| F-045 | `IMAGE_GEN` | Native Inpaint/Outpaint/Compare Take Strip | **EXPAND** | L | H/H/M | Medium | L/L | High | PKG-13 |
| F-046 | `VIDEO_GEN` | Video Generation Studio (Multi-Model + Burst Frame) | **REDESIGN** | XL | H/H/H | High | M/M | High | PKG-13 |
| F-049 | `BULK_QUEUE` | Bulk Prompt Queue Runner (CSV/JSON/Virtualized) | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-08 |
| F-053 | `SOUND` | Sound Pro DAW (Fairlight / Pro Tools / Studio + AI Audio) | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-12 |
| F-064 | `EDIT` | Edit Pro NLE, Multicam, Transcript & Moment Edit | **REFACTOR** | XL | H/H/H | High | M/M | High | PKG-16 |
| F-067 | `PHOTO` | Photo Pro Layer, Mask & AI Retouch Editor | **IMPROVE** | L | H/M/H | Medium | L/L | High | PKG-16 |
| F-068 | `UPSCALE` | Upscale Pro Cloud Orchestrator & HDR Color Science | **IMPROVE** | M | H/M/H | Medium | L/L | High | PKG-09 |
| F-069 | `COMPOSITING` | Fusion / AE / Nuke Unified CompShell | **IMPROVE** | M | H/M/M | Medium | L/L | High | PKG-16 |
| F-070 | `COMPOSITING` | Legacy ReactFlow Natron Compositor Panels | **MERGE** | M | M/L/H | Medium | M/L | High | PKG-16 |
| F-075 | `FX_ENGINE` | WebGL2 Float Multi-Pass FX Engine & Bake | **IMPROVE** | M | H/M/H | Medium | L/L | High | PKG-16 |
| F-077 | `MEDIA_EXR` | OpenEXR Decoder/Encoder & LRU Cache | **IMPROVE** | M | M/M/H | Medium | L/L | High | PKG-09 |
| F-079 | `REEL_MAKER` | Reel Maker & Ad Studio | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-05, PKG-17 |
| F-081 | `EXPLAINER_VIDEOS` | Explainer Whiteboard & Stickman Videos | **IMPROVE** | M | H/M/M | Medium | L/L | High | PKG-17 |
| F-088 | `REVIEW` | Director Review, Annotations & Naming Templates | **IMPROVE** | M | H/M/M | Medium | L/L | High | PKG-08 |
| F-102 | `HOSTED_PORTAL_API` | Marketing HTML Pages, Web CSP & Portal Auth | **IMPROVE** | M | M/H/H | Medium | L/L | High | PKG-04 |
| F-105 | `BUILD_RELEASE` | Build Config, Signing, Auto-Update & CI Checks | **EXPAND** | L | H/H/H | Medium | L/L | High | PKG-19 |
| F-110 | `PROMPT_SYSTEM` | Unified Prompt Intelligence & Compiler | **CENTRALIZE** | XL | H/H/H | High | M/M | High | PKG-11 |
| F-111 | `PROMPT_SYSTEM` | Creative-Preserving Moderation & Word Rules | **REDESIGN** | M | H/H/H | Medium | L/L | High | PKG-11 |
| F-113 | `CONTINUITY_MEMORY` | Continuity Engine & Multimodal Embedding Memory | **IMPROVE** | L | H/H/H | High | M/L | High | PKG-21 |
| F-114 | `CONTINUITY_MEMORY` | Project Agent Tools Surface (63 Tools) | **REFACTOR** | M | M/M/H | Medium | M/L | High | PKG-21 |
| F-116 | `COST_DATA` | Unified Persistent Spend Guard & Project Budgets | **CENTRALIZE** | M | H/H/H | Medium | L/L | High | PKG-12 |
| F-117 | `COST_DATA` | Unified Persistence, Schema v3 & Storage Layer | **REFACTOR** | XL | H/H/H | High | M/H | High | PKG-21 |
| F-118 | `COST_DATA` | Durable Background Job Queue & Retry Recovery | **EXPAND** | L | H/H/H | High | M/M | High | PKG-21 |
| F-119 | `SHARED_SYSTEMS` | Unified Project Context & Event Bus | **ADD** | L | H/H/H | High | M/L | High | PKG-20 |
| F-120 | `SHARED_SYSTEMS` | Centralized Asset & Reference Graph (UUID + Provenance) | **ADD** | XL | H/H/H | High | M/M | High | PKG-23 |
| F-136 | `MODEL_PROVIDERS` | Live Multi-Model Verification Harness | **ADD** | M | H/H/H | Medium | L/L | High | PKG-10 |
| F-140 | `SHARED_SYSTEMS` | Centralized Blob URL & Temp-File Lifecycle Manager | **CENTRALIZE** | S | H/L/H | Low | L/L | High | PKG-09 |

## P2 Items (50)

| ID | Module | Capability | Action | Effort | U/B/T Impact | Complexity | Dep/Mig Risk | Confidence | Package(s) |
|---|---|---|---|---|---|---|---|---|---|
| F-004 | `SHELL_APP` | Single Sidebar, UI Modes & Design Styles | **KEEP** | S | H/M/L | Low | L/L | High | PKG-20 |
| F-005 | `SHELL_APP` | Ctrl+K Command Palette | **EXPAND** | M | H/M/M | Medium | L/L | High | PKG-20 |
| F-006 | `DASHBOARD` | Classic & Vivid Rail Home Dashboard | **IMPROVE** | S | M/M/L | Low | L/L | High | PKG-14 |
| F-012 | `PROJECT` | Project Hub Worldbuilding & Narrative Lore | **IMPROVE** | S | M/M/M | Low | L/L | High | PKG-14 |
| F-016 | `PROJECT` | Project Hub Director Phase & Creative DNA | **EXPAND** | M | H/H/M | Medium | L/L | High | PKG-14 |
| F-017 | `PROJECT` | Project Hub Marketing & Publishing Phases | **MERGE** | S | M/M/L | Low | L/L | High | PKG-14 |
| F-018 | `OUTFIT` | Standalone Outfit Workspace | **DEPRECATE** | XS | L/L/L | Low | L/L | High | PKG-14 |
| F-019 | `SCENE_WALL` | Scene Wall Card Board (Phase + Dead Route) | **IMPROVE** | S | M/L/M | Low | L/L | High | PKG-14 |
| F-022 | `MICRODRAMA` | 9:16 Vertical Microdrama Pipeline | **MERGE** | S | M/M/L | Low | L/L | High | PKG-14 |
| F-023 | `BRAND_KIT` | Brand Kits & Campaign Generator | **IMPROVE** | S | M/H/L | Low | L/L | High | PKG-18 |
| F-026 | `TEAM` | Team Collaboration & Sync Wrapper | **REFACTOR** | M | M/H/M | Medium | M/L | High | PKG-14 |
| F-035 | `CHOREOGRAPHY` | Choreography Sketchbook 3D Camera DSL | **IMPROVE** | M | M/M/H | Medium | M/L | High | PKG-09, PKG-22 |
| F-036 | `SHOT_MANAGER` | Shot & Take Manager (Archive, Notes, Reorder) | **IMPROVE** | S | H/M/M | Low | L/L | High | PKG-18 |
| F-037 | `NOTEBOOKLM` | Internal Brave Research & Knowledge Graph | **IMPROVE** | S | M/L/M | Low | L/L | High | PKG-18 |
| F-038 | `NOTEBOOKLM` | NotebookLM MCP Server Bridge | **EXPAND** | S | M/M/L | Low | L/L | High | PKG-18 |
| F-039 | `KNOWLEDGE_CORE` | Cinematic Knowledge Registry & Conflict Rules | **CENTRALIZE** | S | H/H/H | Low | L/L | High | PKG-18 |
| F-044 | `IMAGE_GEN` | ComfyUI Local Workflow & FreeFuse Multi-LoRA | **IMPROVE** | S | H/M/M | Low | L/L | High | PKG-13 |
| F-048 | `NODES` | Node Space Sampler Node | **DEPRECATE** | XS | L/L/M | Low | L/L | High | PKG-08 |
| F-052 | `VOICE` | Voice Studio (9 Engines, Casting, Consent & 300MB IDB Cache) | **IMPROVE** | M | H/H/M | Medium | L/L | High | PKG-12 |
| F-055 | `DESIGN` | Graphic Design & Title Card Canvas | **IMPROVE** | M | M/M/M | Medium | L/L | High | PKG-12 |
| F-056 | `SET_DESIGN` | Set Pro 3D Studio & CC0 Asset Libraries | **KEEP** | M | H/M/M | Medium | L/L | High | PKG-07 |
| F-058 | `SCENE_MAP` | Shot Designer Camera Plan & Lighting Plan | **IMPROVE** | S | H/M/M | Low | L/L | High | PKG-22 |
| F-059 | `SCENE_MAP` | Legacy Pixel 2D Scene Map & SceneMap3DView | **DEPRECATE** | S | L/L/M | Low | L/M | High | PKG-22 |
| F-060 | `PREVIS` | 3D Previs Script-to-Animatic MVP | **EXPAND** | L | M/M/H | Medium | L/L | High | PKG-09, PKG-22 |
| F-063 | `IMPORT` | Media Pro Browser & Import | **IMPROVE** | S | H/L/L | Low | L/L | High | PKG-09 |
| F-065 | `EDIT` | Caption Styles & Multi-Script ASS Rendering | **KEEP** | XS | H/H/M | Low | L/L | High | PKG-16 |
| F-066 | `TRIM` | Trim / Cut Page (DaVinci Cut equivalent) | **IMPROVE** | S | M/L/M | Low | L/L | High | PKG-16 |
| F-071 | `COMPOSITING` | AI VFX Tools (CorridorKey, ArtRelight, OpenPose, Reframe) | **IMPROVE** | S | M/M/M | Low | L/L | High | PKG-16 |
| F-072 | `POST` | Color Pro GPU Node Grading & Scopes | **IMPROVE** | S | H/M/M | Low | L/L | High | PKG-16 |
| F-080 | `PROMO_TEMPLATES` | Promo Templates & Motion Graphics Studio | **IMPROVE** | M | H/H/L | Medium | L/L | High | PKG-17 |
| F-082 | `AI_CLIPPING` | AI Clipping (Long-to-Short) | **REFACTOR** | S | H/H/M | Low | L/L | High | PKG-17 |
| F-083 | `B_ROLL` | B-roll Finder (Stock & AI Clips) | **IMPROVE** | XS | M/M/L | Low | L/L | High | PKG-05 |
| F-084 | `LAYER_SPLIT` | Split into Layers (Subject/BG + Inpaint) | **IMPROVE** | XS | M/L/L | Low | L/L | High | PKG-17 |
| F-085 | `MUSIC_VIDEO` | Music Video Beat-Synced Shot Generator | **IMPROVE** | XS | M/M/L | Low | L/L | High | PKG-05 |
| F-086 | `ANALYSIS` | Viewer Reaction, Pace & Prompt Extraction Tools | **EXPAND** | M | H/M/M | Medium | L/L | High | PKG-17 |
| F-089 | `REQUESTS` | Artist Change Requests & Printable Report | **IMPROVE** | XS | M/L/L | Low | L/L | High | PKG-18 |
| F-092 | `ERROR_LOG` | Redacted Failure Error Log | **IMPROVE** | S | M/L/M | Low | L/L | High | PKG-03 |
| F-108 | `MODEL_PROVIDERS` | Provider Readiness & Key Testing Coverage | **EXPAND** | S | H/M/M | Low | L/L | High | PKG-10 |
| F-109 | `MODEL_PROVIDERS` | Service Directory Modularization (428 Flat Files) | **REFACTOR** | L | L/M/H | High | H/M | High | PKG-20 |
| F-112 | `PROMPT_SYSTEM` | Prompt Version History, A/B Compare & Eval | **ADD** | M | H/H/M | Medium | L/L | Medium | PKG-11 |
| F-121 | `AI_AGENTS` | Multi-Agent Studio Orchestrator (10 Specialist Roles) | **ADD** | XL | H/H/H | High | H/L | Medium | PKG-24 |
| F-123 | `POST_GAPS` | HDR 16-bit EXR End-to-End Color Pipeline | **EXPAND** | XL | M/H/H | High | M/M | Medium | PKG-23 |
| F-124 | `UI_UX` | Dockable Multi-Panel Creative Workspaces & Presets | **EXPAND** | L | H/H/M | Medium | L/L | High | PKG-23 |
| F-125 | `UI_UX` | Automated Accessibility & Keyboard Audit Suite | **ADD** | M | H/M/L | Low | L/L | High | PKG-23 |
| F-126 | `AI_AGENTS` | Automated Pre-Delivery & Continuity QC Gate | **EXPAND** | M | H/H/M | Medium | L/L | High | PKG-21 |
| F-130 | `WORKFLOW_AUTO` | Targeted Shot Retake / In-Shot Region Repair | **EXPAND** | L | H/H/M | High | M/L | Medium | PKG-24 |
| F-131 | `SHARED_SYSTEMS` | Unified 3D Scene Graph & Camera Pose Contract | **CENTRALIZE** | XL | H/M/H | High | M/M | High | PKG-22 |
| F-132 | `AI_AGENTS` | Local-First Full-Text & Semantic Project Search | **ADD** | M | H/M/M | Medium | L/L | High | PKG-20 |
| F-134 | `SHARED_SYSTEMS` | Cross-Module Notification & Activity Center | **IMPROVE** | M | H/M/L | Low | L/L | High | PKG-20 |
| F-138 | `SHARED_SYSTEMS` | Global Undo/Redo Command Bus | **CENTRALIZE** | L | H/M/M | Medium | M/L | High | PKG-20 |

## P3 Items (15)

| ID | Module | Capability | Action | Effort | U/B/T Impact | Complexity | Dep/Mig Risk | Confidence | Package(s) |
|---|---|---|---|---|---|---|---|---|---|
| F-009 | `PROJECTS` | Unused ProjectHub NewProjectModal | **REMOVE** | XS | L/L/L | Low | L/L | High | PKG-14 |
| F-025 | `DISTRIBUTION` | Direct Multi-Platform Social Publishing | **ADD** | L | M/H/M | High | M/L | Medium | PKG-24 |
| F-051 | `AVATAR` | Character Chat Sandbox | **KEEP** | S | M/L/L | Low | L/L | High | PKG-24 |
| F-054 | `SOUND` | Remote Audio Mastering Provider | **DEPRECATE** | XS | L/L/L | Low | L/L | High | PKG-12 |
| F-074 | `EXPORT` | AAF Export Support | **ADD** | L | M/M/M | High | L/L | Medium | PKG-24 |
| F-076 | `FX_ENGINE` | Photorealizer CoreML Mask Provider | **INVESTIGATE** | L | M/L/M | High | L/L | High | PKG-24 |
| F-090 | `GUIDE` | Live Build-Bundled Guide & Tutorial Hub | **KEEP** | XS | M/L/L | Low | L/L | High | — |
| F-091 | `CHANGELOG` | Live Release History Viewer | **KEEP** | XS | L/L/L | Low | L/L | High | — |
| F-094 | `DESIGN_SYSTEM` | Design System Viewer & Token Enforcement Tests | **IMPROVE** | XS | M/L/L | Low | L/L | High | PKG-20 |
| F-104 | `LEGACY_ROOT` | Unimported Root Copies (components/services/workspaces/hooks/utils) | **DEPRECATE** | XS | L/L/M | Low | L/L | High | PKG-14 |
| F-122 | `PREPROD_GAPS` | Production Budgeting, Call Sheets & Stripboard Scheduling | **ADD** | L | M/H/L | Medium | L/L | Medium | PKG-24 |
| F-133 | `SECURITY_ENT` | Cross-Platform Native OpenFX / Metal / Vulkan Host | **ADD** | XL | M/M/H | High | L/L | Medium | PKG-24 |
| F-135 | `PREPROD_GAPS` | Live-Action Script Breakdown, Stripboard & Prop/Costume Sheet | **EXPAND** | M | M/H/L | Medium | L/L | Medium | PKG-24 |
| F-137 | `COST_DATA` | Local SQLite Project Index & Asset Metadata DB | **ADD** | L | H/M/H | High | M/L | Medium | PKG-24 |
| F-139 | `AI_AGENTS` | Multi-Keyframes & 16-Keyframe Video Motion Control | **ADD** | L | M/H/M | Medium | L/L | Medium | PKG-24 |

## P4 Items (3)

| ID | Module | Capability | Action | Effort | U/B/T Impact | Complexity | Dep/Mig Risk | Confidence | Package(s) |
|---|---|---|---|---|---|---|---|---|---|
| F-127 | `INTERACTIVE` | Interactive / Branching Story Export | **ADD** | XL | L/M/L | High | L/L | Low | PKG-24 |
| F-128 | `SECURITY_ENT` | Enterprise RBAC, Audit Log & Encrypted Project Archive | **ADD** | XL | M/H/M | High | M/L | Medium | PKG-24 |
| F-129 | `PLUGIN_API` | Versioned Sandboxed Studio Plugin SDK | **ADD** | XL | M/H/M | High | M/L | Medium | PKG-24 |
