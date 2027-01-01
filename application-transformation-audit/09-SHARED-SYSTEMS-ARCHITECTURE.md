# 09 — Shared Systems Architecture

> Evaluates every candidate shared system against **existing repository implementations** first, then defines ownership, interfaces, data model, consumers, and migration strategy.

## 1. Shared Systems Assessment Matrix

| Shared System | Current State in Repo | Existing Anchor(s) | Decision | Priority |
|---|---|---|---|---|
| **Project Context System** | Partial / monolithic in `App.tsx` (11,068L, 45 props into Hub) | `App.tsx`, `projectService.ts` | **CENTRALIZE** (`src/core/projectContext.ts`) | P1 |
| **Creative Context System** | Strong base (`CreativeDNA` 4-level cascade) | `src/services/creativeDnaService.ts` | **EXPAND** to all generators, Color & Sound | P2 |
| **AI Memory System** | Partial (embeddings, vision history, ephemeral assistant threads) | `geminiEmbeddingService.ts`, `visionReviewHistory.ts`, `assistantConversations.ts` | **CENTRALIZE** with provider-agnostic store | P1 |
| **Character Identity System** | Strong inside ProjectHub (`ConceptPhase` + `characterLocks` + `characterVoice`) | `ConceptPhase.tsx`, `characterSheetPrompts.ts`, `characterVoice.ts`, `OUTFIT` (dead) | **CENTRALIZE** (`CharacterIdentity` UUID) | P1 |
| **Series Universe System** | Strong standalone (`src/series/`, 129 files) | `src/series/*`, `worldbuildingTypes.ts` | **EXPAND** lore IDs & bridge to Hub | P1 |
| **Continuity Engine** | Fragmented (`shotIdentity`, `shotContextComposer`, `visionReview`, `CreativeDNA`) | `shotIdentity.ts`, `visionReview.ts`, `geminiEmbeddingService.ts` | **CENTRALIZE** full staleness graph | P1 |
| **Asset Management System** | Fragmented (`useLibraryAssets`, dup `AssetLibrary`, `mediaStore`, `assetPacks`) | `src/hooks/useLibraryAssets.ts`, `projectService.ts` | **CENTRALIZE** (`AssetRecord` UUID + disk store) | P1 |
| **Reference Management System** | Partial (`ReferenceTray`, `shotContextComposer`, `referenceApproval`) | `imageGen/ReferenceTray.tsx`, `referenceLinks.ts` | **CENTRALIZE** ordered pin/role contract | P1 |
| **Knowledge Graph** | Split (`src/knowledge/registry.ts` presets vs `KnowledgeGraphPanel.tsx` research SVG) | `src/knowledge/registry.ts`, `KnowledgeGraphPanel.tsx` | **SEPARATE clearly + ADD** Entity Graph | P2 |
| **Prompt Intelligence & Compiler** | Fragmented (104 builders; `compilePrompt` has 1 caller) | `src/services/promptCompiler.ts`, `modelPromptGuides.ts`, `promptStyle.ts` | **CENTRALIZE** (`compilePrompt` v2 + versions) | P1 |
| **AI Provider Gateway** | Fragmented (24 adapters, 7/24 `providerFetch`, 0/24 `providerFailure`) | `providerFailure.ts`, `byokProxyClient.ts`, `pipelineTextService.ts` | **CENTRALIZE** (`executeProviderRequest`) | **P0** |
| **Model Capability Registry** | Exists but mutates `readonly` export; 3-provider lifecycle | `modelCapabilityRegistry.ts`, `modelProviderRegistry.ts`, `modelLifecycle.ts` | **IMPROVE** (immutable + full lifecycle) | **P0** |
| **AI Agent Orchestration Engine** | Partial (`StudioAgent`, `AIAssistant`, `local-agents.js`, 59 MCP modules) | `studioAgentTaskService.ts`, `src/mcp/`, `electron/local-agents.js` | **EXPAND** to 10 specialist roles w/ checkpoints | P2 |
| **Workflow Engine** | Partial (`NodeWorkspace`, `AutonomousProject`, `SeasonRun`, `BulkQueue`) | `nodeRunPolicy.ts`, `autonomousProject.ts`, `seasonRun.ts` | **CENTRALIZE** DAG/step runner | P1 |
| **Job Queue System** | Fragmented (`taskCenter` 50-cap, `nodeJobQueue`, `bulkQueueRunner`) | `taskCenter.ts`, `nodeJobQueue.ts`, `bulkQueueRunner.ts` | **CENTRALIZE** durable IDB/disk queue | P1 |
| **Generation History System** | Broken/missing (`ImageGen` 20-cap localStorage blobs; `VideoGen` none) | `ImageGenerationWorkspace.tsx:1542`, `worldHistory.ts` | **CENTRALIZE** IDB/project history w/ provenance | P1 |
| **Version Control System** | Partial (`project-history.js` snapshots, `scriptRevisions`, `Auteur` snapshots) | `electron/project-history.js`, `projectSchema.ts` | **EXPAND** entity-level revisions & diff | P2 |
| **Preset & Template System** | Scattered (`cinematicPresets`, `designTemplates`, `captionStyles`, `scriptgen/library`, `promo/templates`) | `src/data/*Presets.ts`, `src/knowledge/registry.ts` | **CENTRALIZE** uniform `Preset<T>` envelope | P2 |
| **Metadata System** | Partial (`MediaProvenance`, `AiChangeRecord`, `StockSourceRecord`, `musicInfo`) | `src/types.ts` | **EXPAND** unified XMP/provenance/license schema | P2 |
| **Quality Assessment Engine** | Split (`export-guard`, `deliveryFindings`, `visionClipReview`, `voiceQc`, `analysisTools`) | `export-guard.js`, `visionClipReview.ts`, `voiceQc.ts`, `deliveryFindings.ts` | **CENTRALIZE** Pre-Delivery QC Gate | P2 |
| **Search Engine** | Fragmented (`ShotManager` Ctrl+Shift+F, `commandPalette`, local filters) | `shotManagerSearch.ts`, `commandPalette.ts` | **ADD** local inverted/semantic index | P2 |
| **Notification & Event System** | Split (toast, `taskCenter`, `errorLog`, ad-hoc `window` events) | `taskCenter.ts`, `errorLog.ts`, `liveCommands.ts` | **CENTRALIZE** typed `StudioEventBus` + Inbox | P2 |
| **Error & Redaction System** | Duplicated (4 `redactSecrets`, 429 silent catches) | `electron/redactSecrets.js`, `src/services/errorLog.ts` | **CENTRALIZE** shared redactor + structured errors | **P0** |
| **Permission & Consent System** | Partial (`VoiceConsentCard`, `LikenessConsentCard`, `paidApproval`, Supabase RLS) | `characterVoice.ts`, `paidApproval.ts`, `local-agents.js` | **EXPAND** uniform consent + RBAC policy | **P0**/P4 |
| **Configuration System** | Split (33+ `localStorage` keys, `hubPrefs`, `aiProviderDefaults`, `uiModes`) | `aiProviderDefaults.ts`, `uiModes.ts`, `singleSidebarModel.ts` | **CENTRALIZE** typed `SettingsStore` (schema-versioned) | P2 |
| **Design System** | Strong (`DESIGN.md`, `designStyles.ts`, `designTokens.test.ts`) | `index.css`, `src/config/designStyles.ts`, `pageHues.ts` | **KEEP & EXPAND** dockable layout tokens | P2 |
| **Analytics & Cost System** | Broken (`usageCost.ts:132`, `spendGuard` fail-open/namespaces) | `usageTracker.ts`, `usageCost.ts`, `spendGuard.ts` | **CENTRALIZE** canonical billing/budget ledger | **P0**/P1 |
| **Import/Export & Media Processing** | Strong but duplicated (`ffmpeg-handler`, `studio-render`, 3× track resolver) | `electron/ffmpeg-handler.js`, `interchangeBuild.ts`, `src/fx/` | **CENTRALIZE** `interchangeCore` + `studio-ipc-helpers` | **P0**/P1 |
| **Resource / Blob URL Manager** | Missing (9+ confirmed blob leaks & `SwapTab` premature revoke) | `src/utils/blobRegistry.ts` (underused) | **CENTRALIZE** ref-counted URL + tmp registry | P1 |

