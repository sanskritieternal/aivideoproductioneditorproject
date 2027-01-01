# COMPOSITING

## What it is for

In this reading list: a free 2.5D light tool (Art Relight) and green-screen keying with CorridorKey.

Make depth and normal guide pictures for relighting.

Make and render layered or node-based shots (Fusion, After Effects and Nuke style views on one composition) and run a set of picture and video tools: keying, merge, relight, pose, reframe, Kling bridge, Node Studio and Natron panel. This reader covered the listed screen and logic files, not the node catalogue, evaluator or FX.

One node-graph composition seen three ways (Fusion, After Effects, Nuke): layer footage, masks, effects, Nuke-style float nodes, 3D and depth, then render the result into the project.

MCP composition graph, keyer, relight and video AI tools.

Only the CorridorKey green screen helper script was in this list.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-COMPOSITING-01 | Add a light to a picture by moving it over the picture | Fully implemented | IMPROVE | It works with a live view, but the saved picture is never larger than 1600 px. | src/components/ArtRelightPanel.tsx:47, src/components/ArtRelightPanel.tsx:526 |
| FT-COMPOSITING-02 | Use a depth or surface map for a more real light | Partially implemented | IMPROVE | It needs a local copy of an outside tool that the user must set up by hand. | src/components/ArtRelightPanel.tsx:48, electron/surface-map-runtime.js |
| FT-COMPOSITING-03 | Remove a green screen with CorridorKey | Broken | IMPROVE | The helper script it starts is not packed in the installed app, so it can only run from the source code. | electron/corridor-key-runtime.js:15, package.json:177 |
| FT-COMPOSITING-04 | Make a normal guide with the built-in method | Fully implemented | KEEP | Runs in the main process and the result is added to the project. | electron/surface-map-runtime.js:186-250, src/components/ArtRelightPanel.tsx:500-510 |
| FT-COMPOSITING-05 | Make a depth guide with a local Depth Anything V2 checkout, and prepare its Python packages | Unable to verify | KEEP | Wired, but needs an outside Python install that was not run. | electron/surface-map-runtime.js:146-171, 268-298 |
| FT-COMPOSITING-06 | Create, choose, duplicate and delete compositions (from clip, from media, empty) | Partially implemented | IMPROVE | Works, but from-clip drops the trim and speed and every composition is 1920x1080 at 24 fps. | src/workspaces/fusion-pro/CompShell.tsx:183, src/workspaces/fusion-shared/compModelExt.ts:387 |
| FT-COMPOSITING-07 | Save compositions per project, with undo, redo and three switchable views | Fully implemented | KEEP | Traced from edit to local storage and the project extras; loaded data is validated. | src/workspaces/fusion-shared/compPersist.ts:37, src/App.tsx:10328 |
| FT-COMPOSITING-08 | Fusion node view: add, wire, move, rename, pass-through, duplicate, delete nodes; edit and keyframe parameters; A/B viewers | Fully implemented | KEEP | Actions change the shared composition; not run live. | src/workspaces/fusion-pro/FusionView.tsx, src/workspaces/fusion-pro/NkParams.tsx, src/workspaces/fusion-pro/CompViewer.tsx |
| FT-COMPOSITING-09 | Nuke view: node menu and hotkeys, two viewer inputs with wipe, channels, exposure, gamma, clip warning, pixel readout, properties bin | Fully implemented | KEEP | Uses the same composition and viewer; a few German strings. | src/workspaces/fusion-nuke/NukeView.tsx:125-470 |
| FT-COMPOSITING-10 | Nuke exercises: load start graph, check the result, show solution | Fully implemented | KEEP | Creates separate compositions and leaves the user's own alone. | src/workspaces/fusion-nuke/NukeLearnPanel.tsx |
| FT-COMPOSITING-11 | After Effects view: layers, switches, blend modes, keyframes and easing, masks, effects, solids, text, shortcuts and menus | Fully implemented | KEEP | One command path for menus, keys and MCP, with pure tested operations. | src/workspaces/fusion-ae/AfterEffectsView.tsx:332, src/workspaces/fusion-ae/AeTimeline.tsx, src/workspaces/fusion-ae/AePanels.tsx |
| FT-COMPOSITING-12 | Trim and split video layers | Broken | IMPROVE | Wrong frames in the After Effects viewer and in every export, shown by probes. | src/workspaces/fusion-ae/aeOps.ts:900, src/workspaces/fusion-pro/mediaResolver.ts:181 |
| FT-COMPOSITING-13 | Render to media, still frame and Write EXR | Partially implemented | IMPROVE | Saves into the project, but has the offset fault, no audio, no cancel and needs a saved project for video. | src/workspaces/fusion-pro/renderToMedia.ts:92 |
| FT-COMPOSITING-14 | Merge tool (foreground over background with blend and opacity) | Partially implemented | MERGE | Saves a PNG but stretches the overlay. | src/workspaces/CompositingWorkspace.tsx:600-646 |
| FT-COMPOSITING-15 | CorridorKey local green-screen keying | Unable to verify | KEEP | Wiring from inputs to the local run and media pool is complete; needs the user's checkout to run. | src/workspaces/CompositingWorkspace.tsx:421-500 |
| FT-COMPOSITING-16 | Relight | Unable to verify | KEEP | The panel is another file outside this list. | src/workspaces/CompositingWorkspace.tsx:833 |
| FT-COMPOSITING-17 | OpenPose extraction and Animate Replace with likeness consent | Unable to verify | KEEP | Wired to the provider calls and media pool; paid calls were not run. | src/workspaces/CompositingWorkspace.tsx:503-573 |
| FT-COMPOSITING-18 | Reframe a video to another aspect ratio | Unable to verify | KEEP | Wired with a price line; paid call not run. | src/workspaces/CompositingWorkspace.tsx:575-598 |
| FT-COMPOSITING-19 | Kling O3 bridge clip | Partially implemented | IMPROVE | Aspect ratio is ignored in the normal path and a hidden reference clip can be sent. | src/workspaces/CompositingWorkspace.tsx:651-683, src/services/falAiService.ts:1352 |
| FT-COMPOSITING-20 | Node Studio still composite (inputs, keyer, merge, viewer channel, Render Still) | Partially implemented | MERGE | Renders, but differs from the preview and is not saved. | src/components/CompositingNodeStudioView.tsx:490-580 |
| FT-COMPOSITING-21 | Node Studio effect palette, AI nodes and timeline | Mock implementation | REMOVE | Many entries only draw guides or do nothing. | src/components/CompositingNodeStudioView.tsx:465, src/utils/compositingNodeStudio.ts:250-348 |
| FT-COMPOSITING-22 | Natron panel still composite | Duplicate | REMOVE | Same graph and keyer code as Node Studio, shown under every tool. | src/components/NatronCompositorPanel.tsx:230, src/workspaces/CompositingWorkspace.tsx:1423 |
| FT-COMPOSITING-23 | Drive the composition and tools from MCP (read and replace store, render, viewer, After Effects commands) | Fully implemented | KEEP | Live commands call the same functions as the screen; renders share the export fault. | src/workspaces/fusion-pro/CompShell.tsx:320-385, src/workspaces/fusion-ae/AfterEffectsView.tsx:615, src/workspaces/fusion-nuke/NukeView.tsx:210 |
| FT-COMPOSITING-24 | Create, pick, duplicate and delete compositions (from clip, from media, empty) | Partially implemented | IMPROVE | All work and delete asks first, but From clip ignores trim and speed. | src/workspaces/fusion-pro/CompShell.tsx:447, src/workspaces/CompositingWorkspace.tsx:1633 |
| FT-COMPOSITING-25 | Switch between Fusion, After Effects and Nuke views of the same graph | Partially implemented | IMPROVE | Works for simple layer graphs; adding layers in AE view breaks richer graphs. | src/workspaces/fusion-pro/CompShell.tsx:326, src/workspaces/fusion-shared/compModel.ts:330 |
| FT-COMPOSITING-26 | Build the node graph: add, search, wire, move, box-select, pan and zoom, viewers | Fully implemented | KEEP | Edits go through the model functions into the saved store; checked by reading only. | src/workspaces/fusion-pro/NodeGraph.tsx:90, src/workspaces/fusion-shared/nodeSearch.ts |
| FT-COMPOSITING-27 | Edit node settings with sliders, drag labels, typed numbers and keyframes | Partially implemented | IMPROVE | Sliders and keys work; typing decimal values is faulty. | src/workspaces/fusion-pro/ParamEditor.tsx:87 |
| FT-COMPOSITING-28 | Undo, redo, play and scrub | Partially implemented | IMPROVE | Undo is lost after any assistant edit. | src/workspaces/fusion-shared/compHistory.ts, src/workspaces/fusion-pro/TimeBar.tsx |
| FT-COMPOSITING-29 | GPU blur, grade and effect stacks on fx nodes | Fully implemented | KEEP | Registered and selectable; the GPU result was not seen running. | src/workspaces/fusion-shared/compFx.ts |
| FT-COMPOSITING-30 | Nuke float nodes (image, colour, merge, transform, filter, lens) and lens presets | Fully implemented | IMPROVE | Unit tests run every op; some are very slow on the screen thread. | src/workspaces/fusion-shared/nk/registry.ts, src/workspaces/fusion-shared/nk/lensPresets.ts |
| FT-COMPOSITING-31 | Nuke practice exercises with a check | Fully implemented | KEEP | Tests show the start graph fails and the solution passes. | src/workspaces/fusion-shared/nk/exercises.ts, src/workspaces/fusion-shared/nk/evaluate.ts |
| FT-COMPOSITING-32 | 3D text, cards, camera and Renderer3D | Fully implemented | KEEP | Read through to the renderer; not seen on screen. | src/workspaces/fusion-shared/render3d.ts, src/workspaces/fusion-shared/scene3d.ts, src/workspaces/fusion-shared/renderComp.ts:291 |
| FT-COMPOSITING-33 | DepthMap node (on this PC) | Partially implemented | IMPROVE | Works by reading, but failures are not surfaced in exports. | src/workspaces/fusion-shared/depthNode.ts:81 |
| FT-COMPOSITING-34 | Render to the media bin as video or still | Partially implemented | IMPROVE | Wrong frames for offset layers, no sound, no cancel. | src/workspaces/fusion-pro/renderToMedia.ts:102, src/workspaces/fusion-pro/mediaResolver.ts:181 |
| FT-COMPOSITING-35 | AI tools behind the Tools button (keyer, relight, pose, reframe, Kling, merge, Node Studio), also driven by the assistant | Unable to verify | INVESTIGATE | Only the assistant command layer was in my list; paid actions check for keys and the likeness answer there. | src/workspaces/fusion-shared/useCompositingAiLiveCommands.ts:121, src/workspaces/fusion-shared/useNodeStudioLiveCommands.ts:36, src/workspaces/fusion-shared/useRelightLiveCommands.ts:37 |
| FT-COMPOSITING-36 | Create and edit compositions and nodes, render a frame, switch Fusion/AE/Nuke view | Fully implemented | KEEP | Saved to project extras and local storage with a time stamp. | src/mcp/modules/fusionTools.ts:46-90; src/workspaces/fusion-pro/CompShell.tsx:120-127, 327 |
| FT-COMPOSITING-37 | Green-screen key, surface maps and relight on this PC | Unable to verify | IMPROVE | Code path read, not run; folder is not approved by the user. | src/mcp/modules/compositingAiTools.ts:48; electron/corridor-key-runtime.js:128 |
| FT-COMPOSITING-38 | Pose, animate replace, reframe, video bridge (paid) | Unable to verify | KEEP | Marked paid and wrapped; page handlers not read. | src/mcp/modules/compositingAiTools.ts:50-54 |
| FT-COMPOSITING-39 | Key a green screen clip with a local CorridorKey folder | Broken | IMPROVE | The runner script is not packaged, so it can only work from source. | electron/corridor-key-runtime.js:15-16, scripts/corridor_key_runner.py |

