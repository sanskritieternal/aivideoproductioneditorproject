# SYS_PUBLISHING

## What it is for

Publishing account sign-in and the private YouTube upload.

Platform limits and receipts that show whether an export or upload still matches the chosen video and text.

Prepare a YouTube draft for the person to post.

Setup checklist for platform developer apps.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_PUBLISHING-01 | Save client ID and secret, connect and disconnect platform accounts | Fully implemented | KEEP | Secrets stay in the main process, encrypted; not tried live. | src/components/PublishingAccountsSection.tsx, electron/publish-accounts.js:442-475 |
| FT-SYS_PUBLISHING-02 | Upload a video to YouTube as private with confirmation, thumbnail, progress, stop, resume and remove | Fully implemented | KEEP | Confirmation is a native dialog with Cancel as default; privacy is fixed; not tried live. | src/publishing/YouTubeUploadPanel.tsx, src/publishing/youtubeStore.ts, electron/youtube-upload.js:330,381-400 |
| FT-SYS_PUBLISHING-03 | Agent may fill the upload form but cannot upload | Fully implemented | KEEP | Only get_state and prepare_draft tools exist according to the test. | src/publishing/youtube.test.ts |
| FT-SYS_PUBLISHING-04 | Show a delivery as current, outdated or failed and keep a short history | Fully implemented | KEEP | Receipts are bound to the video and text they were made from. | src/services/publishRevision.ts:45-220 |
| FT-SYS_PUBLISHING-05 | Warn when a video, title, caption or hashtag count passes a platform limit | Fully implemented | KEEP | Unknown limits are left out; values are marked as from memory with a check date. | src/services/socialPlatforms.ts:38-110 |
| FT-SYS_PUBLISHING-06 | Read YouTube state and prepare a draft | Unable to verify | KEEP | Draft only; nothing is uploaded, in line with the owner's decision. | src/mcp/modules/publishTools.ts:18-60 |
| FT-SYS_PUBLISHING-07 | Register developer apps and connect publishing accounts | Partially implemented | IMPROVE | Only YouTube upload exists, while the document promises posting to many platforms. | docs/PUBLISHING_DEVELOPER_APPS.md:3, src/components/PublishingAccountsSection.tsx:186 |

## How data moves

- Draft per project is kept in localStorage; upload records are kept by the main process; a finished upload is written into the project's publish plan.
- Publish plan in the story bible goes in; receipts and history are written back to it.
- Title, description and file path into a stored draft keyed by project.
- The user pastes client id and secret into Settings; the desktop main process keeps them encrypted.

## Works well, keep

- No token or upload address reaches the screen
- Resume after interruption
- Limits are stated before the upload
- A slow export of an old video cannot certify a new one
- Old entries are migrated
- The agent cannot post.
- Redirect addresses are listed exactly and doubts about TikTok are stated

## Missing

- Scheduling a public release from the app
- Verified, current platform limits (the file says they came from memory)

## Improvements, best first

- None urgent
- Re-check the platform numbers
- Put YouTube first as the only one needed today

## Tests

- publish-accounts.test.js, youtube-upload.test.js and youtube.test.ts.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0676 | P3 | Publishing setup document says the app posts to eleven platforms | confirmed | docs/PUBLISHING_DEVELOPER_APPS.md:3 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
