# Work packages

Frozen copy: commit 9dfbd074, version 4.0.20. This file is for an AI coding agent that does the work, and for you to choose the order.

## How to read this

| Kind | What it means here |
|---|---|
| Fact | The finding ids and the file names. File names were checked to exist in the frozen copy. Full finding text is in [data/backlog.json](data/backlog.json) |
| Proposal | Every goal, step, risk, test and "done when" below. Nothing here has been built or tried |
| Inference | The grouping, the order and the "runs beside" column. They rest on the files listed. A fix may touch more files than listed |

- A test marked **new** does not exist yet.
- L1 to L14 are the checks seen running with stand-in providers, as used in [report 04](04_Workflows.md).
- A step is a starting point. Read the finding first, then the code.
- These findings had a second check that agreed only **partly**. In [data/backlog.json](data/backlog.json), their `whatHappens` text says what is and is not true. Read it and reproduce them before fixing: F-0015, F-0035, F-0044, F-0045, F-0050, F-0053, F-0056, F-0059, F-0062, F-0082, F-0086, F-0088, F-0097, F-0098, F-0107.
- P2 and P3 ids in waves 4 and 5 are examples chosen from [data/backlog.json](data/backlog.json). Many were read by **one reader only**. Confirm each before changing code.
- Nothing was checked with a real provider key.
- No time estimates. I have no basis for them.

## Order, in short

1. **Wave 1** stops your work being lost. One exception goes first: WP-01, the child age rule. It is small, and [report 09](09_Speed_security_and_tests.md) argues it matters most. That is my recommendation, not a fact.
2. **Wave 2** stops money being wasted.
3. **Wave 3** fixes wrong results and broken controls.
4. **Waves 4 and 5** are P2 themes and improvements. Start them when waves 1 and 2 are done. Some also need a wave 3 package first (see "Needs first").

## Rules for every package

These come from `CLAUDE.md` in the repository.

- Run `git status` first. Other sessions may edit the same folder. Stage only your own files.
- Write a failing test first, then fix. Do not weaken an existing limit test.
- Run `npm test`, `npx tsc -p tsconfig.build.json --noEmit` and `npm run build`.
- Check it in the running app on a **throw-away profile** with stand-in providers, not your everyday editor. Say what was seen and what was only unit-tested.
- Update the row in `tracker/APP.md` or `tracker/SCRIPT_GENERATOR.md`, then run `npm run tasks`.
- A changed page needs its guide in `docs/pages/` updated.
- A new saved field needs a decision in `src/scriptgen/fieldGuide.ts`.
- A change to saved data must open old projects, and must not delete old files or fields in the same release.
- Do not push, release or tag without your word.
- Keep your earlier decisions: the separate pages stay separate, and "Unlimited" stays the default spending setting ([report 07](07_AI_prompts_and_models.md), part 7).

## All packages

"Beside" answers one question: does it share a listed file with another package of the same wave? "yes" means no shared file. The "Needs first" column still applies.

| WP | Wave | What it does | Findings | Needs first | Beside |
|---|---|---|---|---|---|
| WP-01 | 1 | Child age rule | F-0084 | - | yes |
| WP-02 | 1 | Save never overwrites or stops | 5 ids | - | no: shares files with WP-03 |
| WP-03 | 1 | No bad media address can stop a save | 7 ids | WP-02 | no: shares files with WP-02 |
| WP-04 | 1 | Project folder choice, closing and recent films | F-0012, F-0013, F-0090, F-0064 | WP-02 | no: shares files with WP-12 |
| WP-05 | 1 | Running jobs stay with their project | F-0009, F-0011, F-0082 | - | yes |
| WP-06 | 1 | Export never destroys a file or hangs | F-0031, F-0032 | - | yes |
| WP-07 | 1 | Ask before replacing in Project work | 8 ids | WP-02 | yes |
| WP-08 | 1 | Script Generator wizard keeps your work | F-0005, F-0069, F-0071 | - | yes |
| WP-09 | 1 | Work stays when you leave a page | F-0015, F-0034, F-0065, F-0072 | WP-05 | yes |
| WP-10 | 1 | Voice keeps scripts and uses the right voice | F-0107, F-0108, F-0106 | WP-09 | yes |
| WP-11 | 1 | Explainer keeps paid results | F-0026, F-0027 | WP-05 | yes |
| WP-12 | 1 | Photo documents are safe | F-0044, F-0046, F-0047 | WP-04 | no: shares files with WP-04 |
| WP-13 | 1 | Other one-click replacements and plugin storage | F-0021, F-0050, F-0048 | - | yes |
| WP-14 | 2 | Spending limit that works, one price rule | F-0010, F-0087, F-0088 | WP-05, WP-07 | no: shares files with WP-16 |
| WP-15 | 2 | Agent tools cannot spend without approval | F-0037, F-0045, F-0086 | WP-14 | yes |
| WP-16 | 2 | Series spending limits are real | F-0006, F-0075 | WP-14 | no: shares files with WP-14 |
| WP-17 | 2 | Nodes runs keep what you paid for | 6 ids | WP-05, WP-14 | yes |
| WP-18 | 2 | Video: keep paid parts, right shape, right references | F-0060, F-0059, F-0104, F-0105 | WP-14 | yes |
| WP-19 | 2 | Upscale keeps results and really cancels | F-0100, F-0101, F-0102, F-0103 | WP-14 | yes |
| WP-20 | 2 | No stale voiceover, no undone default | F-0016, F-0099 | - | yes |
| WP-21 | 3 | Characters matched correctly and left alone | F-0083, F-0085, F-0055 | WP-01, WP-07 | yes |
| WP-22 | 3 | Directing and storyboard results are what you chose | 5 ids | WP-02, WP-07 | yes |
| WP-23 | 3 | Scene Map links and sends the right shot | F-0066, F-0067, F-0068 | WP-02 | no: shares files with WP-24, WP-27 |
| WP-24 | 3 | Edit timeline cuts and undo | 5 ids | - | no: shares files with WP-23, WP-27 |
| WP-25 | 3 | Compositing shows the right frames | F-0018, F-0019, F-0020 | - | yes |
| WP-26 | 3 | Export matches the preview | F-0028, F-0029, F-0030, F-0033 | WP-06 | yes |
| WP-27 | 3 | Import of camera and large files | F-0035, F-0036 | WP-02 | no: shares files with WP-23, WP-24 |
| WP-28 | 3 | Series choices reach the episode | 6 ids | WP-16 | yes |
| WP-29 | 3 | Script Generator keeps your look and matches shots | F-0097, F-0098 | WP-02 | yes |
| WP-30 | 3 | Typing is never changed under your hands | F-0017, F-0070, F-0079 | - | yes |
| WP-31 | 4 | Never change your words or pictures silently | 9 ids | WP-22 | no: shares files with WP-32, WP-33 |
| WP-32 | 4 | Paid jobs can always be fetched again | 10 ids | WP-14, WP-19 | no: shares files with WP-31, WP-33 |
| WP-33 | 4 | The remaining spending paths | 17 ids | WP-14, WP-15, WP-17 | no: shares files with WP-31, WP-32, WP-34, WP-35 |
| WP-34 | 4 | Results, edits and links stay in the right place | 22 ids | WP-02, WP-05, WP-09 | no: shares files with WP-33, WP-35, WP-36, WP-37, WP-38 |
| WP-35 | 4 | Save safety, second layer | 14 ids | WP-02, WP-03, WP-04 | no: shares files with WP-33, WP-34, WP-36, WP-37, WP-38 |
| WP-36 | 4 | Keys and agent safety | 7 ids | WP-15 | no: shares files with WP-34, WP-35, WP-37 |
| WP-37 | 4 | Buttons, keys, text size and modes | 8 ids | WP-12 | no: shares files with WP-34, WP-35, WP-36 |
| WP-38 | 4 | Journey tests and a trustworthy screen audit | F-0473, F-0475, F-0693, F-0694 | WP-02, WP-04, WP-15 | no: shares files with WP-34, WP-35 |
| WP-39 | 5 | One paid job runner and one model table | 5 ids | WP-32, WP-33, WP-34 | yes |
| WP-40 | 5 | Shared rules underneath the pages | F-0407, F-0384, F-0477, F-0182 | WP-21, WP-24, WP-34 | yes |
| WP-41 | 5 | Smaller, safer agent tool list and a stoppable assistant | F-0113, F-0116, F-0111, F-0112 | WP-09, WP-15 | yes |
| WP-42 | 5 | Takes, viewer and clear messages | F-0375, F-0586 | WP-22, WP-39 | no: shares files with WP-43 |
| WP-43 | 5 | Versions, replace window and revision safety | - | WP-07, WP-34 | no: shares files with WP-42 |
| WP-44 | 5 | Reuse a character in another film | F-0124 | WP-02, WP-04, WP-21 | no: shares files with WP-45 |
| WP-45 | 5 | Stores, screen merges and splitting App.tsx | F-0229, F-0148, F-0150 | WP-03, WP-34, WP-38 | no: shares files with WP-44 |

