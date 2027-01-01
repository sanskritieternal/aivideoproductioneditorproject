# BULK_QUEUE

## What it is for

Run a long list of prompts as videos or pictures, a few at a time, and keep the list with the project.

MCP control of batch generation.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-BULK_QUEUE-01 | Paste prompts or import txt, csv or json, also from ScriptFlow | Fully implemented | KEEP | All forms are read and tested, with a 5 MB limit. | src/services/bulkQueue.ts, src/workspaces/BulkQueueWorkspace.tsx:83 |
| FT-BULK_QUEUE-02 | Change one row or give all queued rows the same settings | Fully implemented | KEEP | Kind, model, shape and length can be set for each row or for all. | src/workspaces/BulkQueueWorkspace.tsx:330, src/services/bulkQueue.ts:251 |
| FT-BULK_QUEUE-03 | Run, pause, resume and stop | Fully implemented | IMPROVE | The run control works and is tested, but a stop by a limit is shown as success without a reason. | src/services/bulkQueueRunner.ts:147, src/workspaces/BulkQueueWorkspace.tsx:119 |
| FT-BULK_QUEUE-04 | Stop, hold or release one row | Fully implemented | KEEP | Covered by its own test file. | src/workspaces/BulkQueueWorkspace.tsx:340, src/services/bulkQueueRunner.ts:191 |
| FT-BULK_QUEUE-05 | Make a finished row again (Retry) | Partially implemented | IMPROVE | The row is put back in the queue before the user agrees, so Cancel leaves a finished row waiting to be paid again. | src/workspaces/BulkQueueWorkspace.tsx:336, src/workspaces/BulkQueueWorkspace.tsx:118 |
| FT-BULK_QUEUE-06 | Set a limit on paid items | Partially implemented | IMPROVE | Limits by count work; the money limit from Project Setup never counts bulk rows. | src/workspaces/BulkQueueWorkspace.tsx:251, src/services/spendGuard.ts:75 |
| FT-BULK_QUEUE-07 | Place results on the Timeline in row order | Fully implemented | KEEP | The runner places finished rows in order and reports how many. | src/workspaces/BulkQueueWorkspace.tsx:120 |
| FT-BULK_QUEUE-08 | Continue after the app was closed | Fully implemented | KEEP | Rows that were running are marked and not paid again by themselves; the page guide says something else. | src/services/bulkQueue.ts:276, src/services/bulkQueueRunner.ts:219 |
| FT-BULK_QUEUE-09 | Queue pictures with reference images | Missing | ADD | A row holds only words, so the same character cannot be kept across a bulk run. | src/services/bulkQueueRoutes.ts |
| FT-BULK_QUEUE-10 | Read, add, change, remove rows and defaults | Fully implemented | IMPROVE | No confirm while a run is active. | src/mcp/modules/bulkQueueTools.ts:70-190 |
| FT-BULK_QUEUE-11 | Run, pause, resume, stop, hold one row | Fully implemented | KEEP | Run needs confirm and checks spending limits per row. | src/mcp/modules/bulkQueueTools.ts:199-259; src/services/bulkQueueRunner.ts:112-170 |
| FT-BULK_QUEUE-12 | Read spending limits and session count | Fully implemented | KEEP | Read only for agents. | src/mcp/modules/bulkQueueTools.ts:40-46 |

## How data moves

- In: pasted text or a file, defaults chosen on the page, keys from Settings. Out: one request per row to the chosen maker; finished files are renamed 001_first-words and go to the project media list and, if ticked, to the Timeline. The list and its settings are saved in a file in the project folder, or in local browser storage when no project folder is open.
- Tool > queue store in local storage > provider routes > media bin and timeline.

## Works well, keep

- Well split: list rules, routes and runner are separate and tested (20 tests pass)
- Nothing that may already have been paid is run again by itself
- Rough price in the question before a run
- Retries only for faults that make sense to retry
- Per-project queues
- Agents cannot change spending limits

## In use

- Run settings are folded in the left column; run buttons are in the top bar
- Rows show queued, running, done or error with the reason
- With rows in the list, the page redraws without a break even when nothing happens

## Overlaps

- **SYS_JOBS**: Its own concurrency number (1 to 6) next to the generation lanes used by the Project hub (1 to 32) Suggestion: Share one part: let the queue ask for places in the same lanes, so two runs together do not go over the maker's limit (src/workspaces/BulkQueueWorkspace.tsx:116, src/services/generationLanes.ts)

## Missing

- Reference pictures and a start frame per row
- Order rows by dragging
- Variations: the same prompt several times
- More than three built-in picture models
- A list of the failed rows with reasons that can be copied

## Improvements, best first

- Ask first, then put a finished row back in the queue
- Fix the redraw loop: change the view only when the numbers changed
- Show the reason when a limit ends the run
- Ask before a project switch while rows run, and send late results to the project that paid for them
- Use the picture model table of the Images page
- Gate changes to a running queue

## Tests

- Import forms, file names, restart, order, pause, stop, limits, retries, cancel and per-project queues are tested. Not tested: the page itself, a project switch while a row runs, blob addresses saved in the queue, and Retry followed by Cancel.
- bulkQueueTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0139 | P2 | When a project is switched during a bulk run, the paid result lands in the other project | confirmed | src/App.tsx:8349 |
| F-0140 | P2 | Rows added or changed while the Bulk queue runs are generated without any confirm | confirmed | src/mcp/modules/bulkQueueTools.ts:70 |
| F-0141 | P2 | The Bulk queue page redraws itself without end as soon as it has rows | confirmed | src/workspaces/BulkQueueWorkspace.tsx:57 |
| F-0142 | P2 | When a spending limit ends a bulk run, the page reports success without a reason | confirmed | src/workspaces/BulkQueueWorkspace.tsx:121 |
| F-0143 | P2 | Retry on a finished row puts it back in the queue even when the user presses Cancel | confirmed | src/workspaces/BulkQueueWorkspace.tsx:337 |
| F-0516 | P3 | A result in the queue shows an empty picture after a restart | one reader only | src/services/bulkQueue.ts:276 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
