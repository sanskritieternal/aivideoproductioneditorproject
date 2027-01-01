# SCENE_MAP

## What it is for

Shared stage model for the floor plan and the 3D set: cameras, shots, characters, lighting plan, sun position, depth of field and light metering.

Plan a scene from above: place walls, furniture, people, cameras and lights, time their moves, check the shots, send them to the Storyboard and export the plan. I read the Camera plan and Lighting parts. The older 2D plan and 3D blockout views were not on my list.

Plan the shoot from above: walls, characters, cameras and their moves over time, with a viewfinder, a shot list, checks for crossing the 180-degree line, and a hand-over to the Storyboard.

Top-down plan of a set with cameras, lights and people, with a 3D blockout.

Camera plan, lighting and classic overview tools.

Floor plan, camera plan, blocking and lighting plan (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCENE_MAP-01 | Plan cameras, characters and shots that stay shared with the 3D set | Unable to verify | KEEP | Logic read and adapter callers found; the plan screens are outside this reading list. | src/scene/stageModel.ts, src/scene/setDesignAdapter.ts, src/shotdesigner/planModel.ts:90-108 |
| FT-SCENE_MAP-02 | Lighting plan with fixtures and a light meter | Unable to verify | KEEP | Imported by the lighting editor, overlay and export; screens not traced. | src/scene/lightingPlan.ts, lightFixtures.ts, lightMeter.ts |
| FT-SCENE_MAP-03 | Sun position by place and time, and depth of field readout | Unable to verify | KEEP | Pure calculations read; used by the plan panels and Set Design. | src/scene/sunPosition.ts, sharedSun.ts, depthOfField.ts |
| FT-SCENE_MAP-04 | Place and edit walls, objects, characters and cameras; select, drag, rotate, duplicate, delete, nudge with arrow keys | Partially implemented | IMPROVE | Works, but Lock only stops mouse dragging, and walls or shapes made in 3D are drawn at the wrong size. | src/shotdesigner/ui/ScenePlanEditor.tsx:161, src/shotdesigner/ui/ScenePlanEditor.tsx:298, src/shotdesigner/commands.ts:532 |
| FT-SCENE_MAP-05 | Animate with position marks on a timeline and play it | Fully implemented | KEEP | Edits go through the commands and are saved in the set design document. | src/shotdesigner/commands.ts:1, src/shotdesigner/session.ts:158 |
| FT-SCENE_MAP-06 | Undo and redo, shared with Set Design; shared selection | Fully implemented | KEEP | Scene Map writes go through the set design bus, so there is one history. | src/shotdesigner/setDesignSelectionSync.ts:30, src/App.tsx:1295 |
| FT-SCENE_MAP-07 | Viewfinder picture per camera, save a shot still | Fully implemented | IMPROVE | Stills are saved in the plan, but are not renewed when the camera moves. | src/shotdesigner/ui/ScenePlanPanels.tsx:68, src/shotdesigner/cameraView.ts:153 |
| FT-SCENE_MAP-08 | Shot list: order, size, movement; send all to Storyboard | Partially implemented | IMPROVE | The link uses the shot number, which changes when storyboard shots are inserted. | src/shotdesigner/storyboardLink.ts:53, src/shotdesigner/ui/ScenePlanPanels.tsx:370 |
| FT-SCENE_MAP-09 | Warnings: camera in a wall, hidden actor, focus, jump cut, 180 degree line | Fully implemented | IMPROVE | The logic is sound for plan-made items, but gets wrong sizes for items made in 3D. | src/shotdesigner/planChecks.ts:56, src/shotdesigner/planChecks.ts:97 |
| FT-SCENE_MAP-10 | Freeze and restore the whole scene | Partially implemented | IMPROVE | Restore works, but there is no delete and each snapshot copies all pictures. | src/shotdesigner/commands.ts:817, src/shotdesigner/ui/ScenePlanPanels.tsx:240 |
| FT-SCENE_MAP-11 | Background floor picture with two-point scale; roads, paths, measuring, sun place and time | Fully implemented | KEEP | Saved in the stage data and drawn by the shared plan drawing. | src/shotdesigner/ui/ScenePlanEditor.tsx:340, src/shotdesigner/planCommands.ts:1, src/shotdesigner/ui/PlanExtras.tsx:1 |
| FT-SCENE_MAP-12 | Import elements from the old 2D overview | Fully implemented | IMPROVE | Pressing it again adds the same items a second time. | src/shotdesigner/overviewImport.ts:9, src/shotdesigner/ui/ScenePlanEditor.tsx:334 |
| FT-SCENE_MAP-13 | Export PDF, PNG, SVG, Excel, CSV, JSON | Partially implemented | IMPROVE | PDF turns non-Latin text into question marks and CSV uses semicolons. | src/shotdesigner/exportService.ts:39, src/shotdesigner/pdfWriter.ts:16, src/shotdesigner/exporters.ts:63 |
| FT-SCENE_MAP-14 | Lighting view: move lights, readings per shot, gear list, lighting PDF, put the light into storyboard shots and take it out | Fully implemented | IMPROVE | Traced to storyboard shot writes, but it relies on the same number link, and Take it out is forgotten when the view closes. | src/shotdesigner/ui/LightingPlanEditor.tsx:1, src/shotdesigner/lightingActions.ts:16, src/shotdesigner/lightingExport.ts:59 |
| FT-SCENE_MAP-15 | Assistant tools: read, check, change, play, render, export, send to Storyboard, lighting (scene_map_*) | Fully implemented | KEEP | They run the same commands as the screen (tool handlers were only partly read). | src/mcp/modules/sceneMapTools.ts:263, src/mcp/modules/sceneLightingTools.ts:50 |
| FT-SCENE_MAP-16 | Place and edit cameras, characters and walls in the plan inspector | Fully implemented | KEEP | Each change is a command written into the shared set and saved with the project. The drawing area itself (ScenePlanEditor) was not on my list. | src/shotdesigner/ui/ScenePlanPanels.tsx, src/shotdesigner/commands.ts:406, src/shotdesigner/useSceneMapBridge.ts, src/App.tsx:1269 |
| FT-SCENE_MAP-17 | See the picture of the chosen camera in the viewfinder and keep it as the shot frame | Fully implemented | IMPROVE | Works and is saved, but the kept picture never gets out of date in the app's eyes. | src/shotdesigner/ui/ScenePlanPanels.tsx:69, src/shotdesigner/exportService.ts:32 |
| FT-SCENE_MAP-18 | Animate characters and cameras over time | Partially implemented | IMPROVE | Keys and play work, but removing the motion of a camera changes its height and tilt, and a dragged key does not move until it is dropped. | src/shotdesigner/ui/ScenePlanPanels.tsx:301, src/shotdesigner/commands.ts:612, src/shotdesigner/commands.ts:679 |
| FT-SCENE_MAP-19 | Read and edit the shot list, with size, lens, move and axis warnings | Fully implemented | KEEP | Rows are worked out from the plan and saved edits come back on reload. | src/shotdesigner/ui/ScenePlanPanels.tsx:365, src/shotdesigner/shotList.ts:123 |
| FT-SCENE_MAP-20 | Send all plan shots to the Storyboard | Partially implemented | IMPROVE | The first send is right; later sends carry an old picture and can hit the wrong shot after shots were inserted or moved. | src/shotdesigner/ui/ScenePlanPanels.tsx:376, src/shotdesigner/storyboardLink.ts:53, src/App.tsx:1260 |
| FT-SCENE_MAP-21 | Export the plan, shot list and frames | Unable to verify | KEEP | The code is complete on reading and has render tests, but I did not open an exported file. | src/shotdesigner/exportService.ts:39, src/shotdesigner/exporters.ts:181 |
| FT-SCENE_MAP-22 | Agents: read, check, change, render, export and send the plan (scene_map tools) | Partially implemented | IMPROVE | The tools use the same commands, so the send tool has the same old-picture and wrong-shot faults. | src/mcp/modules/sceneMapTools.ts:113, src/mcp/modules/sceneMapTools.ts:258, src/mcp/modules/sceneMapTools.ts:272 |
| FT-SCENE_MAP-23 | Scene tabs and new scene | Partially implemented | IMPROVE | No rename or delete of scenes. | src/workspaces/SceneMapWorkspace.tsx |
| FT-SCENE_MAP-24 | Place, move, rotate, resize and colour elements; grid snap, pan, zoom | Fully implemented | KEEP | Saved as project.sceneMap; delete has no confirm. | src/workspaces/SceneMapWorkspace.tsx, src/data/sceneMapTypes.ts |
| FT-SCENE_MAP-25 | 3D blockout with drag, camera view and reset view | Broken | IMPROVE | Drag saves stale state. | src/components/SceneMap3DView.tsx:198-338 |
| FT-SCENE_MAP-26 | Linked shots | Disconnected | INVESTIGATE | Saved and renumbered, but nothing reads them. | src/data/sceneMapTypes.ts:159 |
| FT-SCENE_MAP-27 | Edit the scene, cameras, characters and lights and send shots to the storyboard | Fully implemented | KEEP | Writes go to the sceneMap extra, which App saves; covered by 7 tests. | src/mcp/modules/sceneMapTools.ts, src/App.tsx:8583 |
| FT-SCENE_MAP-28 | Export the plan into the project folder | Broken | IMPROVE | Wrong Electron API name. | src/mcp/modules/sceneMapTools.ts:295-301 |
| FT-SCENE_MAP-29 | Lighting gear, lighting plan to storyboard, export | Unable to verify | KEEP | Tool side read only. | src/mcp/modules/sceneLightingTools.ts:22-50 |
| FT-SCENE_MAP-30 | Plan scenes: walls, cameras, roads, sun, focus, blocking timeline, shot list, lighting | Unable to verify | KEEP | Button names exist in the source; saving was not traced. | docs/pages/PAGE_SCENE_MAP.md |

## How data moves

- Stored set document (cameras, person assets, stage) is read into a stage view, edited, and written back into the same setDesign field.
- Input is the project's set design document, storyboard shots and character references. The adapter turns cameras and stand-in people into a plan view; commands change it; it is written back to the set design document and saved with the project. Send to Storyboard and Send light write into storyboard shots (description, camera angle, sketch picture, notes, prompt lines). Exports are downloaded files.
- In: the shared set (setDesign with its stage data: tracks, shots, lines), storyboard shots, references and the overview data sceneMap. Out: new or changed storyboard shots (camera angle, sketch picture, characters, note), exported files, and changes to the shared set. The plan is saved inside setDesign in project.json, the overview in sceneMap; shot frames are kept as pictures inside the plan data.
- project.sceneMap in app state, saved with the project.
- Scene map extra in, edited map and storyboard shots out.
- Per the guide and the reference tables, scene maps belong to the project.

## Works well, keep

- One data model for 2D plan and 3D set
- Values are clamped on load so bad saved data does not crash the view
- One stored scene for 2D, 3D and assistant tools, with no second copy of cameras or people.
- All edits are commands with input checks, so screen and tools behave the same.
- CSV export protects against spreadsheet formulas.
- A second sync replaces the camera note instead of adding another.
- 2D plan and 3D set share one document, one selection and one undo history
- The 180-degree check and the shot sizes come from the real camera geometry
- A second send replaces its own camera note and does not repeat it, and it keeps descriptions and characters the user wrote
- Commands are pure functions, so they are easy to test
- Project references can be dragged onto the plan
- Shot links follow renumbering
- Exports in several formats.
- The guide is detailed.

## In use

- Keyboard: V, W, M, F, C, H tools, R rotate, K mark, L aim, arrows nudge, space play, 0 show all. The canvas must have focus.
- The empty state offers Create Room or an example dialogue.
- Empty states are clear: no camera yet, and each camera makes a shot by itself
- Previous and next key buttons and playback speed are there
- Send all tells how many shots were sent and how many are new, but not what was replaced
- Undo after Send all takes back the links but not the storyboard shots, so a second send can make the shots again
- The 3D view covers the palette and properties

## Overlaps

- **SET_DESIGN**: Both edit the same objects but size walls and shapes differently and treat Lock differently. Suggestion: Share one size table and one lock rule. (src/shotdesigner/planModel.ts:128, src/setdesign/sceneModel.ts:39, src/setdesign/commands.ts:544)
- **CHOREOGRAPHY**: Both plan camera moves and send them to storyboard shots Suggestion: Keep the pages apart, as decided, but share the panel that shows the changes before sending. (src/choreography/ui/SendMovePanel.tsx:21, src/shotdesigner/storyboardLink.ts:36)

## Missing

- A stable link between a plan shot and a storyboard shot.
- A way to delete a snapshot.
- Real sizes of 3D walls and imported models on the plan.
- Choice of CSV separator.
- A sign on a shot that its kept picture no longer matches the camera, with a refresh button
- A preview of what Send all will change in the Storyboard, as Choreography and the lighting plan already have
- Sending only the chosen shots
- Scene rename and delete
- Background floor plan picture (field exists, unused)

## Improvements, best first

- Note that loading cuts very long frame addresses at 8 million characters instead of rejecting them (stageModel.ts:331)
- Store the storyboard shot's lasting id (shotId) in the plan shot.
- Take footprint and category from the real 3D geometry for walls, primitives, room parts and models.
- Make move, rotate and delete respect Lock.
- Re-render automatic stills when the camera changed, and keep pictures out of snapshots.
- The lighting map is always dark, also in light theme (src/shotdesigner/ui/LightingPlanMap.tsx).
- Link plan shots to the permanent id of the storyboard shot, not to its number
- Make new pictures when the camera, lens, time or characters of a shot have changed
- Show the before and after of each shot before Send all writes to the Storyboard
- Keep height and tilt when motion is removed
- Move a timeline key under the pointer while it is dragged
- Fix stale callback
- Dispose label sprite textures in 3D view
- Fix the save path.
- Mark lighting-to-storyboard as destructive, since it overwrites the sketch.
- Fix the shifted field descriptions in the Scene Map reference page.

## Tests

- depthOfField, lightMeter, setDesignAdapter, sunPosition and planExtras have test files (not opened).
- Covered: commands, optics, checks, lighting words, CSV formula safety, PDF structure, shared undo, storyboard note prefix. Not covered: storyboard shots renumbered or inserted, 3D-made walls or rooms on the plan, locked objects, non-Latin text in PDF, snapshot size.
- Tests cover commands, lighting, plan extras, rendering, selection and undo sharing, and the camera note of a sent shot; I ran storyboardLink.test.ts (3 pass) and setDesignSelectionSync.test.ts (2 pass). They miss: a second send after the camera moved, a send after storyboard shots were renumbered, and removing motion from a camera with height or tilt. The screen parts have no tests.
- No test of the 3D view or page in my list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0066 | P1 | Send all to storyboard changes the wrong shot after storyboard shots were inserted or renumbered | confirmed | src/App.tsx:1260 |
| F-0067 | P1 | Dragging in the Scene Map 3D blockout undoes earlier changes | confirmed | src/components/SceneMap3DView.tsx:198 |
| F-0068 | P1 | A second Send all to storyboard sends the old picture with the new camera text | confirmed | src/shotdesigner/ui/ScenePlanPanels.tsx:376 |
| F-0314 | P2 | scene_map_export with saveToProject always fails in the desktop app | confirmed | src/mcp/modules/sceneMapTools.ts:297 |
| F-0315 | P2 | Remove motion changes the height and tilt of a camera | one reader only | src/shotdesigner/commands.ts:679 |
| F-0316 | P2 | Every Freeze copies the background picture and all shot stills into the project, with no way to delete them | one reader only | src/shotdesigner/commands.ts:822 |
| F-0317 | P2 | CSV shot list and gear list use semicolons and may open in one column in Excel | one reader only | src/shotdesigner/exporters.ts:63 |
| F-0318 | P2 | Plan and lighting PDFs print Hindi and other non-Latin text as question marks | confirmed | src/shotdesigner/pdfWriter.ts:22 |
| F-0319 | P2 | Walls and several shapes added in 3D Set Design appear at the wrong size on the Scene Map, so camera and light checks are wrong | confirmed | src/shotdesigner/planModel.ts:137 |
| F-0320 | P2 | Camera plan and lighting stay linked to a storyboard shot by its number, so after shots are inserted they overwrite a different shot | confirmed | src/shotdesigner/storyboardLink.ts:53 |
| F-0592 | P3 | Shot frames of the camera plan are kept inside project.json | one reader only | src/services/projectService.ts:1622 |
| F-0593 | P3 | Locked characters and cameras can still be moved, turned and deleted from the Scene Map | partly right | src/shotdesigner/commands.ts:532 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
