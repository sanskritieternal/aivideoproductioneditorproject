# EXPORT

## What it is for

The part I read: caption looks, their preview and burn-in, font handling, and how titles reach the exported file.

Before the FFmpeg export (and the agent review render), clips with effects are rendered into ProRes or PNG files inside the project folder.

Turn the timeline into finished video, still, image sequence or audio files with FFmpeg.

Turns the timeline into finished files: video, still, image sequence, sound and editor handoff files, in a Premiere-like or a DaVinci-like layout.

Read part: consent question and AI label for changed people.

MCP export settings, queue and export helpers.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-EXPORT-01 | Pick a caption look and see a sample | Fully implemented | KEEP | Looks are data shared by the sample and the ASS writer. | src/captionStyles/CaptionStylePicker.tsx, src/captionStyles/captionStyles.ts |
| FT-EXPORT-02 | Burn captions into the exported video, including Indian and right-to-left text | Fully implemented | KEEP | Fonts are bundled and line widths measured; not rendered by me. | src/captionStyles/assFilter.ts, src/captionStyles/captionStylesAss.ts, src/captionStyles/exportCaptions.ts, electron/caption-fonts.js, electron/caption-measure.js |
| FT-EXPORT-03 | Burn titles into the exported video | Partially implemented | IMPROVE | Words appear, but animation, transform, preview size and most fonts are lost. | electron/ffmpeg-handler.js:1204, electron/export-extras.js:303 |
| FT-EXPORT-04 | Export a timeline with effects on video clips | Partially implemented | IMPROVE | Works in the normal case, but can hang, use the low-resolution proxy, lose transparency and leaves large files behind. | src/fx/bake.ts:319-345, electron/fx-bake.js:84-111, src/workspaces/ExportWorkspace.tsx:445-467 |
| FT-EXPORT-05 | Export still images with effects (still or animated) | Fully implemented | IMPROVE | Works; an animated transparent picture loses its transparency. | src/fx/bake.ts:233-279 |
| FT-EXPORT-06 | Cancel the effect rendering during export | Partially implemented | IMPROVE | Cancel is checked only between frames, so it cannot free a frame call that is stuck. | src/fx/bake.ts:212, src/workspaces/ExportWorkspace.tsx:447-462 |
| FT-EXPORT-07 | Reuse the effect render for a second export job in the same run | Fully implemented | KEEP | The key covers clips, effects, keyframes, media and range; 6 tests passed. | src/fx/bakeKey.ts:33-41, src/workspaces/ExportWorkspace.tsx:438-467 |
| FT-EXPORT-08 | Render video, still, image sequence or audio-only from the Export page, with range, codec, size, bit depth and ProRes options | Fully implemented | IMPROVE | Traced screen to file; output is replaced without asking and non-Latin names are lost. | electron/ffmpeg-handler.js:1964, src/workspaces/ExportWorkspace.tsx:424, electron/main.js:969 |
| FT-EXPORT-09 | Hardware encoder choice with automatic CPU fallback and a note of which encoder ran | Fully implemented | KEEP | Fallback and notice are in the render path. | electron/hardware-encoders.js, electron/ffmpeg-handler.js:2095 |
| FT-EXPORT-10 | Burn-ins and extras: timecode, name, AI label, image overlay, brand logos, intro and outro, captions, loudness, auto-duck, corner mark | Fully implemented | KEEP | Settings are sent in the delivery block and used by the graph builder; not run live. | electron/export-extras.js, electron/export-autoduck.js, src/workspaces/export-pro/deliveryModel.ts:441 |
| FT-EXPORT-11 | Disk space check before rendering, read-back check after, Check delivery warnings, cancel | Fully implemented | KEEP | Warnings only, as the owner decided. | electron/export-guard.js, electron/still-check.js, electron/ffmpeg-handler.js:2062 |
| FT-EXPORT-12 | Old HQ render without a delivery block | Deprecated | REMOVE | Both callers of exportVideo send a delivery block, so this path is not reached from the app. | electron/ffmpeg-handler.js:2198 |
| FT-EXPORT-13 | Pick a preset or destination and set format, video, audio, metadata, effects and output folder | Fully implemented | KEEP | Settings reach the render payload (deliveryModel.ts buildRenderPayload). | src/workspaces/export-pro/PremiereExportView.tsx:125-229, DavinciDeliverView.tsx:81-130 |
| FT-EXPORT-14 | Queue, render, cancel, retry and remove export jobs | Partially implemented | IMPROVE | Works, but jobs are not tied to a project. | src/workspaces/export-pro/exportState.ts:113-193 |
| FT-EXPORT-15 | Set the range (all, In/Out, custom) and preview with a player | Fully implemented | KEEP | Range is resolved and sent with each job. | DavinciDeliverView.tsx:164-197, PremiereExportView.tsx:82-112 |
| FT-EXPORT-16 | Export editor and VFX handoff files (FCPXML, Premiere XML, OTIO, EDL, SRT, VTT, Nuke, Natron, manifests) | Partially implemented | IMPROVE | Session media, clip sound in XML and NTSC rates in OTIO are faults. | src/workspaces/export-pro/interchangeBuild.ts:23-79 |
| FT-EXPORT-17 | Quick browser recording (WebM, no sound) | Fully implemented | KEEP | The limit is stated in the code and layout. | src/workspaces/ExportWorkspace.tsx:338-393 |
| FT-EXPORT-18 | Burn in captions, timecode, name, logo, LUT, AI label; hide corner mark | Fully implemented | KEEP | All go into the render payload; one stale disabled row contradicts captions. | deliveryModel.ts:440-495, ExportFields.tsx:555-605 |
| FT-EXPORT-19 | Check delivery and preflight warnings, pacing numbers | Fully implemented | KEEP | Warn only, as the owner decided. | deliveryFindings.ts, preflight.ts, pacing.ts, ExportViewShared.tsx:112-130 |
| FT-EXPORT-20 | Assistant (MCP) tools for export settings, queue and interchange files | Fully implemented | KEEP | Uses the same store and builders and skips disabled clips. | src/mcp/modules/exportTools.ts, exportAiTools.ts:80-100 |
| FT-EXPORT-21 | Ask who is in the video before an AI change and write an AI label into the export comment | Unable to verify | KEEP | The pure rules are sound; callers were not traced. | src/services/aiChange.ts |
| FT-EXPORT-22 | Set export settings and destinations, queue and run renders, preflight | Unable to verify | IMPROVE | Renderer not traced; export_now and preflight disagree. | src/mcp/modules/exportTools.ts, exportAiTools.ts:130-180 |

