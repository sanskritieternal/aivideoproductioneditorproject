# Plan 107: one place to choose models, and more models for text and picture checks

Status: Built 2026-12-26 on branch claude/models-in-one-place (stages 1 to 5c's registry; stage 6, the live checks with the owner's keys, is not done: see tracker/OWNER_TODO.md). Candidate CLIs are not added: none was confirmed.

Source: owner request 2026-12-26 (Settings, Agents). Tracker: APP-1102.

Mockup: [107-models-in-one-place.html](mockups/107-models-in-one-place.html) (five screens: the Models tab, Agents and On this computer as status only, Add custom API, and the per-film choice).

## Decided by the owner (2026-12-26)

- **One place to choose models: AI providers, Models.** It already lists 180 models. Each job (pipeline text, picture checks) is set there; nothing else sets it.
- **Agents and On this computer keep only status and sign-in**, and show the current choice read-only with a link to Models. Their pickers ("Pipeline text provider", "Picture checks", "Use globally for text") go, so two pages can never disagree.
- **AI providers, Defaults stays separate** (default image, video and voice models). Models adds the text and picture-check jobs. Stage 1 opens Defaults first and reports what it holds; if it also sets text, that setting moves to Models.
- **A project can still use its own model**: Setup keeps its per-project text override and the Filming vision review choice. Models sets the global one.
- **3D libraries is not an AI choice** and does not change.
- **More agents come as a registry (added 2026-12-26).** The three sign-in agents are a fixed table in `electron/local-agents.js` (command name, login command, login hint; Gemini CLI is "direct" because it speaks the agent protocol itself). The table becomes the one list that the Agents page and Models read, so a new CLI is mostly one entry. Each CLI is added only after a check, one at a time, and only the ones the owner actually uses.
- **Control from outside stays as it is.** It lets outside tools drive the editor and does not choose a model. A later small addition is one-click connect for Cursor, VS Code and Gemini CLI (today a manual config).

## What the owner asked for

On Settings, Agents:

- **Pipeline text provider** (the model that does text-only pipeline work: script, analysis, shot planning, concept writing, reviews) offers five fixed choices today: Gemini API, Local / OpenAI-compatible, Codex CLI, Claude Code, Gemini CLI.
- **Picture checks** (Check frames, the continuity review, the photoreal check, burst analysis, the picture questions in QA and the Assistant) offers two: Gemini and Claude Code.
- Add Kimi, Qwen, DeepSeek, GLM, Llama, Grok and Mistral, by API key and by sign-in.
- Also: saved custom endpoints, OpenAI and Anthropic API keys, a model picker for each provider, and an "Add custom API" form on this page.

## What is already in the app (so this is smaller than it looks)

- `src/services/hostedTextModels.ts` (plan 49) already lists models for OpenAI, Anthropic, OpenRouter, DeepSeek, Moonshot (Kimi), Z.ai (GLM), DashScope (Qwen), Mistral, xAI (Grok) and MiniMax, with their ids and a shared registry record. None has been run with a real key (all `not-verified`).
- `src/services/customEndpoints.ts`, `endpointRunner.ts` (`runEndpointText`) and `endpointGenerate.ts` already run a text request against a saved endpoint (URL, key, model) in the OpenAI chat shape. Keys are kept by `readEndpointKey`.
- Settings, AI providers already holds the keys ("5 of 31 connected") and Fetch models.
- `src/services/visionReviewChoice.ts` and `visionReview.ts` already give the Filming vision review a model list with OpenAI, Anthropic, Kimi and DeepSeek vision models and a per-project choice. It is a separate setting from "Picture checks".
- `src/services/pipelineTextService.ts` has the closed list `PipelineTextProviderId` (five ids) and `normalizeSelection` rejects anything else. `src/services/pictureCheckProvider.ts` has the closed list `gemini | claude-code`.

So the gap is the two selectors, not the providers: they do not read the provider keys, the registry or the saved endpoints.

## What cannot be done as asked

- **Sign-in only exists for tools that have their own command-line login.** Today that is Claude Code, Codex CLI and Gemini CLI, and the app already supports those three. Kimi, Qwen, DeepSeek, GLM, Llama, Grok and Mistral are API-key only unless an official sign-in command exists. Stage 5 checks whether Kimi Code, Qwen Code or Mistral's CLI exist and can answer one text request without tools, exactly as Claude Code does; each one that passes is added the same way as Gemini CLI. None is promised.
- **A hosted model cannot be called "verified" without one live call with a real key.** All new entries ship as `not-verified`, as plan 49 did, and a "Test" button makes the first call.
- **"Llama" has no single maker's API.** It is reached through a host: OpenRouter, Together, Groq, Ollama or LM Studio (local). The list says which.
- **Picture checks only work with models that accept pictures.** The picture list is shorter than the text list: Gemini, OpenAI (gpt-5 family), Anthropic, Kimi vision, Qwen-VL, GLM-4V, Grok vision, Mistral Pixtral, and Llama vision through a host, plus a custom endpoint the person marks as taking pictures. A text-only model is not offered there.

## Design

**Where it lives.** Connecting stays where it is (keys on AI providers, local servers on On this computer, sign-ins on Agents). Choosing moves to the Models tab: a model row gets "Use for" choices (Pipeline text, Picture checks, only where the model can do the job). Choosing a row sets one stored value that every place reads. Agents and On this computer show "Pipeline text: DeepSeek Chat (change in Models)" instead of a picker.

One idea under it: the two jobs list **connections**, and a connection is any of:

