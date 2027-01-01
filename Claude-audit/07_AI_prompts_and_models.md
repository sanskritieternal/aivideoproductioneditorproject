# AI, prompts and models

Audit of version 4.0.20 (frozen copy, commit 9dfbd074).

**How to read this**

- **Fact**: checked by reading code, with a file and line or a finding id (F-0000).
- **Seen running**: seen in the app with stand-in providers. Nothing was checked with a real provider key.
- **Inference**: my own judgement from the facts.
- **Proposal**: what I suggest. Nothing here is built.
- **(one reader only)**: the finding has had no second check.

Full text of each finding is in [data/backlog.json](data/backlog.json).

## 1. The short answer

- **Inference.** The AI building blocks are wide and often careful. The weak part is that the same rule is written in several places. Spending, approval, Stop, project checks and name matching work on one route and are missing on another.
- **Most urgent.** The spending limit and the approval window do not cover many paid routes. A long run is not firmly tied to the project it started in.
- **Second.** The app sometimes changes or drops your words, your pictures or your typed text without telling you.
- **Seen running.** The main chain works with stand-in providers: script, cast, shots, pictures, clips, rough cut and a 1080p file (L1).

## 2. Providers and routing

### 2.1 Who does what

| Job | Choices found in code | Module report |
|---|---|---|
| Writing text for the pipeline | Gemini, local or hosted model, Codex, Claude Code, Gemini CLI; a project can override | [SYS_AI_PROVIDERS](modules/SYS_AI_PROVIDERS.md) |
| Checking pictures | Gemini, Claude Code, hosted model | same |
| Pictures and video | Gemini, Replicate, fal, xAI, Higgsfield, VEO Studio (local and online), BytePlus, MachGen, your own endpoints, local ComfyUI; Midjourney inside Project work only. Not every page offers every one | [SYS_MODEL_LIST](modules/SYS_MODEL_LIST.md) |
| Voice, transcription | Online engines, plus offline Kokoro, Whisper and speaker tools | [LOCAL_AI](modules/LOCAL_AI.md) |

Defaults are set per job (picture, video, voice, music), with project and manual overrides (`src/services/aiProviderDefaults.ts`). You want these kept.

### 2.2 What works well (fact)

- A chosen text provider or picture checker has no silent paid fallback.
- Command-line agents used for text run in an empty temporary folder with tools off or read-only.
- A key is not sent to a different server address.
- Replicate makes a second paid job only when the first was certainly not made, and picks up timed-out jobs again.
- Used-up Gemini quota stops at once with a plain sentence.

### 2.3 Problems

| Problem | Findings |
|---|---|
| A failed reference picture is replaced by one made without your references, sketch or model. The only sign is "(fallback)" in the name | F-0394 |
| A refused Replicate input is sent again with pictures and settings removed | F-0395 (one reader only) |
| With Google models set to Replicate, script steps ignore your text model | F-0393 (one reader only) |
| Choosing Claude for clip review or ranking always fails | F-0398 |
| Choosing gpt-5-nano there is likely rejected | F-0397 (one reader only) |
| A custom API test can fail and still report success | F-0392 |
| Saving Settings can undo the default model you just set from the endpoint form or "Newer version" | F-0099 |
| With VEO Studio connected, a Local ComfyUI or MachGen default is ignored | F-0468 |
| A paid job can be lost after one failed status check, a lost connection or Cancel | F-0396, F-0492, F-0493 (partly right), F-0103 |
| With only a local text model, voice and some picture or video requests still go to Google with a dummy key | F-0620 (one reader only) |

## 3. Model list and lifecycle

### 3.1 What works well (fact)

- One registry holds models, providers, what each can take, and honest "not verified" labels.
- Video model facts carry a source and a read date (`src/data/videoModelFacts.ts`).
- Retired models are swapped or refused before anything is sent (`src/data/modelLifecycle.ts`).
- Switching off or replacing a model does not rewrite saved projects.
- You can add newer models and your own endpoints.

### 3.2 Problems

| Problem | Findings |
|---|---|
| Model facts are written twice. Lengths, shapes and "speaks the line" differ between lists and the filming code | F-0104, F-0434 (one reader only) |
| Nine video models are always asked for 16:9, also in a vertical film | F-0104 |
| Eight picture models on Nodes, the default included, ignore a connected picture | F-0041 |
| The asked size does not seem to reach three picture models, and stretching hides it | F-0100 |
| "Replace with newer version" does not move the text model or picture check choice | F-0432 |
| The model Test button is likely to fail reasoning models | F-0433 (one reader only) |
| Video "Auto" always makes 5-second clips and never uses cast pictures | F-0435 (partly right) |

