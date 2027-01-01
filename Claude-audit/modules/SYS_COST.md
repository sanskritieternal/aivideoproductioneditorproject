# SYS_COST

## What it is for

The Pricing & Usage window: what was spent, budget targets, rates and an invoice.

The spending limit that the Setup page switches on and that paid batches should obey.

In this reading list: the limit on paid work and the price shown before a picture.

Price estimates and the switchable spending limit for video work.

Printed invoice and invoice PDF text.

Price lines beside paid buttons, batch cost estimates, spending limits, the usage ledger, cost by scene and budget targets.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_COST-01 | See usage per model and per scene, with unpriced lines called out | Fully implemented | KEEP | It never shows a missing price as zero and says when the total is partial. | src/components/PricingScreen.tsx:70-79, 323-391, src/utils/usageCost.test.ts |
| FT-SYS_COST-02 | Set budget targets that warn | Partially implemented | IMPROVE | It works only for a Director profile; the normal state is Artist and the boxes are grey without a reason. | src/components/PricingScreen.tsx:84, 420-458, src/App.tsx:1297-1299 |
| FT-SYS_COST-03 | Edit model rates and fallback rates, add rates for new models | Partially implemented | IMPROVE | Same role lock, and each new project starts again from the built-in rates. | src/components/PricingScreen.tsx:576-676, src/App.tsx:3698, 4133 |
| FT-SYS_COST-04 | Add own line items, a software fee and notes, and print an invoice | Partially implemented | IMPROVE | A 10 dollar licence fee is on by default in every project and invoice. | src/App.tsx:605-618, src/components/PricingScreen.tsx:82-83, 180-194, src/utils/invoiceHtml.ts:61-63 |
| FT-SYS_COST-05 | Switch between US dollar and euro | Partially implemented | IMPROVE | The exchange rate is fixed at 0.92 and cannot be changed on the page. | src/App.tsx:607, src/components/PricingScreen.tsx:63-68, 311 |
| FT-SYS_COST-06 | Export usage as JSON | Fully implemented | KEEP | The file holds usage, scenes, budgets and totals. | src/components/PricingScreen.tsx:129-178 |
| FT-SYS_COST-07 | Buy a licence or subscription from this window | Broken | REMOVE | In the free desktop app the buttons can only fail; this part belongs to the web app. | src/components/PricingScreen.tsx:233-288, src/services/subscriptionService.ts:14-19 |
| FT-SYS_COST-08 | Stop paid work when the amount is reached | Partially implemented | REDESIGN | Works only for providers where the user typed a price; without a price the check always says yes. | src/services/spendGuard.ts:75, src/workspaces/project-hub/SetupPhase.tsx:405 |
| FT-SYS_COST-09 | Count single pictures, outfits and angles | Missing | ADD | In this part of the app only sheet and creature pictures, look tests and batches record their spending. | src/workspaces/project-hub/useConceptPhase.ts:1294, src/workspaces/project-hub/useConceptPhase.ts:1229, src/workspaces/project-hub/useConceptPhase.ts:1554 |
| FT-SYS_COST-10 | Show the cost still to come from list prices | Fully implemented | KEEP | Shows known prices and says how many items have no price. | src/workspaces/project-hub/SetupPhase.tsx:301, src/workspaces/project-hub/SetupPhase.tsx:638 |
| FT-SYS_COST-11 | Limit spending by money | Broken | REDESIGN | The limit counts only models with a price typed by hand in a batch menu, under exactly the same name; without that it never stops anything. | src/services/spendGuard.ts:75, src/workspaces/project-hub/SetupPhase.tsx:406, src/components/BatchControls.tsx:336 |
| FT-SYS_COST-12 | Limit the number of paid items for a run or a session | Fully implemented | KEEP | Counts work and are tested, but the fields are only on the Bulk queue page. | src/services/spendGuard.ts:69, src/workspaces/BulkQueueWorkspace.tsx:251 |
| FT-SYS_COST-13 | Count pictures and clips made by hand | Missing | ADD | The Images page does not ask the limit, while small picture helpers on other pages do. | src/workspaces/ImageGenerationWorkspace.tsx:2597, src/services/plainPicture.ts:35 |
| FT-SYS_COST-14 | Stop paid work at a spending limit | Partially implemented | CENTRALIZE | Batches count, but clips from Create Videos, bursts and the later clips of a chained shot do not. | src/services/spendGuard.ts:14, src/hooks/useBatchRun.ts:193, src/services/falAiService.ts:320 |
| FT-SYS_COST-15 | Make an invoice with usage by model and by scene | Fully implemented | KEEP | Text is escaped and unpriced use is said plainly. | src/utils/invoiceHtml.ts, src/components/PricingScreen.tsx:10 |
| FT-SYS_COST-16 | See a price beside a paid button | Fully implemented | KEEP | Uses the open project's price list and says when a model is not listed. | src/services/priceLine.ts:28-39, src/components/PriceLine.tsx:6 |
| FT-SYS_COST-17 | See estimated time, disk and cost before a batch and set your own price per item | Fully implemented | IMPROVE | Works, but the price box is hidden in an arrow menu. | src/components/BatchControls.tsx:336-341, src/services/batchEstimate.ts:146 |
| FT-SYS_COST-18 | Limit how many paid items start per run or session | Fully implemented | KEEP | Checked before batches, retries and most single paid routes; unit tested. | src/services/spendGuard.ts:70-76, src/workspaces/BulkQueueWorkspace.tsx:251-255 |
| FT-SYS_COST-19 | Limit spending by amount (Project Setup) | Broken | REDESIGN | Counts nothing without a typed price per provider. | src/services/spendGuard.ts:75-80, src/workspaces/project-hub/SetupPhase.tsx:406-410 |
| FT-SYS_COST-20 | Record paid work with scene and shot, and see cost by model and scene | Fully implemented | IMPROVE | Honest about unpriced lines; some text calls are not recorded. | src/utils/usageTracker.ts:140-174, src/utils/usageCost.ts:45-95, src/components/PricingScreen.tsx:71-74 |
| FT-SYS_COST-21 | Set budget targets per category that warn only | Fully implemented | KEEP | Owner-decided behaviour; does not claim 'within' when lines are unpriced. | src/utils/costBudget.ts:47-71 |

