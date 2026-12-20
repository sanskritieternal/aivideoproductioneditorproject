# Plan 98: Cost accuracy on the existing usage ledger

Status: stages 0 to 4 built on 2026-12-14 (committed locally on branch claude/plan97-98-delivery-cost, not pushed, not released); the three gaps named under Stage 4 were built the same day on branch claude/plan98-t2 (APP-822, APP-823, APP-824; see "Follow-up" below); the open items are the live checks. Date: 2026-12-14. 2026-12-20 check: claude/plan97-98-delivery-cost is confirmed merged into main and origin/main (PR #527, commit c4fcce02, ancestor of HEAD); the "not pushed, not released" wording above is stale (merged, but not yet in a packaged build).
Owner decisions are marked **Owner**. Each stage ends with a gate: the next stage starts only when its gate passes.
Tracker: APP-819. Source: Module 2 of `module-recommendations.md`, checked against the code at 3.2.259 on 2026-12-14.
Written after plan 97 stage 4. Plan 97 first said the ledger "mostly exists" through `spendGuard.ts` and `providerJobLedger.ts`, then that no record exists; both were wrong. The record is `usageLedger`, read below.

## What exists (read 2026-12-14, nothing run)

| Part | Where | What it does |
|---|---|---|
| Usage entries | `UsageEntry` in `src/types.ts`: provider, model, kind, units, unit label, time, note | One row per paid action. |
| Recording | `recordUsage()` in `src/utils/usageTracker.ts`; 123 calls in 17 files; `App.tsx` (about line 2748) appends each entry to `usageLedger` | Saved with the project (`project.usageLedger`, loaded at about line 3390). |
| Cost screen | `src/components/PricingScreen.tsx` with `CostSettings` and `CostRate`, defaults in `src/data/defaultCostRates.ts` | Adds units per model and multiplies by the rate: cost = units x unit cost. Currency USD or EUR. |
| Limits | `spendGuard.ts` (items per run, per session, session cost), called from about 20 places | Stops a run at a limit. Session totals live in memory only. |
| Estimate before a batch | `batchEstimate.ts` | Time, disk and money from the price typed by the user, else the app's own rough list. |
| Pending jobs | `providerJobLedger.ts` | Remembers unfinished provider jobs so a retry does not pay twice. Not a cost record. |

## What is missing

1. **A missing price counts as zero.** In `PricingScreen.tsx` a line with no rate gets `unitCost = 0`, so the total quietly leaves it out and looks complete. The recommendation is the opposite: unknown is pending, never zero.
2. **No scene or shot on an entry.** The ledger cannot say what a scene cost, or which shot ate the budget.
3. **No job id, attempt or outcome.** A failed, cancelled or retried paid job looks like any other row, and the same completion recorded twice is two rows. There is no way to tell "billed once" from "counted twice".
4. **No separation of estimate and confirmed.** Every cost is a guess (units x the user's rate); nothing says so, and nothing records the date of the rate used.
5. **No estimate against actual by scene.** The batch estimate and the ledger never meet.

Not missing, so not in this plan: spending limits, the paid-tool approval, the pending-job store, the cost screen itself, currency.

## Stage 0: map the routes (read only, no code)

For each of the 17 files with `recordUsage` calls, in a table: the route (image, video, voice, music, edit, analysis), whether the scene and shot number is known at the call, whether a provider job id is known, what the provider returns about billing (fal, Replicate, ElevenLabs, VEO Studio, Gemini: a usage field, credits left, nothing), and whether a retry calls `recordUsage` again. Also: how the project loads an old file without `usageLedger`, and whether `src/scriptgen/fieldGuide.ts` covers `UsageEntry` (it names `ShotPrompt`, `ReferenceItem`, `StoryBible`, world and outfit types; expected: no).

Gate: the table, in this file. Stage 3 is limited to the routes the table marks as knowing their scene.

### Stage 0 result (read 2026-12-14, nothing run)

- **All 123 calls are inside the provider service modules**, not in the screens: `replicateService` 53, `falAiService` 34, `geminiService` 9, then 14 files with 1 to 4 each (`soniloService`, `autoCutService`, `xaiService`, `transcriptionService`, `machgenService`, `ltxService`, `higgsfieldService`, `falAudioService`, `elevenLabsService`, `worldLabsService`, `sonautoService`, `runwayService`, `geminiEmbeddingService`, `convertToSvgClient`). The code that knows the scene and shot (`useShotImageGeneration`, `useShotVideoGeneration`, `bulkQueueRunner`, the Project Hub phases) never calls `recordUsage`; it calls `spendGuard` instead. So today **two separate counters** run side by side: the in-memory spend guard (items, session) and the saved usage ledger (units, per project).
- **A service has no scene, shot or job id.** A call looks like `recordUsage({ provider, model, kind, units: 1, unitLabel, note })`, with units written in by hand. The provider's job id is known inside the service but is not recorded.
- **Failures are not recorded.** In `falAiService.ts` the call comes after the "returned no images" check, so a paid job that fails, times out or is cancelled never reaches the ledger. Retries only appear as another success.
- **One choke point exists:** every entry goes through `recordUsage` and one listener in `App.tsx` (about line 2747), which appends it. Duplicates can be stopped there.
- **Saving is safe for new fields:** `usageLedger` is an optional field of the project types in `projectService.ts` (three places, and the snapshot at about line 1567), and the app starts from an empty ledger when a file has none. `src/scriptgen/fieldGuide.ts` does not mention `UsageEntry`, so the Script Generator rule in CLAUDE.md does not apply (checked by search; the build check is the proof).
- **The main design risk is parallel jobs.** The bulk queue and batch runs start several jobs at once, so a "current scene" kept in one shared variable would tag entries with the wrong scene. Attribution must travel with the call, not sit in shared state.

What this changes:
- Stage 2 stays as written (optional fields; one row per `jobId` and attempt, stopped at the `App.tsx` listener).
- Stage 3 is done in the route layer, which already knows the scene: the route passes an optional `usage` tag (scene, shot, job id, attempt) into the few service functions it calls, and the service puts it on its entry. It is not a global. Only the three main routes first (shot images, shot videos, bulk queue); the other 100 or so calls keep working and simply have no scene.
- A failed paid job is recorded in the route layer as `outcome: 'failed'` with the cost marked pending, because whether a provider bills a failure is not something the app knows (and the table cannot fill that column without each provider's terms).
- The two counters should agree: when a route records usage, it should do so next to its `recordSpend`, so a limit and the ledger cannot drift apart. Decide in Stage 2 whether the guard reads the ledger.

## Stage 1: unknown is not zero (small, own value)

Show a line without a rate as **Not priced**, count how many, and label the total "partial" while any line is unpriced. No saved data changes. Test: three entries, one unpriced: the total equals the two priced lines, the screen says 1 not priced, and a rate added later prices it.

Gate: the test, and the cost screen seen in the app with an unpriced model.

### Stage 1 result (built 2026-12-14)

`src/utils/usageCost.ts` (`summarizeUsage`, `partialNote`) replaces the sum that used to sit inside `PricingScreen.tsx`. A line with no rate has `priced: false`, `cost: null`; a rate of 0 is a price; provider `local` is free on purpose. The cost screen shows **Not priced** and "Partial: N lines not priced" under both totals; the printed invoice and the JSON export say the same (`priced`, `unpricedLines`, `partial`, `null` for unknown). Five unit tests. Typecheck clean. Seen live in a test copy (see Stage 4 result); not in a packaged build (O-255).
Known edge, now handled (2026-12-14): the **Add selected model rate** button creates a rate of 0 when there is no provider-wide rate to copy, so that line read as free, not unpriced. Seen live in a test copy: adding the rate dropped "3 lines not priced" to 2, and the scene table then showed $0.00 for that model. Every rate row that is 0 now carries a note, "This rate is 0, so the model counts as free. Type its price, or leave 0 if it really is free." A 0 stays a valid price, because free models exist; the note keeps it from passing as a price nobody typed. Seen live: the note shows on the added row. The printed invoice was read as HTML in the same copy (Not priced rates, the "2 lines not priced" sentence, total without them); the print dialog itself was stubbed, so the paper layout was not seen.

## Stage 2: identity on an entry (optional fields only)

Add optional fields to `UsageEntry`: `sceneNumber`, `shot`, `jobId`, `attempt`, `outcome` (`succeeded`, `failed`, `cancelled`) and `basis` (`estimated`, `confirmed`, default estimated). Optional means an old project opens and saves unchanged. `App.tsx` records an entry once per `jobId` + `attempt`: a replayed completion does not add a row.

Gate: submit a job, replay its completion, retry it once: the ledger holds two attempts, one each. Old project: open, save, reopen, `usageLedger` equal. Save As keeps the new fields.

### Stage 2 result (built 2026-12-14)

`UsageEntry` has optional `sceneNumber`, `shot`, `jobId`, `attempt`, `outcome` and `basis` (`src/types.ts`). `recordUsage` copies them only when given, so a call that does not know them records exactly what it did. `usageEntryKey` (provider, job id, attempt; attempt defaults to 1) and `appendUsageEntry` (`src/utils/usageTracker.ts`) make one row per job attempt; an entry with no job id is always its own row. In `App.tsx` the listener keeps a set of the attempts already in the ledger and stops a repeat **before** it is added and before it is posted to `/api/usage/record`: that route works out a charge from each entry and updates a credit balance, so a repeat could otherwise be charged twice. The set is rebuilt from the ledger whenever the ledger changes (project open, reset).
Tests (6, in `src/utils/usageTracker.test.ts`): no extra keys for an old-style call; fields copied; the key rules; the gate (job, replay, retry gives attempts 1 and 2); entries without an id are always rows; an old ledger and a new entry survive a JSON round trip unchanged. Typecheck clean.
Not checked: the listener in `App.tsx` itself (only the pure functions are tested), a real project saved, reopened and Save As in the desktop app, and the deployed `/api/usage/record` with the extra fields (the route reads provider, model, kind and units to price an entry; it was read in part only). **Nothing passes a job id yet**, so today no row is stopped and no behaviour changes; stage 3 is what makes the guard matter.

## Stage 3: record scene and shot at the main routes

Only the routes Stage 0 shows know their scene: expected shot images, shot videos and the bulk queue. Each passes the scene, shot, job id and outcome (a failed paid job is recorded as failed, still counted when the provider bills it, per Stage 0's table).

Gate: a shot video generated and retried through the editor with a stand-in provider (no credit): two entries with the scene, one failed.

### Stage 3 result (built 2026-12-14)

**Owner decision (2026-12-14)**: claim the entries after the call; do not pass a tag through the 35 service functions of the shot video route. Built as follows.
- `withUsageTag(tag, run, failureHint)` in `src/utils/usageTracker.ts` wraps a paid call. While it runs it is an open claim; an entry recorded while **exactly one** claim is open belongs to it, and afterwards gets the scene, shot, job id, attempt and outcome (`succeeded`, `failed`, `cancelled`). With two or more claims open the entry cannot be told apart and stays untagged. A second entry of the same attempt (a clip and its review) gets the job id with `+1`, so each keeps its own key.
- The tag reaches the ledger as an update event (`subscribeUsageUpdates`); `App.tsx` applies it with `applyUsageUpdate`, which also drops an entry that the tag turns into a repeat of an attempt already there.
- A call that throws before any entry was recorded is itself recorded as a failed or cancelled attempt, when the provider is known (`findModelCapability(model).provider` for shots, the route prefix for bulk rows; `local` and unknown providers give no row). Such a row is marked pending: `summarizeUsage` leaves failed and cancelled attempts out of every line and total and counts them (`pendingAttempts`); the total is then partial and the note says so.
- Wired: the refine loop of the **shot video** route (`useShotVideoGeneration.ts`, each pass an attempt of one filming run) and the **bulk queue** retry callback (`bulkQueueRunner.ts`; the attempt is the row's cumulative try count, so a later run of the same row is a new attempt, never a repeat). 
- **Not wired**: shot images, the Project Hub phases for concept and reference pictures, sound, voice, and every other route; they record as before, without a scene. Bulk rows carry no scene or shot, so their entries get a job id and outcome only.
- Limits, stated plainly: parallel calls leave entries untagged (so a batch run mostly leaves scene empty; single shots and a bulk run with concurrency 1 are tagged); a shot on the Auto model leaves no row when it fails (the provider is not known before the call); a call that is not tagged and records while exactly one tagged call is open would be claimed by it. **Update 2026-12-14 (APP-820, APP-821, branch claude/plan98-t1)**: the Auto failure and most of the route and parallel limits are handled, see "Follow-up" below.
- Tests (8 new in `src/utils/usageTracker.test.ts`, 1 in `usageCost.test.ts`): alone is claimed with numbered ids; two at once stay untagged; later calls work again; a failure is recorded with the shot and the error still reaches the caller; a cancel; unknown and local providers leave no row; a failure is never claimed by another call; a repeat attempt is one row; applying a tag. `bulkQueue.test.ts` and the Project Hub tests still pass; typecheck clean.
- **Not checked**: a real filming run or bulk run in the desktop app; the `App.tsx` update listener itself; that the real provider's retry behaviour matches the attempt counting.

### Follow-up: more routes, bulk rows, parallel runs, Auto failures (built 2026-12-14, branch claude/plan98-t1)

- **Routes**: shot images (each render pass, with its continuity reviews and the angle edit), the take reviews in the Project Hub and the shot video review are now tagged with `withUsageTag`, as the shot video pass already was.
- **Bulk rows** may carry a scene and shot: `scene` and `shot` columns in an imported CSV or JSON file (whole numbers from 1; anything else is ignored), saved on the row, put on its cost entries. A row without them gets a job id and outcome only, as before.
- **Parallel runs, certain version**: `withUsageTag` now hands the tag to the run (`run(tag)`); a service that takes it spreads `usageFields(tag)` into its `recordUsage` call, so the entry carries its scene, shot, job id and attempt from the start. Such an entry is never claimed after the call, and it is attributed with certainty however many calls are open (an entry that names a job that no open call has is attributed to nobody). Services that take the tag so far: fal and Higgsfield catalog video (`generateCatalogVideo`, which the shot video route and the bulk catalog rows use) and Gemini Nano Banana and reference-guided images. Everything else (about 100 calls) is as before: claimed after the call only while it is the one open call, otherwise No scene (APP-826 lists the remaining services).
- **Thrown away**: matching an entry to a call by the provider the route expects. It would narrow some parallel cases but the provider a route expects is not always the one that records (Google models can run on Replicate, catalog models can run on Higgsfield), so it could give a scene to the wrong shot.
- **Auto failures** (APP-821): the pass remembers the engine it picked, and the failure hint is read when the pass has failed. A failed or cancelled pass is recorded as pending against that engine; if none had been picked, the new provider `unknown` (no model) is used, so the attempt is not dropped and not priced. A local engine still gives no row. Shot images on Auto do the same.
- **Cloud**: failed and cancelled entries are no longer posted to `/api/usage/record` (APP-828).
- Tests: `usageTracker.test.ts` (explicit tag with two same-provider calls at once, never-a-guess cases, numbered keys, hint as a function, provider rules, Auto failure rows and the summary), `bulkQueue.test.ts` (columns, old queue, three rows at once, single failed row). Not checked: any real filming, batch or bulk run, the cost-by-scene table with real tagged entries, the App.tsx listener.
- UI note for the cost screen (not changed here): a failed row for a model could still be offered in the list of models that can get a rate (APP-827); the provider `unknown` shows as the word "unknown" in any table that prints the provider.

## Stage 4: scene view and estimate against actual

In the existing cost screen: a by-scene table with entries counted, cost (partial if unpriced), retries and failures, and the estimate from `batchEstimate` beside it when one was made. Unknown stays pending.

Gate: the fictional project from the recommendations (over budget by a known amount) shows the right totals and the biggest scene and shot.

### Stage 4 result (built 2026-12-14)

`summarizeByScene` in `src/utils/usageCost.ts` and a **Cost by scene** table in `PricingScreen.tsx` (and `byScene` in its JSON export). Per scene: paid entries, retries (a second or later attempt of a job), failed or cancelled attempts, the costliest shot, the cost (priced entries only, with "+ N not priced" beside it), and a mark on the highest scene. Entries no route tagged stay together as **No scene**, last, so the table adds up to the same total as the lines above it (a test checks this). The table shows only when at least one entry has a scene; it carries a note that only filming a shot and the bulk queue record the scene and only while they run one at a time.
Tests (4 new in `src/utils/usageCost.test.ts`), on a small fictional project (three shots over two scenes, one shot filmed twice, one failed attempt, voice and an analysis call with no scene): scene costs 32, 10 and 2; highest scene 1; costliest shot 2 at 20; retries and pending counted; total 44 equals the lines' total; an old ledger is one No-scene group; an unpriced entry is counted, not added as 0. Typecheck clean.
**Left out at first, built in the follow-up below (APP-822)**: the estimate beside the actual. A batch estimate (`batchEstimate.ts`) is shown before a batch and then thrown away; nothing stores it, so there is nothing to put next to an actual. Saving an estimate with the job (and then comparing) is a separate, small piece of work and a decision about where it is kept. Also not built: budget targets per category and an over-budget line (listed as out of scope above), and a scene column in the printed invoice.
**Seen live 2026-12-14** in a test copy of the editor run from the source (isolated profile), on a project opened with a seeded ledger of seven entries (not produced by a real filming run): the Pricing & Usage window showed **Not priced** for a model with no rate, local work at $0.00, the **Cost by scene** table (scene 1 marked highest with 3 paid, 1 retry and shot 2 costliest at $0.15; scene 2 with a retry and a failed attempt; No scene with "+ 1 not priced"), and "Partial: 1 line not priced; 1 failed or cancelled attempt with no known charge" under both totals. The scene costs matched the rates. Still **not seen**: a real filming or bulk run recording a scene, adding the missing rate in the window, the printed invoice, and a packaged build.

## Follow-up: estimate beside actual, budget targets, scene on the invoice (built 2026-12-14, branch claude/plan98-t2)

Tracker: APP-822, APP-823, APP-824. Unit-tested; **no live check yet** (O-257).

**APP-822, where the estimate is saved and why.** The only place an estimate exists today is `estimateBatch` in `useBatchRun`, computed when a batch starts (the start dialog). It is per batch, not per shot, and its items are generic. The smallest honest place is the project's usage ledger, which is already saved, loaded and copied by Save As: `UsageLedger.estimates?: CostEstimateEntry[]` (optional, so an old project opens and saves unchanged). One record per page and shot (page, scene, shot, amount in US dollars, `source: 'listed'`, a note naming the assumption); a newer estimate for the same shot replaces the older. It is not put on `ShotPrompt`: that type is Script Generator territory (the fieldGuide rule) and an estimate is bookkeeping, not part of the script. `useBatchRun` gets an optional `estimateTarget(id)` that maps a queued item to its scene and shot; only the Filming batch passes it, because filming is the route whose actual cost is tagged by scene (storyboard images are not). `batchEstimate` now also returns the price of one item, so the saved amount is the clip price and not a rounded batch total. The `App.tsx` ledger writers now keep the other ledger fields (they used to rebuild the ledger from `entries` alone, which would have dropped estimates); a small listener appends estimates, the same pattern as usage entries.
Honest edges: only the app's price-list estimate (US dollars) is saved; a price the user typed in the start dialog has no known currency and is not saved or shown. The estimate assumes a 5 s clip (the batch estimate's default), and says so in the record's note. The table shows an estimate for a scene only for shots that have a recorded attempt in that scene, so the estimate and the actual cover the same shots (an unfilmed shot's estimate is not set against a scene's partial cost). No saved estimate shows an empty cell, never 0, and the column appears only when at least one scene has one. The Script Generator never reads or writes estimates or budgets (skipped; reason in `src/scriptgen/fieldGuide.ts`).
Not built: estimates for other pages (storyboard, concept, bulk queue); an estimate for a shot that is filmed but whose entries no route tagged to a scene (parallel runs) is not shown.

**APP-823, budget targets, PROJECT-level (agent's choice).** The owner has not decided whether targets belong to the project or the person. Chosen: **project**: `CostSettings.budgetTargets?: { images?, video?, audio? }`, in US dollars like the rates, saved with the project's cost settings; absent means no target and an older project opens unchanged. Why: a budget is a property of one production; the rates, currency and software fee are already project-level; it travels with the project to a teammate or a client. The owner can overrule it: O-256 (moving to a person-level default is small). Categories: images (image and edit), video, voice and audio; analysis, 3D and other are not budgeted. A target only warns, never blocks. Over is certain even when part of a category is not priced, because the priced part alone passes the target; **within** is claimed only when nothing in the category is unpriced or pending, otherwise the screen says it is not over yet but is not the whole cost, and names what is not counted. A target of 0 is a valid target (any priced spend is over); an empty box clears it. The JSON export has `budget`.

**APP-824, scene on the invoice.** `buildInvoiceHtml` (`src/utils/invoiceHtml.ts`) is the old `handleExportPdf` template as a pure function. The item table stays one line per model (a model's units add up across scenes, so a scene cannot be a column there); a second table **Usage by scene** follows, from the same `summarizeByScene` data as the screen: Scene, Paid entries, Retries, Cost, No scene last, "+ N not priced" beside an unpriced entry, and a "Usage total (priced)" row that equals the usage total above (tested). The grand total, partial sentence, extras, software fee and notes are unchanged; no estimate is ever printed. The table is left out when no entry has a scene, so an older project prints as before. The paper layout was not seen.

## Not in this plan

Provider-confirmed charges (needs a provider call and a key; `basis: 'confirmed'` is only a place to put them), a new top-level Budget page, and any live paid generation. The existing limits stay as they are. (Per-category budget targets and the scene column on the invoice were listed here first and are built in the follow-up above.)

## Owner questions

- Should a total with unpriced lines be shown as partial, with the count? Recommended: yes.
- Should the by-scene view live in the existing cost screen, or in a new page? Recommended: the existing screen.
- Should budget targets belong to the project or to the person? Built project-level for now (O-256, APP-823); say if you want a per-person default instead.