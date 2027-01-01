# IMPORT

## What it is for

Page to bring in media.

Bring video, pictures and sound into the project, find them again, and keep the media folder healthy.

Finds footage on the PC or in other projects, previews it and brings it into the project and the Timeline.

Prepare an imported video for smooth editing.

Rebuild lines of a script from PDF text positions.

MCP control of the Media import page.

Script package import, described by the writer documents. Only the parts needed to check those documents were read.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-IMPORT-01 | Open the media import page | Fully implemented | KEEP | The file in this list is only a thin cover; the real import work is in files read by others. | src/App.tsx:10089-10094 |
| FT-IMPORT-02 | Upload files into the Media Bin | Fully implemented | IMPROVE | It works; only choosing the same file two times in a row does nothing. | src/components/MediaBin.tsx:185-193, src/components/MediaBin.tsx:1053-1060, src/workspaces/media-pro/MediaImportPage.tsx:8 |
| FT-IMPORT-03 | Find media with smart bins such as voice-over, music, generated shots and alternate angles | Partially implemented | IMPROVE | The bins guess from words in the name, prompt and file path, so some files land in the wrong bin. | src/components/MediaBin.tsx:251-263, src/components/MediaBin.tsx:335-363 |
| FT-IMPORT-04 | Bring media from other projects through the library | Fully implemented | KEEP | Files wait in a line, are copied one by one, and each one shows its state. | src/components/MediaBin.tsx:217-246, src/App.tsx:5508-5600 |
| FT-IMPORT-05 | Browse folders of the PC inside the app | Fully implemented | KEEP | Reading only, with a limit of 5000 entries, so a huge folder cannot stop the app. | electron/media-browse.js:78-90 |
| FT-IMPORT-06 | Check the media folder, move unused files to a trash folder and put them back | Fully implemented | KEEP | Nothing is deleted, the list of used files is read again before a move, and every move can be undone. | src/components/MediaHealthDialog.tsx:20-60, electron/main.js:494-515, electron/project-media.js:28-46 |
| FT-IMPORT-07 | Find missing files in another folder | Fully implemented | IMPROVE | A file found once is copied back; a file found more than once is left to the user, but the dialog does not list the places. | src/components/MediaHealthDialog.tsx:53-75, electron/main.js:499-515 |
| FT-IMPORT-08 | Choose files or drop them on the page | Partially implemented | IMPROVE | Files come in with the right length, but the Copy to project folder switch does nothing for them. | src/workspaces/media-pro/MediaImportPage.tsx:407, src/workspaces/media-pro/MediaImportPage.tsx:443 |
| FT-IMPORT-09 | Browse folders with places, recent and favourites | Partially implemented | IMPROVE | On Windows there is no way to another drive letter. | electron/media-browse.js:73, src/workspaces/media-pro/MediaImportPage.tsx:679, src/workspaces/media-pro/mediaBrowserModel.ts:72 |
| FT-IMPORT-10 | Library, project media and bins as sources | Partially implemented | IMPROVE | Work well, but bins are kept in the page's own storage and not in the project. | src/workspaces/media-pro/mediaStore.ts:81, src/workspaces/media-pro/MediaImportPage.tsx:216 |
| FT-IMPORT-11 | Search, filter, sort, grid or list, thumbnail size, preview and file details | Fully implemented | KEEP | Pure functions with tests drive the view. | src/workspaces/media-pro/mediaBrowserModel.ts, src/workspaces/media-pro/MediaCard.tsx |
| FT-IMPORT-12 | Copy to project folder on import | Partially implemented | REPLACE | Small files work; files above about 400 MB cannot be copied. | src/services/projectService.ts:675, src/services/projectService.ts:698, src/App.tsx:5508 |
| FT-IMPORT-13 | Put the selection on the Timeline as a sequence, in click, name or date order | Partially implemented | IMPROVE | The order is right; camera files the browser engine cannot read get 5 seconds. | src/workspaces/media-pro/MediaImportPage.tsx:484, src/App.tsx:4856 |
| FT-IMPORT-14 | Import an OTIO timeline, replace or add | Fully implemented | KEEP | Asks before it replaces the Timeline. | src/workspaces/media-pro/MediaImportPage.tsx:452 |
| FT-IMPORT-15 | Transcribe on import | Disconnected | INVESTIGATE | The page can show the switch, but the app never passes the transcribe step to it. | src/App.tsx:10089, src/workspaces/media-pro/MediaImportPage.tsx:718 |
| FT-IMPORT-16 | Drive the page from the Assistant and MCP (browse, select, options, import, bins, favourites, view) | Fully implemented | KEEP | Eleven tools call the live page, with tests. | src/mcp/modules/mediaTools.ts:33, src/mcp/modules/mediaTools.ts:76, src/workspaces/media-pro/MediaImportPage.tsx:743 |
| FT-IMPORT-17 | Import a large video with a light preview copy | Fully implemented | KEEP | Shows progress in Activity, keeps the original as the source and falls back to the original when the copy fails. | src/services/videoIngestService.ts:1, src/App.tsx:4765 |
| FT-IMPORT-18 | Read a PDF script keeping line layout | Unable to verify | KEEP | Pure layout code read; the import screen is outside my list. | src/services/pdfLayout.ts, src/services/scriptFileImport.ts:9 |
| FT-IMPORT-19 | Browse places, select, set options and import files or links | Fully implemented | KEEP | Runs the page's own import. | src/mcp/modules/mediaTools.ts |
| FT-IMPORT-20 | Transcribe after import | Disconnected | INVESTIGATE | No host function is passed. | src/workspaces/media-pro/MediaImportPage.tsx:467, 587 |
| FT-IMPORT-21 | Import a package folder with a preview before writing | Fully implemented | KEEP | The parser was run directly and it says what it skipped. | src/components/PackageImportButton.tsx:108-146, src/services/projectPackage.ts:611 |

