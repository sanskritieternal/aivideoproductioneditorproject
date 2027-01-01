# Audit summary

AI Video Production Editor, version 4.0.20, commit `9dfbd074`. Started 2026-12-29.

## What this audit is, and is not

An independent look at a frozen copy of the code. The app, its documents and the tracker were not changed. No old audit or QA report was used as evidence.

| Checked | How far |
|---|---|
| Code | 2,535 of 5,500 tracked files read fully, 12 in part, 2,953 only listed ([Coverage](01_Coverage.md)) |
| Tests | 7,910 run: 7,904 passed, 5 skipped, 1 failed. The failure is a speed limit that passed when run alone |
| Type check and web build | Both pass |
| Screens | 320 captures of pages and steps, dark and light, 1600 and 1024 wide. The automatic check found no page errors or clipped controls |
| Running app | 14 checks (called L1 to L14 in these reports), own profile, **stand-in providers** |
| Second check | Every P0 and P1 had one. Many P2 to P4 did not ("one reader only") |

**Not checked:**

- Real providers and real keys. Nothing here was tried with a paid model.
- A built or installed Windows package, and a click-through of the packaged app.
- The hosted web portal, live. I assume it is not in use.
- A second person on Team features. Network traffic. Long sessions and memory use.
- Test files were run, not read. Old reports and archives were only listed.

In the reports, "read" means seen in code. "Seen running" means one of L1 to L14.

## Verdict

**Inference:**

- The app is broad and mostly works on the straight road. A film went from script to a 1080p file (seen running, L1), and was the same after close and reopen (L2).
- It is **not yet safe to trust with work you cannot lose**. Ordinary actions can swap or wipe pictures and work, or stop every later save.
- The spending limit **cannot be relied on**.
- Fix these before adding features. I see no need for a rewrite.

## The numbers

729 findings. 27 are already recorded in the project's own tracker or plans. The data file does not mark which; [12_Draft_tracker_rows](12_Draft_tracker_rows.md), part 4, lists them.

| Level | Count | Second check |
|---|---|---|
| P0 | 14 | all confirmed |
| P1 | 94 | 79 confirmed, 15 partly right |
| P2 | 397 | 222 confirmed, 35 partly right, 140 one reader only |
| P3 | 206 | 14 confirmed, 10 partly right, 182 one reader only |
| P4 | 18 | one reader only |

## The most serious problems (all 14 P0)

"Tested" means the second checker ran the real code, not the whole app. "Read" means checked in code only.

| Id | In plain words | Second check |
|---|---|---|
| F-0014 | Insert or renumber shots, save twice: one shot's pictures overwrite another's for good | confirmed, tested; **seen running (L3)** |
| F-0013 | "Choose Project Folder" on a never-saved project wipes nodes, set design, scene map and more | confirmed, read; **seen running (L13)** |
| F-0012 | Answering "Not now" after choosing a folder overwrites the other project in that folder | confirmed, read |
| F-0004 | "Next: Storyboard" on Concept writes a new shot list over yours. With no pictures it does not ask | confirmed, tested; **seen running (L5)**. With pictures it asks for the whole list (L4). With one scene chosen it does not ask (read, `ProjectHubWorkspace.tsx:3437`). Old automatic copies may help |
| F-0001 | One web picture on the Moodboard can make the project impossible to save | confirmed, tested |
| F-0002 | Deleting a copied Moodboard picture, or undoing a delete, breaks all saves | confirmed, tested |
| F-0007 | A model import or camera recording in Set Design Classic can make every later save fail | confirmed, tested |
| F-0008 | After "Mixdown as WAV" on Windows, the project can no longer be saved | confirmed, tested |
| F-0005 | Retyping the number of growing chapters deletes written chapters, with no question (mostly long films) | confirmed, tested |
| F-0009 | An Autonomous run that waited can carry on inside another project | confirmed, tested |
| F-0011 | A running batch continues after you open another project and can write into its shots | confirmed, read |
| F-0003 | A clip or sound wired to an Output box on Nodes is paid for, then lost | confirmed, tested |
| F-0010 | "Limit spending" stops nothing unless you typed a price for that exact model | confirmed, tested |
| F-0006 | A season run can pass its limit inside one episode (only with Pause set to "Never") | confirmed, tested |

**Two P1 faults I would treat as just as urgent:**

- **F-0084** (confirmed, tested). A child whose age is given only in the Age field can be drawn in underwear or swimwear. Fix this first.
- **F-0037** (confirmed, tested; seen running, L14). An outside AI agent can start paid pictures and clips with no approval window.

## Main themes

These are my inferences. The ids are examples.

