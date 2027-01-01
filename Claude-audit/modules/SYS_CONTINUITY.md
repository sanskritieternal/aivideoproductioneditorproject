# SYS_CONTINUITY

## What it is for

Keeps people, places and light the same from shot to shot: compares pictures and clips with their neighbours and references, and asks for a better render.

Keep people, places and light the same from clip to clip.

Checks of frames and clip sound, and continuity defect listing.

Gemini embeddings that suggest references and videos for a shot, and a second (fallback) continuity review.

Shot ids and out-of-date marks, continuity and lock checks, shot checks, film look per shot, review grid.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_CONTINUITY-01 | Choose which references and earlier shots a picture or clip may lean on | Fully implemented | KEEP | The picked references reach the request for models that take them, with a name-based fallback when Gemini is over its limit. | src/workspaces/project-hub/useShotImageGeneration.ts:120, src/workspaces/project-hub/useShotVideoGeneration.ts:809 |
| FT-SYS_CONTINUITY-02 | Mark a picture or clip as out of date when its choices change | Partially implemented | IMPROVE | The mark appears correctly, but making the picture again clears it although the old words were sent. | src/services/shotIdentity.ts:5, src/workspaces/project-hub/FilmingPhase.tsx:1537, src/workspaces/project-hub/useShotImageGeneration.ts:710 |
| FT-SYS_CONTINUITY-03 | Review a clip and film it again with better words, up to three takes | Fully implemented | KEEP | The loop honours Stop and the spending limit for the extra takes and keeps the best one. | src/workspaces/project-hub/useShotVideoGeneration.ts:1399, src/workspaces/project-hub/hubPrefs.ts:17 |
| FT-SYS_CONTINUITY-04 | Tell the video model which looks to keep | Partially implemented | IMPROVE | Works for clear names, but takes the wrong person when one name is part of another. | src/services/filmingLooks.ts:22, src/workspaces/project-hub/useShotVideoGeneration.ts:572 |
| FT-SYS_CONTINUITY-05 | Carry on filming when Gemini is over its limit | Fully implemented | KEEP | References are then matched by name, with one quiet notice. | src/services/filmingRefine.ts:28 |
| FT-SYS_CONTINUITY-06 | Choose the best last frame for the next clip | Fully implemented | KEEP | Has time limits and a fallback to the storyboard still. | src/services/chainFramePick.ts:1, src/services/chainFrameRead.ts:1 |
| FT-SYS_CONTINUITY-07 | Check clip sound locally | Fully implemented | KEEP | Free local measurement saved to the shot. | src/components/QaPanel.tsx:93 |
| FT-SYS_CONTINUITY-08 | Check frames with a vision model after a confirmation, with Stop | Fully implemented | KEEP | Asks before spending. | src/components/QaPanel.tsx:50-94 |
| FT-SYS_CONTINUITY-09 | Continuity defects with overrides | Unable to verify | KEEP | Read the logic only; the screen using it is outside my list. | src/services/continuityDefects.ts |
| FT-SYS_CONTINUITY-10 | Suggest context pictures and videos for a shot (storyboard and filming) | Fully implemented | KEEP | Suggestions are merged into the shot's contextReferences and saved with the project. | src/services/geminiEmbeddingService.ts:858-1120, src/workspaces/ProjectHubWorkspace.tsx:3794-3830 |
| FT-SYS_CONTINUITY-11 | Fallback continuity review by similarity when the picture review cannot run | Partially implemented | IMPROVE | It can compare a shot's picture with itself or only compare text, and still reports 'aligned'. | src/services/geminiEmbeddingService.ts:1122-1279, src/workspaces/ProjectHubWorkspace.tsx:4150-4170 |
| FT-SYS_CONTINUITY-12 | Mark and redo pictures and clips that no longer match the shot | Partially implemented | EXPAND | Dialogue and voice changes are not tracked. | src/services/shotIdentity.ts:24-170 |
| FT-SYS_CONTINUITY-13 | Review a frame for continuity and missing locked details | Fully implemented | KEEP | An empty or odd answer is not read as a verdict (geminiService.ts:3086, :3107); lock check request path not traced. | src/utils/visualContinuity.ts:96-239, src/services/lockCheck.ts:14-47 |
| FT-SYS_CONTINUITY-14 | Flag loud audio, wrong card text and wrong apparent age | Unable to verify | KEEP | Rules read; the measuring callers were not traced. | src/services/shotChecks.ts:22-99 |
| FT-SYS_CONTINUITY-15 | Turn off or weaken the film look for one shot | Fully implemented | KEEP | Pure resolution; project lock is left unchanged. | src/services/shotFilmLook.ts:40-59 |
| FT-SYS_CONTINUITY-16 | Keep shot links when shots are renumbered | Fully implemented | KEEP | Matched by permanent shot id. | src/services/shotLinks.ts:8-61 |

