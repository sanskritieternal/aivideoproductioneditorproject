# ANALYSIS

## What it is for

The part I read: measuring pace of a local video (cut times, loudness, talking spans) for Compare pace.

Tools on tabs of the Analysis page: image to prompt, video master prompt, video breakdown and pace comparison.

Watches a local video and gives audience-response style analysis, audio analysis and audience suggestions.

MCP video analysis tools.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-ANALYSIS-01 | Measure a video's pacing and cancel the run | Fully implemented | KEEP | Screen calls the bridge, which runs local FFmpeg with a cancel by job id. | electron/pacing-measure.js, src/analysisTools/ComparePaceTool.tsx:38, src/analysisTools/ComparePaceTool.tsx:49 |
| FT-ANALYSIS-02 | Bulk picture to prompt table with stop, retry and CSV export | Fully implemented | IMPROVE | Works, but the table is lost on leaving the page. | src/analysisTools/ImageToPromptTool.tsx, src/analysisTools/batchRunner.ts |
| FT-ANALYSIS-03 | Video master prompt from a few frames; copy, send to Bulk queue, save as a look | Fully implemented | IMPROVE | Each result is traced to clipboard, queue or look library; unsaved on leaving the page. | src/analysisTools/VideoMasterPromptTool.tsx |
| FT-ANALYSIS-04 | Video breakdown: find cuts, model reading of shots, CSV, 5_Shots.md, send to a project | Fully implemented | IMPROVE | Sending to a project asks first and adds after the last shot; the table is lost on leaving the page. | src/analysisTools/VideoBreakdownTool.tsx, electron/analysis-tools.js:250 |
| FT-ANALYSIS-05 | Compare pace of videos against the episode | Fully implemented | KEEP | Local measurement, no spend. | src/analysisTools/ComparePaceTool.tsx, src/analysisTools/pacing.ts |
| FT-ANALYSIS-06 | Choice of model route with cost note and confirmation before large runs | Fully implemented | KEEP | Cost is stated before the run and fatal errors stop the batch. | src/analysisTools/routes.ts, src/analysisTools/guards.ts, src/services/analysisRouting.ts |
| FT-ANALYSIS-07 | Quick Scan from sampled frames | Fully implemented | IMPROVE | Works, but starts a paid deep run by default. | src/workspaces/AnalysisWorkspace.tsx:347-439 |
| FT-ANALYSIS-08 | Deep Analysis of the full video, optional range | Fully implemented | KEEP | Result is held in App and saved with the project extras. | AnalysisWorkspace.tsx:290-345 |
| FT-ANALYSIS-09 | Audio analysis of a sound file | Partially implemented | IMPROVE | The result is page state only and is lost on leaving the page. | AnalysisWorkspace.tsx:84-88 |
| FT-ANALYSIS-10 | Suggest and analyse the target audience | Fully implemented | KEEP | Saved in the story bible. | src/App.tsx:10341-10346 |
| FT-ANALYSIS-11 | Set source and models, quick, deep, audio and audience analysis | Unable to verify | KEEP | Paid tools are gated; analysis engine not traced. | src/mcp/modules/analysisTools.ts:125-244 |

## How data moves

- A local video path goes to the main process; numbers come back to the tool. No paid call in this file.
- Local pictures and videos are picked through IPC, frames are taken by local FFmpeg, chosen pictures go to the selected model; results stay in component memory until exported, queued or sent to the project.
- Local video and script go to Gemini or a local model; results are held in App (analysis extras) and the story bible.
- Tool > analysis page or service > analysis result on the project.

## Works well, keep

- Runs on the owner's PC and can be cancelled
- Cost stated before paid runs
- Caps on frames and shots
- One failed item does not lose the others
- Local files only, as decided
- Cache avoids paying twice for the same run while the page stays open
- A failed background upgrade keeps the quick result
- Uses a local vision model when chosen

## In use

- Loading messages cycle while waiting; errors show on the page

## Missing

- Keeping results across page changes and app restarts
- Saving an analysis into the project
- A cost note before the automatic deep run
- Cancel that really stops the running request (it only drops the result)

## Improvements, best first

- Keep tool results in a store outside the page
- Let a run continue while the user works elsewhere
- Make auto upgrade off or remembered
- Save audio results

## Tests

- analysisTools.test.ts, pacing.test.ts, analysisRouting.test.ts and analysis-tools.test.js cover the pure parts; names show no test for leaving the page.
- analysisTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0119 | P2 | Leaving the Analysis page throws away the tool results, including paid model readings | confirmed | src/App.tsx:10332 |
| F-0120 | P2 | Videos sent to Gemini must finish uploading in 60 seconds | one reader only | src/services/geminiService.ts:747 |
| F-0121 | P2 | Audience analysis and outfit planning read only the start of the script, without saying so | confirmed | src/services/geminiService.ts:4255 |
| F-0122 | P2 | Every Quick Scan starts a paid full-video Deep Analysis by default | confirmed | src/workspaces/AnalysisWorkspace.tsx:81 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