**Files that many packages share.** `src/App.tsx` (11,070 lines), `src/services/projectService.ts`, `src/workspaces/ProjectHubWorkspace.tsx` and `src/workspaces/project-hub/useConceptPhase.ts`. Let only one package at a time edit each of them, and merge before the next one starts.

**Check of coverage.** All 108 P0 and P1 findings (F-0001 to F-0108) are in waves 1 to 3, each in exactly one package. The generator of this file checked that.

## Wave 1. Stop losing work

### WP-01. Child age rule

**Goal.** A child is never drawn in underwear or swimwear, whatever box holds the age.

**Findings.** F-0084 (P1)

**Files.** `src/workspaces/project-hub/referencePrompts.ts`

**Steps.**

1. Read the Age field first. Ignore ages found in the backstory.
2. When the age is unknown or unclear, use the clothed outfit mode.
3. Take "kind" off the child word list, or use it only for German text.
4. Check that the single button, batches and agent all reach this rule (see F-0407).

**Depends on.** Nothing.  
**Risks.** Adults may get the outfit mode more often. That is the safe side.  
**Tests to add.** **new** `referencePrompts.test.ts`: age only in the Age field; Hindi and English cases; "a kind baker in his fifties".  
**Done when.** No route can send the base-layer wording for a character who is a child or of unknown age.  
**Run beside others?** Yes, within its wave.

### WP-02. Save never overwrites or stops

**Goal.** Saving keeps every picture, clip and recording, even after renumbering or a missing file.

**Findings.** F-0014 (P0), F-0092 (P1), F-0093 (P1), F-0091 (P1), F-0094 (P1)

**Files.** `src/services/projectService.ts`

**Steps.**

1. Write the failing test first: insert a shot, save twice, reopen, compare every file.
2. Name media files by a lasting id (`shotId`) plus a content fingerprint, not by number or list place. Never rename or delete an old file.
3. Before writing media paths, remove all old path fields from the record, so removed media stays removed.
4. A missing source file keeps its saved path, is listed to the user, and never stops the save.
5. Keep the media item id on the shot, so narration is found again.

**Depends on.** Nothing.  
**Risks.** **High.** This is the save path. Old projects with numbered names must still open. Copy a real project before trying it.  
**Tests to add.** `projectService.test.ts`: renumber then save twice; remove a list item then save twice; remove, reopen; one file missing; voiceover found after reload.  
**Done when.** The sequence seen running as L3 keeps all pictures, and old sample projects open unchanged.  
**Run beside others?** No. It shares files with WP-03.

### WP-03. No bad media address can stop a save

**Goal.** Every new picture or sound is a real stored file at once, so one bad address cannot block saving.

**Findings.** F-0001 (P0), F-0002 (P0), F-0007 (P0), F-0008 (P0), F-0095 (P1), F-0038 (P1), F-0081 (P1)

**Files.** `src/services/projectService.ts`, `src/workspaces/MoodboardWorkspace.tsx`, `src/workspaces/SetDesignWorkspace.tsx`, `src/workspaces/sound-pro/engine/runtime.ts`, `src/services/replicateService.ts`, `src/utils/fileUrl.ts`

**Steps.**

1. In the save media loop, catch one unreadable item, keep its record, save the rest and warn.
2. Moodboard: download web pictures through the main process; keep uploads as files; do not release an address that a copy or Undo still needs.
3. Set Design: once Media holds an address, do not release it. Add finished 3D results with the shared `object.add_model` command and check the project is the same.
4. Sound mixdown: build the address with `fileUrlOf` and set the file path. Repair already broken items on open.
5. Replicate: always download the output.
6. Write and read Moodboard arrows.

**Depends on.** WP-02  
**Risks.** Projects already holding a dead address must still open and save.  
**Tests to add.** Save tests with a web picture, a dead blob address and a Windows path; Moodboard arrow round trip.  
**Done when.** Each of the listed actions, then save, close and reopen, keeps everything.  
**Run beside others?** No. It shares files with WP-02.

### WP-04. Project folder choice, closing and recent films

**Goal.** Choosing a folder or closing the window never destroys work, and old films stay listed.

**Findings.** F-0012 (P0), F-0013 (P0), F-0090 (P1), F-0064 (P1)

**Files.** `src/App.tsx`

**Steps.**

1. "Not now" on an occupied folder returns and changes nothing.
2. For a never-saved project, treat the folder choice as the first save and clear nothing.
3. On close, if the save failed or there is no folder, show Save, Close anyway, Cancel. Pause the timeout while saving.
4. Keep all recent films; let the Dashboard show the newest six.

**Depends on.** WP-02  
**Risks.** `src/App.tsx` holds the project lifecycle. Change only these paths.  
**Tests to add.** **new** tests for the folder choice (empty, occupied, never saved) and the close answer. Move the logic into a small module so it can be tested.  
**Done when.** L13 no longer wipes anything, and a ninth film stays on the Projects page.  
**Run beside others?** No. It shares files with WP-12.

### WP-05. Running jobs stay with their project

**Goal.** A batch or Autonomous run never writes into, or pays for, another project. Stop really stops.

**Findings.** F-0009 (P0), F-0011 (P0), F-0082 (P1)

**Files.** `src/services/autonomousProject.ts`, `src/hooks/useBatchRun.ts`

**Steps.**

1. Give each run the id of its project. Check it before every step, group of shots, write and export.
2. On project change, hold all batches and open shot runs with a clear message.
3. Give the Autonomous run its own cancel signal and pass it into the generation calls (or send one shot per call).
4. Say that the provider may still charge for a request already sent.

**Depends on.** Nothing.  
**Risks.** Old checkpoints must still load. Nothing may start by itself after an update.  
**Tests to add.** `autonomousProject.test.ts`: switch project while waiting; Stop inside a group. **new** `useBatchRun.test.ts`: switch project mid-batch.  
**Done when.** Switching project mid-run sends no more requests and writes nothing into the new project.  
**Run beside others?** Yes, within its wave.

### WP-06. Export never destroys a file or hangs

