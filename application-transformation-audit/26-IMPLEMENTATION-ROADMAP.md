# 26 — Implementation Roadmap (Dependency-Aware, 7 Waves)

> Organized into **parallel-safe waves** and **sequential gates** derived directly from [`implementation-backlog.json`](implementation-backlog.json). No fabricated calendar dates — sequencing is strictly dependency-driven (note one *real external deadline*: fal deprecations **`2027-01-03`/`04`/`16`** from `src/services/modelLifecycle.ts`).

## 1. Visual Dependency Flow

```mermaid
flowchart LR
  subgraph W1["Wave 1 — P0 Urgent & Security (6 Parallel Tracks)"]
    P01["PKG-01\nAPP-1147 Series"]
    P02["PKG-02\nElectron IPC/SSRF"]
    P03["PKG-03\nRedaction/KeyVault"]
    P04["PKG-04\nAPI/Stripe/SDK"]
    P05["PKG-05\nData-Loss Fixes"]
    P06["PKG-06\nJan'27 Deprecations\nCost/OTIO/VR"]
  end
  subgraph W2["Wave 2 — P0/P1 Hardening (3 Tracks)"]
    P07["PKG-07\nSetClassic & World"]
    P08["PKG-08\nNodes & BulkQueue"]
    P09["PKG-09\nBlob & File Assets"]
  end
  subgraph W3["Wave 3 — Core Spine (3 Parallel Tracks)"]
    P10["PKG-10\nProvider Gateway"]
    P11["PKG-11\nPrompt Engine"]
    P12["PKG-12\nSpend Guard"]
  end
  subgraph W4["Wave 4 — Studio Redesign & Unification (6 Parallel Tracks)"]
    P13["PKG-13\nImage/Video\nWorkbenches"]
    P14["PKG-14\nHub/App/Team\nCleanup"]
    P15["PKG-15\nScript Platform"]
    P16["PKG-16\nclipOps & CompShell"]
    P17["PKG-17\nStudio IPC & MCP"]
    P18["PKG-18\nAssets/Dist/Shots"]
  end
  subgraph W5["Wave 5 — Release & Platform (3 Parallel Tracks)"]
    P19["PKG-19\nCI/Sign/Updater"]
    P20["PKG-20\nContext/Bus/Undo/K"]
    P21["PKG-21\nQueue/v3/QC"]
  end
  subgraph W6["Wave 6 — Spatial & Pro UX (2 Parallel Tracks)"]
    P22["PKG-22\nUnified 3D Stage"]
    P23["PKG-23\nDockable/AssetGraph/HDR"]
  end
  subgraph W7["Wave 7 — Enterprise Expansion"]
    P24["PKG-24\n10-Agent/SQLite/OFX/SDK"]
  end

  P03 --> P07
  P02 --> P08
  P05 --> P09
  P06 --> P10 & P11 & P12
  P09 & P10 & P11 & P12 --> P13
  P01 & P05 --> P14
  P10 & P11 --> P15
  P09 --> P16
  P12 --> P17
  P14 --> P18
  P02 & P04 --> P19
  P14 --> P20
  P10 & P13 --> P21
  P07 & P09 --> P22
  P20 & P21 --> P23
  P21 & P23 --> P24
```

## 2. Wave Breakdown & Exit Gates