| Kind | Examples | Where the key lives | Runs through |
| --- | --- | --- | --- |
| Built in | Gemini API, Local server | as now | as now |
| Sign-in agent | Codex CLI, Claude Code, Gemini CLI (more if stage 5 passes) | the tool's own login | as now |
| Hosted API | OpenAI, Anthropic, DeepSeek, Kimi, Qwen, GLM, Grok, Mistral, OpenRouter | Settings, AI providers (existing) | the endpoint runner, OpenAI chat shape |
| Saved endpoint | anything under Custom endpoints, including the new form | the endpoint's key | the endpoint runner |

A selection stays `{ providerId, modelId? }`. New ids are `api:<providerId>` and `endpoint:<endpointId>`; `normalizeSelection` accepts them when the provider is known, so old saved choices keep working. Each row shows a state chip (Key saved, No key, Signed in, Not signed in, Not tested) and the billing note ("Uses your OpenAI API key and API billing"). The app never switches connection or billing by itself: if the chosen one fails, the task says so (the existing rule).

**Model picker per provider.** Once a connection is chosen (in Models), a second dropdown lists its models from the registry plus "Fetch models" results, plus "Type a model id". The choice is saved as `modelId`. Gemini API, Codex and Claude Code get the same picker with the models they accept (Claude Code and Codex take a `--model` flag; Gemini CLI too).

**Add custom API form** on the Models tab (a short version of Custom endpoints): name, base URL, key, one model id, "takes pictures" tick, Test. It writes a normal saved endpoint, so it also appears on the Endpoints page and everywhere endpoints are listed. No second store.

**Project override.** The existing per-project text override (`PipelineTextProjectOverride`) takes the same ids, so a film can use DeepSeek while the app default stays Gemini.

**Tasks and capability.** Hosted text models are marked for the seven pipeline tasks. Structured output (JSON) is asked for through the response format where the provider has it and otherwise by prompt plus the app's existing JSON repair. A provider that cannot do a task is greyed out for it with a hover reason (existing `supportsPipelineTextTask`).

## Adding an agent (the registry)

Two different jobs, so two switches per agent:

- **Text and picture answers (Models):** needs a command that takes a prompt and prints an answer with no tools and no project files, as Claude Code does for Pipeline text provider today. Offered for Picture checks only if the CLI can be given a picture.
- **Run inside the editor (Agents page):** the agent operates the editor's tools. Needs the agent protocol, either directly or through an official adapter package.

Each entry in the registry says: label, command name, how it is found, how login is detected, the login command and hint, whether it speaks the protocol directly or through an adapter, which of the two jobs it supports, and the way to pass a model name. The Agents page lists the registry (installed or not, signed in or not, which jobs it offers); Models lists the models of each signed-in entry.

The check before an entry is added, done once per CLI with the owner's own login:

1. It has an official command-line login (no scraping of a web login, no copied tokens).
2. It answers one text request in a no-tools mode, and says so when the login is missing.
3. If it will run inside the editor: it starts under the protocol and lists the editor's tools.
4. A failed call shows the CLI's own message; nothing falls back to another provider.
5. The entry ships as `not-verified` until the owner has run it once.

Candidates named so far, none confirmed: Qwen Code, Kimi CLI, Mistral's coding CLI, Goose, Cursor's agent, GitHub Copilot CLI. Only the ones the owner uses are taken up. Kimi, Qwen, DeepSeek, GLM, Grok and Mistral stay API-key only where no CLI passes.

## Stages

Each stage ends with `npm test`, the build typecheck, tracker rows, the page guide, and a commit. No push, merge or release without the owner's word.

| Stage | What | Size |
| --- | --- | --- |
| 1 | First open AI providers, Defaults and report what it holds. Then the provider-id model: `api:` and `endpoint:` ids, `normalizeSelection`, availability and billing notes, task support; migrations keep old choices. Pure functions with tests. | M |
| 2 | Run text through hosted APIs and endpoints from `pipelineTextService` (the same entry the five providers use), with cancel, timeout and error classes. Tests with a fake server. | M |
| 3 | Models tab: "Use for" choices, state chips and Test button; Agents and On this computer show the current choice read-only with a link; the project override keeps working. Remove the old pickers in the same change so only one writer exists. | M |
| 4 | Picture checks: `PictureCheckProvider` takes the same connection ids, restricted to picture-capable models; reuse `visionReview.ts` for the request and answer; keep the Gemini default. | M |
| 5 | Add custom API form. | S |
| 5b | Agent registry: move the three agents into one table, list it on Agents and in Models, add the per-agent jobs (text and picture answers, run inside the editor). Same behaviour for the three that exist. | M |
| 5c | Add one CLI at a time through the check above, only the ones the owner uses. | S per CLI |
| 6 | Live checks with the owner's own keys: one text call and one picture call per provider they have; mark each `verified` or note why not. Update `docs/pages` and the Models page notes. | owner-dependent |

## Rules while working

- Keys are typed by the owner; the work never asks for or prints them.
- Live calls spend the owner's credits: only after the owner says which providers to test.
- Behaviour stays the same for anyone who changes nothing: Gemini remains the default for both selectors.
- A new saved setting is a local app setting, not a field of a project, so the Script Generator field guide is not involved.

## Still to choose

1. **Which providers first?** Suggested: DeepSeek, Kimi, Qwen and OpenAI/Anthropic keys (the ones the registry and vision list already name), then Grok, GLM, Mistral, Llama-through-OpenRouter.
2. **Should a failed hosted call fall back to Gemini?** Suggested: no, as today ("There is no automatic fallback"), so billing never changes silently.
3. **One list or two?** Decided: one list, in Models.
4. **Which providers do you have keys for?** Stage 6 only tests those.
5. **Which CLIs or subscriptions do you use?** Stage 5c only takes up those.
