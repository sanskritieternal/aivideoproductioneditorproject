# Plan 99: Per-shot and per-scene Pause, Resume and Stop

Status: stages 0 to 4 built on 2026-12-16 on branch claude/plan99-run-controls (unit-tested; the screens seen in the dev server; not yet seen in the packaged app or with a real provider). Date: 2026-12-16. 2026-12-20 check: claude/plan99-run-controls is confirmed merged into main (PR #587, commit 5dcf0c51, ancestor of HEAD); still not yet seen in a packaged build or with a real provider.
Owner decisions are marked **Owner**. Each stage ends with a gate: the next stage starts only when its gate passes.
Tracker: APP-940. Source: owner message 2026-12-16 ("previously we had play/pause/stop/resume, now I can see it for the whole project").

## What the owner asked

- Controls at three levels: **per shot**, **per scene**, and the **project-wide** set that exists now. **Owner** (chosen 2026-12-16).
- On every page that runs a batch: Concept, Storyboard, Filming, and the Projects table and Bulk Queue. **Owner**.
- Stop on one shot **cancels that shot now and keeps finished ones**. **Owner** (chosen 2026-12-16).
- The owner is not sure what the old controls looked like. A search of the code and git history of the phase pages and the hub file found no per-shot or per-scene Pause, Resume or Stop (see "What exists"). Stage 0 also looks in the installed QA copy.

## What exists (read 2026-12-16, nothing run)

| Part | Where | What it does |
|---|---|---|
| Project-wide controls | `src/components/BatchControls.tsx` lines 215 to 244 | Pause, Resume, Stop while a batch runs. Used at `ConceptPhase.tsx:697`, `StoryboardPhase.tsx:709`, `FilmingPhase.tsx:761`. |
| Scene limit | `batchSceneScope` (`ProjectHubWorkspace.tsx:4351`), "in scene N" | A batch started with a scene selected only holds that scene's items. The controls are still one set for the whole batch. |
| Batch engine | `src/hooks/useBatchRun.ts`, `src/services/batchRun.ts` | One queue per project and page. Pause waits for the item being made. Stop ends the queue and keeps finished items. The Activity drawer shows the same batch with a "Stop batch" button. |
| Stop does not cancel a running job | `useBatchRun.ts` line 158 | The notice says "A job already sent to the provider may still finish." |
| No abort signal in the generation path | `useShotVideoGeneration`, `useShotImageGeneration`: no `AbortController` or `signal` | A single shot cannot be cancelled from the screen today. |
| Pending provider jobs | `src/services/providerJobLedger.ts` | Remembers `requestId`, `statusUrl`, `responseUrl` and an optional `cancelUrl` per job. Built so a retry does not pay twice. |
| Agent tool | `project_cancel_job` in `projectAgentTools.ts` | Cancels a job started by the agent; not wired to shot buttons. |
| Scene strip | `renderSceneStrip` (`ProjectHubWorkspace.tsx:5088`) | One chip per scene with a done count. No run state on a chip. |
| Other sets | `ProjectsTableView.tsx:316` (Autonomous run), `BulkQueueWorkspace.tsx:158` | Their own Pause, Resume, Stop for several projects or rows. |

## Design

Three levels, one idea: a run state per level, shown where the owner is looking.

1. **Project (all pages):** keep the current set. Add the run state to the scene strip so it is clear which scene is running.
2. **Scene:** on each scene chip in the strip, a small control while that scene has shots queued or running: Pause (finish the shot being made, then wait), Resume, Stop. Stop removes the scene's waiting shots from the queue and cancels the one running. Other scenes keep going. Needs the batch engine to hold per-scene hold flags: a held scene's items are skipped by the queue (not removed) until Resume.
3. **Shot:** on the shot card while a shot is waiting or running: Stop (cancel now). While the shot is queued, the button takes it out of the queue. While it runs, it cancels the provider job. The item counts as "stopped", not "failed", so it does not trigger the three-failures pause. A stopped shot can be filmed again from the same card. Pause per shot is not offered: pausing one running job has no meaning for a hosted provider. A queued shot can be **held** (skipped until released) instead; this is the per-shot form of Pause.

Rules:

- A stop never deletes a finished clip or picture, and never removes an earlier version.
- A cancelled job that the provider already billed is said so in the notice. The cost ledger (plan 98) records it as cancelled, not as a result.
- Cancel is a request. Where a provider has no cancel, the shot is dropped from the queue and the notice says the provider may still finish and charge. No promise beyond what the provider allows.

## Stages

### Stage 0: map (read only, no code)

- For each video and image route (fal, Replicate, VEO Studio hosted and custom endpoints, Seedance, Wan, Kling, LTX, MachGen, Gemini, Higgsfield, xAI, Runway, World Labs): does the provider have a cancel call, and does the service already keep a `cancelUrl` or request id? A table in this file.
- Open the installed QA copy and an older tagged build (use the packaged copies, no network needed) and look for per-shot or per-scene Run controls; record what is found with a screenshot. If something existed, say which version removed it.
- List every place that starts one shot (the button on the shot card, Regenerate, Auto-chain, Reel Maker, agent tools) so a Stop covers all of them.

Gate: the table and the QA-copy finding, written here. Stage 3 covers only the routes the table marks as cancellable; the rest get the queue-only stop.

### Stage 1: engine (unit tests only)

- `batchRun.ts`: stop one item by id (queued or running), hold and release an item, hold and release a scene (a set of item ids). Stopped items get their own result, `stopped`, separate from `failed`.
- `useBatchRun.ts`: expose `stopItem`, `holdScene`, `releaseScene`, `stopScene`, and read-only `itemState(id)` (queued, running, held, stopped, done).
- No screen change yet.

Gate: unit tests for stop while queued, stop while running, hold then release, scene stop with another scene still running, a stop that does not count towards "pause after 3 failures", checkpoint save and resume with held and stopped items.

### Stage 2: abort path

- Pass an `AbortSignal` from the shot button down to `useShotVideoGeneration` and `useShotImageGeneration`, and into each provider service for the routes Stage 0 marked cancellable. Poll loops check the signal; on abort the service calls the provider's cancel (using the `cancelUrl` in the job ledger where there is one) and removes the ledger entry.
- A cancelled run is recorded as cancelled in the usage ledger when plan 98's record exists.

Gate: unit tests with a fake provider (abort while submitting, while polling, after finishing: the finished clip is kept). One route checked with a real provider only if the owner has a key and agrees to the credit use (the owner has allowed VEO Studio generation for checks).

### Stage 3: screens

- Shot card (Storyboard and Filming): Stop while queued or running, Hold while queued, and the state word on the card. Same on Concept reference cards.
- Scene strip: run state and Pause, Resume, Stop on a chip while that scene has work.
- Project-wide set: unchanged, plus a count "N running, M held".
- Projects table and Bulk Queue: per-row Stop and Hold in the same words. Autonomous run keeps its own set.
- Words in simple English, shared buttons from `index.css`, colours from tokens. Automation ids `shot-stop-<n>`, `scene-pause-<n>` and so on, so the agent tools and the audit script can reach them.

Gate: look at it in dark and light at 1600 and 1024 wide with `node scripts/audit-ui-pages.mjs`; the page guides under `docs/pages/` for Concept, Storyboard and Filming updated in the same change.

### Stage 4: agent tools, docs, live check

- Agent tools: `project_cancel_job` already exists; add scene and shot stop and hold to the batch tool, or document why not.
- `CHANGELOG.md` and the version in `package.json` for the build; tracker row set to Completed with "checked live" or "unit-tested only" said plainly.
- Live check in the packaged app: film 3 shots, stop the second while it runs, hold the third, pause and resume a scene, stop the project batch. Say what was and was not seen.

Gate: the live check, or a clear list of what was not seen.

## Open questions for the owner

1. If Stage 0 finds the old controls in the QA copy, do you want them restored as they were, or the new design above?
2. A cancelled paid job may still be billed by some providers. Is "stop, say it may still be charged" acceptable where the provider has no cancel?
3. Should Hold on a queued shot also exist on the Concept page's reference pictures, or only Storyboard and Filming?

## Out of scope

Pausing a single running provider job (no provider offers it), changing the Autonomous run, the spending limits, and the cost ledger itself (plan 98).

## Result (2026-12-16)

Owner answers: new design; a provider with no cancel drops the shot and says it may still be charged; Hold only on Storyboard and Filming shot cards (Concept has Stop only); own worktree, PR and merge, no release.

- **Stage 0 (map).** The code already had `providerAbort.ts` (a global run signal read by every `providerFetch`), `taskCenter` cancel callbacks per provider job, and a fal cancel URL kept in the job ledger. Per provider: fal sends a PUT to its cancel URL; Replicate had no cancel call (added: POST to the prediction's cancel URL); Higgsfield has a typed `cancel_url` but unused; MachGen, xAI, Runway, custom endpoints, Gemini/Veo and Midjourney have no cancel call, so Stop drops them. No per-shot or per-scene Run control was found in the code or git history of the phase pages and the hub file; the installed QA copy was not opened (the owner chose "new design" either way).
- **Stage 1 (engine).** `batchRun.ts`: `stopItem`, `holdItem`, `releaseItem`; `stopped` and `held` in the snapshot; a held-only queue pauses the batch. `useBatchRun`: item and scene helpers and `itemState`.
- **Stage 2 (abort).** `shotRunControl.ts` registry; the shot, frame, reference-picture and bulk-row handlers open a run, race it against Stop and drop the result of a stopped run. A shot's signal reaches provider requests, and its task is tied to the shot, only while it is the single open run (the global abort would stop other shots otherwise). With two or more shots running, Stop ends the wait and drops the result; the provider job is not called off.
- **Stage 3 (screens).** `ShotRunControls` on Storyboard and Filming shot cards and Concept reference cards (Stop only there); `SceneRunControls` under the scene chips; Bulk queue rows (Stop, Hold, Release). The Autonomous run on the Projects table keeps its own set (out of scope, as written).
- **Stage 4.** `bulk_queue_control` takes `stop_row`, `hold_row`, `release_row`; the project batches' per-shot and per-scene controls are screen-only (an agent can still stop a whole job with `project_cancel_job`); page guides and changelog updated. New tests: `batchRunItems.test.ts`, `shotRunControl.test.ts`, `bulkQueueRowControl.test.ts`; full suite 6151 pass, 0 fail.
- **Seen in the dev server** (browser pane, stand-in for the network): Stop on the running shot ended it at once and the batch went on to the next shot ("1 of 4 · now 1.2 · 1 stopped"); Pause scene, Resume scene and Stop scene changed the scene rows and the bar ("2 held", "2 stopped"); Hold and Release on a waiting shot card.
- **Not seen:** a real provider job being cancelled (the browser build refuses Replicate; the cancel requests are unit-tested only), the packaged app, light mode and a 1024 px window, and two shots running together.
- **Packaged 3.2.282 (2026-12-16, isolated profile, network stand-in for Replicate): 11 of 11.** Stop on a running shot sent the provider cancel and the batch moved on; Pause, Resume and Stop scene worked. It found APP-942 (a cancelled Replicate call was sent again by a fallback), fixed in the same release. Report: `qa-reports/packaged-3.2.282-plan99-check-2026-12-16.md`. Still not seen: a real provider job, light mode and 1024 px, two shots at once (O-292).
- **Follow-up 2026-12-17 (APP-946):** the Autonomous list on the Projects table now has Stop project, Hold, Release and Skip for one project (the plan had left it out). Unit-tested; to be checked on the owner's machine (O-293).
