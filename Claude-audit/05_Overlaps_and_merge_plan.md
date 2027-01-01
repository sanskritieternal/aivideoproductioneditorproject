# Overlaps and merge plan

Frozen copy: commit 9dfbd074, version 4.0.20.

## The short answer

- Most overlap is not two pages that look alike. It is the **same rule written twice underneath** (spending check, model request, name matching, clip splitting, script reading), and the copies behave differently.
- So the plan is mostly **share one part, keep the screens**. Very few screens should be removed.
- Fix the shared foundations first: which project a running job belongs to, which shot a link points to, and how saved data is converted.
- Nothing below removes saved work. Every step that touches saved data says how the data moves.

## How to read this

| Mark | Meaning |
|---|---|
| **code** | I checked the point in the source for this report |
| **F-0000** | A finding. Full text in [data/backlog.json](data/backlog.json) |
| **note** | From the "Overlaps" section of a [module file](modules/). Read by one reader, not checked again |
| **L1 to L14** | Seen running, with stand-in providers |

- "Decision", "Survivor", "Move" and "Risk" are **my proposals**, not facts.
- Decisions: **MERGE** (two become one), **SHARE** (screens stay, one part underneath), **KEEP** (leave apart).
- Nothing was checked with a real provider key.

## Rules for every merge

Facts first.

- `project.json` is schema version 2 and has **no migrations**. Unknown top-level keys are kept and written back.
- Saved work is also in IndexedDB and localStorage, so a merge must look there too.
- Shots already have a stable `shotId` as well as the number (`src/types.ts:1932`, **code**). Not every link uses it.
- The app already has a good precedent: old voice fields are converted on open and left in the file (owner decision, 2026-12-09).

Proposed rules:

1. Build one small conversion step that runs when a project opens. Before it changes anything, it copies `project.json` aside.
2. **Write the new place, still read the old place.** Do not delete the old field or storage key in the same release.
3. A conversion that runs twice must change nothing the second time.
4. Test each conversion on a saved sample project, then open, save and reopen it.
5. Any new saved field needs its Script Generator decision (`src/scriptgen/fieldGuide.ts`).
6. An older build opening a converted project is **not checked**. Test it before the first conversion ships.

## What the owner already decided (not reopened here)

| Keep apart | Decided |
|---|---|
| ScriptFlow Gen and Auteur Script Studio | 2026-12-22 |
| Script Cue Timeline, Choreography Sketchbook, Shot & Take Manager: own pages and files, overlap with Scene Map, 3D Previs and Library is deliberate (protects later upstream merges) | 2026-12-22 |
| Project Publishing step and Distribution page | 2026-12-07 |
| "Deliver" in the sidebar and Export step 9 | 2026-12-13 |
| App looks (150) and Script Generator Library styles (100) | 2026-12-03 |
| Old and new model pickers side by side during the move | 2026-12-03 |
| Character sheet tabs beside the turnaround and pose tools | 2026-12-10 |
| Old root folders, old Script Generator folder on D:, web payments | 2026-12-02 to 2026-12-21 |

"Share one part" below never means joining these pages.

## Order of work

| Stage | What | Why this order | Saved data touched |
|---|---|---|---|
| 0 | Foundations (A) and the P0 faults inside overlapping areas | Merging on top of these would spread them | Conversion step is built |
| 1 | One paid-job gate (B) | Money | Settings only |
| 2 | Shared rules with no saved data (C, D, E) | Low risk, removes many differences | None |
| 3 | One job runner and one request builder (F, G) | Needs stages 0 and 1 | Old checkpoints still read |
| 4 | Stores: moodboard, looks, library, media files (H) | Needs the conversion step | Yes |
| 5 | Screen merges: compositing tools, Set Design Classic (I) | Last, because tools must move first | Small |

No time estimates. I have no basis for them.

## A. Foundations

| Problem | Evidence | Proposal | Move | Risk |
|---|---|---|---|---|
| A running job is not tied to a project, so it can write into another one | F-0009, F-0011 (P0, confirmed) | Every run stores a project id and checks it before every write | None | Low |
| Shot number is used as identity in files and links | F-0014 (P0, L3), F-0066, F-0320, F-0272 | **SHARE** `shotId` as the only link key: media file names, Scene Map links, timeline links, review notes | Keep reading numbered file paths already in `project.json`. New saves use the id. Never rename or delete an old file during conversion | **High.** This is where pictures were seen to be lost |
| One clip is stored three times after one rough cut | L6 | **SHARE** one "write this media once" function; other users point at the same file | Do not delete existing copies automatically. Offer a later clean-up list the owner approves | Medium |
| No conversion step | Fact above | Build it (rules 1 to 4) | | Medium |

