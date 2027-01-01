# PHOTO

## What it is for

A layer-based picture editor inside the app: painting, selections, masks, adjustments, filters and AI tools. Results go to the Media Bin or a PNG download. I read the whole page and its photo-pro folder.

MCP control of the photo editor.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PHOTO-01 | New, open, place and drag-in pictures, several documents in tabs | Partially implemented | IMPROVE | Works, but documents cannot be saved and closing asks nothing. | src/workspaces/PhotoWorkspace.tsx:950, src/workspaces/photo-pro/editorStore.ts:34 |
| FT-PHOTO-02 | Save the flattened picture to the Media Bin or download a PNG | Fully implemented | EXPAND | Only flattened output; no layered file, JPEG or PSD. | src/workspaces/PhotoWorkspace.tsx:2778-2790 |
| FT-PHOTO-03 | Layers: add, duplicate, delete, reorder, lock, hide, opacity, blend modes, merge and flatten | Fully implemented | KEEP | Actions reach the document reducer, the compositor and history. | src/workspaces/photo-pro/layers.ts, src/workspaces/photo-pro/LayersPanel.tsx |
| FT-PHOTO-04 | Layer masks and quick mask | Fully implemented | KEEP | Masks are non-destructive and included in the output. | src/workspaces/photo-pro/layerMask.ts, src/workspaces/photo-pro/compositor.ts |
| FT-PHOTO-05 | Selections: shapes, lasso, wand, colour and tonal range, grow, shrink, feather, select subject | Fully implemented | KEEP | Traced to the selection mask; select subject uses a paid background-removal call. | src/workspaces/photo-pro/selection.ts, src/workspaces/photo-pro/selectionOps.ts, src/workspaces/PhotoWorkspace.tsx:1391 |
| FT-PHOTO-06 | Brush, eraser, clone stamp, gradient, fill and text | Fully implemented | KEEP | Strokes and text are written into layers. | src/workspaces/photo-pro/paintCompose.ts, src/workspaces/photo-pro/brush.ts, src/workspaces/photo-pro/cloneStamp.ts |
| FT-PHOTO-07 | Move, crop, image size, canvas expand | Partially implemented | EXPAND | No free transform or rotation; those menu items are disabled and width and height boxes are read-only. | src/workspaces/PhotoWorkspace.tsx:1502, src/workspaces/photo-pro/PropertiesPanel.tsx |
| FT-PHOTO-08 | Adjustment layers, image filters and GPU smart filters | Fully implemented | KEEP | Previewed and baked through the same compositor. | src/workspaces/photo-pro/adjustments.ts, src/workspaces/PhotoWorkspace.tsx:444-510,1253 |
| FT-PHOTO-09 | Generative fill, spot repair and expand with a choice of models | Partially implemented | IMPROVE | The result arrives as a masked layer, but the original content is hidden from the model and one model gets no mask. | src/workspaces/PhotoWorkspace.tsx:1427-1500 |
| FT-PHOTO-10 | Neural looks (AI grades and fixed Dehaze and Soft skin) | Partially implemented | IMPROVE | Two presets are simple filters that do less than they say. | src/workspaces/PhotoWorkspace.tsx:105-117,1536 |
| FT-PHOTO-11 | Shot Match: match a layer to a reference picture, on this PC | Fully implemented | KEEP | Free and local, result is a layer. | src/workspaces/photo-pro/shotMatch.ts, src/workspaces/photo-pro/ShotMatchPanel.tsx |
| FT-PHOTO-12 | Undo, redo and history panel | Fully implemented | KEEP | 50 steps with joining of quick changes. | src/workspaces/photo-pro/history.ts |
| FT-PHOTO-13 | Menus, tool bar, options bar and keyboard shortcuts | Partially implemented | IMPROVE | Several shown shortcuts do not work and some menu items are permanently disabled (rulers, guides, print, preferences, sharpen). | src/workspaces/PhotoWorkspace.tsx:2225-2305,2778-2930 |
| FT-PHOTO-14 | Agent (MCP) control of the open document, including painting and AI tools | Unable to verify | KEEP | Read only; the app was not running. | src/workspaces/PhotoWorkspace.tsx:2340-2600, src/workspaces/photo-pro/usePhotoAiLiveCommands.ts, src/workspaces/photo-pro/mcpModel.ts |
| FT-PHOTO-15 | Layers, masks, adjustments, filters, selections, crop, history, export | Unable to verify | KEEP | Tool layer read; page handlers only partly read. | src/mcp/modules/photoTools.ts |
| FT-PHOTO-16 | Generative fill, heal, expand and AI subject selection | Fully implemented | IMPROVE | Works to the page but has no money gate. | src/mcp/modules/photoTools.ts:256, 379; src/workspaces/PhotoWorkspace.tsx:1397, 1430, 2662 |
| FT-PHOTO-17 | Neural-look style tools | Unable to verify | KEEP | Page handlers not read. | src/mcp/modules/photoAiTools.ts |

