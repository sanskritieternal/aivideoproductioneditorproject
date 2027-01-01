# NODES — AI Graph Composition & Finishing
<!-- Partially implemented | REFACTOR | P0 | Unified Workflow Graph | F-047, F-048 -->

## 1. Current purpose
Node-based AI pipeline canvas for authoring and executing connected text, image, video, audio, LLM, upscale, filter, chroma key, blend, pose, depth, RIFE, and finishing workflows (`src/workspaces/NodeWorkspace.tsx`).

## 2. Current implementation status
**Partially implemented** (`F-047` P0, REFACTOR). Graph editing, policy modes, fingerprinting, review gate, and resume queue (`nodeJobQueue.ts`) exist, but runtime port contracts diverge from `nodePortTypes.ts`, `wordRulesGate` and `spendGuard` are completely missing, dispatch switches on human labels, and `Sampler` is a compatibility placeholder (`F-048` P2, DEPRECATE).

## 3. Exact source files inspected
- `src/workspaces/NodeWorkspace.tsx` (4,760 lines; `SamplerNode` L436–463, `FilterNode` L594–773, `ChromaKeyNode` L778–810, `BlendNode` L812+, validation L2095–2135, image/video/upscale switches L2785–2975, `runLlmPipeline` L3087, `resolveNodeOutput` L3195–3414, `handleRun` L3425–3595)
- `src/data/nodePortTypes.ts:1-60` (`OUTPUT_TYPES`, `INPUT_TYPES`, `REQUIRED_INPUTS`, `checkConnection`)
- `src/services/nodeJobQueue.ts:1-128` (`NODE_JOB_HISTORY_LIMIT`, `recoverInterruptedNodeJobs`, `finishedSteps`)
- `src/services/nodeRunPolicy.ts` (referenced via `nodeRunBlockedReason`/`nodeReviewGateAction`)
- `src/App.tsx:10220` (workspace mount)
- `docs/application-transformation-audit/feature-registry.json:1049-1091`

## 4. User workflows
- Compose ReactFlow nodes (prompt, camera, imageInput, model, sampler, video, upscale, filter, chroma, blend, sketch, openpose, depth, faceRestore, bgRemove, rife, music, sfx, llm, output).
- Choose execution mode (`local`/`hybrid`/`cloud`) and safety mode (`draft`/`review`/`locked`).
- Review fingerprinted graph, execute serially, inspect trace/preview, retry/resume failed/interrupted runs reusing completed `outputMediaId` steps (`L3479-3489`).

## 5. Architecture & state flow
`App.tsx:10220` passes project-scoped nodes, edges, viewport, modes, media, and job history. `handleRun` (`L3425`) checks `nodeRunBlockedReason` (`L3428`), validation (`L3430-3437`), graph fingerprint review (`L3439-3447`), builds `NodeJobRecord` (`L3460`), computes `finishedSteps` (`L3480`), and iterates `validation.pipelines` serially with an in-memory `cache` + `inProgress` set (`L3499-3595`), resolving upstream handles via `resolveNodeOutput` (`L3195-3395`) and publishing outputs to `onAddGeneratedMedia` (`L3562`).

## 6. Integrations & dependencies
- Direct calls into image/video/upscale/LLM/audio provider services inside `NodeWorkspace.tsx` (`L2785-3195`) plus custom `ep-*` endpoints (`L2793-2796`).
- Pure contracts: `src/data/nodePortTypes.ts`, `src/services/nodeJobQueue.ts`, `src/services/nodeRunPolicy.ts`.
- Persisted with project data (`src/services/projectService.ts`, capped at 50 jobs by `NODE_JOB_HISTORY_LIMIT` at `nodeJobQueue.ts:3`).

## 7. Prompt, model, and provider behavior
- **Label-keyed switches**: `runImagePipeline` (`L2797-2873+`), video (`L2907-2942+`), and upscale (`L2964-2970+`) switch on human display strings (`'Nano Banana 2 (fast)'`, `'Qwen Image Max (FAL)'`, `'VEO Studio Video (8s)'`, `'Crystal Upscaler'`), coupling saved graphs to UI label renames.
- **No `adaptPromptForModel` / `wordRulesGate`**: prompts flow directly into providers without unified shaping or word-rule gating.
- **`Sampler` placeholder (`F-048`)**: `SamplerNode` (`L436-463`) renders a disabled `<select>` with a truth note ("Pass-through connector"), and runtime (`L3234-3243`) simply forwards upstream `model` image output unchanged.