Shot-number links have been wrong in several places, so do this before any store or screen merge.

## B. Spending checks and prices

| Part | What differs | Evidence |
|---|---|---|
| `checkSpend` (spending limit) | Uses only a price you typed for that provider name. No typed price means the money limit does nothing | `src/services/spendGuard.ts:76` (**code**), F-0010 |
| `listedPricePerItem` (estimates) | Uses the app's own price list | `src/services/batchEstimate.ts:79` (**code**) |
| Agent tools | Module tools pass an approval gate; the project agent tools do not | `src/App.tsx:8617`, `src/mcp/toolModules.ts:137` (**code**), F-0037, L14 |
| Autonomous run, season run, Series Setup limit | Limit does not hold or does nothing | F-0006, F-0087, F-0075 |
| Many single actions | Not checked or not counted | F-0188, F-0414, F-0418, F-0422; F-0421 (one reader only) |
| Web portal prices | A second and a third table | `server/byok/pricing.js`, `api/usage/record.js:50` (**code**), F-0660 (one reader only) |

**Decision: MERGE into one "paid job" gate.** Every paid request goes: find price, check limit, send, record in the ledger.

- **Survivor:** `spendGuard` as the gate, using the typed price first and the app's price list second. The project usage ledger stays the record.
- **Move:** keep the `spend_guard_v1` settings, typed prices and project `costSettings` as they are. Series Setup limits are copied into the episode project's limit on Send.
- **Order:** agent path first (small), then the price fallback, then page by page.
- **Risk:** a limit that starts working may stop runs that used to pass. Say so in the changelog. Models with no price at all need a visible warning.
- **Web portal:** the owner decided on 2026-12-02 to keep selling hosted credits. The audit treats the portal as not in active use (an assumption). If anyone does buy credits, fix its price table to read the server table. Budgets (warn) and limits (stop) stay two things, with one price function.

## C. Script makers and script reading

Script makers: Script Generator, Auteur Script Studio, ScriptFlow Gen, the project Script step, Series story, Microdrama, Explainer, Reel Maker, Music Video.

**Decision: KEEP the makers apart. SHARE what they have in common.**

| Shared part | What differs now | Survivor | Move | Risk |
|---|---|---|---|---|
| Reading a script file | Project steps use `parseScriptDocument` / `parsePdfScript`; ScriptFlow, Voice and Series use `scriptFileImport` / `scriptImport` (**code**) | `scriptFileImport` with `scriptImport` (chapters, scanned-page reading, size limits) | None. Saved scripts are text | Medium: the same PDF may split differently. Compare on real files first |
| Script into characters and places | Project breakdown and package import judge "same name" differently (note) | One name rule, see D | None | Medium |
| Start a run | Topics and Runs each have their own form (note) | One form | None | Low |
| Setup fields | Series Setup repeats Project Setup, and several Series fields do nothing (F-0076) | One field list with options | Saved series values stay; map them on Send | Medium |
| Passing work on | Weak between Auteur, ScriptFlow and the project (note) | Add "send to" buttons. No store merge | None | Low |
| Microdrama and Series | Every series episode is treated as a vertical micro drama (F-0073) | Share the checklist; series chooses its format | Existing episodes keep their format until changed by hand | Low |

**Two buttons that make the shot list.** "Next: Storyboard" on Concept can write over your shot list (F-0004, P0; L4, L5). "Generate from Script" in Storyboard does the same job openly. **Decision: MERGE.** The Concept button only moves to the next step. No data to move. Do this in stage 0.

## D. Characters, prompts and camera words

| Pair or group | What differs | Decision and survivor | Move | Risk |
|---|---|---|---|---|
| Name matching | `castReferences` uses the exact name. `conceptMatching` and `filmingLooks` also match part of a name, so "Pip" can pull in "Pip's Mum" (**code**), F-0083 | **MERGE** on the exact-name rule, plus an explicit "other names" list | Existing shot lists stay. Report names that no longer match, do not rewrite them | Medium |
| Drawing a character | Card, "Start over", batches and agent use different prompts and lock rules (F-0407, F-0055) | **SHARE** one builder | None | Low to medium |
| Remove a reference | Agent tool removes it from shots; the page does not (note) | **SHARE** the agent's behaviour, with a confirm | None | Low |
| Shot sizes | Three word sets: `SHOT_SIZE_CHOICES` (analysis), `SHOT_SIZES` EWS to ECU (3D stage), shot type presets (**code**) | **SHARE** one table of ids with a translation for each. Keep the preset ids as master | Saved ids stay; translate when read | Low |
| Camera moves | 8 stage moves (`src/scene/stageModel.ts:236`) and a much larger preset list (`src/data/shotPresetIds.ts:20`) (**code**) | **SHARE** the same way | Same | Low |
| Microdrama lens and look lists | Own lists (**code**), no conflict warnings (note) | **SHARE** the warnings; replace lists later | Saved scene values stay | Low |
| Own picture styles and looks | Images page saves styles in browser storage (`custom_style_presets`); World, Look saves in `saved_looks_v1` with a file copy (**code**). The former can be shown as chosen yet never reach the prompt (F-0208) | **MERGE** into the look library | Copy old styles into the library once. Keep the old key | Medium |
| Prompt preview and send | The preview is not what is sent (F-0451, one reader only) | **SHARE** one builder | None | Low |

