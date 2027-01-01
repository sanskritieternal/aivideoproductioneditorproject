# JOBS — Activity, remote work and historical counts
<!-- Partially implemented | CENTRALIZE | P1 | Project job journal | Closing during a submitted operation restores its remote state, original project and recovery choices without resubmission. -->

## What exists

The app starts finished-task collection (`src/App.tsx:1175`), displays Activity (`src/App.tsx:10718`) and routes users to sources (`src/App.tsx:10627`). Task handles carry producer context, cancel, retry and open callbacks. A serializable projection in local storage omits executable callbacks and restores active entries as interrupted (`src/services/taskCenter.ts:77`). Failed records can trigger Error log (line 144). Cancellation invokes a callback then marks the task cancelled (line 216). Trend history persists up to 1,000 records over 30 days (`src/services/jobHistory.ts:16`, `src/services/jobHistory.ts:68`).

Provider pickup has another lifecycle. `src/services/providerJobLedger.ts:26` caps records at 200 and ages them out after six hours. Its key at line 43 combines provider, model and input. FAL resumes or remembers a request at `src/services/falAiService.ts:318` and `src/services/falAiService.ts:366`. Replicate does so at `src/services/replicateJob.ts:126`. Bulk rows and node jobs have separate recovery policies. These assets already satisfy parts of plan 06.

## Implications

An interrupted screen task, an accepted remote request and an unfinished creative operation mean different things. History counts cannot establish actual charges. A deterministic request alone cannot distinguish intentional identical takes across projects or accounts. Poll and cancel URLs are operational data and should stay out of project exports. Rewriting snapshots for frequent updates and polling duplicate observers deserve profiling. Cross-provider guarantees are unverified.

## Change and release gate · P1

Make a project-bound job own attempts, scoped provider identity, submitted time, recoverable handle reference, result media, remote state, disposition and cost evidence. Activity subscribes to this journal. Keep transient callbacks, batch order, graph dependency state and aggregate charts as separate views. Rehydrate old tasks as historical or unconfirmed. Do not replay expired records by default. Show suggested next action from failure classification, and offer explicit reconcile, detach or request cancellation as supported.

Extend `src/services/taskCenter.test.ts:26`, `src/services/providerJobLedger.test.ts:37` and `src/services/jobHistory.test.ts:10` with delayed acknowledgements, duplicate observers, changed accounts and two identical prompts in different projects. Require one output per confirmed attempt, no implicit resubmit, correct cost uncertainty and recoverable state after restart.