## How data moves

- Paid calls write a usage ledger in the project; rates, budgets, fee and notes are saved in costSettings in project.json. Output: JSON download and printed invoice.
- The limit is saved in browser storage for the whole app. Typed prices are saved per provider from the batch menu (BatchControls.tsx:336). The running total lives in memory and starts at zero each time the app opens.
- In: limits from Project Setup and the Bulk queue page, prices typed in a batch menu, both in local storage. Out: yes or no before a paid step. The running total is only in memory and starts at zero each time the app opens.
- In: started paid items. Out: a yes or no before the next one. Counts since the editor was opened.
- Priced usage in, HTML out to print or PDF.
- Provider services call recordUsage; App appends to the project ledger. Price list is in the project (merged with new defaults). Spend limits, typed prices and batch timings are in localStorage and apply app-wide; session totals are in memory only.

## Works well, keep

- Honest wording about estimates, failed attempts and missing prices.
- Budget only warns, as the owner decided.
- A stopped step gives a clear reason in words.
- The app asks before an Autonomous run that has no pause and no limit.
- One small, clear guard used by many pages
- The reason text names the limit
- Retries and refine passes in a batch are counted.
- Off means unlimited, as the owner decided.
- Estimates are never billed
- Unpriced and failed attempts are never shown as free
- One job attempt is one ledger row
- Saved projects receive new model prices without overwriting typed ones

## In use

- Opens from the profile menu or Ctrl+Shift+P; Esc closes it.
- An empty rate box counts as 0; model rates show a warning, fallback rates do not.
- The Setup text says the price is typed in Settings, but Settings has no such field

## Overlaps

- **SYS_HOSTED**: Selling plans and showing project costs share one window Suggestion: Split them; the cost window is for the desktop user and the plans are for the web app. (src/components/PricingScreen.tsx:233-290)
- **Pricing and Usage budgets**: Budgets warn, limits stop; they use different prices Suggestion: Keep both, but let both use one price function (src/services/batchEstimate.ts:80, src/services/spendGuard.ts:76)

## Missing

