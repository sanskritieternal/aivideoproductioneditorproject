# IMAGE_GEN

## What it is for

My files here are the pickers for style, shot type, light, camera and lens on the Images page.

The parts I read: Convert to SVG and the pickers for style, light and shot type with own presets.

Make still pictures and reference pictures with about 70 cloud and local models, relight a picture, check how real it looks, and turn a scene text into a shot list.

The part I read is the model picker, the reference picture tray and the small helper rules of the Make Image page.

Read part: Midjourney through its website in a hidden window.

Midjourney through a controlled browser window.

Provider service code for pictures (fal, ComfyUI, Draw Things).

MCP image generation page.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-IMAGE_GEN-01 | Choose a built-in style, a Library style or a variation | Fully implemented | KEEP | The words of the chosen style and its keep-out line are added to the prompt. | src/components/StyleSelection.tsx:12-110, src/workspaces/ImageGenerationWorkspace.tsx:1166-1173, src/workspaces/ImageGenerationWorkspace.tsx:4922 |
| FT-IMAGE_GEN-02 | Add your own style, shot type or light with Add Custom | Broken | REPLACE | The custom preset is saved and shows as chosen, but the page looks up its words only in the built-in lists, so they never reach the prompt. | src/services/presetService.ts:38-52, src/components/SelectionModal.tsx:53-61, src/workspaces/ImageGenerationWorkspace.tsx:1167, src/workspaces/ImageGenerationWorkspace.tsx:1176, src/workspaces/ImageGenerationWorkspace.tsx:1180 |
| FT-IMAGE_GEN-03 | Choose a shot type and a light | Partially implemented | IMPROVE | The words reach the prompt, but some shot types also ask for a lens or a picture style that the user did not choose. | src/components/ShotTypeSelection.tsx:11-80, src/components/LightingSelection.tsx:11-80, src/data/promptPhrases.ts:8 |
| FT-IMAGE_GEN-04 | Choose a camera and a lens, and save lenses of your own | Fully implemented | KEEP | Own lenses are merged into the list that the prompt uses, so here the user's own entry does work. | src/components/LensSelection.tsx:18-170, src/components/MyLensesControl.tsx:1, src/workspaces/ImageGenerationWorkspace.tsx:3966-3978 |
| FT-IMAGE_GEN-05 | Convert a picture to SVG, Standard or Detailed, with the price shown first | Unable to verify | IMPROVE | The code is complete and checks the spending limit, but real conversions are on hold by the owner. | src/services/convertToSvg.ts:73, src/services/convertToSvgClient.ts:46, src/services/falAiService.ts:320 |
| FT-IMAGE_GEN-06 | Pick a style, light or shot type, and add own presets with a picture | Partially implemented | IMPROVE | Own presets work, but a full storage makes the save fail without a clear message. | src/services/presetService.ts:48, src/components/SelectionModal.tsx:53 |
| FT-IMAGE_GEN-07 | Make a picture from a text with a chosen model | Fully implemented | REFACTOR | It works for many models, but every model has its own hand-written branch in one 5,744-line file, so shape, size and price rules drift apart. | src/workspaces/ImageGenerationWorkspace.tsx:2597, src/workspaces/ImageGenerationWorkspace.tsx:2653, src/workspaces/ImageGenerationWorkspace.tsx:3203 |
| FT-IMAGE_GEN-08 | Choose the picture shape (Format) | Partially implemented | IMPROVE | Normal shapes work; the very wide film shapes go to Gemini untranslated and an anamorphic lens silently replaces the chosen shape. | src/workspaces/ImageGenerationWorkspace.tsx:1195, src/workspaces/ImageGenerationWorkspace.tsx:326, src/workspaces/ImageGenerationWorkspace.tsx:2697 |
| FT-IMAGE_GEN-09 | Choose the picture size (1K, 2K, 4K) | Partially implemented | IMPROVE | The size list is locked for several models that do use the size and change their price with it. | src/workspaces/ImageGenerationWorkspace.tsx:1231, src/workspaces/ImageGenerationWorkspace.tsx:3906 |
| FT-IMAGE_GEN-10 | Add reference pictures and switch to the edit version of a model | Fully implemented | KEEP | Drop, paste, upload, project, library and agent all work, with a limit per model. | src/workspaces/ImageGenerationWorkspace.tsx:3376, src/mcp/modules/imageGenTools.ts:16 |
| FT-IMAGE_GEN-11 | Call up a character with an @name tag | Partially implemented | IMPROVE | It works only for names made of Latin letters, digits, - and _, so Hindi names and names with a dot or apostrophe are not found. | src/workspaces/ImageGenerationWorkspace.tsx:2495, src/workspaces/ImageGenerationWorkspace.tsx:4969 |
| FT-IMAGE_GEN-12 | Use a moodboard as a style guide | Partially implemented | IMPROVE | The words that ask the model to match the moodboard are sent even when the moodboard pictures are not. | src/workspaces/ImageGenerationWorkspace.tsx:1183, src/workspaces/ImageGenerationWorkspace.tsx:1250 |
| FT-IMAGE_GEN-13 | Let the app pick the model (Auto) | Partially implemented | MERGE | Auto does not look at which keys the user has, while the Smart Router on the same page does. | src/workspaces/ImageGenerationWorkspace.tsx:2638, src/utils/modelAutoSelect.ts:138 |
| FT-IMAGE_GEN-14 | Get a setup from a goal (Smart Router, Apply Route) | Fully implemented | MERGE | It respects the keys that exist; it should become the one chooser behind Auto too. | src/workspaces/ImageGenerationWorkspace.tsx:1257, src/workspaces/ImageGenerationWorkspace.tsx:1278 |
| FT-IMAGE_GEN-15 | See the price before making a picture | Partially implemented | CENTRALIZE | The price rules per size are written by hand, and the same model shows very different prices on two routes. | src/workspaces/ImageGenerationWorkspace.tsx:1283, src/data/defaultCostRates.ts:33 |
| FT-IMAGE_GEN-16 | Reuse an earlier picture's settings | Broken | IMPROVE | It puts the finished long prompt in the box and also picks the same style, light and camera again, so all of it is applied twice. | src/workspaces/ImageGenerationWorkspace.tsx:3211, src/workspaces/ImageGenerationWorkspace.tsx:3252 |
| FT-IMAGE_GEN-17 | Relight a picture | Partially implemented | IMPROVE | It uses the shape and size of the Generate tab, not of the picture, and shows no price. | src/workspaces/ImageGenerationWorkspace.tsx:2481, src/workspaces/ImageGenerationWorkspace.tsx:5073 |
| FT-IMAGE_GEN-18 | Check how real a picture looks | Fully implemented | KEEP | The tab reads the picture and gives tips, with loading and error text. | src/workspaces/ImageGenerationWorkspace.tsx:3400 |
| FT-IMAGE_GEN-19 | Turn a scene text into a shot list (Director Mode) | Fully implemented | IMPROVE | It works but needs a Gemini key whatever text model is chosen, and the list is lost when the page is left. | src/workspaces/ImageGenerationWorkspace.tsx:3295, src/workspaces/ImageGenerationWorkspace.tsx:3313 |
| FT-IMAGE_GEN-20 | Make pictures on the own PC with ComfyUI | Partially implemented | IMPROVE | Many options exist, but connecting picks a VAE and text encoder by itself, which can break the default workflow. | src/workspaces/ImageGenerationWorkspace.tsx:1951, src/services/comfyUiService.ts:197 |
| FT-IMAGE_GEN-21 | Train an own look (Fast Flux LoRA) | Unable to verify | INVESTIGATE | The code is complete but it is a paid job and was not run. | src/workspaces/ImageGenerationWorkspace.tsx:3400 |
| FT-IMAGE_GEN-22 | Send a result to video, SVG or the 8K upscaler | Fully implemented | KEEP | The buttons are wired to the other pages. | src/App.tsx:10164, src/App.tsx:10179 |
| FT-IMAGE_GEN-23 | Stop a picture that is being made | Missing | ADD | The job list has only Clear completed; a wrong or stuck job cannot be ended. | src/workspaces/ImageGenerationWorkspace.tsx:5477 |
| FT-IMAGE_GEN-24 | Search and pick an image model from groups by maker | Fully implemented | IMPROVE | Search, groups and the reference limit badge work. The price beside each model was built but is never filled in. | src/workspaces/imageGen/ImageModelPicker.tsx:31, src/workspaces/imageGen/imageGenModelUtils.ts:49, src/workspaces/ImageGenerationWorkspace.tsx:3867 |
| FT-IMAGE_GEN-25 | Add reference pictures by drop, paste, upload or from the project | Fully implemented | KEEP | All four ways lead to the same handler. A text-only model is switched to its edit version by itself when pictures are added. | src/workspaces/imageGen/ReferenceTray.tsx:40, src/workspaces/imageGen/ReferenceTray.tsx:60, src/workspaces/ImageGenerationWorkspace.tsx:1818 |
| FT-IMAGE_GEN-26 | See which reference pictures the model will use, remove one or clear all | Fully implemented | KEEP | Unused pictures are dimmed and the limit is explained. | src/workspaces/imageGen/ReferenceTray.tsx:209, src/workspaces/imageGen/ReferenceTray.tsx:194 |
| FT-IMAGE_GEN-27 | Switch to the edit version of a model with one button | Partially implemented | IMPROVE | The button is shown only when there are no reference pictures and disappears when they exist. | src/workspaces/ImageGenerationWorkspace.tsx:3780, src/workspaces/imageGen/ReferenceTray.tsx:181 |
| FT-IMAGE_GEN-28 | Move to the closest picture shape when a model lacks the chosen one | Fully implemented | KEEP | The closest shape is chosen and a note explains it. Tested. | src/workspaces/imageGen/imageGenModelUtils.ts:109, src/workspaces/ImageGenerationWorkspace.tsx:1688 |
| FT-IMAGE_GEN-29 | Connect and disconnect Midjourney | Unable to verify | KEEP | Depends on a third-party page, not run. | electron/midjourney-agent.js connect/disconnect, electron/midjourney-signin.js |
| FT-IMAGE_GEN-30 | Send prompts with reference pictures, several at once, watch progress, download four pictures, cancel | Unable to verify | KEEP | Code is complete with timeouts and screenshots, but selectors can only be proven live. | electron/midjourney-agent.js |
| FT-IMAGE_GEN-31 | Connect, show or hide the window, set how many run at once, make images, cancel a job | Unable to verify | INVESTIGATE | Read in full but not run and the Electron side not read. | src/services/midjourneyAgentService.ts:37-176 |
| FT-IMAGE_GEN-32 | Make and edit pictures with fal models | Fully implemented | KEEP | Inputs are built per model and usage is recorded. | src/services/falAiService.ts |
| FT-IMAGE_GEN-33 | Make pictures with local ComfyUI, including custom workflows and chains | Partially implemented | IMPROVE | Fixed 2 minute wait and the result is left on the ComfyUI server. | src/services/comfyUiService.ts:540-598 |
| FT-IMAGE_GEN-34 | Make pictures with Draw Things | Fully implemented | KEEP | Returns picture data. | src/services/drawThingsService.ts |
| FT-IMAGE_GEN-35 | Set options, generate, start a local ComfyUI | Fully implemented | KEEP | ComfyUI launch needs a native approval. | src/mcp/modules/imageGenTools.ts; electron/main.js:1311 |