## How data moves

- In: a project picture or video. Out: a new PNG in the media list (Art Relight), or keyed files that a local Python tool writes in a job folder (CorridorKey). The path of the outside tool is kept in local storage.
- Source picture goes by IPC to the main process, which writes it under the project's media/images/surface_maps (or a temp folder) and returns the output picture.
- Media pool and the selected timeline clip go into compositions. Compositions are saved to local storage per project path and mirrored into project extras (compositions). Renders go to PNG, ProRes or EXR files through the FX bridge, or data URLs without a project folder, then into the media pool and optionally the timeline. Tool results are appended to the media pool; data URLs are written as files on project save. Node Studio and Natron settings are not saved.
- In: media bin items, the selected timeline clip (media and length only) and saved compositions from project moduleExtras or browser storage. Edits go to CompShell state, then after 300 ms to localStorage and to mcpExtras.compositions, which the project save writes to the project file. Out: PNG, ProRes .mov or EXR under <project>/renders/fx (data URL when unsaved or in a browser), added to the media bin and optionally the timeline. Depth downloads a model once from Hugging Face and runs on this PC.
- Tool > composition store (project extras) or compositing page > media bin and timeline.
- Source and matte files go to a Python runner that uses the user's CorridorKey folder and writes output frames or video.

## Works well, keep

