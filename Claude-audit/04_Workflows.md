# Workflows, from start to end

This report follows the main jobs you do in the app, step by step. For each job it shows the steps, where the work is saved, what was seen running, where it breaks, and a shorter way.

Related: [features and decisions](02_Features_and_decisions.md), [coverage](01_Coverage.md), [all findings](data/backlog.json), [page reports](modules/).

## How to read this

- **Read** means checked in the code (frozen copy of 4.0.20). **Seen running** is used only for the live checks L1 to L14. Those used stand-in providers, not real keys.
- **Inference** is my conclusion from the facts. **Proposal** is what I suggest. Nothing proposed here is built.
- A finding id marked **\*** had one reader only, so it has no second check. One marked **~** was only partly right on the second check. Unmarked ids were confirmed.
- File paths are under `src/`.

## The short answer

| Job | Works end to end? | Main problem |
|---|---|---|
| Idea to script | Not seen in full (only L8 and L9) | Several writing pages that do not hand work to each other |
| Script to shots | Yes by package import (L9) | An arrow button can replace the shot list |
| Shots to pictures to video | Yes, seen running (L1) | Saving after renumbering destroys pictures (L3) |
| Video to edit to export | Yes, seen running (L1) | The exported film can differ from the preview |
| Series to episode | The project is made (L10) | Several series settings never reach the project |
| Reuse in another project | Only by side routes | The Asset Library cannot add a character (L11) |
| Autonomous run | Read only | Can act on the wrong project; limit does not hold |
| Bulk queue | Read only | A paid result can land in the wrong project |

**Inference.** The straight road (import a package, make pictures, film, rough cut, export) works with stand-ins. The trouble is at the side doors: going back to change something, moving between projects, and leaving a page while work runs.

**Proposal for the order of work.**

1. Protect saved work: F-0014, F-0004, F-0005, F-0012, F-0013, F-0009, F-0011. The other top-level (P0) faults that break saving are on pages this report does not walk through: Moodboard (F-0001, F-0002), Set Design (F-0007) and Sound (F-0008).
2. Make the spending limit real: F-0010, F-0087, F-0006, F-0037. Also fix the paid Nodes run that loses its result (F-0003).
3. Add the missing hand-over buttons (sections 1, 4 and 6).

---

## 1. Idea to script

### The routes (read)

| Route | Steps you take | Where it is saved |
|---|---|---|
| Script Generator | Topics, pick a topic, then Brief, Research, Bible, Script + shots, Check, Extras, Import (`workspaces/script-generator/WizardWorkspace.tsx:49`) | Browser database `ai-video-script-generator` with a disk copy (`scriptgen/idbBackend.ts:5`, `workspaces/script-generator/useLibrary.ts:16`). Script files go to the film folder at each approval (`scriptgen/filmFolder.ts:44`). The project gets them only at Import. |
| Project work, Script step | Type, paste, import a file or a script package, or have it written | `project.json` |
| Series, step 4 | Write each episode's script | Series database `ai-video-series` with a disk copy (`series/useSeries.ts:13`) |
| Microdrama | Write the parts, then save as the project script | The project |
| ScriptFlow Gen | Paste or load, split into scenes | This computer's browser storage only, not the project (F-0338~) |
| Auteur Script Studio | Write with named sections | The project, but cut off from its script and shots (F-0126\*) |

### Seen running

- A weak AI answer ("ok" for every field) stopped Run all at the brief, changed nothing and named each refused field (L8).

### Where it breaks or needs manual copying

| Problem | Ids |
|---|---|
| Changing the number of growing chapters deletes written chapters, no question | F-0005 |
| An AI answer overwrites what you typed while it worked | F-0069 |
| Leaving the wizard during Run all can lose finished steps | F-0071 |
| AI fill replaces the look you or your channel chose | F-0097~ |
| Auteur: script must be copied in and out by hand | F-0126\* |
| ScriptFlow: work does not travel with the project; leaving while it runs loses late prompts and the scene-to-clip links (filmed clips stay in Media) | F-0338~, F-0072 |
| Series script writer gets only the last cliffhanger, not the story facts so far | F-0352\* |
| A duplicated film writes its script text files over the original's files on disk (the film inside the app is untouched) | F-0327~ |

### Proposed shorter flow

You decided that ScriptFlow Gen and Auteur stay separate pages. This keeps them.

1. Give each writing page two buttons: **Take the project's script** and **Send to the project**. Sending shows old and new text before it replaces anything.
2. Save ScriptFlow work inside the project.
3. Keep running AI jobs outside the page, so leaving is safe.

