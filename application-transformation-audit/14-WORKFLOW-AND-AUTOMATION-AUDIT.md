# 14 — End-to-End Workflow & Automation Audit

> Traces **all 15 end-to-end production workflows**, marking exact handoff breaks, duplicate data entry, dead-ends, and automation opportunities.

## 1. End-to-End Lifecycle Audit Table

| # | Workflow Trace | Current Continuity | Verified Breakpoints & Manual Workarounds | Target Automated Flow |
|---|---|---|---|---|
| 1 | **Idea → Research → Script** | ◐ Partial | `TopicsWorkspace` auto-spends on mount; `NotebookLM` chat is ephemeral & can't push directly to `researchSources`; `ScriptFlow` uses global `localStorage` & ignores `pipelineTextService`; 4 separate script tools exist. | Topic/Research Dossier → one-click **Seed Script** → choice of Wizard / Quick / Auteur editor sharing one `ProjectScriptDocument`. |
| 2 | **Script → Scene Breakdown** | ● Good | `ScriptGen` & `ProjectHub` break down well, but `SceneWall` standalone guards are dead, `ScriptFlow` collides `sceneNumber` on append, and `GEN-056` parity tests fail on `main`. | Auto-extract cast/props/locations/costumes/VFX tags + stripboard sheets on save, syncing `SceneWall` & `Storyboard`. |
| 3 | **Scene → Shot Design** | ◐ Partial | `ShotDesigner` / `SetPro` / `Previs` / `Choreography` use **5 incompatible coordinate/camera models**; `Previs` can't load `SetDesign` rooms; `SetClassic` bypasses undo/redo. | Open scene on Unified 3D Stage → block actors/lights/cameras once → emit canonical `CameraPose` + depth/lineart guides to Shot. |
| 4 | **Shot → Storyboard** | ● Strong | `StoryboardPhase` strong, **but** `ShotManager` owns `archived*` takes & notes invisibly; `shotIdentity` misses `visualStyle`/`aspectRatio`/`worldLook`/ref edits; `wordRulesGate` aborts unattended shots on empty-replacement rows. | One Shot Card component displaying takes/archives/notes, full staleness badges, and tier-aware policy review. |
| 5 | **Storyboard → Image Gen** | ◐ Partial | Clicking into `IMAGE_GEN` loses structured raw prompt history separation; `Auto` double-shapes & bypasses billing; `@Name` tags left in text; `handleReuse` compounds modifiers; `localStorage` stores dead `blob:` URLs. | Pre-compiled shot context loads cleanly into 4-zone Image Workbench → Take compare strip → one-click **Approve as Shot Still**. |
| 6 | **Image → Video Gen** | ◐ Partial | `Animate` (`App.tsx:5623`) passes URL **but drops prompt & stays on text-only model**! `VideoGen` hides ref controls under `Auto`, eagerly encodes MP4s, `grok-video` drops local files, `Veo` discards extra element images. | `Animate` transfers `assetId` + `prompt` + `cameraMove` + `CreativeDNA`, auto-switches to compatible I2V engine, runs preflight compatibility check. |
| 7 | **Video → Timeline** | ● Good | `ReelMaker`, `Promo` template mode, and `Explainer` lack `onAddToTimeline` (unlike AdStudio/Motion/Clipping/B-roll/MusicVideo); `ShotManager` downloads files via blocked multi-`<a download>` loop. | Consistent **Send to Timeline** (at playhead or target scene slot) across every generator & Studio Tool + desktop folder export. |
| 8 | **Timeline → Post-Production** | ● Strong | 3 divergent `editOps.ts` cause split/transition/keyframe drift; `Upscale` preview-only sharpen/grain for video & 4K cap; `Photo` allocates 1.6 GB RAM; `Natron` duplicated; `Ctrl+K` collides with split. | Unified `clipOps.ts`, background GPU/worker finishing, single `CompShell`, non-blocking `playbackCache`. |
| 9 | **Post-Production → Export** | ◐ Partial | `openTimelineIOExport` & `vfxHandoffManifest` **ignore `clip.disabled`** & truncate NTSC rates; OTIO import ignores `speed`; `vfxScriptExport` newline injection; classic `renderTimeline` skips `exportGuard`; no AAF; `reel-ipc` leaks `.rendering.mp4`. | Single `interchangeCore.ts` + mandatory `exportGuard` + unified Pre-Delivery QC Gate + direct social publishing connectors. |
| 10 | **Series → Episode → Scene → Shot** | ◐ Broken (uncommitted) | **APP-1147 bugs**: `SeasonRunStep:133` calls `held()` without `paths`; `stop()` (`L138`) skips `autonomous.stop()` while running; `SeriesBuilder:169` reads stale `storyBible`. | Fix `APP-1147` + shared Universe Entity UUIDs propagating cast/outfit/age updates across seasons cleanly. |
| 11 | **Character Creation → Consistency** | ● Strong | `OUTFIT` orphaned; `Avatar` main tab skips likeness consent; `SwapTab:63` revokes shared Media Bin blob URL; `VideoGen` & `ImageGen` differ on `@Name` / element handling. | Single **Character Identity System** (turnarounds + outfits + ages + locks + locked voice + likeness consent) enforced across all generators. |
| 12 | **Asset Creation → Reuse Across Projects** | ◐ Partial | `AssetLibrary` duplicates `useLibraryAssets`, has no-op `recent` sort, no project filter, no "Send to Moodboard", no UUID lineage; `Distribution` capped at **8** recent projects; `.glb`/`.spz` mistyped as `'image'`. | SQLite-backed **Central Asset Graph** (`F-120`) tracking UUID, provenance, license, tags, and cross-project references instantly. |
| 13 | **Prompt → Compilation → Generation** | ◐ Fragmented | **104 builders**; `compilePrompt` has 1 caller; double-shaping under Auto; 2 restrictive word-rule engines alter dramatic intent; no prompt diff or version lineage. | 7-stage `PromptEngine` with Plain/Structured/Blueprint/Auteur/Hybrid modes, model-first resolution, diff preview, and immutable versions. |
| 14 | **Generation → Eval → Revision → Approval** | ◐ Siloed | `VisionReview` (ProjectHub), `EvalView` (Auteur), `MatchReportPanel` (CueTimeline), `AnalysisWorkspace`, and `ReviewWorkspace` are **5 disconnected islands**; `ReviewData` carries unrendered legacy fields; `review_get_annotation_image` broken by `shortenDataUrls`. | Unified **Review & QC Loop**: automated checks post draft findings → side-by-side compare → Director markup → Artist task / one-click **Retake** → approval lock. |
| 15 | **User Request → AI Agent → Automated Workflow** | ◐ Partial | `AIAssistant` unbounded `while(true)` + `onScroll` localStorage stall; 3 Studio Tools lack MCP (`REEL`, `PROMO`, `EXPLAINER`); `projectAgentTools` skips `spendGuard`/abort; `local-agents` `setPolicy('allow')` has no confirm. | Supervisor routes scoped 10-agent crew over Durable Job Queue + MCP + typed checkpoints + budget cap + instant cancel. |