**Goal.** An export never deletes an earlier file first, and a short sound cannot freeze it.

**Findings.** F-0031 (P1), F-0032 (P1)

**Files.** `electron/ffmpeg-handler.js`, `electron/fx-bake.js`

**Steps.**

1. Render to a temporary file; rename over the target only after verification.
2. If the name exists, add a number or ask. Refuse an output equal to a source.
3. In the frame pipe, wait for drain, process close or input error, and return the FFmpeg message.
4. Pad the sound, or limit by frame count, instead of relying on `-shortest`.

**Depends on.** Nothing.  
**Risks.** Temporary files left after a crash need cleaning.  
**Tests to add.** `fx-bake.test.js`: sound shorter than picture. **new** handler test: failed export keeps the old file.  
**Done when.** A failed or repeated export leaves the earlier file in place, and the effects export finishes or reports an error.  
**Run beside others?** Yes, within its wave.

### WP-07. Ask before replacing in Project work

**Goal.** No button or second run replaces script, shot list, cards, outfits or pictures without a question and a way back.

**Findings.** F-0004 (P0), F-0056 (P1), F-0057 (P1), F-0061 (P1), F-0063 (P1), F-0089 (P1), F-0096 (P1), F-0051 (P1)

**Files.** `src/workspaces/project-hub/ConceptPhase.tsx`, `src/workspaces/project-hub/useMoodboard.ts`, `src/workspaces/project-hub/useScriptBreakdown.ts`, `src/workspaces/project-hub/useConceptPhase.ts`, `src/workspaces/ProjectHubWorkspace.tsx`, `src/data/sceneWallTypes.ts`, `src/components/ExtraAssetsSection.tsx`

**Steps.**

1. "Next: Storyboard" only changes the page.
2. Build one "keep, add or replace" question and keep a dated copy before replacing. Use it for script, shot list and outfits.
3. Analyze Script and Scene Wall sync never merge or drop existing or hand-made cards.
4. Apply results inside the state update on the newest list (new shot list for a scene, marketing pictures).
5. Record inpaint results with `applyShotVersion`.

**Depends on.** WP-02  
**Risks.** Large files. Copies kept for Undo make the project file bigger.  
**Tests to add.** Tests for: Next with a hand-written list; second analyze; second scene list while other scenes change; inpaint then reopen.  
**Done when.** L5 (4 shots became 0) cannot happen, and every replacement can be undone or restored.  
**Run beside others?** Yes, within its wave.

### WP-08. Script Generator wizard keeps your work

**Goal.** The wizard never drops chapters or typed text, and leaving it loses no finished step.

**Findings.** F-0005 (P0), F-0069 (P1), F-0071 (P1)

**Files.** `src/workspaces/script-generator/ScriptStep.tsx`, `src/workspaces/script-generator/BibleStep.tsx`, `src/workspaces/script-generator/WizardWorkspace.tsx`, `src/workspaces/script-generator/RunAllPanel.tsx`

**Steps.**

1. Apply the chapter number only on Enter or leave; ask and name the chapters that would go; remap scene drafts.
2. Merge an AI answer into the newest run, only the part that was drafted.
3. Keep running jobs in a store outside the page, keyed by film; refuse a second one; refuse to save a copy older than the saved one.

**Depends on.** Nothing.  
**Risks.** Older saved runs must still open.  
**Tests to add.** **new** tests: lower chapter count; type while drafting; leave and return during Run all.  
**Done when.** Typed text and finished steps survive all three cases.  
**Run beside others?** Yes, within its wave.

### WP-09. Work stays when you leave a page

**Goal.** Chat, Images, Reel Maker and ScriptFlow keep their text and running results when you change page.

**Findings.** F-0015 (P1), F-0034 (P1), F-0065 (P1), F-0072 (P1)

**Files.** `src/components/AIAssistant.tsx`, `src/workspaces/ImageGenerationWorkspace.tsx`, `src/reel/ReelMakerWorkspace.tsx`, `src/workspaces/ScriptFlowWorkspace.tsx`

**Steps.**

1. Make one small per-project store for page drafts and running jobs. Reuse what the Bulk queue or Layer split already does.
2. Move each page onto it, one at a time.
3. Tie each job to its project (same rule as WP-05).
4. Save the text parts so they survive a restart.

**Depends on.** WP-05  
**Risks.** Moving async code can leave two writers. Move one page per change.  
**Tests to add.** Per page: leave during a stand-in run, return, result is there; restart keeps the draft.  
**Done when.** All four pages pass that test.  
**Run beside others?** Yes, within its wave.

This package may be split into four agents after step 1, one per page.

### WP-10. Voice keeps scripts and uses the right voice

**Goal.** Voice work survives a page change, dubbing places line by line, and characters are not read by the narrator.

**Findings.** F-0107 (P1), F-0108 (P1), F-0106 (P1)

**Files.** `src/workspaces/VoiceStudioWorkspace.tsx`, `src/services/narratorVoice.ts`

**Steps.**

1. Keep text, clips and dub state above the page and save the draft. Save each clip to history when made.
2. When a dub is active, make one clip per dub line.
3. Leave on-screen speaker lines out of narrator recording, or give each its character voice.

**Depends on.** WP-09  
**Risks.** Voice history is shared by all projects. Do not rewrite it.  
**Tests to add.** `narratorVoice.test.ts`: speaker shot not recorded by narrator. **new** one-speaker dub to placement.  
**Done when.** A one-speaker dub lands line by line, and leaving the page loses nothing.  
**Run beside others?** Yes, within its wave.

### WP-11. Explainer keeps paid results

**Goal.** Explainer runs continue when you leave, and no paid picture, clip or voice is deleted without a question.

**Findings.** F-0026 (P1), F-0027 (P1)

**Files.** `src/explainer/ExplainerWorkspace.tsx`

**Steps.**

1. Keep the run outside the page, as AI Clipping does, and save each result to the draft as it arrives.
2. Before Plan again, language or shape change: ask and say how many items would go. Keep pictures of unchanged scenes.

**Depends on.** WP-05  
**Risks.** Drafts saved in the current form must still load.  
**Tests to add.** **new** tests: leave during run; change language with finished media.  
**Done when.** Neither action loses a finished file.  
**Run beside others?** Yes, within its wave.

### WP-12. Photo documents are safe

**Goal.** Photo work is saved, closing a tab asks, and Ctrl+W does not close the app.

**Findings.** F-0044 (P1), F-0046 (P1), F-0047 (P1)

**Files.** `src/workspaces/PhotoWorkspace.tsx`, `src/App.tsx`, `electron/main.js`

**Steps.**

1. Save documents (layer PNGs plus a description) in the project folder and autosave.
2. Ask before closing a changed tab.
3. Handle Ctrl+W on the page and set an app menu without window-close and reload shortcuts (also F-0426, one reader).

**Depends on.** WP-04  
**Risks.** A new saved part: check the Script Generator field rule. Large layers need care.  
**Tests to add.** Save and reload of a two-layer document; close with changes.  
**Done when.** A document survives a restart, and Ctrl+W closes only the document.  
**Run beside others?** No. It shares files with WP-04.

F-0047 was read, not tried. Try it first.

### WP-13. Other one-click replacements and plugin storage

**Goal.** Design templates, Previs sketches and plugin installs never destroy work silently.

**Findings.** F-0021 (P1), F-0050 (P1), F-0048 (P1)

**Files.** `src/workspaces/DesignWorkspace.tsx`, `src/workspaces/PrevisWorkspace.tsx`, `src/services/pluginService.ts`

**Steps.**

