# Model providers and the catalog

## Where a model comes from

| Provider | Auth | Used for |
|---|---|---|
| Google (Gemini / Imagen / Veo) | API key | Script, prompts, Imagen, Nano Banana, Veo |
| Replicate | API key | Flux, Z-Image, Qwen, upscaling, Lyria, Demucs, P-Video |
| fal.ai | API key | Most video models (Kling, Seedance, Wan, LTX, MiniMax, PixVerse, Grok, FLUX.3), GPT Image, Seedream, Krea 2 / 3, Ideogram, FLUX.3 |
| MachGen | `MGA_<key_id>:<secret>` | MiniMax H3 Turbo and H3, LTX-2.3 Pro, Vidu Q3 Turbo, Wan 2.2 A14B (video); FLUX.2 dev, HiDream O1 (images) |
| Higgsfield | `KEY_ID:KEY_SECRET` | Soul / Soul Cinema / DoP, and a **second host** for the shared vendor models |
| Midjourney | your account via Jeff (browser agent) | Concept and storyboard images |
| Anthropic Claude | API key | Text and planning, through Anthropic's OpenAI-compatible endpoint (tool calling may be limited; the Claude Code agent below is the full route) |
| OpenRouter | API key | One key for many text models (Llama, Gemini, Claude, GPT, DeepSeek, Qwen and more) |
| DeepSeek, Kimi (Moonshot), GLM (Z.ai), Mistral | API key each | Text and planning, through their OpenAI-compatible endpoints |
| Sonauto | API key | Music: Sonauto v3 full songs |
| Sonilo | API key | Video-to-music and video-to-sound-effects (the Sonilo nodes in Node Space) |
| Deepgram | API key | Speech to text (Nova-3) with word times and speakers, for subtitles and captions: choose it under Subtitle transcription |
| Claude Code / Codex | their own CLI login | Assistant agents |
| Ollama / LM Studio | none (local) | Every text feature, when chosen in Local AI ([docs](local-ai.md)) |
| ComfyUI (local) | none, Hugging Face token for gated downloads | Open-weights image and video models from the Local AI catalog |
| Draw Things (local) | none | Images with the model loaded in Draw Things |

The hosted text providers (Anthropic Claude, OpenRouter, DeepSeek, Kimi, GLM, Mistral) each have a key card with **Fetch models**, which lists the models your key can use; choose one under **Models → Use for text and planning**. Most providers here are built from their published API documents and have not yet been run with a real key: the **Models** tab shows, for every model, whether its output has been checked.

## Keys

**Settings → AI providers** has five tabs and opens on **Overview**: a tile for each task (images, video, voice, music, subtitles, text) that says whether it can run now, a "Needs attention" list, and a search box for providers, models and endpoints. Only saved keys count there. The other tabs are **Connect** (the keys), **Custom endpoints**, **Defaults** and **Models**. Every tab stays loaded, so a key typed on one tab is kept when you open another, and the one **Save** button saves them all.

**Settings → AI providers → Connect** has one card per provider that keeps its own key, grouped by what
they do (all-round; images and video; voice, music, sound and subtitles; 3D worlds; text and planning; research and
stock media), with **Get a key**, **Test key** where a free check exists (Gemini, Replicate, ElevenLabs, xAI) and
**Fetch models** for hosted text providers. Keys on these cards are saved with the page’s **Save** button. Providers
without a card (for example MiniMax voice, which uses the Replicate key, or providers that are not wired yet) are listed
under **Providers without a key card**. The list of models is on the **Models** tab.

## Custom endpoints (your own or self-hosted APIs)

**Settings → AI providers → Custom endpoints** holds one list of APIs you add yourself, of four types: text, image,
video, and voice & audio. There can be several of each. For each one you give a name, a base URL, a key (optional for a
server on your own computer or network), a request format and its model ids; **Test**, **Edit** and **Remove** are on
the card.

An image or video endpoint with several models has a **Default model**. On its own it is only the model a picker starts with once Settings → Defaults is set to a custom endpoint, so the form also has a tick, **Start new pictures (or clips) on this model**: it sets Defaults to this endpoint and model when you save. Choosing a Default model ticks it for you; untick it to leave Defaults as it is.

- **OpenAI-compatible**: text uses `POST chat/completions`; image `POST images/generations`; voice `POST audio/speech`;
  video `POST videos`, then `videos/{id}` and `videos/{id}/content`. An image can take one reference picture and a video
  one start picture (see below). The image,
  voice and video shapes are built from the documented API and have not been run against a paid service.
