# Video prompt checks for Seedance, Wan and custom models

Checked the source at `f4734aba` with an offline test of the editor’s prompt handling. No provider requests or video generation were involved.

## Result

All ten model options kept the character’s age and wardrobe in the sample prompt. With an empty profile, each model had zero word-list entries. The Word rules step passed the prepared prompt through unchanged in both **Off** and **When sending to a model** modes.

| Model | Options checked |
|---|---|
| Seedance | 1.5 Pro, 2.0 image and reference, 2.5 text, image and reference |
| Wan | 2.2 image, 2.7 text and image |
| Custom | Standard video adapter with no saved configuration |

## Scope

The [Video page](../src/workspaces/VideoGenerationWorkspace.tsx) and [Project Filming](../src/workspaces/project-hub/useShotVideoGeneration.ts) prepare the prompt before applying [Word rules](../src/services/wordRulesGate.ts). The test exercised the shared functions directly with a six-second, 16:9 shot and a reference-image flag. The sample was “A 9-year-old child in a yellow coat walks through a garden. The camera follows at eye level.”

The check covered the [prompt formatter](../src/services/promptStyle.ts) and [default lists](../src/services/wordRulesStore.ts). Saved lists and the VEO Studio protocol can change the defaults. Genre instructions can also affect the script before filming. The app reports provider refusals through [provider error handling](../src/services/providerErrorText.ts).

The test did not cover a live custom endpoint, provider moderation, or the quality of a rendered clip.