---

## 2. Script to shots

### The routes (read)

| Route | What you press | What it does |
|---|---|---|
| Script Generator | Step 7, Import | Writes brief, research, bible, script and shots into a new or open project |
| Project work | Analyze Script, then on Concept either **Generate from Script** in Storyboard or **Next: Storyboard** | Analyze makes character and place cards. The other two write the shot list (`workspaces/ProjectHubWorkspace.tsx:3423`). |
| Director | Plan a scene | Writes shots for that scene |
| ScriptFlow Gen | Send to Storyboard | Asks: replace, or add after (`workspaces/ScriptFlowWorkspace.tsx:372`) |
| Scene Map, Previs | Send all to storyboard, Frames to Storyboard | Change existing shots |
| Setup or Script step | Import a script package | Fills the project from a folder |

All of these save in `project.json`. Autosave runs only once the project has a folder (`App.tsx:4312`).

### Seen running

- Three full sample packages imported with nothing ignored (L9).
- With pictures present, **Next: Storyboard** on Concept asks before it replaces the list (L4).
- With a hand-written list that has no pictures, the same button asked nothing. 4 shots became 0 after an unusable AI answer (L5).

### Where it breaks

| Problem | Ids |
|---|---|
| The arrow button that looks like "go to next step" writes a new shot list | F-0004 (L4, L5). The question only looks for pictures or clips (`ProjectHubWorkspace.tsx:3438`). Undo (Ctrl+Z) or the project menu's Earlier versions can often bring the list back. |
| Analyze Script again deletes cards it takes for doubles ("Kitchen - Day" and "Kitchen - Night"), with their pictures | F-0057 |
| Directing a scene again keeps the old shot type, camera and light; the animatic and rough cut can then play scenes out of order | F-0053~, F-0054 |
| A new list for one scene overwrites work done in other scenes meanwhile | F-0061 |
| A revised film imported again puts old pictures and voices on the wrong shots. Wrong pictures and clips are marked "Out of date"; wrong voices are not | F-0098~ |
| Scene Map and Previs can change the wrong shot or replace sketches | F-0066, F-0068, F-0050~ |

### Proposed shorter flow

1. **Next** buttons only change the page. Only a button that says it makes shots may make shots.
2. Before any shot list is replaced, keep a dated copy of that list and offer to restore only the list. Today's Undo and Earlier versions are wider tools.
3. On re-import, match shots by a lasting id, not by number. Show what changed. Shots already get a lasting id (`services/shotIdentity.ts:5`).

---

## 3. Shots to pictures to video

### Steps (read)

1. Concept: make pictures of characters, places and props.
2. Storyboard: make a frame per shot.
3. Filming: make a clip per shot.
4. Review: check the clips.

Files are saved in the project folder by **shot number**: `media/images/storyboards/shot_NN_image` and `media/videos/storyboards/shot_NN_video` (`services/projectService.ts:519-569`). `project.json` points to them.

### Seen running

- Script, cast and shots gave 4 pictures, 3 clips and a film (L1). After close and reopen all were identical (L2).
- **Fail, most serious:** add an extra shot after shot 1, save three times. The old shot 3 picture was gone from the folder, and shots 3 and 4 showed the same picture (L3, F-0014).
- The text model answered "ok." as the motion prompt. The clip request was sent with that and without the shot's own action (L7).
- With 500 shots, pages open in 1.4 s or less. A save takes 5.9 s, and 4.4 s again with nothing changed (L12).

### Where it breaks

| Problem | Ids |
|---|---|
| Renumbering then saving destroys pictures | F-0014 (L3) |
| Changes to light, lens, wardrobe or film look are not sent when a picture is made again | F-0058 |
| Similar names send the wrong character or place picture | F-0083 |
| A locked character is still regenerated | F-0055 |
| Some video models are always asked for 16:9 | F-0104 |
| A long chained shot repeats the line in every clip; a failure throws paid clips away | F-0059~, F-0060 |
| A batch keeps running after you open another project | F-0011 |
| One missing media file makes every save fail | F-0091 |

Model and prompt detail is in [07_AI_prompts_and_models.md](07_AI_prompts_and_models.md).

### Proposed shorter flow

The steps are sound, and run controls per shot, scene and project are your decision. So the proposal is about safety.

1. Name files by the lasting shot id the app already has (`services/shotIdentity.ts:125`), not by shot number. Do this first.
2. One "what is missing" button per scene: makes only missing frames, then missing clips, with one price question.
3. Refuse an AI answer that is too short to be a prompt (L7).

