# LAYER_SPLIT

## What it is for

Cut one flat picture into subject, objects and background, fill the gaps, and hand the layers to Photo, Design or Composite.

MCP layer splitting.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-LAYER_SPLIT-01 | Open a picture from a file or from Media | Fully implemented | KEEP | Both ways work and the open picture stays when the page is left. | src/layerSplit/LayerSplitWorkspace.tsx, src/layerSplit/splitSession.ts |
| FT-LAYER_SPLIT-02 | Mark up to 8 parts by hand or let a model find them | Fully implemented | KEEP | Boxes can be drawn, typed in percent and put in order. | src/layerSplit/LayerSplitWorkspace.tsx, src/layerSplit/splitCore.ts |
| FT-LAYER_SPLIT-03 | Cut out the parts and fill the gaps | Fully implemented | IMPROVE | Finished cut-outs are kept for a free second try; the fill does not ask for the picture's shape on every route. | src/layerSplit/splitApp.ts:60, src/layerSplit/splitApp.ts:79 |
| FT-LAYER_SPLIT-04 | See what is behind each layer | Fully implemented | KEEP | Layers can be ticked on and off and the difference to the original is measured. | src/layerSplit/LayerSplitWorkspace.tsx |
| FT-LAYER_SPLIT-05 | Open the layers in Photo, Design or Composite | Fully implemented | KEEP | Delivery to Design and Composite is tested. | src/layerSplit/layerDelivery.ts |
| FT-LAYER_SPLIT-06 | Cut out without a paid service | Missing | ADD | Cutting out always needs a Replicate key; there is no local way. | src/layerSplit/splitApp.ts:79 |
| FT-LAYER_SPLIT-07 | Split a picture into layers | Unable to verify | KEEP | Page code not read. | src/mcp/modules/layerSplitTools.ts |

## How data moves

- In: one picture (made smaller above 3000 px on the long side) and boxes. Out: one paid cut-out per part (Replicate) and one paid fill picture; the layers are held in memory in a session object and are sent as pictures to Photo, Design or Composite. Nothing is saved to the project until the user sends the layers.
- Tool > layer split page.

## Works well, keep

- Paid results are kept, so a failed step does not cost twice
- Price lines stand above the button
- The page honestly measures how well the layers rebuild the original
- Clear split between pure picture maths and the page, with good tests
- Counts against the item spending limits

## In use

- Clear three-step flow
- A session is lost when the app is closed

## Overlaps

- **PHOTO**: Background removal and fill also exist on other picture pages Suggestion: Share one cut-out and fill service with one price line and one limit check (src/layerSplit/splitApp.ts:79, src/workspaces/DesignWorkspace.tsx:325)

## Missing

- Clean up a cut-out edge by brush
- Complete the hidden part of an object behind another
- Save the split to the project to go on another day
- Export as a layered PSD

## Improvements, best first

- Ask the fill model for the picture's own shape on each route
- Offer a local cut-out model
- Save the layers of the last split in the project folder

## Tests

- One good test file covers rebuilding the original, free second tries, the spending stop and delivery. The page and the fill shape per route are not covered.
- No layerSplitTools test seen.
