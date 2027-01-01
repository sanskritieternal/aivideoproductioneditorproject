# EDIT

## What it is for

My files here are only the Lookbook panel and the docked Media Bin on the Edit page.

In this reading list: the Look Agent window that changes one picture by words (edit, inpaint, style, relight, analyse).

Draw the Program monitor and keep rendered sections of the timeline ready for smooth playback.

The main editing page: timeline, preview, inspector, effects, titles and subtitles, Auto Cut, edit agent, render cache, and clip tools. I read only the parts listed in my files.

Timeline editing page: source and program monitors, library panels, two layouts (pro docked workspaces and Classic), and clip tools that open their own windows.

The pro layout of the Edit page: dockable panels, effect controls with keyframes, effects browser, tools, meters and mixer, markers, history, playback options and MCP commands (only the edit-pro files were read in full).

Only the point tracker files on this list: 'Follow a point', which makes a title or sticker follow a spot in the video under it.

Helper for the older CSS video looks on a clip (layers with intensity).

MCP control of the editing tools: AutoCut, edit agent, cut and trim, effect controls, multicam, moment edit, pacing.

Timeline, playback and transcript editing tools.

Timeline handlers in App.tsx used by the Edit pages (only the App.tsx side was read in full).

Catalogue of effects, effect stack presets and transitions (only the lists were read).

