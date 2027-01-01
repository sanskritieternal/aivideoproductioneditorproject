# AVATAR

## What it is for

Keep avatar characters and make talking, moving, lip-synced or character-swapped videos.

Two tabs of the Avatar page: make a video speak a recording (lip sync) and put a saved character in place of a person (swap).

MCP avatar and character chat tools.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-AVATAR-01 | Create, pick and delete avatars | Fully implemented | KEEP | Saved through onUpdateAvatars with a delete confirmation. | src/workspaces/AvatarWorkspace.tsx |
| FT-AVATAR-02 | Generate a talking or motion video with a chosen model or own endpoint | Partially implemented | IMPROVE | A stale voiceover can be sent after the text or voice changes. | src/workspaces/AvatarWorkspace.tsx:300-345 |
| FT-AVATAR-03 | Lip sync a Media Bin or computer video to a recording | Fully implemented | IMPROVE | Works with a consent question; a running job is not held outside the page. | src/workspaces/avatar/LipSyncTab.tsx, src/services/lipSyncRun.ts |
| FT-AVATAR-04 | Lip sync a filmed shot as a new take | Fully implemented | IMPROVE | Result can be lost on project change. | src/components/ShotLipSyncButton.tsx:25-34 |
| FT-AVATAR-05 | Swap the person in a video for a project character, in parts that follow the cuts | Fully implemented | IMPROVE | Paid parts are dropped when a later step fails. | src/services/characterSwapRun.ts:74-110, src/workspaces/avatar/SwapTab.tsx |
| FT-AVATAR-06 | Lip sync a video to a recording | Unable to verify | IMPROVE | Wired to the Media Bin; no paid run made, and progress is lost on tab change. | src/workspaces/avatar/LipSyncTab.tsx:39-52, src/services/lipSyncRun.ts:58 |
| FT-AVATAR-07 | Swap a character into a clip, with part selection, cut detection, two models, consent and price | Unable to verify | IMPROVE | Traced through cut, upload, run, join and save; not run live. | src/workspaces/avatar/SwapTab.tsx:99-120, src/services/characterSwapRun.ts:52 |
| FT-AVATAR-08 | Compare before and after | Fully implemented | KEEP | Both players are kept in step. | src/workspaces/avatar/SwapTab.tsx:23-43 |
| FT-AVATAR-09 | Create avatars and generate talking videos | Unable to verify | KEEP | Gated; provider path not traced. | src/mcp/modules/avatarTools.ts |
| FT-AVATAR-10 | Chat with a story character | Unable to verify | KEEP | Page code not read. | src/mcp/modules/characterChatTools.ts |

## How data moves

- Avatar picture, audio or text and video go to fal, ElevenLabs or the user's endpoint; the result is added to the Media Bin with AI provenance for lip sync and swap.
- A video from the Media Bin, the computer or a shot handed over, plus a recording or character pictures, goes to fal. The result goes to the Media Bin with an AI-change record, and for a handed-over shot also becomes a new take.
- Tool > project avatars and media.

## Works well, keep

- Likeness consent is asked before changing a real person
- Provenance is saved on changed videos
- The original sound is put back after a swap
- Parts are cut before anything is paid
- The message says which parts were already paid when a later part fails
- Consent is asked again when the video changes

## In use

- Busy text is lost when the tab is left while the paid job goes on
- The Start button stays disabled and says what is missing
- Swap shows 'Reading the video' and 'Looking for cuts' while it prepares

## Missing

- A cost estimate before each avatar generation
- A kept list of running and finished jobs that survives leaving the page
- A job list that survives leaving the tab
- Cancel button

## Improvements, best first

- Tie the generated voiceover to its text and voice
- Keep finished swap parts
- Move lip sync and swap to app-level jobs bound to the project
- Keep run state outside the tab
- Free only the addresses the tab made
- Say when the original sound could not be restored

## Tests

- Lip sync and swap logic are tested. No tests for AvatarWorkspace or avatar generation.
- The tab components' behaviour on unmount and join failure was not checked against tests; test files for the services were not opened.
- avatarTools test exists; no characterChat tool test seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0016 | P1 | Avatar sends the old voiceover after the text or the voice is changed | confirmed | src/workspaces/AvatarWorkspace.tsx:317 |
| F-0127 | P2 | A paid lip-sync take can be lost or paid twice when you leave the page or change project | one reader only | src/components/ShotLipSyncButton.tsx:30 |
| F-0128 | P2 | Character swap throws away parts that were already paid for | confirmed | src/services/characterSwapRun.ts:92 |
| F-0129 | P2 | A failed join on a one-part swap silently returns the clip without the original sound | one reader only | src/services/characterSwapRun.ts:104 |
| F-0130 | P2 | Leaving the Swap tab can break the shot video that was sent to it | one reader only | src/workspaces/avatar/SwapTab.tsx:63 |
| F-0131 | P2 | Changing Avatar tabs during lip sync or swap loses the progress and allows a second paid run | one reader only | src/workspaces/AvatarWorkspace.tsx:404 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