## How data moves

- Text and subtitle clips from the project go to the render plan; the main process writes text or ASS files into a work folder and FFmpeg draws them over the picture.
- The project copy goes to bakeFxForExport. Raw frames go by IPC to electron/fx-bake.js, then to FFmpeg, and are written to <project>/renders/fx. The export reads those files instead of the originals. The saved project is not changed.
- Timeline clips, tracks, media and sound mix from the renderer go by IPC project:exportVideo to FFmpeg; files are written to <project>/exports or a chosen folder; progress, warnings, notices and findings come back to the queue.
- Timeline, media and sound mix come from App. Settings and queue live in localStorage (avpe.exportPage.v1). The FFmpeg render goes through project:exportVideo and writes to <project>/exports or the chosen folder. Interchange files go to <project>/exports/interchange.
- Answer is saved on the clip; a comment line without the person's name goes into the file.
- Tool > export store > renderer > files in the output folder.

## Works well, keep

- Caption text is escaped before it goes into the ASS file
- Work folder uses short file names, so odd user paths do not break filters
- Shaped text for Indian scripts has its own path
- The user's project is never modified by the bake.
- The intermediate is tagged BT.709 and a test checks the colours.
- Loading and seeking have timeouts.
- Local-only protocol list on FFmpeg inputs
- Disk space checked before a long render
- Finished file is read back before it is called saved
- Speed ramp muting is told to the user in the Inspector
- One store shared by both layouts and the assistant tools
- A new project resets range, name and folder
- Disabled clips are left out
- Interchange has a preflight that says what a format drops
- MP4 with PCM sound is safely switched to AAC in Electron
- Name stays out of the shared file
- Preflight refuses before queueing a job that would fail

## In use

- The queue shows the last 8 jobs in the Premiere layout
- Export is disabled with a reason when nothing can be rendered

## Overlaps

- **Preview compositor title drawing**: Titles are drawn by two separate pieces of code with different size and feature rules Suggestion: Share one rule set, because the difference causes the findings above (src/playback/compositor.ts:826, electron/export-extras.js:303)
- **Export step 9 of the project**: The owner decided both stay Suggestion: Keep apart. (decisions.md)

## Missing

- Titles in the export that match the preview
- Cleanup or reuse of old effect renders.
- A disk space check before rendering large ProRes files.
- Overwrite protection or automatic version numbers on output files
- A safe render-then-rename step
- A project label on queued jobs
- An overwrite warning before writing over an existing export
- 23.976, 29.97 and 59.94 in the still and sequence frame-rate list

## Improvements, best first

- One text renderer for preview and export
- Warn when a font or animation cannot be exported
- Fail the frame call when FFmpeg closes, and do not let short audio cut the picture.
- Render from the original file, not the proxy.
- Delete old effect renders after a successful export.
- Skip disabled clips and clips outside the range.
- Render to a temporary file and rename on success
- Keep Unicode letters in file names
- Number repeated names
- Remove the unused classic render path
- Tie queue jobs to the project
- Keep Unicode file names
- Collect session media before interchange export
- Write clip audio into Premiere XML
- Keep exact NTSC rates in OTIO and VFX files
- Use enabled clips everywhere