My part: local Auto Cut, timecode and frame rates, speed ramps, clip length checks and undo history.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-EDIT-01 | Look at the project's characters, places, products and props beside the timeline and edit or animate one | Fully implemented | KEEP | It reads the project's reference pictures, groups them by kind and opens the picture or video tools for one. | src/components/LookbookPanel.tsx:23-46, src/workspaces/EditWorkspace.tsx:37 |
| FT-EDIT-02 | Change a picture by words | Fully implemented | KEEP | Works through Gemini or Replicate and gives the result to the page that opened it. | src/components/ImageEditorModal.tsx:124, src/services/geminiService.ts:1209 |
| FT-EDIT-03 | Change only one part (Inpaint) | UI only | REPLACE | There is no brush and no mask; the word Inpaint only changes the text that is sent. | src/components/ImageEditorModal.tsx:124, src/services/lookAgentService.ts |
| FT-EDIT-04 | Relight in the window | Partially implemented | IMPROVE | The shape of the picture is not passed on, so Gemini is asked for 16:9. | src/components/ImageEditorModal.tsx:132, src/services/lookAgentService.ts |
| FT-EDIT-05 | Get a style from a reference picture | Fully implemented | IMPROVE | It works, but the reference is also sent with the other tools after a switch. | src/components/ImageEditorModal.tsx:124 |
| FT-EDIT-06 | Play the timeline with transforms, keyframes, colour, LUT, keying, text and transitions | Partially implemented | IMPROVE | Constant-speed video and shared media elements do not play correctly. | src/playback/compositor.ts:465-520, :940-1060 |
| FT-EDIT-07 | Render heavy or selected sections to a cache, cancel, clear and set a size limit | Fully implemented | IMPROVE | Works, but outdated files are removed at once against the owner's choice. | src/playback/useRenderCache.ts:75-110, src/playback/renderCacheController.ts |
| FT-EDIT-08 | Use proxy files and watch dropped frames | Fully implemented | KEEP | Small self-contained parts with tests. | src/playback/proxyControls.ts, src/playback/frameMeter.ts |
| FT-EDIT-09 | Arrange clips on the timeline: move, trim, split, ripple and roll style drags, snapping, context menu | Partially implemented | IMPROVE | The main actions are wired to saved clips, but stills and titles cannot be lengthened. | src/components/Timeline.tsx:285, src/components/Timeline.tsx:863 |
| FT-EDIT-10 | Play and scrub the sequence with transport bar and Program preview | Fully implemented | KEEP | The preview draws the saved clips through one compositor. | src/components/PreviewPlayer.tsx:302, src/components/EditTransportBar.tsx |
| FT-EDIT-11 | Change clip settings: opacity, position, scale, volume, speed, blend, transitions, colour and chroma key, keyframes, text | Partially implemented | IMPROVE | Speed does not retime the clip and zero keyframe values are replaced. | src/components/InspectorPanel.tsx:369, src/components/InspectorPanel.tsx:423 |
| FT-EDIT-12 | Add effects and transitions from the Effects panel | Fully implemented | KEEP | Choices are stored on the clip; export support of each single effect was not checked. | src/components/EffectsPanel.tsx, src/App.tsx:applyCssEffectToClip |
| FT-EDIT-13 | Create titles from presets, apply motion and plates, make subtitles from speech and edit, split or merge lines | Partially implemented | IMPROVE | Works in the preview but motion and size do not match the export. | src/components/TitlesPanel.tsx, src/App.tsx:5290 |
| FT-EDIT-14 | Auto Cut: AI or Quick cut analysis of a clip, the timeline or the media pool, then apply | Broken | REFACTOR | Three of the apply actions give wrong results; only the media pool rough cut sets the source range correctly. | src/workspaces/EditWorkspace.tsx:312, src/components/AutoCutPanel.tsx:784, src/components/AutoCutPanel.tsx:881 |
| FT-EDIT-15 | Edit agent: ask for a plan, preview each operation, apply chosen ones, revert the batch | Fully implemented | KEEP | Plans are simulated first and a project snapshot is taken before applying. | src/components/EditorAgentPanel.tsx, src/App.tsx:6354, src/App.tsx:6358 |
| FT-EDIT-16 | Render cache for heavy sections | Fully implemented | KEEP | Sections are rendered by the export code, keyed by content and size limited; not run live. | electron/playback-cache.js, electron/playback-render.js, src/workspaces/EditWorkspace.tsx:1798 |
| FT-EDIT-17 | Stabilise a clip | Unable to verify | INVESTIGATE | Backend looks sound; callers I saw are Project work phases and I did not trace the screen. | electron/stabilize-video.js, src/services/stabilizeClip.ts:15 |
| FT-EDIT-18 | Edit a moment inside a clip, cut pieces of video, remake a proxy, speed ramp | Unable to verify | KEEP | Main-process code was read and looks careful; the screens are outside my list. | electron/moment-edit.js, electron/cut-video.js, electron/proxy-remake.js, electron/speed-ramp.js, src/components/useClipTools.tsx:4 |
| FT-EDIT-19 | Page shell for the Post pages: arrow keys, full screen, switching pages | Unable to verify | KEEP | Code read, but the shortcut numbers shown were not traced. | src/components/EditorPageShell.tsx, src/components/PostPageBar.tsx |
| FT-EDIT-20 | Source monitor: load media or a library asset, mark in and out, Insert or Overwrite | Fully implemented | KEEP | Traced to onThreePointEdit and onImportLibraryAsset. | src/workspaces/EditWorkspace.tsx:951-982, 2047-2134 |
| FT-EDIT-21 | Program monitor with guides, aspect mask, safe margins, full screen, zoom and preview resolution | Fully implemented | IMPROVE | The sequence shape is not saved and always starts at 16:9. | src/workspaces/EditWorkspace.tsx:758, 2137-2427 |
| FT-EDIT-22 | Markers, lift and extract, J K L shuttle, keyboard shortcut sheet (pro layout) | Fully implemented | KEEP | Markers are handed to the app to save; lift and extract update clips as one change. | src/workspaces/EditWorkspace.tsx:1508-1646, 1840-1889 |
| FT-EDIT-23 | Proxies (make, remake, stop) and render cache for smooth playback | Fully implemented | KEEP | Old proxy files are removed only when no item reads them. | src/workspaces/EditWorkspace.tsx:1896-2015 |
| FT-EDIT-24 | Auto Cut: split one clip into the chosen segments (AI or local silence, scene, filler detection) | Broken | REFACTOR | Only the first segment is applied. | src/workspaces/EditWorkspace.tsx:312-318, src/components/AutoCutPanel.tsx:432-450, 726-747 |
| FT-EDIT-25 | Auto Cut: append chosen segments from the whole timeline | Broken | REFACTOR | The chosen start time is put in the file address and the clips have no sourceIn, so they play from the start of the file. | src/components/AutoCutPanel.tsx:784-806 |
| FT-EDIT-26 | Auto Cut: build a rough cut from the media pool | Fully implemented | KEEP | Clips carry sourceIn and sourceOut. | src/components/AutoCutPanel.tsx:833-873 |
| FT-EDIT-27 | Editor Agent: make an edit plan, preview it, apply chosen changes, undo | Fully implemented | KEEP | Suggestions are checked against real clips and locked tracks; without a key a local rule-based plan is made. | src/services/editorAgentService.ts:478-598, src/App.tsx:6078-6360 |
| FT-EDIT-28 | Edit by words (remove words, filler words, pauses) | Fully implemented | KEEP | One apply makes one new clip list; the paid hearing step checks the spending limit. Only reachable in the pro layout. | src/transcriptEdit/TranscriptEditDialog.tsx, src/transcriptEdit/cutPlan.ts:174-236, src/components/useClipTools.tsx:52-57 |
| FT-EDIT-29 | Edit a moment (AI change to part of a clip) | Fully implemented | IMPROVE | Keeps the paid result even if fitting fails, but ignores the spending limit. | src/momentEdit/momentRun.ts:58-100, src/components/useClipTools.tsx:33-44 |
| FT-EDIT-30 | Multicam: line up by sound, switch cameras, place on the timeline | Fully implemented | KEEP | Runs locally; writes ordinary clips. | src/multicam/MulticamDialog.tsx, src/multicam/multicamRun.ts:75-98 |
| FT-EDIT-31 | Make a title or picture follow a point | Fully implemented | KEEP | Writes keyframes on the follower clip. | src/components/TrackPointDialog.tsx, src/components/InspectorPanel.tsx:904 |
| FT-EDIT-32 | Transitions panel: search, filter, preview, apply at end of clip | Fully implemented | KEEP | Calls onApplyTransition. | src/components/TransitionsPanel.tsx:108-219 |
| FT-EDIT-33 | Match a timeline gap with a clip | Partially implemented | IMPROVE | The score threshold is so low that almost any unused picture or video passes. | src/workspaces/EditWorkspace.tsx:1155-1283 |
| FT-EDIT-34 | Panel layouts: resize, collapse, focus, save and delete named layouts | Fully implemented | KEEP | Saved in browser storage on this PC. | src/workspaces/EditWorkspace.tsx:806-839 |
| FT-EDIT-35 | Assemble a rough cut from scenes (clip, narration, subtitles, music) | Fully implemented | KEEP | Used by the Narrator panel, ScriptFlow, the autonomous finish and an MCP tool; adds after existing clips. | src/services/roughCut.ts:108-317 |
| FT-EDIT-36 | Replace clips of an earlier Export to Timeline | Fully implemented | KEEP | Asks first and says trims and effects are lost. | src/services/roughCutReplace.ts:40-100, src/App.tsx:9825-9843 |
| FT-EDIT-37 | See OpenEXR pictures and use their layers | Fully implemented | KEEP | Read from the original file with a small cache; some errors are in German. | src/media/exr/exrLoader.ts:135-170, src/media/exr/useExr.ts |
| FT-EDIT-38 | Arrange panels (drag tabs, resize, maximise, close, window menu, reset layout) | Fully implemented | KEEP | Layout is saved in localStorage. | src/workspaces/edit-pro/ProDock.tsx:257, src/workspaces/edit-pro/proLayout.ts:1 |
| FT-EDIT-39 | Change position, scale, rotation, opacity, blend, volume and effects with keyframes and a keyframe lane | Partially implemented | IMPROVE | Saved to the clip, but splitting a clip changes the animation and one note about export is wrong. | src/workspaces/edit-pro/ProPanels.tsx:285, src/workspaces/edit-pro/KeyframeLane.tsx:92 |
| FT-EDIT-40 | Search effects and apply or drag them onto clips | Fully implemented | KEEP | Calls the app's apply handlers. | src/workspaces/edit-pro/ProPanels.tsx:508 |
| FT-EDIT-41 | Pick editing tools from a tool strip | Partially implemented | KEEP | The pen tool is shown as not available yet. | src/workspaces/edit-pro/ProPanels.tsx:708 |
| FT-EDIT-42 | Meters and track mixer with mute, solo and clip fader | Partially implemented | IMPROVE | Levels are estimates, and fader and meter ignore volume keyframes. | src/workspaces/edit-pro/ProPanels.tsx:772-889, src/workspaces/edit-pro/audioLevels.ts:58 |
| FT-EDIT-43 | Sequence markers with name, colour, comment and length | Partially implemented | IMPROVE | Saved with the project, but not undoable and not cleared when the project closes. | src/workspaces/edit-pro/SequenceMarkersPanel.tsx:40, src/workspaces/edit-pro/markers.ts:129 |
| FT-EDIT-44 | Old read-only markers panel | Deprecated | REMOVE | No caller found; it says markers are not supported, which is no longer true. | src/workspaces/edit-pro/ProPanels.tsx:896 |
| FT-EDIT-45 | History and Info panels | Fully implemented | KEEP | History is a session log for viewing, with undo and redo. | src/workspaces/edit-pro/ProPanels.tsx:967-1019, src/workspaces/edit-pro/historyLog.ts:1 |
| FT-EDIT-46 | Lift, extract, insert, overwrite, linked split, ripple delete, enable/disable, find gaps, shortcuts | Partially implemented | IMPROVE | Wired, with the split and marker faults above. | src/workspaces/edit-pro/editOps.ts:288, src/workspaces/edit-pro/editShortcuts.ts:1, src/workspaces/edit-pro/timelineGaps.ts:1, src/workspaces/edit-pro/clipEnable.ts:1 |
| FT-EDIT-47 | Playback resolution, render cache and proxies menu, typed timecode, mode bar, full-screen key | Fully implemented | KEEP | Traced by reading to their handlers; not run in the app. | src/workspaces/edit-pro/PlaybackMenu.tsx:25, src/workspaces/edit-pro/TimecodeField.tsx:26, src/workspaces/edit-pro/ModeBar.tsx:24, src/workspaces/edit-pro/fullscreenShortcut.ts:1 |
| FT-EDIT-48 | Assistant/MCP drives auto-cut and classic edit actions | Fully implemented | KEEP | Registered live commands call the same handlers as the screen; the edit plan command uses a paid AI call. | src/workspaces/edit-pro/useAutoCutLiveCommands.ts:36, src/workspaces/edit-pro/useEditLegacyLiveCommands.ts:56 |
| FT-EDIT-49 | Click a point, track it and write position keyframes onto the selected clip | Fully implemented | IMPROVE | Traced from button to clip keyframes; speed ramps and the 24 s limit are not handled. | src/components/InspectorPanel.tsx:676-914, src/components/TrackPointDialog.tsx, src/utils/trackToKeyframes.ts |
| FT-EDIT-50 | Stack named looks on a clip with an intensity each | Fully implemented | KEEP | Read and written through one normaliser. Export parity of the CSS filters was not checked here. | src/utils/effects.ts:9-50, src/components/InspectorPanel.tsx:397, src/components/InspectorPanel.tsx:572 |
| FT-EDIT-51 | AutoCut analysis, local silence/scene/filler detection, select and apply | Fully implemented | IMPROVE | Filler path misses confirm. | src/mcp/modules/editPanelsTools.ts:225-249 |
| FT-EDIT-52 | Edit agent plan, preview, apply, undo, review; match a timeline gap | Fully implemented | KEEP | Planning is marked paid; gap match is local. | src/workspaces/edit-pro/useEditLegacyLiveCommands.ts:203-240 |
| FT-EDIT-53 | Cut, trim and timeline operations; effect controls and keyframes; multicam; moment edit; pacing | Unable to verify | KEEP | Tool layer read; page or engine code behind it not traced. | src/mcp/modules/cutTools.ts, effectControlsTools.ts, multicamTools.ts, momentEditTools.ts, pacingTools.ts |
| FT-EDIT-54 | List, move, trim, lift, extract, enable and jump between clips; set markers and playhead | Partially implemented | IMPROVE | Writes reach the saved Timeline; lock handling is uneven. | src/mcp/modules/timelineTools.ts:98-113, :340-370 |
| FT-EDIT-55 | Listen to a transcript, find filler words and cut them | Unable to verify | KEEP | Tool code read; the cut engine was not traced. | src/mcp/modules/transcriptEditTools.ts:53-80 |
| FT-EDIT-56 | Render cache and proxy controls | Unable to verify | KEEP | Forwards to the page handler. | src/mcp/modules/playbackTools.ts:42-105 |
| FT-EDIT-57 | Cut, delete, ripple and drop clips | Unable to verify | KEEP | Handlers are present but were not traced through every timeline control. | src/App.tsx:5920-5980 |
| FT-EDIT-58 | Make subtitles from a clip | Partially implemented | IMPROVE | Works, but overwrites timeline edits made while it is transcribing. | src/App.tsx:5208-5285 |
| FT-EDIT-59 | Fill a timeline gap with a generated clip (Gap fill assistant) | Disconnected | INVESTIGATE | App builds onSmartFill but no Timeline is given it, so the button never shows. | src/App.tsx:9747, src/components/Timeline.tsx:1488, src/workspaces/EditWorkspace.tsx:2438 |
| FT-EDIT-60 | Use a Lookbook reference to edit it or make a video from the Edit page | UI only | IMPROVE | Both handlers are empty functions. | src/App.tsx:10152-10153, src/workspaces/EditWorkspace.tsx:242 |
| FT-EDIT-61 | Choose an effect, an effect stack preset or one of 14 transitions | Unable to verify | KEEP | The lists reach the Effects panel; preview and export of each item were not traced by this reader. | src/constants.tsx:3-440, src/components/EffectsPanel.tsx:168, src/App.tsx:6008 |
| FT-EDIT-62 | Remove silence or split at scene changes on this computer | Fully implemented | KEEP | Result is shown and then applied to the selected clip. | src/utils/autoCutLocal.ts:136, src/components/AutoCutPanel.tsx:397 |
| FT-EDIT-63 | Remove filler words and long pauses | Partially implemented | IMPROVE | Only the first 10 minutes are transcribed. | src/utils/autoCutLocal.ts:382 |
| FT-EDIT-64 | Project frame rate and drop-frame timecode | Unable to verify | KEEP | The maths reads correctly; screen wiring not traced. | src/utils/frameRate.ts:19, src/utils/timecode.ts:20 |
| FT-EDIT-65 | Speed ramp on a clip | Unable to verify | KEEP | Calculation read; Inspector and export not traced. | src/utils/speedRampClip.ts:35 |