**Fact.** There are three separate model pickers: `src/utils/modelAutoSelect.ts`, `src/utils/smartModelRouter.ts` and `routeModelsForShot` in `src/services/modelLimits.ts`. The third has no caller outside its own file and tests.

**Inference.** The retirement table needs regular upkeep. The module report notes it was last read on 2026-12-23, and that one listed model (Creatify Aurora) stops on 2027-01-03.

### 3.3 Proposal

1. One table per model: lengths, shapes, sizes, sound, speech, reference pictures, price, retire date. The pickers, the warning note, the request and the cost line all read it.
2. One "Auto": remove what cannot do the shot, then rank by content, then by cost or speed. Show why it chose.
3. Before sending, say what will be left out. Never drop it silently.

## 4. The assistant and the tool loop

### 4.1 Two different assistants

| | Gemini or local model in the chat | Claude Code, Codex, Gemini CLI |
|---|---|---|
| Tools offered | 32 (`src/App.tsx:7259-7669`) | All 913 registered tools (`src/App.tsx:8628`) plus a few built into the server |
| Stop button | No | Yes |
| Step limit | No | Not controlled by this loop |
| Tool activity shown | Only at the end | Streamed, with permission buttons |

**Fact.** The Gemini and local loop is `while (true)` until the model stops asking for tools (`src/components/AIAssistant.tsx:722`).

### 4.2 Problems

- The reply of an agent is lost if you leave or switch the chat (F-0015, partly right).
- No Stop or step limit for Gemini and local chats (F-0113). A second Enter overwrites messages (F-0116).
- Pictures are not sent to agents (F-0111). With a local model they go to Gemini or the picture checker instead (F-0112). That matters if you chose local for privacy.
- After a restart the chat looks continued but the agent remembers nothing (F-0110, one reader only).
- A large attached picture can delete other projects' Make Image histories (F-0114).
- Changes made by an agent skip the "out of date" marking (F-0506, one reader only).

### 4.3 Proposal

Move the turn out of the screen panel into a background run. It saves every step, has Stop and a step limit, is tied to one project, shows each tool call, and can undo what the turn changed.

## 5. The 913 tools and their size

**Facts**

- 913 tools are registered at run time, from 59 tool modules, the project tools and the chat tools.
- Their descriptions total 619,294 characters. This does not count the input forms (schemas).
- The server returns the whole list at once (`electron/studio-mcp-server.js:419-421`). I found no grouping or tool search in the server.
- 63 of them are the project tools and 32 are the chat tools. By subtraction, about 800 come from page modules.

**Inference**

- At about 4 characters per token, the descriptions alone are roughly 150,000 tokens. This is an estimate, not a measurement.
- Some agent programs load tools only when needed, others do not. I did not test any. Where they load all of it, it costs money, fills the model's memory and makes a wrong tool choice more likely.
- A tool that spends money can lack the paid mark, so the approval window misses it. Seen in code for a Photo tool (F-0045, partly right).

**Proposal**

1. A small core set (project overview, read, write, generate, jobs, find a tool).
2. The rest loaded by area: Sound, Edit, Set Design and so on.
3. One registry where every tool must state: reads or writes, spends money, deletes, needs approval, can be cancelled. A test fails when a mark is missing.
4. Shorter descriptions, with a size limit that may only go down, like your design limits.

The full tool list stays visible on the MCP page, as you decided.

## 6. Autonomous runs and approvals

### 6.1 What works well (fact)

- A run holds on a problem that a step reports, and pauses before each step by default.
- "Never pause" with no limit asks for confirmation first.
- Module tools marked paid ask you once per session, in a window the agent cannot answer.

### 6.2 Problems

| Problem | Findings |
|---|---|
| A run can continue inside another project after waiting | F-0009 (P0) |
| A Storyboard or Filming batch keeps going after you open another project and can write into it | F-0011 (P0) |
| Agents can start paid picture and video tools with no approval and no limit. **Seen running** (L14) | F-0037 |
| Two Photo tools spend with no confirm | F-0045 (partly right) |
| Stop lets the rest of the current group (up to 7 more) still be sent and billed | F-0082 (partly right) |
| Leaving the Nodes page keeps spending with no Stop button | F-0040 |
| The assistant can approve its own paid step | F-0399 (one reader only) |
| Concept pictures run without approval | F-0117 (one reader only) |
| An error thrown by a step does not wait for you | F-0400 (one reader only) |
| An agent can point a green-screen tool at any folder and run its Python code | F-0152 (one reader only) |