## 2. Biggest Friction Hotspots (Top 6 Time-Wasters Eliminated)

1. **Duplicate Data Entry Across Script Tools** (`ScriptGen` ↔ `ScriptFlow` ↔ `Auteur` ↔ `ProjectHub`) — solved by `CON-11`.
2. **Broken `Animate` Handoff** (still → video drops prompt and ignores text-only model mismatch) — solved in `PKG-13`.
3. **Re-building Scene Context Across 3D Tools** (`SetDesign` ↔ `SceneMap` ↔ `Previs` ↔ `Choreography`) — solved by `PKG-22`.
4. **Silent Disappearing Moodboard Images & Connectors** (`ScriptPhase` ↔ `MoodboardWorkspace` ↔ save/load) — solved in `PKG-05`.
5. **Re-entering API Settings & Model Choices Across 5 Catalogs** (Auto, `appWidePreferredProvider` 8 keys, `ScriptFlow` hardcoded Gemini, `CampaignPanel` hardcoded Gemini, `WorldbuildingPhase` hardcoded Gemini) — solved by `PKG-10`.
6. **Uncancelable Phantom Spending** (`Stop waiting` doesn't abort HTTP; `TopicsWorkspace` auto-spends on mount; `Auto` bypasses billing check; `Auteur`/`CueTimeline` record spend before response) — solved in `PKG-05`, `PKG-06`, `PKG-10`, `PKG-12`.

## 3. Target Interconnected Studio Flow

```mermaid
flowchart LR
  Idea["Idea / Research / Topics"] --> Script["Unified Script Studio\n(Wizard / Quick / Auteur)"]
  Script --> World["Universe, Lore & Character Identity\n(UUIDs + Locks + Voices + Consent)"]
  World --> Stage["Unified 3D Stage & Storyboard\n(Set Pro + Camera/Light + Previs + DSL)"]
  Stage --> Gen["4-Zone Image/Video/Audio Workbenches\n(PromptEngine + ProviderGateway + Queue)"]
  Gen --> QC["Continuity & Quality Gate\n(Vision + Audio QC + Human Review)"]
  QC -->|"Targeted Retake"| Gen
  QC --> Post["Unified Timeline, Comp, Color & Sound\n(clipOps + CompShell + ACEScg + DAW)"]
  Post --> Ship["Delivery Check, Interchange & Distribution\n(FCPXML/OTIO/AAF/Social + Project Index)"]
  Ship -.->|"Asset UUIDs & Provenance"| Lib["Central Asset & Knowledge Graph"]
  Lib -.-> World
  Lib -.-> Stage
  Lib -.-> Gen
```