## 2. Target Shared-Systems Layer Diagram

```mermaid
flowchart TB
  UI["Workspaces & Dockable Studio Panels (64 -> Consolidated Domains)"]
  subgraph Core["Shared Studio Core (src/core/)"]
    PC["ProjectContext & EventBus"]
    CMD["Command & Global Undo Bus"]
    SET["Typed SettingsStore & Consent"]
    SRCH["Local Search & Command Index"]
  end
  subgraph Domain["Shared Creative & Intelligence Cores"]
    ID["Character Identity & Series Universe"]
    AG["Asset & Reference Graph (UUID + Provenance)"]
    PR["Prompt Intelligence & Policy Engine"]
    CT["Continuity & Creative DNA Engine"]
    SG3D["Unified 3D Stage & CameraPose Core"]
    TL["Shared Timeline clipOps & Interchange Core"]
    QC["Quality Assessment & QC Gate"]
  end
  subgraph Infra["Shared Execution & Persistence Layer"]
    GW["AI Provider Gateway + Immutable Registry"]
    JQ["Durable Job Queue + Abort Bus"]
    COST["Usage Ledger & Persistent Spend Guard"]
    STO["Unified Storage (project.json v3 + IDB + SQLite Index)"]
    SEC["Shared Secret Vault + Redactor + Blob Registry"]
    AO["Multi-Agent Orchestrator & MCP Bridge"]
  end
  UI --> Core
  Core --> Domain
  Domain --> Infra
```

