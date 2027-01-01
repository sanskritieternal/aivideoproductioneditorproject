# SYS_PROJECT_SAVE

## What it is for

The parts of saving that my pages depend on: copying media into the project and listing files for the cloud copy.

Only the shot media part was read here.

The part of App.tsx that opens, saves, autosaves, closes and switches projects, and saves before the app quits.

Type definitions of everything saved in a project: clips, shots, references, story bible, world, reviews, usage and costs.

Main-process side of saving, loading, backing up, restoring, copying and removing project folders and their media.

Saves the open project as project.json plus media files, loads it again, keeps history and media health tools, and keeps a disk copy of browser databases.

The history and restore dialog and the header's project folder actions (only the parts my files reach).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_PROJECT_SAVE-01 | Save media, moodboard and design with the project | Partially implemented | IMPROVE | One unreadable file stops the whole save, and every media file is read again each time. | src/services/projectService.ts:909, src/services/projectService.ts:1272, src/services/projectService.ts:1621 |
| FT-SYS_PROJECT_SAVE-02 | Send project files to the cloud copy | Partially implemented | IMPROVE | The list of files misses several kinds, yet the app says all assets were uploaded. | src/services/projectAssetService.ts:40, src/App.tsx:3812, src/App.tsx:3872 |
| FT-SYS_PROJECT_SAVE-03 | Find missing files and put them back (Media health) | Fully implemented | KEEP | It searches for the missing file and copies it to the expected place; I read only its start. | src/components/MediaHealthDialog.tsx:15 |
| FT-SYS_PROJECT_SAVE-04 | Turn temporary picture addresses into lasting ones for ages, angles and marketing | Fully implemented | KEEP | Small tested helpers used by save. | src/services/imageUrlPersistence.ts:7, src/services/marketingAssetPersistence.ts:5 |
| FT-SYS_PROJECT_SAVE-05 | Removing media stays removed after reopen | Broken | REFACTOR | Old media paths are carried into the new record (tested). | src/services/projectService.ts:1314-1318 |
| FT-SYS_PROJECT_SAVE-06 | Open a project and save the current one first | Fully implemented | KEEP | Saves the open project, asks before discarding if the save fails, then loads; untitled work is not covered. | src/App.tsx:3502-3625 |
| FT-SYS_PROJECT_SAVE-07 | Autosave after edits | Fully implemented | KEEP | Debounced save with a retry when too soon, written through a temp file with backup and history. | src/App.tsx:4164-4345, electron/main.js:428-447 |
| FT-SYS_PROJECT_SAVE-08 | Choose a project folder from the Project menu | Broken | REDESIGN | Saying Not now to loading an existing project still attaches the editor to that folder and autosaves over it. | src/App.tsx:3664-3730, src/components/Header.tsx:240-243 |
| FT-SYS_PROJECT_SAVE-09 | Save before quitting | Partially implemented | IMPROVE | Saves only projects that have a folder, closes even if the save fails, and has an 8 second limit. | src/App.tsx:8387-8395, electron/quitCoordinator.js |
| FT-SYS_PROJECT_SAVE-10 | Save with Ctrl+S | Missing | ADD | The menu shows the shortcut but no key handler calls save. | src/components/Header.tsx:251 |
| FT-SYS_PROJECT_SAVE-11 | Keep project data with optional newer fields so older projects still open | Unable to verify | KEEP | Newer fields are optional in the types; load and migration code was not part of this reading list. | src/types.ts:1-2774 |
| FT-SYS_PROJECT_SAVE-12 | Save a project and its media files to a folder | Partially implemented | IMPROVE | Works for one save at a time, but two overlapping saves can remove both project.json and its backup. | electron/main.js:428-447, electron/project-file-recovery.js:91-133 |
| FT-SYS_PROJECT_SAVE-13 | Open a project, falling back to the backup copy when project.json is damaged | Partially implemented | IMPROVE | Load uses the backup, but the folder probe only looks for project.json. | electron/main.js:417-420,543-576, electron/project-file-recovery.js:136-160 |
| FT-SYS_PROJECT_SAVE-14 | Save the open project when the window is closed | Partially implemented | IMPROVE | The window closes even when the save fails, after 8 seconds, or when the project was never given a folder. | electron/quitCoordinator.js:8, src/App.tsx:8387-8395 |
| FT-SYS_PROJECT_SAVE-15 | Keep and restore earlier versions of a project | Fully implemented | KEEP | Automatic and named copies, and the current file is kept before a restore. | electron/main.js:519-541, electron/project-history.js:71-108, src/components/ProjectHistoryDialog.tsx:52 |
| FT-SYS_PROJECT_SAVE-16 | Find unused, missing and duplicate media, move unused to a project trash, put back, relink | Fully implemented | IMPROVE | Safe by design; a cleanup stopped half way is not listed for putting back. | electron/project-media.js:59-197, src/components/MediaHealthDialog.tsx |
| FT-SYS_PROJECT_SAVE-17 | Duplicate, rename and summarise a project from the list | Fully implemented | KEEP | Traced from IPC to disk writes. | electron/main.js:690-785, electron/project-duplicate.js:44-78 |
| FT-SYS_PROJECT_SAVE-18 | Delete a project's files (moved to DeletedProjects) | Partially implemented | IMPROVE | Nothing lists, restores or empties DeletedProjects, and Documents or Desktop are not protected. | electron/main.js:633-683, electron/trash-guard.js:31-44 |
| FT-SYS_PROJECT_SAVE-19 | Second copy of the recent projects list and of browser database records | Fully implemented | KEEP | Both write through a temporary file. | electron/recent-projects-store.js, electron/store-copy.js, electron/main.js:787-790,1183 |
| FT-SYS_PROJECT_SAVE-20 | Save and autosave the project (manual, Ctrl+S, timer) | Broken | REDESIGN | Saving works for new content, but file naming by number or position destroys pictures after reordering or removal. | src/services/projectService.ts:818, src/App.tsx:3940, src/App.tsx:4160 |
| FT-SYS_PROJECT_SAVE-21 | Open a project and get pictures, clips and settings back | Partially implemented | IMPROVE | Loading works, but removed shot items return because old paths stay in the saved record. | src/services/projectService.ts:1314 |
| FT-SYS_PROJECT_SAVE-22 | Protect a file made by a newer version (read-only) and keep unknown keys | Fully implemented | KEEP | Version check blocks normal save and Save As is allowed. | src/services/projectSchema.ts:44, src/App.tsx:3940 |
| FT-SYS_PROJECT_SAVE-23 | Version history, media health, relink, trash, duplicate, rename | Unable to verify | INVESTIGATE | I read the service calls and main handlers but not the screens. | src/services/projectService.ts:1900, electron/main.js:492 |
| FT-SYS_PROJECT_SAVE-24 | Bring saved browser data back from a copy on disk | Fully implemented | KEEP | Restore runs before any read or write and tells the user. | src/services/diskCopy.ts:40, src/services/diskCopyApp.ts:55 |
| FT-SYS_PROJECT_SAVE-25 | Keep Bulk queue checkpoints with the project | Unable to verify | INVESTIGATE | The mirror logic is clear; callers were not traced. | src/services/projectQueueFiles.ts:45 |
| FT-SYS_PROJECT_SAVE-26 | Save at once after a bulk import and keep a copy before bulk changes | Unable to verify | KEEP | Events are defined here; the listeners were not traced. | src/services/saveSoon.ts:8 |
| FT-SYS_PROJECT_SAVE-27 | Keep a named copy of the project | Fully implemented | KEEP | Copies the last saved file and says so. | src/components/ProjectHistoryDialog.tsx, src/services/projectService.ts:1946 |
| FT-SYS_PROJECT_SAVE-28 | Restore an earlier version | Partially implemented | IMPROVE | Unsaved edits are dropped. | src/components/ProjectHistoryDialog.tsx:47, electron/main.js:528 |
| FT-SYS_PROJECT_SAVE-29 | Choose a project folder from the header | Broken | REDESIGN | 'Not now' still takes over the folder and autosave overwrites it. | src/App.tsx:3664-3710 |

