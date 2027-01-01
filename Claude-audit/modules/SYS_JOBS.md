# SYS_JOBS

## What it is for

Decide how many pictures and clips are made at the same time and in which order.

A generate, inspect and regenerate loop with a pass limit and spending check.

Run batches of pictures and clips and show every running job.

Shared batch engine, background jobs, per-shot stop control, task list and job history.

Stopping provider calls and remembering paid jobs that have not finished.

The batch buttons and picker for Concept, Storyboard and Filming, and keeping the PC awake and checking disk space during batches.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_JOBS-01 | Make several pictures and clips at the same time | Fully implemented | KEEP | Separate places for pictures and clips, in order, with tests. | src/services/generationLanes.ts, src/services/generationSlots.ts |
| FT-SYS_JOBS-02 | Slow down when the maker says too many at once | Fully implemented | KEEP | The run uses fewer places and waits, or stops, as chosen in Setup. | src/services/generationLanes.ts, src/workspaces/project-hub/SetupPhase.tsx:403 |
| FT-SYS_JOBS-03 | Automatically retake a result until it passes | Disconnected | INVESTIGATE | No code outside its test imports it. | src/services/qaLoop.ts:94-127 |
| FT-SYS_JOBS-04 | Start, pause, resume, stop, hold or stop single items, retry failed, resume after a restart | Partially implemented | IMPROVE | Controls work, but a run is not tied to the open project. | src/hooks/useBatchRun.ts |
| FT-SYS_JOBS-05 | Time, disk and cost estimate with confirmation, spending limit and keep-awake | Fully implemented | KEEP | Uses the spend guard and saved estimates. | src/hooks/useBatchRun.ts:300-340 |
| FT-SYS_JOBS-06 | Tasks list with cancel, retry, open and recent messages | Fully implemented | KEEP | Reads the task center directly. | src/components/ActivityCenter.tsx, src/hooks/useTaskCenter.ts |
| FT-SYS_JOBS-07 | Show Midjourney and agent work in Tasks | Partially implemented | IMPROVE | A finally blocked Midjourney job never ends; two chats of one agent share one row. | src/hooks/useAgentTaskBridge.ts |
| FT-SYS_JOBS-08 | Run a batch with several lanes, retries, rate-limit back-off and pause after failures | Fully implemented | KEEP | Well covered by tests. | src/services/batchRun.ts:41,169-211 |
| FT-SYS_JOBS-09 | Pause, resume, stop and continue a batch after restarting | Fully implemented | KEEP | Checkpoints keep items in flight as still to do. | src/services/batchRun.ts:582-642 |
| FT-SYS_JOBS-10 | See time, cost and disk space before a batch | Fully implemented | KEEP | Cost is shown only where a price is known, as decided. | src/services/batchEstimate.ts:124-191, src/services/batchGuard.ts:29 |
| FT-SYS_JOBS-11 | Stop one shot at once | Fully implemented | KEEP | Matches the owner's decision. | src/services/shotRunControl.ts:61-82 |
| FT-SYS_JOBS-12 | See running and finished jobs, cancel or dismiss them, and daily counts | Fully implemented | KEEP | Read in full; history keeps 30 days. | src/services/taskCenter.ts:149-294, src/services/jobHistory.ts:21-68 |
| FT-SYS_JOBS-13 | Stop a bulk run or a shot's requests | Partially implemented | REFACTOR | The stop reaches unrelated requests. | src/services/providerAbort.ts:15 |
| FT-SYS_JOBS-14 | Pick up an unfinished job instead of paying again | Partially implemented | EXPAND | Used by Replicate here; VEO Studio and Grok only report the job as unfinished or lose it. | src/services/providerJobLedger.ts:68, src/services/replicateJob.ts:122 |
| FT-SYS_JOBS-15 | Run remaining, all, selected, from a chosen item, failed or out-of-date items; pause, resume, stop; resume an unfinished batch | Fully implemented | KEEP | Traced to the batch runner with a confirm dialog for redo or large runs and a checkpoint. | src/components/BatchControls.tsx:240-355, src/hooks/useBatchRun.ts:280-345 |
| FT-SYS_JOBS-16 | Set how many are made at once or read it from the VEO Studio plan | Fully implemented | KEEP | Saved and applied to the next batch. | src/components/BatchControls.tsx:30-71 |
| FT-SYS_JOBS-17 | Keep the PC awake and warn about low disk space | Fully implemented | KEEP | Reference-counted blocker with a test. | electron/batch-guard.js:13-52, src/hooks/useBatchRun.ts:302 |

## How data moves

- In: the numbers from Project Setup. Out: a free place for each picture or clip request of the Project hub.
- Not connected.
- Page items go into a queue; each item calls the page handler; checkpoints go to localStorage and the project folder.
- Batch items come from the pages; progress goes to the task center; checkpoints and job history are saved in local storage (checkpoints can be mirrored).
- Request hash plus job id and status address are kept in localStorage for up to six hours.
- Page items go to the batch queue; checkpoint, timings and limits are saved in localStorage; results are saved on the project shots and references.

## Works well, keep

- Small, clear and tested
- Places are given back when a job fails
- Keeps the best take and respects the spend limit
- Runs continue across page changes
- Clear pause reasons with next step
- The batch engine is a pure, tested module
- Failures give a plain next-step hint
- The request key ignores field order.
- A retry is off unless asked for.
- Clear picker with 'Failed last time' and 'Without a result'
- Stop keeps finished work

## Overlaps

- **SYS_AUTONOMOUS and MCP shot jobs**: Three separate shot loops: batch engine, background agent jobs, and autonomous groups Suggestion: Share one runner with one cancel and one spend check. (src/hooks/useBatchRun.ts:194, src/services/projectAgentTools.ts:2357-2579)

## Missing

- The Images page and the Bulk queue do not use the same places
- A screen or batch that uses it
- A warning or stop when switching project with work running
- A visible list of unfinished paid jobs.

## Improvements, best first

- Let the Bulk queue and the Images page take places from the same lanes
- Wire it in or remove it
- Bind runs and results to a project id
- Let the autonomous run use the batch engine so limits, stop and retries are the same everywhere
- Per-run signals.
- Ledger for every queued provider.
- Give the price entry its own visible button

## Tests

- Limits, order and separate pools are tested; use from two pages at once is not.
- batchRun, estimates and task center are well tested; the useBatchRun hook and project switching are not.
- batchRun, lanes, retry, spend, estimate, failures, taskCenter, jobHistory and shotRunControl have tests; batchGuard has none of its own that I saw.
- providerAbort and providerJobLedger are tested; no test checks that another page's request survives a cancel.
- batch-guard has a test; the BatchControls component was not checked for tests.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0011 | P0 | A running batch keeps going after you open another project, and can write into that project's shots | confirmed | src/hooks/useBatchRun.ts:211 |
| F-0430 | P2 | Cancelling the bulk queue, or Stop on one shot, also cuts off unrelated requests elsewhere in the app | confirmed | src/services/providerAbort.ts:15 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
