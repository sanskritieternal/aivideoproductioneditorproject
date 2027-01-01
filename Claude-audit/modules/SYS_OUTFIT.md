# SYS_OUTFIT

## What it is for

An older page for a swimsuit base picture and outfits of a character.

Clothes of the characters: plan and draw outfits, change single garments, and choose the right outfit for each shot.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_OUTFIT-01 | Give a character a base body picture and outfits with prompts and clothing pictures | Disconnected | REMOVE | No menu entry opens the page and a saved start page OUTFIT is sent to Project; outfits are now made in Concept. | src/workspaces/OutfitWorkspace.tsx, src/App.tsx:2984, 10052 |
| FT-SYS_OUTFIT-02 | Generate Outfits from the script for one character | Partially implemented | IMPROVE | It plans and draws outfits, but replaces every outfit that is already there without asking. | src/workspaces/project-hub/useConceptPhase.ts:1377, src/workspaces/project-hub/useConceptPhase.ts:1416, src/workspaces/project-hub/ConceptPhase.tsx:1268 |
| FT-SYS_OUTFIT-03 | Generate All Outfits for characters that have none | Fully implemented | KEEP | It skips characters that already have outfits. | src/workspaces/project-hub/useConceptPhase.ts:1856, src/workspaces/project-hub/ConceptPhase.tsx:1143 |
| FT-SYS_OUTFIT-04 | Generate Outfits on the Scene Wall for all characters | Partially implemented | IMPROVE | It runs for every character with a picture, so it replaces all existing outfits of the film. | src/workspaces/project-hub/useConceptPhase.ts:1790, src/workspaces/project-hub/SceneWallPhase.tsx:472 |
| FT-SYS_OUTFIT-05 | Garment slots: write, upload, make, pick or remove a piece, then apply it to the character | Fully implemented | IMPROVE | The pieces are saved and sent to the model, but applying them overwrites the old outfit picture. | src/workspaces/project-hub/useConceptPhase.ts:797, src/workspaces/project-hub/useConceptPhase.ts:1248, src/workspaces/project-hub/useConceptPhase.ts:1439 |
| FT-SYS_OUTFIT-06 | Clothing reference pictures for a whole outfit | Fully implemented | KEEP | Uploads are saved with the outfit and sent with the render. | src/workspaces/project-hub/useConceptPhase.ts:785, src/workspaces/project-hub/useConceptPhase.ts:896 |
| FT-SYS_OUTFIT-07 | Outfit angles | Partially implemented | IMPROVE | With models other than Qwen only one picture comes back, and it takes the place of the outfit picture. | src/workspaces/project-hub/useConceptPhase.ts:1764, src/workspaces/project-hub/useConceptPhase.ts:1229 |
| FT-SYS_OUTFIT-08 | Swimsuit base: upload, use the character picture, make with AI, clear | Partially implemented | IMPROVE | It works with a fal key only, and a child known only by the Age field takes the adult route. | src/workspaces/project-hub/useConceptPhase.ts:1322, src/workspaces/project-hub/ConceptPhase.tsx:1449 |
| FT-SYS_OUTFIT-09 | Choose the models for outfits and angles | Fully implemented | KEEP | The choice is remembered and an unusable model falls back safely; this has tests. | src/workspaces/project-hub/outfitAngleModels.ts:60, src/workspaces/project-hub/useConceptPhase.ts:991 |
| FT-SYS_OUTFIT-10 | Automatic outfit for each shot, with a reason and carry-over from the shot before | Fully implemented | KEEP | It reads the scene text, scores the outfits and repairs a choice whose outfit is gone. | src/workspaces/project-hub/useWardrobeMatching.ts:180, src/workspaces/project-hub/useWardrobeMatching.ts:292 |
| FT-SYS_OUTFIT-11 | Choose the outfit of a character for one shot by hand | Fully implemented | KEEP | The choice is saved on the shot and wins over the automatic one. | src/workspaces/project-hub/useWardrobeMatching.ts:352 |

## How data moves

- It would change the characters of the open project; it has no store of its own.
- Outfit ideas come from the script and the text model. Pictures come from the outfit model with the character picture, clothing references and garment pieces. Everything is saved under the character's outfits. The chosen outfit id is saved on each shot and its picture goes along when the shot is drawn.

## Works well, keep

- The automatic choice explains itself and keeps clothes the same from shot to shot.
- Garment pieces and clothing references are kept as separate files in the project.
- The missing-outfit case after a change is repaired by picking again.

## Overlaps

- **PROJECT**: Outfits of a character Suggestion: Keep the Concept version only. (src/App.tsx:2984, 10052)

## Missing

- Older versions of an outfit picture.
- A lock on an outfit that is finished.
- A table of outfits by scene for the whole film.

## Improvements, best first

- Check that Concept covers every option, then delete the page and its workspace name
- Add new outfits next to the old ones, and ask before replacing.
- Give outfits the same version list as reference pictures.
- For outfit angles, run the same named angles as for characters and leave the main picture alone.

## Tests

- None.
- outfitEndpointModel.test.ts runs the model choice rules and checks the source text of the wardrobe file. Nothing runs the outfit choice for a shot, the replacing of outfits, or outfit angles.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0089 | P1 | Generate Outfits replaces all outfits of a character without asking | confirmed | src/workspaces/project-hub/useConceptPhase.ts:1416 |
| F-0436 | P2 | New outfit pictures and outfit angles overwrite the old picture | one reader only | src/workspaces/project-hub/useConceptPhase.ts:1778 |
| F-0726 | P4 | The Outfit page is dead code and its file boxes would fail | one reader only | src/workspaces/OutfitWorkspace.tsx:220 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
