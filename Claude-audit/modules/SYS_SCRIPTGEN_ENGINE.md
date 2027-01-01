# SYS_SCRIPTGEN_ENGINE

## What it is for

The pure logic behind the Script Generator: brief, bible, extras, the package checker, and the driver that asks a text model for each step and puts the answer into the run.

The rules and helpers behind the seven steps: repair of check messages, the YouTube extra, writing the film folder, reading the old generator folder, and handing the finished package to a project.

The part of the Script Generator that does the work without a screen: it plans chapters and shots, builds the questions for the AI, checks and merges the answers, writes the package files, and runs all the steps by itself when asked.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SCRIPTGEN_ENGINE-01 | Check a finished script package for mistakes before import (shots, voices, places, locks, chapters, YouTube text) | Fully implemented | KEEP | All the rules run, the messages name the file and shot, and 836 frozen breakages guard them, so it should stay as it is. | src/scriptgen/checker/core.ts:82, src/scriptgen/checker/index.ts:27, src/scriptgen/checker/structure.ts:34, src/scriptgen/checker/youtube.ts:12 |
| FT-SYS_SCRIPTGEN_ENGINE-02 | Run every step by itself, from brief to extras | Partially implemented | IMPROVE | It works and saves after each step, but it cannot pass a film without props, it changes a look that was already chosen, and it is not safe when the page is left. | src/scriptgen/runAll.ts, src/scriptgen/agentRoute.ts:295, src/scriptgen/agentRoute.ts:288, src/workspaces/script-generator/RunAllPanel.tsx:33 |
| FT-SYS_SCRIPTGEN_ENGINE-03 | Draft one part of the bible, or one character again, with AI | Partially implemented | IMPROVE | The drafting works, but the answer is put back as a whole bible, and a character redo empties details the model left out. | src/scriptgen/bible.ts:567, src/scriptgen/bible.ts:600, src/workspaces/script-generator/BibleStep.tsx:83 |
| FT-SYS_SCRIPTGEN_ENGINE-04 | See what is still missing in the bible, in eight parts | Fully implemented | KEEP | The eight parts are counted from the real bible and shown in the bible step. | src/scriptgen/bibleCompleteness.ts:17, src/scriptgen/bibleCompleteness.ts:100, src/workspaces/script-generator/BibleStep.tsx:65 |
| FT-SYS_SCRIPTGEN_ENGINE-05 | Fill empty brief fields with AI, or redo all of them | Partially implemented | IMPROVE | Text fields respect what the user wrote, but the look does not, and an empty answer is accepted as a value. | src/scriptgen/briefAi.ts:15, src/scriptgen/briefAi.ts:93, src/scriptgen/briefAi.ts:137, src/workspaces/script-generator/WizardWorkspace.tsx:147 |
| FT-SYS_SCRIPTGEN_ENGINE-06 | Repair a check message with one click, or all of them at once | Partially implemented | IMPROVE | Most repairs work and are tested, but one marks a speaking character as silent and one offers a button that does nothing. | src/scriptgen/fixes.ts:14, src/scriptgen/fixes.ts:262, src/workspaces/script-generator/CheckStep.tsx:43-68 |
| FT-SYS_SCRIPTGEN_ENGINE-07 | Import the finished film into a new project | Fully implemented | KEEP | The package is read, shown, merged and applied to the project, and the run keeps a record. | src/scriptgen/importStep.ts:36, src/workspaces/script-generator/ImportStep.tsx:66-80, src/App.tsx:10466 |
| FT-SYS_SCRIPTGEN_ENGINE-08 | Import again into a project that already has pictures | Partially implemented | REDESIGN | Shots are matched only by number, so after a scene is added or removed the pictures, clips and recordings sit on the wrong shots. | src/scriptgen/importStep.ts:41, src/services/projectPackage.ts:976-983, src/workspaces/script-generator/ImportStep.tsx:56-62 |
| FT-SYS_SCRIPTGEN_ENGINE-09 | Write the approved steps as files into the film's own folder | Fully implemented | KEEP | Only files of approved steps are written, through the desktop bridge; tests cover the names and the choice of files. | src/scriptgen/filmFolder.ts:44, src/workspaces/script-generator/useFilmFolder.ts:36 |
| FT-SYS_SCRIPTGEN_ENGINE-10 | Set the YouTube limits as numbers and be told when they are old | Fully implemented | KEEP | The numbers are saved with the YouTube extra in the Library and used by the check and the prompt. | src/scriptgen/extraLimits.ts:13, src/scriptgen/extraLimits.ts:79, src/workspaces/script-generator/ExtrasTab.tsx:148 |
| FT-SYS_SCRIPTGEN_ENGINE-11 | Decide for every saved project field what the generator does with it | Fully implemented | KEEP | A table backed by a round-trip test stops new fields from being forgotten. | src/scriptgen/fieldGuide.ts:52, src/scriptgen/fieldRoundtrip.test.ts |
| FT-SYS_SCRIPTGEN_ENGINE-12 | Draft research with AI, add sources from a web search, tick 'I opened it', accept a book by edition and page | Fully implemented | IMPROVE | The chain works and is saved on the run, but in Light mode the unticked links reach the bible and not the shots. | src/scriptgen/research.ts:109, src/scriptgen/research.ts:249, src/scriptgen/research.ts:344, src/scriptgen/research.ts:404 |
| FT-SYS_SCRIPTGEN_ENGINE-13 | Bring notes and sources from the open project's Research page | Fully implemented | KEEP | It offers only what is new, lets the user pick, and saves the choice on the run. | src/scriptgen/researchImport.ts:83, src/scriptgen/researchImport.ts:140, src/workspaces/script-generator/ResearchStep.tsx:118 |
| FT-SYS_SCRIPTGEN_ENGINE-14 | Plan chapters from the structure and share the shots between them | Partially implemented | IMPROVE | The sharing is right, but lowering the number of growing chapters deletes written scenes without a question. | src/scriptgen/script.ts:41, src/scriptgen/script.ts:50, src/scriptgen/script.ts:105, src/workspaces/script-generator/ScriptStep.tsx:104 |
| FT-SYS_SCRIPTGEN_ENGINE-15 | Write a chapter's scenes and spoken lines with AI, with up to three follow-up requests when shots are missing | Fully implemented | IMPROVE | It works and refuses empty answers, but the model never sees the spoken words written before. | src/scriptgen/script.ts:333, src/scriptgen/script.ts:437, src/scriptgen/script.ts:447 |
| FT-SYS_SCRIPTGEN_ENGINE-16 | Write picture prompts and camera choices for each shot with AI, for a chapter or for one shot | Fully implemented | IMPROVE | Long chapters are asked in parts of 16 and every id is checked; an empty prompt in the answer can still wipe a written shot. | src/scriptgen/shots.ts:537, src/scriptgen/shots.ts:623, src/scriptgen/shots.ts:652 |
| FT-SYS_SCRIPTGEN_ENGINE-17 | Move written shots with their scenes when scenes are added, moved or removed | Partially implemented | IMPROVE | It works for add, move, remove and redraft, but not when the number of chapters changes. | src/workspaces/script-generator/ScriptStep.tsx:40, src/workspaces/script-generator/ScriptStep.tsx:51, src/workspaces/script-generator/ScriptStep.tsx:57, src/workspaces/script-generator/ScriptStep.tsx:104 |
| FT-SYS_SCRIPTGEN_ENGINE-18 | Draw title, chapter and end cards by the video model or by the app | Fully implemented | KEEP | The cards are planned, counted and written in the shots file. | src/scriptgen/shots.ts:215, src/scriptgen/shots.ts:264, src/scriptgen/script.ts:81 |
| FT-SYS_SCRIPTGEN_ENGINE-19 | Set per-shot cast, voice, outfits, lens, weather, focus, camera feel, director persona and clip length | Fully implemented | KEEP | Each value is checked against the app's own lists, written in 5_Shots.md and read back by the importer. | src/scriptgen/shotCast.ts:21, src/scriptgen/shotFields.ts:14, src/scriptgen/shots.ts:295, src/services/projectPackage.ts:531 |
| FT-SYS_SCRIPTGEN_ENGINE-20 | Run all: let the model draft and approve steps 1 to 6 and stop where a person must act | Partially implemented | IMPROVE | The loop, repairs and stops are solid, but it cannot be stopped or seen once the page is left, and it overwrites hand edits. | src/scriptgen/runAll.ts:47, src/scriptgen/runAllRepair.ts:1, src/workspaces/script-generator/RunAllPanel.tsx:29 |
| FT-SYS_SCRIPTGEN_ENGINE-21 | Warn when the script breaks a rule of the niche: banned camera moves, missing disclaimer, terms not in the glossary | Partially implemented | IMPROVE | It works for English; for Hindi narration the disclaimer and glossary warnings are nearly always false. | src/scriptgen/nicheCompliance.ts:50, src/scriptgen/nicheCompliance.ts:96, src/scriptgen/loreCheck.ts:37, src/scriptgen/script.ts:204, src/scriptgen/script.ts:223 |
| FT-SYS_SCRIPTGEN_ENGINE-22 | Check the whole package and approve it | Fully implemented | KEEP | It runs the checker and the real importer and points each message to a step. | src/scriptgen/package.ts:21, src/scriptgen/package.ts:49, src/scriptgen/package.ts:67, src/scriptgen/packageView.ts:16 |
| FT-SYS_SCRIPTGEN_ENGINE-23 | Keep runs, Library entries and settings in the browser database | Fully implemented | KEEP | Each record is saved whole, with an extra copy on disk made by the app. | src/scriptgen/store.ts:1, src/workspaces/script-generator/useLibrary.ts:12 |
| FT-SYS_SCRIPTGEN_ENGINE-24 | Fill the Library on the first start and add new built-in entries once | Fully implemented | KEEP | It adds only what is missing and does not touch edited entries. | src/scriptgen/seed.ts:13, src/scriptgen/seed.ts:54, src/scriptgen/seed.ts:73, src/scriptgen/music.ts:27 |

