# BRAND_KIT

## What it is for

Keep the logos, opening and closing clips, colours, fonts and words of a channel, put them on the film, and make a small advertising campaign from one brief.

Keeps logos, opening and closing clips, colours, fonts, voice and banned words of a brand, for use in projects.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-BRAND_KIT-01 | Add up to four corner logos with size, margin and opacity, and see them on a sample frame | Partially implemented | IMPROVE | Adding, placing and saving work, but typing a number in the size and opacity boxes gives a wrong value. | electron/brand-kits.js:134-155, src/workspaces/BrandKitWorkspace.tsx:46-55, src/workspaces/BrandKitWorkspace.tsx:232-234, src/components/BrandLogoOverlay.tsx:1 |
| FT-BRAND_KIT-02 | Use a kit in a project, so the logos are drawn on the exported film | Fully implemented | KEEP | The chosen kit goes from the page to the export settings and into the video filter; I followed it in the code, not on a real export. | src/App.tsx:1436, src/App.tsx:10449, src/workspaces/export-pro/deliveryModel.ts:480, electron/export-settings.js:186, electron/ffmpeg-handler.js:1771-1777 |
| FT-BRAND_KIT-03 | Add an opening and a closing clip | Fully implemented | KEEP | The clip is copied into the app's own folder with size and type checks and can be previewed on the page. | electron/brand-kits.js:22, electron/brand-kits.js:134-155, src/components/BrandClipPreview.tsx:1 |
| FT-BRAND_KIT-04 | Write the brand's colours, fonts, tone and banned words, or read them from its website | Fully implemented | KEEP | The values are saved with the kit and used by Design templates and campaigns; the page helps with readable colours. | src/brand/BrandIdentityPanel.tsx:30-46, src/brand/brandTokens.ts:1, electron/brand-kits.js:52-70 |
| FT-BRAND_KIT-05 | Turn a brief into a campaign plan and change every item before paying | Partially implemented | IMPROVE | The plan and the approval step work, but the text boxes lose the space between words while the user types. | src/brand/campaign.ts:120-139, src/brand/CampaignPanel.tsx:53, src/brand/CampaignPanel.tsx:203-237 |
| FT-BRAND_KIT-06 | Make the posters, posts, stories, thumbnails and swipe posts of a campaign | Partially implemented | IMPROVE | It works with stop, lock and remake, but it pays for a picture that one layout never shows, and the cost line can say no cost when a picture will be paid. | src/brand/campaignRun.ts:16-36, src/brand/campaign.ts:166, src/data/designTemplates.ts:57-58 |
| FT-BRAND_KIT-07 | Make a short campaign video | Partially implemented | IMPROVE | The video is made on the PC, but missing points give an empty coloured screen, and the finished video no longer shows on its item after the project is opened again. | src/brand/CampaignPanel.tsx:23-30, src/brand/campaign.ts:183-191, src/brand/campaignShort.json:30-36 |
| FT-BRAND_KIT-08 | Create, rename, delete and pick a kit | Fully implemented | IMPROVE | Works and is stored on disk, but a damaged list leads to loss of all kits. | src/workspaces/BrandKitWorkspace.tsx:82, src/workspaces/BrandKitWorkspace.tsx:86, electron/brand-kits.js:106 |
| FT-BRAND_KIT-09 | Logos in four corners with size, margin and see-through level | Fully implemented | IMPROVE | Files are copied into the kit; the number boxes change what is typed. | src/workspaces/BrandKitWorkspace.tsx:94, src/workspaces/BrandKitWorkspace.tsx:51 |
| FT-BRAND_KIT-10 | Opening and closing clips | Fully implemented | KEEP | Clips up to 2 GB are copied into the kit folder. | src/workspaces/BrandKitWorkspace.tsx:114, electron/brand-kits.js:150 |
| FT-BRAND_KIT-11 | Colours, fonts, caption look, voice, banned words, and reading them from a website | Fully implemented | KEEP | The panel saves on leaving a box and cleans the values; website reading was not run live. | src/brand/BrandIdentityPanel.tsx, src/services/brandIdentity.ts |
| FT-BRAND_KIT-12 | Campaign tab | Unable to verify | INVESTIGATE | The panel is outside my list; I only saw that it hands a design to the Design page. | src/brand/CampaignPanel.tsx, src/App.tsx:10455 |

## How data moves