### 6.3 Proposal

One "run" object for every long job (batch, Autonomous, agent job, Nodes, Season):

- tied to one project id, and it refuses to write into another;
- one Stop that reaches every request inside it and no request outside it (F-0430);
- one approval rule for all paid tools, shown with item count and price;
- paid job ids saved for every provider, with "fetch result" later;
- no tool that approves a payment is offered to a model.

## 7. Cost estimates and limits

Details are in [SYS_COST](modules/SYS_COST.md).

**What works well.** The usage record does not show a missing price as zero. Price lines sit beside paid buttons. Budget targets only warn, as you decided.

**The limit is the weak part**

| Problem | Findings |
|---|---|
| "Limit spending" stops nothing unless you typed a price for that exact model name | F-0010 (P0) |
| Season run with Pause set to Never: the limit does not hold inside an episode | F-0006 (P0) |
| The series "Limit spending" fields never stop anything | F-0075 |
| Direct agent tools, the Autonomous run and most Concept paid work are not counted | F-0086 (partly right), F-0087, F-0088 (partly right) |
| Manual pictures, clips, voice and several other paid routes are not counted | F-0414, F-0417, F-0418 (partly right), F-0421 (one reader only), F-0422 (partly right) |

**Proposal.** One gate inside the lowest shared provider call, not in each button:

1. Take the price from the app's own price list. Your typed price overrides it.
2. Use one model id everywhere.
3. If a limit is on and a price is unknown, stop and ask. Do not count it as zero.
4. Reserve the money before sending, correct it afterwards, and keep the total after a restart, per film.

Unlimited stays the default, as you decided.

## 8. Prompt building and word rules

### 8.1 What happens to your words

Your shot and story fields are put together by the page. Then the app adds camera, lens, light, style and look words. It reshapes the text for the chosen model. Then the word rules run. Then it is sent.

**What works well.** Camera notes only warn. Painted and cartoon styles hold. The word rules show each change and you approve it. Unattended jobs stop instead of changing words.

### 8.2 Where your creative idea is not protected

| Problem | Findings |
|---|---|
| Story sentences that start with "no", "without" or "never", or contain "without any", are cut out and sent as things to avoid | F-0447 |
| Story rules such as "Magic never works at night" become things to avoid | F-0450 |
| Spoken dialogue becomes lettering to draw in the picture | F-0448 (one reader only) |
| A sentence with "headroom" or "vertical frame" is removed | F-0449 |
| Some shot types add their own lens and style, against your choice | F-0402 |
| On the Images page, your own style, shot type or light shows as chosen but its words are never sent | F-0208 |
| The "Prompt for model" preview is not what is sent | F-0451 (one reader only) |
| "Leave out" words are dropped without notice for some models | [SYS_PROMPTS](modules/SYS_PROMPTS.md), "Missing" |

**Fact, Midjourney only.** A blocked prompt is rewritten and sent again by itself, up to three attempts (`src/services/midjourneyAgentService.ts:157-166`). The local fallback swaps words and can drop whole sentences (`src/services/promptModeration.ts:67-99`). A failed rewrite is only written to the console. There is no finding id for this.

**Inference.** This does not match your word-rule decision that nothing changes silently.

**Coverage of word rules (fact).** The check is called for Storyboard, Filming, Concept pictures and the two Make pages. Other paid routes are not checked. An angle picture also skips it (F-0581, one reader only).

**Seen running.** A stand-in text model answered "ok." and the clip request was sent with "ok." and without the shot's action (L7). By contrast, the Script Generator refused weak answers and changed nothing (L8).

**Seen running.** An unusable AI answer turned a hand-written shot list of 4 shots into 0, with no question (L5; F-0004, P0).

### 8.3 Proposal: advice that protects your idea

Keep each prompt in separate, labelled parts:

| Part | Rule |
|---|---|
| Your words | Never changed or removed without your yes |
| App additions (camera, style, locks) | Shown, and each can be switched off |
| Cannot be used by this model | Listed before sending |
| Suggested softer words | Shown side by side; "keep mine" is always offered |
| Final text sent | Saved with the picture or clip |