---

## 4. Video to edit to export

### Steps (read)

There are four ways to put clips on the Timeline:

| Where | Button |
|---|---|
| Filming (narrator panel) | Assemble rough cut |
| Review | Export to Timeline (offers replace or add after, `App.tsx:9837`) |
| ScriptFlow Gen | Assemble rough cut |
| Autonomous run | Done by the run (`services/autonomousFinish.ts:102`) |

Then: Edit, and the Export page (also Export as step 9, which you decided to keep). The Timeline is saved in `project.json`. The export queue is saved in browser storage for the whole app, not per project (`workspaces/export-pro/exportStore.ts:10`).

### Seen running

- Rough cut of 3 clips with 1 subtitle, then a 1080p H.264 file of 14.9 MB (L1).
- One rough cut stored each clip three times on disk. `project.json` did not use one of the copies (L6).

### Where it breaks

| Problem | Ids |
|---|---|
| Title size, animation and movement differ from the preview | F-0028, F-0030 |
| Black-and-white and LUT 0% export wrongly | F-0029 |
| A new export deletes the earlier file of the same name first | F-0031 |
| Effects export can hang, or use the low-resolution proxy | F-0032, F-0033 |
| Old queued jobs render the project that is open now, with the old name and folder | F-0199 |
| Edit forgets the frame shape; vertical films open as 16:9 | F-0185\* |
| Cut order follows shot numbers, not film order | F-0267 |
| Replace can show one shot twice after renumbering | F-0272 |
| XML for Premiere from Review cannot be opened by Premiere | F-0202 |

### Proposed shorter flow

1. One rough-cut function behind all four buttons, using film order and storing each clip once.
2. The frame shape of the project sets the Edit sequence and the export.
3. Each export job remembers its project. Never delete an old file before the new one is finished.

---

## 5. Series to episode

### Steps (read)

1. Series page: setup, world, cast, then a script for each episode. Saved in the series database.
2. **Send episode**: pick or reuse a folder. The open project is saved and a new one is made (`series/SeriesBuilder.tsx:119-150`).
3. The new project has script, cast, looks, world part and setup. It has **no shots** (`series/sendEpisode.ts`, `buildEpisodeProject`).
4. In Project work you make shots, pictures and clips, then edit and export.

The **season run** does this for many episodes: script (first, if it is missing), send, setup, shots, then the autonomous run for pictures, clips and review (`series/seasonRun.ts:5`). Its progress is held in memory (`series/seasonRunStore.ts:10-12`). **Inference:** closing the app loses the run's place, though the made projects stay.

### Seen running

- Series, cast, place, script, Send episode 1: its own project with cast, place, outfit, style, format and script (L10). The season run was not run.

### Where it breaks

| Problem | Ids |
|---|---|
| A 16:9 series is still written and reviewed as a vertical micro drama | F-0073 |
| The folder chosen at the first send is not remembered | F-0074 |
| The series spending limit does not limit the episode project; voice mode, narrator, chaining, one voice and kind of music do nothing | F-0075, F-0076 |
| Carried looks and time skips never reach the episode project | F-0077, F-0078 |
| Cast without a picture get a new face, and a new cost, each episode | F-0350\* |
| Season run: with Pause set to Never, the limit does not hold inside an episode; Resume cannot work after a failed send, script or shots step; two runs can start | F-0006, F-0347, F-0348 |
| Season run writes plain scripts in an Auteur-only series | F-0349 |
| Final automatic video loses its ending with an intro or end card | F-0080 |

### Proposed shorter flow

1. Before Send, one screen: what will be copied, what is missing (cast pictures, folder), and the price.
2. Every Setup field is either written into the project or removed from the page.
3. Send, then offer **Make shots now** so you do not walk the Script and Concept steps again.
4. Save the season run's place to disk. New items from an episode stay offered, never added on their own, as you decided.

---

## 6. Using a character or asset in another project

### Routes that exist (read)

| Route | What moves | Limit |
|---|---|---|
| Series | Cast, places, looks, voices | Only inside one series |
| Series page: **Start from the open project** (`series/SeriesBuilder.tsx:191`) or **Take cast from the open project** (`series/CastStep.tsx:92-110`) | Cast, places, props with pictures | A detour: make a series just to move a character |
| Script Generator channel: **Take ... from the open project** | Name, description, picture (`ChannelPage.tsx:273`). At import it only fills missing pictures of characters with matching names (`scriptgen/channels.ts:235-244`). | Not the outfits or voice |
| Project Setup: **Copy from another project** | Settings only | No characters or media |
| Import page, Library source | Pictures, clips and sounds into the media list (`App.tsx:5508`) | Media only, not a character |
| Asset Library | Look, Photo, download, convert | No "Add to this project" (F-0124\*) |

