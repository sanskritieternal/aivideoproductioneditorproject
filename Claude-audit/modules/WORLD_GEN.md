# WORLD_GEN

## What it is for

Make 3D worlds with World Labs from text, picture or video link.

List, generate and reuse 3D worlds.

Make 3D worlds from text, picture or video (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-WORLD_GEN-01 | Generate from text, image file or link, 360 panorama, video link, with model choice | Partially implemented | IMPROVE | No resume after timeout; stale history write. Not run live. | src/workspaces/WorldGenerationWorkspace.tsx:120-208, src/services/worldLabsService.ts:275-328 |
| FT-WORLD_GEN-02 | World history and viewer | Partially implemented | IMPROVE | Keeps 50, links only, no delete or rename. | src/services/worldHistory.ts, src/services/worldViewerUrl.ts |
| FT-WORLD_GEN-03 | Save all assets to Library | Partially implemented | IMPROVE | Adds remote links typed as pictures. | src/workspaces/WorldGenerationWorkspace.tsx:211-237 |
| FT-WORLD_GEN-04 | Add mesh to Set Design | Fully implemented | KEEP | Appended to Set Design assets. | src/App.tsx:3913-3921 |
| FT-WORLD_GEN-05 | Convert splat to mesh | Placeholder | REMOVE | Disabled 'Coming soon' button. | src/workspaces/WorldGenerationWorkspace.tsx:523-528 |
| FT-WORLD_GEN-06 | Generate a world, save its assets, send the mesh to Set Design | Unable to verify | KEEP | Guarded by the paid gate; provider and file saving not traced. | src/mcp/modules/worldTools.ts:62-175 |
| FT-WORLD_GEN-07 | Choose input and model, view the world, save assets, send a mesh to Set Design | Unable to verify | KEEP | Labels exist in the source; not traced. | docs/pages/PAGE_WORLD_GEN.md |

## How data moves

- Prompt or media goes to api.worldlabs.ai through the desktop request bridge; returned links are saved in project.worldGen.
- Prompt to World Labs service, result into the worldGen extra and media.
- Input to a world model; assets saved and a mesh sent to Set Design.

## Works well, keep

- Viewer frame limited to worldlabs.ai
- No key leak seen in the request path
- Paid generation is guarded.

## Missing

- Local download of results
- Resume of a pending job
- Cost shown before generating

## Improvements, best first

- Save pending operation id
- Download assets into the project
- Functional state update

## Tests

- Registry and viewer URL tested; page and polling not seen tested.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0504 | P2 | A world that takes longer than 5 minutes is reported as failed and cannot be fetched later | partly right | src/services/worldLabsService.ts:278 |
| F-0505 | P2 | World generation saves the history as it was when you pressed Generate | confirmed | src/workspaces/WorldGenerationWorkspace.tsx:196 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