- One builder makes both the preview and the request.
- A weak or empty AI answer is refused everywhere, with the same checks the Script Generator uses.
- AI text goes next to your text as a suggestion. It does not replace it (F-0408, F-0455).
- Midjourney rewrites go through the same review window.

Your word lists stay as approved. This proposal does not change them.

## 9. Continuity and character identity

Details are in [SYS_CHARACTER_IDENTITY](modules/SYS_CHARACTER_IDENTITY.md) and [SYS_CONTINUITY](modules/SYS_CONTINUITY.md).

**What works well.** Character locks with history, reference picture versions, one locked voice per character, permanent shot ids, clip review with up to three takes, and film look locks.

**Main cause of wrong faces (fact): matching by part of a name.**

| Problem | Findings |
|---|---|
| "Raja" can get "Raja's Mother"; both pictures are sent | F-0083 |
| "Looks to keep" takes the wrong person or place | F-0410 |
| "Joanna" can speak in Ann's voice | F-0404 |
| Notes go to the wrong character with Hindi names | F-0403 |
| Pausing while typing a name can move another character's shots | F-0406 |

**Other identity problems**

| Problem | Findings |
|---|---|
| A child whose age is only in the Age field is drawn in underwear or a swimsuit. Fix this first in this group | F-0084 |
| Generate Angles makes the left side view the main picture | F-0085 |
| A locked character is still regenerated | F-0055 |
| Generate Outfits replaces all outfits without asking | F-0089 |
| Cast without a picture gets a new face in every episode | F-0350 (one reader only) |
| A changed spoken line does not mark the clip out of date | F-0411 (one reader only) |

**Seen running.** A character shown in the Library from another project cannot be put into the open project (L11).

**Proposal**

1. Link shot to character, place and prop by saved id. Use a name only as an exact match. If two fit, ask.
2. One matching function for pictures, voice, notes and looks. It must work in Hindi.
3. One "identity pack" per character (main picture, sheet, voice, outfits, locks, age). Only you change the main picture.
4. Store with each picture and clip which references and words made it. Mark it out of date when any of them changes.

## 10. Local AI

Details are in [LOCAL_AI](modules/LOCAL_AI.md). Nothing local was run in this audit.

**What works well (read).** Checked downloads, voice models in separate processes so a crash does not close the editor, a native approval for the ComfyUI start command, and delete actions that ask first.

| Problem | Findings |
|---|---|
| Stop does not stop ComfyUI | F-0224 |
| The Hugging Face token is saved as plain text | F-0223 |
| Reopening the panel during a download can report the model as ready | F-0222 (one reader only) |
| ComfyUI picks a VAE and text encoder by itself | F-0225 (one reader only) |
| The local AI document is out of date | F-0221 |

**Inference.** "Local" is not yet a promise that nothing leaves the computer (F-0112, F-0620).

**Proposal.** A visible "local only" switch. When on, any step that would go online stops and says why.

## 11. Proposed design in one picture

```
Your project (words, cast by id, locks)
        |
Prompt builder     your words | app additions | cannot use | suggestions
        |
Model table        can this model do it? price? retiring?
        |
Paid-call gate     project check, approval, limit, job id, Stop
        |
Provider adapter   no silent fallback; result saved to disk at once
        |
Record             exact text, references, model, cost
```

Every route uses the same path: buttons, batches, Autonomous, Nodes, assistant and outside agents.

### Order I suggest

| Step | What | Why first |
|---|---|---|
| 1 | Paid-call gate with project check and Stop | Closes F-0006, F-0009, F-0010, F-0011, F-0037 |
| 2 | Child age check, id-based character links | F-0084, F-0083 |
| 3 | Stop silent changes to your words and pictures | F-0447 to F-0450 (F-0448 one reader only), F-0394 |
| 4 | One model table and one Auto | Fewer wrong requests |
| 5 | Tool groups and required tool marks | Smaller, safer agent use |
| 6 | Assistant as a background run; local-only switch | Reliability and privacy |

## 12. What was not checked

- No real provider, agent program or local model was called. Prices, model names and provider behaviour are not verified.
- No tool list was loaded into a real agent, so the token figure is an estimate.
- Parts some module reports mark "Unable to verify" stay open, such as live voice conversation and the desktop side of local agents.
- Coverage of the whole audit is in [01_Coverage.md](01_Coverage.md). Feature decisions are in [02_Features_and_decisions.md](02_Features_and_decisions.md).
