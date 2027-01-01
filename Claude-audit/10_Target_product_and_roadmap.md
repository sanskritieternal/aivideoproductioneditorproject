# Target product and roadmap

Version 4.0.20, commit `9dfbd074`. What the app should become, and in what order to get there.

## How to read this

| Label | Meaning |
|---|---|
| **Fact** | Has a finding id, a file and line, or comes from a linked report |
| **Inference** | My conclusion from the facts |
| **Proposal** | What I suggest. Nothing here is built or tried |

- "Seen running" means L1 to L14, with stand-in providers. Nothing was checked with a real provider key.
- No time estimates. I have no basis for them.
- Your decisions are kept. Where I disagree, it is in [Questioned_decisions.md](Questioned_decisions.md).

## The target in one line

**Proposal:** one connected AI film studio for one film-maker. You take a film from idea to a delivered file in one project, you can go back and change anything without losing work, and nothing is paid for without you knowing.

**Inference:** the app already has most of the parts ([report 08](08_Film_craft_and_missing_features.md)). "Connected" is the missing word. The work is mostly in the joins, not in new pages.

## Five promises the finished app keeps

| Promise | Today (fact) |
|---|---|
| My work is never lost or swapped | Renumbering then saving overwrites pictures (F-0014, seen running L3) |
| Money stays inside my limit | The limit needs a hand-typed price (F-0010). Agents can generate with no approval (F-0037, L14) |
| A job stays with its film | A batch or Autonomous run can write into another project (F-0009, F-0011) |
| What I approve is what I get | Preview and export differ (F-0028, F-0030) |
| Nothing replaces my work without asking | A shot list can be replaced with no question (F-0004, L5) |

## Product shape

**Proposal.** Think of seven areas. They group pages; they do not remove them. The sidebar order is proposed in [report 06](06_Screens_and_UX.md).

| Area | What is in it | What merges, using [report 05](05_Overlaps_and_merge_plan.md) | Stays apart |
|---|---|---|---|
| My films | Dashboard, Projects, Team | One full film list and one progress rule | - |
| Write | Script Generator, Project script step, Auteur Script Studio, ScriptFlow, Series | One script reader. "Send to" buttons between writers. One setup field list for Project and Series | All script makers |
| Plan | Breakdown, cast, world, moodboard, Director, Scene Map, Set Design, Previs, Choreography, Cue Timeline | Two moodboards into one. Set Design Classic into the new tabs. One name rule and one camera word table | Scene Tools pages (your decision) |
| Make | Images, Video, Voice, Music, Upscale, Avatar, Nodes, Bulk queue | One request builder per model, one model table and one Auto, one job runner | All these screens |
| Finish | Edit, Trim, Sound, Color, Composite, Photo | One clip-cutting core. Node Studio and the Natron panel into the composition page | Edit, Trim and Sound |
| Check and deliver | Review, Export, Distribution | Review export buttons call the Export page | Publishing step and Distribution; "Deliver" and Export step 9 |
| Library and help | Asset Library, looks, plugins, Local AI, agents, settings, guides | Saved picture styles into the look library | App looks and Script Generator styles |

Other formats (Microdrama, Explainer, Reel Maker, Music Video, Promo, Design, Brand Kit) stay as side doors. They should share the same gate, job runner and library. Whether Microdrama moves into Series is your choice ([report 06](06_Screens_and_UX.md)).

**Only two real screen merges are proposed:** Node Studio with the Natron panel, and Set Design Classic. Their unique tools move first. Everything else is "share one part, keep the screens". Also small: the Concept "Next: Storyboard" button only moves to the next step.

## One project data model

### The rule

**Proposal:** one film is one project folder. A copy of that folder holds all the work of that film. Shared libraries are listed separately and can all be backed up in one step.

**Today (fact):** much work lives outside `project.json`, in browser storage, the app data folder or memory only ([report 03](03_Architecture_and_data.md)). The file is schema version 2 with no upgrade steps (`src/services/projectSchema.ts:13,53`). Shots already have a stable `shotId` beside the number (`src/types.ts:1932`).

### What to move to (schema version 3, proposal)

| Thing | Identified by | Lives | Change from today |
|---|---|---|---|
| Shot | `shotId`. The number is only for display | Project | Links from review, Scene Map and timeline use the id |
| Character, place, product, prop | Its own `id` | Project (a copy when reused) | Shots point by id, with "other names" for matching (today by name) |
| Picture, clip, sound | Media id plus a content fingerprint | `media/`, never overwritten | No file named by shot number or list place |
| Take and review note | `shotId` | Project | One record for Review, Shot Manager and notes |
| Script and shot list | Dated versions | Project | Compare and restore |
| Job (paid request) | Provider job id, project id, shot id | Project | Can be fetched again after a failure |
| Cost | Project, scene, shot | Project ledger | Every paid route writes to it |
| Film settings | Project | Project | Includes sequence shape and frame rate |
| Photo documents, moodboard arrows, ScriptFlow, Music Video, compositions | Project | Project | Today lost or shared between films (F-0044, F-0038, F-0338; F-0157 and F-0232 one reader only) |
| Series, Script Generator library, looks, brand kits, voice history | Own ids | App data, shared | Add one "export everything" |
| Keys and settings | - | This PC only, keys encrypted | Never inside a project |

