# SCRIPT_GEN_LIBRARY

## What it is for

Here only the builder for your own extras: named sections with limits and checks that become a form in step 6.

The saved niches, structures, styles and extras. This unit covers bringing them in from the old generator folder and checking a film folder.

The shared niches, structures, visual styles, extras, shot presets and music that every film can use.

Keep the rules and lists that all films use: niches, structures, visual styles, shot presets, music styles, extras, word rules and the generator kit.

Makes the art styles of the script library available in the app's style pickers.

Niches, structures, styles, word rules and the generator kit (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_GEN_LIBRARY-01 | Build an extra from sections (text, list, options, choice, chapters) with limits | Fully implemented | IMPROVE | It works for names in Latin letters; two names in Hindi get the same key and the same answer. | src/scriptgen/extraBuilder.ts:17, src/scriptgen/extraBuilder.ts:94, src/scriptgen/extraIds.ts:16 |
| FT-SCRIPT_GEN_LIBRARY-02 | Import from the old generator folder and choose what to replace | Fully implemented | KEEP | Only ticked items are saved, new ones are ticked at the start, and items edited in the app are marked. | src/scriptgen/folderReimport.ts:114, 128, 133, src/workspaces/script-generator/ReimportCard.tsx:57-72 |
| FT-SCRIPT_GEN_LIBRARY-03 | Check a film folder without importing it | Fully implemented | IMPROVE | It reads the files and shows all messages, but shares the dead speaker checks and shows the whole path as the film's name on Windows. | src/scriptgen/folderImport.ts:105, src/workspaces/script-generator/CheckFolderCard.tsx:18-24 |
| FT-SCRIPT_GEN_LIBRARY-04 | Edit niches, structures and styles with save checks and 'used by' information | Fully implemented | KEEP | Problems are shown before saving and films keep the version they were approved with. | src/scriptgen/libraryEdit.ts:38, src/scriptgen/libraryUse.ts:13, src/scriptgen/nicheRules.ts:1 |
| FT-SCRIPT_GEN_LIBRARY-05 | Make, upload or remove a picture for a style | Fully implemented | KEEP | The picture is made small and kept when the Library is imported again. | src/scriptgen/stylePictures.ts:10, src/scriptgen/stylePictures.ts:28, src/scriptgen/stylePictures.ts:68 |
| FT-SCRIPT_GEN_LIBRARY-06 | Use Library styles as looks in a project | Fully implemented | KEEP | Styles and their variations become custom looks of the project. | src/scriptgen/styleLooks.ts:51, src/scriptgen/styleLooks.ts:174, src/services/projectAgentTools.ts:1654 |
| FT-SCRIPT_GEN_LIBRARY-07 | Twelve ready extras for social media, a blog, a newsletter and chat apps | Fully implemented | KEEP | They are offered in step 6 and shown on the Publishing tab after import. | src/scriptgen/socialExtras.ts:40, src/scriptgen/publishing.ts:17, src/scriptgen/publishing.ts:53, src/components/PublishingView.tsx:78 |
| FT-SCRIPT_GEN_LIBRARY-08 | Replace a shot preset id that is no longer in the app | Fully implemented | KEEP | The replacement is used when the shots file is written. | src/scriptgen/presetAliases.ts:45, src/scriptgen/presetAliases.ts:76, src/scriptgen/shots.ts:223 |
| FT-SCRIPT_GEN_LIBRARY-09 | Music styles with a suggested cue for each niche | Fully implemented | KEEP | They are offered in the shots step and sent to the model. | src/scriptgen/music.ts:27, src/scriptgen/music.ts:52, src/scriptgen/shots.ts:436 |
| FT-SCRIPT_GEN_LIBRARY-10 | Find styles that suit a niche | Partially implemented | IMPROVE | No style names Meditation, Horror, Thriller, Romance, Comedy, Action, Mystery, Music Video or Anime as suited. | src/scriptgen/seed/librarySeed.json:1, src/scriptgen/libraryEdit.ts:20 |
| FT-SCRIPT_GEN_LIBRARY-11 | Make, copy, edit and delete niches with their rules | Fully implemented | IMPROVE | Saved items are safe, but unsaved text goes when another item is chosen. | src/workspaces/script-generator/NichesTab.tsx:20-75, src/workspaces/script-generator/BibleRulesBox.tsx:1 |
| FT-SCRIPT_GEN_LIBRARY-12 | Edit story structures, their beats and the frame rules | Fully implemented | IMPROVE | A structure with problems cannot be saved, which protects films; the same loss of unsaved text applies. | src/workspaces/script-generator/StructuresTab.tsx:12-29, src/workspaces/script-generator/StructuresTab.tsx:57-160 |
| FT-SCRIPT_GEN_LIBRARY-13 | Edit visual styles and their variations, with sample pictures | Partially implemented | IMPROVE | Pictures are saved apart from text so neither is lost, but a variation cannot be deleted and one hint is out of date. | src/workspaces/script-generator/StylesTab.tsx:12-59, src/workspaces/script-generator/StylesTab.tsx:83-134, src/workspaces/script-generator/StylesTab.tsx:236 |
| FT-SCRIPT_GEN_LIBRARY-14 | Edit music styles | Fully implemented | KEEP | Saved and also read by the rest of the app. | src/workspaces/script-generator/MusicTab.tsx:11-71, src/services/libraryMusic.ts:15 |
| FT-SCRIPT_GEN_LIBRARY-15 | Build an own extra with a form, limits and checks | Partially implemented | IMPROVE | The form reaches step 6, but the Answers box cannot be typed in normally. | src/workspaces/script-generator/ExtrasTab.tsx:48-186, src/workspaces/script-generator/ExtraSectionEditor.tsx:76-80 |
| FT-SCRIPT_GEN_LIBRARY-16 | Replace outdated shot preset ids and keep word rules for each model | Fully implemented | KEEP | Word rules go with every writing request, and the choice stays with the user. | src/workspaces/script-generator/PresetsTab.tsx:40-111, src/workspaces/script-generator/WordRulesTab.tsx:41-87, src/services/scriptWriterAsk.ts:3-5 |
| FT-SCRIPT_GEN_LIBRARY-17 | Write or download the generator kit, by hand or by itself | Fully implemented | KEEP | The files are made from the app, which is the master of the rules. | src/workspaces/script-generator/KitTab.tsx:43-97, src/workspaces/script-generator/KitAutoWriter.tsx:1, src/workspaces/script-generator/kitWriter.ts:1 |
| FT-SCRIPT_GEN_LIBRARY-18 | Bring items in again from the old generator folder | Fully implemented | KEEP | The user ticks what to take and edited items are left alone. | src/workspaces/script-generator/ReimportCard.tsx:29-120 |
| FT-SCRIPT_GEN_LIBRARY-19 | Pick a library art style and its variation for a picture | Fully implemented | KEEP | Styles are loaded once and shown beside the built-in ones. | src/services/libraryStylePresets.ts:28, src/services/libraryStylePresets.ts:65, src/components/StyleSelection.tsx |
| FT-SCRIPT_GEN_LIBRARY-20 | Browse and edit library items and word rules | Unable to verify | KEEP | Not traced to storage. | docs/pages/PAGE_SCRIPT_GEN_LIBRARY.md |
| FT-SCRIPT_GEN_LIBRARY-21 | Write the Script Format kit into a chosen folder | Unable to verify | IMPROVE | The example folder path in the guide is corrupted. | docs/pages/PAGE_SCRIPT_GEN_LIBRARY.md:28 |

## How data moves

- In: the section list made in the Library. Out: the extra definition in the store; step 6 reads it for the form, the prompt and the file in the Extras folder.
- In: Markdown files from a folder on disk, read through the desktop bridge. Out: Library items in the browser database and a record of the import in the settings.
- In: the built-in seed, the user's edits and files read from an old generator folder. Out: Library records in the browser database, the AI prompts, a fixed copy inside each approved run, and the kit.
- In: the Script Generator database, the built-in seed, the old generator folder and the image model for sample pictures. Out: the same database plus the copy on disk; word rules in their own store; kit files in a folder of the user's choice. Runs take their own copy of niche, structure and look.
- Reads the library style list and gives presets to the pickers; saves nothing.
- Library items are used by runs; the kit is written to a folder the user chooses.

## Works well, keep

- The checks are chosen from a short menu, so no code is needed.
- Problems in the definition are shown beside it.
- Nothing is saved before the user ticks it, and the source folder is never changed.
- A missing folder gives a clear message with Try again and Choose another folder.
- 34 niches with real, useful rules and 30 structures whose shares add up.
- A film keeps its own copy of the rules, so a later Library change does not alter it.
- A run keeps its own copy of the rules, so a Library change does not break a film.
- Each item shows which runs use it.
- Imported items that were edited are never overwritten by a later import.
- One source for styles in the generator and in the pictures
- Says that files edited by the user in the kit folder are kept.

## In use

- The limits of each section are shown in words in the list.
- Each tab is a list on the left and a form on the right with Undo changes and Save.
- Save is off until something changes; nothing warns when the user moves on without saving.

## Overlaps

- **SYS_CAMERA_LOOKS**: Library styles also appear as their own group in the app's style pickers. Suggestion: Keep as decided by the owner; only correct the hint in StylesTab. (src/services/libraryStylePresets.ts:19, src/components/StyleSelection.tsx:5)

## Missing

- A sample answer shown while you build the extra.
- A view of the text differences before an edited item is replaced; only the field names are shown.
- Suited styles for the genre niches.
- Text for 'Keeps out' in the styles: all 100 are empty.
- Undo or a trash for deleted items.
- Delete for a variation type.
- Comparing an edited item with its built-in version.
- Export of a single niche or style to share.

## Improvements, best first

- Use a number in the key when a name has no Latin letters, and warn when two extras would write the same file.
- Split the folder name on both kinds of slash (folderImport.ts:126).
- Show old and new text for a changed item.
- Tag styles for the 9 niches that have none.
- Correct the direction words of the genre niches to the app's own values.
- Split the 'Camera notes' heading that is glued into a rule line in some niches.
- Ask before unsaved text is dropped, in one place (MasterDetail or useDraft) for all tabs.
- Remove the out-of-date sentence about the Look page.
- Add delete for variations with a list of the styles that use them.
- Keep typed text in comma and line boxes.
- Add a small test for the mapping
- Fix the example path.

## Tests

- src/scriptgen/extraBuilder.test.ts (43 tests, all pass). No test uses section names in Hindi.
- The plan, the ticks and the file readers are tested; the folder reading itself is not.
- seed, libraryEdit, libraryUse, music, styleLooks, stylePictures, presetAliases, socialExtras and nicheRules have tests. No test compares the direction words in the niche rules with the app's allowed values.
- libraryEdit, libraryUse, music, extraBuilder, stylePictures, folderReimport, presetAliases and kit tests cover the functions. No test covers unsaved changes when another item is chosen.
- No own test file seen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0326 | P2 | Unsaved Library edits are dropped without a question when you choose another item or tab | confirmed | src/workspaces/script-generator/ui.tsx:110 |
| F-0596 | P3 | Script Generator Library guide shows a broken folder path | one reader only | docs/pages/PAGE_SCRIPT_GEN_LIBRARY.md:28 |
| F-0597 | P3 | Two extra sections with Hindi names get the same answer | one reader only | src/scriptgen/extraBuilder.ts:77 |
| F-0598 | P3 | The genre niches tell the AI to use direction words the app refuses | one reader only | src/scriptgen/seed/librarySeed.json:1 |
| F-0599 | P3 | The Visual styles tab says the Look page does not use this list, but it does | one reader only | src/workspaces/script-generator/StylesTab.tsx:236 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
