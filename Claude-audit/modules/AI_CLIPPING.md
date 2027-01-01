# AI_CLIPPING

## What it is for

Finds short clips in a long talking video, lets the user check, trim and reframe them, and exports them as MP4 files with captions.

MCP long-video clipping.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-AI_CLIPPING-01 | Open a long video and go back to saved work on it | Fully implemented | KEEP | Drafts are saved in the app's data folder and reopened, so nothing is paid twice. | src/clipping/clippingStore.ts:285, :302 |
| FT-AI_CLIPPING-02 | Turn the speech into words in parts | Fully implemented | KEEP | Audio is cut by ffmpeg in parts, the spending limit is checked and parts are saved as they arrive. | src/clipping/clippingStore.ts:219-235 |
| FT-AI_CLIPPING-03 | Ask a text model for the best moments, with a wish and length limits | Fully implemented | IMPROVE | Works, but user-typed titles are lost on a new search. | src/clipping/clippingStore.ts:327-360, src/clipping/clippingStore.ts:262 |
| FT-AI_CLIPPING-04 | Search the transcript for a particular moment | Fully implemented | KEEP | Plain text search plus a model search. | src/clipping/clippingStore.ts:380-410 |
| FT-AI_CLIPPING-05 | Approve, reject, rename, trim by words and switch captions per clip | Fully implemented | KEEP | All saved in the draft. | src/clipping/clippingStore.ts:417-425 |
| FT-AI_CLIPPING-06 | Reframe to another shape, by hand or suggested from pictures | Fully implemented | KEEP | Per-shot crop points are used by the export job. | src/clipping/clippingStore.ts:443-466 |
| FT-AI_CLIPPING-07 | Export approved clips or send one to the timeline | Partially implemented | IMPROVE | Export works, but it trusts an old record of saved files. | src/clipping/clippingStore.ts:472-504, src/clipping/ClippingWorkspace.tsx:59-72 |
| FT-AI_CLIPPING-08 | Times only mode, delete saved work, drive the page over MCP | Fully implemented | KEEP | Delete asks first and leaves video and exports. | src/clipping/ClippingWorkspace.tsx:136-137, :178, :290 |
| FT-AI_CLIPPING-09 | Open a video, find, search and set clips, export | Unable to verify | KEEP | Live commands read; engine not traced. | src/mcp/modules/clippingTools.ts; src/clipping/ClippingWorkspace.tsx:105-115 |

## How data moves

- A local video path goes to ffmpeg in the main process for audio and preview parts. Audio goes to the chosen transcription service and words go to the chosen text model. Drafts are saved under userData/clipping-drafts. Exports are written to a folder the user picks and can be added to the Media Bin and timeline.
- Video file path > clipping page > clips.

## Works well, keep

- State lives outside the page, so work goes on after leaving it
- The spending limit is checked before every paid request
- Existing files are never replaced
- IPC only allows folders the user chose

## In use

- Steps run open, transcribe, find, check, export, with progress and Stop
- Saved work has a confirm before deletion

## Overlaps

- **B_ROLL**: Both hear speech in parts and build sentences Suggestion: Already shared code; keep it so. (src/broll/brollApp.ts:9, src/broll/brollLines.ts:2)

## Missing

- Editing single caption words from the inspector was not seen
- A check that exported files still exist

## Improvements, best first

- Check file and folder before skipping an export
- Keep renamed clips on a new search
- Warn before old drafts are removed

## Tests

- clipping.test.ts, clippingStore.test.ts, cropPath.test.ts and electron/clipping.test.js exist. Only their names were listed; they were not opened.
- clippingTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0118 | P2 | AI Clipping skips a clip it thinks is saved, even if the file is gone or you chose a new folder | confirmed | src/clipping/clippingStore.ts:484 |
| F-0509 | P3 | Finding moments again replaces titles you typed on clips you had not approved | one reader only | src/clipping/clippingStore.ts:267 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
