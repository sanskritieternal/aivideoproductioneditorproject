# SCRIPT_GEN_WIZARD

## What it is for

The seven-step page where a film goes from a brief to a package that is imported into a project.

The seven-step page where a film is written. This unit covers steps 5 (check), 6 (extras) and 7 (import).

The page where one film is taken from brief to package, step by step or with Run all.

Take one film through seven steps: brief, research, bible, script and shots, check, extras and import into a project, with an approval after each step.

Step-by-step film package: setup, brief, research, bible, script, shots, check, extras, import (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_GEN_WIZARD-01 | Fill in the brief, see its problems, approve it | Fully implemented | KEEP | Each field is checked, saved half a second after typing, and the niche, structure and look are frozen on approval. | src/scriptgen/brief.ts:28, src/scriptgen/brief.ts:140, src/scriptgen/brief.ts:245, src/workspaces/script-generator/WizardWorkspace.tsx:88 |
| FT-SCRIPT_GEN_WIZARD-02 | See whether the script and shots follow the beats of the structure | Fully implemented | KEEP | The panel counts live from the run and is covered by tests. | src/scriptgen/beatChecks.ts:4, src/scriptgen/beatsPanel.ts:53, src/scriptgen/beatsPanel.ts:83 |
| FT-SCRIPT_GEN_WIZARD-03 | Write extras such as YouTube text and your own social posts in step 6 | Fully implemented | IMPROVE | Forms, checks, AI draft and files all work; section names in Hindi and decimal seconds per shot are weak spots. | src/scriptgen/extraBuilder.ts:137, src/scriptgen/extraBuilder.ts:221, src/scriptgen/extraBuilder.ts:308, src/workspaces/script-generator/ExtrasStep.tsx:67 |
| FT-SCRIPT_GEN_WIZARD-04 | Press Run all, look at other pages, and come back | Broken | REFACTOR | The page is closed when another page opens, and the reopened page holds an old copy that can overwrite the finished steps. | src/workspaces/script-generator/WizardWorkspace.tsx:76, src/workspaces/script-generator/RunAllPanel.tsx:42, src/App.tsx:307 |
| FT-SCRIPT_GEN_WIZARD-05 | See errors and warnings and jump to the step that causes them | Fully implemented | KEEP | Errors block the approval, warnings do not, and each line has a way to go to its step. | src/workspaces/script-generator/CheckStep.tsx:30-68 |
| FT-SCRIPT_GEN_WIZARD-06 | Draft the YouTube title, description, tags and settings with AI | Fully implemented | KEEP | The answer is checked, merged into the run and later written to the project's Publishing tab. | src/scriptgen/extras.ts:230, src/workspaces/script-generator/ExtrasStep.tsx:59-70 |
| FT-SCRIPT_GEN_WIZARD-07 | Type or edit tags, hashtags, covered points and 'to decide by hand' | Broken | REPLACE | The boxes remove a space, comma or new line as soon as it is typed at the end; the page already has a list field that does this right (ui.tsx:31). | src/workspaces/script-generator/ExtrasStep.tsx:138, 144, 152, 193 |
| FT-SCRIPT_GEN_WIZARD-08 | Approve the YouTube extra | Partially implemented | IMPROVE | It works with whole seconds but can never pass for some films with a decimal shot length. | src/scriptgen/extras.ts:247, src/scriptgen/checker/youtube.ts:69 |
| FT-SCRIPT_GEN_WIZARD-09 | Export the film as a folder of files | Fully implemented | KEEP | Files are written to a chosen folder or downloaded. | src/workspaces/script-generator/CheckStep.tsx:34-40, 73 |
| FT-SCRIPT_GEN_WIZARD-10 | Fill the setup and the brief by hand, or let AI fill the empty fields or redo all | Partially implemented | IMPROVE | It works and is saved, but text typed while the model answers is thrown away. | src/workspaces/script-generator/WizardWorkspace.tsx:132, src/workspaces/script-generator/WizardWorkspace.tsx:149, src/scriptgen/briefAi.ts:154 |
| FT-SCRIPT_GEN_WIZARD-11 | See and change the film's own rules, the research mode and the shot-count warning | Fully implemented | KEEP | The choices are saved on the run and used in the prompts. | src/scriptgen/runRules.ts:22, src/scriptgen/sidePanel.ts:45, src/scriptgen/sidePanel.ts:83 |
| FT-SCRIPT_GEN_WIZARD-12 | Write and change chapters, scenes and spoken lines; draft the plan or one chapter with AI | Partially implemented | IMPROVE | All buttons work, but the number box for growing chapters deletes written chapters without asking. | src/workspaces/script-generator/ScriptStep.tsx:40, src/workspaces/script-generator/ScriptStep.tsx:60, src/workspaces/script-generator/ScriptStep.tsx:104 |
| FT-SCRIPT_GEN_WIZARD-13 | Write and change every shot, redo one shot or all shots with AI, repair errors with Fix | Fully implemented | IMPROVE | The page is complete, but an AI answer replaces the whole shot list made when the button was pressed. | src/workspaces/script-generator/ShotsStep.tsx:76, src/workspaces/script-generator/ShotsStep.tsx:108, src/workspaces/script-generator/ShotsStep.tsx:131 |
| FT-SCRIPT_GEN_WIZARD-14 | Approve or reopen each step, with errors blocking the approval | Fully implemented | KEEP | Each approval uses the same checks for the user, for Run all and for agents. | src/scriptgen/shots.ts:22, src/scriptgen/package.ts:67, src/workspaces/script-generator/WizardWorkspace.tsx:158 |
| FT-SCRIPT_GEN_WIZARD-15 | Run all the steps, and Stop | Partially implemented | IMPROVE | It works while the page stays open; after leaving the page it runs on with no Stop and no sign. | src/workspaces/script-generator/RunAllPanel.tsx:20, src/workspaces/script-generator/RunAllPanel.tsx:29, src/App.tsx:307 |
| FT-SCRIPT_GEN_WIZARD-16 | Write the film's files into its folder by itself | Partially implemented | IMPROVE | The files are written, but also on every opening, and a copy of a film writes into the folder of the original. | src/workspaces/script-generator/useFilmFolder.ts:20, src/scriptgen/filmFolder.ts:42 |
| FT-SCRIPT_GEN_WIZARD-17 | Export the package as a folder, or download single files | Partially implemented | IMPROVE | The export works, but films with a Hindi name all go to one folder called 'item'. | src/scriptgen/packageView.ts:57, src/scriptgen/types.ts:610 |
| FT-SCRIPT_GEN_WIZARD-18 | Fill, check, approve and reopen the brief, with setup, film rules and research mode | Fully implemented | IMPROVE | All fields save, but the AI fill puts the brief back to the copy it started with. | src/workspaces/script-generator/WizardWorkspace.tsx:115-131, src/workspaces/script-generator/WizardWorkspace.tsx:133-163, src/workspaces/script-generator/RulesCard.tsx:22-64, src/workspaces/script-generator/ResearchModeCard.tsx:21 |
| FT-SCRIPT_GEN_WIZARD-19 | Collect sources, facts, terms and things to show, with AI, web search or notes from the project | Fully implemented | IMPROVE | The path from search to approved source is complete; three boxes stay open after approval. | src/workspaces/script-generator/ResearchStep.tsx:71-90, src/workspaces/script-generator/ResearchStep.tsx:91-128, src/workspaces/script-generator/ResearchStep.tsx:201-260, src/workspaces/script-generator/ResearchStep.tsx:343-345 |
| FT-SCRIPT_GEN_WIZARD-20 | Write the bible: world, direction, places, characters, props, glossary, world lists and look | Partially implemented | IMPROVE | Everything can be written and saved, but an AI answer for one part replaces the whole bible. | src/workspaces/script-generator/BibleStep.tsx:67-105, src/workspaces/script-generator/BibleStep.tsx:237-298, src/scriptgen/bible.ts:567-581, src/scriptgen/bible.ts:623 |
| FT-SCRIPT_GEN_WIZARD-21 | Write the script by chapter and scene, by hand or with AI | Partially implemented | IMPROVE | Moving scenes keeps their shots, but an AI answer for one chapter replaces the text of all chapters. | src/workspaces/script-generator/ScriptStep.tsx:50-78, src/workspaces/script-generator/ScriptStep.tsx:136-185, src/scriptgen/script.ts:439-465 |
| FT-SCRIPT_GEN_WIZARD-22 | Write each shot with camera, lens, cast, voice, prompt, sound and transition | Partially implemented | IMPROVE | Rich and complete, with the same loss of changes made while the model works. | src/workspaces/script-generator/ShotsStep.tsx:72-127, src/workspaces/script-generator/ShotsStep.tsx:172-221, src/scriptgen/shots.ts:623-662 |
| FT-SCRIPT_GEN_WIZARD-23 | Check the whole package, repair errors one by one or all at once, and export the files | Fully implemented | KEEP | Repairs are applied again on the newest run, so nothing typed meanwhile is lost here. | src/workspaces/script-generator/CheckStep.tsx:28-62, src/workspaces/script-generator/CheckStep.tsx:89-131 |
| FT-SCRIPT_GEN_WIZARD-24 | Write YouTube metadata and other platform texts | Partially implemented | IMPROVE | AI drafts work, but the hashtag, tag and list boxes cannot be typed in normally. | src/workspaces/script-generator/ExtrasStep.tsx:23, src/workspaces/script-generator/ExtrasStep.tsx:59-83, src/workspaces/script-generator/ExtrasStep.tsx:138-152, src/workspaces/script-generator/CustomExtraForm.tsx:35 |
| FT-SCRIPT_GEN_WIZARD-25 | Let the model do steps 1 to 6 with Run all | Partially implemented | REFACTOR | The loop is careful about when to stop, but it belongs to the open page and is lost from view when the page is left. | src/workspaces/script-generator/RunAllPanel.tsx:29-56, src/scriptgen/runAll.ts:55-118, src/workspaces/script-generator/WizardWorkspace.tsx:75-96 |
| FT-SCRIPT_GEN_WIZARD-26 | Import the film into the open project or a new project | Fully implemented | KEEP | The import writes bible, references, shots and scene wall into the project, asks before replacing and saves the project at once. | src/workspaces/script-generator/ImportStep.tsx:49-84, src/App.tsx:10460-10493 |
| FT-SCRIPT_GEN_WIZARD-27 | Keep the script files of each film in its own folder | Partially implemented | IMPROVE | Files are written after each approval, but Not now is forgotten. | src/workspaces/script-generator/useFilmFolder.ts:15-49, src/scriptgen/filmFolder.ts:44-53 |
| FT-SCRIPT_GEN_WIZARD-28 | Let a connected agent answer the AI steps | Partially implemented | IMPROVE | The path works through the same checks, but one AI Fix ignores it and an edit made before Check saves over the agent's answer. | src/workspaces/script-generator/AgentRouteNotice.tsx:13-42, src/mcp/modules/scriptGeneratorTools.ts:134-176 |
| FT-SCRIPT_GEN_WIZARD-29 | Run the wizard steps by hand or with AI | Unable to verify | KEEP | Not traced by this reader. | docs/pages/PAGE_SCRIPT_GEN_WIZARD.md |

## How data moves

- In: the run chosen on Runs or Topics and the Library. Out: the run saved in the Script Generator store, script files in the film folder, and in step 7 a new or updated project.
- In: the run and the Library. Each change is saved to the browser database after half a second, at once on approval. Out: text files, clipboard copy and the project import.
- In: one run from the browser database and the Library. Each change is saved half a second later. Out: the run record, files in <film folder>/script/, and in step 7 a new or updated project.
- In: one run from the Script Generator database, Library items, settings, the text model or an MCP agent, Brave web search, and the open project for research notes and the import. Out: the changed run (saved 0.5 second after typing, at once after AI or approval), text files in the film folder, downloads, and at step 7 the project's story bible, references, shot prompts and scene wall through App.tsx. Saved in the browser database plus the copy on disk.
- Brief in; files in the film folder and a project import out.

## Works well, keep

- Every step says what is wrong before it can be approved, often with a one-click fix.
- A copy of the run is saved before Redo all with AI, by default.
- Approved steps are locked, so a later mistake does not change them.
- The import page says before the click what will be new, updated and replaced.
- A merge into a project with content asks first.
- Clear steps with locks, and messages that lead to the right step.
- Buttons that replace work ask first (redo brief, chapter, plan, shots).
- An optional copy of the run is made before 'Redo all'.
- Every AI answer goes through a check that lists what was left out.
- An empty or broken answer never wipes a section.
- Run all stops at sources the user has not opened, as decided.
- A copy of the run can be kept before Redo all with AI.
- Scenes keep their written shots when they are moved.
- A failed save shows a notice instead of staying silent.
- Explains per-film folders and the research choices.

## In use

- Run all shows its progress line only on the page that started it.
- The Stop button is lost when the page is left and opened again; the job goes on.
- Approve buttons stay off while there are errors, with a hint.
- Step 6 can be skipped with one button only when the brief asks for no extras.
- Pasting into the broken boxes works; typing does not.
- AI buttons switch to 'Asking…' and the other AI buttons are off, but the text fields stay open.
- When no text model is ready the page says why and that everything can be filled by hand.
- Seven step buttons at the top; a closed step says which approval is needed.
- AI work takes from seconds to minutes and shows only a word on the button; there is no cancel.
- Text boxes stay open during AI work, which invites the edits that are then lost.
- Errors block approval and are listed beside the form, most with a Fix or Go to step link.

## Overlaps

- **SCRIPT_GEN_LIBRARY**: Rules for a film can be edited in the wizard and saved as a new niche, and in the Library. Suggestion: Keep apart: one is for a film, the other for all films. Both already use the same rules code. (src/workspaces/script-generator/RulesCard.tsx:46-64, src/workspaces/script-generator/NichesTab.tsx:23-46)

## Missing

- Undo for an AI draft of a bible part, a chapter or a set of shots.
- A sign on other pages that a script job is still running.
- A before and after list per shot when a film is imported a second time.
- Undo.
- A sign that Run all is still working when another page is open.
- A lock or a note on fields that the model is about to replace.
- Undo in the wizard: removing a scene, shot text, character or source cannot be taken back.
- Older versions of a bible, script or shot list to compare and restore.
- A cost or call estimate before Run all.
- A cancel button for one AI draft.
- A table read: hear the script before the shots are written.

## Improvements, best first

- Keep one live copy of the open run for the whole app, not one per page visit.
- Lock a field, or merge only the drafted part, while the model works on it.
- Use the shared list field for every list box in step 6 and in the Library.
- Say in the confirm box how many old shots stay and how many shots with media get a new line.
- Ask before chapters are removed.
- Move Run all to a job that lives outside the page, with Stop and progress in the job list.
- Merge AI answers only into the part that was asked for.
- Move AI drafts and Run all out of the page into one job for each run, which every page can see and stop.
- Merge only the drafted part (one section, one chapter, one shot) into the newest run.
- Reload the run when it was changed outside the page, and never save an older copy over a newer one.
- Use the LinesBox of ui.tsx for every list box.
- Remember Not now for the master folder.
- At step 7, read the project state again after the question is answered.

## Tests

- src/workspaces/script-generator/runUpdate.test.ts checks only the small helper that applies a change. No test covers the page being closed and opened during a job.
- The logic behind the steps is tested; no test types into the step 6 form.
- runUpdate.test.ts covers the save rule. There is no test of the number box, of typing while the model answers, or of leaving the page during Run all.
- About 68 test files in src/scriptgen cover the brief, bible, script, shots, checker, Run all and import functions. In this folder only runUpdate.test.ts exists (2 tests of applyRunChange). No test covers editing during an AI call, leaving the page during a job, or typing in the list boxes.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0005 | P0 | Changing the number of growing chapters deletes written chapters at once, without a question | confirmed | src/workspaces/script-generator/ScriptStep.tsx:104 |
| F-0069 | P1 | An AI answer in the wizard throws away what you typed in the same step while it was working | confirmed | src/workspaces/script-generator/BibleStep.tsx:83 |
| F-0070 | P1 | In step 6 you cannot type a space, comma or new line in Tags, Hashtags, Covers and By hand | confirmed | src/workspaces/script-generator/ExtrasStep.tsx:152 |
| F-0071 | P1 | Leaving the wizard during Run all can throw away the finished steps | confirmed | src/workspaces/script-generator/WizardWorkspace.tsx:76 |
| F-0332 | P2 | Drafting one character again empties outfits, relationships and other details | confirmed | src/scriptgen/bible.ts:614 |
| F-0333 | P2 | Two exported films with Hindi names, or the same name, overwrite each other | confirmed | src/scriptgen/packageView.ts:60 |
| F-0334 | P2 | Text typed in the wizard while Run all works is replaced at its next step | confirmed | src/workspaces/script-generator/RunAllPanel.tsx:42 |
| F-0335 | P2 | The master folder question comes back at every approval and every opening after Not now | confirmed | src/workspaces/script-generator/useFilmFolder.ts:28 |
| F-0603 | P3 | The YouTube extra cannot be approved for some films with a decimal shot length | one reader only | src/scriptgen/checker/youtube.ts:69 |
| F-0604 | P3 | Three research boxes can still be changed after the research is approved | one reader only | src/workspaces/script-generator/ResearchStep.tsx:343 |
| F-0605 | P3 | No test covers editing, leaving or typing while the wizard pages work | one reader only | src/workspaces/script-generator/runUpdate.test.ts:1 |
| F-0606 | P3 | Opening a film rewrites its script files, so a change made in the folder is lost | partly right | src/workspaces/script-generator/useFilmFolder.ts:20 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
