# SYS_MODEL_LIST

## What it is for

The lists of picture, video and 3D models offered in the project steps, with labels, badges, what each can do and the price question.

Facts about each video model: lengths, sizes, formats, sound and frames, with sources and dates.

The Models tab, model pickers, model retirement table and user-added models.

Shared record of what each model can do and whether it was verified, plus built-in hosted text models.

Knows which models and providers exist, what each can take, which are switched off or replaced, what has been seen to work, and picks a model on Auto.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_MODEL_LIST-01 | Pick from built-in, added and own endpoint models, with badges and prices | Fully implemented | CENTRALIZE | The lists work and have parity tests, but lengths, shapes and limits of the same models are written again in the filming code. | src/workspaces/project-hub/modelCatalogs.ts:402, src/workspaces/project-hub/ModelSelects.tsx:1, src/workspaces/project-hub/useShotVideoGeneration.ts:395 |
| FT-SYS_MODEL_LIST-02 | See what the chosen video model will change in a shot before paying | Partially implemented | EXPAND | Length notes work, but no note appears for the models that are always filmed in 16:9. | src/workspaces/project-hub/ShotLimitNote.tsx:1, src/services/shotLimitNote.ts:50, src/workspaces/project-hub/FilmingPhase.tsx:1360 |
| FT-SYS_MODEL_LIST-03 | See what was checked for a model and when | Fully implemented | KEEP | Each fact has a source and a read date. | src/data/videoModelFacts.ts:35, src/data/videoDurationOptions.ts:20 |
| FT-SYS_MODEL_LIST-04 | Know whether a model speaks the line | Partially implemented | CENTRALIZE | A second hand-written list disagrees with the fact table for several models. | src/services/videoNarrationPrompt.ts:93, src/data/videoModelFacts.ts:52 |
| FT-SYS_MODEL_LIST-05 | Use catalog models and added endpoints by one route | Fully implemented | KEEP | Bodies are built from the catalog entry, so only accepted fields are sent. | src/services/falVideoCatalog.ts:1, src/services/videoCatalogRouter.ts:1, src/data/replicateVideoBodies.ts:1 |
| FT-SYS_MODEL_LIST-06 | Browse, search and filter every model and provider | Fully implemented | KEEP | Reads the shared registry. | src/components/ModelsPanel.tsx |
| FT-SYS_MODEL_LIST-07 | Show or hide a model in pickers | Fully implemented | KEEP | Saved in model preferences. | src/components/ModelsPanel.tsx |
| FT-SYS_MODEL_LIST-08 | Use a text model for pipeline text or picture checks and test it | Fully implemented | KEEP | Writes the single stored choice and keeps the test result. | src/components/ModelsPanel.tsx, src/components/ModelsConnectionsList.tsx |
| FT-SYS_MODEL_LIST-09 | Add a newer text model or fal video model, mark a model replaced and undo | Fully implemented | IMPROVE | Works; Restart now reloads without saving. | src/components/AddModelPanel.tsx |
| FT-SYS_MODEL_LIST-10 | Warn about and swap retired models | Fully implemented | KEEP | Stopped models are swapped or refused before anything is sent. | src/data/modelLifecycle.ts |
| FT-SYS_MODEL_LIST-11 | Searchable model dropdowns with status and evidence | Fully implemented | KEEP | Options are greyed with a reason, as the owner decided. | src/components/ModelPicker.tsx, src/components/ModelDropdownBody.tsx, src/components/ModelEvidenceDetails.tsx |
| FT-SYS_MODEL_LIST-12 | One model list with task, input, availability and verification labels | Fully implemented | KEEP | Honest 'not verified' labels and alias keeping for old projects. | src/services/modelCapabilityRegistry.ts:120-502 |
| FT-SYS_MODEL_LIST-13 | Built-in hosted text models | Unable to verify | INVESTIGATE | The file says none was run with a real key. | src/services/hostedTextModels.ts:11-100 |
| FT-SYS_MODEL_LIST-14 | Switch models off so pickers hide them (selection kept) | Fully implemented | KEEP | Saved and respected by the list helper. | src/services/modelPrefs.ts:68 |
| FT-SYS_MODEL_LIST-15 | Test a text or picture model | Partially implemented | IMPROVE | The token setting is likely to fail for reasoning models. | src/services/modelTest.ts:85 |
| FT-SYS_MODEL_LIST-16 | Mark a model replaced by a newer one and move saved choices | Partially implemented | IMPROVE | Text and picture check choices are not moved. | src/services/modelReplacements.ts:24 |
| FT-SYS_MODEL_LIST-17 | Add a new fal video model version | Fully implemented | KEEP | Validated; needs a restart to appear. | src/services/userFalVideoModels.ts:40, src/components/AddModelPanel.tsx |
| FT-SYS_MODEL_LIST-18 | See dated evidence that a model worked | Fully implemented | KEEP | Honest wording, and paid checks are gated. | src/services/modelEvidence.ts:148 |
| FT-SYS_MODEL_LIST-19 | Auto picks a picture or video model from the shot's content | Fully implemented | IMPROVE | Keyword errors such as 'can'. | src/utils/modelAutoSelect.ts:35 |
| FT-SYS_MODEL_LIST-20 | Smart router with a typed goal on Make Image | Fully implemented | MERGE | A second keyword-based picker beside Auto. | src/utils/smartModelRouter.ts:66, src/workspaces/ImageGenerationWorkspace.tsx:1269 |
| FT-SYS_MODEL_LIST-21 | Warn when a model cannot take a shot | Fully implemented | KEEP | Used by the shot limit note. | src/services/modelLimits.ts:104 |
| FT-SYS_MODEL_LIST-22 | Rank models that fit a shot by price (routeModelsForShot) | Disconnected | INVESTIGATE | No caller outside its own file and tests. | src/services/modelLimits.ts:152 |
| FT-SYS_MODEL_LIST-23 | Provider key cards with reasons for providers that have none | Fully implemented | KEEP | A test keeps cards and providers in step. | src/services/providerKeyCards.ts:40 |