| Wave | Goal | Parallel Tracks | Sequential Gate / Key Merge Conflicts to Coordinate | Exit Criteria |
|---|---|---|---|---|
| **Wave 1** | Stop bleeding: security holes, silent data loss, broken uncommitted code, **Jan 2027 fal shutdowns** | `PKG-01`, `PKG-02`, `PKG-03`, `PKG-04`, `PKG-05`, `PKG-06` *(disjoint file trees!)* | Minor `src/App.tsx` touch in `PKG-01` only; `electron/main.js` owned exclusively by `PKG-02` | Zero P0 security holes open; connectors persist; fal deprecations handled; `APP-1147` fixed; `usageCost` invariant passes; `AIAssistant` safe |
| **Wave 2** | Harden generators, nodes, 3D, World & asset/blob lifecycle | `PKG-07`, `PKG-08`, `PKG-09` | `PKG-07` after `PKG-03`; `PKG-08` after `PKG-02`; `PKG-09` after `PKG-05` (`projectService.ts` owned by `PKG-09`) | Zero Node port runtime throws; Blender injection gone; World iframe sandboxed; blob leaks closed; GLBs/Mixamo moved off JSON |
| **Wave 3** | Build the 3 load-bearing spines (AI, Prompt, Cost) | `PKG-10`, `PKG-11`, `PKG-12` | Shared `modelCapabilityRegistry.ts` contract frozen after `PKG-06` | All 24 providers on `providerFetch` + `classifyFailure`; `compilePrompt` v2 live; creative-preserving policy engine; persistent canonical `spendGuard` |
| **Wave 4** | Transform user-facing studios & remove major duplication | `PKG-13`, `PKG-14`, `PKG-15`, `PKG-16`, `PKG-17`, `PKG-18` | `PKG-13` waits for Wave 3 + `PKG-09`; coordinate `src/App.tsx` changes in `PKG-14` only | 4-zone Image/Video workbenches live w/ IDB history; Hub stripped of 4,100L dup imports; `ScriptFlow`/`Auteur`/`ScriptGen` synced; `clipOps` unified; Natron dupes retired; 100% MCP parity |
| **Wave 5** | Enterprise release, reliability & shared core bus | `PKG-19`, `PKG-20`, `PKG-21` | `PKG-19` after `PKG-02`/`04`; `PKG-20` after `PKG-14`; `PKG-21` after `PKG-10`/`13` | `NODE_ENV=production`, Win signing, auto-updater, CI covers `api/`/`server/`/`packages/`; `ProjectContext` + EventBus + `Ctrl+K` + Durable Job Queue + QC Gate |
| **Wave 6** | Spatial unification & studio-class finishing UX | `PKG-22`, `PKG-23` | `PKG-22` after `PKG-07`/`09`; `PKG-23` after `PKG-20`/`21` | Single `CameraPose` across Set Pro/Map/Previs/Choreography; UUID Asset Graph; dockable workspaces; ACEScg HDR EXR path; `axe-core` AA green |
| **Wave 7** | Category-defining AI-native studio expansion | `PKG-24` (split into sub-PRs per feature) | After `PKG-21`/`23` foundations | 10-role Multi-Agent Supervisor, SQLite FTS5 index, budgeting/stripboard/call sheets, 16-keyframe video, Win/Linux OFX, AAF export, direct social publishing, RBAC/audit, Plugin SDK |

## 3. Immediate First 5 Actions (Do Before Anything Else)

1. **`PKG-06` (Time-critical before `2027-01-03`):** Update `modelLifecycle.ts` & migrate/warn `fal-ai/creatify/aurora`, `fal-ai/wan-*`, `fal-ai/topaz/upscale/*`; fix `APP-913` / `APP-915` & `usageCost.ts:132`.
2. **`PKG-01` (Uncommitted dirty tree):** Fix `SeasonRunStep.tsx:133,138` & `SeriesBuilder.tsx:169` before committing `APP-1147`.
3. **`PKG-04` (Live cloud exposure):** Disable/remove `api/auth/login.js` demo stub and lock down `api/byok/proxy.js`, `api/stripe/*.ts`, `api/usage/record.js`, and Embed SDK `postMessage`.
4. **`PKG-02` + `PKG-03` (Desktop security):** Fix `local-ai-utils.js:32`, `localModels:*`, `ofx:bake`, `secure-network-proxy.js`, `redactSecrets` unification, and `hfToken` migration.
5. **`PKG-05` (Silent user data loss):** Fix `Moodboard` connectors + legacy migration, `Plugins` SHA-256, `SwapTab` URL revoke, and `AIAssistant` `while(true)` / `onScroll`.

*(Per `CLAUDE.md`, update `tracker/APP.md` / `tracker/SCRIPT_GENERATOR.md` / `tracker/OWNER_TODO.md` and run `npm run tasks` as each package lands.)*
