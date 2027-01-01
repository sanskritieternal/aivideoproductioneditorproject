# CHOREOGRAPHY

## What it is for

Write a timed camera and actor score, play it on a 3D stage, and send moves, stills and video to the film.

MCP choreography sketchbook.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-CHOREOGRAPHY-01 | Score editor with error lines and import from storyboard | Fully implemented | KEEP | Traced to the saved project state. | src/choreography/scoreParser.ts, src/workspaces/ChoreographySketchbookWorkspace.tsx |
| FT-CHOREOGRAPHY-02 | Stage views: scripted, free orbit, stage camera, snap angles, labels, play and scrub, map | Fully implemented | KEEP | Read through. | src/choreography/choreographyStage.ts, src/choreography/ui/StageMapView.tsx |
| FT-CHOREOGRAPHY-03 | Record video, save PNG, copy telemetry, reference video | Partially implemented | IMPROVE | Video is upscaled from the screen canvas; reference video lasts only for the session. | src/choreography/videoExporter.ts:131-150 |
| FT-CHOREOGRAPHY-04 | Send move to storyboard with change table and Undo | Fully implemented | KEEP | Writes lens, focus, movement and sketch to the shot. | src/choreography/ui/SendMovePanel.tsx, src/choreography/cameraMove.ts |
| FT-CHOREOGRAPHY-05 | Live cut and contact sheet | Fully implemented | KEEP | Read through. | src/choreography/liveCut.ts, src/choreography/contactSheet.ts |
| FT-CHOREOGRAPHY-06 | GLB models and score library | Fully implemented | IMPROVE | Library delete has no confirm and same-name save overwrites silently (ChoreographySketchbookWorkspace.tsx:331-333,638). | src/choreography/glbModel.ts, src/choreography/scoreLibrary.ts |
| FT-CHOREOGRAPHY-07 | Assistant control of the page | Fully implemented | IMPROVE | Backup is overwritten on a second change. | src/choreography/ui/useChoreographyAgent.ts |
| FT-CHOREOGRAPHY-08 | Read and change choreography | Unable to verify | KEEP | Page code not read. | src/mcp/modules/choreographyTools.ts |

## How data moves

- Score and settings are saved as project.choreography; video is encoded by the app's FFmpeg; moves go to storyboard shots.
- Tool > live page.

## Works well, keep

- Clear parser errors
- Undo on send to storyboard
- Model size limits

## Missing

- Confirm or undo for library delete
- Full-resolution clean video export

## Improvements, best first

- Render export frames at output size
- Time-stamped backups
- Keep comments when live cut replaces the score

## Tests

- Parser, camera move, stage, library and exporter have tests; panels and hooks do not.
- choreographyTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0144 | P2 | A second assistant change overwrites the backup of your own choreography score | confirmed | src/choreography/ui/useChoreographyAgent.ts:1 |
| F-0145 | P2 | Choreography video export is an enlarged screen grab | one reader only | src/choreography/videoExporter.ts:131 |
| F-0518 | P3 | Inactive cameras on the choreography stage map are drawn with an undefined colour | one reader only | src/choreography/ui/StageMapView.tsx:18 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