## How data moves

- In: the open run, the Library (niches, structures, styles, extras, music, rules) and an ask function that sends a prompt and a schema to the text model chosen in Settings. Out: a changed copy of the run, with a list of what was left out. The page saves the run in the Script Generator store (one browser database in the app data) and, on approval, writes the script files into the film folder.
- In: the open run (saved in the browser database 'ai-video-script-generator' through idbBackend.ts), the Library and the settings. Out: package text files in memory, the same files in the film folder on disk, and the merged story, references, shots and chapters handed to the open project by App.tsx. YouTube text and finished extras go to the project's Publishing tab; nothing is uploaded.
- In: the topic, brief, Library choices and the answers of the chosen text model. The answers are cleaned and merged into one run record in the browser database. Out: 1_Brief.md, 2_Research.md, 3_Production_Bible.md, 4_Script.txt, 5_Shots.md and the Extras files. They are written to <master folder>/<film>/script/, can be downloaded or exported, and go into a project through the package importer (src/services/projectPackage.ts).

## Works well, keep

- The logic is separate from the screens and from the model, so every step can be tested with a stand-in answer.
- Answers are read with care: values outside the allowed lists are dropped and named to the user.
- Run all has guards against endless repeats and saves after each step.
- The checker is tied to frozen answers, so a rule cannot change by accident.
- The import in step 7 uses the same reader and merge as the package folder import, so there is one set of rules.
- Fixes made by a model are replayed on the newest run, so edits made while waiting are not lost.
- Existing pictures are never deleted by an import, and the old script is kept as a revision.
- The field guide with its round-trip test is a strong guard against lost fields.
- Every value from the model is checked against the app's own lists, and what is left out is named to the user.
- An AI answer with nothing usable never replaces the work that is there (chapters, plan, single shot).
- The package check uses the real importer, so what passes here can be read by the project.
- The engine is plain functions without a screen, so it is easy to test; about 60 test files sit next to it.

