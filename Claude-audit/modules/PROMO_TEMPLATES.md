# PROMO_TEMPLATES

## What it is for

Motion graphics tab: turn a description, a product or a talking video into an animated film and export it.

Makes short promo videos from ready templates, with voice-over, music and captions, on this computer.

Make a short promo video (9:16 or 16:9) from a ready-made design: pick a template, fill in text, colours and pictures, optionally add voice, captions and music, preview it and export an MP4. The same drawing code is used for the preview, the export and the Motion graphics tab. I read the template engine, 13 of the 18 template files and the Hindi examples.

Ready-made promo films filled in by form. I read five of the template data files (Product Demo, Product Drop, Service Menu, Three Tips, What's New).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PROMO_TEMPLATES-01 | Start from a text, a product photo and facts, or a talking video; choose language, shape, length and look | Partially implemented | IMPROVE | Works, but clicking a source choice again throws away the transcript or photo. | src/motion/MotionStart.tsx:51, src/motion/motionApp.ts:67 |
| FT-PROMO_TEMPLATES-02 | Plan beats with a text model, edit, reorder and remove them, confirm figures and approve | Partially implemented | IMPROVE | Editing a beat drops hand-made layer changes for that scene. | src/motion/BeatList.tsx:47, src/motion/plan.ts:89 |
| FT-PROMO_TEMPLATES-03 | Edit layers, colours and text per scene, go back to the look, and undo | Fully implemented | KEEP | All changes go through one function that saves and records history. | src/motion/MotionEditor.tsx:89-135, src/motion/MotionWorkspace.tsx:55-68 |
| FT-PROMO_TEMPLATES-04 | Change a scene by describing the change | Partially implemented | IMPROVE | Adding the product picture to a non-picture scene is accepted but then blocks the export. | src/motion/MotionWorkspace.tsx:115-128, src/motion/film.ts:38-47 |
| FT-PROMO_TEMPLATES-05 | Compare looks and switch look | Fully implemented | KEEP | Warns before hand changes are redrawn. | src/motion/MotionWorkspace.tsx:131-137, src/motion/MotionWorkspace.tsx:184-189 |
| FT-PROMO_TEMPLATES-06 | Draw scene pictures and record the voice | Fully implemented | KEEP | Results are saved with the film; picture calls pass the spending limit. | src/motion/motionApp.ts:82-114, src/services/plainPicture.ts:35 |
| FT-PROMO_TEMPLATES-07 | Make the MP4 and add it to the Media Bin or timeline | Fully implemented | KEEP | Exported through the promo renderer and handed to the project. | src/motion/motionApp.ts:131, src/motion/MotionWorkspace.tsx:139, src/motion/MotionWorkspace.tsx:174 |
| FT-PROMO_TEMPLATES-08 | Keep several films, reopen and delete them | Fully implemented | KEEP | IndexedDB with the disk copy; delete asks first. | src/motion/motionApp.ts:22-25, src/motion/MotionWorkspace.tsx:179 |
| FT-PROMO_TEMPLATES-09 | Browse, search and favourite templates | Fully implemented | KEEP | Preferences are saved locally. | src/promo/PromoWorkspace.tsx:96, :194 |
| FT-PROMO_TEMPLATES-10 | Fill in words, colours and own pictures, with a contrast warning and playback | Partially implemented | IMPROVE | Works, but nothing is kept after leaving the page. | src/promo/PromoWorkspace.tsx:97, :111-136 |
| FT-PROMO_TEMPLATES-11 | Add a voice-over, music and captions | Fully implemented | KEEP | An outdated recording is not used. | src/promo/PromoWorkspace.tsx:138-157, :222 |
| FT-PROMO_TEMPLATES-12 | Export the video and add it to the project | Fully implemented | KEEP | Local render with progress and cancel. | src/promo/PromoWorkspace.tsx:159-186, electron/promo-ipc.js:75 |
| FT-PROMO_TEMPLATES-13 | Motion graphics tab | Unable to verify | INVESTIGATE | MotionWorkspace is not in this reading list. | src/promo/PromoWorkspace.tsx:194 |
| FT-PROMO_TEMPLATES-14 | Browse templates, filter by category, star favourites, see recently used ones, hover to play a card | Fully implemented | KEEP | Favourites and recent are saved in browser storage under promo_prefs_v1 and bad data is handled. | src/promo/promoGallery.ts:35-85, src/promo/PromoGalleryView.tsx, src/promo/PromoWorkspace.tsx:92-96 |
| FT-PROMO_TEMPLATES-15 | Fill in a template's text, price, colour and picture fields | Partially implemented | IMPROVE | It works, but nothing is saved, so the whole form is lost on leaving the page or picking another template. | src/promo/PromoWorkspace.tsx:80-81,97,121-129; src/promo/promoLoader.ts:28 |
| FT-PROMO_TEMPLATES-16 | Live preview with play, pause and a time slider | Fully implemented | IMPROVE | Uses the export's drawing code, but it is only 270 px wide (270x152 for a wide template) and does not warn when text overflows. | src/promo/PromoWorkspace.tsx:32-42,108-119; src/promo/promoRender.ts:251-283 |
| FT-PROMO_TEMPLATES-17 | Automatic check that text can be read on its background | Fully implemented | KEEP | Shown on the page, disables the button, and checked again in the main process. | src/promo/promoContrast.ts:38-56; electron/promo-render.js:55-63 |
| FT-PROMO_TEMPLATES-18 | Voice-over with language and voice choice, burned-in caption look, music bed with level | Fully implemented | IMPROVE | Traced to the MP4, but an unrecorded script is left out of the video without any notice. | src/promo/PromoSoundPanel.tsx; src/promo/PromoWorkspace.tsx:131-183; electron/promo-ipc.js:42-85 |
| FT-PROMO_TEMPLATES-19 | Make the video (MP4), with progress and cancel, then add it to the project | Fully implemented | IMPROVE | The output is written beside the target and renamed when whole; the job is cancelled if the user leaves the page. | electron/promo-ipc.js:87-134; electron/promo-render.js:68-110; src/promo/PromoWorkspace.tsx:185-190 |
| FT-PROMO_TEMPLATES-20 | Hindi text in preview and export with a bundled font | Fully implemented | KEEP | The same font file is loaded in the page and registered with the export canvas. | src/promo/promoFonts.ts; electron/promo-fonts.js; src/promo/promoRender.ts:82,142-145 |
| FT-PROMO_TEMPLATES-21 | Eighteen starter templates checked when the app starts; a wrong file is left out and reported | Fully implemented | EXPAND | Solid validation with plain error places; only 9:16 and 16:9 shapes exist. | src/promo/promoTemplates.ts:1-12; src/promo/promoSchema.ts:189-266 |
| FT-PROMO_TEMPLATES-22 | Product Demo (16:9, 36 s): problem, product, three features with screenshots, a number, a call to action | Fully implemented | IMPROVE | Valid data; sample claims can be exported unchanged. | src/promo/templates/product-demo.json |
| FT-PROMO_TEMPLATES-23 | Product Drop (9:16, 15 s): photo, price, three benefits, quote, shop button | Fully implemented | IMPROVE | Sample customer quote is prefilled. | src/promo/templates/product-drop.json |
| FT-PROMO_TEMPLATES-24 | Service Menu (9:16, 24 s): four priced services, three booking steps, contact | Fully implemented | KEEP | Fixed count of four services and three steps, clearly labelled. | src/promo/templates/service-menu.json |
| FT-PROMO_TEMPLATES-25 | Three Tips (9:16, 20 s): hook, three tips, follow reminder | Fully implemented | KEEP | All words are fields. | src/promo/templates/three-tips.json |
| FT-PROMO_TEMPLATES-26 | What's New (16:9, 16 s): version, phone screen, three changes, update button | Fully implemented | KEEP | All words are fields. | src/promo/templates/whats-new.json |

## How data moves

- Text, photo or video comes from the start screen. A video's sound is cut by the desktop bridge and transcribed by the chosen provider. The text model returns beats. Films, pictures and voice are saved as data URLs in IndexedDB 'ai-video-motion' with a disk copy. Export sends a template, pictures and sound to promo:render, which writes the MP4 where the user chooses.
- Field values, picture bytes and audio bytes go to the main process, which draws frames and writes an MP4 where the user chooses. The file can be added to the Media Bin. Only gallery preferences are saved.
- Template JSON files are loaded and validated at start. The user's text, colours, pictures (bytes), voice clips and music live only in page state. Make the video sends them over IPC (promo:render) to the main process, which validates again, asks where to save, draws frames and pipes them to ffmpeg. The MP4 path can be added to the project media pool. Only favourites and recent templates are remembered.
- JSON files are loaded and checked at start (promoTemplates.ts), filled by the Promo page, drawn by promoRender and exported through the desktop bridge. Field values are not saved with the project.

## Works well, keep

- Beats are approved before pictures and voice are made.
- Figures not found in the source are flagged.
- Undo keeps pictures and voices that were paid for.
- Model replies are checked before they reach a scene.
- Preview and export use the same drawing
- Bad pictures and Hindi text are handled and have tests by name
- No paid service is needed
- One renderer for preview and export.
- Pictures are structurally checked before decoding, and a phone photo's EXIF rotation is honoured in the export (checked with the real decoder).
- A failed or cancelled render does not replace an existing good file.
- Template mistakes are reported with their exact place and do not break the other templates.
- Templates are plain data with a validator that names each mistake
- Every visible word is a field, so other languages can replace it

## In use

- Start screen, then beat list, then editor. Busy text is shown for long steps; export and drawing can be stopped.
- Film saves 0.5 s after the last change and when the page is left.
- Export is disabled while there is a contrast problem
- Gallery, Use template, fill the form, optional sound panel (closed by default), preview, Make the video, save dialog, Add to the project.
- Waiting: a percentage on the button with Cancel. Errors show in a red box; contrast problems show in a warning box.
- The voice list needs the desktop app; a note explains if it cannot be fetched.

## Overlaps

- **Promo Templates gallery, Reel Maker, Explainer Videos**: All turn a description into voiced short video. Suggestion: Keep apart as screens; they already share voice source and promo renderer. (src/promo/PromoWorkspace.tsx:145, src/motion/motionApp.ts:110)
- **EXPLAINER_VIDEOS / Reel Maker**: Voice-over, captions and music mixing are shared with Reel Maker; the Motion graphics tab reuses the promo renderer and schema. Suggestion: Keep apart as pages; the shared engine is already the right design. (electron/promo-render.js:20-23; src/motion/film.ts:2-4)
- **BRAND_KIT**: Each template asks for brand and dark colours and a logo again. Suggestion: Share one part: prefill from the Brand Kit. (src/promo/templates/*.json fields; src/promo/PromoWorkspace.tsx imports)

## Missing

- Undo history that survives leaving the page
- A switch to keep the background of an own picture (it is always cut away when plain)
- Stop button for planning
- A way to change the language after the film is started
- Saving a promo to edit later
- The same promo in several shapes at once was not seen
- Saving a filled promo and reopening it later.
- A warning for empty picture boxes, untouched example text and text that does not fit.
- Filling colours and logo from the Brand Kit (PromoWorkspace does not read it).
- 1:1 and 4:5 shapes for social feeds.
- Add to timeline from the template view (only Add to the project).
- Exporting the same content to the other shape without retyping.
- Optional items (a fourth tip or fewer services) cannot be added or removed
- Square 1:1 shape
- A warning for sample text or empty pictures at export

## Improvements, best first

- Keep scene.layers when only the spoken words change, or ask before dropping them.
- Clear the transcript or photo only when the source type really changes.
- Build the image fields from the {{...}} names used in the layers, not only from the scene's own picture.
- Keep drafts per template
- Keep each template's filled form (text, colours, picture files, voice, music) saved, and restore it when the user returns.
- Before export, list in one confirmation: empty pictures, fields still holding example text, text that overflows, and a script that was not recorded.
- Shrink long text to fit its box, using the existing layoutText measurement.
- Keep the export running when the user leaves the page and show its progress.
- Make the preview larger, especially for wide templates.
- Warn about unchanged sample text and missing pictures before export
- Keep what was typed when switching templates

## Tests

- motion.test.ts covers scene building, voice length, picture per look, plan reading, figure check, talk timing, change by words, cut-out and damaged saves. No test for beat edits after hand changes or for the start screen.
- Template, schema, motion, contrast, captions, gallery, Hindi and IPC tests exist (names only). No page-state test was seen.
- Good unit and export tests for the renderer, schema, contrast, gallery functions, fonts, Hindi, sound and the IPC bridge. I found no tests for the page itself (PromoWorkspace, PromoGalleryView, PromoSoundPanel), so state loss and the export-time notices are not covered. Text-fit is tested only with the shipped example text.
- promoTemplates.test.ts checks all 18 templates for validity, contrast with sample text, field use, drawable symbols and a drawn frame. It does not check that long real text fits its box.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0294 | P2 | Editing a beat silently removes the hand changes of that scene | confirmed | src/motion/BeatList.tsx:47 |
| F-0295 | P2 | Clicking a 'Make it from' choice again discards the transcribed video or product photo | confirmed | src/motion/MotionStart.tsx:51 |
| F-0296 | P2 | Text that is too long runs over other text or off the picture, with no warning | confirmed | src/promo/promoRender.ts:146 |
| F-0297 | P2 | A filled promo is lost when you leave the page or pick another template | confirmed | src/promo/PromoWorkspace.tsx:97 |
| F-0298 | P2 | Promo templates export their example claims and grey picture boxes without any warning | one reader only | src/promo/PromoWorkspace.tsx:97 |
| F-0299 | P2 | Leaving the page while the video is being made cancels the export | confirmed | src/promo/PromoWorkspace.tsx:108 |
| F-0300 | P2 | A written voice-over that was not recorded is silently left out of the video | confirmed | src/promo/PromoWorkspace.tsx:170 |
| F-0588 | P3 | 'Change by words' can add the product picture to a scene where it cannot be exported | partly right | src/motion/film.ts:46 |
| F-0589 | P3 | The invented-figure check misses numbers written in Bengali, Tamil, Telugu or Urdu digits | one reader only | src/motion/plan.ts:86 |
| F-0590 | P3 | Example text and empty picture boxes go into the final video without a warning | partly right | src/promo/promoLoader.ts:28 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