## How data moves

- In: the new picture or clip, neighbour shots and references. Out: a score, notes and possibly a rewritten prompt, saved on the shot (continuityReview, continuityRefinedPrompt, filmingContinuityRefinedPrompt).
- In: references, shot names and the finished clip. Out: a looks line in the prompt and a start frame for the next clip. Saved on the shot.
- Shot frames and clips in; results saved on each shot.
- Shot text, pictures and uploaded videos go to Gemini embeddings; scores come back and are saved on the shot as context references or continuity reviews.
- Baselines and QA flags are saved on each shot; review frames and references go to a vision model and the verdict is saved on the shot.

## Works well, keep

- One quota error stops further Gemini calls for the batch and shows one notice.
- The best attempt is kept, not the last one.
- Failures fall back to something safe and are said once, not 38 times.
- Spend is confirmed
- Falls back to text embeddings instead of failing
- Cheap hashing for large data pictures
- Verdict parsing is defensive

## In use

- Self-refine is off for pictures and on for clips; a batch says before the start that a clip can be filmed up to three times.

## Overlaps

- **src/services/castReferences.ts**: Two rules for matching a shot name to a reference. Suggestion: Share one function; castReferences already says why loose matching is wrong. (src/services/castReferences.ts:8, src/services/filmingLooks.ts:22)

## Missing

- A way to see and clear the stored refined prompt on the Storyboard card.
- A side by side view of the last frame of one clip and the first frame of the next.
- A clear mark in the result when only text was compared
- Out-of-date marks when a reference picture changes (stated limit in the code)

## Improvements, best first

- Store the refined prompt together with a fingerprint of the settings it was made from, and ignore it when they differ.
- Use the exact name rule of castReferences.ts in filmingLooks.ts too.
- Do not use a shot's own picture as its comparison anchor
- Show 'text-only comparison' when the fallback model was used
- Track dialogue for model-spoken clips
- Mark shots when their reference picture is replaced

## Tests

- The quota latch and the maximum number of renders are tested. The reuse of a refined prompt after a setting changed is not.
- frameChain, filmingAnchors and filmingRefine have tests. filmingLooks and chainFramePick have no test file of their own.
- qaLoop and continuityDefects tests exist.
- I saw no test file for geminiEmbeddingService in src/services.
- visualContinuity and lockCheck have tests; shotIdentity tests were not in my list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0410 | P2 | Looks to keep takes the wrong person or place when one name is part of another | confirmed | src/services/filmingLooks.ts:22 |
| F-0411 | P2 | Changing a shot's spoken line does not mark its clip out of date | one reader only | src/services/shotIdentity.ts:29 |
| F-0412 | P2 | A plan or sync removes characters and places that have no card yet | confirmed | src/workspaces/project-hub/conceptMatching.ts:27 |
| F-0629 | P3 | Fallback continuity review can compare a shot's picture with itself and call it aligned | one reader only | src/services/geminiEmbeddingService.ts:396 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