## In use

- A draft can take a minute or more and the other fields stay open for typing during that time.
- Errors come back as plain sentences in the step, and a failed answer leaves the old content as it was.
- Fix all stops at the first model failure and says why; earlier repairs are kept.
- After an import the step shows counts and buttons to open the project, Storyboard or Publishing.
- Messages say what was left out and why in plain words.
- Fields stay open for typing while the model works, although the answer will replace them.

## Overlaps

- **MCP**: The wizard and the agent tools use the same draft and approve functions Suggestion: Keep sharing one part. It is a good design, and one fix helps both. (src/scriptgen/agentRoute.ts:95, src/mcp/modules/scriptGeneratorTools.ts:98)
- **Project package import (services/projectPackage.ts, project_import_package)**: Same reader and merge, but only the agent tool can drop old shots Suggestion: Share one options object, so step 7 can offer the same choice. (src/services/projectAgentTools.ts:1856, src/scriptgen/importStep.ts:41)
- **SCRIPT_CUE_TIMELINE and the project's Script page**: Both hold a script with scenes and spoken lines, but after step 7 the project copy and the run copy go their own ways. Suggestion: Keep apart, but show in the wizard that the project was changed after the import. (src/scriptgen/script.ts:468, src/services/projectPackage.ts:612)

## Missing

- A list of versions of the run, so one bad AI answer can be undone.
- An estimate of how many model calls or how much money Run all will use before it starts.
- Matching shots by something steadier than their number when a film is revised.
- A warning that a voice recording was made from an older line.
- A choice to remove shots the revised film no longer has; only the agent tool has it.
- Undo for the script, bible and shots. A wrong click or number cannot be taken back.
- A version history of a run, so an older draft of a chapter can be compared or brought back.
- A read-through view of the full narration with total spoken time.
- Knowledge of the earlier spoken lines when the next chapter is written.

