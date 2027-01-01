# B_ROLL

## What it is for

Puts stock or AI-made video over a speaker on the main timeline, line by line.

MCP B-roll tools.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-B_ROLL-01 | Take the lines from a timeline clip, its subtitles, or the project script | Fully implemented | KEEP | Existing words are reused before anything is heard again. | src/broll/BrollWorkspace.tsx:99-102, src/broll/brollLines.ts:20-44 |
| FT-B_ROLL-02 | Turn a clip's speech into words | Fully implemented | KEEP | Spending check, then parts read by ffmpeg. | src/broll/brollApp.ts hear, src/broll/brollSession.ts:94 |
| FT-B_ROLL-03 | Suggest a search and a prompt for each line | Fully implemented | KEEP | Only lines without an idea are asked for. | src/broll/brollSession.ts:101-112 |
| FT-B_ROLL-04 | Search Pexels or Pixabay and put a video above the main clip | Fully implemented | IMPROVE | Traced to media and timeline with a credit record; the download cannot be stopped. | src/broll/brollSession.ts:128-146, electron/stock-video.js:110 |
| FT-B_ROLL-05 | Make an AI clip and place it | Fully implemented | IMPROVE | Price is shown and the limit checked, but the result goes to whichever project is open at the end. | src/broll/brollSession.ts:157-178, src/broll/BrollWorkspace.tsx:189 |
| FT-B_ROLL-06 | Drive the page over MCP | Fully implemented | KEEP | Uses the same actions as the buttons. | src/broll/BrollWorkspace.tsx:58-81 |
| FT-B_ROLL-07 | Plan and place B-roll | Unable to verify | KEEP | Page code not read. | src/mcp/modules/brollTools.ts |

## How data moves

- Lines come from the timeline clip or script. Search words go to the stock provider; the file is downloaded to userData/stock-media. The media item with its source and licence goes to the Media Bin and a track above the main clip.
- Tool > B-roll page.

## Works well, keep

- The main clip is never changed and the new clip is muted by default
- Downloads are limited to public addresses and a size cap
- Source and licence are stored with each clip

## In use

- Busy, progress and error states are shown

## Missing

- A preview of where all chosen B-roll will sit before placing
- One action to fill all lines

## Improvements, best first

- Stop button for downloads
- Reset lines when the project changes

## Tests

- src/broll/broll.test.ts and electron/stock-video.test.js exist; names only were seen.
- No brollTools test seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0514 | P3 | A stock video download cannot be stopped | one reader only | src/broll/brollApp.ts:30 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
