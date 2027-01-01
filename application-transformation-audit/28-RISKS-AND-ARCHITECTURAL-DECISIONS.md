# 28 — Risks & Architectural Decision Records (ADRs)

## 1. Key Transformation Risks & Mitigations

| Risk ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| **R-01** | **Imminent fal API breakage (`2027-01-03`/`04`/`16`)** silently breaks Avatar/Video/Upscale users | **High** | **High** | Execute `PKG-06` immediately; add deprecation alerts into `modelLifecycle.ts` & Activity Inbox. |
| **R-02** | **Concurrent session merge conflicts** (`src/App.tsx`, `src/series/*`, `tracker/*`, `tasks.md` actively edited) | **High** | Medium | Follow `CLAUDE.md`: check `git status` before every PR, isolate Wave 1 packages to disjoint directories, never touch uncommitted `APP-1147` files concurrently. |
| **R-03** | **Live Vercel `api/` deployment exploited** while treated as "dead" docs | **High** | **Critical** | Verify Vercel deployment immediately (`PKG-04`); remove demo stubs and patch SSRF/Stripe/usage race before public marketing push. |
| **R-04** | **Regression across 983 tests during monolith extraction** (`App.tsx`, `ProjectHub`, `ImageGen`, `VideoGen`, `geminiService`) | Medium | High | Strangler pattern: keep compatibility shims & contract tests green at every small PR; never big-bang rewrite. |
| **R-05** | **Data loss during `project.json` v2 → v3 migration** (extracting GLBs/Mixamo/moodboard) | Medium | **Critical** | Mandatory pre-migration backup (`history/project-pre-v3.json`), idempotent step IDs, abort record migration on write error, round-trip fixture tests. |
| **R-06** | **Upstream merge divergence** (`docs/UPSTREAM_DIVERGENCE.md`) overwrites fork security guards | Medium | **Critical** | Keep fork security tests mandatory in CI; never copy whole files from upstream for guarded modules; port ideas by hand. |
| **R-07** | **Over-consolidation damages distinct pro workflows** (merging Voice into Sound, Cut into Edit, Design into Photo) | Low | High | Enforce explicit **Keep-Independent List** (`feature-consolidation-map.json`): share engines/data, preserve tailored UX surfaces. |
| **R-08** | **Unverified provider adapters (`APP-459`: 218/226 models)** fail for real users with keys | **High** | High | Build opt-in Live Verification Harness (`F-136`) with clear `verification` badges in picker (`Live verified` vs `Unverified`). |
| **R-09** | **Scope creep on Wave 7** (SQLite, Multi-Agent, Win/Linux OFX, Plugin SDK) delays P0/P1 fixes | Medium | Medium | Hard wave gating: Waves 1–3 complete before Wave 4+; Wave 7 sub-packages ship strictly independently. |
| **R-10** | **Plaintext/unencrypted fallback on Linux without keyring** + `electron-builder` advisories (`L-38`) | Medium | Medium | Display honest security banner when `safeStorage.available()` is false; triage & bump `electron-builder` safely. |

## 2. Architectural Decision Records (ADRs)

### ADR-001: Keep Local-First Desktop + Optional Cloud (Do NOT Go Cloud-Only)
- **Context:** Users choose this editor for GPL-3.0 ownership, BYOK pricing, offline local AI (Ollama/ComfyUI/Whisper/Kokoro), and self-contained project folders.
- **Decision:** Keep portable `<project>/project.json` v3 + `assets/` as canonical single-project truth; add SQLite FTS5 as a *rebuildable* local index; treat Supabase cloud/portal as strictly optional sync & managed-billing tier.
- **Consequences:** Works 100% offline; team sync maps cleanly onto UUID entities; requires hardening `api/` & `server/byok/`.

### ADR-002: Strangler Modularization Instead of Ground-Up Rewrite
- **Context:** 983 tests, 59 MCP modules, and deep domain craft (`Voice`, `Sound Pro`, `Set Pro`, `ScriptGen`, `FX`) represent huge verified investment.
- **Decision:** Extract typed shared cores incrementally (`providerGateway`, `promptEngine`, `clipOps`, `interchangeCore`, `stage3d`, `projectContext`) behind existing interfaces and peel slices from monoliths PR-by-PR.
- **Consequences:** Zero feature freeze; continuous shippability; slower peak cleanliness than a rewrite but far lower risk.