## Improvements, best first

- Give every AI step a merge that changes only the part it was asked for, and use it from the wizard, Run all and the agent tools.
- Move a running job out of the page into a small job store, keyed by run id, so any page can show it and only one can run per film.
- Add a "no props in this film" mark to the bible, like the one characters already have.
- A 30 second film on the Music Video structure plans 6 shots for 7 chapters, and every chapter needs a scene, so it comes out at 7 shots (35 s) with no notice; join beats when there are fewer shots than chapters.
- Give each shot a lasting id in the package and match on it; fall back to the number only for old packages.
- Show in the import preview which shots change their line and still hold a picture, clip or recording, and which project shots the film no longer has.
- Never write 'Silent' for a character that has a spoken line; ask the model or the user for a voice.
- Write the real estimated length of a line instead of cutting it at the shot length.
- Ask before chapters with scenes are removed, and keep an undo copy of the run before every step that replaces work.
- Merge AI answers by chapter, scene or shot into the newest run, not as a whole script, bible or shot list.
- Send the last spoken lines and the facts already used to the model with each chapter request.
- Make the Hindi checks language-aware, or keep them silent for languages they cannot read.
- Use a shot's own clip length in the film's length and in the YouTube chapter times.
- The chapter prompt says '(English)' for every language except Hindi (src/scriptgen/script.ts:356); print the real language.

## Tests

- I ran 22 test files of this unit one by one; all passed. They cover the checker, the bible, the brief, Run all and its repairs well. They miss: AI fill keeping a chosen look, edits made in another part while a draft runs, a character redo with outfits and relationships filled, a film without props in Run all, and leaving the page during a job.
- Good tests for the fixes, extras, limits, film folder, re-import plan, file readers, import target and field round-trip. No test for a revised film imported over an old one, a speaking character without voice notes, a decimal shot length, or the planned length cap. folderImport.ts and importStep.ts have no test file of their own.
- Good cover of merging, checking, remapping, Run all and round trips (script, shots, shotsRemap, runAll, nicheCompliance, loreCheck, fieldRoundtrip). Not covered: removing growing chapters that hold scenes, Hindi narration in the glossary and disclaimer checks, edits made while the model answers, chapter times with a per-shot clip length, and an AI answer with an empty prompt over a written shot. runList.test.ts was run: 6 of 6 pass.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0097 | P1 | AI fill replaces the look that you or your channel already chose | partly right | src/scriptgen/briefAi.ts:137 |
| F-0098 | P1 | Importing a revised film puts old pictures, clips and voice recordings on the wrong shots | partly right | src/scriptgen/importStep.ts:41 |
| F-0454 | P2 | Run all stops for good on a film that has no props | confirmed | src/scriptgen/agentRoute.ts:288 |
| F-0455 | P2 | Run all replaces hand-written shots of a chapter when one shot is empty | confirmed | src/scriptgen/agentRoute.ts:310 |
| F-0456 | P2 | YouTube chapter times are wrong when a shot has its own clip length | partly right | src/scriptgen/extras.ts:48 |
| F-0457 | P2 | The Fix button marks a speaking character as 'Silent; never speaks' | confirmed | src/scriptgen/fixes.ts:67 |
| F-0458 | P2 | With Hindi narration, whole sentences are reported as missing glossary terms | confirmed | src/scriptgen/loreCheck.ts:9 |
| F-0459 | P2 | A Hindi film is always told that its disclaimer is missing | confirmed | src/scriptgen/nicheCompliance.ts:96 |
| F-0460 | P2 | The AI writes each chapter without seeing the words already spoken | one reader only | src/scriptgen/script.ts:341 |
| F-0461 | P2 | With Light research no shot names its source | one reader only | src/scriptgen/shots.ts:203 |
| F-0462 | P2 | The planned length of a spoken line is cut at the shot length, so a far too long line looks almost right | partly right | src/scriptgen/shots.ts:252 |
| F-0679 | P3 | An empty AI answer wipes a filled brief field | one reader only | src/scriptgen/briefAi.ts:121 |
| F-0680 | P3 | The Fix button for 'has narration but cites no source' does nothing, and Fix all counts it as done | one reader only | src/scriptgen/fixes.ts:134 |
| F-0681 | P3 | An incomplete AI answer can empty written shots, and a failed part is not mentioned | one reader only | src/scriptgen/shots.ts:607 |
| F-0727 | P4 | The checker says a silent character speaks when the note is a normal sentence | one reader only | src/scriptgen/checker/appQa.ts:44 |
| F-0728 | P4 | The shot size in a shot's description is cut to four letters | one reader only | src/scriptgen/shots.ts:176 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