- The owner's own currency
- Costs over all projects in one place
- CSV for a spreadsheet
- Use of the app's own price list when no price was typed.
- A warning next to the limit when the chosen models have no price.
- A total that survives a restart, at least per day or per project.
- A limit that uses the app's own price list
- One screen that shows what was spent against the limit
- A total that survives a restart
- A running total that includes every paid call.
- A money limit that works from the price list
- A monthly or per-film spend cap that survives restart
- One clear place to type prices

## Improvements, best first

- Hide the licence block in the desktop app and call the window Costs
- Set the software fee off by default
- Let the single local user edit everything; keep the role lock for teams only
- Make the exchange rate a field
- Keep edited rates as app defaults for new projects
- In checkSpend and recordSpend fall back to the listed price that batchEstimate.ts already knows, and refuse or ask when neither exists.
- Put the check and the count in the lowest shared picture and video call instead of in each button.
- Use the listed price when no own price is typed, and stop with a clear message when a model has no price at all
- Use one model id everywhere, not the name shown on screen
- Move price per size into the shared price list
- Record in the provider layer once per new job, not in each page.
- Make the money limit use listed prices
- Put price per item next to the limit
- Record ranking and other paid text calls

## Tests

- usageCost, costBudget, costEstimates and invoiceHtml have tests. The window itself has none: role lock, default fee and licence text are not covered.
- A probe run for this audit showed 500 paid items allowed with a limit of 1 when no price was typed.
- Six tests pass. One test fixes the present behaviour that models without a typed price are ignored; no test asks what the user is told in that case.
- Spend guard, usage cost, tracker, budget and estimates have tests. The spend guard test treats 'ignores providers with no price' as correct; nothing tests what the Setup switch promises.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0010 | P0 | Limit spending does not stop anything unless a price was typed by hand for that exact model name | confirmed | src/services/spendGuard.ts:76 |
| F-0086 | P1 | The money spending limit never counts paid tools started by an agent, although the approval dialog says limits apply | partly right | src/mcp/paidApproval.ts:57 |
| F-0087 | P1 | Autonomous run does not obey the spending limit for frames, clips and concept pictures | confirmed | src/services/autonomousProject.ts:181 |
| F-0088 | P1 | The spending limit does not count most Concept pictures | partly right | src/workspaces/project-hub/useConceptPhase.ts:1554 |
| F-0413 | P2 | Every project total and invoice includes a 10 dollar licence fee by default | partly right | src/App.tsx:612 |
| F-0414 | P2 | The spending limit is not checked when voice lines are recorded or changed by hand | confirmed | src/components/NarratorPanel.tsx:114 |
| F-0415 | P2 | Budget targets, rates and fees are locked for the default user with no reason shown | confirmed | src/components/PricingScreen.tsx:84 |
| F-0416 | P2 | The free desktop app shows 'License Required' and buy buttons that can only fail | confirmed | src/components/PricingScreen.tsx:238 |
| F-0417 | P2 | Many paid video clips do not count in the spending limit | confirmed | src/hooks/useBatchRun.ts:194 |
| F-0418 | P2 | Edit a moment (paid fal video) does not check or count against the spending limit | partly right | src/momentEdit/momentRun.ts:92 |
| F-0419 | P2 | Movie poster and Gemini image edit are paid but never appear in the cost records | confirmed | src/services/geminiService.ts:4213 |
| F-0420 | P2 | The same model shows very different prices for 2K and 4K, and one model always shows the same price | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:1289 |
| F-0421 | P2 | Pictures made by hand are not counted against the spending limits | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:2597 |
| F-0422 | P2 | The spending limit does not count single pictures and clips, the drift queue, inpaint or angle pictures | partly right | src/workspaces/ProjectHubWorkspace.tsx:4419 |
| F-0423 | P2 | The size picker does not show what a larger size costs | confirmed | src/workspaces/VideoGenerationWorkspace.tsx:2212 |
| F-0630 | P3 | The euro rate is fixed at 0.92 and cannot be changed | one reader only | src/App.tsx:607 |
| F-0631 | P3 | Edited price rates are lost for the next project | one reader only | src/App.tsx:4133 |
| F-0632 | P3 | Cost by scene can give a different total from the main total for ElevenLabs music | one reader only | src/utils/usageCost.ts:136 |
| F-0633 | P3 | Paid reference-ranking calls are not written to the cost ledger | one reader only | src/workspaces/ProjectHubWorkspace.tsx:3904 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
