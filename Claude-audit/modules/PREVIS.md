# PREVIS

## What it is for

Block a scene in 3D, set shot cameras and lengths, and send frames or an animatic onward.

Previs scenes built from the storyboard.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PREVIS-01 | Build scene from storyboard, shot list, lengths, size, angle, subjects | Fully implemented | IMPROVE | Saved as project previs; links by shot number only. | src/previs/staging.ts, src/workspaces/PrevisWorkspace.tsx |
| FT-PREVIS-02 | Camera move choice | Partially implemented | IMPROVE | Choice not stored. | src/workspaces/PrevisWorkspace.tsx:158-165,441 |
| FT-PREVIS-03 | Import animation clip onto a mannequin | Fully implemented | IMPROVE | Uses stale state after the wait. | src/previs/retarget.ts, src/workspaces/PrevisWorkspace.tsx:211-228 |
| FT-PREVIS-04 | Prop from picture (paid) | Partially implemented | IMPROVE | Remote link only and stale write. | src/workspaces/PrevisWorkspace.tsx:230-244 |
| FT-PREVIS-05 | Frames to storyboard | Fully implemented | IMPROVE | Overwrites sketches without asking. | src/workspaces/PrevisWorkspace.tsx:174-191 |
| FT-PREVIS-06 | Record animatic | Fully implemented | IMPROVE | No stop button. | src/workspaces/PrevisWorkspace.tsx:193-209 |
| FT-PREVIS-07 | Read, build, select, set shots, view a frame, send frames, record animatic | Unable to verify | KEEP | Forwards to the page handler. | src/mcp/modules/previsTools.ts:26-95 |

## How data moves

- Storyboard shots in; previs state saved with project; renders go to storyboard sketches and media.
- Storyboard shots to previs scenes and back as stills.

## Works well, keep

- Pure staging and retargeting with tests
- A shot view comes back as a real image for the agent.

## Missing

- Moving actors and props by hand
- Stop button for recording
- No tool test file for previsTools.

## Improvements, best first

- Functional state updates
- Remap by shotId
- Store the move
- Add a test.

## Tests

- retarget and staging tested; page, engine and mannequin not.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0050 | P1 | Previs 'Frames to Storyboard' replaces hand-drawn sketches with no question and no undo button | partly right | src/workspaces/PrevisWorkspace.tsx:174 |
| F-0255 | P2 | Previs shots keep old shot numbers after storyboard renumbering | confirmed | src/App.tsx:1252 |
| F-0256 | P2 | The camera move chosen in Previs is not remembered | confirmed | src/workspaces/PrevisWorkspace.tsx:158 |
| F-0257 | P2 | 3D Previs long actions write back an old copy and revert edits made meanwhile | partly right | src/workspaces/PrevisWorkspace.tsx:230 |
| F-0258 | P2 | A Previs prop keeps only the web link to its 3D file, so it turns into a box when the link expires | one reader only | src/workspaces/PrevisWorkspace.tsx:236 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
