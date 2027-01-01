# MOODBOARD

## What it is for

My file here is the list of board categories and the saved shape of the board.

A free canvas for reference pictures, notes and text, sorted into boards by topic (colour, lighting, costume and so on).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-MOODBOARD-01 | Collect pictures, notes and text in 15 categories | Fully implemented | KEEP | Items are saved in the story bible and pictures are written as files in the project folder. | src/data/moodboardTypes.ts:1, src/workspaces/MoodboardWorkspace.tsx:142-161, src/workspaces/MoodboardWorkspace.tsx:242-435, src/services/projectService.ts:1255-1288 |
| FT-MOODBOARD-02 | Switch, add and delete boards | Fully implemented | IMPROVE | Boards are saved in the project; the delete control is a span that the keyboard cannot reach. | src/workspaces/MoodboardWorkspace.tsx:435, src/workspaces/MoodboardWorkspace.tsx:451, src/services/projectService.ts:1284 |
| FT-MOODBOARD-03 | Add pictures by upload, drop or paste | Partially implemented | IMPROVE | The pictures are copied into the project on save, but deleting a copy or using Undo can break the shared picture and then every save. | src/workspaces/MoodboardWorkspace.tsx:300, src/services/projectService.ts:1272 |
| FT-MOODBOARD-04 | Add a picture from a web address | Broken | REPLACE | The picture shows on the board, but for most web sites the project can no longer be saved. | src/workspaces/MoodboardWorkspace.tsx:327, src/services/moodboardResearchService.ts:93, src/services/projectService.ts:327 |
| FT-MOODBOARD-05 | Research import: Wikimedia search, page addresses, stills from video links | Partially implemented | IMPROVE | The Wikimedia search works in code; ordinary page and video addresses are blocked by the app's own list of allowed hosts. | src/workspaces/MoodboardWorkspace.tsx:466, src/services/moodboardResearchService.ts:41, src/services/moodboardResearchService.ts:103, src/services/moodboardResearchService.ts:177 |
| FT-MOODBOARD-06 | Sticky notes and text with colour and size | Fully implemented | KEEP | Notes are saved with the board. | src/workspaces/MoodboardWorkspace.tsx:354, src/workspaces/MoodboardWorkspace.tsx:1182 |
| FT-MOODBOARD-07 | Connect two items with an arrow | Broken | IMPROVE | Arrows can be drawn but are left out of the saved project. | src/workspaces/MoodboardWorkspace.tsx:413, src/services/projectService.ts:1284, src/services/projectService.ts:1823 |
| FT-MOODBOARD-08 | Arrange: move, resize, tidy, duplicate, lock, front and back, move to another board, undo | Fully implemented | KEEP | All go through one board update that is part of the project and of Undo. | src/workspaces/MoodboardWorkspace.tsx:272, src/workspaces/MoodboardWorkspace.tsx:370, src/workspaces/MoodboardWorkspace.tsx:389, src/workspaces/MoodboardWorkspace.tsx:427 |
| FT-MOODBOARD-09 | Pan and zoom | Partially implemented | IMPROVE | The mouse wheel is handled twice, so movement and zoom are doubled. | src/workspaces/MoodboardWorkspace.tsx:711, src/workspaces/MoodboardWorkspace.tsx:723 |

## How data moves

- Pictures come from files, web addresses or drag and drop. They are written to media/images/moodboard on save, and the board is saved in the story bible.
- Pictures come from files, the clipboard, web addresses, Wikimedia Commons, the Research panel (Brave thumbnails) and the Assistant. They live in storyBible.categorizedMoodboard, and saving copies each picture into media/images/moodboard. Arrows are not written.

## Works well, keep

- Pictures do not stay inside project.json.
- An old flat moodboard is still read.
- The canvas has the expected tools: marquee, nudge, tidy, lock, fit and single keys for tools
- Source and page address are kept for each imported picture, which helps with licence checks
- The Assistant's own import handles a bad address one by one

## In use

- The user can add a category of their own.
- Adding is quick: double-click an empty spot, or paste
- Research import shows one line of status and loses all collected results when one address fails
- Escape does not close the large picture preview
- Space is taken for panning even when a button has the focus

## Overlaps

- **PROJECT**: The older flat moodboard list of the project and the categorized board hold the same kind of pictures Suggestion: Merge: move the older list into the board once, when the project opens, then keep only the board (src/workspaces/MoodboardWorkspace.tsx:141, src/services/projectService.ts:1249)

## Missing

- Nothing found from the one file I read here; the page itself belongs to another helper.
- Download of a web picture into the project at the moment it is added
- Send a moodboard picture straight to a character, a location or a shot as a reference
- Export of a board as one picture or PDF to show a team

## Improvements, best first

- No change needed in this file.
- Read web pictures through the main process and store them as project files when they are added
- Let save skip an unreadable moodboard picture and name it, in place of stopping the whole save
- Save and load the arrows
- Start edits from the list that is shown, so older moodboard pictures stay
- Remove one of the two wheel handlers

## Tests

- No test for the category list was seen in my area.
- No test was found for the board, the research service or the saving of moodboard pictures. projectService.test.ts has no moodboard case.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0001 | P0 | One web picture on the Moodboard makes the project impossible to save | confirmed | src/services/projectService.ts:1272 |
| F-0002 | P0 | Deleting a copy of an uploaded Moodboard picture, or undoing a delete, breaks the picture and all saves | confirmed | src/workspaces/MoodboardWorkspace.tsx:255 |
| F-0038 | P1 | Arrows between Moodboard items are never saved | confirmed | src/services/projectService.ts:1284 |
| F-0228 | P2 | Moodboard page addresses and video links fail for ordinary web sites | confirmed | src/services/moodboardResearchService.ts:103 |
| F-0229 | P2 | Older Moodboard pictures disappear from the board after the first edit | partly right | src/workspaces/MoodboardWorkspace.tsx:158 |
| F-0230 | P2 | Research import drops pasted addresses and loses all results after one bad address | one reader only | src/workspaces/MoodboardWorkspace.tsx:493 |
| F-0231 | P2 | The mouse wheel counts twice on the Moodboard | one reader only | src/workspaces/MoodboardWorkspace.tsx:711 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