## 8. Assets, storage, and persistence
- Jobs persist (max 50, `nodeJobQueue.ts:3,51`); interrupted `queued`/`running` jobs transition to `interrupted` on load via `recoverInterruptedNodeJobs` (`L54-68`) without auto-resubmitting.
- `finishedSteps` (`L108-127`) checks `stillExists(step.outputMediaId)` against in-memory `mediaItems` IDs (`L3480`), which does *not* prove the underlying local file on disk is still readable.
- Text outputs match by suffix `entry.id.endsWith('-' + step.nodeId)` (`L123`), fragile if node IDs share suffixes (e.g., `node-1` vs `1`).

## 9. AI/agent, safety, and billing controls
- **Zero `wordRulesGate`/`gatePrompt`**: no matches anywhere in `NodeWorkspace.tsx`.
- **Zero `spendGuard` (`checkSpend`/`recordSpend`)**: no matches anywhere in `NodeWorkspace.tsx`.
- Graph fingerprint review (`L3439-3447`) covers nodes, edges, and `executionMode`, but ignores route/price/endpoint changes or modified external media URLs.
- Paid retry relies on fingerprint equality (`L3452`) and `finishedSteps`, so changed external routes can silently slip past unless fingerprint hashes resolved provider identity.

## 10. Strengths & working capabilities
- Explicit review/locked/draft safety modes (`nodeRunPolicy.ts`) and crash recovery preventing accidental paid auto-resubmits (`recoverInterruptedNodeJobs`, `nodeJobQueue.ts:54-68`).
- Working resume logic (`finishedSteps`, `nodeJobQueue.ts:108-127`) reuses already completed outputs and skips re-billing them.
- Honest `SamplerNode` UI disclaimer (`L458`) avoids misleading users about fake sampling steps.
- `custom-endpoint` image input guard (`L2794`) refuses to silently drop a connected picture.

## 11. Confirmed defects & bugs
1. **Runtime port mismatch — `filter`** — `nodePortTypes.ts:25` allows `['image', 'video']`, while `NodeWorkspace.tsx:3276` calls `resolveMediaFromHandle(node.id, 'image', ['image'])`, rejecting video at runtime.
2. **Runtime port mismatch — `chroma`** — `nodePortTypes.ts:26` allows `['image', 'video']`, while `NodeWorkspace.tsx:3285` accepts `['image']` only.
3. **Runtime port mismatch — `blend`** — `nodePortTypes.ts:27` allows `['image', 'video']` on `base`/`overlay`, while `NodeWorkspace.tsx:3373-3374` accept `['image']` only.
4. **Runtime port mismatch — `output`** — `nodePortTypes.ts:23` allows `['image', 'video', 'audio']`, while `NodeWorkspace.tsx:3383` accepts `['image']` only (and fallback `L3388` rejects video/audio!).
5. **Zero `wordRulesGate` & zero `spendGuard`** — verified absent across all 4,760 lines of `NodeWorkspace.tsx`.
6. **Label-keyed provider switches** — `L2797-2970` switch on mutable UI labels instead of canonical `provider:model` IDs.
7. **Text output suffix-match collision** — `finishedSteps` (`nodeJobQueue.ts:123`) uses `entry.id.endsWith('-' + step.nodeId)`.
8. **Placeholder `SamplerNode` (`F-048`)** — remains in node registry (`L1091,L1218`) as a disabled pass-through.

## 12. Hidden risks & edge cases
- `cancelRequestedRef` (`L3477,L3505`) only stops *between* pipelines; an in-flight provider HTTP request cannot be aborted.
- Long-running graph execution lives inside the React workspace component; unmounting/switching projects competes for ownership of `onAddGeneratedMedia`.
- Graph fingerprint (`L3439`) does not hash resolved endpoint URLs, model capability changes, or underlying media revisions.
- Checking `mediaItems.some((item) => item.id === mediaId)` (`L3480`) skips re-run even if the disk file behind `mediaId` was moved or deleted.

## 13. Gaps & missing capabilities
- Video/audio pass-through execution on `output`, `filter`, `chroma`, and `blend` (or restricting `nodePortTypes.ts` truthfully until implemented).
- Project-scoped background executor decoupled from workspace mount lifecycle.
- Canonical `provider:model` IDs and unified `CON-08` gateway + `spendGuard` + `wordRulesGate`.
- Cost preview / budget reservation before running multi-step paid graphs.

## 14. Duplication & overlap
- Duplicates provider switch tables from `IMAGE_GEN` and `VIDEO_GEN` (`CON-08`), plus prompt handling (`CON-07`).
- Distinct from pixel-level Compositing graph (`COMPOSITING` / `CompShell`); should remain separate while sharing asset provenance, job history, and model registry.

