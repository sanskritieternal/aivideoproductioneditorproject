# POST

## What it is for

The Color page: grade timeline clips with colour nodes, curves, keys and windows, clip looks and LUTs, scopes, a stills gallery and an AI colorist. It also holds the Audio cue analyzer tab. I read all of it.

MCP colour grading tools.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-POST-01 | Primaries as wheels, bars or log, with temperature, contrast, saturation and hue | Fully implemented | IMPROVE | Saved in the clip's effect stack and baked for export, but dragging floods undo. | src/workspaces/color-pro/palettes.tsx, src/workspaces/color-pro/controls.tsx, src/workspaces/color-pro/ColorPage.tsx:169 |
| FT-POST-02 | Curves, hue curves, HSL qualifier with eyedropper, power window, blur and sharpen, key, sizing | Fully implemented | KEEP | Traced to node parameters and the export bake; the export itself was not run. | src/workspaces/color-pro/palettes.tsx, src/workspaces/color-pro/qualifierPick.ts, src/fx/bake.ts:143 |
| FT-POST-03 | Node editor: add, move, rename, disable, reset, delete and add GPU effect nodes | Fully implemented | KEEP | Pure functions writing the clip stack. | src/workspaces/color-pro/NodeEditor.tsx, src/workspaces/color-pro/nodeStack.ts |
| FT-POST-04 | Viewer with bypass, split wipe, mask view and four scopes | Fully implemented | IMPROVE | Works; grain, glow and vignette are not shown here (stated on the page) and ramped clips show the wrong frame. | src/workspaces/color-pro/ColorViewer.tsx, src/workspaces/color-pro/scopes.ts |
| FT-POST-05 | Clip strip: select, mark several, copy and paste grade, apply to all, reset from the context menu | Fully implemented | IMPROVE | 'Reset grade' removes colour nodes only and leaves the look and LUT. | src/workspaces/color-pro/ClipStripPro.tsx, src/workspaces/color-pro/ColorPage.tsx:225-245,495-505 |
| FT-POST-06 | Stills gallery: grab, apply, rename, delete | Broken | IMPROVE | Stills lose imported LUTs; node-only grades work. | src/workspaces/color-pro/gallery.ts:53-112 |
| FT-POST-07 | Film LUTs, look presets, .cube import and plugin LUTs, brightness, contrast, saturation, grain, halation, bloom, vignette | Partially implemented | IMPROVE | The export differs from the preview for zero values, brightness and hue. | src/workspaces/color-pro/LooksPalette.tsx, electron/ffmpeg-handler.js:69-96,264-294 |
| FT-POST-08 | Export the node grade as a .cube LUT | Fully implemented | KEEP | Bakes colour nodes and says which masks were left out; clip looks and effect nodes are not included. | src/workspaces/color-pro/cubeExport.ts, src/workspaces/color-pro/ColorPage.tsx:246-255 |
| FT-POST-09 | AI Colorist: analyze frame, match reference, describe a look | Broken | IMPROVE | Fails on saved still-picture clips and can revert edits made while waiting. | src/workspaces/color-pro/LooksPalette.tsx:122-169 |
| FT-POST-10 | Audio cue analyzer (timeline or uploaded video) | Partially implemented | INVESTIGATE | Sends only the first three visual clips' first frames, and for an uploaded video only its file name; results can only be copied and are lost on leaving the tab. It sits oddly on the Color page. | src/workspaces/GradingWorkspace.tsx:30-118 |
| FT-POST-11 | Agent (MCP) tools for nodes, stills, scopes, looks, LUTs and AI grades | Unable to verify | KEEP | Only names and a few handlers were read. | src/mcp/modules/colorTools.ts:148-451, src/mcp/modules/colorAiTools.ts |
| FT-POST-12 | Grades, nodes, stills, LUTs, scopes and colour AI helpers | Unable to verify | KEEP | Tool layer read, colour engine not traced. | src/mcp/modules/colorTools.ts, colorAiTools.ts |

