# SCRIPT_GEN_SETTINGS

## What it is for

Here the choice of who answers the steps (the app model or an outside agent) and the backup of everything.

Choose who answers the AI steps, where films are kept, and back up or restore everything the generator holds.

Where the AI runs, storage, backup and old-folder import (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_GEN_SETTINGS-01 | Choose the app model or an agent, and test it | Fully implemented | KEEP | The choice is saved, the wizard follows it, and the test sends a real small request. | src/scriptgen/aiRoute.ts:8, src/scriptgen/aiRoute.ts:19, src/scriptgen/backup.ts:167, src/workspaces/script-generator/SettingsAiStorage.tsx:15 |
| FT-SCRIPT_GEN_SETTINGS-02 | Export everything to one file and bring it back | Partially implemented | IMPROVE | Runs, Library, channels and topics come back, but several settings in the file are ignored without a word. | src/scriptgen/backup.ts:29, src/scriptgen/backup.ts:85, src/scriptgen/backup.ts:143, src/workspaces/script-generator/SettingsAiStorage.tsx:68 |
| FT-SCRIPT_GEN_SETTINGS-03 | Choose app model or MCP agent, and test each | Partially implemented | IMPROVE | The choice is saved and most wizard steps follow it, but some AI buttons and the topic refill still use the app model. | src/workspaces/script-generator/SettingsAiStorage.tsx:17-54, src/scriptgen/aiRoute.ts:8-20 |
| FT-SCRIPT_GEN_SETTINGS-04 | Export everything to one file and restore it | Fully implemented | KEEP | The file holds niches, structures, styles, extras, music, runs, settings with topics and channels, and word rules; edited items are kept unless overwrite is ticked. | src/workspaces/script-generator/SettingsAiStorage.tsx:69-90, src/scriptgen/backup.ts:31-44, src/scriptgen/backup.ts:84-152 |
| FT-SCRIPT_GEN_SETTINGS-05 | Export one run as a folder and keep a copy before Redo all | Fully implemented | KEEP | The setting is read before a redo and the copy appears on the Runs page. | src/workspaces/script-generator/SettingsAiStorage.tsx:91-105, src/workspaces/script-generator/WizardWorkspace.tsx:138-143 |
| FT-SCRIPT_GEN_SETTINGS-06 | Choose or clear the master folder of all films | Fully implemented | KEEP | The wizard uses the folder for every film. | src/workspaces/script-generator/MasterFolderCard.tsx:10-32, src/workspaces/script-generator/useFilmFolder.ts:24-37 |
| FT-SCRIPT_GEN_SETTINGS-07 | Import the old generator folder and check a project folder | Fully implemented | KEEP | The import shows what it found before it writes, and the check runs the same checker as step 5. | src/workspaces/script-generator/SettingsWorkspace.tsx:24-107, src/workspaces/script-generator/CheckFolderCard.tsx:18-40 |
| FT-SCRIPT_GEN_SETTINGS-08 | Back up a run before Redo all with AI | Fully implemented | KEEP | The checkbox saves a library setting; its effect on Redo all was not re-tested. | src/workspaces/script-generator/SettingsAiStorage.tsx:125 |
| FT-SCRIPT_GEN_SETTINGS-09 | Choose App model or MCP agent, export and import backups, master folder | Unable to verify | KEEP | Not traced. | docs/pages/PAGE_SCRIPT_GEN_SETTINGS.md |

## How data moves

- In: the whole store and the word lists. Out: one JSON file; on import, items go back into the store and your own edited items are kept unless you tick overwrite.
- In: the settings record, a backup file, an old generator folder or a project folder. Out: settings in the Script Generator database, a backup file, package folders on disk.
- Settings live in the script generator library; export writes files.

## Works well, keep

- A restore never overwrites your edited items unless you ask.
- The result names what was left alone.
- The backup covers all parts of the generator, including word rules.
- A restore never replaces edited items or runs without the overwrite tick.
- The model test sends one very small request and says how long it took.

## In use

- The overwrite tick says it is for items and runs; it does not say that the card rules depend on it too.
- Desktop-only buttons are off in a browser and say why.
- Every long action shows a busy word on its button.

## Missing

- An automatic backup file by date.
- Automatic dated backups with a list to restore from.
- A preview of what a backup would change before it is applied.
- Leaving out pictures or runs to make a smaller file.

## Improvements, best first

- Restore every setting when the store is still at its defaults, and list the settings that were not taken.
- Show the counts in a backup file before the import starts.
- Make the MCP agent sentence true, or list the buttons that still use the app model.
- Add a Do not ask again answer for the master folder and show it here.

## Tests

- src/scriptgen/backup.test.ts (9 tests) and aiRoute.test.ts (5 tests), all pass. No test checks which settings do not come back.
- src/scriptgen/backup.test.ts and aiRoute.test.ts cover the backup and the route. The page itself is only checked for layout names.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0328 | P2 | Importing a full backup leaves out settings without saying so | partly right | src/scriptgen/backup.ts:143 |
| F-0601 | P3 | With the MCP agent route chosen, some buttons and the topic refill still use the app's own model | one reader only | src/workspaces/script-generator/SettingsAiStorage.tsx:49 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