## How data moves

- The page collects bytes for each item, sends them to the main process, and the main process writes the files and project.json.
- Shot media addresses become files under media/ and relative paths in project.json.
- React state (story, references, shots, media, timeline, module extras) goes to saveProjectToFolder, then over IPC to electron, which writes asset files and project.json atomically with a backup and history copies. Loading reverses this. The recent list is kept in localStorage with a second copy in the app data folder.
- Types only; saving and loading are elsewhere.
- The page sends the whole project object plus asset bytes or source paths over IPC. The main process writes media files, then project.json through a worker thread (temporary file, parse check, backup, history, rename). Loading returns the parsed project with file:// links. Extra copies live in the app data folder (recent-projects.json, store-copies, DeletedProjects, media-cache).
- Page state (bible, references, shots, media bin, timeline and tool states) goes to saveProjectToFolder, which turns addresses into files and sends them with project.json over IPC to the project folder. Loading turns relative paths back into file addresses.
- project.json in the project folder, with a backup and compressed history beside it; written through the desktop bridge.

## Works well, keep

- References and shots are skipped when they did not change
- Proxy videos are copied by the main process and tolerate a missing source
- Unknown fields in project.json are kept
- Unchanged assets are not rewritten
- project.json is written atomically
- A save that fails while switching projects asks before discarding
- Newer-format projects open read-only
- Recovery banner and repair confirmation for a damaged project.json
- Fields are well documented, including which are running state.
- Temporary file is re-read and parsed before it replaces the live file.
- A damaged primary never replaces a good backup.
- Compressed history with separate kept copies.
- Media cleanup re-reads the references and only moves files.
- Relative paths are checked against leaving the project folder.
- project.json is written atomically with a backup and recovery
- Shared context pictures are stored once by content hash
- Data URL pictures are decoded once per save chain
- Newer-version files open read-only
- Temp file, parse check, backup and rolling history on every save
- Named copies are not pruned with automatic ones

## In use

