# SYS_AI_PROVIDERS

## What it is for

Clip-frame vision review and its model choice (the part I read).

Use the user's own command-line logins for text and picture checks, and list other agents that could be added.

Local command-line agents as assistant backends.

Custom endpoints and the main video connection, key checks, provider readiness and the calls to them.

The Gemini client and its helpers (text, pictures, video, speech, video review, Director, continuity prompts), retry and quota handling, model fallback, hosted and local text models, Test-key evidence.

Talks to the AI services (Replicate, xAI, VEO Studio local and online, hosted text and picture checkers), keeps their keys and chooses who does text and picture checks. I read only the parts in my list.

MCP custom endpoint tools.

My part: Brave web, news and image search.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_AI_PROVIDERS-01 | Review a filmed clip with a chosen vision model, with history reuse | Partially implemented | IMPROVE | Claude choices fail on the request parameters; OpenAI probably too. | src/services/visionClipReview.ts, visionReviewProviders.ts:40-135 |
| FT-SYS_AI_PROVIDERS-02 | Text requests through Claude Code, Codex and Gemini CLI, with picture checks through Claude | Fully implemented | KEEP | Run in an empty temp folder with tools off or read-only, with size, time and cancel limits. | electron/claude-text.js, electron/codex-text.js, electron/gemini-text.js |
| FT-SYS_AI_PROVIDERS-03 | Find installed CLIs and choose the model the login offers | Fully implemented | KEEP | Windows shims are handled and tested. | electron/agent-binary.js, electron/agent-models.js |
| FT-SYS_AI_PROVIDERS-04 | Sign in to an agent from Settings | Broken | IMPROVE | Does nothing visible on Windows. | electron/local-agents.js:505-514, src/components/ApiKeyModal.tsx:776 |
| FT-SYS_AI_PROVIDERS-05 | Check candidate agents | Partially implemented | KEEP | Only the 'found' step exists, which the screen says honestly and matches the owner's decision. | src/components/AgentCandidates.tsx |
| FT-SYS_AI_PROVIDERS-06 | Detect, sign in, prompt, stop local agents, answer permission questions, choose folders, see activity | Unable to verify | INVESTIGATE | The renderer wrapper is sound, but the Electron side was not read. | src/services/localAgentsService.ts:77-201 |
| FT-SYS_AI_PROVIDERS-07 | Add, edit, test and remove custom text, image, video and voice endpoints | Fully implemented | KEEP | Saved to storage with host approval; a key is dropped when the address moves to another server. | src/components/CustomEndpointsSection.tsx, src/services/customEndpoints.ts |
| FT-SYS_AI_PROVIDERS-08 | Quick add presets, import from file, paste or link, and generate a mapping with AI | Fully implemented | KEEP | Imports refuse keys and unknown fields and open in the form for review. | src/components/EndpointImportPanel.tsx, src/services/endpointImport.ts, src/services/endpointGenerator.ts |
| FT-SYS_AI_PROVIDERS-09 | Fetch a provider's model list and add chosen models | Fully implemented | KEEP | Sends no prompt and masks the key in errors. | src/components/ProviderModelFetch.tsx |
| FT-SYS_AI_PROVIDERS-10 | Add a custom API in one short form | Partially implemented | IMPROVE | Saving works but a failed test is hidden. | src/components/AddCustomApi.tsx:72 |
| FT-SYS_AI_PROVIDERS-11 | Run images, clips and voice on a custom endpoint | Fully implemented | IMPROVE | Results are saved and usage recorded; queued jobs cannot be resumed. | src/services/endpointGenerate.ts, src/services/endpointRunner.ts |
| FT-SYS_AI_PROVIDERS-12 | Configure the main self-hosted or VEO Studio video connection | Fully implemented | KEEP | Loopback only, validated on save, kept by owner decision. | src/components/MainVideoConnection.tsx, src/services/customVideoAdapter.ts |
| FT-SYS_AI_PROVIDERS-13 | See what each task can do now and search providers and endpoints | Fully implemented | KEEP | Counts only saved keys and says so. | src/components/AiProvidersOverview.tsx, src/services/aiReadiness.ts |
| FT-SYS_AI_PROVIDERS-14 | Write, improve and analyse scripts (generate, edit selection, script doctor, next plot points, styles, guidelines) | Fully implemented | KEEP | Gemini or Replicate request, parsed answer returned to the calling page; saving happens in the callers. | src/services/geminiService.ts:2050-2430 |
| FT-SYS_AI_PROVIDERS-15 | Break a script into characters, places, scene wall, storyboard shots and Director shot lists | Fully implemented | IMPROVE | Works with fallback models and batch warnings; several helpers silently cut the script short. | src/services/geminiService.ts:1890-2040, src/services/geminiService.ts:4340-4831 |
| FT-SYS_AI_PROVIDERS-16 | Make pictures with Gemini (Nano Banana 2 and 2.1, 3 Pro, Nano Banana 3, with references or sketch, edit, poster) | Fully implemented | IMPROVE | Works, but a failed reference picture is silently replaced by one without references, and some calls are not in the cost ledger. | src/services/geminiService.ts:525-690, src/services/geminiService.ts:3656-3790 |
| FT-SYS_AI_PROVIDERS-17 | Make video with Gemini Omni Flash, or Veo through Replicate | Fully implemented | IMPROVE | Omni is one long request with no Stop and no way to pick it up again. | src/services/geminiService.ts:487-545 |
| FT-SYS_AI_PROVIDERS-18 | Speech from text with Gemini, transcription and word timings | Fully implemented | KEEP | Request built, WAV returned and usage recorded for speech. | src/services/geminiService.ts:3963-4000 |
| FT-SYS_AI_PROVIDERS-19 | Watch a video: review a take, compare takes, neurocinematics analysis | Fully implemented | IMPROVE | The 60 second upload limit fails larger videos. | src/services/geminiService.ts:728-750, src/services/geminiService.ts:2950-3100 |
| FT-SYS_AI_PROVIDERS-20 | Stop retrying when the Gemini quota is gone and say when it returns | Fully implemented | KEEP | Clear classification of per-minute and used-up quota. | src/services/geminiRetry.ts:28-148 |
| FT-SYS_AI_PROVIDERS-21 | Replace a model name Google no longer serves | Fully implemented | IMPROVE | The swap is only written to the console, not shown to the user. | src/services/geminiModelFallback.ts:65-103 |
| FT-SYS_AI_PROVIDERS-22 | Use a local or hosted text model instead of Gemini | Fully implemented | IMPROVE | Only generateContent is rerouted; picture, speech and video calls of a local-only user still go to Google with a dummy key. | src/services/localLlmService.ts:500-590 |
| FT-SYS_AI_PROVIDERS-23 | Test key records free 'credentials checked' evidence | Fully implemented | KEEP | Only free checks are recorded. | src/services/keyCheckEvidence.ts:30-64 |
| FT-SYS_AI_PROVIDERS-24 | Make and edit pictures with Replicate models (Flux, Qwen, Seedream, Nano Banana, GPT Image, Z-Image, ControlNet, inpaint) | Partially implemented | IMPROVE | Works through one job runner, but several results stay as expiring web addresses and fallbacks drop inputs. | src/services/replicateService.ts:272, src/services/replicateService.ts:1615 |
| FT-SYS_AI_PROVIDERS-25 | Upscale pictures and videos, restore faces, remove background, depth maps, frame interpolation, stem separation | Fully implemented | IMPROVE | Callers exist; Real-ESRGAN keeps only the temporary address, and the fallback payload shapes are guesses. | src/services/replicateService.ts:2208, src/App.tsx:9202 |
| FT-SYS_AI_PROVIDERS-26 | Make video with Replicate (Veo, Wan, Seedance, Kling, LTX, P-Video, OmniHuman, character swap with consent) | Fully implemented | KEEP | Videos are downloaded, cost is recorded and a timed-out job is picked up again. Not run live. | src/services/replicateService.ts:2757, src/services/replicateJob.ts:96 |
| FT-SYS_AI_PROVIDERS-27 | Make pictures and video with Grok | Unable to verify | INVESTIGATE | The video reply reader probably misses the result address; grok-2-image as the picture model should also be checked. | src/services/xaiService.ts:136 |
| FT-SYS_AI_PROVIDERS-28 | VEO Studio: local engine pictures and video, online API with uploads and voices, plan limit and job list | Fully implemented | IMPROVE | Well validated; job polling needs to survive a hiccup. | src/services/veoStudioVideo.ts:59, src/services/veoStudioOnline.ts:200, src/services/veoStudioPlanLimit.ts:33 |
| FT-SYS_AI_PROVIDERS-29 | Choose who writes pipeline text (Gemini, local or hosted, Codex, Claude Code, Gemini CLI), with a per-project override and no paid fallback | Fully implemented | KEEP | Explicit choice, sign-in check, cancel and structured output check. | src/services/pipelineTextService.ts:278 |
| FT-SYS_AI_PROVIDERS-30 | Choose who checks pictures (Gemini, Claude Code or a hosted model) | Fully implemented | KEEP | No silent fallback and the key is removed from error text. | src/services/pictureCheckProvider.ts:183 |
| FT-SYS_AI_PROVIDERS-31 | Readable errors, failure types and retry advice | Fully implemented | KEEP | One place turns provider replies into plain sentences. | src/services/providerFailure.ts, src/services/providerErrorText.ts |
| FT-SYS_AI_PROVIDERS-32 | List, add, test and select custom endpoints | Unable to verify | KEEP | Tool layer read only. | src/mcp/modules/endpointTools.ts |
| FT-SYS_AI_PROVIDERS-33 | Search the web with the user's Brave key | Unable to verify | KEEP | Request code read; callers not traced. | src/services/braveSearchService.ts:110 |