- **Custom JSON**: you give the submit path, a JSON body with `{{placeholders}}` and the names of the fields in the
  answer, plus a status path for queued jobs. A video endpoint whose body has `{{audioBase64}}` (and `{{audioMimeType}}`)
  is an **avatar** endpoint: it takes a start picture and a voice track, and is offered on the Avatar page only, not on
  Make Video, the Project hub, Node Space or the Bulk queue. Not run against a real avatar service yet.

**VEO Studio online** (`https://api.veostudio.net/v1`, [its API docs](https://veostudio.net/docs/api)): add it as an
OpenAI-compatible image, video or voice endpoint with your key. The editor recognises the address
(`src/services/veoStudioOnline.ts`) and sends VEO Studio's own requests, offering only the models of that type (Nano
Banana; Veo 3.1 Lite at 4, 6 or 8 seconds and Omni 10 at 10; one Voiceover model). Voice needs at least 20 characters;
the voice is the endpoint's voice name, or `en-us-andrew`. It has no text API. Pictures are uploaded first (`POST uploads`,
PNG, JPG or WebP up to 8 MB): Make Image sends up to 5 reference pictures; Make Video sends a start frame, a start and an
end frame (Veo 3.1 Lite only), or element references (up to 3 with Veo 3.1 Lite, then 8 seconds; up to 10 with Omni 10),
not frames and references together. A frame of another shape is cut to the clip's shape from the middle. The Bulk queue
sends a start frame. Picture uploads are only unit-tested so far.
The options a saved endpoint keeps (Settings, AI providers, shown for this address) are sent only where the API takes them: quality 1080p and auto rewrite (video; 1080p is Veo 3.1 Lite only), thinking low, medium or high (Nano Banana 2.1 only), and for voices the voice type (premium, global or standard), a speed from 0.5 to 2 (global and standard), and instructions (premium, up to 400 characters). The video mode (text, start frame, frames or ingredients) is sent with each video. A job the user cancels while it is queued is also cancelled on VEO Studio (POST cancel). The Test button checks the account, and for a voice endpoint the voice list. Listing and deleting finished jobs, and the job list, are available in the editor as calls but have no button yet. Not run with a real key yet. It is separate from the VEO Studio desktop app's local API Engine, described below.

Test sends no prompt (it asks for the model list, or only whether the server answers). Paths stay on the endpoint's own
server and the key is never sent anywhere else. On the desktop an internet address must be https, and you are asked once
to allow its host. Endpoint models appear in the Settings default pickers, Make Image, Make Video, the Bulk queue, the
Voice page (Custom server → Saved voice endpoint) and, for text, under Models → "Use for pipeline text". Project
Hub (Concept, Storyboard, Marketing, Filming and shot voiceovers) and the Model and Video nodes of Node Space offer them
too; Auto never picks one. With a reference picture an OpenAI-compatible image request goes to `POST images/edits` as a
form with one `image` file, and a video request sends its start picture as `input_reference`, redrawn at the clip size;
a server without these answers with its own error. The picture requests are built from the documented API and have not
been run against a paid service. The older **main video connection** below stays a separate choice.

## Default providers and self-hosted video