- The logo and clip files come from a system file window and are copied to the app data folder under brand-kits. The list of kits is saved in kits.json there and is shared by all projects. The project saves only the id of its kit in the story bible. Campaigns are saved in project.json under moduleExtras.brandCampaigns. Pictures and videos of a campaign go to the Media Bin. The export reads the logos of the active kit.
- The page sends kits to the main process, which writes kits.json and copies files into a folder per kit in the user data folder. Projects store the id of the kit in use.

## Works well, keep

- The page never names a file path itself: files are chosen in a system window and saved paths outside the kit folder are dropped.
- Files are copied, so a kit still works after the original is moved.
- A paid campaign picture is kept in the Media Bin when a later step fails, so a new try does not pay again.
- Every item has a lock, and planning again asks first when made items would be replaced.
- The campaign picture is named and not copied into the project file, with a test that proves it.
- The page can never choose the file paths that are written; the main process does it
- kits.json is written to a new file first and then swapped
- Fast slider moves are saved in the right order

## In use

- Three tabs: Logos and clips, Colours and voice, Campaign.
- The campaign steps are clear: brief, check the plan, make. The cost is shown before the button is pressed.
- While items are being made, all other controls are locked and a Stop button shows.
- There is a clear empty state and each blocked item says why.
- The first screen explains what a kit is when none exist
- Three preview shapes show where the logo lands

## Overlaps

- **PROMO_TEMPLATES**: The short campaign video uses the promo engine with its own template Suggestion: Keep sharing the engine. Add the check for empty fields in the engine, so both pages get it. (src/brand/CampaignPanel.tsx:23-30, src/brand/campaignShort.json:1)
- **DESIGN**: Both build pictures from the same 18 templates Suggestion: Share one part as now, and make Design hold several designs, so a campaign design can be opened, changed and kept. (src/brand/campaign.ts:42-51, src/data/designTemplates.ts:120-155)

## Missing

- A second copy of kits.json that is used when the first one is damaged.
- Export and import of a kit, to move it to another PC.
- A light and a dark version of the same logo.
- A way to bring a design that was changed on the Design page back into the campaign.
- Showing which layouts use a picture before the user pays.
- Export and import of a kit to another PC
- Backup copy of kits.json

## Improvements, best first

- Clean the campaign text only when it is loaded, planned or made, not on every key press.
- Do not ask or pay for a picture when the chosen layout has no picture box.
- Keep the damaged kits.json and stop deleting files when the list could not be read.
- Save the media id of the campaign video, not only its file address.
- Let the number boxes keep the typed text and apply it on Enter or when the box is left.
- Stop saving after a failed read, keep a backup, and never clean up folders at that moment
- Let number boxes accept typing and check on leaving
- Copy big clips without blocking the app

## Tests

- Good tests for file safety, the kit list, plan reading, paying once, locked items and stop. Missing: typing in the campaign boxes, a damaged kits.json, a layout without a picture, numbers in Gujarati, Bengali, Tamil, Telugu and Urdu digits, a video with empty points, and any test of the page itself.
- brandKits.test.ts and electron/brand-kits.test.js cover cleaning and file rules. The case of a damaged kits.json followed by a save has no test that I saw by name.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0017 | P1 | The campaign text boxes remove the space you type, so words stick together | confirmed | src/brand/CampaignPanel.tsx:53 |
| F-0132 | P2 | A damaged brand kit list leads to the deletion of all old kits and logos | confirmed | electron/brand-kits.js:108 |
| F-0133 | P2 | The guard against invented numbers misses five of the offered languages and stops correct prices | confirmed | src/brand/campaign.ts:143 |
| F-0134 | P2 | A campaign video without three points has several seconds of empty coloured screen | one reader only | src/brand/campaign.ts:148 |
| F-0135 | P2 | The cost line can say No new pictures: no cost when a picture will be paid | confirmed | src/brand/campaign.ts:166 |
| F-0136 | P2 | A finished campaign video no longer shows on its item after the project is opened again | one reader only | src/brand/CampaignPanel.tsx:200 |
| F-0137 | P2 | The Offer layout pays for a picture that it never shows | confirmed | src/brand/campaignRun.ts:21 |
| F-0138 | P2 | Typing a logo size or opacity gives another number | confirmed | src/workspaces/BrandKitWorkspace.tsx:51 |
| F-0515 | P3 | Replacing a logo or clip deletes the old file before the new one is copied | one reader only | electron/brand-kits.js:148 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
