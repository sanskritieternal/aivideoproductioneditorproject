# SCRIPT_GEN_RUNS

## What it is for

Here only the start of a film from a free description.

The list of all films being written.

List all films that are being written, start a new one, and open, copy or delete one.

Lets an agent read runs, submit step answers and approve steps.

List of script runs, one per film (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_GEN_RUNS-01 | Describe your film in your own words and get a filled brief | Fully implemented | KEEP | The words go to the model, the answer is checked against the Library, shown to the user, and a run is made and opened. | src/scriptgen/describeFilm.ts:81, src/scriptgen/describeFilm.ts:103, src/scriptgen/describeFilm.ts:180, src/workspaces/script-generator/RunsWorkspace.tsx:57 |
| FT-SCRIPT_GEN_RUNS-02 | Start a new run from a topic, or from a written description with AI | Fully implemented | KEEP | The run is made with the Library defaults, saved and opened. | src/workspaces/script-generator/RunsWorkspace.tsx:1, src/scriptgen/brief.ts:219 |
| FT-SCRIPT_GEN_RUNS-03 | Search and filter runs by niche and state | Fully implemented | KEEP | The filter works on the saved runs. | src/scriptgen/runList.ts:53, src/scriptgen/runList.ts:80 |
| FT-SCRIPT_GEN_RUNS-04 | See the step reached, the check result and where a run was imported | Fully implemented | KEEP | The values are worked out from the run itself. | src/scriptgen/runList.ts:39, src/scriptgen/runList.ts:62, src/scriptgen/runList.ts:76 |
| FT-SCRIPT_GEN_RUNS-05 | Duplicate a run | Broken | IMPROVE | The copy in the app is right, but it keeps the original's film folder and overwrites its files. | src/scriptgen/runList.ts:91, src/workspaces/script-generator/RunsWorkspace.tsx:73, src/scriptgen/filmFolder.ts:45 |
| FT-SCRIPT_GEN_RUNS-06 | Delete a run after a question | Fully implemented | KEEP | It asks first and removes only the saved run. | src/workspaces/script-generator/RunsWorkspace.tsx:73 |
| FT-SCRIPT_GEN_RUNS-07 | Start a run from a topic with niche, research and approval mode | Fully implemented | KEEP | The run is saved in the database and the Wizard opens on it. | src/workspaces/script-generator/RunsWorkspace.tsx:39-48, src/workspaces/script-generator/RunsWorkspace.tsx:119-120 |
| FT-SCRIPT_GEN_RUNS-08 | Start a run by describing the film in your own words | Fully implemented | KEEP | The model reads the text and the Wizard then shows what was understood and what was not used. | src/workspaces/script-generator/RunsWorkspace.tsx:49-67, src/workspaces/script-generator/RunsWorkspace.tsx:92-100, src/workspaces/script-generator/FromDescriptionCard.tsx:1 |
| FT-SCRIPT_GEN_RUNS-09 | See how far each film is and whether its files pass the check | Fully implemented | KEEP | The check column runs the real checker on each run. | src/workspaces/script-generator/RunsWorkspace.tsx:36, src/workspaces/script-generator/RunsWorkspace.tsx:152-160, src/scriptgen/runList.ts:62 |
| FT-SCRIPT_GEN_RUNS-10 | Copy or delete a run | Fully implemented | IMPROVE | Both work, but the delete question names only the brief although the whole film text goes. | src/workspaces/script-generator/RunsWorkspace.tsx:70-80 |
| FT-SCRIPT_GEN_RUNS-11 | List and read runs, submit an answer, approve a step | Unable to verify | KEEP | Answers go through the app's own checks into its store; wizard behaviour was not traced. | src/mcp/modules/scriptGeneratorTools.ts:73-170 |
| FT-SCRIPT_GEN_RUNS-12 | Start, describe, search, filter, open, duplicate and delete runs | Unable to verify | KEEP | Not traced to storage. | docs/pages/PAGE_SCRIPT_GEN_RUNS.md |

## How data moves

- In: the text you type and the Library lists. Out: a new run with the understood fields marked as decided, saved in the store and opened in the wizard.
- In: all runs of the browser database. Out: new, copied or deleted run records; opening a run moves to the wizard.
- In: runs, niches and settings from the Script Generator database, the text model for the description. Out: a new, copied or removed run, and the chosen run id for the Wizard. Saved in the browser database plus the copy on disk.
- Run from the generator store, prompt and schema to the agent, checked answer back to the store.
- Runs come from this page or from Topics and end in an import into Project work.

## Works well, keep

- You see what was understood and what was left out before the film is made.
- Shows at a glance how far each film is and whether it passes the check.
- Search, niche and state filters.
- A failed disk copy or database save is shown to the user as a notice.
- The description example is written in plain words and shows what can be said.
- Agent answers are validated like model answers and dropped parts are listed.
- Short and clear.

## In use

- The button stays off with a reason when no text model is ready.
- Delete has a confirmation; Duplicate has no note about the film folder.
- New run opens a form on the same page; a missing text model turns off only the description button, with the reason as a tooltip.
- An empty Library shows a notice and still lets the user start.

## Overlaps

- **SCRIPT_GEN_TOPICS**: Two places to start a film. Suggestion: Share one start form. (src/workspaces/script-generator/RunsWorkspace.tsx:39-48, src/workspaces/script-generator/TopicsWorkspace.tsx:131-142)

## Missing

- A second round where you correct the description and keep the rest.
- Archive or restore for deleted runs.
- A trash or undo for a deleted run.
- Groups for the episodes of a series.
- A mark that shows a run is being written by the model right now.

## Improvements, best first

- Accept a number given as a JSON number; today a length of 120 is dropped with no note when a model route returns it that way.
- Clear the folder when a run is copied.
- Say in the delete question what is really lost: research, bible, script, shots and extras.
- Keep a deleted run for 30 days in a trash list.
- Show a Working mark when Run all or a draft is running for a film.
- Check what happens when the wizard is open and edited while an agent submits.

## Tests

- src/scriptgen/describeFilm.test.ts (8 tests, all pass). No test gives a length as a number.
- runList.test.ts covers steps, state, filter and the copy, but not the folder of the copy (run here: 6 of 6 pass).
- src/scriptgen/runList.test.ts and describeFilm.test.ts cover states, filters and reading a description. The page itself is only checked for its style sheet and layout names.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0327 | P2 | A duplicated film writes its files over the original film's files | partly right | src/scriptgen/runList.ts:91 |
| F-0600 | P3 | The delete question for a run names only the brief, and a topic is deleted with no question at all | one reader only | src/workspaces/script-generator/RunsWorkspace.tsx:77 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