## How data moves

- Reads the reference pictures of the project. It saves nothing itself; the two buttons open other tools.
- In: one picture and words, sometimes a reference picture. Out: a new picture, given back to the page that opened the window.
- Timeline clips, tracks and media are drawn to a canvas; rendered sections are sent as JPEG frames to the main process and stored as H.264 files named by a content key.
- Imported or generated media become media items; clips refer to them with start, end, sourceIn, sourceOut, speed, effects and text. Changes go through App.tsx setTimelineClips with undo history and are saved in the project. The preview reads the same clips; export and render cache send them to FFmpeg in the main process.
- Clips, tracks, media and markers come in as props from App and go back through App setters, which save them in the project. Layouts, panel sizes and preview settings are kept in browser storage. Clip tools send sound to the chosen transcription service and video parts to fal; results become new media items.
- Clips, tracks, media and waveforms come from App. Panel changes go to updateClip or updateBatchClips (project undo history and file). Markers go to App state and the project's sequenceMarkers field. Layout and playback preferences stay in localStorage.
- Frames are read from the source video in the renderer at 10 per second, tracked by template matching, turned into x and y keyframes and saved on the follower clip.
- clip.effects and the legacy clip.effect field on the project.
- Tool > live command or project actions > timeline in project state.
- App Timeline state in, new clips, tracks and markers out, saved with the project.
- Clips and tracks live in App state, are changed by these handlers, and are saved with the project.
- Static lists in code; a chosen item is stored on the timeline clip.
- Clip audio and frames are analysed in the window; filler removal sends up to 10 minutes of audio to the transcription provider; results split timeline clips.