## How data moves

- Pictures come from files, drag and drop, the Asset Library seed or MCP. Layers are canvases in an in-memory pixel store; documents are held in a memory-only store that survives page changes. AI calls send a flattened PNG to Replicate, FAL or Gemini. Output is a flattened data URL added to the project's media list, or a download. Layered documents are not written to disk.
- Tool > live command > photo document in the renderer; paid fills go to Replicate or FAL and come back as a new layer.

## Works well, keep

- AI results land as new layers with editable masks, so nothing is painted over.
- A generative result goes to the document it was started in, and is dropped if the project changed.
- Pure layer, selection, history and paint logic is well separated and tested.
- Documents survive switching between app pages.
- Fill results stay non-destructive as a masked layer

## In use

- Waiting is shown with one busy label; errors appear in the status line.
- Documents are kept when leaving the page but not when the app closes.

## Missing

- Saving and reopening a layered document
- Free transform and rotate
- Unsaved-change marker and warning
- JPEG or WebP export with quality, and PSD import or export
- Confirm and spending limit on paid calls

## Improvements, best first

- Save documents in the project with autosave and a close warning.
- Fix the desktop shortcuts (Ctrl+W, Ctrl+0, plus and minus, bracket shortcuts) and do not take Space and Enter from focused buttons.
- Send the original picture for edit-type fills.
- Split PhotoWorkspace.tsx (3379 lines) into tools, menus and MCP parts.
- Gate generative fill and subject selection

## Tests

- By file names there are unit tests for adjustments, agent paint, brush, editor store, fill models, history, layer masks, layers, MCP model, paint compose, selection, selection operations, shot match, tools and viewport. I did not open or run them. None of the names covers the screen itself, closing documents, saving, or shortcuts inside Electron.
- photoTools and photoAiTools tests exist; no gate test for the two paid paths seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0044 | P1 | Photo documents are never saved, and closing the app drops them without a warning | partly right | src/App.tsx:8390 |
| F-0045 | P1 | An agent can spend money in Photo with no confirm, no editor question and no spending limit | partly right | src/mcp/modules/photoTools.ts:379 |
| F-0046 | P1 | Closing a photo tab throws the document away without asking | confirmed | src/workspaces/PhotoWorkspace.tsx:950 |
| F-0047 | P1 | Ctrl+W, shown in the Photo File menu as Close, is likely to close the whole app | confirmed | src/workspaces/PhotoWorkspace.tsx:2781 |
| F-0247 | P2 | Z-Image Turbo Inpaint is listed as using a mask but no mask is sent | one reader only | src/services/replicateService.ts:2106 |
| F-0248 | P2 | Generative fill erases the selected area before sending, so 'change this' cannot work | one reader only | src/workspaces/PhotoWorkspace.tsx:1446 |
| F-0249 | P2 | Effects on a photo larger than 4096 pixels lower its sharpness without notice | confirmed | src/workspaces/PhotoWorkspace.tsx:1570 |
| F-0250 | P2 | On the Photo page, Space and Enter cannot press a focused button | one reader only | src/workspaces/PhotoWorkspace.tsx:2265 |
| F-0563 | P3 | 'Soft skin' blurs the whole picture | confirmed | src/workspaces/PhotoWorkspace.tsx:116 |
| F-0564 | P3 | Bring to Front and Send to Back shortcuts do not work | one reader only | src/workspaces/PhotoWorkspace.tsx:2872 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