## How data moves

- The pickers give an id to the Images page. The page looks up the words by id and joins them with the user's prompt. Own styles, shot types and lights are saved only in browser storage.
- The picture goes to fal, the SVG is cleaned and added to the media bin. Own presets stay in the app's local storage.
- In: typed words, style, shot, light, camera and lens choices, reference and moodboard files, project characters, shots, media and library pictures, and keys from Settings. Out: requests to Gemini, Replicate, fal, xAI, Higgsfield, MachGen, VEO Studio, own endpoints or local ComfyUI; the finished picture goes to the project media list, and from there into the project file. The last 20 pictures with their settings are kept in local browser storage per project. Of the page itself only the chosen model is remembered; the typed prompt, references and moodboard live only while the page is open.
- The page passes in the list of models, the reference limits, the pictures already added and the Library. The picker gives back a model id. The tray gives back files or addresses, which the page turns into in-memory files. Nothing is saved by these parts themselves.
- Prompt and references go to midjourney.com; pictures are saved under references/midjourney in the project and returned to the page.
- Prompts go to the desktop bridge; progress events and image files come back.
- Prompt and references to fal or a local server; remote, local-server or data addresses back to the media library.
- Tool > page > provider or local ComfyUI > media.

## Works well, keep

- Lights that a model may not follow carry a May not work note.
- Library styles bring their keep-out line with them.
- Presets are grouped and can be searched.
- The result is checked by its content and cleaned before it is saved
- The dialog shows the highest cost before the user agrees
- Very wide choice of models, with clear labels for which ones take reference pictures
- A model without references switches to its edit version when a picture is added
- Approval step for word rules and a preview of the final prompt
- Every setting and button is also open to agents through one live page
- Errors from the maker are shown on the failed job
- History size is limited so it cannot fill the storage
- Pure helper rules with clear tests.
- Pictures the model will not use are visibly marked.
- One tray for drop, paste, upload and project pictures.
- Own time limits for every step
- Unknown flags are removed from prompts
- No hidden browser when never signed in
- Concurrency is limited by a setting
- Model retirement is checked before sending
- Exact command line approved by the user; no shell

