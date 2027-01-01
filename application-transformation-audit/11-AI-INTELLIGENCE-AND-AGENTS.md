# 11 — AI Intelligence & Multi-Agent Architecture

## 1. Current AI Intelligence & Agent Landscape (Verified)

| Surface | Implementation | Current Strengths | Verified Gaps / Bugs |
|---|---|---|---|
| **AI Assistant Copilot** | `src/components/AIAssistant.tsx` (1,333L), `LiveConversation.tsx` (161L), `assistantBackends.ts`, `assistantConversations.ts` | Supports cloud + local agent backends; tool execution inside editor; voice conversation UI | **`while (true)` unbounded tool loop** (`L701`); **`onScroll` writes entire store + base64 images to `localStorage`** (`L1185`); `!apiKeyReady` instead of `!geminiKeyReady` (`L665`); local-agent silently drops attached image (`L656`); stale `agentSessionIds` closure (`L395,417`); deprecated `ScriptProcessorNode` (`LiveConversation:27`); dead `'maps'` mode. |
| **Studio Agent Task Strip** | `studioAgentTaskService.ts` (198L), `studioAutomationService.ts` (533L) | Resumable step queue (`write_script → concepts → director → storyboard → video`) with `safe_auto` / `approval_required` policies | Single linear pipeline template; no dynamic re-planning on failure; no parallel independent step execution; no cost envelope preview. |
| **Autonomous Multi-Project & Season Runners** | `autonomousProject.ts`, `src/series/SeasonRunStep.tsx`, `autonomousWait.ts` | Unattended multi-project & multi-episode filming with pause/hold/skip/resume | Uncommitted **APP-1147** `held()` missing `paths` filter (`SeasonRunStep:133`) & `stop()` missing `autonomous.stop()` (`L138`); 6h polling loops; `wordRulesGate` throws abort on empty-replacement words in unattended mode. |
| **External Local CLI Agents (ACP)** | `electron/local-agents.js` (529L), `agent-safety.js`, `agent-binary.js`, `agentRegistry.ts` | Supports Claude Code, Codex CLI, Gemini CLI via ACP with permission logging & symlink-resolved roots | `setPolicy('allow')` has **no native confirm dialog**; `noteProjectFolder` trusts unvalidated path; 6 of 9 `agentRegistry.ts` entries are unverified (`builtIn: false`). |
| **MCP Studio Tool Server** | `electron/studio-mcp-server.js` (639L), 59 modules in `src/mcp/modules/` (~607 tools, 71 paid) | Outstanding operability! Non-blocking `paidApproval.ts`, `useLivePage`, `timingSafeEqual` loopback auth | `resolveFileArgs` skips `sensitive-paths.js` (`L91-106`); `labelForClient` bug (`L427`); `REEL_MAKER`, `PROMO_TEMPLATES`, `EXPLAINER_VIDEOS`, and 3 `ANALYSIS` tabs have **0 MCP tools**; `review_get_annotation_image` broken by `shortenDataUrls`; 4 modules untested. |
| **Project Agent Tools** | `src/services/projectAgentTools.ts` (2,788L) | 63 structured `project_*` tools | Monolith; 0 direct `spendGuard`, `AbortController`, or `withUsageTag` calls inside file. |
| **AI Director & Continuity** | `creativeDnaService.ts`, `DirectorPhase.tsx`, `geminiEmbeddingService.ts` (1,278L), `visionReview*.ts` | 4-level Creative DNA cascade; multimodal continuity embeddings; filmed clip review | `geminiEmbeddingService` has 0 retry/abort/timeout; `visionReviewProviders` blindly retries exhausted 429s; Vision Review disconnected from `ReviewWorkspace` change requests; AI Director mutations in Classic Set Design bypass undo/redo. |

## 2. Target Multi-Agent Studio Architecture (`F-121`)

Replace ad-hoc single-assistant loops with a **Supervisor-Routed Specialist Agent Team** running on top of the existing **MCP Tool Layer**, **Durable Job Queue**, **Project Context**, and **Paid Approval Gate**:

```mermaid
flowchart TB
  User["Filmmaker / Operator"] --> Sup["AI Executive Producer (Supervisor / Intent Router)"]
  Sup --> CP["Human Approval & Budget Checkpoints (paidApproval + wordPolicy + creativeDiff)"]
  Sup --> Bus["Shared Agent Memory (ProjectContext + AssetGraph + CreativeDNA + ContinuityIndex)"]

  subgraph Crew["10 Specialist Agents (Scoped Tool Grants)"]
    A1["AI Scriptwriter"]
    A2["AI Director"]
    A3["AI Cinematographer"]
    A4["AI Storyboard Artist"]
    A5["AI Production Designer"]
    A6["AI Continuity Supervisor"]
    A7["AI Video Editor"]
    A8["AI Sound Designer"]
    A9["AI Quality Reviewer"]
    A10["AI Production Manager"]
  end

  Sup --> Crew
  Crew --> Bus
  Crew --> MCP["Unified Scoped MCP / Tool Bus (Dry-Run + Spend Estimate + Abort)"]
  MCP --> JQ["Durable Job Queue & Provider Gateway"]
```