1. Design: ask when the canvas has layers, then keep several designs with Undo.
2. Previs: list the shots whose sketch will change, ask, and check Undo covers it.
3. Plugins: store LUT tables in IndexedDB or files, report a failed save, never delete histories to make room for a write that cannot fit.

**Depends on.** Nothing.  
**Risks.** Installed plugins must be moved, not lost. Keep the old key.  
**Tests to add.** Tests for each question; full-storage test for plugin install (see also F-0114).  
**Done when.** Each action asks or keeps the old work; a failed install says so.  
**Run beside others?** Yes, within its wave.

## Wave 2. Stop wasting money

### WP-14. Spending limit that works, one price rule

**Goal.** With Limit spending on, every Project work and Autonomous paid call is priced, checked and counted.

**Findings.** F-0010 (P0), F-0087 (P1), F-0088 (P1)

**Files.** `src/services/spendGuard.ts`, `src/services/batchEstimate.ts`, `src/services/autonomousProject.ts`, `src/workspaces/project-hub/useConceptPhase.ts`

**Steps.**

1. Use the typed price first, then the app price list. Use one model id everywhere.
2. If a limit is on and a price is unknown, stop and ask.
3. Put check and count inside the shared picture functions; remove other gates so nothing counts twice.
4. A refusal holds the Autonomous run.

**Depends on.** WP-05, WP-07  
**Risks.** A limit that starts working may stop runs that used to pass. Say so in the changelog.  
**Tests to add.** `spendGuard.test.ts`: limit 25 with default prices stops; unknown price asks. `autonomousProject.test.ts`: limit holds the run.  
**Done when.** A low limit stops a stand-in run on every covered route, and the ledger total matches the calls.  
**Run beside others?** No. It shares files with WP-16.

### WP-15. Agent tools cannot spend without approval

**Goal.** Every paid tool an agent can call goes through one approval and limit check.

**Findings.** F-0037 (P1), F-0045 (P1), F-0086 (P1)

**Files.** `src/App.tsx`, `src/mcp/paidApproval.ts`, `src/mcp/toolModules.ts`, `src/mcp/modules/photoTools.ts`

**Steps.**

1. List every tool that can spend. Mark it paid in one list.
2. Send project tools through `gatePaidTool`; apply the limit per shot.
3. Price each tool from the model it really uses; unknown price asks again.
4. Gate the two Photo tools. Do not offer a model any tool that approves a payment (F-0399, one reader).

**Depends on.** WP-14  
**Risks.** Agent runs that worked unattended will now stop and ask.  
**Tests to add.** `paidApproval.test.ts` and `photoTools.test.ts`; **new** test that fails when a spending tool has no paid mark.  
**Done when.** L14 shows an approval window, and no paid tool runs without it.  
**Run beside others?** Yes, within its wave.

### WP-16. Series spending limits are real

**Goal.** The season limit and the series limit fields stop spending.

**Findings.** F-0006 (P0), F-0075 (P1)

**Files.** `src/series/SeasonRunStep.tsx`, `src/series/setupMap.ts`, `src/services/autonomousProject.ts`

**Steps.**

1. Pass the remaining money into the Autonomous run and check before each paid group.
2. Write the series limit into the episode project on Send.
3. Until both work, ask for a clear yes when Pause is Never.

**Depends on.** WP-14  
**Risks.** Total must survive a restart, or a resume resets the limit.  
**Tests to add.** `setupMap.test.ts`: limit reaches the project. **new** season run stop-inside-episode test.  
**Done when.** A season run stops at the limit inside an episode.  
**Run beside others?** No. It shares files with WP-14.

### WP-17. Nodes runs keep what you paid for

**Goal.** A Nodes run saves every paid result, can be stopped, resumes without paying twice, and uses connected pictures.

**Findings.** F-0003 (P0), F-0039 (P1), F-0040 (P1), F-0041 (P1), F-0042 (P1), F-0043 (P1)

**Files.** `src/workspaces/NodeWorkspace.tsx`, `src/data/nodeGraphFile.ts`

**Steps.**

1. Save every paid result to the media bin the moment it arrives.
2. Let Output accept image, video and audio; check the kind before running earlier boxes.
3. Check Stop before every provider call.
4. Move the run into a service outside the page, tied to its project.
5. Leave preview fields and position out of the run fingerprint; keep result ids per box and reuse them on resume.
6. Block, or clearly say, when a model cannot take the connected picture.

**Depends on.** WP-05, WP-14  
**Risks.** Very large file with no tests for run, stop or resume (F-0240, one reader). Saved graphs must still open.  
**Tests to add.** `nodeGraphFile.test.ts`: fail, save, reopen, resume. **new** run tests for Stop, audio into Output, and no second bill.  
**Done when.** Each case passes with stand-in providers.  
**Run beside others?** Yes, within its wave.

### WP-18. Video: keep paid parts, right shape, right references

**Goal.** Long shots keep finished clips, follow the project shape, and send the line and references where they belong.

**Findings.** F-0060 (P1), F-0059 (P1), F-0104 (P1), F-0105 (P1)

**Files.** `src/workspaces/project-hub/useShotVideoGeneration.ts`, `src/workspaces/VideoGenerationWorkspace.tsx`, `src/data/videoModelFacts.ts`

**Steps.**

1. Keep every finished part and offer Continue from the failed part.
2. Put the spoken line in one part only; send the end frame only with the last part.
3. Use the project shape for all nine models, and say which shapes a model takes.
4. Send element pictures as references, or hide the panel for models that cannot. Never turn a reference into a start frame silently.

**Depends on.** WP-14  
**Risks.** No real provider was tried. Confirm each model request with a real key before release, on your word.  
**Tests to add.** **new** request-building tests per model: shape, line, end frame, references, resume.  
**Done when.** Built requests are correct for all listed cases, and a failed part 3 keeps parts 1 and 2.  
**Run beside others?** Yes, within its wave.

### WP-19. Upscale keeps results and really cancels

**Goal.** Paid upscales are never thrown away, waiting jobs survive leaving, and the asked size is sent.

**Findings.** F-0100 (P1), F-0101 (P1), F-0102 (P1), F-0103 (P1)

**Files.** `src/workspaces/UpscaleWorkspace.tsx`, `src/workspaces/upscale-pro/upscaleRuntime.ts`, `src/services/replicateService.ts`

**Steps.**

1. Check the keys of every step before starting.
2. Save each finished paid step; retry only the failed one.
3. Move jobs and runner into an app-wide service.
4. Cancel the provider task with the same key; if it cannot stop, say it may still be charged.
5. Build one request per picture model from its published fields; compare the real size after download.

**Depends on.** WP-14  
**Risks.** Shares `replicateService.ts` with WP-03.  
**Tests to add.** Request tests per model; **new** fail-second-step and leave-page tests.  
**Done when.** Stand-in runs keep every paid step, and the size report is truthful.  
**Run beside others?** Yes, within its wave.

### WP-20. No stale voiceover, no undone default

**Goal.** Avatar makes a new voiceover when text or voice changes, and Settings Save keeps your default model.

**Findings.** F-0016 (P1), F-0099 (P1)

**Files.** `src/workspaces/AvatarWorkspace.tsx`, `src/components/ApiKeyModal.tsx`

**Steps.**

1. Store what the voiceover was made from and compare before reuse.
2. Make Settings listen for default changes, or save only fields you changed.

**Depends on.** Nothing.  
**Risks.** Low.  
**Tests to add.** **new** tests for both.  
**Done when.** Changing the text gives a new voiceover, and footer Save keeps the default.  
**Run beside others?** Yes, within its wave.