## In use

- The picker stays open after a choice; the user has to press Done.
- Escape does not close it, and the tiles cannot be reached with the Tab key.
- The Create Image button and price stay in a bar at the top
- Several pictures can run at once, each with its own status line
- Leaving the page clears the prompt box and the job list without asking
- The large preview does not close with Escape and is not marked as a dialog
- Adding a library picture that cannot be loaded gives no message
- The picker opens with the search box ready. Up, Down, Enter and Escape work.
- The From project list shows at most 80 pictures for each source and does not say when more exist.

## Overlaps

- **PROJECT**: There are two ways to save a style of your own: the Images page saves it in browser storage, World, Look saves it in the look library Suggestion: Merge into the look library, which already has a file copy and reaches the prompt. (src/services/presetService.ts:14, src/data/userStylePresets.generated.ts:1, src/data/styleData.ts:1)
- **BULK_QUEUE**: Both make pictures, but the queue has only VEO Studio, two Nano Banana models and own endpoints, and no reference pictures Suggestion: Share one part: the same picture model table, so any Images model can be queued (src/services/bulkQueueRoutes.ts, src/workspaces/ImageGenerationWorkspace.tsx:322)
- **PROJECT**: Storyboard pictures have their own shape, size and model rules Suggestion: Share one part for shapes; the hub already turns 2.35:1 into a shape the model knows, the Images page does not (src/workspaces/project-hub/aspectRatio.ts:71, src/workspaces/ImageGenerationWorkspace.tsx:2697)
- **EDIT and COMPOSITING**: Three relight tools: the Relight tab, Look Agent relight and Art Relight Suggestion: Keep Art Relight apart because it is free and local; let the other two share one relight request that follows the picture's own shape (src/workspaces/ImageGenerationWorkspace.tsx:2481, src/components/ImageEditorModal.tsx:132, src/components/ArtRelightPanel.tsx:526)
- **SYS_MODEL_LIST**: The page has its own model picker while other pages use the shared one. Suggestion: Keep apart for now: the owner agreed that old and new pickers exist together during the move. Merge later. (src/workspaces/imageGen/ImageModelPicker.tsx:31)

