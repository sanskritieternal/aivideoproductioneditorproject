# SYS_EXR

## What it is for

Write one composition frame as OpenEXR and read EXR plates into compositions (only the parts in my files).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_EXR-01 | Write EXR of the current frame (half or float, compression choice from MCP) | Fully implemented | KEEP | Traced to bakeImage; it shares the export media seeking fault for offset video layers. | src/workspaces/fusion-pro/renderToMedia.ts:55, src/workspaces/fusion-pro/CompShell.tsx:494 |
| FT-SYS_EXR-02 | Use an EXR file as footage and pick its layer | Fully implemented | KEEP | Loader, layer picker and error path are present; the decoder itself was not in my list. | src/workspaces/fusion-pro/mediaResolver.ts:30, src/workspaces/fusion-pro/ParamEditor.tsx |

## How data moves

- EXR media is decoded to a preview canvas that carries float pixels; Write EXR renders the float result and saves it under renders/fx or as a data URL, then adds it to the media bin.

## Works well, keep

- Values above 1 are kept through float nodes into the EXR

## Missing

- EXR image sequence output

## Improvements, best first

- Offer a frame-range EXR write