## Wave 3. Wrong results and broken controls

### WP-21. Characters matched correctly and left alone

**Goal.** The right character, place and voice reach a shot, and locked or chosen pictures stay.

**Findings.** F-0083 (P1), F-0085 (P1), F-0055 (P1)

**Files.** `src/workspaces/project-hub/conceptMatching.ts`, `src/workspaces/project-hub/useConceptPhase.ts`, `src/workspaces/project-hub/ConceptPhase.tsx`, `src/services/characterPromptNotes.ts`, `src/services/dialogueRoute.ts`, `src/services/filmingLooks.ts`

**Steps.**

1. Use the saved card id, then exact name, then whole-word match only when one card fits. Make it work in Hindi.
2. Generate Angles saves angles only; main picture unchanged.
3. Use the card redraw function for characters too, and check the lock in upload, library pick and angles.
4. Use the same name rule for the related P2 faults: F-0403 (`characterPromptNotes.ts`), F-0404 (`dialogueRoute.ts`), F-0406 (`useConceptPhase.ts`) and F-0410 (`filmingLooks.ts`).

**Depends on.** WP-01, WP-07  
**Risks.** Some shots that matched by part of a name will stop matching. List them; do not rewrite.  
**Tests to add.** **new** `conceptMatching.test.ts` with "Raja" and "Raja's Mother", Hindi names, locked card.  
**Done when.** All cases pick the right card, and a locked picture cannot be replaced.  
**Run beside others?** Yes, within its wave.

### WP-22. Directing and storyboard results are what you chose

**Goal.** Redirecting a scene, changing look settings, sketching and choosing a style all take effect.

**Findings.** F-0052 (P1), F-0053 (P1), F-0054 (P1), F-0058 (P1), F-0062 (P1)

**Files.** `src/components/SketchCanvas.tsx`, `src/utils/directorPlanValidation.ts`, `src/utils/directorScenes.ts`, `src/workspaces/project-hub/useShotImageGeneration.ts`, `src/workspaces/ProjectHubWorkspace.tsx`

**Steps.**

1. Sketch: save only after a real stroke; close on Done; add Undo and Remove.
2. On redirect, keep identity, media and the spoken line, and take camera, light and motion from the new plan; or ask which to keep. (A Director plan carries no spoken line, so keeping the old line is right: F-0053 second check.)
3. Renumber in screen order after a scene is replaced (safe after WP-02).
4. Use a saved refined prompt only while the settings are the same; preview and render share one builder.
5. Write the chosen style to one place and read it from there.

**Depends on.** WP-02, WP-07  
**Risks.** F-0053 and F-0062 were only partly confirmed. Reproduce first.  
**Tests to add.** `directorScenes.test.ts`, `directorPlanValidation.test.ts`; **new** prompt-fingerprint and sketch tests.  
**Done when.** Each change is visible in the next request and in exports.  
**Run beside others?** Yes, within its wave.

### WP-23. Scene Map links and sends the right shot

**Goal.** Scene Map sends to the right shot, with a fresh picture, and dragging undoes nothing.

**Findings.** F-0066 (P1), F-0067 (P1), F-0068 (P1)

**Files.** `src/App.tsx`, `src/components/SceneMap3DView.tsx`, `src/shotdesigner/ui/ScenePlanPanels.tsx`

**Steps.**

1. Keep `shotId` in the link and look the shot up by it; keep reading old numbered links.
2. Keep the move handler current, or update from the previous state.
3. Make the picture new at each send, unless saved with Frame.

**Depends on.** WP-02  
**Risks.** Old maps hold numbers only.  
**Tests to add.** **new** tests: insert a shot then send; drag twice then undo; send after camera move.  
**Done when.** All three cases are right in the running app.  
**Run beside others?** No. It shares files with WP-24, WP-27.

### WP-24. Edit timeline cuts and undo

**Goal.** Auto Cut keeps the chosen parts, stills can be longer, and one drag is one undo step.

**Findings.** F-0022 (P1), F-0023 (P1), F-0024 (P1), F-0025 (P1), F-0049 (P1)

**Files.** `src/components/AutoCutPanel.tsx`, `src/components/Timeline.tsx`, `src/workspaces/EditWorkspace.tsx`, `src/App.tsx`

**Steps.**

1. Set source in and out from the segment in all three Auto Cut actions; make Split one batch update.
2. Give stills and text unlimited source length.
3. Join the changes of one drag into one undo step.

**Depends on.** Nothing.  
**Risks.** `App.tsx` timeline history is shared by every timeline page.  
**Tests to add.** **new** tests for append, trim to, split, still stretch and drag history.  
**Done when.** Cuts play the chosen parts and one Ctrl+Z reverses one action.  
**Run beside others?** No. It shares files with WP-23, WP-27.

### WP-25. Compositing shows the right frames

**Goal.** Views and renders use the same frames for trimmed and speed-changed clips.

**Findings.** F-0018 (P1), F-0019 (P1), F-0020 (P1)

**Files.** `src/workspaces/CompositingWorkspace.tsx`, `src/workspaces/fusion-pro/CompShell.tsx`, `src/workspaces/fusion-ae/aeOps.ts`, `src/workspaces/fusion-pro/mediaResolver.ts`

**Steps.**

1. Apply the source offset in one place only.
2. Pass in point and speed to new compositions.
3. In render, seek only active nodes with the same time formula.

**Depends on.** Nothing.  
**Risks.** Saved compositions that carry the old offset id must still open.  
**Tests to add.** `aeOps.test.ts` (change the test at line 167 to run through the render); **new** resolver test.  
**Done when.** A trimmed, double-speed clip shows the same frame in every view and in the render.  
**Run beside others?** Yes, within its wave.

### WP-26. Export matches the preview

**Goal.** What you approved is what is written to the file.

**Findings.** F-0028 (P1), F-0029 (P1), F-0030 (P1), F-0033 (P1)

**Files.** `electron/complex-text.js`, `electron/ffmpeg-handler.js`, `src/fx/bake.ts`

**Steps.**

1. Scale title size and margins by canvas height in both places.
2. Treat 0 as 0.
3. Draw title animation and transforms in export with the preview code, or warn before export.
4. Render effects from the original file, never the proxy.

**Depends on.** WP-06  
**Risks.** Exports of old projects will look different, which is intended. Say so in the changelog.  
**Tests to add.** `ffmpeg-handler-paths.test.js`, `complex-text.test.js`; **new** frame-compare tests for title, grade and LUT 0.  
**Done when.** Sample frames from preview and export match within a set tolerance.  
**Run beside others?** Yes, within its wave.

### WP-27. Import of camera and large files

**Goal.** Unreadable camera files get their true length, and large files import.

**Findings.** F-0035 (P1), F-0036 (P1)

**Files.** `src/App.tsx`, `src/services/projectService.ts`, `electron/project-asset-copy.js`

**Steps.**

1. Copy the length from the prepared video before adding the clip.
2. Copy large files in the main process by path, with progress.

**Depends on.** WP-02  
**Risks.** F-0035 only partly confirmed.  
**Tests to add.** **new** tests for length and a path-based copy.  
**Done when.** A file over 400 MB imports with the default setting.  
**Run beside others?** No. It shares files with WP-23, WP-24.

### WP-28. Series choices reach the episode

**Goal.** Format, folder, voice setup, carried looks, time skips and the final video all work for an episode.

**Findings.** F-0073 (P1), F-0074 (P1), F-0076 (P1), F-0077 (P1), F-0078 (P1), F-0080 (P1)