## How data moves

- Frames and reference pictures go to the chosen provider; the verdict is parsed strictly and cached in history.
- Prompt goes to the CLI on stdin; the answer is read from stdout and returned to the caller. No login files are read for tokens.
- Prompts go to the Electron bridge; events come back to the page; published tools are called through registerStudioTools.
- Endpoint records and keys go to localStorage; requests go through localHttp for local addresses and the page fetch plus desktop bridge for https; media returns as data or blob addresses into the media library.
- Keys come from localStorage (or process.env, which the build replaces with an empty object). Prompts, pictures and videos go to Google, Replicate, a hosted provider or a local server. Results return as data or blob URLs to the calling page. Some calls write a usage entry.
- Prompts and pictures (as data addresses) go from the pages to the provider with keys read from encrypted storage; results come back as blob, data or web addresses, go to the media bin or shot, and usage goes to the cost ledger. Choices are saved in localStorage.
- Tool > endpoint settings.
- Query and key go to api.search.brave.com; results are normalised.

## Works well, keep

- Strict parsing of answers
- A failed review falls back to the still review
- Readable error sentences
- No tokens are touched
- A tool call that arrives after the caller gave up is not run
- Result links and request paths are kept on the endpoint's own server or checked
- A key is never sent to a different origin
- Request summary shows whether the start frame was sent
- Quota errors stop at once with a plain sentence
- The test-server address override only accepts this computer, so the key cannot be redirected
- Structured answers use schemas and an empty review is never read as score 0
- Local model answers have JSON fallback and clear errors
- Replicate creates a second paid job only when the first certainly was not made (refused input or busy).
- Timed-out Replicate jobs are remembered and reused.
- Character swap cannot be sent without the consent answer.
- Selecting an outside voice server needs confirm and speaking is gated later
- Clear message when the key is missing

