# SET_DESIGN

## What it is for

My file here is the list of asset packs that the set builder can use.

Build a 3D set (Blender-like tabs plus a Classic tab), light and film it, bring in library models, and send reference pictures to the storyboard.

Build the set in 3D. I read the engine files: scene model, three.js builder, rooms and furniture, groups, keyframe animation, spatial checks, textures and the app bridge. The workspace screen and most commands were not on my list.

Build a film set in 3D: place models, shapes, cameras and lights, light the set, animate it, take a reference frame for a storyboard shot, and get models from free libraries or AI. A Blender-like workspace (Layout, Camera, Lighting, Assets) sits beside the older Classic page.

Set design scene commands, asset libraries and paid blockout, world and director runs.

3D set, camera and light design (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SET_DESIGN-01 | Use built-in sky pictures, materials and render presets in a set | Fully implemented | KEEP | The set page reads the lists and offers the starter sky pack for download. | src/data/assetPacks.ts:1-460, src/workspaces/SetDesignWorkspace.tsx:104-109, src/workspaces/SetDesignWorkspace.tsx:2851-2860 |
| FT-SET_DESIGN-02 | Use a pack of production props | Placeholder | ADD | The pack holds only an empty slot for a model, with no model file in it. | src/data/assetPacks.ts:27-460 |
| FT-SET_DESIGN-03 | Edit the set with commands, undo and redo (UI and agent tools share one command bus) | Fully implemented | KEEP | Commands write to the project's setDesign field, which is saved. | src/setdesign/bus.ts, src/setdesign/commands.ts, src/setdesign/useSetDesignAppBridge.ts |
| FT-SET_DESIGN-04 | Keyboard shortcuts, modal move/rotate/scale and typed number expressions | Fully implemented | KEEP | Imported by the Pro workspace, viewport and inputs. | src/setdesign/keymap.ts, modalTransform.ts, numberExpression.ts |
| FT-SET_DESIGN-05 | Search Poly Haven, ambientCG, Sketchfab and Smithsonian and import models, HDRIs and textures with licence credit | Partially implemented | IMPROVE | The download and store chain is wired, but stored addresses are absolute and break on Save As or move. | src/setdesign/libraries/importer.ts, LibraryBrowserPanel.tsx:70-130, electron/secure-network-proxy.js:27-30 |
| FT-SET_DESIGN-06 | Import your own model file or address | Partially implemented | IMPROVE | Works from the Pro tabs; from Classic it breaks saving after leaving the tab. | src/workspaces/set-pro/SetProWorkspace.tsx:135-144, src/workspaces/SetDesignWorkspace.tsx:1031-1083 |
| FT-SET_DESIGN-07 | AI Director: change the set in plain words | Partially implemented | REFACTOR | It bypasses the command bus, overwrites newer edits, spends without asking and knows only three shapes and three light types. | src/workspaces/SetDesignWorkspace.tsx:1108-1360, src/services/setDesignAIMutationService.ts |
| FT-SET_DESIGN-08 | Import an HDRI file for lighting (Classic) | Partially implemented | IMPROVE | Shown but not saved. | src/workspaces/SetDesignWorkspace.tsx:1596-1615 |
| FT-SET_DESIGN-09 | Camera from a storyboard shot | Partially implemented | IMPROVE | The view angle is wider than the named lens. | src/setdesign/cameraPath.ts:144-176 |
| FT-SET_DESIGN-10 | Capture a reference frame and put it on media, a storyboard shot or a reference | Fully implemented | KEEP | Traced from the button to the media list and the shot or reference. | src/setdesign/useSetDesignAppBridge.ts, src/setdesign/renderFrame.ts |
| FT-SET_DESIGN-11 | Export the set as a Blender script | Partially implemented | MERGE | Two exporters exist and the shared one fails on imported local models on Windows. | src/setdesign/blenderExport.ts, src/workspaces/SetDesignWorkspace.tsx:1489 |
| FT-SET_DESIGN-12 | Agent tools for objects, lights, cameras, animation, libraries, Sketchfab and 3D generation | Partially implemented | IMPROVE | Wired, but Sketchfab import stores an expiring link. | src/setdesign/agentTools.ts, src/mcp/modules/setdesignTools.ts, setdesignLibraryTools.ts |
| FT-SET_DESIGN-13 | Draw the 3D scene: shapes, stand-ins, models, lights, cameras, shading modes, textures, HDRI sky | Fully implemented | KEEP | The builder covers every stored object type; checked by reading only. | src/setdesign/sceneBuilder.ts:35, src/setdesign/sceneTextures.ts:1 |
| FT-SET_DESIGN-14 | Build a room with doors and windows, stairs, furniture and arrays (assistant tools) | Partially implemented | IMPROVE | Looks right in 3D but reads wrongly on the Scene Map. | src/setdesign/sceneShapes.ts:106, src/setdesign/builderCommands.ts:436 |
| FT-SET_DESIGN-15 | Group objects, move or turn a group, nest groups | Fully implemented | KEEP | Pure functions with group cleanup on delete. | src/setdesign/sceneGroups.ts:112, src/setdesign/sceneGroups.ts:181 |
| FT-SET_DESIGN-16 | Keyframe animation with easing, timeline ruler, playback sampling | Fully implemented | KEEP | Stored in the scene and sampled for any time. | src/setdesign/sceneAnimation.ts:118, src/setdesign/sceneAnimation.ts:183, src/setdesign/timelineMath.ts:1 |
| FT-SET_DESIGN-17 | Spatial checks: relations, collisions, what a camera sees | Fully implemented | KEEP | Used by assistant tools; checked by reading. | src/setdesign/sceneSpatial.ts:81, src/setdesign/sceneSpatial.ts:117 |
| FT-SET_DESIGN-18 | Capture a frame and send it to a shot or reference; undo and redo | Fully implemented | KEEP | Actions are wired to app state and reference images keep versions. | src/setdesign/useSetDesignAppBridge.ts:51, src/setdesign/bus.ts:120 |
| FT-SET_DESIGN-19 | Place, move, rotate, scale, duplicate, group and delete objects with Blender-like keys and handles | Fully implemented | KEEP | Every edit runs a command, reaches App state and is saved in the project field setDesign; 26 tool tests on the same commands pass. | src/workspaces/set-pro/Viewport3D.tsx:473, src/workspaces/set-pro/Viewport3D.tsx:648, src/setdesign/bus.ts:122, src/services/projectService.ts:1622 |
| FT-SET_DESIGN-20 | Edit objects, cameras, lights, materials and world in the Properties panel | Partially implemented | IMPROVE | The fields work and are saved, but in the Camera and Lighting tabs the other property buttons do nothing while a camera or light is selected. | src/workspaces/set-pro/PropertiesEditor.tsx:55, src/workspaces/set-pro/PropertiesEditor.tsx:62, src/workspaces/set-pro/SetProWorkspace.tsx:586 |
| FT-SET_DESIGN-21 | See, select, hide, group and rename things in the outliner | Partially implemented | IMPROVE | Works with a double-click, but Rename by F2 or by the menu can offer the name of another object. | src/workspaces/set-pro/Outliner.tsx:29, src/workspaces/set-pro/Outliner.tsx:56, src/workspaces/set-pro/SetProWorkspace.tsx:217 |
| FT-SET_DESIGN-22 | Animate objects, cameras and lights on a timeline with keys | Fully implemented | KEEP | Keys are set, moved, eased and deleted through commands and saved; a key cannot be dropped on top of another one. | src/workspaces/set-pro/Timeline.tsx:173, src/setdesign/sceneAnimation.ts:236, src/setdesign/sceneAnimation.ts:183 |
| FT-SET_DESIGN-23 | Undo and redo, shared with Scene Map | Partially implemented | IMPROVE | Undo works for the new tabs, but it also moves the view, colour drags use up the whole history, and Classic edits are not in it. | src/setdesign/bus.ts:159, src/setdesign/bus.ts:70, src/workspaces/SetDesignWorkspace.tsx:361 |
| FT-SET_DESIGN-24 | Capture a reference frame into Media, a storyboard shot or a reference | Fully implemented | KEEP | Traced from the button to the media item and the storyboard shot; a tool test covers the same action. | src/workspaces/set-pro/SetProWorkspace.tsx:145, src/setdesign/renderFrame.ts:60, src/App.tsx:8513 |
| FT-SET_DESIGN-25 | Import a model file from the computer | Partially implemented | IMPROVE | Safe from the Assets tab, but the Classic import throws the file away on leaving and then blocks every project save. | src/workspaces/set-pro/SetProWorkspace.tsx:135, src/workspaces/SetDesignWorkspace.tsx:1031, src/workspaces/SetDesignWorkspace.tsx:997, src/services/projectService.ts:909 |
| FT-SET_DESIGN-26 | Find and import free 3D models, skies and materials with their licence | Fully implemented | KEEP | Search, licence badge and import are wired to the set; I did not run a live search. | src/workspaces/set-pro/LibraryBrowserPanel.tsx, src/setdesign/libraries/importer.ts:225, src/setdesign/libraries/providers/sketchfab.ts:100 |
| FT-SET_DESIGN-27 | Export the set as a Blender script from the View menu | Fully implemented | KEEP | Writes the whole set to avpe_set.py and is covered by a tool test. | src/workspaces/set-pro/SetProWorkspace.tsx:101, src/setdesign/blenderExport.ts:205 |
| FT-SET_DESIGN-28 | Export a Blender script from the Classic page | Duplicate | REMOVE | A second, weaker exporter that leaves out shapes, lights and cameras and builds a wrong Windows path. | src/workspaces/SetDesignWorkspace.tsx:1487, src/workspaces/SetDesignWorkspace.tsx:1505 |
| FT-SET_DESIGN-29 | Build a 3D blockout from a reference image (Classic) | Partially implemented | IMPROVE | The mesh arrives in Media and in the set, but if the user leaves Classic while waiting, the old set is written back over newer work. | src/workspaces/SetDesignWorkspace.tsx:1822, src/workspaces/SetDesignWorkspace.tsx:1013, src/services/falAiService.ts:2751 |
| FT-SET_DESIGN-30 | Generate a World Labs world and add its mesh (Classic) | Partially implemented | IMPROVE | Same overwrite problem, and a missing mesh or panorama link is added to Media unchecked. | src/workspaces/SetDesignWorkspace.tsx:1728, src/services/worldLabsService.ts:613, src/mcp/modules/setdesignTools.ts:141 |
| FT-SET_DESIGN-31 | Change the set in plain words with the AI Director (Classic) | Partially implemented | REDESIGN | It works from old scene data, cannot be undone, ignores the text model chosen in the app and may start paid 3D generation without saying so. | src/workspaces/SetDesignWorkspace.tsx:1108, src/workspaces/SetDesignWorkspace.tsx:1350, src/services/setDesignAIMutationService.ts:54 |
| FT-SET_DESIGN-32 | Make a camera move with keyframes and render it to a video (Classic) | Partially implemented | IMPROVE | The video reaches Media, but its file is thrown away when the user leaves Classic, and it is recorded in real time at preview size as WebM. | src/workspaces/SetDesignWorkspace.tsx:1975, src/workspaces/SetDesignWorkspace.tsx:2004, src/workspaces/SetDesignWorkspace.tsx:997 |
| FT-SET_DESIGN-33 | Set sky, sun, exposure, render quality and HDRI (Classic) | Partially implemented | MERGE | Only an HDRI web address is saved with the project; the other settings and an imported HDRI file are gone after leaving the page. | src/workspaces/SetDesignWorkspace.tsx:313, src/workspaces/SetDesignWorkspace.tsx:1574, src/workspaces/SetDesignWorkspace.tsx:1596 |
| FT-SET_DESIGN-34 | Agents: read, build, light, animate, capture and export the set (setdesign tools) | Fully implemented | KEEP | The tools use the same commands as the screen, and all 26 tests in the tool test file pass. | src/mcp/modules/setdesignTools.ts:99, src/setdesign/agentTools.ts, src/setdesign/agentTools.test.ts:44 |
| FT-SET_DESIGN-35 | Scene commands, imports, library search | Unable to verify | KEEP | Command code in src/setdesign was not traced. | src/mcp/modules/setdesignTools.ts, src/mcp/modules/setdesignLibraryTools.ts |
| FT-SET_DESIGN-36 | Paid blockout, world and AI director | Unable to verify | KEEP | Confirm guard is present; the generators were not traced. | src/mcp/modules/setdesignTools.ts |
| FT-SET_DESIGN-37 | Shapes, model import, outliner, timeline, materials, Blender script export | Unable to verify | KEEP | Button names exist in the source; saving was not traced. | docs/pages/PAGE_SET_DESIGN.md |

## How data moves

- The packs are fixed data. Sky files are downloaded from Poly Haven when the user asks. Imported packs come from a file and are kept in browser storage.
- Input: clicks, keys, agent tool arguments, library HTTPS answers (through the main-process request bridge) and local files. Output: the setDesign object in project.json, files under assets/3d, media items, storyboard and reference pictures, and a downloaded .py file. The Sketchfab token and library keys are kept through the app's secret storage.
- The set design document comes from project state, commands on the bus change it, the builder draws it, and captured pictures go to media, storyboard shots or references. It is saved with the project.
- In: storyboard shots, references, media items, recent projects and the set itself (App state setDesign), plus files, free 3D libraries, fal, Replicate, World Labs and Sketchfab. Out: new media items (frames, meshes, panoramas, camera-move videos), the sketch or composition picture of a storyboard shot, reference pictures, and a Blender script. The set is saved as setDesign in project.json; model files are saved through their media item and found again by mediaId when the project opens. The new tabs write through the command bus; Classic writes straight to App state.
- setDesign extra merged and saved with the project.
- Models and objects in; a set saved with the project and a Blender script out.

## Works well, keep

- The sky files come from a free source with a clear licence.
- Packs can be exported and imported as a file.
- One command bus gives UI and agents the same actions and undo
- Library import checks size limits, safe file names and Draco, and records licence and author
- Request bridge validates hosts on each redirect and drops credential headers across origins
- Good unit test spread on commands, maths and libraries
- One bus for screen and tools, with one undo step per drag or batch.
- Room building checks sizes and overlapping openings and refuses bad input in plain words.
- One command bus for the screen, the keyboard and agents, so all three do the same thing
- Blender-like keys, status hints and typed values with maths, using a safe expression reader
- Licence is shown and saved with library models
- Back-to-back edits are not lost, because the bus keeps its own copy until React has caught up
- Saved models are found again by media id when the project is opened
- 16 library tests.
- No paid command among the generic scene commands.

## In use

- The page offers one starter pack to download.
- Library panel: pick a tab, search, choose resolution, Import or Apply; textures need a selected object
- Library errors are shown per provider and do not stop the others
- Without a saved project, library models load from temporary links and the app warns
- The status line shows the keys for the running action, and G, R, S, X, Y, Z work as in Blender
- AI jobs in Classic show their progress only on that page; nothing says that leaving it is risky
- The library list of project models stops at 30 (24 pictures in Classic) without saying so
- In walk mode the hint says Esc cancels, but the browser releasing the mouse may apply the walk instead (Viewport3D.tsx:998). I could not test this
- All Classic controls stand in two long side columns, so much scrolling is needed

## Overlaps

- **Set Design Classic tab**: Two editors for the same scene, two Sketchfab paths and two Blender exporters; Classic does not show cameras-as-objects or library material maps the same way Suggestion: Move the remaining Classic-only tools (AI Director, sky and sun, recording) to the shared bus and retire the duplicate parts. (src/workspaces/SetDesignWorkspace.tsx:1302-1345, 1489; src/setdesign/libraries/providers/sketchfab.ts; src/setdesign/blenderExport.ts)
- **SCENE_MAP**: Both edit the same cameras, characters, lights and sun, one from above and one in 3D Suggestion: Keep apart as two views of one set. The shared data, selection and undo are a good solution. (src/shotdesigner/setDesignSelectionSync.ts, src/scene/setDesignAdapter.ts:154, src/App.tsx:1282)
- **WORLD_GEN**: World Labs generation is offered in Classic as well as on its own page Suggestion: Keep generation on the World page and its Send to Set Design action; replace the Classic form with a link. (src/workspaces/SetDesignWorkspace.tsx:1728, src/App.tsx:3913)
- **SET_DESIGN (Classic page)**: Second Blender exporter, second model importer and second light and material editor Suggestion: Merge the unique parts into the new tabs and remove the copies. (src/workspaces/SetDesignWorkspace.tsx:1487, src/setdesign/blenderExport.ts, src/workspaces/SetDesignWorkspace.tsx:3116)

## Missing

- Real props that a film-maker can place.
- Project-relative storage of 3D files
- A view of what 3D files a project uses and a way to relink a missing one
- Undo for Classic tab and AI Director changes
- Cost note before 3D generation on the Classic page
- Plan information (kind and size) on 3D-made objects, so the Scene Map can read them.
- One saved place for exposure, sky and render quality, so a set looks the same next time
- Camera-move video at full output size and as MP4, made from the new timeline and not only from Classic
- A warning before leaving the page while a paid 3D job is running, or a job that goes on in the background
- A clear sign that a model file is missing, with a button to find it again

## Improvements, best first

- Hide the empty prop slot until there is a model, or fill it with a few free models.
- Stop revoking addresses still used by the project
- Store asset, map and HDRI addresses relative to the project
- One Sketchfab path (the library importer)
- Route the AI Director and Classic edits through the bus
- Keep one Blender exporter
- Give primitives and room parts a plan category and real footprint when they are created.
- Dispose materials and textures when an object is removed.
- Stop throwing away files that Media still uses, and let the project save leave out one unreadable media item with a warning instead of failing
- Send every Classic edit and every finished AI job through the command bus, so it works on the present set and can be undone
- Leave the free view out of undo
- Make each colour drag one undo step
- Move blockout, World Labs, HDRI file import and camera-move recording into the Assets, Lighting and Camera tabs, then retire Classic

## Tests

- The asset packs have tests for the lists, for reading a pack and for saving.
- Test files cover commands, agent tools, camera and coordinate maths, keymap, number input, scene groups, shapes, textures, animation and libraries. From the file names, nothing covers the Classic page (imports, clean-up, AI Director), saving of 3D addresses or sketchfabService. Test files were not opened.
- Test names cover tool schemas, coordinates, camera maths, room building, groups and keyframes. No test checks how 3D-made objects appear on the Scene Map.
- Good tests for the commands, camera maths, key map, layout, groups, shapes, textures, timeline maths, 3D libraries, model import and render settings; I ran agentTools.test.ts (26 pass). Nothing tests the React parts: Viewport3D, Outliner, Properties panel, Timeline screen or the Classic page. No test saves a project whose media item can no longer be read; the similar test covers only shot takes (src/services/projectService.test.ts:458).

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0007 | P0 | After a model import or a camera recording in Classic, leaving the page makes every project save fail | confirmed | src/workspaces/SetDesignWorkspace.tsx:997 |
| F-0081 | P1 | A finished 3D or world job writes the old set back over newer work | confirmed | src/workspaces/SetDesignWorkspace.tsx:1013 |
| F-0358 | P2 | Save As, Duplicate or moving the project folder leaves imported 3D models, textures and HDRIs pointing at the old folder | confirmed | src/services/projectService.ts:1622 |
| F-0359 | P2 | A failed Sketchfab search is reported as 'no results' | partly right | src/services/sketchfabService.ts:72 |
| F-0360 | P2 | The exported Blender script cannot open imported models on Windows | confirmed | src/setdesign/blenderExport.ts:206 |
| F-0361 | P2 | Undo also throws the 3D view back to an old position | confirmed | src/setdesign/bus.ts:159 |
| F-0362 | P2 | Applying the camera from a storyboard shot shows a much wider view than the shot's lens | one reader only | src/setdesign/cameraPath.ts:144 |
| F-0363 | P2 | A room built with the room tool shows a floor 1.5 times too big, walls as plain objects, and window glass that stops light | confirmed | src/setdesign/sceneShapes.ts:114 |
| F-0364 | P2 | Rename with F2 can give an object the name of another one | confirmed | src/workspaces/set-pro/Outliner.tsx:56 |
| F-0365 | P2 | Property buttons do nothing in the Camera and Lighting tabs | confirmed | src/workspaces/set-pro/PropertiesEditor.tsx:55 |
| F-0366 | P2 | One drag in a colour picker wipes the undo history | confirmed | src/workspaces/set-pro/PropertiesEditor.tsx:139 |
| F-0367 | P2 | Imported model files are added to the media library as pictures | one reader only | src/workspaces/set-pro/SetProWorkspace.tsx:140 |
| F-0368 | P2 | One Ctrl+Z after working in Classic removes all Classic work at once | confirmed | src/workspaces/SetDesignWorkspace.tsx:361 |
| F-0369 | P2 | The AI Director can start a paid 3D generation without saying so | confirmed | src/workspaces/SetDesignWorkspace.tsx:1200 |
| F-0370 | P2 | Sketchfab models added by the AI Director or the agent tool are saved as short-lived download links | confirmed | src/workspaces/SetDesignWorkspace.tsx:1331 |
| F-0371 | P2 | The AI Director replaces the set with the copy it took before thinking, undoing edits made while it ran | confirmed | src/workspaces/SetDesignWorkspace.tsx:1350 |
| F-0372 | P2 | The Blender script of the Classic page does not work for files on Windows | one reader only | src/workspaces/SetDesignWorkspace.tsx:1505 |
| F-0373 | P2 | An imported HDRI file is shown but never saved with the set | one reader only | src/workspaces/SetDesignWorkspace.tsx:1607 |
| F-0374 | P2 | A World Labs result without a mesh or panorama link can block every project save | partly right | src/workspaces/SetDesignWorkspace.tsx:1771 |
| F-0612 | P3 | An object name with a line break becomes a runnable line in the exported Blender script | one reader only | src/setdesign/blenderExport.ts:39 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