**Files.** `src/series/sendEpisode.ts`, `src/series/SeriesBuilder.tsx`, `src/series/setupMap.ts`, `src/series/storyState.ts`, `src/series/timeSkips.ts`, `src/services/autonomousFinish.ts`

**Steps.**

1. Choose format and wording from the series format and length.
2. Ask for and remember the series folder.
3. Write each Setup field into the project, or remove it from the page.
4. Apply carried looks and the time-skip stage to the cast used for project, locks, script question and review.
5. Work out packaged clips once, before the export job, after the series plan has loaded.

**Depends on.** WP-16  
**Risks.** Existing episodes keep their current values. Do not rewrite them.  
**Tests to add.** `setupMap.test.ts` (every field reaches a project value), `storyState.test.ts`, `autonomousFinish.test.ts`.  
**Done when.** A 16:9 series with a time skip sends a correct episode, and the final video keeps its ending.  
**Run beside others?** Yes, within its wave.

### WP-29. Script Generator keeps your look and matches shots

**Goal.** AI fill respects your look, and a revised film does not move old media to wrong shots.

**Findings.** F-0097 (P1), F-0098 (P1)

**Files.** `src/scriptgen/briefAi.ts`, `src/scriptgen/importStep.ts`

**Steps.**

1. In fill mode, ask for a style only when the look is empty or default.
2. Match shots by lasting id or by scene and line; use numbers only for old packages; mark old recordings.

**Depends on.** WP-02  
**Risks.** Both only partly confirmed. Also update the generator kit documents if a rule changes.  
**Tests to add.** `briefAi.test.ts`; **new** re-import test with an inserted shot.  
**Done when.** Re-import keeps each picture on its own line.  
**Run beside others?** Yes, within its wave.

### WP-30. Typing is never changed under your hands

**Goal.** Text and number boxes keep what you type and tidy it only when you leave them.

**Findings.** F-0017 (P1), F-0070 (P1), F-0079 (P1)

**Files.** `src/brand/CampaignPanel.tsx`, `src/workspaces/script-generator/ExtrasStep.tsx`, `src/workspaces/script-generator/ui.tsx`, `src/series/WorldStep.tsx`

**Steps.**

1. Turn the list field in `ui.tsx` into one shared text box and number box.
2. Use it on the three pages. Save slow forms after a short pause.
3. Then apply it to F-0138, F-0162, F-0264, F-0265, F-0313 (F-0162 and F-0313: one reader only).
4. A small related fix with another cause: F-0175 reads a real 0 as empty when a keyframe is added (`src/components/InspectorPanel.tsx`). Use `??` there.

**Depends on.** Nothing.  
**Risks.** Leaving the page must still save the last keystroke.  
**Tests to add.** **new** letter-by-letter typing tests.  
**Done when.** Spaces, commas and two-digit numbers can be typed on every listed box.  
**Run beside others?** Yes, within its wave.

## Wave 4. Worthwhile P2 themes

### WP-31. Never change your words or pictures silently

**Goal.** Words and references leave the app only as you saw them.

**Findings.** F-0447, F-0449, F-0450, F-0394, F-0395, F-0402, F-0208, F-0451, F-0448

**One reader only.** F-0395, F-0451, F-0448

**Files.** `src/workspaces/project-hub/useShotImageGeneration.ts`, `src/services/promptModeration.ts`, `src/services/midjourneyAgentService.ts`, `src/services/promptStyle.ts`, `src/services/styleLock.ts`, `src/services/geminiService.ts`, `src/services/replicateService.ts`, `src/data/promptPhrases.ts`, `src/workspaces/ImageGenerationWorkspace.tsx`, `src/workspaces/project-hub/StoryboardPhase.tsx`

**Steps.**

1. Find where prompts are split and reshaped (finding file fields).
2. Keep your words, app additions and "cannot use" as separate parts; show what is left out.
3. No fallback that drops references without a question.
4. Refuse an AI answer too short to be a prompt (seen running, L7).
5. Send Midjourney rewrites through the review window.

**Depends on.** WP-22  
**Risks.** Your approved word lists stay unchanged. F-0395, F-0448, F-0451 are one reader.  
**Tests to add.** Prompt tests with "without", "never" and dialogue.  
**Done when.** Preview equals the sent text.  
**Run beside others?** No. It shares files with WP-32, WP-33.

### WP-32. Paid jobs can always be fetched again

**Goal.** One failed status check or timeout does not lose a paid result.

**Findings.** F-0396, F-0382, F-0492, F-0493, F-0494, F-0482, F-0496, F-0504, F-0307, F-0128

**One reader only.** F-0482

**Files.** `src/services/replicateService.ts`, `src/services/veoStudioVideo.ts`, `src/services/soniloService.ts`, `src/services/byteplusModels.ts`, `src/services/falAiService.ts`, `src/services/machgenService.ts`, `src/services/runwayService.ts`, `src/workspaces/VideoGenerationWorkspace.tsx`, `src/services/worldLabsService.ts`, `src/reel/ReelMakerWorkspace.tsx`, `src/services/characterSwapRun.ts`

**Steps.**

1. Save the provider job id before waiting.
2. Retry status checks; add a "fetch result" list.
3. Keep finished parts of multi-part work.

**Depends on.** WP-14, WP-19  
**Risks.** Each provider differs. Check the finding for each one; a fix may need more files than listed.  
**Tests to add.** Fault-injection tests per provider.  
**Done when.** A dropped connection never loses a job id.  
**Run beside others?** No. It shares files with WP-31, WP-33.

Partly or one-reader findings in this set: confirm first.

### WP-33. The remaining spending paths

**Goal.** Every other paid button is checked, counted and priced.

**Findings.** F-0188, F-0414, F-0417, F-0418, F-0419, F-0421, F-0422, F-0389, F-0340, F-0500, F-0135, F-0176, F-0122, F-0117, F-0140, F-0142, F-0423

**One reader only.** F-0421, F-0389, F-0500, F-0117

**Files.** `src/services/spendGuard.ts`, `src/explainer/ExplainerWorkspace.tsx`, `src/components/NarratorPanel.tsx`, `src/hooks/useBatchRun.ts`, `src/momentEdit/momentRun.ts`, `src/services/geminiService.ts`, `src/workspaces/ImageGenerationWorkspace.tsx`, `src/workspaces/ProjectHubWorkspace.tsx`, `src/workspaces/sound-pro/SoundBrowser.tsx`, `src/workspaces/ScriptFlowWorkspace.tsx`, `src/mcp/modules/voiceScriptFlowTools.ts`, `src/brand/campaign.ts`, `src/mcp/modules/editPanelsTools.ts`, `src/workspaces/AnalysisWorkspace.tsx`, `src/services/studioAutomationService.ts`, `src/mcp/modules/bulkQueueTools.ts`, `src/workspaces/BulkQueueWorkspace.tsx`, `src/workspaces/VideoGenerationWorkspace.tsx`

**Steps.**

1. Move check and count into the lowest shared provider call.
2. List every paid route and cover it; show the price before the run.
3. Report a run stopped by the limit as stopped.

**Depends on.** WP-14, WP-15, WP-17  
**Risks.** Double counting. Remove page gates as each route moves.  
**Tests to add.** One test per route; a test that fails when a provider call skips the gate.  
**Done when.** No paid route runs outside the gate.  
**Run beside others?** No. It shares files with WP-31, WP-32, WP-34, WP-35.

### WP-34. Results, edits and links stay in the right place

**Goal.** Late results go to the right project and shot, and AI answers do not undo your newer edits.

