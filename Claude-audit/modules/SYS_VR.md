# SYS_VR

## What it is for

360 degree view math, viewer for the Reframe effect, and 360 metadata for MP4.

360 degree reframe effect with a drag viewer.

360 degree reframe and spherical metadata.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_VR-01 | Look around in the 360 viewer and apply the view or keyframe it | Fully implemented | KEEP | Writes yaw, pitch, roll, fov to the effect. | src/vr/Vr360Viewer.tsx, src/fx/ui/FxStackPanel.tsx:346-358 |
| FT-SYS_VR-02 | Tag a video file as 360 | Backend only | EXPAND | Only reachable through MCP. | src/vr/sphericalMetadata.ts, src/mcp/modules/vrTools.ts:183-219 |
| FT-SYS_VR-03 | Reframe 360 footage (pan, tilt, roll, field of view) and set it from the viewer | Unable to verify | KEEP | Read through; wired to the stack, not tried with real 360 footage. | src/fx/effects/vr360Reframe/index.ts, src/fx/ui/FxStackPanel.tsx:338-346 |
| FT-SYS_VR-04 | Add a 360 reframe and set the view | Unable to verify | KEEP | Writes clip effects; render not traced. | src/mcp/modules/vrTools.ts:65-182 |
| FT-SYS_VR-05 | Write 360 metadata into an exported MP4 or MOV | Unable to verify | IMPROVE | API call is right; it loads the whole video into memory and overwrites an existing output without asking. | src/mcp/modules/vrTools.ts:183-220 |

## How data moves

- Picture or video frame to WebGL; view values to the FX stack; metadata rewrite goes to a new output file.
- Viewer angles are written to the effect parameters on the clip.
- File read, new file written next to it.

## Works well, keep

- CPU reference and shader share the same math
- Input file is never overwritten
- Uses the same stack, keyframe and export path as other effects.
- Inspect-only mode.

## Missing

- A tick box on Export to mark the video as 360
- Stitching and stabilising are outside this effect

## Improvements, best first

- Offer the metadata step in Export
- Check live with one equirectangular clip.
- Refuse to overwrite an existing file and process large files as a stream.

## Tests

- sphere and sphericalMetadata tested; viewer not.