## Missing

- Own presets that can be edited, not only added and removed.
- Choosing a picture from the Media Bin or the PC for an own preset.
- Keyboard use of the picker.
- Backup or transfer of own presets to another PC
- Several variations of one prompt in one go, side by side
- A seed for cloud models, to repeat or slightly change a picture
- Stop for a running picture
- Rate, star or reject results, and delete one history entry
- Paint a mask to change only one part of the picture
- Keep the typed prompt when the page is left
- Price and speed per model in the list.
- Changing the order of reference pictures by dragging, although their order decides which ones are used.
- A role for each reference, such as face, clothes, place or style.
- Recovery of a job that rendered after the app gave up on it
- Stop and queue position for ComfyUI

## Improvements, best first

- Use the look and lens stores, which already work, for own styles, shot types and lights.
- Make the tiles real buttons and use the shared dialog focus helper.
- Correct the sentence about a headset under the lens list.
- Check the size again after a picture is saved as PNG
- Record the cost as soon as fal answers
- Keep the whole page state (prompt, references, moodboard, choices, Director list) per project in a store outside the page
- Make one table per picture model: allowed shapes and what each maker calls them, sizes, reference limit, price per size, and the function that runs it; use it here, in the Bulk queue, on other pages and in the Project hub
- Save the user's own words apart from the finished prompt in history, and store history references as project files
- Merge Auto and the Smart Router into one chooser that knows the keys
- Split the file: prompt form, engine picker, ComfyUI panel, relight, check, director, results
- Add Stop, variations count and seed
- Fill in the price slot of the picker with the estimate the page already has.
- Show the switch button when references exist.
- Keep the highlighted model visible while using the arrow keys.
- Let the user drag references into a new order.
- End the task row on final moderation
- Copy every result into the app at once

