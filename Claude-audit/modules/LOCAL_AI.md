# LOCAL_AI

## What it is for

Offline voices (Kokoro), offline transcription (Whisper) and speaker tools, run in separate worker processes in the desktop app.

Main-process bridge to local model servers, model downloads and ComfyUI launch approval.

Local text servers (Ollama, LM Studio), local ComfyUI image and video models, and detection of local apps.

Settings panels for local text models, ComfyUI image and video models, and Draw Things.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-LOCAL_AI-01 | Install the offline voice into a chosen folder and speak with it | Fully implemented | KEEP | Checksummed download, free-space check and isolated worker; not run here. | electron/local-voice.js, electron/local-voice-worker.js, src/components/LocalVoicePanel.tsx:30 |
| FT-LOCAL_AI-02 | Install Whisper and transcribe offline with a chosen size and language | Fully implemented | KEEP | Traced from the page to the worker and back, cancel between parts. | electron/local-whisper.js, src/services/localWhisper.ts:61 |
| FT-LOCAL_AI-03 | Find who speaks when, fingerprint voices and check voice drift | Fully implemented | KEEP | Traced to the worker; accuracy on the owner's languages is pending recordings. | electron/local-speaker.js, src/services/localSpeaker.ts:77 |
| FT-LOCAL_AI-04 | See the list of voice models | UI only | INVESTIGATE | It lists models and nothing is downloaded or run from it. | src/components/VoiceModelsPanel.tsx:18 |
| FT-LOCAL_AI-05 | Talk to Ollama, LM Studio, ComfyUI and other local servers | Fully implemented | IMPROVE | Works with one retry on transport errors; the local-address test is too wide. | electron/local-ai.js, electron/local-ai-utils.js:31 |
| FT-LOCAL_AI-06 | Download, check and delete local model files | Fully implemented | IMPROVE | Resumable and host limited; the models folder is taken from the page. | electron/local-ai.js:179-320 |
| FT-LOCAL_AI-07 | Install voice model packs | Fully implemented | KEEP | Pinned hashes, disk space check and cancel. | electron/local-models.js |
| FT-LOCAL_AI-08 | Approve the exact ComfyUI start command | Fully implemented | KEEP | A native dialog approves the exact command line. | electron/comfyui-launch-approval.js |
| FT-LOCAL_AI-09 | Detect local apps and list, download or delete Ollama models | Fully implemented | KEEP | Short probes and streamed download with cancel. | src/services/localSetupService.ts:55-75, src/services/localLlmService.ts:150-300 |
| FT-LOCAL_AI-10 | Download and delete ComfyUI model files | Fully implemented | KEEP | Resumable through the desktop bridge; delete asks first and keeps shared files. | src/services/localModelService.ts:118-205, src/components/LocalAiSections.tsx:375-377 |
| FT-LOCAL_AI-11 | Make a picture or video with a local ComfyUI model | Fully implemented | IMPROVE | Works by reading; Stop does not stop ComfyUI. Not run. | src/services/localModelService.ts:241-349 |
| FT-LOCAL_AI-12 | Connect to Ollama or LM Studio, test, download and delete text models | Unable to verify | KEEP | Code is wired; needs a local server to prove. | src/components/LocalAiSections.tsx:60-200 |
| FT-LOCAL_AI-13 | Set the Draw Things address and check it | Unable to verify | KEEP | Apple only; owner is on Windows. | src/components/LocalAiSections.tsx:483 |

## How data moves

- The page decodes audio to samples and sends them by IPC; main starts a utility process; models live in a chosen folder; results go back to the page and into Media Bin items or transcripts.
- Page requests go by IPC to the main process, which calls local addresses; downloads are written under the chosen models folder.
- Prompt and reference pictures go to the local server; the result comes back as a local view address. Settings are kept in localStorage.
- Addresses and choices in browser storage; model files written to the chosen ComfyUI models folder.

## Works well, keep

- Checksummed downloads
- A model crash does not take down the editor
- Free and needs no key
- Traversal outside the chosen folder is refused
- The Hugging Face token is not sent to other hosts
- Checks for missing ComfyUI nodes before queuing
- Turns the prompt enhancer off when its file is missing
- Deleting a model keeps files another installed model uses
- Delete actions ask first

## Missing

- Real cancel of a queued or running ComfyUI job
- Free disk space check was not seen in the panel

## Improvements, best first

- Say on screen that the speaker tools are weaker on non-English speech (the note exists in speakerThreshold.ts)
- Let the main process keep the approved models folder instead of trusting the page for download and delete
- A complete .part file should be finished rather than resumed, which would answer HTTP 416
- On Stop call ComfyUI /interrupt or delete the queue item
- Shared download state
- Store the token securely

## Tests

- local-voice, local-whisper and core modules have unit tests; real model runs are not covered.
- Named tests cover request retry, URL utils, voice packs and launch approval.
- localLlmService and localWorkflowFill tests exist by name; localModelService has none that I saw.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0221 | P2 | Local AI document describes a choice that no longer exists | confirmed | docs/local-ai.md:14 |
| F-0222 | P2 | Re-opening Local AI during a model download shows Download again and then reports the model is ready | one reader only | src/components/LocalAiSections.tsx:332 |
| F-0223 | P2 | The Hugging Face token is saved as plain text, unlike other keys | confirmed | src/services/localModelService.ts:38 |
| F-0224 | P2 | Stop on a local ComfyUI generation does not stop ComfyUI | confirmed | src/services/localModelService.ts:293 |
| F-0225 | P2 | Connecting ComfyUI chooses a VAE and a text encoder by itself, which can break the default workflow | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:1953 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
