# AGENTS — Studio tasks, handoff and local agent sessions
<!-- Partially implemented | REFACTOR | P1 | Workflow orchestration | A creative task cannot advance on a successful callback alone without an output reference, an approved no-op or a review decision. -->

## Evidence and workflow

The project-run builder writes or reuses a script, generates concepts, runs and applies a director treatment, makes boards and optionally videos (`src/services/studioAgentTaskService.ts:50`). The runtime requests approval before applicable actions (`src/hooks/useStudioAgentRuntime.ts:258`), records activity and calls capability-specific handlers at lines 336–417. The app binds these to Project work at `src/App.tsx:1759`. An approval bundle can cover remaining steps according to the selected mode (`src/App.tsx:2115`). Task handoff data is scoped per project and thread (`src/services/studioAgentHandoffStore.ts:25`, `src/App.tsx:1904`).

The CLI registry distinguishes three built-in agents from candidates (`src/services/agentRegistry.ts:25`, `src/services/agentRegistry.ts:32`). Desktop sessions, cancel and permission answers are implemented at `electron/local-agents.js:411`, `electron/local-agents.js:480`, `electron/local-agents.js:488`. These are distinct from autonomous project queues (`src/services/autonomousQueue.ts:70`) and the edit-plan service (`src/services/editorAgentService.ts:491`). No external login or model execution was tested.

## Limits and consequences

Verification checks actual workspace or selection for navigation. For script, generation, director and several asset actions, the capability ID itself passes the common predicate (`src/hooks/useStudioAgentRuntime.ts:463`, `src/hooks/useStudioAgentRuntime.ts:490`). Individual callbacks can still validate or throw. The coordinator has no consistent independent artifact check. A completed step may give the operator less certainty than the label implies. Persisted handoffs, active session permissions and spend approval have different lifetimes. Re-running expensive steps on stale evidence could waste time or money.

## Proposed change and acceptance · P1

Extract a workflow coordinator from App. Give each step a precondition, revision, scope, permitted effects, expected outputs, verification method and recovery action. Reuse the project job journal, but leave selection, director decisions and editorial approval with the relevant workspace. Offer a human-readable plan with an AI-proposed subset of affected shots. Pause if source, destination, project, budget or approval changes. Preserve completed work and legacy handoff history, re-check unverified old steps before advancing, and keep external CLI credentials out of the project.

Extend `src/services/studioAgentHandoffStore.test.ts:9` and `src/services/studioAgentHandoffStore.test.ts:42` with an unchanged snapshot after callback success, a missing output, a skipped shot and a project change during approval. Require truthful step status, explicit intervention for missing evidence, no duplicated completed work and resumable manual takeover.