### ADR-003: Single `AI Provider Gateway` + Immutable `ModelCapabilityRegistry`
- **Context:** 24 adapters drift on retries, aborts, BYOK proxy, and usage; `defineModelCatalog` mutates a `readonly` array at import time; `Auto` bypasses billing checks.
- **Decision:** Freeze declarative model manifests at build/init; resolve `Auto` → exact `modelId` *before* preflight/billing/shaping/execution; route all 24 adapters through one transport wrapper.
- **Consequences:** Slight adapter refactor effort (`PKG-10`), eliminates entire classes of billing, cancel, and drift bugs.

### ADR-004: Tiered Creative-Preserving Prompt Policy (Reject Aggressive Auto-Sanitization)
- **Context:** `wordRules.ts` converts `"injured child"` → `"resting child"` and `promptModeration.ts` deletes whole sentences, breaking dramatic storytelling and aborting unattended runs.
- **Decision:** Merge both into 3 explicit tiers: (1) narrow non-negotiable safety/consent hard-block, (2) optional non-destructive provider phrasing advisor, (3) opt-in user/brand dictionary (default OFF).
- **Consequences:** Preserves filmmaker creative authority and narrative fidelity while maintaining clear safety/consent compliance.

### ADR-005: Separate `api/` & `server/byok/` Hardening vs. Decoupling
- **Context:** Root `api/` is live-wired into `src/` and auto-deployed by Vercel, despite `docs/LEGACY_ROOT_FOLDERS.md` claiming otherwise.
- **Decision:** Either immediately harden `api/` + `server/byok/` (HKDF, SSRF/redirect guards, atomic Postgres RPC, remove demo stubs) **or** move hosted backend into a dedicated repo/deployment disabled from desktop OSS PRs. Keep `LEGACY_ROOT_FOLDERS.md` strictly accurate either way.
- **Consequences:** Eliminates accidental deployment of demo auth & billing races in the desktop repository.

### ADR-006: Unify 3D Scene Data Contract — Keep Distinct Spatial Authoring Modes
- **Context:** `Set Pro`, `Shot Designer`, `Previs`, and `Choreography` solve genuinely different creative jobs (PBR staging vs 2D blocking/photometry vs automated animatic vs text DSL), yet share 0 coordinate/camera contracts today.
- **Decision:** Standardize ONE `CameraPose`/Y-up/`-Z`/animation/GLB schema in `src/stage3d/` while preserving all 4 distinct UX views (retiring only legacy `Set Classic` & legacy pixel `SceneMap`).
- **Consequences:** Seamless round-trips without forcing a screenwriter or DP into full 3D outliner complexity.

### ADR-007: Promote SQLite FTS5 Index (`F-137`) to Replace `localStorage` & Multi-IDB Sprawl
- **Context:** 5 fragmented persistence tiers misuse `localStorage` for megabytes of chat/history/LUTs/project scenes and lack fast cross-project search or >8 recent projects.
- **Decision:** Adopt SQLite (WAL + FTS5) in Electron main (with unified IDB shim on web build) for cross-project metadata, Asset Graph, Durable Job Queue, Generation History, Prompt Versions, Spend Ledger, and Error/Audit logs. Keep `localStorage` strictly `<100 KB` for lightweight UI prefs.
- **Consequences:** Eliminates quota crashes, unlocks 1,000+ projects & instant `Ctrl+K` search, and adds a single native dependency (`better-sqlite3` or built-in `node:sqlite` in Node 24/Electron check required before selection!).

### ADR-008: Keep All 7 Intentional Workflow Splits Independent
- **Context:** Audit brief warns not to merge modules solely because they look similar.
- **Decision:** Keep `VOICE`/`SOUND`, `REVIEW`/`REQUESTS`, `DESIGN`/`PHOTO`, `EDIT`/`TRIM`, `SERIES`/`PROJECT`, `WORLD_GEN`/`SET_DESIGN`, and `CHOREOGRAPHY`/`PREVIS`/`SET_DESIGN` UX modes independent while sharing underlying core engines & data contracts.
