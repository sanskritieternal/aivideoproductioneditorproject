# TRIM

## What it is for

The Cut page: a fast assembly and trimming page with a media pool, source and timeline viewer, smart edit buttons and a two-level timeline.

Clip trimming and assembly (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-TRIM-01 | Browse media (thumbnails or list, sort, direction, used marker, import, drag to timeline) | Partially implemented | IMPROVE | Browsing and import work by code; drag drop ignores marks and can overlap clips. | src/workspaces/cut-pro/MediaPoolStrip.tsx:35, src/workspaces/TrimWorkspace.tsx:619, src/App.tsx:5628 |
| FT-TRIM-02 | Watch a source clip, a source tape of all clips, or the timeline, and mark In/Out | Fully implemented | IMPROVE | Wired to local state; timeline marks are not per project. | src/workspaces/cut-pro/CutViewer.tsx:224, src/workspaces/TrimWorkspace.tsx:197-212 |
| FT-TRIM-03 | Six smart edits (Smart Insert, Append, Ripple Overwrite, Close Up, Place on Top, Source Overwrite) | Partially implemented | IMPROVE | All save to the project; Ripple Overwrite can overlap clips on other tracks and splits lose keyframe shape. | src/workspaces/TrimWorkspace.tsx:222-255, src/workspaces/cut-pro/editOps.ts:301 |
| FT-TRIM-04 | Blade at playhead | Partially implemented | IMPROVE | Keyframed animation changes at the cut. | src/workspaces/cut-pro/editOps.ts:197-211 |
| FT-TRIM-05 | Trim, ripple, roll, slip and slide by dragging or , . keys with a two-frame view | Partially implemented | IMPROVE | Works for one track; linked sound is not moved and the tool letter keys are dead. | src/workspaces/cut-pro/editOps.ts:413-445, src/workspaces/cut-pro/CutViewer.tsx:156, src/workspaces/TrimWorkspace.tsx:49 |
| FT-TRIM-06 | Quick transitions (hard cut, dissolve, short smooth cut) | Fully implemented | KEEP | Saved on the clip; the smooth cut is a very short cross fade. | src/workspaces/TrimWorkspace.tsx:262, src/workspaces/TrimWorkspace.tsx:673 |
| FT-TRIM-07 | J/K/L shuttle and fast review | Fully implemented | MERGE | Works by code, but Edit has a second shuttle with a different top speed. | src/workspaces/TrimWorkspace.tsx:301-387 |
| FT-TRIM-08 | Overview and detail timeline with zoom, track targeting and resizable split | Fully implemented | KEEP | Display and selection are wired. | src/workspaces/cut-pro/CutTimeline.tsx:71, src/workspaces/cut-pro/CutTimeline.tsx:239 |
| FT-TRIM-09 | Delete a clip | Missing | ADD | No button or key on this page. | src/App.tsx:6954 |
| FT-TRIM-10 | Assistant/MCP reads and sets Cut page state | Fully implemented | KEEP | Registered live commands cut.state.get and cut.state.set. | src/workspaces/TrimWorkspace.tsx:15 |
| FT-TRIM-11 | Media pool, insert and append, blade, trim tools, transitions, fast review | Unable to verify | KEEP | Labels exist in the source; not traced. | docs/pages/PAGE_TRIM.md |

## How data moves

- Media items, timeline clips, tracks and playhead come from App. Pure functions in cut-pro/editOps.ts make a new clip list, which goes to updateBatchClips, into timeline undo history and the project file. View state (viewer mode, marks, sort, heights) goes to localStorage key cut_page_state_v1.
- Clips from the media pool to the timeline.

## Works well, keep

- Edit maths is in pure, tested functions separate from the screen.
- A missing destination track is created when an edit needs one.
- A trim drag previews first and is saved once on release.

## In use

- Messages appear for no clip under the playhead and no destination track.
- Keys: I/O, F9, Shift+F9, Shift+F10, F11, F12, Ctrl+B, arrows, Shift+R.

## Overlaps

- **EDIT (edit-pro/editOps.ts)**: Two separate split, crop, edit-point, frame-snap and shuttle implementations Suggestion: Share one split/crop module so a fix lands on both pages. (src/workspaces/cut-pro/editOps.ts:197, src/workspaces/edit-pro/editOps.ts:33)

## Missing

- Delete and ripple delete
- Linked audio following a trim
- A way to see that two clips overlap on one track

## Improvements, best first

- Keep keyframe values at split points
- Add delete and ripple delete
- Make trims and ripple edits respect linked clips and avoid overlaps
- Wire the advertised tool keys
- Store Cut state per project

## Tests

- cutState, editOps and sourceEditTrack have test files (not run). No test seen for the page component, drag and drop, or key handling; the split test checks that keyframes are divided, not that the values stay the same.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0476 | P2 | Dropping media onto the Cut timeline can stack clips on top of each other and ignores In/Out | one reader only | src/App.tsx:5639 |
| F-0477 | P2 | Ripple Overwrite can make two sounds on one track overlap | confirmed | src/workspaces/cut-pro/editOps.ts:312 |
| F-0478 | P2 | Ripple trim on the Cut page leaves linked sound behind | one reader only | src/workspaces/cut-pro/editOps.ts:425 |
| F-0479 | P2 | Cut page trim tool keys V, R, Y and U do nothing although the buttons show them | confirmed | src/workspaces/TrimWorkspace.tsx:49 |
| F-0480 | P2 | Cut page has no way to delete a clip | confirmed | src/workspaces/TrimWorkspace.tsx:413 |
| F-0705 | P3 | Cut page In/Out on the timeline carries over to other projects | one reader only | src/workspaces/TrimWorkspace.tsx:47 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