## Tests

- Many caption test files exist by name (fonts, glow, rounded, right-to-left, Devanagari, measuring). No test was opened or run.
- electron/fx-bake.test.js covers normal writing, wrong frame size and colour. No test covers a source with audio, FFmpeg dying, proxy media or transparency. bakeFxForExport itself has no end-to-end test that I saw.
- Many export tests cover settings, render graphs, effects parity, captions, ducking and the guard. I saw no test for non-Latin names or for an existing output file (searched export-settings.test.js and exportPro.test.ts for sanitizeStem and fileStem).
- Test files exist for the builders, the settings and the export-pro logic (judged by name only). The probes show NTSC OTIO, clip audio in xmeml and Unicode names are not guarded.
- Not checked.
- export and exportAi tests exist.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0028 | P1 | Title text is a different size in the preview than in the export | confirmed | electron/complex-text.js:35 |
| F-0029 | P1 | HQ export reads a value of 0 as 100: black-and-white clips export in colour and LUT 0% exports at full strength | confirmed | electron/ffmpeg-handler.js:73 |
| F-0030 | P1 | Title animation, moving, scaling, fading and auto contrast show in the preview but are missing from the exported video | confirmed | electron/ffmpeg-handler.js:1204 |
| F-0031 | P1 | A new export deletes the earlier file of the same name before it starts, without asking | confirmed | electron/ffmpeg-handler.js:2083 |
| F-0032 | P1 | Export with effects hangs forever when a clip's sound is shorter than its picture (or FFmpeg stops early) | confirmed | electron/fx-bake.js:84 |
| F-0033 | P1 | A clip with effects is exported from its low-resolution preview copy (proxy) | confirmed | src/fx/bake.ts:319 |
| F-0189 | P2 | Most title fonts the Inspector offers are exported as Arial | confirmed | electron/export-extras.js:274 |
| F-0190 | P2 | Export brightness does not match the preview | confirmed | electron/ffmpeg-handler.js:276 |
| F-0191 | P2 | Hue rotation of looks is practically lost in the export | confirmed | electron/ffmpeg-handler.js:281 |
| F-0192 | P2 | A shorter image sequence export leaves old frames from the earlier one in the folder | one reader only | electron/ffmpeg-handler.js:2083 |
| F-0193 | P2 | Transparent clips become opaque black in the export once an effect is added | confirmed | electron/fx-bake.js:84 |
| F-0194 | P2 | Disabled clips are still rendered with effects, and can make the export fail | partly right | src/fx/bake.ts:144 |
| F-0195 | P2 | Every effect export leaves large ProRes files in the project folder that are never deleted | confirmed | src/fx/bake.ts:185 |
| F-0196 | P2 | Green-screen keying and effects run in the opposite order in preview and export | confirmed | src/fx/bake.ts:319 |
| F-0197 | P2 | Premiere XML export leaves out the sound that belongs to video clips | one reader only | src/utils/xmemlExport.ts:96 |
| F-0198 | P2 | Export file names drop Hindi, Gujarati, Chinese and accented letters; such titles all export as export.mp4 | confirmed | src/workspaces/export-pro/deliveryModel.ts:411 |
| F-0199 | P2 | Pending export jobs from one project render the next project under the old name, range and folder | confirmed | src/workspaces/export-pro/exportState.ts:113 |
| F-0200 | P2 | FCPXML, OTIO, Premiere XML and VFX exports fail for media imported in the current session | one reader only | src/workspaces/ExportWorkspace.tsx:271 |
| F-0201 | P2 | XML exports from Review are always 1920x1080 at 30 frames and fail for a clip that is still in memory | confirmed | src/workspaces/project-hub/useProjectExports.ts:511 |
| F-0202 | P2 | 'XML for Premiere' writes a file that Premiere cannot open | confirmed | src/workspaces/project-hub/useProjectExports.ts:523 |
| F-0532 | P3 | export_ai_export_now is stopped by problems on clips that are switched off | one reader only | src/mcp/modules/exportAiTools.ts:142 |
| F-0533 | P3 | OTIO and VFX handoff files round 23.976, 29.97 and 59.94 to whole frame rates | confirmed | src/utils/openTimelineIOExport.ts:77 |
| F-0534 | P3 | Effects shows 'Burn in subtitles' as unavailable next to the working Captions option | confirmed | src/workspaces/export-pro/deliveryModel.ts:508 |
| F-0535 | P3 | The preflight list shows the German word 'weitere' | one reader only | src/workspaces/export-pro/ExportViewShared.tsx:116 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