In **Settings → AI providers → Defaults**, choose a starting provider for
text, image, video, voice, and music. Image and video can start from Gemini, fal.ai, Replicate, xAI, MachGen, Local ComfyUI, a custom endpoint, or Auto; only providers whose models Make Image or Make Video can run are listed. Image and video also allow a specific model
within the selected provider (any model of that provider that Make Image or Make Video can run, the same ones the **Models** tab lists;
the Project hub uses it when it knows the model, and the provider's preset when it does not); ElevenLabs has an optional voice-model ID default, and a voice endpoint of your own can be the default voice (**Your voice endpoint**, with the endpoint to use).
The voice default lists every engine of the Voice page (ElevenLabs, MiniMax, the free Edge voices, Azure, Windows, local voices, Gemini, and your own endpoint). The engines that need no key, or whose key is set on the Voice page, show as "not checked" on the Overview tab. The Sound page still speaks through ElevenLabs, MiniMax or a voice endpoint.
These are starting choices, not a replacement for
every specialized model: a saved project choice or a manual workspace choice wins.
Sound's manually selected voice and music providers are remembered separately for
each project on this device, as is a manually entered ElevenLabs model ID;
projects without a choice follow the current defaults.
Open image, video, Project Hub, and Sound workspaces pick up changed defaults
without replacing an explicit project selection.

For the main self-hosted video server, select **Custom self-hosted video** as the video
model or choose it manually in Video Generation or Project Hub. Enter the server's base
URL and JSON request/response mapping under **Custom endpoints → Main video connection**.
The mapping supports a direct video response or an asynchronous job with a status
endpoint and a download URL/path. A host address alone is not enough to infer
those fields; use the server's actual API contract. The desktop app sends local
requests through its Electron bridge. Browser-only use may require CORS support
from the server. If the server supports different clip lengths, set its supported
durations in the same mapping; both video workspaces use that list.

To check default selection in the UI, run `npm run test:provider-defaults:ui`
(requires Google Chrome). The smoke test verifies live default changes,
project overrides in Image, Video, Project Hub, and Sound, and custom-video selection.

### VEO Studio local API

In the desktop editor, open **Settings → AI providers → Custom endpoints → Main video connection**
and select **Request format → VEO Studio**. Copy the base URL from VEO Studio's API page,
including `/v1` (for example `http://127.0.0.1:38108/v1`; VEO Studio v1.5.x used port 51008), and enter its API key locally.
The editor fills in port 38108 when you pick the VEO Studio API type, and its first-run check looks for VEO Studio on both ports.
Start VEO Studio's API Engine on the same computer. Select **Custom self-hosted video**
as the default video provider or choose it manually in Video Generation or Project Hub.

The VEO profile submits a single clip to `POST video/text`, or `POST video/image` when
a starting image is supplied as a PNG/JPEG/WEBP data URI. It supports 4, 6 and 8 second
clips, 16:9 or 9:16, and 720p or 1080p. VEO Studio manages the video model automatically.
The VEO preset starts at 1080p, and both video workspaces start at 8 seconds when
VEO is selected. You can still choose 4 or 6 seconds or change the saved quality.
It polls `GET jobs/{job_id}` every 15 seconds by default, waits for `done: true`, and
requires `success: true` before downloading. Failures and polling limits are reported
without automatically resubmitting a potentially chargeable generation.

Authenticated API calls remain on the configured loopback origin. VEO's signed
`download_url` is downloaded by a separate desktop bridge with **no API key or cookies**.
It permits the observed Google Flow media host `flow-content.google` (exact host),
plus HTTPS Google media hosts (`storage.googleapis.com`, `googleusercontent.com`,
`googlevideo.com` and their subdomains), rechecks every redirect, limits redirects to
five, and limits each download to 256 MB and five minutes. Other hosts are rejected.
The generic JSON adapter retains its original same-origin download policy.

Browser-only generation is not supported by the VEO profile. First/last-frame,
ingredients, batch generation and VEO image-generation endpoints are not exposed by
this video integration. Verify generation, playback and saving in an actual project
before treating a new VEO server/version as validated.
If polling or downloading fails after a job was submitted, use **Resume an existing
VEO job** in Video Generation with the displayed job ID to retry without submitting
another generation. Keep the original prompt and duration for the recovered clip's metadata.

## The video catalog (`src/services/falVideoCatalog.ts`)

Vendor-namespaced fal endpoints share one request shape (`prompt`, a start-image field,
optional end frame, `duration`, `aspect_ratio`, `resolution`, an audio switch). A catalog
entry declares the paths and exactly which fields the endpoint accepts — fal rejects unknown
fields — and `generateVideoWithFalCatalog` builds the request from it. Adding a fal model is
one entry, not a new function. Field names were checked against fal's model pages
(duration as string for Kling 3 / Hailuo / LTX, `start_image_url` vs `image_url`, resolution enums).

Entries today: Kling 3.0 Standard and 4K, MiniMax H3, Hailuo 2.3, PixVerse 6, LTX 2.5 Pro,
Wan 3.0, Wan 3.0 Prime and MAGI-2 (`sand-ai/magi-2`, text and image to video, 4 to 30 s at 1080p; its
reference-to-video endpoint is not built because its field names were not readable). Costs in the pricing table are generated from the same entries.

## MachGen (`src/services/machgenService.ts`)

[MachGen](https://www.machgen.ai) serves open-weights models on its own fast inference
stack. The app calls its REST API directly with the key from Settings (it never goes
through the hosted proxy, so hosted credits do not apply):

- `POST /api/v0/upload` uploads a start/end frame or reference and returns an
  `artifact_path`, used as `@input/<artifact_path>` in `src_image_urls`.
- `POST /api/v0/generate` takes `model`, `task_type` (T2V, I2V, R2V, T2I, I2I), `prompt`
  and `video_config` (`duration_secs`, `height`, `aspect_ratio`, `fps`, `audio`) or
  `image_config` (`width`, `height`), and returns a `task_id`.
- `GET /api/v0/tasks/{id}` is polled until `COMPLETED` or `FAILED`; the result is
  downloaded with the key into a local blob.

**MiniMax H3 Turbo** is the fast, cheap default: 480p or 768p, 16:9 / 9:16 / 1:1 / 4:3 /
3:4 / 21:9, 5–15 s at 24 fps with native stereo audio, $0.02/s ($0.01/s promotion until
Nov 1, 2026). With a start frame it runs image-to-video; an end frame is used as the
last frame. In Video pick "MiniMax H3 Turbo (MachGen, fast, audio)".

## Higgsfield as an alternative host (`src/services/higgsfieldService.ts`)

Same queue pattern as fal (`POST /{model}` → `request_id` + `status_url`; poll until
`completed`; the status payload carries `images[]` / `video`). Differences:

- Auth header `Key <id>:<secret>`; create keys at console.higgsfield.ai.
- **Inputs must be uploaded first**: `POST /files/generate-upload-url` → `PUT` to the presigned
  URL → pass `public_url`. No data URIs. The service does this transparently.
- Billing in credits; failed / moderated requests are not charged; outputs kept ≥ 7 days.
- Rate limits are concurrency-based per account and return `400` with a message, no `Retry-After`.
- Their public OpenAPI lists only Soul, Kling 2.5 Turbo and Hailuo 2.3; the rest of the console
  catalog (Soul 2, Soul Cinema, DoP, Kling 3, MiniMax H3, Seedance 2.5, Wan 3, LTX 2.5,
  PixVerse 6) uses the ids seen in the console — marked `verified` only where the spec confirms
  them. If Higgsfield renames an id, only `HIGGSFIELD_VIDEO_PATHS` changes.
- Nothing in their docs restricts third-party apps.

`videoCatalogRouter.ts` picks the host: Settings → Higgsfield → *Video host* (Auto / fal.ai /
Higgsfield). Auto prefers fal when a fal key exists. Higgsfield-only models (DoP, Soul) always go
to Higgsfield.

## Gemini model names

Google renames models (preview suffixes, new generations) and not every key sees every model. Every Gemini client goes through `withModelFallback` (`geminiModelFallback.ts`): on a 404 "model not found" it lists the models the key can use, picks the closest one of the same family (flash / pro / image) and retries once; the substitution is cached for the session and logged as a warning.

## Prompt shaping

Every call passes through `adaptPromptForModel` (`src/services/promptStyle.ts`) — see the
header comment there for the per-family rules. Hailuo/MiniMax models get bracketed camera
commands, Kling short action + separate camera sentences, and so on; Soul is prose.

## Choosing the model for a job (plan 107)

Two jobs use a model you choose: **Pipeline text** (script, analysis, shot planning, concept writing, reviews) and **Picture checks** (Check frames, the continuity review, the photoreal check, burst analysis, the picture questions in QA and the Assistant). Both are chosen in one place: **Settings, AI providers, Models**.

- The two cards at the top show what each job uses now and whether it is ready.
- Each model row has **Use for pipeline text**. A model that can read pictures also has **Use for picture checks**. A row with no saved key is greyed out and says so.
- **Test text** and **Test pictures** send one tiny request to that model with your own key and show "worked" with the date, or the reason it failed (a wrong key, no picture support, the server not reachable). Pictures sends a small red square and passes only if the model says red. A test uses a few tokens of your own account.
- Above the registry list are the connections that are not registry rows: **Gemini** (your key), the **sign-in agents** (Claude Code, Codex, Gemini CLI) and the models installed on **this computer** (Ollama or LM Studio).
- **Add custom API** saves a service that speaks the OpenAI chat format (DeepSeek, Kimi, Qwen, GLM, Grok, Mistral, Llama hosts such as Together, Groq or OpenRouter, or your own server) as an ordinary custom endpoint. Tick "can read pictures" to offer its model for Picture checks.
- **Agents** and **On this computer** only show the choice and link to Models; they no longer have their own pickers. Agents also lists other command-line tools you may add (candidates, none confirmed); "Check it" only looks for the command on this computer and never runs it.
- A film can use its own pipeline text model: **Setup, Pipeline text for this film**.
- If the chosen model fails, the task says so. The Studio never switches provider or billing by itself, and a picture check set to another model is never sent to Gemini.
- New hosted models show as not verified until a real request with your key succeeds.
