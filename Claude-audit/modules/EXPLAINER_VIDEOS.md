# EXPLAINER_VIDEOS

## What it is for

Makes a narrated whiteboard drawing video or a stickman clip video from a topic or script.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-EXPLAINER_VIDEOS-01 | Write a narration from a topic, or paste one, in a chosen language | Fully implemented | IMPROVE | Works, but a language change deletes finished work. | src/explainer/ExplainerWorkspace.tsx:285-293, :430 |
| FT-EXPLAINER_VIDEOS-02 | Plan scenes and edit the picture ideas | Fully implemented | IMPROVE | Planning again wipes all pictures and clips without asking. | src/explainer/ExplainerWorkspace.tsx:295-313 |
| FT-EXPLAINER_VIDEOS-03 | Record the voice with word times | Fully implemented | KEEP | The words are checked against the script. | src/explainer/ExplainerWorkspace.tsx:315-326 |
| FT-EXPLAINER_VIDEOS-04 | Make whiteboard pictures, stop, retry failed ones | Partially implemented | IMPROVE | No spending limit and the run does not survive leaving the page. | src/explainer/ExplainerWorkspace.tsx:328-341 |
| FT-EXPLAINER_VIDEOS-05 | Make stickman video clips, chained from the previous last frame | Partially implemented | IMPROVE | Same two faults; stops early on a blocking provider error. | src/explainer/ExplainerWorkspace.tsx:343-358, src/explainer/stickman.ts:142 |
| FT-EXPLAINER_VIDEOS-06 | Choose style, shape, speed and captions, and preview | Fully implemented | KEEP | Preview uses the same composer as export. | src/explainer/ExplainerWorkspace.tsx:149-171 |
| FT-EXPLAINER_VIDEOS-07 | Export the video | Fully implemented | KEEP | Local ffmpeg render with cancel. | src/explainer/ExplainerWorkspace.tsx:360-380, electron/explainer-ipc.js:25, electron/stickman-ipc.js:30 |
| FT-EXPLAINER_VIDEOS-08 | Keep, reopen and delete saved work | Fully implemented | IMPROVE | Autosave and two-click delete work, but old drafts are dropped silently. | src/explainer/ExplainerWorkspace.tsx:226-281, electron/explainer-drafts.js |

## How data moves

- Topic or script goes to the text model, narration to the voice service, picture ideas to an image or video model. Everything is autosaved under userData/explainer-drafts. The finished MP4 is written where the user chooses.

## Works well, keep

- Drafts are written safely and file names are checked
- Failed items are retried without remaking finished ones
- Word times are verified before use

## In use

- Autosave waits 1.5 seconds after the last screen update, so it does not run while the preview is playing
- Delete asks by changing the button to Sure?
- The voice list is the free Edge voices unless a voice source is chosen

## Overlaps

- **REEL_MAKER**: Voice recording, caption styles and languages Suggestion: Already shared; keep. (src/explainer/ExplainerWorkspace.tsx:315-326)

## Missing

- A price and a confirm before a paid batch
- Remaking one picture or clip the user does not like was not seen
- Background music

## Improvements, best first

- Confirm or keep old files before clearing
- Use the spending limit
- Move the run and its state outside the page
- Remake a single picture or clip

## Tests

- Tests exist for compose, drawOn, explainerDraft, explainerSession, scenePlan, stickman, styles and the main-process drafts and renders (names only). No test of the page was seen, which is where the clearing and unmount faults are.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0026 | P1 | Leaving Explainer Videos while it works stops the run and throws away the pictures or clips still being made | confirmed | src/explainer/ExplainerWorkspace.tsx:154 |
| F-0027 | P1 | Explainer: Plan again, a language change or a shape change deletes paid pictures, clips and voice with no question | confirmed | src/explainer/ExplainerWorkspace.tsx:430 |
| F-0188 | P2 | Explainer paid picture and video requests ignore the spending limit | confirmed | src/explainer/ExplainerWorkspace.tsx:335 |
| F-0530 | P3 | The oldest saved work is deleted without a word when the limit is reached | one reader only | electron/explainer-drafts.js:98 |
| F-0531 | P3 | Explainer controls stay active while pictures or clips are made, so old results come back over your change | one reader only | src/explainer/ExplainerWorkspace.tsx:340 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
