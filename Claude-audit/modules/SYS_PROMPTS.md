# SYS_PROMPTS

## What it is for

Shape each prompt for the chosen model, lock a drawn art style, build the World look, preview prompts, and write motion and video prompt requests.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_PROMPTS-01 | Automatic per-model prompt shaping | Partially implemented | REFACTOR | Works for keyword prompts but can remove or reverse story sentences. | src/services/promptStyle.ts:177-399 |
| FT-SYS_PROMPTS-02 | Keep a painted or cartoon style in every picture and clip | Fully implemented | KEEP | Well tested against stacked and leftover sentences. | src/services/styleLock.ts:65-80, src/services/promptStyle.ts:435-448 |
| FT-SYS_PROMPTS-03 | World looks, never-show notes and Moodboard palette in prompts | Fully implemented | IMPROVE | Story rules are also turned into negatives. | src/services/styleLock.ts:246-313 |
| FT-SYS_PROMPTS-04 | Preview and copy the prompt a model will get | Partially implemented | IMPROVE | Filming shows the final text; storyboard preview leaves additions out. | src/components/PromptPreview.tsx:20-76 |
| FT-SYS_PROMPTS-05 | Write a structured per-shot video prompt and check it | Fully implemented | KEEP | Pure builder and linter used by the app and agent tools; callers only located, not traced end to end. | src/utils/shotVideoPrompt.ts:96-188 |
| FT-SYS_PROMPTS-06 | Film from the shot's own prompt when the motion writer fails | Unable to verify | KEEP | The function is sound; its caller was not traced. | src/utils/motionPromptFallback.ts:11-25 |
| FT-SYS_PROMPTS-07 | Soften a blocked Midjourney prompt and retry | Fully implemented | INVESTIGATE | Rewrites without asking and only logs to the console, unlike the word rules. | src/services/promptModeration.ts:62-79, src/services/midjourneyAgentService.ts:157-222 |

## How data moves

- Shot, reference and World fields are assembled by the page, shaped by promptStyle, passed through the word gate and sent to the provider; lens and film look words come from preset files.

## Works well, keep

- Pure functions with many tests from real failures
- Running the shaping twice does not stack sentences

## Missing

- A visible note of what shaping removed
- 'Leave out' and never-show terms are dropped without notice for Flux, Krea, Nano Banana 3 and Kling

## Improvements, best first

- Narrow the negative and aspect detectors
- Use one builder for preview and send
- Tell the user when a model ignores Leave out

## Tests

- promptStyle and styleLock tests are broad but have no narrative sentences containing without, no one or never.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0447 | P2 | Story sentences with 'without', 'no one' or 'never' are cut from the prompt and sent as things to avoid | confirmed | src/services/promptStyle.ts:105 |
| F-0448 | P2 | Spoken dialogue in a picture prompt is turned into lettering to draw in the frame | one reader only | src/services/promptStyle.ts:156 |
| F-0449 | P2 | A sentence with 'headroom' or 'vertical frame' is silently removed from the prompt | confirmed | src/services/promptStyle.ts:353 |
| F-0450 | P2 | Story rules such as 'Magic never works at night' are sent to picture models as things to avoid | confirmed | src/services/styleLock.ts:200 |
| F-0451 | P2 | The storyboard 'Prompt for model' preview is not what is sent | one reader only | src/workspaces/project-hub/StoryboardPhase.tsx:1539 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