## How data moves

- Node grades are written to the selected clip's fxStack and looks to clip.filters, both saved with the project. Preview uses the GPU effect engine then CSS filters and the LUT. Export bakes the stack into intermediate video, then FFmpeg applies its own version of the filters and LUT. Stills go to localStorage, so they are shared by all projects. AI calls send one frame to Gemini.
- Tool > clip grade in project state or live page.

## Works well, keep

- The same GPU engine grades the viewer, the timeline preview and the baked export.
- Curves, wheels, scopes and node operations are pure functions with tests.
- The .cube export says honestly what it cannot include.
- Video colour matrix (601/709) conversion in export is handled and tested.
- Grade values are validated in the tool layer

## In use

- The page stays dark by default and has a light theme.
- Shortcuts: Alt+S new node, Shift+D bypass, Ctrl+D node on/off, Ctrl+C and Ctrl+V grade.
- Empty states are present for no clip and no stills.

## Overlaps

- **EDIT**: The Edit page inspector also edits clip looks and imports .cube files. Suggestion: Share one look and LUT component so limits and fixes apply in both places. (src/components/InspectorPanel.tsx:300-325,601-645)
- **SYS_FX**: Halation and bloom exist as clip filters and also in the Film Emulation effect. Suggestion: Keep apart for now but label which is the simple look. (src/utils/colorGrading.ts, src/fx/effects/filmEmulation/index.ts:64-70)
- **PHOTO**: Both pages have their own scopes of AI grading and simple look filters. Suggestion: Share the look presets and the AI request with its range check. (src/workspaces/PhotoWorkspace.tsx:105-117, src/workspaces/color-pro/LooksPalette.tsx)

## Missing

- Preview-equals-export pixel check for clip looks
- Keyframing a grade from this page
- Tracking for power windows
- Before/after with a gallery still as wipe reference

## Improvements, best first

- Fix the export filter mapping and test it against the preview.
- One undo step per drag, and functional updates for late AI answers.
- Store each LUT once per project.
- Delete the unused ColorWheel.tsx and the unused grade maths in utils/colorWheels.ts (only its preset list is still imported).

## Tests

- colorPro.test.ts covers node operations, gallery round trip, scopes and wheel maths; cubeExport and color-matrix have tests. By name nothing covers a gallery still with a real-size or reloaded LUT, export filters at 0, export versus preview, undo while dragging, or the AI panel. I did not run these test files.
- colorTools and colorAiTools tests exist.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0049 | P1 | Each mouse movement on a wheel or slider is its own undo step, so one drag wipes the undo history | confirmed | src/App.tsx:968 |
| F-0251 | P2 | AI Colorist fails on still-picture clips of a saved project | confirmed | src/workspaces/color-pro/ColorPage.tsx:332 |
| F-0252 | P2 | A gallery still loses an imported LUT; after reopening the project, applying a still can turn clips black | confirmed | src/workspaces/color-pro/gallery.ts:112 |
| F-0253 | P2 | Every graded clip stores its own full LUT in the project file | one reader only | src/workspaces/color-pro/LooksPalette.tsx:43 |
| F-0254 | P2 | AI Colorist answer replaces the whole timeline with the old copy taken at the click | partly right | src/workspaces/color-pro/LooksPalette.tsx:164 |
| F-0567 | P3 | The AI look requests do not say which units to use and the answer is not checked | one reader only | src/services/geminiService.ts:4014 |
| F-0568 | P3 | Color page shows a German message and a help text for a menu that does not exist | one reader only | src/workspaces/color-pro/ColorPage.tsx:259 |
| F-0569 | P3 | Color viewer shows the wrong frame for clips with a speed ramp | one reader only | src/workspaces/color-pro/ColorPage.tsx:318 |
| F-0570 | P3 | Double-click reset does not work on the single number fields of the Color page | one reader only | src/workspaces/color-pro/controls.tsx:79 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