| Theme | What it means for you | Examples | More |
|---|---|---|---|
| Work is lost or swapped | Files are named by shot number, and one bad item stops the whole save | F-0014, F-0001 | [03](03_Architecture_and_data.md) |
| Money guards have holes | A limit or approval works on one route and is missing on another | F-0010, F-0037 | [07](07_AI_prompts_and_models.md) |
| Jobs forget their film | Results can land in another project, or be lost | F-0009, F-0011 | [04](04_Workflows.md) |
| You do not get what you approved | Export can differ from preview; choices do not reach the model | F-0028, F-0058 | [08](08_Film_craft_and_missing_features.md) |
| One rule written several times | The copies behave differently | spending, name matching, script reading | [05](05_Overlaps_and_merge_plan.md) |
| Screens are busy, typing misbehaves | Many pages and controls; typed text sometimes changes by itself | F-0017, F-0070 | [06](06_Screens_and_UX.md) |
| Tests miss whole journeys | Thousands of tests pass, yet the P0 faults got through | save twice, switch project | [09](09_Speed_security_and_tests.md) |

## What is good and must be kept

- **The main chain works** with stand-ins: import, pictures, clips, rough cut, export (L1, L2).
- **Bad AI answers are refused** by the Script Generator. It named every refused field and changed nothing (L8).
- **Imports and Series hand-over work**: three sample packages imported with nothing ignored (L9); a series episode became its own project (L10).
- **Fast with a big film**: with 500 shots, screens open in 1.35 s or less. Saving is the slow part, about 4.4 to 5.9 s (L12).
- **Careful saving core**: temporary file, check, backup, history ([03](03_Architecture_and_data.md)).
- **Good safety base**: sandboxed window, keys mostly encrypted (a few are plain text, F-0466, F-0223), an approval window an agent cannot answer. It needs to cover every route.
- **Helpful screens**: one header everywhere, price and count before a batch, delete questions that start on Cancel.
- **Your decisions** are kept, including separate pages. Where I doubt one, see [Questioned decisions](Questioned_decisions.md).

## Where to start

**Proposal.** Full steps are in [11_Work_packages](11_Work_packages.md). Check each fix in the running app on a throw-away profile.

| Order | Work packages | Result |
|---|---|---|
| 1 | WP-01 | Child age rule (F-0084) |
| 2 | WP-02, WP-03, WP-04 | Saving no longer overwrites, stops or wipes |
| 3 | WP-05, WP-07, WP-08 | Jobs stay with their film; nothing is replaced without a question |
| 4 | WP-14 to WP-17 | Spending limit works; agents need approval; Nodes keeps paid results |
| 5 | Rest of waves 1 to 3 | All other P0 and P1 |

Until then (workarounds, not tried):

- Copy the project folder before you insert or renumber shots.
- Choose a project folder before you start work, and pick an empty one.
- Do not switch project while anything is running.
- Watch your spending at the provider.

If anyone can pay on the web portal today, check its money faults now (F-0655 to F-0662, one reader only).

## All report files

| File | What is in it |
|---|---|
| [01_Coverage](01_Coverage.md) | What was read, and how deeply |
| [02_Features_and_decisions](02_Features_and_decisions.md) | 1,592 features in 89 modules, with keep or change |
| [03_Architecture_and_data](03_Architecture_and_data.md) | How it is built and saved; causes; target data flow |
| [04_Workflows](04_Workflows.md) | Eight workflows, step by step |
| [05_Overlaps_and_merge_plan](05_Overlaps_and_merge_plan.md) | What to share or merge, and what stays apart |
| [06_Screens_and_UX](06_Screens_and_UX.md) | Layout, navigation, forms, messages |
| [07_AI_prompts_and_models](07_AI_prompts_and_models.md) | Providers, agent tools, cost, prompts |
| [08_Film_craft_and_missing_features](08_Film_craft_and_missing_features.md) | The film-making view and missing features |
| [09_Speed_security_and_tests](09_Speed_security_and_tests.md) | Speed, security, privacy, child safety, release |
| [10_Target_product_and_roadmap](10_Target_product_and_roadmap.md) | What it should become, in six stages |
| [11_Work_packages](11_Work_packages.md) | The repair work, packaged |
| [12_Draft_tracker_rows](12_Draft_tracker_rows.md) | Tracker rows drafted for your approval; which findings are already recorded |
| [Questioned_decisions](Questioned_decisions.md) | Your choices I would look at again |
| [modules/](modules/) | One file per page or system |
| [data/](data/) | [Findings](data/backlog.csv), [features](data/features.csv), [coverage](data/coverage.csv), [dropped findings](data/dropped.csv) |
| [Live_checks](Live_checks.md) | What was seen running (L1 to L14) |
| [PROGRESS](PROGRESS.md) | How the audit was done, step by step |
| [data/](data/) | Findings, features and coverage as JSON and CSV |