## Missing

- A visible message when the chosen model failed
- A check that the login works before a long job
- Resume or look up of a queued job by id
- Several reference pictures or an end frame on generic endpoints
- A notice when a picture was made without the references
- Stop for long Omni video and Gemini picture requests
- A notice when a script was cut before analysis
- Every finished result saved to disk at once, so nothing depends on a provider's temporary link.
- A list of running or unfinished paid jobs with 'fetch result' for VEO Studio and Grok.

## Improvements, best first

- Drop temperature for models that reject it
- The review assumes a 6 second clip (ProjectHubWorkspace.tsx:3961); read the real length
- Fix the Windows sign-in button
- Share the fal job ledger with endpoint and BytePlus jobs
- Show the job id in every polling error
- Fail, or ask, instead of the silent no-reference fallback
- Scale the upload timeout with file size
- Record usage for poster, image edit and text calls
- Give a clear 'needs a Gemini key' message for interactions and embedding calls
- Download all Replicate outputs.
- Resume support for VEO Studio and Grok through the job ledger.
- Replace the guessed payload shapes with each model's documented schema (also removes silent dropping).
- Catch network errors so the function returns ok:false like other failures

## Tests

- Arguments, errors, cancel and picture messages are tested with fake processes; no real CLI run.
- localAgentsService has 5 tests.
- Named tests cover endpoints, runner, import, presets, usage and video adapter; contents not opened.
- Tests exist for geminiRetry, geminiModelFallback, geminiInteractions, geminiBaseUrl, localLlmService and keyCheckEvidence (names only checked). I saw no geminiService test file in src/services, so the fallback picture, upload and parsing paths are likely not covered.
- Good: tests exist for the Replicate single-job rule, VEO Studio files, pipeline text, picture checks and error handling. Missing: any xAI test, a test that outputs are downloaded, a poll-hiccup test for VEO Studio.
- endpointTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0392 | P2 | 'Save and test' for a custom API hides a failed test and reports success | confirmed | src/components/AddCustomApi.tsx:72 |
| F-0393 | P2 | With Google models set to Replicate, script steps ignore the chosen text model and send no answer form | one reader only | src/services/geminiService.ts:2290 |
| F-0394 | P2 | A failed reference picture is silently replaced by one made without the references, sketch or chosen model | confirmed | src/services/geminiService.ts:3750 |
| F-0395 | P2 | A refused input on Replicate is sent again with pictures and settings removed, without telling you | one reader only | src/services/replicateService.ts:2765 |
| F-0396 | P2 | A single failed status check loses a running VEO Studio (local engine) job, and the pictures cannot be stopped or resumed | confirmed | src/services/veoStudioVideo.ts:70 |
| F-0397 | P2 | Choosing gpt-5-nano for clip review or ranking is likely rejected because of temperature: 0 | one reader only | src/services/visionReviewProviders.ts:91 |
| F-0398 | P2 | Choosing a Claude model for the clip review or reference ranking always fails | confirmed | src/services/visionReviewProviders.ts:112 |
| F-0619 | P3 | The agent 'Sign in' button does nothing on Windows | confirmed | electron/local-agents.js:513 |
| F-0620 | P3 | With only a local text model, voice, Nano Banana 3 and Omni video send the prompt to Google with a dummy key | one reader only | src/services/localLlmService.ts:565 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