**Findings.** F-0139, F-0146, F-0199, F-0301, F-0499, F-0481, F-0171, F-0255, F-0267, F-0272, F-0290, F-0312, F-0320, F-0172, F-0254, F-0257, F-0325, F-0371, F-0405, F-0505, F-0331, F-0334

**One reader only.** F-0146, F-0301, F-0499, F-0481

**Files.** `src/services/projectService.ts`, `src/hooks/useBatchRun.ts`, `src/App.tsx`, `src/workspaces/export-pro/exportState.ts`, `src/ads/adStore.ts`, `src/components/NarratorPanel.tsx`, `src/services/animatic.ts`, `src/services/roughCutReplace.ts`, `src/workspaces/ProjectHubWorkspace.tsx`, `src/services/shotLinks.ts`, `src/shotdesigner/storyboardLink.ts`, `src/workspaces/color-pro/LooksPalette.tsx`, `src/workspaces/PrevisWorkspace.tsx`, `src/workspaces/ScriptCueTimelineWorkspace.tsx`, `src/workspaces/SetDesignWorkspace.tsx`, `src/workspaces/project-hub/CharacterSheetModal.tsx`, `src/workspaces/WorldGenerationWorkspace.tsx`, `src/workspaces/script-generator/TopicsWorkspace.tsx`, `src/workspaces/script-generator/RunAllPanel.tsx`

**Steps.**

1. Reuse the project check of WP-05 for every async writer.
2. Link by `shotId` everywhere; use the number only for display.
3. Apply AI results as small changes to the newest state.
4. Do one page per change.

**Depends on.** WP-02, WP-05, WP-09  
**Risks.** Wide change. The list of files comes from each finding.  
**Tests to add.** Per finding: switch project, or edit, while a stand-in answer is pending.  
**Done when.** Each listed case keeps both the result and your edits.  
**Run beside others?** No. It shares files with WP-33, WP-35, WP-36, WP-37, WP-38.

### WP-35. Save safety, second layer

**Goal.** Overlapping saves, damaged files and deletes cannot lose data, and saving is faster.

**Findings.** F-0439, F-0437, F-0440, F-0442, F-0446, F-0464, F-0498, F-0132, F-0114, F-0470, F-0444, F-0157, F-0232, F-0338

**One reader only.** F-0446, F-0157, F-0232

**Files.** `src/services/projectService.ts`, `electron/secret-store.js`, `electron/project-file-recovery.js`, `electron/main.js`, `electron/trash-guard.js`, `src/components/ProjectHistoryDialog.tsx`, `electron/voice-history.js`, `electron/brand-kits.js`, `src/components/AIAssistant.tsx`, `src/components/WorkspaceErrorBoundary.tsx`, `src/workspaces/fusion-pro/CompShell.tsx`, `src/musicVideo/musicVideoStore.ts`, `src/workspaces/ScriptFlowWorkspace.tsx`

**Steps.**

1. One write queue per project folder in the main process.
2. Never overwrite a file you could not read; keep it aside.
3. Refuse to delete system and media folders as a project.
4. Do not re-read unchanged media on autosave; time it on the 500-shot case (L12).
5. Save ScriptFlow, Music Video and compositions per project.

**Depends on.** WP-02, WP-03, WP-04  
**Risks.** High for the write path.  
**Tests to add.** Parallel-save, damaged-list and folder-refusal tests.  
**Done when.** The listed cases keep the data, and a save with no change is measurably faster.  
**Run beside others?** No. It shares files with WP-33, WP-34, WP-36, WP-37, WP-38.

### WP-36. Keys and agent safety

**Goal.** An agent cannot run code unasked, keys are not stored in plain text or built into the app.

**Findings.** F-0152, F-0465, F-0466, F-0223, F-0401, F-0425, F-0399

**One reader only.** F-0152, F-0401, F-0425, F-0399

**Files.** `electron/main.js`, `electron/secret-store.js`, `scripts/check-release-env.mjs`, `src/mcp/modules/compositingAiTools.ts`, `src/hooks/useLibraryAssets.ts`, `src/services/secretStorage.ts`, `src/services/localModelService.ts`, `src/config/env.ts`, `src/components/DocsSupportChat.tsx`, `src/App.tsx`

**Steps.**

1. Check F-0152 first: it can run code. Ask with a system dialog.
2. Keep the agent folder fixed to the open project.
3. Move the three plain keys into the encrypted store.
4. Run the secret `VITE_` check on every packaging route (`electron:build` already has it).

**Depends on.** WP-15  
**Risks.** Moving keys must not lose them. F-0152, F-0401, F-0425, F-0399 are one reader.  
**Tests to add.** Tests for folder approval and the build guard.  
**Done when.** No plain key on disk and no unapproved code run.  
**Run beside others?** No. It shares files with WP-34, WP-35, WP-37.

You: check `.env.local` holds no real key before sharing a build.

### WP-37. Buttons, keys, text size and modes

**Goal.** No dead button or shortcut, and text can be read and enlarged.

**Findings.** F-0469, F-0441, F-0427, F-0170, F-0479, F-0480, F-0219, F-0250

**One reader only.** F-0219, F-0250

**Files.** `src/App.tsx`, `electron/main.js`, `src/config/uiModes.ts`, `src/components/Header.tsx`, `index.css`, `src/workspaces/TrimWorkspace.tsx`, `src/workspaces/media-pro/MediaImportPage.tsx`, `src/workspaces/PhotoWorkspace.tsx`

**Steps.**

1. A button to a hidden page says which mode turns it on.
2. Make Ctrl+S, zoom keys and Cut tool keys work; add delete on Cut.
3. Raise the smallest text to 13 px (token change goes into DESIGN.md).

**Depends on.** WP-12  
**Risks.** Larger text may clip; run `node scripts/audit-ui-pages.mjs` in dark and light, 1600 and 1024.  
**Tests to add.** Key handling tests; design limit test.  
**Done when.** Audit is clean and each key does what the screen says.  
**Run beside others?** No. It shares files with WP-34, WP-35, WP-36.

### WP-38. Journey tests and a trustworthy screen audit

**Goal.** The faults of waves 1 and 2 cannot quietly come back.

**Findings.** F-0473, F-0475, F-0693, F-0694

**One reader only.** F-0473, F-0475, F-0693, F-0694

**Files.** `scripts/audit-ui-pages.mjs`, `src/services/projectService.ts`, `src/workspaces/project-hub/conceptMatching.ts`, `scripts/setdesign-mcp-smoke.mjs`, `scripts/verify-p1-12-packaged.mjs`

**Steps.**

1. Add journey tests: save twice; leave during a run; limit with an agent; folder choice.
2. Make the audit fail when a page never opened (line 366).
3. Keep test launches away from your everyday editor and its connection file.

**Depends on.** WP-02, WP-04, WP-15  
**Risks.** Slow tests. Keep them few.  
**Tests to add.** These are the tests.  
**Done when.** The audit reports an unopened page as a failure and the four journeys pass.  
**Run beside others?** No. It shares files with WP-34, WP-35.

Each wave 1 and 2 agent can add the journey for its own fix. WP-38 then collects them, after the packages in "Needs first".

## Wave 5. Main improvements and merges

### WP-39. One paid job runner and one model table

**Goal.** All long jobs share Stop, project binding and Activity; model facts are written once.

**Findings.** F-0430, F-0158, F-0434, F-0435, F-0211

**One reader only.** F-0434

