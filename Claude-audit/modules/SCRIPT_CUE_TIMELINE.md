# SCRIPT_CUE_TIMELINE

## What it is for

Mark time-coded cues on a reference video beside the script, and let Gemini check if a clip shows the script.

MCP cue timeline.

Mark timed cues on a reference video and check it against the script (page guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_CUE_TIMELINE-01 | Load a video from the computer or from an address | Partially implemented | IMPROVE | A file works until the app is closed; the saved address is dead afterwards. | src/workspaces/ScriptCueTimelineWorkspace.tsx:158-168, 599-620 |
| FT-SCRIPT_CUE_TIMELINE-02 | Add a cue at the current time or from selected script text | Fully implemented | KEEP | The cue is saved in the project with its quote. | src/workspaces/ScriptCueTimelineWorkspace.tsx:185-189, 251-278 |
| FT-SCRIPT_CUE_TIMELINE-03 | Let the AI propose cues from the script | Partially implemented | IMPROVE | It undoes work done while waiting and reads only the first 20,000 characters without saying so. | src/workspaces/ScriptCueTimelineWorkspace.tsx:327-342, src/cueTimeline/aiCueGenerator.ts:21, 106 |
| FT-SCRIPT_CUE_TIMELINE-04 | Edit label, category, start, end and note; delete a cue | Fully implemented | IMPROVE | Works, but times must be typed or nudged and there is no undo. | src/workspaces/ScriptCueTimelineWorkspace.tsx:353-405 |
| FT-SCRIPT_CUE_TIMELINE-05 | See cues as list, timeline, cards or compact table, follow playback | Fully implemented | KEEP | All four views show every cue and jump to it on a click. | src/workspaces/ScriptCueTimelineWorkspace.tsx:407-527, 725-743 |
| FT-SCRIPT_CUE_TIMELINE-06 | Nudge, play and loop the selected cue | Fully implemented | KEEP | Works on the selected cue. | src/workspaces/ScriptCueTimelineWorkspace.tsx:670-697 |
| FT-SCRIPT_CUE_TIMELINE-07 | Set seconds before and after a cue that count as near it | Fully implemented | KEEP | The general buffer is used when active cues are found. | src/workspaces/ScriptCueTimelineWorkspace.tsx:699-723 |
| FT-SCRIPT_CUE_TIMELINE-08 | Set the buffer per category | Backend only | INVESTIGATE | The function supports it but no screen sets it. | src/cueTimeline/types.ts:61-65, src/cueTimeline/cueTimelineService.ts:81-85 |
| FT-SCRIPT_CUE_TIMELINE-09 | Fill cues from shots that have a take review | Partially implemented | IMPROVE | Every new press adds the same untimed cues again. | src/workspaces/ScriptCueTimelineWorkspace.tsx:229-247 |
| FT-SCRIPT_CUE_TIMELINE-10 | Export and import cues as JSON | Partially implemented | IMPROVE | Importing a file whose cues are already there makes twins that are changed and deleted together. | src/workspaces/ScriptCueTimelineWorkspace.tsx:200-227, src/cueTimeline/cueTimelineService.ts:247-263 |
| FT-SCRIPT_CUE_TIMELINE-11 | Resync cues after the script changed | Partially implemented | IMPROVE | It reports success also for cues it could not find, skips AI cues and shows nothing in the script. | src/workspaces/ScriptCueTimelineWorkspace.tsx:282-290, src/cueTimeline/cueTimelineService.ts:151-205 |
| FT-SCRIPT_CUE_TIMELINE-12 | Check if a clip shows the script, correct the result, confirm suggested times and send missing parts to Requests | Fully implemented | KEEP | Traced from the button to the saved report, the cues and the Requests page; it has a price line and respects the spending limit. | src/cueTimeline/MatchReportPanel.tsx, src/cueTimeline/matchReport.ts, src/App.tsx:10418-10431 |
| FT-SCRIPT_CUE_TIMELINE-13 | Read and change cues and run the match report | Unable to verify | KEEP | Page code not read. | src/mcp/modules/cueTimelineTools.ts |
| FT-SCRIPT_CUE_TIMELINE-14 | Add, edit, import, export and AI-propose cues, with several views | Fully implemented | KEEP | Cue changes go into project state, which is saved and loaded with the project. | src/workspaces/ScriptCueTimelineWorkspace.tsx:188-247, src/App.tsx:4007, src/App.tsx:3609 |
| FT-SCRIPT_CUE_TIMELINE-15 | Load a video file from this computer | Partially implemented | IMPROVE | The temporary blob address is saved, so the video cannot play after the app is restarted. | src/workspaces/ScriptCueTimelineWorkspace.tsx:161, :626 |

## How data moves

- In: the project script, take reviews of the shots, a video, the chosen text model and Gemini for the clip check. Out: cues and the report are saved in the project as cueTimeline; confirmed missing parts go to the Requests page. The cues are not used anywhere else.
- Tool > live page.
- A video file or URL and the script go in; cues are kept in project.cueTimeline. Missing parts can be sent to the Requests page.

## Works well, keep

- The clip check keeps "not checked" apart from "missing" and never changes a cue that has a time
- The clip check panel works on the newest state, so nothing is overwritten
- The AI never invents times
- The guide says clearly that AI and auto-filled cues start at 0:00 and need real times.

## In use

- The script panel says when the project has no script
- AI and auto-filled cues start at 0:00 and each needs hand work
- No undo on this page: Ctrl+Z does not reach the cues

## Overlaps

- **SHOT_MANAGER and the take reviews**: Both judge if footage matches the plan Suggestion: Keep apart by the owner's decision; a link from a cue to its shot would be enough. (src/workspaces/ScriptCueTimelineWorkspace.tsx:229-247)

## Missing

- Buttons "Start here" and "End here" at the playhead
- Dragging a cue block in the timeline view
- Use of the project's own clips or cut as the video
- Sending cues to the Timeline as markers, or export as SRT or CSV
- Marking the script text that belongs to the active cue
- The video is not kept with the project.

## Improvements, best first

- Use the newest state in every change on this page, as the clip check panel already does
- Store the file path of the video, or keep the clip in the project's media, instead of a temporary address
- Give imported cues new ids and skip exact copies
- Add "Start here / End here" with keys
- Read long scripts in parts, and say when a part was left out
- Save the chosen video into the project folder, or ask the user to pick it again with its file name shown.

## Tests

- cueTimelineService (51), aiCueGenerator (13) and matchReport (6) are tested. Not tested: the page itself, importing the same file twice, pressing auto-fill twice, or changes made while the AI is working.
- cueTimelineTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0321 | P2 | Only the first 20,000 characters of the script are read for AI cues, and nobody says so | one reader only | src/cueTimeline/aiCueGenerator.ts:106 |
| F-0322 | P2 | Importing the same cue file again makes twins that are deleted together | one reader only | src/cueTimeline/cueTimelineService.ts:247 |
| F-0323 | P2 | Script Cue Timeline: a video file loaded from the computer is lost after restart | confirmed | src/workspaces/ScriptCueTimelineWorkspace.tsx:161 |
| F-0324 | P2 | Setting the time of a cue is slow hand work | one reader only | src/workspaces/ScriptCueTimelineWorkspace.tsx:300 |
| F-0325 | P2 | AI cues undo everything done while the AI was working | confirmed | src/workspaces/ScriptCueTimelineWorkspace.tsx:337 |
| F-0594 | P3 | "Auto-fill from Review all takes" adds the same shots again at every press | one reader only | src/workspaces/ScriptCueTimelineWorkspace.tsx:238 |
| F-0595 | P3 | "Resync cues" says it worked for cues it could not find | one reader only | src/workspaces/ScriptCueTimelineWorkspace.tsx:289 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