- Art Relight costs nothing and shows the result at once
- CorridorKey names, limits and job folders are checked and tested
- Pictures are checked before the decoder reads them
- Clear messages when the checkout or Python is missing
- One composition model serves three views, so switching keeps the work.
- Stored compositions are cleaned when loaded, so bad data does not crash the page.
- After Effects actions are pure functions behind one command table, with good unit tests.
- Deleting a composition asks first and each view has an error boundary.
- One shared graph and evaluator for all three views
- Saved stores are strictly checked on load, so a damaged copy does not crash the page
- Expressions are parsed by their own parser with no code execution
- The Nuke float pipeline is pure and well covered by maths tests
- Animate replace requires the agent to ask who is in the video
- The user keeps their own CorridorKey install.

## In use

- When CorridorKey is not ready, the page says the runner is missing, which the user cannot repair
- Empty state offers from clip, empty and media thumbnails.
- Nuke and After Effects views have rich keyboard control and stop the app's page keys.
- Tool tabs keep their inputs while you stay on the page; leaving the page resets them, including a running job's spinner, so a second paid run could be started.
- Nothing was run in the app; all screen behaviour is from reading the code.
- Empty state offers clip, empty and media thumbnails
- Status line reports renders and errors; rendering shows frame count
- Ctrl+Z, Ctrl+Shift+Z, Space and 1/2 are captured on this page
- No progress for EXR beyond a 'Writing EXR' message