The 150 app looks and 100 Library styles stay separate (owner decision).

## E. Timelines, editors and export

| Pair or group | What differs | Decision and survivor | Move | Risk |
|---|---|---|---|---|
| Edit, Trim and Sound clip operations | Three separate split, trim and range codes: `edit-pro/editOps`, `cut-pro/editOps` (used by Trim), `sound-pro/editOps` (**code**). Sound split copies all keyframes into both halves (F-0384); Trim overwrite can overlap sounds (F-0477) | **SHARE** one core. Start from `cut-pro` (handles source in/out, speed and refusals), add linked clips from `edit-pro`. **KEEP** the three pages | None. Same timeline clips | **High.** Write tests for current behaviour first |
| Building a rough cut | One shared `applyRoughCut`, but Voice panel, ScriptFlow and the autonomous finish each gather and order the pieces (**code**). The automatic rough cut and some other outputs sort by shot number, not film order (F-0054, F-0267) | **SHARE** one gather and one order function | None | Low |
| Gap tools | Timeline gap match, and an older Gap fill that cannot be reached (note) | **MERGE** into the timeline one; remove the unreachable one after confirming it saves nothing | None | Low |
| Title drawing | Preview and export draw titles with different code (F-0028, F-0030) | **SHARE** one set of size and animation rules | None; saved titles may look different on screen | Medium |
| Export sound | Clip levels path and Sound mix path differ (note) | **KEEP** both, make results match, show which is used | None | Medium |
| XML for other editors | Review step exporters and Export page exporters (note) | **MERGE**: Review buttons call the Export page | None | Low |
| Look and LUT controls | Edit inspector, Color page, Photo each have their own (note) | **SHARE** one component and one range check | Saved clip looks stay | Low |
| Two effect systems on a clip | CSS looks and GPU effects (note) | **KEEP**, label them | None | Low |

## F. Job runners

| Runner | Own behaviour |
|---|---|
| Batch engine (`useBatchRun`) | Stop, hold, retry, checkpoint, spend check. F-0011, F-0417 |
| Project agent tool loops | Own loop (note) |
| Autonomous run | Groups of up to 8 that Stop does not stop (F-0082) |
| Bulk queue | Own number at a time, not the shared lanes (**code**) |
| Nodes | Keeps spending after you leave, no Stop (F-0040) |
| Upscale | Lost on leaving; shown twice in the Task Center; Cancel does not stop the provider (F-0102, F-0103) |
| Explainer, Reel, ScriptFlow, wizard | Results lost on leaving (F-0026, F-0065, F-0072, F-0071) |

**Decision: MERGE the running machinery. KEEP the screens.**

- **Survivor:** the batch engine with `generationLanes` for places and the Task Center for display. It is small and tested.
- **Order:** autonomous run, then agent loops, then Bulk queue, then Nodes and Upscale, then the page-held runs (their jobs move outside the page).
- **Move:** keep reading old checkpoints and bulk queue lists. Start no paid job on its own after an update.
- Stop must cancel only its own requests (F-0430).
- The season run stays as the list of episodes and uses the same runner.
- **Risk: high** (money and lost results). Move one caller at a time.

## G. Picture and video makers

