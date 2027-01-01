# VIDEO_GEN

## What it is for

The Create Videos page: write a prompt, pick one of about 50 video models, add only the guides that model needs, and get a clip into the project media.

Provider service code for video (fal, BytePlus, custom video).

MachGen and Higgsfield as extra hosts for video and picture models.

Agent tools for the Video page.

Table of the video sizes each engine accepts and the nearest-size rule.

Make video clips from prompts and reference pictures (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-VIDEO_GEN-01 | Make a clip from text or a start picture with a chosen model | Fully implemented | KEEP | Traced from Generate Video through the provider call to the project media list, which is saved with the project. | src/workspaces/VideoGenerationWorkspace.tsx:1374, src/workspaces/VideoGenerationWorkspace.tsx:1800, src/App.tsx:10183 |
| FT-VIDEO_GEN-02 | Choose only lengths, formats and sizes the model can make | Fully implemented | IMPROVE | The lists come from one fact table and changes are said on screen, but combined limits (LTX length with size and frame rate) are not checked. | src/data/videoDurationOptions.ts:20, src/data/videoModelFacts.ts:84, src/workspaces/VideoGenerationWorkspace.tsx:828, src/workspaces/VideoGenerationWorkspace.tsx:2193 |
| FT-VIDEO_GEN-03 | See the price before making a clip | Partially implemented | IMPROVE | The price does not follow the chosen size, one model has no price and Auto is always priced as Seedance 2.5. | src/workspaces/VideoGenerationWorkspace.tsx:872, src/workspaces/VideoGenerationWorkspace.tsx:2212, src/data/defaultCostRates.ts:36 |
| FT-VIDEO_GEN-04 | Add up to 3 element reference pictures with built-in Veo | Broken | IMPROVE | The first picture becomes the opening frame and the others are never sent, while the page says they are used. | src/workspaces/VideoGenerationWorkspace.tsx:1353, src/workspaces/VideoGenerationWorkspace.tsx:1374, src/services/geminiService.ts:527, src/services/replicateService.ts:2740 |
| FT-VIDEO_GEN-05 | Use storyboard pictures as references (Seedance, PixVerse C1, MiniMax H3 Reference) | Fully implemented | KEEP | The chosen pictures are sent as references to the models that accept them. | src/workspaces/VideoGenerationWorkspace.tsx:801, src/workspaces/VideoGenerationWorkspace.tsx:1513 |
| FT-VIDEO_GEN-06 | Pick shot type, lens and camera movement | Fully implemented | KEEP | The same compiler as Filming writes the words, and the prompt box shows them before sending. | src/components/CameraChoiceSelects.tsx:1, src/services/cameraPromptCompiler.ts:1, src/workspaces/VideoGenerationWorkspace.tsx:1372 |
| FT-VIDEO_GEN-07 | Burst Frame: 20 setups from one picture, then split into stills | Fully implemented | IMPROVE | The prompt is fitted to the model here, but sound is still switched on for many models although the page says it is off. | src/workspaces/VideoGenerationWorkspace.tsx:1262, src/workspaces/VideoGenerationWorkspace.tsx:1971, src/services/burstVideoSplit.ts:1 |
| FT-VIDEO_GEN-08 | Stop waiting for a running clip | Partially implemented | IMPROVE | The button frees the page, but the paid clip is dropped when it arrives. | src/workspaces/VideoGenerationWorkspace.tsx:1816, src/workspaces/VideoGenerationWorkspace.tsx:1800 |
| FT-VIDEO_GEN-09 | See the exact request before sending | Fully implemented | KEEP | A summary box and a prompt box show what will be sent; very useful for a paid action. | src/workspaces/VideoGenerationWorkspace.tsx:859, src/components/PromptPreview.tsx:1 |
| FT-VIDEO_GEN-10 | Make clips with fal queue models with resume and Stop | Fully implemented | KEEP | Jobs are remembered and polled again instead of resubmitted. | src/services/falAiService.ts:304-500 |
| FT-VIDEO_GEN-11 | Make clips with Kling O3, Aurora and Grok on fal | Partially implemented | REFACTOR | One-shot call without resume or Stop. | src/services/falAiService.ts:1404, 1674, 1728 |
| FT-VIDEO_GEN-12 | Make BytePlus Seedance clips in Node Space | Partially implemented | IMPROVE | Works on the happy path; job lost on error or timeout. Not checked against the real service. | src/services/byteplusService.ts, src/workspaces/NodeWorkspace.tsx:2905 |
| FT-VIDEO_GEN-13 | Make video or pictures through MachGen | Fully implemented | IMPROVE | One failed status check loses a paid job. Not checked live. | src/services/machgenService.ts:76-210 |
| FT-VIDEO_GEN-14 | Make video or pictures through Higgsfield | Fully implemented | IMPROVE | Same loss on a failed check, and Stop does not call its cancel address. Not checked live. | src/services/higgsfieldService.ts:75-200 |
| FT-VIDEO_GEN-15 | Set start, end, motion and audio inputs and generate a clip | Unable to verify | IMPROVE | Uses the page button handler; free local models are still treated as paid. | src/mcp/modules/videoGenTools.ts:22-35, src/mcp/livePageTools.ts:100-125 |
| FT-VIDEO_GEN-16 | Pick a video size from 480p to 2160p and see what the engine will really make | Fully implemented | KEEP | The same table drives the picker, the note and the request. | src/config/videoResolutions.ts:36-152, src/workspaces/VideoGenerationWorkspace.tsx:828, src/workspaces/VideoGenerationWorkspace.tsx:2198, src/workspaces/project-hub/useShotVideoGeneration.ts:933 |
| FT-VIDEO_GEN-17 | Send a finished clip to Upscale at 8K | Fully implemented | KEEP | The button is hidden when the mode has no Upscale page. | src/config/upscaleHandoff.ts:14-25, src/App.tsx:10184 |
| FT-VIDEO_GEN-18 | Choose engine, format, length and resolution, add frames and audio, camera controls, Burst Frame | Unable to verify | KEEP | Labels match; requests to providers were not traced or run. | docs/pages/PAGE_VIDEO_GEN.md, src/workspaces/VideoGenerationWorkspace.tsx:2158 |

## How data moves

- In: the typed prompt, camera choice, project film look (only with the switch), pictures, audio and video from the library or disk, the model fact table and price list. Out: one request to fal, Replicate, Gemini, xAI, MachGen, a local model or an added endpoint. The finished clip goes to the project media list through onAddGeneratedMedia and into Latest results (12). The chosen model is remembered per project in localStorage key video_workspace_ui_prefs_v1. The prompt and pictures are not remembered.
- Prompt and pictures as data addresses go to the provider; a remote or blob address comes back into the media library; usage rows are recorded.
- Pictures are uploaded to the host, a task is submitted and polled; the result URL or blob returns to the page and a usage entry is written on success.
- Settings to the page handler, new media to the bin.
- Shot size, else project size, else engine default; converted to the provider's own spelling.
- Prompt and references go to the chosen video provider.

## Works well, keep

- One readiness list says what is missing before the button works.
- The length note says when the model changed the length and what it was before.
- The same running fal or Replicate job is polled again instead of being paid for twice.
- Every successful sample is noted as evidence under the model.
- fal job ledger prevents double billing on retry
- BytePlus output is copied before its short-lived link expires
- The Higgsfield key is never sent to the upload storage address
- Model, length and ratio are limited to what each model accepts
- Fails clearly when nothing was produced.
- A size the engine cannot make is replaced by the nearest one and said on screen.
- The guide explains model-specific limits.

## In use

- Steps: write, pick engine, format, seconds, size, add guides, read the request box, press Generate Video.
- While waiting, the button becomes Stop waiting and a status line shows the provider state.
- The picture preview overlay has no Escape key and no dialog role.

## Overlaps

- **PROJECT Filming**: Two separate switch blocks turn a model id into a request. Suggestion: Share one request builder per model; differences in sound and burst handling already exist between the two. (src/workspaces/VideoGenerationWorkspace.tsx:1374 to 1800, src/workspaces/project-hub/useShotVideoGeneration.ts:850 to 1390)
- **UPSCALE**: Upscale to 8K button under a clip. Suggestion: Keep apart: the page only hands the clip over, which is clear. (src/data/briaVideo.ts:2, src/App.tsx:10183)

## Missing

- A price that follows the chosen size.
- A list of running and finished provider jobs, so a stopped wait can be picked up again for every provider (today only VEO Studio by job id).
- Two or more takes of the same prompt in one go, side by side.
- The prompt, pictures and settings kept with each clip, so a clip can be made again with one change.
- One shared job recovery for all providers
- Saved job list so a task can be fetched again after an error or restart

## Improvements, best first

- Always add a clip that arrives after Stop waiting to the media list.
- Send element pictures as references for Veo, or hide the panel there.
- Keep the typed prompt when the person leaves the page.
- Move the per-model request code out of the 3000-line page into one table shared with Filming.
- Route all paid video through one submit, record, poll, collect path
- Use providerJobLedger as fal and Replicate do
- Retry temporary status errors
- Treat *-local models as free.

## Tests

- The helpers (lengths, facts, catalog, bodies, bursts, camera words) have tests. The page itself has none, so the reference, stop and price faults were not seen by a test.
- Named tests cover some fal helpers and the job ledger; no byteplusService test by name.
- machgenModels tests the request body; no network tests for either service.
- videoResolutions.test.ts and upscaleHandoff.test.ts exist.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0104 | P1 | Nine video models are always asked for 16:9, also in a vertical project, without a warning | confirmed | src/workspaces/project-hub/useShotVideoGeneration.ts:1056 |
| F-0105 | P1 | Element reference pictures are not sent as references with built-in Veo | confirmed | src/workspaces/VideoGenerationWorkspace.tsx:1374 |
| F-0492 | P2 | BytePlus and custom-endpoint jobs are thrown away after one failed status check or a time limit, and the job id is lost | confirmed | src/services/byteplusModels.ts:183 |
| F-0493 | P2 | Some fal video models use the one-shot call, so a dropped connection or restart loses a paid clip | partly right | src/services/falAiService.ts:1404 |
| F-0494 | P2 | MachGen, Higgsfield and LTX: one failed status check or a timeout loses a paid job for good | partly right | src/services/machgenService.ts:94 |
| F-0495 | P2 | Grok video looks for the result address in the wrong place | one reader only | src/services/xaiService.ts:136 |
| F-0496 | P2 | Stop waiting drops a paid clip that still arrives | confirmed | src/workspaces/VideoGenerationWorkspace.tsx:1800 |
| F-0708 | P3 | LTX Fast sends length, size and frame rate combinations that the model does not take | one reader only | src/data/videoModelFacts.ts:83 |
| F-0709 | P3 | An unused end frame still changes the prompt | one reader only | src/workspaces/VideoGenerationWorkspace.tsx:1360 |
| F-0710 | P3 | Burst Frame says sound is off, but many models still make sound | one reader only | src/workspaces/VideoGenerationWorkspace.tsx:1573 |
| F-0711 | P3 | Auto hides which model made the clip, and its price is a guess | one reader only | src/workspaces/VideoGenerationWorkspace.tsx:1801 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
