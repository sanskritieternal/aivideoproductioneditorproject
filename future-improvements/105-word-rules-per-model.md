# Plan 105: word rules per model

Status: Built 2026-12-23 (APP-1045), all five stages; released in 4.0.8. Seen live with a stand-in provider, not with a real one.

Each image or video model can have its own list of words to soften. The film chooses when the lists apply, and nothing is changed without the user seeing it.
Source: owner request 2026-12-23, after a child-safety refusal (APP-1040).
Mockup: [word-rules-per-model.html](mockups/word-rules-per-model.html) (clickable).

## Owner's decisions (2026-12-23)

| Question | Decision |
| --- | --- |
| Where the replacements apply | At send time, while writing the script, or both, chosen per film |
| Different models | One list per model |
| A listed word is found | Show the change and let the user approve it |
| The child-safety message (APP-1040) | Stays. It is only a message and blocks nothing |

## Limits (say these in the page guide)

- The lists make wording milder. They cannot make a model accept something its provider refuses, and a shot with a child character can still be refused.
- Pictures are not checked. A reference picture can be the cause of a refusal.
- The app adds no block of its own: the user can always send the original.
- A starter pair must change what is asked for into something milder. A pair that only disguises the same content to get past a filter is not added.

## The word list

One list for each model id. Each row has: the words to find, the words to send instead (may be empty), a group name. A model with no list receives the prompt unchanged.

- Whole words and phrases only, ignoring case, Hindi included. Reuse the matching of `bannedWordsIn` in `src/services/brandIdentity.ts`.
- The longest match wins ("crying child" before "child").
- An empty replacement only highlights the words.
- "Copy from another model" and "Add my starter list".
- Kept with the Script Generator Library, and included in its export. APP-1043 showed that this database can be lost, so the lists must also be saved to a file.

Starter list: built from the owner's seven groups (suggestive, violence, child distress, crime and harm, hate and politics, real people, places). The owner's text gives example words and replacements for each group, not pairs, so the pairs are proposed in stage 1 and the owner edits them. Real people's names are not listed in advance; the user adds the ones they need.

## The film's choice

A new card in Project work, Setup: **Off** (default), **When sending**, **While writing**, **Both**. Saved with the project.

It is a new saved field on `StoryBible`, so `src/scriptgen/fieldGuide.ts` needs a decision: proposed `skipped`, because it is a choice about how the app sends, not part of the script.

## When sending

The check runs on the finished prompt, after the model adaptation and the series locks have been added, just before the request.

| Place | File |
| --- | --- |
| Storyboard frames | `src/workspaces/project-hub/useShotImageGeneration.ts` |
| Filming | `src/workspaces/project-hub/useShotVideoGeneration.ts` (normal, long-shot and burst prompts) |
| Cast, place and prop pictures | `src/workspaces/ProjectHubWorkspace.tsx` |
| Image generation and Video generation pages | `ImageGenerationWorkspace.tsx`, `VideoGenerationWorkspace.tsx` (stage 4) |

- One shot: a window shows the original, the changed prompt and an edit box. Buttons: Send changed, Send my original, Cancel.
- A batch: one window before it starts, with a tick per shot.
- Model "Auto": the list of the model that was picked is used.
- Agent tools and queues cannot open a window. The shot stops with a message naming the words. It is not changed silently.
- The shot's own text is never overwritten. The Error log notes that a sent prompt was changed, without saving the prompt.

## While writing

The words from the lists of the film's chosen image and video models are given to the writer with the niche's "Never" rules. Each list also gets an optional free-text box for rules that are not word pairs ("show danger as suspense, not injury").

Changing the film's model later does not rewrite the script. The generator kit documents in `src/scriptgen/kit/docs` are updated in the same pull request.

## Stages

Each stage is one pull request and works on its own.

| Stage | What | Done when |
| --- | --- | --- |
| 1 | Matching rules, the stored lists, the Word rules tab, the starter list | Unit tests for matching (whole words, Hindi, longest match, empty replacement); the tab seen in dark and light at 1600 and 1024 |
| 2 | The film's choice and the check for storyboard frames and Filming, with the review window | A stand-in provider receives the changed prompt, the original, or nothing, matching the button pressed |
| 3 | Batches, agent tools and queues | A batch shows one window; an agent call stops and names the words |
| 4 | Cast and place pictures, the Image and Video generation pages | Same check as stage 2 |
| 5 | While writing, with the kit documents | The writer's request contains the words; `kit.test.ts` passes |

No stage needs a paid provider: the checks use a stand-in server.

## Differences from the plan

- A Script Generator run has no film yet, so its writer takes the lists chosen at the top of the Word rules tab. The film's "While writing" choice applies to the script writer in Project work.
- With a model on Auto, a batch cannot show one window up front; each item asks by itself.
- The Image and Video pages follow the choice of the film that was last open.