### Seen running

- The Library shows characters, places and props of other recent projects. One without a picture offers no action. One with a picture offers only media actions. Nothing puts the character into the open project (L11). The live note said reuse works only inside one Series. The channel and series detours above were found by reading and were not tried live.

### Where it breaks

- You retype or re-make the character, outfits and voice. A re-made picture costs money and may show a different face.
- The Projects page keeps only eight films (F-0064, `App.tsx:3358`). **Inference:** the Library, which reads the recent list, can only offer those.
- Removing an outfit photo and saving twice can destroy a different photo (F-0092). Fix this before copying outfits around.

### Proposed shorter flow

1. In the Asset Library, on a character, place or prop: **Add to this project**. It copies name, description, outfits, voice, locks and picture files into the project folder.
2. If the name already exists, ask: keep, replace, or add as new.
3. Use the same copy code for series cast and channel characters.
4. Keep all films in the recent list, not eight.

---

## 7. Autonomous runs

### Steps (read)

1. Choose projects on the Projects page and start the run.
2. For each project (`services/autonomousProject.ts`): open it, import the script folder if there are no shots, make reference pictures, frames, clips, narration, soundtrack, rough cut, final render, then save the output and a report next to the script.
3. It only does what is missing, saves as it goes, and waits for you when a step fails.

Saved: media in each project; output beside the script folder; the folder links in browser storage (`hooks/useAutonomousRun.ts:21-26`). The queue itself is in memory only, so closing the app drops it.

### Seen running

- The run itself was not run live. A related check: in a fresh session, agent tools made pictures and clips with no approval dialog (L14, F-0037).

### Where it breaks

| Problem | Ids |
|---|---|
| After waiting for you, the run can carry on inside another project | F-0009 |
| Spending limit not obeyed for pictures and clips; limit needs hand-typed prices | F-0087, F-0010 |
| Stop lets the rest of the current group (up to 7 more) still be sent and billed. Pause is not a fault | F-0082~ |
| Narration records the characters' own lines in the narrator voice | F-0106 |
| A thrown error parks the project and starts the next one, without waiting | F-0400\* |
| Export size stays old after the frame shape changes | F-0268\* |
| The assistant can approve its own paid step | F-0399\* |

### Proposed shorter flow

1. Before start: a list of what each project is missing and an estimated cost, with one limit for the whole run.
2. Check the open project and the limit before every paid call.
3. Save the queue to disk, so it can resume after a restart.

---

## 8. Bulk queue

### Steps (read)

1. Paste or load prompts, choose a route and settings.
2. Run. Each row is one request.
3. Results go to the media list of the project, and to the Timeline if ticked.

The list is saved as `bulk-queue.json` in the project folder, or in browser storage with no folder (`services/projectQueueFiles.ts:10`, `services/bulkQueue.ts`). Switching project stops the queue (`App.tsx:8349`).

### Seen running

- Not run live.

### Where it breaks

| Problem | Ids |
|---|---|
| Switch project mid-run: the paid clip lands in the other project, the old row says error, you may pay again | F-0139 |
| Rows added while it runs are generated without a confirm | F-0140 |
| A spending limit ends the run and the page reports success | F-0142 |
| Retry re-queues a finished row even if you press Cancel | F-0143 |
| Cancel also cuts off unrelated requests elsewhere | F-0430 |
| The page redraws without end once it has rows | F-0141 |

It has no start frame or reference picture per row ([page report](modules/BULK_QUEUE.md)). **Inference:** to film a project's shots, the Filming batch buttons are the better tool.

### Proposed shorter flow

1. Each running row remembers its project, and its result goes back there.
2. **Take rows from this project's shots**, with their frames, and put results back on the same shots. This removes copying prompts by hand.
3. Share one limit on jobs at once with the rest of the app.

---

## What was not checked

- Nothing used a real provider key.
- Autonomous run, season run, bulk queue, ScriptFlow, Auteur and the Script Generator's full seven steps were not run live. Sample packages were imported (L9).
- Most claims here rest on reading the code. Where a row cites a finding, its full evidence is in [data/backlog.json](data/backlog.json).