## Tests

- There are tests that ids, names and pictures of the lists agree. No test covers Add Custom, SelectionModal or presetService.
- convertToSvg.test.ts covers limits, cost and errors. The page-side part and presetService have no test that I saw.
- Only small helpers and one agent tool file are tested (reference from media, switch to the edit version). The 5,744-line page has no test: Reuse, history references, sizes and prices, shapes per model, Auto without a key and the relight shape are not covered.
- Five tests cover the edit and base lookup, the closest shape, the labels and the search. The picker and the tray themselves have no tests.
- Only the sign-in cookie check is tested.
- No test file for this service.
- No comfyUiService test among the listed names.
- imageGen and comfy approval tests exist.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0034 | P1 | Leaving the Images page throws away the prompt, references and moodboard | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:1007 |
| F-0205 | P2 | Save in Add Custom does nothing when the image address is empty, and says nothing | one reader only | src/components/SelectionModal.tsx:53 |
| F-0206 | P2 | A Midjourney job that is finally blocked stays 'running' in Tasks for ever | confirmed | src/hooks/useAgentTaskBridge.ts:28 |
| F-0207 | P2 | ComfyUI pictures fail after 2 minutes while ComfyUI is still working, and real ComfyUI errors are hidden | confirmed | src/services/comfyUiService.ts:540 |
| F-0208 | P2 | Your own style, shot type or light is saved and shown as chosen, but its words never reach the picture prompt | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:1167 |
| F-0209 | P2 | Output Size is locked for models whose result and price depend on it | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:1231 |
| F-0210 | P2 | Relight uses the shape of another tab, or 16:9, instead of the shape of the picture | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:2482 |
| F-0211 | P2 | Auto can pick a model for which the user has no key | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:2639 |
| F-0212 | P2 | The wide film shape goes to Gemini 3 Pro in a form Gemini does not know, and Feature films start with that shape | partly right | src/workspaces/ImageGenerationWorkspace.tsx:2697 |
| F-0213 | P2 | Reuse in the picture history applies the style, light and camera twice and loses the user's own words | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:3211 |
| F-0214 | P2 | References of older history pictures are dead after the page or app was closed | confirmed | src/workspaces/ImageGenerationWorkspace.tsx:3223 |
| F-0215 | P2 | The button to switch to the edit model is missing exactly when reference pictures exist | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:3780 |
| F-0216 | P2 | The model list was built to show prices, but no price is ever passed in | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:3867 |
| F-0538 | P3 | The style, shot type and light pickers cannot be used with the keyboard | one reader only | src/components/SelectionModal.tsx:134 |
| F-0539 | P3 | Convert to SVG can send a file above the limit and can miss a cost | one reader only | src/services/convertToSvgClient.ts:46 |
| F-0540 | P3 | Auto model picking treats the ordinary word 'can' as a product shot | one reader only | src/utils/modelAutoSelect.ts:35 |
| F-0541 | P3 | Make Image smart router reads 'sparkling' as cheap and 'breakfast' or 'latest' as a quick draft | one reader only | src/utils/smartModelRouter.ts:66 |
| F-0542 | P3 | The model is told to match a moodboard that is not sent | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:1183 |
| F-0543 | P3 | Character tags do not work for Hindi names or names with a dot or apostrophe | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:2495 |
| F-0544 | P3 | Without a Gemini key, Nano Banana 2 is replaced by the dearer Nano Banana Pro but the old price is shown | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:2662 |
| F-0545 | P3 | A library picture that cannot be loaded gives no message | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:5646 |
| F-0714 | P4 | The lens window shows a wrong sentence about a headset | one reader only | src/components/LensSelection.tsx:157 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
