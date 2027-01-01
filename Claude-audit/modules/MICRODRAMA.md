# MICRODRAMA

## What it is for

A quick page for one vertical 90 second scene: write hook, escalation and freeze frame, build video prompts, note sound wishes, and work on the shots after filming.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-MICRODRAMA-01 | Write the three parts, saved with the project as typed | Fully implemented | KEEP | The text is kept apart from the project script and survives leaving the page. | src/workspaces/MicrodramaWorkspace.tsx:208, src/workspaces/MicrodramaWorkspace.tsx:210, src/workspaces/microdramaScript.ts:22 |
| FT-MICRODRAMA-02 | Write the parts with the text model, or put in a sample text | Fully implemented | KEEP | Both ask before replacing text that is already there. | src/series/WriteParts.tsx:7, src/workspaces/MicrodramaWorkspace.tsx:228 |
| FT-MICRODRAMA-03 | Make the text the project script | Fully implemented | IMPROVE | The old script is shown beside the new one and kept as a version, but the project's 9:16 format is not set. | src/workspaces/MicrodramaWorkspace.tsx:218, src/workspaces/microdramaScript.ts:30 |
| FT-MICRODRAMA-04 | Beat bar and pacing checklist | Fully implemented | KEEP | The owner approved it, and a segment turns ready only when the check passed for the current text. | src/workspaces/MicrodramaParts.tsx:6, src/series/scriptChecklist.ts:51, src/workspaces/MicrodramaWorkspace.tsx:371 |
| FT-MICRODRAMA-05 | Choose a kind of cliffhanger | UI only | IMPROVE | The buttons only light up; no text, prompt or saved field uses the choice. | src/workspaces/MicrodramaWorkspace.tsx:215, src/workspaces/MicrodramaWorkspace.tsx:428 |
| FT-MICRODRAMA-06 | Build a video prompt with lens, model wording, character and place presets, and add it as a shot | Fully implemented | IMPROVE | The shot is added to the real shot list, but the chosen model is not kept on it and the age box is hard to type in. | src/workspaces/MicrodramaWorkspace.tsx:279, src/workspaces/MicrodramaWorkspace.tsx:281, src/workspaces/microdramaBeats.ts:63 |
| FT-MICRODRAMA-07 | Phone preview | Fully implemented | KEEP | It shows only text in a 9:16 frame and says so. | src/workspaces/MicrodramaParts.tsx:28 |
| FT-MICRODRAMA-08 | Mobile sound desk | Placeholder | REDESIGN | The sliders only write a note into the production guidelines, while the page looks like a working mixer. | src/workspaces/MicrodramaWorkspace.tsx:297, src/workspaces/MicrodramaWorkspace.tsx:809 |
| FT-MICRODRAMA-09 | After filming: takes, lip sync and next steps for each shot | Fully implemented | KEEP | It reads the real shots and opens the right page for each step. | src/series/AfterFilmingTab.tsx:14, src/series/afterFilming.ts:22, src/workspaces/MicrodramaWorkspace.tsx:367 |
| FT-MICRODRAMA-10 | Link to the Series page | Fully implemented | KEEP | The old Series tab is now one clear button. | src/workspaces/MicrodramaWorkspace.tsx:357 |

## How data moves

- In: the open project's script, shots and references. Saved: the three parts in the story bible of the project; the project script with the old one as a version; new shots in the shot list; sound notes at the end of the production guidelines. What is typed on the video prompt and sound tabs is not saved until a button is pressed and is lost when the page is left.

## Works well, keep

- Typing here never changes the project script without a clear button
- The old script is compared and kept
- The prompt builder adds nothing the owner did not write or choose
- The sound button and its message say honestly that the export is not changed

## In use

- Tabs are real tabs with clear names
- The page opens on the script when there is text, else on the Series link
- Some old small text (10 pixels) on the sound and prompt tabs is hard to read

## Missing

- Real sound treatment for phones from the values on the page
- A picture or clip in the phone frame
- Keeping the video prompt fields when the page is left

## Improvements, best first

- Send the chosen cliffhanger kind to the writer and the checklist, or remove the buttons
- Connect the sound values to the export loudness and equaliser, or shrink the tab to a short note field
- Replace the earlier sound note instead of adding another
- Set the production format to Microdrama when the text becomes the project script, after asking
- Check the age only when the box is left

## Tests

- microdramaScript and microdramaShot test the text and shot functions. No test covers the screen, so the dead cliffhanger buttons and the age box are not seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0227 | P2 | Microdrama guide gives the wrong Series step names and numbers | confirmed | docs/pages/PAGE_MICRODRAMA.md:20 |
| F-0551 | P3 | Each press of the sound button adds another copy of the notes | one reader only | src/workspaces/MicrodramaWorkspace.tsx:308 |
| F-0552 | P3 | The cliffhanger buttons on the Microdrama page do nothing | one reader only | src/workspaces/MicrodramaWorkspace.tsx:428 |
| F-0553 | P3 | The age box on the Microdrama page changes while you type | one reader only | src/workspaces/MicrodramaWorkspace.tsx:532 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
