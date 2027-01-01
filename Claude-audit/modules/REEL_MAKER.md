# REEL_MAKER

## What it is for

Helpers that read a public web page and take a picture of it for a reel.

In this reading list: the shared render step that turns drawn frames into a video file, also used by promos and explainers.

Voiced, captioned reels, and a UGC ad studio that makes several short ads of one product. This reader covered the main-process side of the reel and the ad studio, not the reel page itself.

Makes a short voiced, captioned video (vertical, square or wide) from a topic, your own script, a website or a product file. I read the Reel part; the UGC ads part (src/ads) is not in my list.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-REEL_MAKER-01 | Read the text of a web page | Fully implemented | IMPROVE | Blocks private addresses and large pages, but reads every page as UTF-8. | electron/site-reader.js:79 |
| FT-REEL_MAKER-02 | Take a picture of a web page | Fully implemented | KEEP | Checks the address before it opens a hidden window. | electron/site-capture.js |
| FT-REEL_MAKER-03 | Render a drawn film to a video file and cancel it | Fully implemented | KEEP | Render, cancel and ffmpeg failure are tested and leftovers are removed. | electron/studio-render.js, electron/studio-render.test.js |
| FT-REEL_MAKER-04 | Render a reel with voice, captions, music and visuals, singly or into a folder | Unable to verify | KEEP | Main-process side read; the page is in another reading list. | electron/reel-ipc.js:122, :158 |
| FT-REEL_MAKER-05 | Presenter video support | Unable to verify | INVESTIGATE | The page was not read and the owner parked paid live checks. | electron/reel-ipc.js:145, electron/reel-presenter.js |
| FT-REEL_MAKER-06 | UGC ads: product facts, references, hooks and scripts | Fully implemented | KEEP | Saved in IndexedDB with a disk copy; text requests check the limit. | src/ads/AdStudio.tsx, src/ads/adStore.ts:84-90 |
| FT-REEL_MAKER-07 | UGC ads: confirm every claim before anything is made | Fully implemented | KEEP | Making is blocked until each claim is confirmed or removed. | src/ads/AdStudio.tsx:191-200 |
| FT-REEL_MAKER-08 | UGC ads: make videos, stop, and collect takes | Fully implemented | IMPROVE | Price shown, confirm asked, limit checked; results can land in another project. Marked by the owner as not checked live. | src/ads/AdStudio.tsx:95-97, src/ads/adStore.ts:99-126 |
| FT-REEL_MAKER-09 | UGC demo ad template for the Nodes page | Unable to verify | KEEP | Data only was read; the graph belongs to Nodes. | src/data/ugcAdDemo.ts, src/workspaces/NodeWorkspace.tsx:1808 |
| FT-REEL_MAKER-10 | Start from a channel and pick its next topic; the topic is marked used after the video is made | Fully implemented | KEEP | Choices reach the form and markTopicUsed is saved to the channel settings. | src/reel/ReelChannelPicker.tsx:23, src/reel/reelChannel.ts, src/reel/ReelMakerWorkspace.tsx render() |
| FT-REEL_MAKER-11 | Write a script from a topic, or cut your own script into lines, and edit the lines | Fully implemented | IMPROVE | Works, but the draft is not kept when you leave the page. | src/reel/reelSession.ts, src/reel/linePlanner.ts, src/reel/scriptPrompt.ts |
| FT-REEL_MAKER-12 | Website ad: fetch facts, tick, edit and add facts, name, audience, offer, claim warnings | Fully implemented | IMPROVE | Traced to the prompt and the warnings; the old product name carries over to a new site. | src/reel/siteFacts.ts, src/reel/adScript.ts, src/reel/adSession.ts, electron/site-reader.js |
| FT-REEL_MAKER-13 | Photograph a website page and use the pictures (after a rights tick) | Fully implemented | KEEP | Hidden sandboxed window with public-address checks; pictures start unticked. | src/reel/PicturesPanel.tsx, electron/site-capture.js |
| FT-REEL_MAKER-14 | One video per product from a CSV or XML product file, with Stop | Partially implemented | IMPROVE | Decimal and sale-price errors, no review path, product pictures are not used, and leaving the page does not stop it. | src/reel/catalogue.ts, src/reel/catalogueBatch.ts, src/reel/ReelMakerWorkspace.tsx:240 |
| FT-REEL_MAKER-15 | Choose among 13 looks, brand colour, shape, language and length, with a scrubbed preview | Fully implemented | IMPROVE | Preview and export share the drawing code; brand colour needs a contrast guard. | src/reel/looks/drawReelFrame.ts, src/reel/looks/dataLooks.ts, src/reel/reelTypes.ts, electron/reel-ipc.js pictureOptions |
| FT-REEL_MAKER-16 | Add own pictures and word cards, cued to a line and word, synced or classic | Fully implemented | KEEP | Bytes are checked in the main process and placed by the same function as the preview. | src/reel/PicturesPanel.tsx, src/reel/pictures.ts, src/reel/visuals.ts, electron/reel-visuals.js |
| FT-REEL_MAKER-17 | Record the voice with free Edge voices or your own endpoint | Fully implemented | IMPROVE | Retries work; edits during recording are not guarded. | src/reel/reelVoice.ts, src/services/pageVoiceSource.ts, src/reel/ReelMakerWorkspace.tsx:378 |
| FT-REEL_MAKER-18 | Burned-in captions with a chosen look; music from a file or made with Lyria 2, lowered under the voice | Fully implemented | IMPROVE | Traced to the export arguments; generated music is kept only in memory. | src/reel/reelExport.ts, src/reel/reelMix.ts, src/reel/reelMusic.ts |
| FT-REEL_MAKER-19 | Write 3, 5 or 10 versions with new first and last lines and make them all | Fully implemented | KEEP | Body voice is reused, flagged versions are not made, confirmation above three. | src/reel/variants.ts, src/reel/variantRun.ts |
| FT-REEL_MAKER-20 | Paid talking presenter in a corner, with cost shown and a confirm step | Partially implemented | IMPROVE | The render path works on reading (not run live), but the paid video is easily lost. | src/reel/presenter.ts, src/reel/presenterFlow.ts, electron/reel-ipc.js |
| FT-REEL_MAKER-21 | Make the video, cancel it, and add it to the project | Fully implemented | KEEP | Renders to a partial file then renames, and adds a file item to the media bin. | src/reel/ReelMakerWorkspace.tsx render(), electron/reel-ipc.js reel:render |