### How to move without harm

These repeat the merge rules in [report 05](05_Overlaps_and_merge_plan.md).

1. Copy `project.json` aside before any conversion.
2. Write the new place, still read the old place.
3. Never delete or rename an old file or field in the same release.
4. Running a conversion twice changes nothing.
5. Every new saved field gets its Script Generator decision (`src/scriptgen/fieldGuide.ts`).
6. Test what an older build does with a version 3 file. This is not checked.

## The main workflow

**Proposal:** one spine. Every other page feeds it or takes from it.

```mermaid
flowchart LR
  A["Idea and script"] --> B["Cast, places, look"]
  B --> C["Shot list and plan"]
  C --> D["Pictures"]
  D --> E["Animatic"]
  E --> F["Clips and takes"]
  F --> G["Voice, music, sound"]
  G --> H["Edit and colour"]
  H --> I["Check"]
  I --> J["Export"]
  J --> K["Publish"]
  S["Series"] --> A
  L["Library"] --> B
```

| Step | Good looks like | Work packages |
|---|---|---|
| Script | One master script per film, with versions. Writers hand work to it | WP-08, WP-09, WP-43 |
| Cast and look | Right person in the right shot. Characters can come from another film | WP-01, WP-21, WP-44 |
| Shot list | Never replaced without a question. Survives renumbering | WP-02, WP-07, WP-23 |
| Pictures and clips | Price before the run, Stop, result saved at once, takes side by side | WP-14, WP-18, WP-32, WP-42 |
| Sound | Right voice for each line, no stale audio | WP-10, WP-20 |
| Edit and export | Preview equals export; no file overwritten | WP-06, WP-24, WP-26 |
| Automatic and agent runs | The same path, with the same gate, limit and project check | WP-05, WP-15 |

The eight workflows as they are today, with their faults, are in [report 04](04_Workflows.md).

## Roadmap

Packages are described in [11_Work_packages.md](11_Work_packages.md). The stages below follow its waves. Where I move something, I say so. A stage is finished only when its exit conditions are **seen running** on a throw-away profile, not only unit-tested.

```mermaid
flowchart LR
  S1["1 Keep my work"] --> S2["2 Keep my money"]
  S2 --> S3["3 Get what I approved"]
  S3 --> S4["4 One data model"]
  S4 --> S5["5 One engine underneath"]
  S5 --> S6["6 Better film tool"]
```

### Stage 1. Keep my work

**Packages:** WP-01 first (child age rule, F-0084), then WP-02 to WP-13. Start the saving and reopening journey tests of WP-38 once WP-02 and WP-04 are in. WP-38 also needs WP-15, so it finishes in stage 2.

**Exit conditions**
- A child, or a character of unknown age, never gets the underwear or swimwear wording, from any route.
- The L3 steps keep every picture. The L5 steps cannot empty a shot list. The L13 steps wipe nothing.
- Save works after each action that breaks it today (F-0001, F-0002, F-0007, F-0008, F-0091).
- Opening another project during a run changes nothing in it.
- L2 (close and reopen is identical) still passes.

### Stage 2. Keep my money

**Packages:** WP-14 to WP-20. I also move WP-36 (keys and agent safety) here from wave 4, after WP-15. An agent can run code from a folder it chooses, with no approval (F-0152, one reader only; confirm it first).

**Exit conditions**
- With an amount limit and no typed price, a run stops at the limit, or says plainly that it cannot count a model.
- The L14 steps show an approval window.
- Season and Autonomous runs stop at the limit, and Stop sends no new paid request. A provider may still charge for one already sent.
- Upscale, Nodes and video keep every result you paid for.

### Stage 3. Get what I approved

**Packages:** WP-21 to WP-30, plus WP-37 (buttons, keys, text size).

**Add to this stage (proposal; these are in no package):**

| Fault | Id |
|---|---|
| "XML for Premiere" writes a file Premiere cannot open | F-0202 |
| Premiere XML drops the sound of video clips | F-0197 (one reader only) |
| The sequence shape is forgotten; vertical films open as 16:9 | F-0185 (one reader only) |
| Handoff files round 23.976, 29.97 and 59.94 | F-0533 |
| Audio Mastering cannot work in the installed app | F-0378 |

**Exit conditions**
- A test film with titles, effects and a vertical shape looks the same in preview and in the exported file.
- Film order stays the story order after a scene is directed again.
- One exported handoff file is opened by you in the editor you actually use.
- Typing in every box named in WP-30 keeps what you typed.

### Stage 4. One data model

**Packages, in this order:** the conversion step (step 1 of WP-45), then WP-35, WP-34, WP-31, WP-32, WP-33.

