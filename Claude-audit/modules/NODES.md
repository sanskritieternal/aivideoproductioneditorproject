# NODES

## What it is for

A canvas where the film-maker joins boxes (prompt, picture, model, video, upscale, music and so on) into a chain, checks it, runs it, and sends the results to the media bin, to storyboard shots or into one joined video.

MCP node graph tools.

Picture size choice for Node page model nodes (only the size table was read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-NODES-01 | Insert a ready-made blueprint (12 templates such as product shots, matte stack, video soundtrack, UGC scenes) | Partially implemented | IMPROVE | Most insert and link correctly, but 'Agent Concept Pass' can never run, and the capability check and UGC finish need demo media that an earlier template made. | src/workspaces/NodeWorkspace.tsx:1755, src/workspaces/NodeWorkspace.tsx:1804, src/workspaces/NodeWorkspace.tsx:1849 |
| FT-NODES-02 | Find a node in the library by search or group and add it by click or drag | Partially implemented | IMPROVE | Adding by click respects zoom and pan; dropping by drag does not, so the box lands in another place. | src/workspaces/NodeWorkspace.tsx:1604, src/workspaces/NodeWorkspace.tsx:1618 |
| FT-NODES-03 | Join boxes with typed inputs and outputs, with a plain reason when a link is refused | Fully implemented | KEEP | The rules live in one tested file and are used by the canvas, the planner and graph files. | src/data/nodePortTypes.ts:49, src/workspaces/NodeWorkspace.tsx:1574, src/workspaces/NodeWorkspace.tsx:1586 |
| FT-NODES-04 | Image In: upload a file, paste an address, or pick from the project library | Partially implemented | IMPROVE | It works for saved files, but an upload is stored as text inside the project file, and a clip made in this session is not recognised as a video. | src/workspaces/NodeWorkspace.tsx:282, src/workspaces/NodeWorkspace.tsx:1704 |
| FT-NODES-05 | Make a picture with a Model node (21 built-in models and own endpoints, aspect ratio, size, LoRA) | Partially implemented | IMPROVE | Pictures are made, but 8 of 21 models silently ignore a connected picture and the ratio cannot be changed back from Custom. | src/workspaces/NodeWorkspace.tsx:2781, src/workspaces/NodeWorkspace.tsx:2800, src/workspaces/NodeWorkspace.tsx:3214 |
| FT-NODES-06 | Make a clip with a Video node from a prompt and an optional start picture | Partially implemented | EXPAND | It works when the Video node is the last box, but length, resolution, sound, end frame and more references cannot be chosen. | src/workspaces/NodeWorkspace.tsx:2883, src/workspaces/NodeWorkspace.tsx:3246 |
| FT-NODES-07 | Output node: preview and collect the final result | Broken | IMPROVE | It takes pictures only; video and audio may be connected, are paid for, and then the run fails. | src/workspaces/NodeWorkspace.tsx:3382, src/workspaces/NodeWorkspace.tsx:3162, src/data/nodePortTypes.ts:23 |
| FT-NODES-08 | Adjust a picture: filter with film looks and own LUT, chroma key, composite, sketch | Fully implemented | IMPROVE | All run locally on a canvas; grain and vignette also paint on transparent areas. | src/workspaces/NodeWorkspace.tsx:2596, src/workspaces/NodeWorkspace.tsx:2673 |
| FT-NODES-09 | Prepare or repair media with cloud tools: upscale, pose, depth, face restore, background remove, RIFE | Fully implemented | KEEP | Each is validated, sent to its service and saved to the media bin when it is the last box. | src/workspaces/NodeWorkspace.tsx:2308, src/workspaces/NodeWorkspace.tsx:3246 |
| FT-NODES-10 | Make music or sound effects from a clip | Partially implemented | IMPROVE | The sound is made and saved, but the typed style hint is replaced by the video prompt when the clip comes from a Video node. | src/workspaces/NodeWorkspace.tsx:3353, src/workspaces/NodeWorkspace.tsx:3365 |
| FT-NODES-11 | Let a language model write text for later boxes (LLM node, Codex review) | Partially implemented | IMPROVE | The run code can pass the text on, but the check before the run refuses a picture or clip that gets its prompt only from an LLM node. | src/workspaces/NodeWorkspace.tsx:3191, src/workspaces/NodeWorkspace.tsx:2073 |
| FT-NODES-12 | Add camera words with a Camera node | Partially implemented | IMPROVE | It adds words to a connected prompt; the use without a prompt that the page guide promises is refused by the check. | src/workspaces/NodeWorkspace.tsx:3184, src/workspaces/NodeWorkspace.tsx:2102 |
| FT-NODES-13 | Check the graph and see what is missing before a run | Partially implemented | REFACTOR | Useful plain errors, but the rules are separate from the run code and differ from it in both directions. | src/workspaces/NodeWorkspace.tsx:1966, src/data/nodePortTypes.ts:68 |
| FT-NODES-14 | Choose run rules (draft, review, locked; local, cloud, hybrid) and approve before spending | Fully implemented | KEEP | Review is the default, locked blocks, and local mode blocks cloud steps. | src/services/nodeRunPolicy.ts:1, src/workspaces/NodeWorkspace.tsx:3428, src/workspaces/NodeWorkspace.tsx:3440 |
| FT-NODES-15 | Run the graph and follow each step in the run trace | Partially implemented | IMPROVE | It runs end boxes one by one, always the whole graph; a failure in a shared box gives wrong 'cycle' errors on the others. | src/workspaces/NodeWorkspace.tsx:3504, src/workspaces/NodeWorkspace.tsx:3508, src/workspaces/NodeWorkspace.tsx:3113 |
| FT-NODES-16 | Stop after the current step | Broken | IMPROVE | Stop is only looked at between end boxes, so later paid boxes of the same chain are still sent. | src/workspaces/NodeWorkspace.tsx:3700, src/workspaces/NodeWorkspace.tsx:3508 |
| FT-NODES-17 | Prepare retry (resume) of a failed, stopped or interrupted run | Broken | IMPROVE | It is refused in most real cases, and when accepted it pays again for shared middle boxes. | src/workspaces/NodeWorkspace.tsx:3707, src/data/nodeGraphFile.ts:94, src/workspaces/NodeWorkspace.tsx:3476 |
| FT-NODES-18 | See saved jobs, open an output, recover after a restart | Partially implemented | IMPROVE | Jobs are saved in the project, but a job that is still running after a page change is shown as interrupted. | src/services/nodeJobQueue.ts:54, src/workspaces/NodeWorkspace.tsx:1283 |
| FT-NODES-19 | Native finishing: join 2 to 100 clips into one MP4 with FFmpeg, with cancel | Partially implemented | IMPROVE | The FFmpeg part is sound, but new clips are not seen until the project is saved and reopened, and the order is wrong after a resume. | electron/nodes-finishing.js:1, src/workspaces/NodeWorkspace.tsx:3655, src/workspaces/NodeWorkspace.tsx:3664 |
| FT-NODES-20 | Save the graph to a file and open it again | Fully implemented | IMPROVE | It round-trips and converts old model names; an uploaded picture or clip goes into the file although the design says it does not. | src/data/nodeGraphFile.ts:1, src/data/nodeGraphFile.ts:88 |
| FT-NODES-21 | Plan a graph from a written brief, look at the draft, then insert it | Fully implemented | IMPROVE | The draft is checked and shown first, but the instructions tell the model to end with an Output box, which breaks video plans. | src/services/nodePlanner.ts:45, src/workspaces/nodes/useNodeDrafts.tsx:232 |
| FT-NODES-22 | Save and open a recipe (a shareable graph with prices and checks) | Fully implemented | KEEP | Files from others are size-limited, stripped of keys, and unknown steps are listed. | src/data/nodeRecipe.ts:1, src/workspaces/nodes/useNodeDrafts.tsx:1 |
| FT-NODES-23 | Link a node to a storyboard shot, take the shot's prompt or picture, and send results back | Fully implemented | KEEP | Sending shows before and after, keeps earlier versions and changes all chosen shots or none. | src/utils/nodeShotLink.ts:1, src/utils/nodeShotSend.ts:1, src/workspaces/NodeWorkspace.tsx:4077 |
| FT-NODES-24 | Arrange the canvas: auto space, duplicate, delete, inspector, zoom | Partially implemented | IMPROVE | The actions work, but there is no undo and nodes cannot be renamed on the page. | src/workspaces/NodeWorkspace.tsx:1688, src/workspaces/NodeWorkspace.tsx:1604 |
| FT-NODES-25 | See the expected price of a run | Partially implemented | IMPROVE | Only Model and Video boxes are counted; upscale, music, sound, LLM and other paid boxes are left out without a word. | src/workspaces/NodeWorkspace.tsx:4068, src/data/nodeRecipe.ts:1 |
| FT-NODES-26 | Agent tools for the page: read the graph, add, change and link nodes, plan, recipes, shot sending, run and stop | Partially implemented | IMPROVE | The whole page is covered, but a refused link is reported as a success and two help texts are wrong. | src/mcp/modules/nodesTools.ts:22, src/workspaces/NodeWorkspace.tsx:3978, src/workspaces/NodeWorkspace.tsx:4014 |
| FT-NODES-27 | Build, edit and run node graphs | Unable to verify | KEEP | Page code not read. | src/mcp/modules/nodesTools.ts |
| FT-NODES-28 | Choose 1K, 2K or 4K on a model node that supports it | Fully implemented | KEEP | The list, the 'uses X' note and the sent size come from one table. | src/config/nodeImageSizes.ts:10-42, src/workspaces/NodeWorkspace.tsx:356-400, src/workspaces/NodeWorkspace.tsx:2792 |

## How data moves

- In: the saved node graph from project.json, the project's media bin, references and storyboard shots, recent projects for the library, and uploaded files. During a run each box sends its text or media to its provider (Gemini, VEO Studio, Replicate, FAL, Runway, Sonilo, own endpoints) or works on a local canvas. Out: only the result of each LAST box goes to the media bin (App.tsx:10226) and into the job record; results of middle boxes stay in page memory only (NodeWorkspace.tsx:3610). The graph, settings and job history are handed to the app 300 ms after a change (NodeWorkspace.tsx:1558) and are written into project.json as they are (projectService.ts:1620). Previews are removed before saving. Native finishing writes an MP4 into the project's exports/nodes folder and adds it to the media bin. Results can be sent to storyboard shots.
- Tool > node page.
- Saved node choice to resolved size to the image request.

## Works well, keep

- Links are typed, and a refused link says why in plain words.
- Approval before a paid run is on by default.
- Sending a result to a shot shows before and after, keeps earlier versions, and changes all chosen shots or none.
- Files from other people are treated with care: size limits, keys removed, unknown steps listed.
- Models are saved by a stable id and old graphs are converted.
- The FFmpeg finishing checks its inputs, can be cancelled and cleans up after itself.
- An empty Image In is skipped with a note instead of a strange provider error.
- Old graphs keep their former default size.

## In use

- A first run in review mode takes two clicks: 'Review', then 'Approve & run'. Moving a box by one pixel after the review cancels the approval.
- The run shows a trace and status text; there is no picture preview on most middle boxes.
- The page must stay open during a run, but nothing says so.
- Empty graph: the page tells the user to add an Output, Video or Upscale node.
- Keyboard: Delete and Backspace remove the selected box, also when the focus is on a button of a side panel; there is no undo.
- The finishing frame starts at portrait 1080 x 1920 although new boxes start at 16:9.

## Overlaps

- **BULK_QUEUE**: Both send many picture and clip jobs one after another, with their own model routing, status and retry. Suggestion: Share one model route and one job engine; keep the two screens apart, because a table and a canvas suit different work. (src/services/bulkQueueRoutes.ts:124, src/workspaces/NodeWorkspace.tsx:2797)
- **EXPORT**: Native finishing joins clips into one MP4 with its own FFmpeg job and its own frame settings. Suggestion: Keep it as a quick join, but use the project's frame size as the default and offer 'send to timeline' for real editing. (electron/nodes-finishing.js:1, src/workspaces/NodeWorkspace.tsx:3664)
- **SYS_AI_PROVIDERS**: The page has its own long list of cases that maps a model name to a provider call. Suggestion: Use one shared route that also knows which inputs each model accepts; the ignored pictures come from this copy. (src/workspaces/NodeWorkspace.tsx:2797, src/services/plainPicture.ts:44, src/services/bulkQueueRoutes.ts:124)

## Missing

- Clip length, resolution, sound on or off, end frame, negative prompt and seed on the Video node (recipes and pricing already know a duration, but it is never sent).
- Several reference pictures into one Model or Video node.
- Run only one box, or keep (freeze) a result so later runs do not pay for it again.
- Undo and redo for the canvas.
- A preview on Model, Upscale and Filter boxes, and several takes to choose from.
- Renaming a box on the page, and frames or notes to group boxes.
- Running independent branches at the same time.

## Improvements, best first

- Let the Output box take pictures, video and audio, and save every paid result (also from middle boxes) to the media bin or a run folder as soon as it arrives.
- Build one run engine outside the page component that does the check and the run with the same rules, keeps going and stays stoppable when the page is left, and can be tested.
- Make resume work: leave previews and box positions out of the fingerprint, treat empty settings as no settings, and reuse the saved results of middle boxes.
- Look at Stop before every box that spends money, not only between end boxes.
- Say for each image model whether it uses a connected picture; block or warn when it does not.
- Copy new clips into the project folder at once, so that Native finishing and the soundtrack boxes can use them without reopening the project.
- Store an uploaded file in the project folder and keep only its path in the graph.
- Correct the 'Agent Concept Pass' template and allow a prompt that comes only from an LLM or Camera box.

## Tests

- Good tests exist for the helpers: port rules, graph files, job records, planner, recipes, blueprints, run policy, shot link and shot send, and the FFmpeg part. Nothing tests the check, run, stop and resume code inside NodeWorkspace.tsx, which is where the serious faults are. scripts/verify-p1-16-nodes.mjs only checks that certain words are present in the source. For this audit the page's own unchanged run code was taken out of the file and run with stand-in providers (probes/e3-harness.mjs and e3-run*.mjs).
- nodesTools test exists.
- nodeImageSizes.test.ts exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0003 | P0 | A clip or sound connected to an Output box is paid for, then the run fails and the result is not saved | confirmed | src/workspaces/NodeWorkspace.tsx:3382 |
| F-0039 | P1 | "Prepare retry (resume)" is refused in most real cases, so the user pays for everything again | confirmed | src/data/nodeGraphFile.ts:103 |
| F-0040 | P1 | Leaving the Nodes page during a run keeps spending with no Stop button and marks the job as interrupted | confirmed | src/workspaces/NodeWorkspace.tsx:1283 |
| F-0041 | P1 | The default image model and 7 others silently ignore a connected picture | confirmed | src/workspaces/NodeWorkspace.tsx:2800 |
| F-0042 | P1 | A resume makes and bills shared middle pictures again, so the redone scene can show a different face | confirmed | src/workspaces/NodeWorkspace.tsx:3504 |
| F-0043 | P1 | "Stop after step" still sends the next paid steps of the same chain | confirmed | src/workspaces/NodeWorkspace.tsx:3508 |
| F-0233 | P2 | A file uploaded into Image In is stored as text inside the project file | one reader only | src/workspaces/NodeWorkspace.tsx:290 |
| F-0234 | P2 | The aspect ratio cannot be changed back from "Custom" | confirmed | src/workspaces/NodeWorkspace.tsx:368 |
| F-0235 | P2 | No undo on the canvas, and Backspace deletes a box even when the focus is on a panel button | one reader only | src/workspaces/NodeWorkspace.tsx:1694 |
| F-0236 | P2 | A clip made in this session is refused as input of Music, Sound Effects and RIFE | one reader only | src/workspaces/NodeWorkspace.tsx:1704 |
| F-0237 | P2 | The built-in blueprint "Agent Concept Pass" can never run, and a prompt written by an LLM box is refused | confirmed | src/workspaces/NodeWorkspace.tsx:2073 |
| F-0238 | P2 | When a shared box fails, the other branches report "Graph has a cycle" | confirmed | src/workspaces/NodeWorkspace.tsx:3113 |
| F-0239 | P2 | The typed style hint of a Music or Sound box is replaced by the video prompt | confirmed | src/workspaces/NodeWorkspace.tsx:3353 |
| F-0240 | P2 | The check, run, stop and resume code of the Nodes page has no test | one reader only | src/workspaces/NodeWorkspace.tsx:3507 |
| F-0241 | P2 | After a resume, Native finishing joins the scenes in the wrong order | confirmed | src/workspaces/NodeWorkspace.tsx:3576 |
| F-0242 | P2 | Paid pictures made in the middle of a chain are not saved anywhere | one reader only | src/workspaces/NodeWorkspace.tsx:3610 |
| F-0243 | P2 | Native finishing cannot see the clips just made; the project must be saved and reopened first | confirmed | src/workspaces/NodeWorkspace.tsx:3656 |
| F-0244 | P2 | The agent tool that links two nodes says it worked when the link was refused | one reader only | src/workspaces/NodeWorkspace.tsx:3986 |
| F-0554 | P3 | Node Space tutorial says graphs cannot be saved to a file | one reader only | docs/node-space-text-to-image-workflow.md:223 |
| F-0555 | P3 | Two help texts for agents are wrong: the chroma key value and the run safety setting | one reader only | src/mcp/modules/nodesTools.ts:22 |
| F-0556 | P3 | A 3D model from Rodin is saved as a picture | one reader only | src/services/replicateService.ts:1126 |
| F-0557 | P3 | A box dragged from the library lands in the wrong place when the canvas is zoomed or moved | one reader only | src/workspaces/NodeWorkspace.tsx:1625 |
| F-0558 | P3 | Grain and vignette make the clear part of a cut-out picture slightly dirty | one reader only | src/workspaces/NodeWorkspace.tsx:2546 |
| F-0559 | P3 | The price shown for a run leaves out paid boxes without saying so | one reader only | src/workspaces/NodeWorkspace.tsx:4068 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
