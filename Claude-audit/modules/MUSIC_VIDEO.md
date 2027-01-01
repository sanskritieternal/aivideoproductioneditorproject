# MUSIC_VIDEO

## What it is for

Turn a song into a beat-cut shot plan, film the shots and lay them with lyrics on the timeline.

MCP music video maker.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-MUSIC_VIDEO-01 | Choose a song and find beats and sections on this computer | Fully implemented | KEEP | Local analysis with join and split of sections. | src/musicVideo/songSections.ts, src/musicVideo/musicVideoStore.ts:113-130 |
| FT-MUSIC_VIDEO-02 | Time lyrics from LRC, a guess, transcription, tapping or by hand | Fully implemented | KEEP | Words are never changed and several scripts are handled. | src/musicVideo/lyrics.ts |
| FT-MUSIC_VIDEO-03 | Cut shots on the beat, ask a text model for them, edit, join and split | Fully implemented | KEEP | Spend limit is checked and the reply is validated. | src/musicVideo/shotPlan.ts, src/musicVideo/musicVideoApp.ts:28-40 |
| FT-MUSIC_VIDEO-04 | Send shots to the storyboard, generate them and build the timeline with captions | Fully implemented | IMPROVE | Slowed films do not play smoothly in preview. | src/musicVideo/musicVideoStore.ts, src/musicVideo/shotPlan.ts:125-147 |
| FT-MUSIC_VIDEO-05 | Keep the plan for later | Partially implemented | IMPROVE | One draft for all projects, outside the project file. | src/musicVideo/musicVideoStore.ts:67, src/musicVideo/musicVideoApp.ts:13 |
| FT-MUSIC_VIDEO-06 | Analyse a song, time lyrics, plan and edit shots, make them | Unable to verify | INVESTIGATE | analyse replaces the current music video without a destructive mark; whether it can be recovered was not checked. | src/mcp/modules/musicVideoTools.ts:36-80 |

## How data moves

- A song from the Media Bin is decoded locally; prompts go to the chosen text model; shots go into project shot prompts and clips onto the timeline; the plan itself stays in localStorage.
- Tool > music video store > media and timeline.

## Works well, keep

- Short or missing films are reported instead of hidden
- Lyrics and wishes are marked as material, not instructions
- Planning generates nothing until the user approves

## Missing

- Plan saved with the project
- Export of the shot list with timecodes

## Improvements, best first

- Store the plan in the project
- Ask before replacing an existing music video

## Tests

- Planning and store logic have tests; no test for two projects sharing the draft.
- No musicVideoTools test seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0232 | P2 | Music Video keeps only one saved plan for all projects | one reader only | src/musicVideo/musicVideoStore.ts:67 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
