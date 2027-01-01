# REVIEW

## What it is for

Look at shots and draw markup on pictures.

Director review of the concept, shots and videos, with scores, notes, drawings and change requests.

Review feedback, change requests, markup, naming template and the request task list.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-REVIEW-01 | Draw markup (freehand, box, circle, arrow, text) and save it to a shot | Partially implemented | IMPROVE | Saving works; saved markup cannot be erased from the screen. | src/components/AnnotationModal.tsx:55, src/workspaces/ReviewWorkspace.tsx:188-191 |
| FT-REVIEW-02 | Shot review grid: thumbnails, progress, compare frame with clip, make again, remove model sound | Fully implemented | KEEP | Actions call back to the owning page. | src/components/ShotReviewGrid.tsx:71-164 |
| FT-REVIEW-03 | Score and note the concept, each shot and each video | Partially implemented | IMPROVE | Saved in reviewData, but shot notes do not follow renumbering. | src/workspaces/ReviewWorkspace.tsx:105-123, 299-320, 600-670 |
| FT-REVIEW-04 | Draw on a shot picture and save the markup | Fully implemented | KEEP | Saved in reviewData and remapped on renumbering. | ReviewWorkspace.tsx:188-192 |
| FT-REVIEW-05 | Create and remove character or setting change requests with tasks | Fully implemented | IMPROVE | Remove deletes the tasks without a confirmation. | ReviewWorkspace.tsx:180-182 |
| FT-REVIEW-06 | Save a file naming template | Fully implemented | KEEP | Saved with the project's naming templates. | ReviewWorkspace.tsx:184-186 |
| FT-REVIEW-07 | Set feedback, add or remove change requests, set task status, export requests | Fully implemented | KEEP | Writes reviewData, which App saves. | src/mcp/modules/reviewTools.ts:124-206, :331-360, src/App.tsx:8580 |
| FT-REVIEW-08 | Read the markup image of a shot | Broken | IMPROVE | The image is replaced by text in the same session. | src/mcp/modules/reviewTools.ts:257-271 |

## How data moves

- Shot pictures in, markup PNG out to the project's review data.
- Reads shots, references and videos; writes reviewData, which App saves with the project.
- reviewData in and out; markup is written as a PNG file when the project is saved.

## Works well, keep

- Simple drawing tools
- Pure review logic
- Tasks and drawings follow renumbered shots
- Clear validation of shot and asset type.

## Missing

- Undo of the last stroke
- Remove markup
- Feedback tied to a shot id
- A confirmation before removing a change request

## Improvements, best first

- Add undo and remove
- Close with Escape
- Remap or re-key shot feedback
- Fix the score box editing
- Return markup as image content.

## Tests

- reviewLogic.test.ts covers saving logic; no test of the drawing screen in the list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0310 | P2 | Saved review markup can never be removed: Reset goes back to the marked picture | confirmed | src/components/AnnotationModal.tsx:55 |
| F-0311 | P2 | Agents cannot get the review markup image or storyboard still data: every large data URL is replaced by text | confirmed | src/mcp/modules/reviewTools.ts:269 |
| F-0312 | P2 | Scores and notes on a shot stay on the old shot number after a shot is inserted or renumbered | confirmed | src/services/shotLinks.ts:52 |
| F-0313 | P2 | Clearing a review score box jumps to 1, so retyping gives 10 | one reader only | src/workspaces/ReviewWorkspace.tsx:118 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
