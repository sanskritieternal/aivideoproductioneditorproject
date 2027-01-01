# SHOT_MANAGER

## What it is for

Browse, choose, reorder, archive, annotate and export the takes of every shot.

Review picture and clip takes per shot (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SHOT_MANAGER-01 | Use, archive and restore picture and clip takes | Broken | REDESIGN | Works in memory but saving destroys archived files (tested). | src/takeManager/takeManagerService.ts:92-188, src/services/projectService.ts:1327-1431 |
| FT-SHOT_MANAGER-02 | Drag to reorder takes | Broken | REDESIGN | Files swap contents on each save (tested). | src/takeManager/takeManagerService.ts:37-79 |
| FT-SHOT_MANAGER-03 | Voice takes strip | Disconnected | IMPROVE | Nothing writes voiceoverVersions. | src/workspaces/ShotTakeManagerWorkspace.tsx:144 |
| FT-SHOT_MANAGER-04 | Caption and note per shot | Fully implemented | KEEP | Written to the shot and saved with it. | src/workspaces/ShotTakeManagerWorkspace.tsx:280-320 |
| FT-SHOT_MANAGER-05 | Search box, multi-take filter, contents list, Ctrl+Shift+F search | Fully implemented | KEEP | Traced to the list and jump. | src/takeManager/shotManagerSearch.ts |
| FT-SHOT_MANAGER-06 | Reorder shots visually | Partially implemented | IMPROVE | Changes array order only. | src/workspaces/ShotTakeManagerWorkspace.tsx:470-575 |
| FT-SHOT_MANAGER-07 | Export files, Markdown report and Copy Shot Order | Partially implemented | IMPROVE | One download per file, no folder, success not checked. | src/takeManager/shotManagerExport.ts, src/workspaces/ShotTakeManagerWorkspace.tsx:600-640 |
| FT-SHOT_MANAGER-08 | Choose, reorder, archive and restore takes; notes, captions, search, export | Unable to verify | KEEP | Labels match; saving and export were not traced. | docs/pages/PAGE_SHOT_MANAGER.md, src/workspaces/ShotTakeManagerWorkspace.tsx:193 |

## How data moves

- Reads shotPrompts from the app, writes them back through setShotPrompts (with shot undo and tracking), saved in project.json by projectService.
- Shot takes from the project are shown; the chosen take is used elsewhere.

## Works well, keep

- Take logic is pure and never mutates input
- Changes go through the app's shot history
- Says plainly that archiving deletes nothing.

## In use

- Empty states exist for no shots and no match
- Every take renders its own video element

## Missing

- Export to a chosen folder
- Large preview and side by side compare of takes
- Permanent delete of unwanted takes

## Improvements, best first

- Stable per-take file names and saved archive assets
- Record voice versions
- Folder export

## Tests

- takeManagerService, search and export have unit tests on in-memory shots; none save and reload after archive or reorder.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0375 | P2 | Voice takes strip is always empty because nothing records voice versions | confirmed | src/workspaces/ShotTakeManagerWorkspace.tsx:144 |
| F-0376 | P2 | Visual reorder changes the list but not shot numbers, so much of the app ignores it | one reader only | src/workspaces/ShotTakeManagerWorkspace.tsx:470 |
| F-0377 | P2 | Shot export clicks one download per file and reports success without checking | one reader only | src/workspaces/ShotTakeManagerWorkspace.tsx:612 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
