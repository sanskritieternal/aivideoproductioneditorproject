# SYS_SCENE_WALL

## What it is for

A board of reels and scene cards to plan the order of the story, linked with script, shots and references.

A tool page inside the project that shows scenes, shot cards and outfits on one wall.

Data model of the Scene Wall; only the types and sync functions were read.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SCENE_WALL-01 | Move, park, restore and search scenes on the board | Fully implemented | KEEP | Order and parked state are saved in project.json, and moving also works with buttons. | src/workspaces/SceneWallWorkspace.tsx:82, src/workspaces/SceneWallWorkspace.tsx:305, src/workspaces/SceneWallWorkspace.tsx:937 |
| FT-SYS_SCENE_WALL-02 | Edit the shot cards of a scene (title, notes, still) | Broken | REDESIGN | Automatic sync builds the cards of linked shots again after every change of a shot, and the user's text and still are lost. | src/workspaces/SceneWallWorkspace.tsx:871, src/data/sceneWallTypes.ts:319, src/App.tsx:3303 |
| FT-SYS_SCENE_WALL-03 | Link shots to a scene by hand | Broken | REDESIGN | Automatic sync clears all links and makes them again from the scene number of each shot. | src/workspaces/SceneWallWorkspace.tsx:362, src/data/sceneWallTypes.ts:320 |
| FT-SYS_SCENE_WALL-04 | Fill the board from the script, storyboard and concept | Duplicate | MERGE | Two buttons run the same function. | src/workspaces/SceneWallWorkspace.tsx:332, src/workspaces/SceneWallWorkspace.tsx:347 |
| FT-SYS_SCENE_WALL-05 | Delete or duplicate a scene card | Partially implemented | IMPROVE | Delete has no question and no undo, and the next sync brings an empty card back; a duplicate is parked and loses its shot cards. | src/workspaces/SceneWallWorkspace.tsx:172, src/workspaces/SceneWallWorkspace.tsx:181 |
| FT-SYS_SCENE_WALL-06 | Make VFX codes | Fully implemented | KEEP | The codes are made from the prefix and saved with the board. | src/workspaces/SceneWallWorkspace.tsx:406 |
| FT-SYS_SCENE_WALL-07 | Reset the board to 6 reels of 20 scenes | Fully implemented | KEEP | It asks first. | src/workspaces/SceneWallWorkspace.tsx:412 |
| FT-SYS_SCENE_WALL-08 | Switch the Scene Wall on or off, fill it from the project, go back to Storyboard | Fully implemented | KEEP | Each button calls the app's wall functions and the wall is saved with the project. | src/workspaces/project-hub/SceneWallPhase.tsx:1, src/App.tsx:9845 |
| FT-SYS_SCENE_WALL-09 | Generate outfits for the wall | Unable to verify | INVESTIGATE | The button is wired, but the generator behind it was outside my reading. | src/workspaces/project-hub/SceneWallPhase.tsx:1 |
| FT-SYS_SCENE_WALL-10 | Sync scenes from script analysis | Partially implemented | IMPROVE | Replaces user notes and cards. | src/data/sceneWallTypes.ts:480-505 |
| FT-SYS_SCENE_WALL-11 | Park, move and number scenes and VFX codes | Unable to verify | KEEP | Data functions read; the screen was not. | src/data/sceneWallTypes.ts |

## How data moves

- In: script text, shots and references of the open project. Out: the board state in App.tsx, saved in project.json under sceneWall. Uploaded stills are kept as picture data inside project.json.
- In: the current shots, scenes and characters. Out: the wall state, saved in project.json as sceneWall; links to shots follow a renumbering by the shot's id.
- Script analysis and storyboard shots build the wall, saved with the project.

## Works well, keep

- Parked scenes keep their place
- An unclear scene link is not guessed
- Keyboard and button moves next to dragging
- Shot links on the wall follow a renumbered shot.
- Parked scenes are kept
- Storyboard cards are rebuilt from shots

## In use

- The upper buttons and the ticks for automatic linking are on one busy bar
- The inspector uses very small text (10 px classes) in many places

## Overlaps

- **PROJECT**: The Scene Wall step in the hub Suggestion: Keep one shared part (src/App.tsx:1309, src/App.tsx:9881)

## Missing

- Undo
- A mark on cards and links that were changed by hand
- A preview before a sync changes the board
- Nothing further seen in the part I read.

## Improvements, best first

- Mark cards, links and deletions made by hand and leave them alone in a sync
- Add undo for the board
- Save uploaded stills as files in the project folder
- Use one Sync button
- Keep this step as the thin frame it is; work on the wall itself belongs in its own page.
- Never overwrite hand edits on sync

## Tests

- src/data/sceneWallTypes.test.ts tests the building of the board. It was not seen to cover hand-made edits that must survive a sync.
- pipelineB and sceneView tests check that the controls are there and that the scene choice works.
- sceneWallTypes has tests.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0096 | P1 | Running script analysis again replaces your Scene Wall notes and hand-made shot cards | confirmed | src/data/sceneWallTypes.ts:495 |
| F-0452 | P2 | Automatic sync on the Scene Wall wipes text, stills and links the user added by hand | partly right | src/data/sceneWallTypes.ts:319 |
| F-0453 | P2 | Deleting a scene card has no question and no undo | confirmed | src/workspaces/SceneWallWorkspace.tsx:172 |
| F-0677 | P3 | With automatic sync off, a shot list for one scene links the wrong shots on the Scene Wall | one reader only | src/workspaces/ProjectHubWorkspace.tsx:3567 |
| F-0678 | P3 | Two Scene Wall buttons do the same thing | one reader only | src/workspaces/SceneWallWorkspace.tsx:332 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