| Pair or group | What differs | Decision and survivor | Move | Risk |
|---|---|---|---|---|
| Video request code | Video page and Filming each turn a model id into a request (**code**: two large files; note). Sound and burst handling differ | **SHARE** one request builder per model, which states what inputs the model takes | None | **High**: many models, none checked with real keys |
| Picture and clip routing | Nodes has its own list and Bulk queue has its own table (**code**); the queue has fewer models and no reference pictures (note) | **SHARE** the same builder | Saved node graphs keep model names; translate old names | Medium. Fixes F-0041, F-0105 |
| Choosing a model | `modelAutoSelect` (most pages) and `smartModelRouter` (Images page). A third, `routeModelsForShot` (limits filter), is called only by tests (**code**) | **MERGE**: limits filter first, content next, cost or speed last | None | Medium |
| Upscale page, Upscale node, 4x shortcut | Node has its own six models without size limits (note) | **SHARE** the Upscale page's runner | Saved nodes keep their model | Low |
| Relight: Images tab, Look Agent, Art Relight | Art Relight is free and local (note) | **KEEP** Art Relight; share one request for the other two | None | Low |
| Cut-out and fill: Layer Split, Design, others | Separate calls (note) | **SHARE** one service with one price line and limit check | None | Low |
| Design, Brand Kit, Promo, Reel, Explainer | Already share the engine and templates (note) | **KEEP**. Prefill brand colours and logo from Brand Kit. Let Design hold several designs | Current design becomes the first one | Low. See F-0021 first |

## H. Stores for assets and pictures

| Pair or group | What differs | Decision and survivor | Move | Risk |
|---|---|---|---|---|
| Two moodboards | Old flat list (`storyBible.moodboard`) and categorized board. The Moodboard page shows the old list only until the first edit (`MoodboardWorkspace.tsx:141`, **code**), then old pictures disappear from that page (F-0229). Project work still uses and adds to the old list | **MERGE** into the categorized board. The Script step tab becomes a small view of it | On open, add old items to "Uncategorized", skip duplicates by id. Keep the old list | Medium. Fix F-0001, F-0002, F-0038 first |
| Ways to list other projects' media | Asset Library, Import's library source, media bin tab, hub picker (`useLibraryPicker`) beside `useLibraryAssets` (**code**) | **SHARE** `useLibraryAssets` and one "add to project" step | None | Low |
| Reusing a character across films | Not possible outside one Series; Library entries without a picture have no action (L11) | Add "copy into this project" to the Asset Library. This is **missing**, not duplicated | Copy the card and its files; never link to the other project's folder | Medium |
| Takes and review records | Review step, Shot & Take Manager, review notes by shot (note) | **KEEP** screens; **SHARE** one take and feedback record keyed by `shotId` | Convert number-keyed feedback once, keep the old | Medium |
| Recent films | Dashboard, Projects and Team read a list cut at eight (F-0064) | **SHARE** one full list | Dropped entries cannot be put back automatically; the films are still on disk and can be opened again | Low |
| Project progress | Calculated in three places that disagree (note) | **SHARE** one function | None | Low |

## I. Screens that should really be merged

| Screens | Why | Survivor | Before removing anything | Move | Risk |
|---|---|---|---|---|---|
| Node Studio and Natron panel into the composition page | Same still-picture work with copied keyer and grade code (note). Neither file stores anything (**code**). Preview differs from render (F-0150) | Composition page (Fusion, After Effects and Nuke views stay: one model, three views) | List each tool only these two have and move it | No saved graphs to move | Low to medium. Fix F-0019, F-0020 |
| Set Design "Classic" tab into the new tabs | Second editor, second Blender exporter, second Sketchfab path, second model importer (note; `src/App.tsx:3265`) | New Set Design tabs | Move AI blockout, AI Director, sky and sun, HDRI file import, camera-move recording and render presets first. Link to the World page for World Labs | Load a Classic-made set in the new tabs and compare. Keep unknown fields | **High**. Fix F-0007, F-0081 |

## Keep apart, share a small piece

| Pages | Share |
|---|---|
| Scene Map and Set Design (two views of one set) | One size table and one lock rule. They already share data and undo (note) |
| Scene Map, Choreography, 3D Previs | The "what will change in the Storyboard" panel before sending. Choreography already has one (**note**). Previs "Frames to Storyboard" needs it (F-0050) |
| Script Cue Timeline and Shot & Take Manager | A link from a cue to its shot |
| Sound and Edit | The clip core in E |
| Scene Wall step and page | Already one part. Remove the second identical button (F-0678, one reader only) |
| Team page and Project work | Already one hub. Nothing to do |
| NotebookLM research and Script Generator Topics | One web search part |
| Character and outfit tools on the Concept page and in the sheet window | One drawn component |
| Embed demo host and SDK package host | The demo imports the package (note) |

## What I did not check

- Rows marked **note** were not checked again in code.
- No merge was tried. Risk levels are my judgement.
- Whether saved sets from the Classic tab open fully in the new tabs.
- Which tools exist only in Node Studio or Natron.
- Whether any real customer uses the web portal.