## Overlaps

- **Node Studio and Natron panel (both inside COMPOSITING)**: Same still-image graph and copied keyer and grade code, also overlapping the Fusion node view Suggestion: Merge into the composition page, which saves its work and handles video. (src/components/CompositingNodeStudioView.tsx:140, src/components/NatronCompositorPanel.tsx:56)

## Missing

- Stop for a running CorridorKey job
- Full-size relight export
- Relight on a moving clip
- Progress and cancel for the Python run
- Audio through a composition
- Cancel and progress time for renders
- Keeping the clip's trim, speed, size and frame rate when sending it to compositing
- Replace a timeline clip with its composite in one step
- Parent layers and nested compositions (the screen says they are not supported)
- Sound in the composition render
- Source in point and speed carried from the timeline clip
- Cancel button and time estimate for renders
- Warning when a MediaIn file is offline
- Choice of output format or alpha-channel video (the render fills the background)
- Approval for local tool folders

## Improvements, best first

- Pack the Python helper scripts next to the app and find them there
- Render the final relight at the picture's own size
- Add Stop and a time limit to CorridorKey
- Check that pip install into the system Python is what the user expects before running it
- Fix the source offset in export and viewer and add an end-to-end test for split layers.
- Pass sourceIn, speed, size and frame rate into new compositions.
- Remove the Natron panel and the dead Node Studio entries, or fold both into the composition page.
- Add audio and cancel to Render to Media.
- Show the Kling reference clip and apply the aspect ratio.
- Fix export seeking (offset, active nodes, one element per layer)
- Carry clip trim and speed into new compositions
- Keep audio in the render
- Fail the render loudly on missing media or depth
- Merge new AE layers over the existing output
- Make the project file the source of truth for compositions
- Move Nuke node maths to a worker
- Native approval before uv runs in a new folder
- Package the runner.

## Tests