## Works well, keep

- Search covers name, text and kind.
- Groups keep a fixed order.
- One window used from several pages and by agent tools
- Golden test on drawing
- Content-keyed cache with part file then commit
- Frame-accurate paused seeking
- One compositor draws the preview
- Edit agent plans are previewed and can be reverted
- Render cache is keyed by content and limited in size
- Main-process media tools check project paths and can be cancelled
- Edit by words handles linked sound, captions, locked tracks and overlaps, and is one change
- Edit a moment never throws away a paid result
- Multicam and proxies work on this computer without cost
- Edit plans from the AI are checked before they are applied
- Timecode, markers, linked selection, lift/extract and layout logic are pure and tested.
- Edit-page keys are captured first so they do not also trigger the classic app keys.
- Says how many frames were followed and where the point was lost.
- Keeps the clip's other keyframes.
- Old single-effect projects are converted on read.
- Undo tied to the agent's own apply
- Ripple delete respects locked tracks.
- Frame rate and timecode are read from the project.
- Linked audio and video are deleted together
- Most timeline changes can be undone
- Every transition type has one catalogue entry with a default length.
- Silence and scene detection need no paid service
- Frame-rate model covers 23.976 to 60 with drop-frame
- Undo history is limited to 100 steps

## In use

- Double click opens the picture for editing; there is also a button for it.
- Does not close with Escape
- A job that ends after Cancel closes the window that is open at that time
- Auto Cut result buttons promise a number of clips that the split path does not create
- Title preset tiles are clickable divs, so keyboard use of the tile itself is limited
- The pro 'editing' layout is the default; Classic is selectable
- Clip tools are on the right-click menu of a clip
- Long jobs (Edit a moment) continue after the dialog closes; if the user leaves the Edit page, the result goes only to the Media Bin
- Empty states are written for both monitors
- Invalid timecode shows red and then closes.
- Lift and extract show a message if no In/Out or no media in range.