## How data moves

- In: fixed lists, the fal catalogue, added models and the user's own endpoints from Settings. Out: the pickers, the price line and the routing in the filming and picture code.
- In: hand-kept facts with links. Out: choices on Create Videos, Setup and Filming, and request bodies.
- Registry plus localStorage preferences, replacements and user entries in; picker lists and stored choices out.
- Static records plus catalog declarations in memory; pickers read them.
- Static registry plus the user's switches, replacements, evidence and added fal models from localStorage feed the pickers and Auto.

## Works well, keep

- Tests fail when an added model is missing from the pickers or has another label.
- Auto never picks one of the user's own endpoints.
- Facts carry their source and date.
- Tests compare the length lists with the facts.
- Dates and sources recorded for each retirement
- Saved projects keep working after a replacement
- Saved ids stay valid through aliases
- Switching off or replacing a model never rewrites saved projects.
- Planned providers are clearly labelled as not wired.

## In use

- The two main pickers are drop-downs made of plain boxes, so the keyboard cannot open them.

## Overlaps

- **modelAutoSelect, smartModelRouter and modelLimits.routeModelsForShot**: Three separate ways of choosing a model Suggestion: Merge into one: limits filter first, content ranking second, goal (cost or speed) last. (src/utils/modelAutoSelect.ts:190, src/utils/smartModelRouter.ts:200, src/services/modelLimits.ts:152)

## Missing

- One table that says per model which picture shapes it takes, used by both the note and the request.
- Combined limits such as length with size and frame rate as data, not as comments.
- Image, voice and music models still need code to add
- One Auto picker that uses the real limits and prices together with the content rankings.

## Improvements, best first

- Move length, shape and reference facts of each video model into one table and let the filming code read it.
- Read speech, sound and price-per-size from this table everywhere.
- Re-check the retirement table often; it has one read date (2026-12-23) and Creatify Aurora stops on 2027-01-03
- Check each hosted text model once when a key exists (parameter names differ per provider)
- Add the two missing setting keys to replacement.
- Fix the Test request.
- Whole-word matching in both pickers.

## Tests

- addedModels, modelIdParity, modelSurfaceCoverage and videoModelFacts cover ids and labels. Picture shape per model is not covered.
- videoModelFacts, falVideoCatalog and modelDefaultSeconds have tests; no test compares the speaking list with the fact table.
- Named tests cover lifecycle, registry, replacements, evidence and surface coverage; not opened.
- modelCapabilityRegistry test exists by name.
- Most files have tests; Auto routing tests cover task support, not the keyword classification.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0431 | P2 | 'Restart now' after adding a fal video model reloads the app without saving | one reader only | src/components/AddModelPanel.tsx:123 |
| F-0432 | P2 | 'Replace with newer version' does not move the text model or picture check choice | confirmed | src/services/modelReplacements.ts:24 |
| F-0433 | P2 | Models page Test is likely to report GPT-5 and other reasoning models as failed | one reader only | src/services/modelTest.ts:85 |
| F-0434 | P2 | Models that make their own sound are treated as silent | one reader only | src/services/videoNarrationPrompt.ts:105 |
| F-0435 | P2 | Video model 'Auto' always makes 5-second clips and never uses cast pictures | partly right | src/workspaces/project-hub/useShotVideoGeneration.ts:468 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