## How data moves

- In: a web address from the Reel Maker page. Out: text and pictures back to that page. The page itself is not in this reading list.
- In: frames drawn in the app and a sound file. Out: a video file written by ffmpeg in the chosen place.
- Ad sets and kept presenters are saved in IndexedDB. Reference pictures and prompts go to the chosen video model. Each finished ad goes to the Media Bin of the open project and is listed as a take; take addresses are removed on restart while the media item stays.
- Topic, script, website text or product file go to the Gemini text model for lines. Lines go to Edge TTS or your voice endpoint. Voice bytes, pictures, music and optional presenter bytes go over IPC to electron/reel-ipc.js, which renders with FFmpeg to a file you choose. The finished file can be added to the media bin. Channel topic marks are saved in Script Generator settings. The draft itself is saved nowhere.

## Works well, keep

- Private and local addresses are refused
- Limits on size and time
- Used by three pages, so there is one render path
- Clear error when ffmpeg fails
- Claims must be confirmed
- A real person's likeness is recorded with consent
- A failed ad does not stop the others
- The run continues when the page is closed
- Cost and limits of the presenter are checked before anything is sent
- Claim check covers several languages and Indian and Arabic digits
- Preview and export use the same drawing and timing code
- Website reading and screenshots are restricted to public https pages

## In use

- The Reel part keeps its state while UGC ads is open
- Steps: choose source, write, edit, pick look and voice, record, preview, make, add to project
- Waiting states show percentages; batch and versions have Stop; presenter generation has no cancel on this page
- The script-lines box wraps long rows into more lines than it shows, so 'Line N' messages may not match the visible row

## Missing

- Takes cannot be played from the ad set after a restart
- The ad run does not appear in the task list was not seen as registered
- Saved reel drafts and a list of past reels
- Timeline export: put the reel straight on the timeline, or keep voice, captions and picture as separate tracks
- Product pictures from the catalogue file in the batch videos
- Music volume preview and a sound preview before rendering
- MCP tools for Reel Maker (the registry lists none)

## Improvements, best first

- Use the character set that the page names
- Nothing urgent found in this file
- Tie a run to its project
- Link each take to its Media Bin item so it stays playable
- Keep the draft, voice, music and presenter across page changes
- Stop batches when the page closes, or run them as visible tasks
- Fix the sentence splitter and prefer the sale price
- Add review and retry for held catalogue products
- Add a contrast check for the brand colour

## Tests

- site-reader (7) and site-capture (7) have tests.
- Render, cancel and failure are covered.
- ads.test.ts, ugcAdDemo.test.ts and reel IPC, render, visuals and presenter tests exist (names only). No test of adStore was seen.
- Pure logic is well covered (lines, voice layout, facts, claims, catalogue, variants, presenter, looks, visuals). No test of the page itself (state loss, unmount during a batch, edits during recording), none for decimals in descriptions or sale_price, none for brand-colour contrast.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0065 | P1 | Everything in Reel Maker is lost when you open another page or press its own 'Open settings' button | confirmed | src/reel/ReelMakerWorkspace.tsx:788 |
| F-0301 | P2 | Ads and B-roll AI clips that finish after you open another project are added to that other project | one reader only | src/ads/adStore.ts:116 |
| F-0302 | P2 | Google-style product feeds with a sale price put the old, higher price in the ad | confirmed | src/reel/catalogue.ts:60 |
| F-0303 | P2 | Product descriptions with decimals are cut into wrong facts, and a wrong number then passes the claim check | partly right | src/reel/catalogue.ts:137 |
| F-0304 | P2 | Catalogue products marked 'Needs review' cannot be reviewed, edited or approved | confirmed | src/reel/catalogueBatch.ts:32 |
| F-0305 | P2 | Brand colour can make words unreadable in the finished video, with no warning | confirmed | src/reel/looks/dataLooks.ts:76 |
| F-0306 | P2 | Catalogue batch or versions run keeps going after you leave the page, with no way to stop it | partly right | src/reel/ReelMakerWorkspace.tsx:152 |
| F-0307 | P2 | A paid presenter video is thrown away by any small script or voice change, and is never saved to disk or the Media Bin | partly right | src/reel/ReelMakerWorkspace.tsx:174 |
| F-0308 | P2 | Reading a second website keeps the first site's product name | confirmed | src/reel/ReelMakerWorkspace.tsx:222 |
| F-0309 | P2 | Editing the script while the voice is being recorded leaves a voice for the old words | confirmed | src/reel/ReelMakerWorkspace.tsx:384 |
| F-0591 | P3 | 'Versions to test' does not retry a dropped voice line | one reader only | src/reel/variantRun.ts:27 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