- Autosave is on by default: 20 s after an edit, at least 60 s apart
- A failed autosave is reported once per failure run
- Save waits up to 15 s for a save already running

## Missing

- A save that finishes and lists what it could not read
- A warning when quitting or switching with work that has no folder
- Ctrl+S
- A guard against writing a different project over an existing project.json
- A lock so only one write per project folder runs at a time.
- A warning or cancel option when closing with unsaved work or running jobs.
- A screen to restore or empty deleted projects.
- A one-click 'back up this whole film to another drive'.
- A check before save that lists missing files instead of failing
- Media file versioning, so history restore brings back the matching pictures
- Save progress and size for large projects
- A refusal in the main process to write one project over a different one

## Improvements, best first

- Use the unchanged check and the main-process copy for all media
- Collect problems per file and still write project.json
- Build the cloud list from all saved paths in project.json, not from a fixed list of fields
- Clear stale path fields
- Stable media file names
- On Not now, stop without changing the project path
- Ask before quit or switch when there is no folder and the content is not empty
- On quit, keep the window open with a choice if the save fails
- Add a Ctrl+S handler
- Queue all project.json writers per folder in the main process and give each write a unique temporary name.
- Rename over the old file instead of removing it first.
- Make project:probe also accept project.backup.json.
- On close, keep the window open and ask when the save fails or there is no folder.
- Write the media trash manifest before and during the moves.
- Name all media files by lasting id plus content hash
- Clear all old path keys before writing a shot record
- Do not re-read files that are already at their target path
- Tolerate a missing source file and report it
- Add tests for renumber, remove and missing file
- Fix the folder choice flow
- Save before restore

## Tests

- imageUrlPersistence.test.ts and marketingAssetPersistence.test.ts exist. I saw no test for projectAssetService or for a save with an unreadable file.
- The only test listed for this file, src/config/appVersion.test.ts, checks version and changelog, not these flows.
- Good coverage of single saves, damaged files, history and media cleanup. No test seen for two saves at once, for a failed save during close, or for the probe with only a backup.
- projectService tests cover unchanged files, shared context pictures, schema versions, proxies and extra assets. No test was found by name or search for renumbering, removal of items, clearing a shot field or a missing source file.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0012 | P0 | Choose Project Folder, then 'Not now', overwrites the other project in that folder | confirmed | src/App.tsx:3668 |
| F-0013 | P0 | "Choose Project Folder" wipes nodes, set design, scene map and more from a project that was never saved | confirmed | src/App.tsx:3696 |
| F-0014 | P0 | Inserting or renumbering shots, then saving twice, permanently overwrites one shot's pictures with another's | confirmed | src/services/projectService.ts:522 |
| F-0090 | P1 | Closing the window throws work away when the save fails or the project was never saved | confirmed | src/App.tsx:8387 |
| F-0091 | P1 | One missing media file makes every project save fail | confirmed | src/services/projectService.ts:909 |
| F-0092 | P1 | Removing an outfit clothing photo (or another item in a numbered list), then saving twice, destroys a different photo | confirmed | src/services/projectService.ts:1084 |
| F-0093 | P1 | Removed or archived pictures, clips and voice come back after the project is reopened | confirmed | src/services/projectService.ts:1314 |
| F-0094 | P1 | After a project is reopened, narration recordings cannot be found for placing under shots | confirmed | src/services/projectService.ts:1783 |
| F-0095 | P1 | Some Replicate pictures are kept only as a temporary web address, which can later make every project save fail | confirmed | src/services/replicateService.ts:272 |
| F-0437 | P2 | A project with only its backup file is treated as not existing | confirmed | electron/main.js:417 |
| F-0438 | P2 | Deleted projects pile up on the system drive with no way to see or empty them | confirmed | electron/main.js:667 |
| F-0439 | P2 | Two overlapping saves can leave a project with no project.json and no backup | partly right | electron/project-file-recovery.js:119 |
| F-0440 | P2 | 'Delete files too' accepts Documents, Desktop or a media drive folder as a whole project | confirmed | electron/trash-guard.js:31 |
| F-0441 | P2 | The menu shows Ctrl+S for Save Project but the key does nothing | confirmed | src/components/Header.tsx:251 |
| F-0442 | P2 | Restore Earlier Version loses edits not yet saved, although the dialog says the open state is kept | confirmed | src/components/ProjectHistoryDialog.tsx:47 |
| F-0443 | P2 | The cloud copy leaves out many project files but says all were uploaded | one reader only | src/services/projectAssetService.ts:40 |
| F-0444 | P2 | Each autosave reads every media bin file in full again | confirmed | src/services/projectService.ts:909 |
| F-0445 | P2 | Closing the app during a 3D build can leave its buttons blocked for good | one reader only | src/services/projectService.ts:1177 |
| F-0446 | P2 | Redoing a start frame, end frame, sketch or voice overwrites the old file, so undo and earlier versions show the new one | one reader only | src/services/projectService.ts:1366 |
| F-0675 | P3 | A media cleanup stopped half way cannot be undone from the app | one reader only | electron/project-media.js:138 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
