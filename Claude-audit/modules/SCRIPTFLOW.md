# SCRIPTFLOW

## What it is for

Page "ScriptFlow Gen": turn a script into scenes, write one video prompt per scene, then film, voice, assemble or send the scenes on.

Assemble a rough cut from a split script.

ScriptFlow Gen: split a script into scenes with one video prompt each (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPTFLOW-01 | Paste a script or import TXT, MD, DOCX, PDF, EPUB, with a choice of chapters and an offline text-recognition offer for a scan | Fully implemented | KEEP | The file is read, the chapters are offered and the text lands in the script box; this is the best script reader in the app. | src/workspaces/ScriptFlowWorkspace.tsx:153-190, src/services/scriptFileImport.ts, src/services/scriptOcrFlow.ts |
| FT-SCRIPTFLOW-02 | Import ready scenes from CSV, JSON or a Fountain screenplay | Fully implemented | IMPROVE | It works and names the columns it left out, but the page's own export does not write speaker and mood, so a round trip loses them. | src/services/sceneTableImport.ts:44-181, src/workspaces/ScriptFlowWorkspace.tsx:153-190 |
| FT-SCRIPTFLOW-03 | Split the script into scenes in six ways (auto, headings, paragraphs, lines, length, dialogue) | Fully implemented | IMPROVE | All modes work and are tested; a screenplay with the name on its own line is not seen as dialogue. | src/services/scriptFlow.ts:189-269, src/workspaces/ScriptFlowWorkspace.tsx:468-476 |
| FT-SCRIPTFLOW-04 | See who speaks and with which voice | Fully implemented | KEEP | Uses the same voice plan as the Voice page, with locked character voices first. | src/workspaces/ScriptFlowWorkspace.tsx:122-137, 490-500 |
| FT-SCRIPTFLOW-05 | Write, rewrite and vary the prompts, one scene or all, 1-5 at once, with Stop | Partially implemented | IMPROVE | Works while the page stays open; answers that arrive after leaving the page are thrown away. | src/workspaces/ScriptFlowWorkspace.tsx:192-249, 442-447 |
| FT-SCRIPTFLOW-06 | Edit, move, merge, delete, add and clear scenes | Fully implemented | IMPROVE | Works, but there is no undo on this page. | src/workspaces/ScriptFlowWorkspace.tsx:406-417, 517-540, 656 |
| FT-SCRIPTFLOW-07 | Use nine built-in prompt templates or make, copy, import and export your own | Fully implemented | KEEP | Saved on this computer and readable from a VEO Studio template file. | src/workspaces/ScriptFlowWorkspace.tsx:419-432, 547-578 |
| FT-SCRIPTFLOW-08 | Film one scene or all scenes | Partially implemented | IMPROVE | Films through VEO Studio or a custom endpoint only; it films finished scenes again, does not look at the spending limit and forgets results when the page is left. | src/workspaces/ScriptFlowWorkspace.tsx:251-288, 448, 532 |
| FT-SCRIPTFLOW-09 | Put the filmed clips on the Timeline in order | Fully implemented | KEEP | Finds the clips in the media list and appends them in scene order. | src/workspaces/ScriptFlowWorkspace.tsx:290-300 |
| FT-SCRIPTFLOW-10 | Assemble a rough cut with narration, subtitles, music and cross-fades | Fully implemented | KEEP | Makes missing narration after a cost question, measures the clips and places everything on the Timeline. | src/workspaces/ScriptFlowWorkspace.tsx:336-370, 614-645, src/mcp/modules/roughCutTools.ts:17 |
| FT-SCRIPTFLOW-11 | Send the scenes to the storyboard, with or without narration | Fully implemented | IMPROVE | Works, but the question cannot be cancelled and scene numbers start at 1 again when added after existing shots. | src/workspaces/ScriptFlowWorkspace.tsx:372-383, src/services/scriptFlow.ts:361-375 |
| FT-SCRIPTFLOW-12 | Send the prompts to the Bulk queue or the words to the Voice page | Fully implemented | KEEP | Both hand-overs arrive with the right shape, length and speakers. | src/workspaces/ScriptFlowWorkspace.tsx:385-391, 533, 649 |
| FT-SCRIPTFLOW-13 | Copy or export the prompts as txt, numbered txt, csv or json | Partially implemented | IMPROVE | The csv and json files leave out speaker and mood. | src/services/scriptFlow.ts:350-358 |
| FT-SCRIPTFLOW-14 | Let an AI agent split a script, list templates, read a script file and assemble a cut | Fully implemented | KEEP | The tools use the same functions as the page and have tests. | src/mcp/modules/voiceScriptFlowTools.ts:100-115, src/mcp/modules/roughCutTools.ts:17 |
| FT-SCRIPTFLOW-15 | Assemble narration and text clips on the Timeline | Unable to verify | KEEP | One test exists; result not traced in the app. | src/mcp/modules/roughCutTools.ts:17 |
| FT-SCRIPTFLOW-16 | Split, write and edit prompts, film all, export .txt/.csv/.json | Unable to verify | KEEP | Button names exist in the source; flows were not traced. | docs/pages/PAGE_SCRIPTFLOW.md |

## How data moves

- In: pasted text or a file, project characters, the storyboard and the media list. Out: filmed clips go to the project's media list, scenes go to the storyboard, Bulk queue, Voice page or Timeline. The script, scenes and settings themselves are saved only in this computer's browser storage (scriptflow_draft_v1, scriptflow_assemble_v1, scriptflow_templates_v1), not in the project.
- Scenes in, Timeline clips out.
- Script text in; prompts out to video generation, rough cut, bulk queue or files.

## Works well, keep

- Best script import of the app: chapters, footnotes, two columns, offline text recognition with a warning to check the text
- Locked character voices are used, and the cast is shown before anything is made
- Clear messages with counts and the first error
- Filming asks first and says how many clips
- The guide uses the current page name and explains the rename.

## In use

- Steps are clear: script, split, prompts, film, assemble
- A busy label with Stop is shown while the page is open; each clip is also in the task list
- Several questions use the cancel button for a second action, so Escape does something
- No keyboard shortcuts for scenes

## Overlaps

- **PROJECT (script upload, AI assistant, Auto cut)**: Two different script readers Suggestion: Share one part: use the ScriptFlow reader everywhere, so every upload gets chapters, text recognition and the same file types. (src/services/scriptFileImport.ts versus src/services/documentParsingService.ts:52-75 and src/services/pdfParsingService.ts)
- **AUTEUR_SCRIPT_STUDIO and the Script Generator**: Three places to write or prepare a script Suggestion: Keep apart: the owner decided this; add hand-over buttons between them. (src/App.tsx:10505-10526)

## Missing

- Saving the work with the project
- "Film only the scenes without a clip"
- Undo
- Use of project characters and their pictures when filming, so faces stay the same
- Final Draft (.fdx) import
- A price beside Film all scenes, not only the number of clips

## Improvements, best first

- Save script, scenes and settings in the project file
- Keep the running job outside the page (as the Bulk queue does), so leaving the page is safe
- Film only scenes without a clip by default, with a second choice to film all again
- Check the user's spending limit before each clip
- Write speaker and mood in the CSV and JSON export

## Tests

- scriptFlow (17), sceneTableImport (7), scriptImport (27) and the agent tools are tested. The page itself, scriptFileImport and scriptOcrFlow have no test. No test covers export then import with speakers, leaving the page during a run, or filming only what is missing.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0072 | P1 | Leaving ScriptFlow while it writes or films loses the results | confirmed | src/workspaces/ScriptFlowWorkspace.tsx:251 |
| F-0336 | P2 | The ScriptFlow export loses speaker and mood | one reader only | src/services/scriptFlow.ts:354 |
| F-0337 | P2 | A screenplay PDF in ScriptFlow joins the speaker's name with the spoken line | one reader only | src/services/scriptImport.ts:431 |
| F-0338 | P2 | ScriptFlow work is not saved with the project | partly right | src/workspaces/ScriptFlowWorkspace.tsx:107 |
| F-0339 | P2 | "Film all scenes" films finished scenes again | confirmed | src/workspaces/ScriptFlowWorkspace.tsx:260 |
| F-0340 | P2 | ScriptFlow filming does not look at the spending limit | confirmed | src/workspaces/ScriptFlowWorkspace.tsx:272 |
| F-0341 | P2 | "Send to Storyboard" cannot be cancelled | one reader only | src/workspaces/ScriptFlowWorkspace.tsx:374 |
| F-0607 | P3 | Scene numbers start at 1 again when ScriptFlow scenes are added after existing shots | one reader only | src/services/scriptFlow.ts:368 |
| F-0608 | P3 | A short opening before the first chapter is dropped without a note | one reader only | src/services/scriptImport.ts:355 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