**Change from report 11:** it builds the conversion step in wave 5, inside WP-45. [Report 05](05_Overlaps_and_merge_plan.md) says to build it first. I side with report 05: WP-34 moves links to `shotId`, and that needs a safe conversion.

**Exit conditions**
- Saved sample projects of the current version open with nothing missing, and converting twice changes nothing.
- A copied project folder, opened on a clean profile, holds all the work of that film.
- Two saves at once cannot lose the project file.
- A save with nothing changed is clearly faster than the 4.4 s measured with 500 shots (L12).
- The text sent to a model equals the preview.

### Stage 5. One engine underneath

**Packages:** WP-39, WP-40, WP-41, the rest of WP-45.

**Exit conditions**
- Every long job shows in Activity with its project and has Stop.
- Each model's facts and each shared rule are written once.
- The assistant can be stopped, and an unmarked agent tool fails the build.
- The two screen merges are done only after their unique tools work in the surviving screen. You agree first.

### Stage 6. A better film tool

**Packages:** WP-42 (takes and viewer), WP-43 (versions), WP-44 (reuse a character).

**Then, one at a time, your choice** (from [report 08](08_Film_craft_and_missing_features.md), not yet packaged):

1. Animatic with scratch voice and music, and MP4 export. My pick as first: it judges pacing before you pay for clips.
2. Settings stored with each clip, and "make again with one change".
3. Handoff with handles (spare frames) for FCPXML, Premiere XML and OTIO, tested in Resolve and Premiere. Only the Nuke and VFX handoff has handles today.
4. Fountain and FDX import.
5. Scene breakdown table.
6. Audio mastering with a real limiter (F-0615, one reader only). The loudness target and its measured check already exist on the Sound and Export pages; F-0378 is in stage 3.
7. Time-coded comments.
8. A disclosure summary of which shots are AI-made. Not legal advice.

**Exit condition:** you made one short film from idea to delivery, changed a scene late, and lost nothing. This needs a real provider run, which no one has done in this audit.

### Later (P3 or lower)

| Item | Priority | Note |
|---|---|---|
| Hosted web portal: new work | P3 | You decided to keep selling on the web. But the audit found money and access faults (F-0655 to F-0662, one reader only). **If anyone can pay today, check this now** ([report 09](09_Speed_security_and_tests.md), [Questioned_decisions.md](Questioned_decisions.md)) |
| Team: live presence, locks, cloud copies, review links | P3 | Not tried with a second person |
| Enterprise: accounts, roles, admin, audit trails | P3 or lower | No need for one film-maker |
| Phone viewing, outside editor plugins | P3 or lower | After a good export |

## What not to build

**Your decisions (not reopened):**

| Do not build | Decided |
|---|---|
| AAF export | 2026-12-06 |
| YouTube links or downloads in Analysis, until the legal check | 2026-12-03 |
| Watermark removal, open face swap, web login or credits in the plan 103 work | 2026-12-23 |
| A macOS build (no Mac) | 2026-12-04 |
| 8K as a generation size (it stays an Upscale step) | 2026-12-08 |
| Two voices at once in one clip, in this first version | 2026-12-10 |
| Merging pages you chose to keep apart | list in [report 05](05_Overlaps_and_merge_plan.md) |

**My proposals:**

- **No rewrite.** Keep Electron, React and the project folder. Split `App.tsx` one area at a time, late.
- **No new features before stages 1 and 2 are done.**
- **No new page** when an existing page can take the feature. Too much on screen is already a problem ([report 06](06_Screens_and_UX.md)).
- **No second copy** of a job runner, spending check, model picker, clip cutter, script reader or agent tool list.
- **No more models or providers** until the gate and the model table are in place.
- **No scheduling or call sheets.** An AI film has no shooting days.
- **No team or enterprise features** while one person uses it.

## Where I disagree with a decision or a standing design

Short pointers only. Reasons are in [Questioned_decisions.md](Questioned_decisions.md).

| Topic | Effect on this roadmap |
|---|---|
| "Limit spending" switch | Keep the switch. The page must say when the limit cannot act (WP-14) |
| Set Design kept in full as the Classic tab | The target folds it in (WP-45), only with your yes |
| Web portal keeps selling | Check money handling before anything else there |
| Auteur Script Studio and Cue Timeline kept apart | Keep them apart, but link them to the project's script and shots |

## Questions for you before the later stages

1. Is Script Generator part of Simple mode, and is Simple still the right default?
2. Should Microdrama move into Series?
3. One money unit (dollars or credits), or both?
4. Do you want the large shot viewer and one compare window?
5. May Set Design Classic and Node Studio be folded into the newer screens?
6. Can anyone buy credits on the web today?

## Limits of this report

- The target shape and data model were not built or tried.
- Stages are ordered by risk and by the "needs first" column of report 11. Packages may touch more files than listed.
- Many P2 findings behind stages 4 and 5 had one reader only. Confirm each before changing code.