## How data moves

- Passes the media list and the add functions on to the import screen.
- Files come from the file window, drag and drop, the folder browser or other projects. The media list is in the app state and is saved in project.json; the files are copied to the media folder of the project on save. Media health reads the last saved project.json and the media folder.
- The main process lists folders. Chosen files are copied into the project media folder or linked by their file address, then added to the media bin and, if asked, the Timeline. Bins, recent folders and options stay in the page's local storage.
- In: files from disk. Out: media items with a preview address and the original address, saved with the project.
- PDF text items in, ordered lines out to script import.
- Tool > Media page > project media, bins, sequence.
- Markdown files from a chosen folder or from MCP are parsed, previewed, then merged into the story bible, references and shots of the open project.

## Works well, keep

- Simple
- Clean-up can be undone and never deletes.
- Pictures and clips load only when they are near the screen.
- Folder reading is read-only and has a limit.
- The selection keeps its order across folders
- Cards load pictures only when they are near the view
- The same import step serves the page and the MCP tools and reports what was confirmed
- A failed preview copy never blocks the import.
- Pure and testable
- Skipped blocks and unused fields are named in warnings instead of being dropped silently

## In use

- The Media health dialog explains what it will do, traps the keyboard focus and shows errors.
- It reads the last saved project, and says so.
- The tray shows what is selected and what the import will do
- After an import the page waits up to 20 seconds and may say not confirmed
- Space and Enter are taken by the page even on buttons

## Missing

- Bins and labels made by the user.
- Showing the places where a missing file was found when there is more than one.
- A word that a file belongs to a bin by the user's own choice, not by a guess.
- Drive list with memory cards and USB disks
- Copy with a check of the copied file, and a progress bar for big files
- Camera data such as time code, reel and camera name
- Automatic transcription on import
- A shot number taken from the '### Shot' heading when the 'shot:' line is absent

## Improvements, best first

- None from this part
- Search smart bins only in the name, prompt and tool name, and look for whole words.
- Save what kind of sound was generated and use it for the bins.
- Clear the file box after each choice.
- Save the project before Media health reads it, or offer a Save button there.
- Copy in the main process with the existing copy helper
- Take the length from the file check of the main process
- List drive letters on Windows
- Save bins in project.json
- Let Space and Enter work on focused buttons
- Tell the person on the media item when the preview copy failed and the original is used.
- Connect or remove the transcribe option
- Accept braces around creativeDNAOverride and strip surrounding quote marks from prompt and voiceover text

## Tests

- Folder reading and the media health functions have tests. There are no tests for the smart bins, the upload box or the Media health dialog.
- mediaBrowserModel.test.ts and mediaTools.test.ts cover the model and tools well. No test covers large files, the length of unreadable formats or bins after a first save.
- No test file for videoIngestService.
- pdfLayout.test.ts.
- mediaTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0035 | P1 | Camera files the page cannot read come in with a length of 5 seconds | partly right | src/App.tsx:5578 |
| F-0036 | P1 | Files above about 400 MB cannot be imported with Copy to project folder on, which is the default | confirmed | src/services/projectService.ts:675 |
| F-0217 | P2 | The Import folder browser cannot reach another drive on Windows | confirmed | electron/media-browse.js:73 |
| F-0218 | P2 | Smart bins put files in the wrong place because they guess from part of a word and from the folder path | one reader only | src/components/MediaBin.tsx:251 |
| F-0219 | P2 | Space and Enter do not work on focused buttons in Import; Enter starts the import | one reader only | src/workspaces/media-pro/MediaImportPage.tsx:618 |
| F-0220 | P2 | Import bins are kept outside the project and get lost | partly right | src/workspaces/media-pro/mediaStore.ts:81 |
| F-0546 | P3 | Transcribe on import never appears | one reader only | src/App.tsx:10089 |
| F-0547 | P3 | HEIC and TIFF pictures are offered for import but cannot be shown | one reader only | src/workspaces/media-pro/mediaBrowserModel.ts:30 |
| F-0548 | P3 | Copy to project folder does nothing for files from Choose Files or drag and drop | one reader only | src/workspaces/media-pro/MediaImportPage.tsx:419 |
| F-0549 | P3 | media_import with transcribe:true does nothing but looks successful | partly right | src/workspaces/media-pro/MediaImportPage.tsx:467 |
| F-0715 | P4 | Import guide does not mention that other files in Extras are imported | one reader only | docs/GUIDE_HOW_IMPORT_WORKS.md:13 |
| F-0716 | P4 | Choosing the same file again in the Media Bin does nothing | one reader only | src/components/MediaBin.tsx:185 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