### Specialist Role Contracts (Grounded in Existing Repo Capabilities)

| Specialist Agent | Primary Scoped Tools (Existing + New) | Key Output Artifacts | Mandatory Checkpoint |
|---|---|---|---|
| **1. AI Scriptwriter** | `script_gen_*`, `auteur_script_*`, `script_flow_*`, `research` notes | Script revisions, dialogue, beat sheets, scene breakdowns | Diff approval before overwriting `storyBible.script` |
| **2. AI Director** | `project_*` Director pass, `CreativeDNA`, `character_chat_*` | Director's treatment, emotional arc, persona overrides, shot priority | Treatment approval before batch storyboard |
| **3. AI Cinematographer** | `scene_map_*`, `scene_lighting_*`, `choreography_*`, `knowledge` rules | Shot sizes, lenses, camera moves, lighting ratios, 180° warnings | Visual plan sign-off |
| **4. AI Storyboard Artist** | `image_gen_*`, `storyboard_*`, `previs_*`, `promptCompiler` | Key frames, animatic boards, multi-angle variants, contact sheets | Pre-spend batch cost + prompt diff |
| **5. AI Production Designer** | `setdesign_*`, `world_*`, `moodboard`, `brand`, `design_*` | Character sheets, outfits, prop/env packs, 3D sets, moodboards | Asset lock before filming |
| **6. AI Continuity Supervisor** | `geminiEmbeddingService`, `visionReview*`, `shotIdentity`, `characterLocks` | Drift scores (wardrobe/face/lighting/eyeline), auto-drafted fix prompts | Flags shots; never auto-regenerates paid clips without approval |
| **7. AI Video Editor** | `edit_*`, `cut_*`, `timeline_*`, `transcript_edit_*`, `moment_edit_*`, `multicam_*` | Rough cut plan, pacing notes, B-roll placements, captions | Previewable timeline patch + grouped undo |
| **8. AI Sound Designer** | `voice_*`, `sound_*`, `music_video_*`, loudness analyzer | Voice cast plan, SFX cue sheet, music bed, ducking/mastering chain | Voice cloning consent + spend gate |
| **9. AI Quality Reviewer** | `export-guard`, `deliveryFindings`, `voiceQc`, `analysis_*`, `review_*` | Pre-delivery QC dossier, black/freeze/loudness/lip-sync findings | Blocks ship on critical defect unless explicitly overridden |
| **10. AI Production Manager** | `jobQueue`, `spendGuard`, `usageLedger`, `distribution`, `bulk_queue_*` | Execution DAG, ETA & cost forecast, provider fallback plan, release schedule | Budget cap + batch start approval |

## 3. Guardrails & Memory Design (Enterprise Reliability)

1. **Bounded Execution**: Every agent loop enforces `maxSteps`, wall-clock deadline, per-run token/cost ceiling (`spendGuard`), and instant `AbortSignal` propagation to `providerFetch`.
2. **Scoped Least-Privilege Tooling**: Each specialist receives *only* its domain tool slice (e.g., AI Quality Reviewer is read-only + `create_draft_request`, zero destructive delete tools).
3. **3-Tier Shared Memory** (replacing monolithic `localStorage` threads):
   - *Working Memory:* Active task DAG, current step checkpoints, transient tool outputs (persisted in Job Queue).
   - *Project Memory:* `storyBible`, `CreativeDNA`, locked identities, approved decisions, review history (`project.json` + Asset Graph).
   - *Semantic Index:* Local full-text + optional multimodal embeddings referencing Asset UUIDs (never duplicating raw base64 images inside chat history!).
4. **Deterministic Replay & Explainability**: Every agent decision logs `{ agentRole, inputsHash, promptVersionId, toolCall, costUsd, approvalBy, timestamp }` to a structured local audit trail (redacted via shared redactor).
5. **Intelligent Error Recovery**: On transient 429/503/timeout, retry with jittered backoff; on provider deprecation/outage (e.g. `APP-913` 404), propose an equivalent route from `ModelCapabilityRegistry` *with cost delta* instead of failing silently or switching silently.

## 4. Immediate Pre-Requisites Before Multi-Agent Rollout

1. Fix `AIAssistant.tsx` (`while (true)`, `onScroll` localStorage write, `!geminiKeyReady`, attachments → IDB, `AudioWorkletNode`) — **P0**.
2. Close MCP parity gaps (`REEL_MAKER`, `PROMO_TEMPLATES`, `EXPLAINER_VIDEOS`, 3 `ANALYSIS` tabs, `errorLog` read tool) + fix `review_get_annotation_image` vs `shortenDataUrls` — **P1**.
3. Fix `electron/studio-mcp-server.js` (`resolveFileArgs` path guard, `labelForClient` bug) and `electron/local-agents.js` (`setPolicy('allow')` confirm dialog) — **P0**.
4. Split `src/services/projectAgentTools.ts` (2,788L) by domain and wire `spendGuard` + `AbortSignal` + `withUsageTag` — **P1**.