## Overlaps

- **SYS_COST**: Some paid Edit tools check the spending limit and others do not Suggestion: Share one paid-job wrapper that checks and records. (src/transcriptEdit/hearApp.ts:19-25, src/momentEdit/momentRun.ts:77)
- **SYS_AUTONOMOUS**: applyRoughCut is used by the Edit page tools, ScriptFlow, the autonomous finish and MCP Suggestion: Keep the single shared service. (src/services/autonomousFinish.ts:119-135, src/mcp/modules/roughCutTools.ts:62-66)
- **TRIM**: Duplicate edit operations and shuttle logic Suggestion: Share one module. (src/workspaces/edit-pro/editOps.ts:33, src/workspaces/cut-pro/editOps.ts:197)
- **SYS_FX GPU effects**: Two effect systems on one clip (CSS looks and GPU stack). Suggestion: Keep apart for now; labels already separate them. (src/workspaces/edit-pro/ProPanels.tsx:445-466)
- **EDIT gap matching (onMatchGap)**: Gap matching exists in the timeline while the older Gap fill assistant is unreachable Suggestion: Keep one gap tool and delete or merge the other. (src/workspaces/EditWorkspace.tsx:2459, src/App.tsx:5668)

## Missing

- Drag a reference picture to the timeline.
- Mask brush
- Before and after view with a slider
- Price before the paid step
- Preview that matches export for constant speed changes
- Stills and titles with free length
- Speed change that retimes the clip
- Multi-clip selection is left out by the owner's decision (O-201), so it is not reported
- A sequence size that is saved with the project and follows the project aspect ratio
- Sequence markers that move when Edit by words removes time
- A warning before Escape closes Multicam and loses the camera switches
- Undo for markers and track changes
- Keyframe-aware mixer
- True measured audio meters
- Scale and rotation tracking
- Using tracking data inside compositions
- One lock rule for every agent edit.
- Working Lookbook actions in Edit
- Cancel for a long scene scan
- Filler removal for long interviews

