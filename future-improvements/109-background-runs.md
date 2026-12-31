# Plan 109: Background runs that stay with their project

Status: Built 2026-12-31 on branch feature/background-runs, not released. Checked live with a stand-in picture provider. Tracker: APP-1279, APP-1280; owner rows O-360, L-48; audit F-0009, F-0011.

## Goal

Start a batch or an Autonomous run in Project A, switch to Project B and keep working. A's run goes on, and every result stays with its own project and shot.

## What is there now

- All generation runs in the window's page code. The main process only stores keys, saves files and relays requests. No worker or service exists.
- The generation hooks read the open project's state and many page helpers (`useShotVideoGeneration.ts` about 1,800 lines, `useShotImageGeneration.ts` about 1,200, `ProjectHubWorkspace.tsx` about 6,000). Some settings are module-wide values of the open project (audio policy, music source, spending project).
- `hooks/useBatchRun.ts` and `services/batchRun.ts` run Concept, Storyboard and Filming batches, with lanes, retries, chaining order and a checkpoint. `holdBatchesOf` stops unsent items on a project switch.
- `services/lateResults.ts` binds each result to the project that asked and writes it into that project's saved copy.
- `services/autonomousQueue.ts` runs one project after another in the open editor.
- Provider job ids are kept (`providerJobLedger.ts`, `paidJobs.ts`) for providers with a status address, so a finished job can be fetched again.
- Shots have a lasting `shotId`. Projects have no lasting id: they are known by folder.
- Limits: `generationSlots.ts` (places per kind) and `spendGuard.ts` live in the page's memory and local storage.

## Approach

**Each running project gets its own hidden editor window (a run worker).** The worker runs the same generation code on its own copy of the project, so it cannot read or write the project you are looking at: they are separate programs in memory. Rewriting the generation code to take a project as an argument would duplicate or move thousands of lines used by the normal pages; that is the alternative, and it is not proposed.

- **Run store (main process, `userData/runs/<runId>/`).** `run.json` and `snapshot.json` (the project as it was at the start; keys are never in it). Written atomically, one writer.
- **Ownership.** Every run and job carries `projectId` (new, kept in `project.json`; Save As gets a new one), `runId`, `jobId` and `shotId`.
- **Run states:** queued, running, pausing, paused, needs-you, cancelling, cancelled, finished, interrupted.
- **Job states:** waiting, blocked (upstream), ready, submitting, submitted, downloading, produced, applied, review, failed, cancelled, unknown (sent, outcome not known).
- **Job record:** provider, model, request id, attempts, times, error, cost, dependencies, the exact upstream file used, output files.
- **One writer per project.** A worker only adds new files to the project folder and reports results. `project.json` is changed by the editor window if the project is open, otherwise by one queued writer. The writer checks `projectId` and `shotId` first; a result is applied once (by `jobId`).
- **Edits after the start.** The run keeps using its snapshot. If the shot changed, the new output is added as a take and marked for review, not selected. A deleted shot or project: the file is kept and listed on the Runs page.
- **Scheduler (main process).** Places per provider and kind, shared spending limits, priority, turns between projects, and a reason for every waiting job. A request id or a "submitting" mark stops a second submission after a retry or a restart.
- **Runs page.** All runs across projects, with pause, resume, cancel and retry. Pause sends nothing new. Cancel also asks the provider to cancel where it can, and says that sent work may still be charged.
- **Recovery.** After a close or crash, a run shows as interrupted. Jobs with a request id are fetched again where the provider allows; jobs marked "submitting" with no id become "unknown" and are never sent again without asking.

## Stages

1. Project id, run store and state machines, with tests.
2. Result applying: ownership checks, once only, conflicts.
3. Worker window: boot from a snapshot, no saving of its own, no shared-settings writes, filming batch first.
4. Scheduler and shared limits; dependencies and frame chaining.
5. Concept and Storyboard batches, then the Autonomous run.
6. Runs page, guide, controls.
7. Recovery and provider reconciliation.
8. Mock-provider tests end to end, then a live check in a clean copy.

## Known limits

- Closing the app stops the workers unless the app is kept running in the background (owner's choice).
- Providers without a status address cannot be asked about a request after a restart.
- Each hidden window uses extra memory, so the number of projects running at once will be capped.
- Real paid calls are only made after the owner agrees to the cost.

## Autonomous run: opening and editing its project (owner's answer, 2026-12-31)

The owner wants to open the project of a running Autonomous run, watch it and edit it, without pausing it.

- The run works on its own copy and never writes `project.json`. At each save point the editor window applies its changes, into the screen state when the project is open, otherwise into the saved file.
- Every change is a three-way merge: what the run read, what it made, what is there now. Untouched values take the run's result. Values only the person changed stay. Values both changed keep the person's and store the run's as a choice (keep mine, use the generated one).
- A change to an input of a later step holds that shot or step; other items go on. The person chooses to use the edit or keep the run's input. Old and new inputs are never mixed silently.
- Pause finishes the sent request, keeps its result, then stops. Resume reads the project as it then is and lists what changed first.

## Limits of what was built
- Nothing runs after the editor is quit. A run shows Interrupted and sends nothing until Resume; a request sent without an answer is never sent again by itself. A provider job id is recorded only when one request is in flight.
- The Season run of the Series page still works in the open editor (L-48).
- A run window reads the app's settings as they are now; changing a setting during a run can change what it uses next.
- The session item limit counts the editor's spending from when the run window started.
- Undo in the editor can take away results a run has just added; the files stay.
- Priority is in the model and scheduler; there is no control for it.
