# UPSCALE

## What it is for

Make a finished picture or clip larger and cleaner with cloud AI models, compare it with the original, and save the result to the project or to a folder.

Runway Ruby HDR conversion used by the upscale runtime.

LTX video to ACES HDR frame archive.

Upscale page and AI upscale tools.

Hand-off from other pages to the Upscale page (only this part was read).

Enlarge and enhance pictures and video (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-UPSCALE-01 | Add inputs by dropping files, choosing files, picking from the Media Bin, or searching the Library | Fully implemented | IMPROVE | Every way in works and reports unreadable files. The Library list stops at 60 items without saying so, and TIFF and MKV files are accepted although the app's browser usually cannot open them. | src/workspaces/UpscaleWorkspace.tsx:277, src/workspaces/UpscaleWorkspace.tsx:287, src/workspaces/upscale-pro/InputQueue.tsx:137 |
| FT-UPSCALE-02 | Send a picture or clip here from the Create pages with 8K already chosen | Fully implemented | IMPROVE | The item and size arrive and nothing runs by itself. Whether the picture models really make 8K is a separate problem in the findings. | src/App.tsx:1106, src/config/upscaleHandoff.ts:20, src/workspaces/UpscaleWorkspace.tsx:366 |
| FT-UPSCALE-03 | Send all project pictures to Upscale at 8K | Partially implemented | EXPAND | All pictures arrive as inputs, but there is no button to export them all and no total cost. | src/workspaces/project-hub/SetupPhase.tsx:446, src/workspaces/UpscaleWorkspace.tsx:368, src/workspaces/UpscaleWorkspace.tsx:426 |
| FT-UPSCALE-04 | Choose the output size by factor, preset or custom width and height, with crop to fill | Partially implemented | IMPROVE | Pictures always end at the exact size. For clips the custom size and the crop are never applied, although the page shows them as the result. | src/workspaces/upscale-pro/upscaleOps.ts:103, src/workspaces/upscale-pro/upscaleRuntime.ts:292, src/workspaces/upscale-pro/upscaleRuntime.ts:456 |
| FT-UPSCALE-05 | Upscale a picture with Crystal, Clarity, Topaz or Real-ESRGAN | Partially implemented | INVESTIGATE | The whole path to the Media Bin exists, but three of the four models are sent the size under names their provider does not seem to use. | src/workspaces/upscale-pro/upscaleRuntime.ts:367, src/services/replicateService.ts:2140, src/services/replicateService.ts:2223 |
| FT-UPSCALE-06 | Upscale a clip with Topaz Video, Bria Video or Crystal Video | Partially implemented | INVESTIGATE | Results are downloaded and saved, but the real size of the clip is never measured, and the page guide says Bria has not been run with a real key. | src/services/replicateService.ts:2370, src/services/replicateService.ts:2427, src/services/replicateService.ts:2467 |
| FT-UPSCALE-07 | Double the frame rate of a clip (RIFE) | Partially implemented | INVESTIGATE | It is wired to the end, but if it fails the paid upscale made just before it is lost, and the model address could not be checked without a live call. | src/workspaces/upscale-pro/upscaleRuntime.ts:468, src/services/replicateService.ts:938 |
| FT-UPSCALE-08 | Turn a normal clip into HDR with LTX or Runway Ruby | Partially implemented | IMPROVE | Both engines are connected. A missing key is found only after the upscale is paid, and Ruby's MOV and EXR files get the wrong file ending. | src/workspaces/upscale-pro/upscaleRuntime.ts:477, src/services/runwayService.ts:185, src/services/ltxService.ts:274 |
| FT-UPSCALE-09 | Add local sharpening and film grain | Partially implemented | IMPROVE | Baked into pictures. For clips it is preview only, and the page says so. Grain is skipped above 4096 px with a note, so it never applies to an 8K picture. | src/workspaces/upscale-pro/upscaleRuntime.ts:258, src/workspaces/upscale-pro/upscaleOps.ts:383 |
| FT-UPSCALE-10 | Choose codec, quality and pass audio through for a clip | UI only | REPLACE | These three controls change only the size estimate. Only the codec gives a warning. | src/workspaces/upscale-pro/SettingsPanel.tsx:226, src/workspaces/UpscaleWorkspace.tsx:214, src/services/replicateService.ts:2430 |
| FT-UPSCALE-11 | Choose PNG, JPEG or WebP and the picture quality | Fully implemented | KEEP | The chosen format and quality are used when the picture is written. | src/workspaces/upscale-pro/upscaleRuntime.ts:289, src/workspaces/upscale-pro/upscaleRuntime.ts:308 |
| FT-UPSCALE-12 | Compare in single view, side by side or with a sliding divider, with zoom and pan | Fully implemented | IMPROVE | The geometry is tested, and the local guess is clearly labelled as a simulation. Only one result per input can be shown, so two models cannot be compared. | src/workspaces/upscale-pro/ComparePreview.tsx:81, src/workspaces/upscale-pro/upscaleOps.ts:463 |
| FT-UPSCALE-13 | Play a clip, step by frame, and set In and Out points | Fully implemented | IMPROVE | Works with buttons, dragging and keys. The frame rate is a guess of 24 until the clip has been played. | src/workspaces/upscale-pro/Transport.tsx:66, src/workspaces/upscale-pro/upscaleOps.ts:577 |
| FT-UPSCALE-14 | Export only the In to Out part of a clip | Partially implemented | REPLACE | The part is filmed again in real time to a compressed WebM before upscaling, which costs quality and time. | src/workspaces/upscale-pro/upscaleRuntime.ts:177, src/workspaces/upscale-pro/upscaleOps.ts:315 |
| FT-UPSCALE-15 | Render a paid preview of one frame or 1 to 3 seconds | Fully implemented | IMPROVE | It works and says when a picture model stands in for the video model. It is wrongly refused for clips over 30 seconds when Runway HDR is on. | src/workspaces/UpscaleWorkspace.tsx:431, src/workspaces/upscale-pro/upscaleRuntime.ts:429 |
| FT-UPSCALE-16 | Follow jobs: progress, cancel, open, add to bin, open folder, remove, clear | Partially implemented | IMPROVE | The buttons work, but Cancel does not stop the provider, and the whole list disappears when the page is left. | src/workspaces/upscale-pro/JobQueue.tsx:21, src/workspaces/UpscaleWorkspace.tsx:446, src/workspaces/UpscaleWorkspace.tsx:496 |
| FT-UPSCALE-17 | See the size, file size and approximate cost before exporting | Partially implemented | IMPROVE | Shown at all times, but the cost is the same for a small and a huge output. | src/workspaces/UpscaleWorkspace.tsx:207, src/workspaces/upscale-pro/upscaleOps.ts:328, src/workspaces/upscale-pro/SettingsPanel.tsx:273 |
| FT-UPSCALE-18 | Save results to the Media Bin, and also to a chosen folder | Partially implemented | IMPROVE | Both work, but a second file with the same name replaces the first in the folder without a question. | src/workspaces/UpscaleWorkspace.tsx:526, src/workspaces/upscale-pro/upscaleRuntime.ts:351, electron/main.js:604 |
| FT-UPSCALE-19 | Let an AI assistant run the page (21 tools: models, estimate, inputs, settings, HDR, view, preview, queue, folder, jobs) | Fully implemented | MERGE | The tools run the same code as the buttons, and paid ones ask for confirmation. Two tool families for one page should become one. | src/mcp/modules/upscaleTools.ts:127, src/mcp/modules/upscaleAiTools.ts:15, src/workspaces/UpscaleWorkspace.tsx:610, src/workspaces/upscale-pro/useUpscaleAiLiveCommands.ts:57 |
| FT-UPSCALE-20 | Test mode that spends no credits | Disconnected | IMPROVE | It can be switched on only with a hidden browser setting, yet the page tells the user to enable it. | src/workspaces/upscale-pro/upscaleRuntime.ts:69, src/workspaces/UpscaleWorkspace.tsx:249 |
| FT-UPSCALE-21 | Convert a video to HDR with Runway | Partially implemented | IMPROVE | Works by reading, but a cancelled or slow job cannot be recovered. | src/services/runwayService.ts:110-200, src/workspaces/upscale-pro/upscaleRuntime.ts:481 |
| FT-UPSCALE-22 | Make an HDR EXR ZIP from a video | Fully implemented | IMPROVE | Result goes to the upscale queue as a zip; a failed check or 10 minute timeout loses the paid job. Not checked live. | src/services/ltxService.ts:250-318, src/workspaces/upscale-pro/upscaleRuntime.ts:494-495 |
| FT-UPSCALE-23 | Add inputs, set settings, preview and queue upscales | Unable to verify | KEEP | Preview and queue check confirm; page engine not traced. | src/mcp/modules/upscaleTools.ts:132-290, src/mcp/modules/upscaleAiTools.ts |
| FT-UPSCALE-24 | Send all project pictures from Setup to the Upscale queue at 8K | Partially implemented | IMPROVE | The button does nothing visible in Simple mode, which is the default. | src/workspaces/project-hub/SetupPhase.tsx:445-449, src/App.tsx:9803, src/workspaces/UpscaleWorkspace.tsx:367-371 |
| FT-UPSCALE-25 | Add inputs, set output size, choose a model, sharpen and grain, compare, job list | Unable to verify | KEEP | Labels exist in the source; model claims and prices were not checked. | docs/pages/PAGE_UPSCALE.md |

## How data moves

- Inputs come from files, the Media Bin, the Library, a hand-off from Make Image, Make Video or Project Setup, or an AI assistant. They live only in the page's memory. Settings and view are kept in the browser's local storage (avpe.upscalePro.settings and avpe.upscalePro.view), shared by all projects. Media goes out as embedded data to Replicate, then as a web address or embedded data to LTX or Runway. Results are downloaded into memory (Runway and LTX results stay a web address until the project is saved), added to the project's Media Bin through App.tsx, and also written to the chosen folder. Costs are recorded by the service functions. Jobs, previews and inputs are saved nowhere.
- Video URL or data goes to Runway; the output URL returns as a media item; usage is recorded on success only.
- Video as data URI or https goes to LTX; a ZIP address comes back and can be saved to the output folder.
- Media items to the upscale queue and back to the media bin.
- Picture names and addresses go into an in-memory seed that the Upscale page reads once; nothing runs until the user starts it.
- Files or Library items in; upscaled files out.

## Works well, keep

- The size, crop, zoom, time and queue rules are pure functions with real tests.
- The compare view is good: divider, side by side, zoom around the cursor, and a clear label that the local picture is only a simulation.
- Paid Replicate requests are never sent twice after an unclear error, and an unfinished job can be picked up again.
- Paid AI assistant tools refuse to run without confirmation.
- SVG files are refused with a clear reason.
- A picture result always reaches the exact size asked for, even if only by stretching.
- Progress is shown in the task center
- Clear input checks and error text
- Estimate tool before running.
- Cost is shown on the Upscale page before anything runs.

## In use

- Three steps for one item: add, choose size and model, press Export. The empty state explains how to begin.
- Jobs run one at a time. Progress for cloud steps is a guess from a typical time, not real progress.
- Errors from a job are cut to one line, with the full text only in a hover tip. Page notices are cut at 380 pixels.
- When any job finishes, the page jumps to that item and moves the playhead.
- Keys: Space, arrows, I, O, 1, 2, 3 and Z. They work only after a click inside the page.
- The spoken roles for switches, the divider and icon buttons are mostly good, but status and error messages are not announced.

## Overlaps

- **NODES**: The upscale node has its own list of six models and its own call to the same service functions, without Bria, size limits or the exact-size step. Suggestion: Share one part: let the node use the model list and the job runner of the Upscale page. (src/workspaces/NodeWorkspace.tsx:2949, src/data/nodeModelIds.ts:64)
- **EDIT**: A quick 4x picture upscale is started from the effects list with Real-ESRGAN. Suggestion: Share one part: keep the shortcut, but call the same runner. It saves the provider's temporary web address instead of a downloaded picture. (src/App.tsx:9193, src/App.tsx:9202)
- **SYS_JOBS**: One upscale appears twice in the Task Center: the page's own entry and the provider's entry. Only the second really stops the provider. Suggestion: Share one entry with one working Cancel. (src/workspaces/UpscaleWorkspace.tsx:502, src/services/replicateService.ts:500)

## Missing

- Export all, with one total cost and one question before spending.
- A job list that survives leaving the page and restarting the app.
- The true size, frame rate and codec of a finished clip.
- Comparing two models for the same picture or clip.
- Denoise, sharpness and face controls that these cloud models offer.
- Real H.265 and ProRes output from this page.
- A lossless cut of the In to Out part.
- A free local upscaler for a quick or private job.
- Upscale and put the result back on the shot or timeline clip in one step.
- Resume of a submitted job
- Picking a job up again

## Improvements, best first

- Keep every finished paid step: if interpolation or HDR fails, save the upscaled clip and mark the job as partly done.
- Move the queue out of the page into an app-wide service like the Bulk Queue runner (src/services/bulkQueueRunner.ts), so jobs continue on other pages.
- Give each model its own request builder with its true size field, as src/data/replicateVideoBodies.ts already does for video models, and test it.
- Measure the result (width, height, length) before naming and labelling it, and warn when it is smaller than asked.
- Make Cancel stop the provider's job, using the run key that src/services/taskCenter.ts:224 already supports.
- Cut the In to Out part with the ffmpeg program that ships with the desktop app.
- Add Export all with a total cost.
- Put the model name and a number into file names, and never overwrite.
- Hide or disable codec, quality, audio, crop and custom size for clips until they do something, or do them with ffmpeg after the cloud step.
- Mark a preview as out of date when the model or settings change, and show the model name on it (src/workspaces/upscale-pro/ComparePreview.tsx:108).
- Save the task id
- Remember the job id and retry status errors
- Apply the same mode check used by the Images and Video buttons.

## Tests

- Good tests for size rules, planning, cost sums, view geometry, time code and the job list (22 tests), Bria's factor (3), the hand-off (3) and the two tool families. No test covers the job runner (runUpscaleJob), saving to a folder, file names, a failing second step, cancelling, the size field sent to each model, or the page itself. The 34 tests I ran all pass.
- No test file for runwayService.
- ltxService test exists by name.
- upscaleHandoff.test.ts covers the seed, not the mode check.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0100 | P1 | The size asked for does not seem to reach three picture models, and stretching hides it | confirmed | src/services/replicateService.ts:2163 |
| F-0101 | P1 | A paid upscale is thrown away when a later step fails | confirmed | src/workspaces/upscale-pro/upscaleRuntime.ts:437 |
| F-0102 | P1 | Leaving the Upscale page silently drops waiting jobs, inputs and paid previews | confirmed | src/workspaces/UpscaleWorkspace.tsx:146 |
| F-0103 | P1 | Cancel on an upscale does not stop the provider, and the paid result is thrown away | confirmed | src/workspaces/UpscaleWorkspace.tsx:446 |
| F-0481 | P2 | A result can land in the wrong project | one reader only | src/App.tsx:10296 |
| F-0482 | P2 | A Runway HDR job that is cancelled or takes over 20 minutes is lost although it may be billed | one reader only | src/services/runwayService.ts:148 |
| F-0483 | P2 | The shown cost is the same for a small and a huge output | one reader only | src/workspaces/upscale-pro/upscaleOps.ts:328 |
| F-0484 | P2 | HDR left on from a clip blocks every picture, and the switch is hidden | confirmed | src/workspaces/upscale-pro/upscaleOps.ts:358 |
| F-0485 | P2 | Exporting part of a clip first makes a lower quality copy in real time | confirmed | src/workspaces/upscale-pro/upscaleRuntime.ts:177 |
| F-0486 | P2 | Clips ignore crop, custom size, quality and the audio switch, but the page says they were applied | confirmed | src/workspaces/upscale-pro/upscaleRuntime.ts:464 |
| F-0487 | P2 | Runway HDR files in ProRes or EXR are saved with the ending .mp4 | partly right | src/workspaces/upscale-pro/upscaleRuntime.ts:516 |
| F-0488 | P2 | The key check accepts any key, and its advice names a Test mode without a switch | one reader only | src/workspaces/UpscaleWorkspace.tsx:249 |
| F-0489 | P2 | Single frame preview is refused for clips over 30 seconds when Runway HDR is on | one reader only | src/workspaces/UpscaleWorkspace.tsx:401 |
| F-0490 | P2 | Send all pictures to Upscale leads to a page without Export all | confirmed | src/workspaces/UpscaleWorkspace.tsx:426 |
| F-0491 | P2 | A finished job switches the selected item, so Export can be pressed for the wrong one | confirmed | src/workspaces/UpscaleWorkspace.tsx:469 |
| F-0706 | P3 | The frame rate is assumed to be 24 until the clip has been played | one reader only | src/workspaces/UpscaleWorkspace.tsx:278 |
| F-0707 | P3 | Keyboard use is broken in small ways on Upscale and in the image model list | one reader only | src/workspaces/UpscaleWorkspace.tsx:553 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