## Improvements, best first

- When a filter is empty and no word was typed, say that there are none of this kind, not No results for empty quotes.
- Pass the picture's shape to every tool
- Add a mask brush or rename the tool
- Clear the reference when the tool changes
- Set video playbackRate from clip speed
- Separate elements for the same media at two times
- Stop pruning on every edit
- Fix the three Auto Cut apply paths and add tests for them
- Let stills and text clips stretch
- Retime the clip when speed changes
- Use '??' for keyframe values
- Make Split into N clips create all the chosen pieces as one undo step
- Use sourceIn and sourceOut in the whole-timeline Auto Cut apply
- Save the sequence shape with the project
- Give the Classic layout the same clip menu items as the pro layout
- Run the spending check before Edit a moment and lip sync
- Keep keyframe values when splitting
- Make mixer and meters use the animated volume
- Clear markers on project close and add them to undo
- Remove the stale rotation note and the unused MarkersPanel
- Respect speed ramps and report the frame limit.
- Gate filler detection by the real mode
- Shared locked-track guard.
- Use functional state updates after any await
- Wire or remove the Lookbook buttons and the Gap fill code
- Transcribe in parts
- Add an abort signal to detectSceneSegments

## Tests

- No test of this panel.
- None for the window or the service behind it.
- Compositor golden, segments, controller, pipeline, proxies and frame meter are tested; none checks playback rate or two clips of one file.
- Tests exist by name for the render cache, render, cut, stabilise, proxy and timeline gaps. I found no test that names the Auto Cut apply callback. I did not open or run any test.
- Listed test files cover the pure parts (cut plan, hearing, moment plan, multicam, rough cut, replace, animatic, stabilise, EXR). By the file list there is no test for the EditWorkspace wiring, so the Auto Cut apply paths are not covered there. Test contents were not opened.
- Pure helpers have test files (audioLevels, clipEnable, editOps, editShortcuts, fullscreen key, history log, markers, layout, gaps); none were run here. No test seen for the panels, dock, keyframe lane or live command hooks.
- Pure tests exist for the tracker, a video case, time mapping and keyframe conversion (names only checked).
- cut, editPanels, effectControls, momentEdit tests exist; none seen for multicam or pacing tools.
- autoCutLocal, frameRate, timecode accuracy, speed ramp and history have tests; long-clip truncation is not covered by name.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0022 | P1 | Auto Cut 'Append segments' from the timeline plays the start of each file, not the chosen segment | confirmed | src/components/AutoCutPanel.tsx:789 |
| F-0023 | P1 | Auto Cut 'Trim to' shortens the clip but shows the wrong part | confirmed | src/components/AutoCutPanel.tsx:881 |
| F-0024 | P1 | Still pictures cannot be made longer than 5 seconds, and titles cannot be made longer, by dragging on the Edit timeline | confirmed | src/components/Timeline.tsx:863 |
| F-0025 | P1 | Auto Cut 'Split into N clips' keeps only the first segment | confirmed | src/workspaces/EditWorkspace.tsx:312 |
| F-0171 | P2 | A new project can receive the previous project's sequence markers | confirmed | src/App.tsx:4158 |
| F-0172 | P2 | Timeline edits made while subtitles are being transcribed are thrown away | confirmed | src/App.tsx:5279 |
| F-0173 | P2 | The Speed slider does not change the clip's length | confirmed | src/App.tsx:9718 |
| F-0174 | P2 | Lookbook 'Edit' and 'Video' buttons on the Edit page do nothing | confirmed | src/App.tsx:10152 |
| F-0175 | P2 | A keyframe added at opacity 0 or position 0 records 1 or 50 instead | confirmed | src/components/InspectorPanel.tsx:434 |
| F-0176 | P2 | AutoCut filler detection runs a paid transcription without confirm when 'mode' is left out | partly right | src/mcp/modules/editPanelsTools.ts:244 |
| F-0177 | P2 | Some agent edits change clips on locked tracks | one reader only | src/mcp/modules/timelineTools.ts:101 |
| F-0178 | P2 | Preview plays a sped-up or slowed video clip at normal speed and keeps jumping | confirmed | src/playback/compositor.ts:495 |
| F-0179 | P2 | Two clips of the same file that show at once fight over one video element | one reader only | src/playback/compositor.ts:1026 |
| F-0180 | P2 | Render cache deletes outdated files at once, so undo has to render again | confirmed | src/playback/useRenderCache.ts:79 |
| F-0181 | P2 | Filler word removal silently checks only the first 10 minutes | confirmed | src/utils/autoCutLocal.ts:382 |
| F-0182 | P2 | Cutting a clip that has keyframes changes the animation and the sound | partly right | src/workspaces/edit-pro/editOps.ts:43 |
| F-0183 | P2 | Effect Controls says rotation is not exported, but the export does apply it | one reader only | src/workspaces/edit-pro/ProPanels.tsx:469 |
| F-0184 | P2 | Mixer fader does nothing on clips with volume keyframes, and the meter ignores them | confirmed | src/workspaces/edit-pro/ProPanels.tsx:872 |
| F-0185 | P2 | Edit page forgets the sequence shape; vertical films open as 16:9 every time | one reader only | src/workspaces/EditWorkspace.tsx:758 |
| F-0186 | P2 | Undo after Extract brings the clips back but not the markers | confirmed | src/workspaces/EditWorkspace.tsx:1568 |
| F-0187 | P2 | Classic layout has no Edit by words, Edit a moment, Multicam or Lip sync | confirmed | src/workspaces/EditWorkspace.tsx:2706 |
| F-0526 | P3 | Auto Cut model menu names a different model from the one used | one reader only | src/components/AutoCutPanel.tsx:1101 |
| F-0527 | P3 | Inpaint in the Look Agent has no brush, and a style picture is also sent with other tools | one reader only | src/components/ImageEditorModal.tsx:124 |
| F-0528 | P3 | Some OpenEXR error messages are in German | one reader only | src/media/exr/exrHeader.ts:300 |
| F-0529 | P3 | Follow a point ignores speed ramps and silently stops after 24 seconds | one reader only | src/utils/trackTimes.ts:18 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