## 15. Refactoring & architecture issues
- 4,760-line monolith mixes ReactFlow node renderers, Canvas pixel processors (`filter`/`chroma`/`blend` L2649–2780), validation, provider switch statements, and job orchestration.
- Extract evaluation engine + cache behind a project-scoped executor using canonical IDs.

## 16. Performance & memory considerations
- Serial pipeline loop (`L3504`) limits throughput for independent draft branches.
- Canvas `filter`/`chroma`/`blend` run synchronously on full-resolution image data on the main thread.
- In-memory `cache` retains full media payloads until run completes without eviction.

## 17. Security, privacy & consent review
- Uncontrolled paid execution (`no spendGuard`) and missing `wordRulesGate` bypass safety and spend policies enforced in other workspaces.
- No consent/destination check when graphs send uploaded portraits or external media URLs to cloud nodes.

## 18. UX & workflow friction
- Users can legally wire a video into `filter`, `chroma`, `blend`, or `output`, or audio into `output` (allowed by `nodePortTypes.ts`), only for the run to fail at execution time.
- Disabled `Sampler` dropdown clutters graphs without performing real work.
- Serial execution offers no per-node cancel or remote-cancel confirmation.

## 19. Feature classification & consolidation mapping
- `F-047` (graph canvas, recipes, resume queue): Partially implemented → **REFACTOR** (P0) → Unified Workflow Graph (`CON-07`, `CON-08`).
- `F-048` (`Sampler` node): Placeholder → **DEPRECATE** (P2) → backward-compat migration passthrough only.

## 20. Proposed target state
- Single source of truth for port types enforced identically at edge-connect, validation, and `resolveNodeOutput`.
- Canonical `provider:model` IDs replacing label switches, routed through `CON-08` gateway with `spendGuard`, `wordRulesGate`, `AbortSignal`, and immutable step provenance.
- Project-scoped executor with exact `step.nodeId` matching (no suffix lookup) and physical file existence checks before resume skip.
- Remove `Sampler` from the add-node palette while keeping a load-time passthrough shim for legacy graphs.

## 21. Migration & backward compatibility
- Maintain a read-time table mapping legacy display labels (`'Nano Banana 2 (fast)'`, `'VEO Studio Video (8s)'`, etc.) to canonical IDs; preserve saved `Sampler` nodes transparently during load/export.
- Keep existing `nodeJobQueue` 50-record cap and `graphFingerprint` fields; prompt users before rerunning legacy jobs whose resolved route cannot be proven.

## 22. Dependencies & sequencing
1. Align `nodePortTypes.ts` and runtime `resolveNodeOutput` (`output`/`filter`/`chroma`/`blend`) — immediate P0 fix.
2. Wire `spendGuard` + `gatePrompt` + canonical ID map (`CON-07`, `CON-08`).
3. Fix `finishedSteps` exact `nodeId` matching + file-exists check; extract executor out of React component.
4. Hide `Sampler` from creation palette (`F-048`) and add parallel safe-branch execution after profiling.

## 23. Verification & test strategy
- Extend `src/services/nodeJobQueue.test.ts` with: missing physical file for `outputMediaId`, colliding node ID suffixes (`1` vs `node-1`), changed route/endpoint, cancelled paid step, and detached workspace.
- Add port-parity test asserting every `(sourceKind, targetKind, handle)` allowed by `checkConnection()` is accepted by `resolveNodeOutput` (zero runtime mismatches).
- Add tests confirming `spendGuard` and `wordRulesGate` block disallowed graphs before provider invocation.

## 24. Acceptance criteria
- Zero discrepancies between `nodePortTypes.ts` and runtime `resolveNodeOutput` acceptance for `output`, `filter`, `chroma`, and `blend`.
- Every paid node invokes `spendGuard` and prompt-bearing nodes invoke `gatePrompt`.
- Saved graphs survive UI label renames via canonical IDs.
- Resumed jobs never re-submit valid completed steps and never silently skip missing files.

## 25. Open questions & unverified live behavior
- Whether `filter`/`chroma`/`blend` should process video via FFmpeg/native finishing or be truthfully restricted to `['image']` in `nodePortTypes.ts` requires a product decision.
- Live external provider behavior and native finishing cancel fidelity were not tested live.

## 26. Implementation priority
**P0** — Fix `output`/`filter`/`chroma`/`blend` port mismatches, wire `wordRulesGate` + `spendGuard`, and migrate label-keyed switches to canonical IDs immediately (`F-047`). Deprecate `Sampler` creation (`F-048`) in P2.