- Only names and number limits of CorridorKey are tested. No test looks at whether the script exists in a packed app, and Art Relight has none.
- Three surface-map test files (not opened).
- aeOps has broad pure tests, including shortcuts and keyframes; its render test checks wrapResolver alone and so misses the double offset. Small tests exist for the node graph helpers, Nuke names and the point tracker. No test file refers to mediaResolver or renderToMedia, and the React screens are not covered.
- Cover the graph model, extended graph operations, history, storage sanitising, node search, 3D settings, depth maths and Nuke ops. No tests for export seeking (mediaResolver, renderToMedia), renderComp on canvas, depth failure handling or CompShell.
- fusion and compositingAi tests exist.
- No test for the runner was found.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0018 | P1 | New composition from clip ignores the clip's trim and speed | confirmed | src/workspaces/CompositingWorkspace.tsx:1633 |
| F-0019 | P1 | After Effects viewer adds the trim/split offset twice and shows a different frame from the other views | confirmed | src/workspaces/fusion-ae/aeOps.ts:911 |
| F-0020 | P1 | Render → Media uses the wrong video frames for trimmed, split or re-timed layers | confirmed | src/workspaces/fusion-pro/mediaResolver.ts:181 |
| F-0146 | P2 | A long AI or CorridorKey result goes into whichever project is open when it finishes | one reader only | src/App.tsx:10320 |
| F-0147 | P2 | Art Relight saves large pictures at 1600 px at most | one reader only | src/components/ArtRelightPanel.tsx:526 |
| F-0148 | P2 | Node Studio and Natron graphs are lost when you leave them | one reader only | src/components/CompositingNodeStudioView.tsx:372 |
| F-0149 | P2 | Node Studio AI nodes and several other nodes look usable but do nothing | confirmed | src/components/CompositingNodeStudioView.tsx:465 |
| F-0150 | P2 | Node Studio preview differs from the render, and a green keyer is always on | confirmed | src/components/CompositingNodeStudioView.tsx:522 |
| F-0151 | P2 | Node Studio 'Render Still' paints the preview guide boxes into the saved picture | confirmed | src/components/CompositingNodeStudioView.tsx:545 |
| F-0152 | P2 | An agent can point the green-screen tool at any folder and install and run its Python code with no approval | one reader only | src/mcp/modules/compositingAiTools.ts:48 |
| F-0153 | P2 | Kling Bridge aspect ratio choice is ignored unless a motion video is loaded | one reader only | src/services/falAiService.ts:1352 |
| F-0154 | P2 | Merge tool stretches the foreground to the background's shape | one reader only | src/workspaces/CompositingWorkspace.tsx:627 |
| F-0155 | P2 | Kling Bridge silently uses the motion clip left on the Pose tab | confirmed | src/workspaces/CompositingWorkspace.tsx:665 |
| F-0156 | P2 | The Natron panel is shown under every tool tab | one reader only | src/workspaces/CompositingWorkspace.tsx:1423 |
| F-0157 | P2 | Compositions from an unsaved or earlier project come back in other projects, and the local copy beats the project file | one reader only | src/workspaces/fusion-pro/CompShell.tsx:94 |
| F-0158 | P2 | A running video render cannot be cancelled | confirmed | src/workspaces/fusion-pro/CompShell.tsx:233 |
| F-0159 | P2 | An assistant or MCP edit to a composition cannot be undone and erases earlier undo steps | confirmed | src/workspaces/fusion-pro/CompShell.tsx:326 |
| F-0160 | P2 | Heavy Nuke filters freeze the window while they compute | one reader only | src/workspaces/fusion-pro/CompViewer.tsx:140 |
| F-0161 | P2 | A render reports success when footage or depth failed, and writes black or a placeholder | confirmed | src/workspaces/fusion-pro/mediaResolver.ts:172 |
| F-0162 | P2 | Number boxes cannot take a typed two-digit value when the field has decimals | one reader only | src/workspaces/fusion-pro/ParamEditor.tsx:144 |
| F-0163 | P2 | An animated composition in an unsaved project renders as one still picture without saying why | confirmed | src/workspaces/fusion-pro/renderToMedia.ts:102 |
| F-0164 | P2 | Rendered composition video has no sound and a long render cannot be cancelled | confirmed | src/workspaces/fusion-pro/renderToMedia.ts:130 |
| F-0165 | P2 | Adding a layer in After Effects view can unplug the whole picture built in Fusion or Nuke view | confirmed | src/workspaces/fusion-shared/compModel.ts:379 |
| F-0166 | P2 | New compositions are always 1920x1080 at 24 fps, whatever the footage | one reader only | src/workspaces/fusion-shared/compModelExt.ts:393 |
| F-0519 | P3 | Point tracking can wait for ever on a video that does not load or seek | one reader only | src/services/readVideoFrames.ts:24 |
| F-0520 | P3 | German words left in the English compositing screens | one reader only | src/workspaces/fusion-nuke/NukeView.tsx:83 |
| F-0521 | P3 | Tools button promises a Natron/Nuke export that was not found | one reader only | src/workspaces/fusion-pro/CompShell.tsx:502 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