## 3. Contracts for Top 6 Priority Shared Systems

1. **AI Provider Gateway (`src/core/providerGateway.ts`)**
   - *Owns:* HTTP/IPC transport, `AbortController` registry, timeouts, quota-aware retry (`withProviderRetry`), BYOK proxy routing, pre-call `spendGuard`, post-call `recordUsage(tag)`.
   - *Interface:* `execute<TReq, TRes>(req: ProviderRequest<TReq>, ctx: ExecutionContext): Promise<ProviderResult<TRes>>`.
   - *Consumers:* All 24 provider files, `ImageGen`, `VideoGen`, `Nodes`, `BulkQueue`, `ProjectHub`, `Voice`, `Sound`, `Avatar`, `Analysis`, `WorldGen`, `Studio Tools`.
2. **Prompt Intelligence Engine (`src/core/promptEngine.ts`)**
   - *Owns:* Compilation pipeline (`intent` + `modelProfile` + `creativeDNA` + `knowledgePresets` + `locks` + `policy`), diff generator, version store.
   - *Output:* `{ rawPrompt, structuredPrompt, adaptedPrompt, policyNotes, diff, versionHash, excludedRefs[] }`.
3. **Asset & Reference Graph (`src/core/assetGraph.ts`)**
   - *Owns:* Stable `assetId` UUIDs, types (`image | video | audio | model | splat | lut | doc | font`), disk paths (never raw `blob:` or huge base64 JSON), provenance (`sourceKind`, `modelId`, `promptVersionId`, `seed`, `parentAssetIds[]`, `license`, `consentId`), edges (`used_in_shot`, `anchors_character`, `derived_from`).
4. **Durable Job Queue (`src/core/jobQueue.ts`)**
   - *Owns:* IDB/disk-persisted jobs, state machine (`queued → awaiting_approval → running → paused → done | failed | cancelled | interrupted`), per-provider concurrency caps, checkpointed step resume, real `AbortController` linkage.
5. **Project Context & Event Bus (`src/core/projectContext.ts` + `eventBus.ts`)**
   - *Owns:* Active project slices (replacing 45-prop drilling in `App.tsx`), atomic close/reset symmetry, typed pub/sub events (`project.saved`, `shot.updated`, `asset.created`, `models.changed`, `budget.threshold`, `review.created`).
6. **Centralized Blob & Temp-File Registry (`src/utils/blobRegistry.ts` expanded)**
   - *Owns:* `acquire(blobOrKey)` / `release(token)` reference counting, automatic revocation only when refcount hits `0`, forbidding persistence of `blob:` strings in `project.json` via serializer assertion.