**Files.** `src/hooks/useBatchRun.ts`, `src/services/generationLanes.ts`, `src/data/videoModelFacts.ts`, `src/utils/modelAutoSelect.ts`, `src/utils/smartModelRouter.ts`, `src/services/modelLimits.ts`, `src/services/providerAbort.ts`, `src/workspaces/fusion-pro/CompShell.tsx`, `src/services/videoNarrationPrompt.ts`, `src/workspaces/project-hub/useShotVideoGeneration.ts`, `src/workspaces/ImageGenerationWorkspace.tsx`

**Steps.**

1. Move one caller at a time onto the batch engine and lanes: Autonomous, agent loops, Bulk queue, Nodes, Upscale.
2. One table per model: shapes, lengths, references, sound, price, retire date.
3. One Auto: remove what cannot do the shot, then rank.

**Depends on.** WP-32, WP-33, WP-34  
**Risks.** **High**: money and many models ([report 05](05_Overlaps_and_merge_plan.md), F and G).  
**Tests to add.** Old checkpoint load; per-model request snapshot.  
**Done when.** Each moved caller has Stop and shows in Activity.  
**Run beside others?** Yes, within its wave.

### WP-40. Shared rules underneath the pages

**Goal.** One rule each for script reading, names, shot sizes, camera words, clip cutting and rough cut.

**Findings.** F-0407, F-0384, F-0477, F-0182

**Files.** `src/services/castReferences.ts`, `src/services/shotIdentity.ts`, `src/scene/stageModel.ts`, `src/data/shotPresetIds.ts`, `src/workspaces/project-hub/useConceptPhase.ts`, `src/workspaces/sound-pro/editOps.ts`, `src/workspaces/cut-pro/editOps.ts`, `src/workspaces/edit-pro/editOps.ts`

**Steps.**

1. Follow [report 05](05_Overlaps_and_merge_plan.md) sections C, D and E. Screens stay.
2. Write tests for present behaviour before merging clip operations.

**Depends on.** WP-21, WP-24, WP-34  
**Risks.** High for clip operations. F-0054 is fixed in WP-22; here only the shared order function is left.  
**Tests to add.** Behaviour tests first.  
**Done when.** Each rule has one copy.  
**Run beside others?** Yes, within its wave.

### WP-41. Smaller, safer agent tool list and a stoppable assistant

**Goal.** Agents load fewer tools, every tool declares spend and delete, and Gemini and local chats get Stop.

**Findings.** F-0113, F-0116, F-0111, F-0112

**Files.** `electron/studio-mcp-server.js`, `src/components/AIAssistant.tsx`, `src/mcp/toolModules.ts`

**Steps.**

1. Core tool set plus load by area ([report 07](07_AI_prompts_and_models.md), part 5).
2. A test fails on a missing mark.
3. Run a turn outside the panel with a step limit.
4. Add a local-only switch.

**Depends on.** WP-09, WP-15  
**Risks.** Agent programs differ; try two before release.  
**Tests to add.** Mark and size-limit tests.  
**Done when.** Stop works and unmarked tools fail the build.  
**Run beside others?** Yes, within its wave.

The full tool list stays visible on the MCP page (your decision).

### WP-42. Takes, viewer and clear messages

**Goal.** You can compare two clips, see a large picture, and every error says what to do.

**Findings.** F-0375, F-0586

**One reader only.** F-0586

**Files.** `src/workspaces/ProjectHubWorkspace.tsx`, `src/workspaces/project-hub/FilmingPhase.tsx`, `src/components/ShotReviewGrid.tsx`, `src/workspaces/ShotTakeManagerWorkspace.tsx`

**Steps.**

1. One compare window used by Storyboard, Filming, Review and Video.
2. Large viewer for the chosen shot.
3. Errors say what failed, whether you were charged if known, and one next step.

**Depends on.** WP-22, WP-39  
**Risks.** Layout taste is yours. Keep the longer Images page.  
**Tests to add.** Component tests; screen audit.  
**Done when.** You have tried it and agreed.  
**Run beside others?** No. It shares files with WP-43.

Ask before starting ([report 06](06_Screens_and_UX.md)).

### WP-43. Versions, replace window and revision safety

**Goal.** Script and shot list have saved versions you can compare and restore.

**What exists already (read).** Some old script versions are saved (`scriptRevisions`, `src/types.ts:1430`). [Report 08](08_Film_craft_and_missing_features.md) says no screen shows them.

**Findings.** No finding ids; this is an improvement.

**Files.** `src/services/projectService.ts`, `src/workspaces/ProjectHubWorkspace.tsx`

**Steps.**

1. Show the saved script versions, and extend the dated copy from WP-07 into a versions list (script and shot list) with compare and restore.
2. Keep notes and scores on `shotId`.

**Depends on.** WP-07, WP-34  
**Risks.** Project file size.  
**Tests to add.** Restore round trip.  
**Done when.** Any earlier script or shot list can be brought back.  
**Run beside others?** No. It shares files with WP-42.

### WP-44. Reuse a character in another film

**Goal.** A library character, place or prop can be copied into the open project.

**Findings.** F-0124

**One reader only.** F-0124

**Files.** `src/App.tsx`, `src/workspaces/AssetLibraryWorkspace.tsx`

**Steps.**

1. "Add to this project" copies card, outfits, voice, locks and files; never links to the other folder.
2. Ask when the name exists.

**Depends on.** WP-02, WP-04, WP-21  
**Risks.** Copying outfits needs WP-02 first (F-0092).  
**Tests to add.** Copy and reopen test.  
**Done when.** L11 has an action that works.  
**Run beside others?** No. It shares files with WP-45.

F-0064 is fixed in WP-04; here the full list only feeds the Library.

### WP-45. Stores, screen merges and splitting App.tsx

**Goal.** Old duplicate stores and screens are folded in without losing saved data.

**Findings.** F-0229, F-0148, F-0150

**One reader only.** F-0148

**Files.** `src/App.tsx`, `src/workspaces/MoodboardWorkspace.tsx`, `src/workspaces/SetDesignWorkspace.tsx`, `src/components/CompositingNodeStudioView.tsx`

**Steps.**

1. Build the conversion step: copy `project.json` aside, write new, keep reading old, safe to run twice.
2. Then moodboards and looks; then compositing tools and Set Design Classic.
3. Then move project lifecycle out of `App.tsx`, one area per change.

**Depends on.** WP-03, WP-34, WP-38  
**Risks.** **High.** Last on purpose ([report 05](05_Overlaps_and_merge_plan.md), H and I; [report 03](03_Architecture_and_data.md)).  
**Tests to add.** Open, save, reopen on saved samples for every conversion.  
**Done when.** Old projects open with nothing missing.  
**Run beside others?** No. It shares files with WP-44.

## Not packaged here

| What | Why |
|---|---|
| Hosted web portal faults (F-0655 to F-0662, all one reader) | I assume the portal is not in use. Do them before it takes money ([report 09](09_Speed_security_and_tests.md), part 6) |
| P2 findings outside the themes above, and P3 findings | Fix them when a package opens the same file. The list is in [data/backlog.json](data/backlog.json) |
| New features from [report 08](08_Film_craft_and_missing_features.md), parts 4.2 to 4.4 | They are your choice of product direction, not repairs |

## Questions that block some packages

| Question | Blocks |
|---|---|
| Is Script Generator part of Simple mode, and is Simple still the right default? | None. It matters for WP-37 (buttons to hidden pages) |
| One money unit (dollars or credits), or both? | None. It affects how prices are worded in WP-14 and WP-33 |
| Do you want the large shot viewer and one compare window? | WP-42 |
| Should old Set Design Classic and Node Studio be folded into the newer screens? | WP-45 |
