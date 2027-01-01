# ASSET_LIBRARY

## What it is for

My files here are the Convert to SVG window and the asset packs.

Shows pictures, clips and sounds of this project and of recent projects in one place, with stock photos and asset packs.

Read part: the hook that gathers assets of the current and recent projects.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-ASSET_LIBRARY-01 | Turn a picture into an SVG with a price shown first | Unable to verify | KEEP | The code is complete, but a real conversion waits for the owner's test pictures and spending. | src/components/ConvertToSvgDialog.tsx:20-65, src/workspaces/AssetLibraryWorkspace.tsx:677, src/workspaces/ImageGenerationWorkspace.tsx:5705 |
| FT-ASSET_LIBRARY-02 | Import, export and restore packs of presets and 3D items | Fully implemented | KEEP | Packs are checked, saved in the app's browser storage, and read again at the next start. | src/workspaces/AssetLibraryWorkspace.tsx:207, src/workspaces/AssetLibraryWorkspace.tsx:403-422, src/data/assetPacks.ts:462-500 |
| FT-ASSET_LIBRARY-03 | Browse with collections, search, sort, thumbnail size and keyboard | Partially implemented | IMPROVE | Works, but Recent first shows the oldest first. | src/workspaces/AssetLibraryWorkspace.tsx:288, src/workspaces/AssetLibraryWorkspace.tsx:297 |
| FT-ASSET_LIBRARY-04 | Look at an asset large and see its details | Fully implemented | KEEP | Details and preview come from the project data. | src/workspaces/AssetLibraryWorkspace.tsx:302, src/workspaces/AssetLibraryWorkspace.tsx:328 |
| FT-ASSET_LIBRARY-05 | Open a picture in Photo, or a clip in the button called Open in Edit | Partially implemented | IMPROVE | The clip button opens Compositing, not Edit. | src/workspaces/AssetLibraryWorkspace.tsx:622, src/workspaces/AssetLibraryWorkspace.tsx:655, src/App.tsx:10073 |
| FT-ASSET_LIBRARY-06 | Download an asset | Unable to verify | INVESTIGATE | It is a plain download link to a local file address; I could not check it without the app. | src/workspaces/AssetLibraryWorkspace.tsx:623, src/workspaces/AssetLibraryWorkspace.tsx:657 |
| FT-ASSET_LIBRARY-07 | Use an asset of another project here | Missing | ADD | There is no button that adds it to this project. | src/workspaces/AssetLibraryWorkspace.tsx:575, src/workspaces/AssetLibraryWorkspace.tsx:652 |
| FT-ASSET_LIBRARY-08 | Upload files into the project | Fully implemented | KEEP | Uses the same add-media step as the rest of the app. | src/workspaces/AssetLibraryWorkspace.tsx:213 |
| FT-ASSET_LIBRARY-09 | Search Unsplash, add or download a photo | Fully implemented | KEEP | Needs a key from Settings; the photographer is credited. Not run live. | src/workspaces/AssetLibraryWorkspace.tsx:342, src/workspaces/AssetLibraryWorkspace.tsx:362, src/services/unsplashService.ts:110 |
| FT-ASSET_LIBRARY-10 | Asset packs: built-in, import, export, use, remove | Fully implemented | KEEP | Packs are read from a small file and can be removed with Undo. | src/workspaces/AssetLibraryWorkspace.tsx:383, src/workspaces/AssetLibraryWorkspace.tsx:395, src/workspaces/AssetLibraryWorkspace.tsx:413, src/workspaces/AssetLibraryWorkspace.tsx:427 |
| FT-ASSET_LIBRARY-11 | Convert a picture to SVG (paid) | Unable to verify | KEEP | The path is complete in code; the owner put real conversions on hold. | src/components/ConvertToSvgDialog.tsx, src/services/convertToSvgClient.ts:85 |
| FT-ASSET_LIBRARY-12 | Show media, references and shot pictures from other projects | Fully implemented | IMPROVE | Works, but loads every recent project on each page visit and moves the agent folder. | src/hooks/useLibraryAssets.ts |

## How data moves

- The source picture goes to the hosted fal service with the user's key. The SVG comes back as a new picture in the library; the original stays. Imported packs are saved in the browser storage of the app.
- Reads media, references and shots of the open project, and opens every recent project from disk to list theirs. Uploads, stock photos and SVG files go into the media bin of the open project.
- Reads recent project files; nothing is saved.

## Works well, keep

- The highest price is shown before the start and the real cost after it.
- An unfinished drawing is said clearly.
- The window cannot be closed by Escape or a click outside while it is working.
- Every asset shows which project it comes from
- Stock photos keep photographer credit and use Unsplash's own download step
- One broken project does not stop the list

## In use

- Without a key the window says where to add one.
- Arrow keys move the selection but do not scroll it into view
- Opening the page reads all recent projects in full each time

## Overlaps

- **IMPORT**: Import has its own Library source, and the media bin has a library tab Suggestion: Share one part: one list loader and one add-to-project step for all three (src/workspaces/AssetLibraryWorkspace.tsx:228, src/hooks/useLibraryAssets.ts:1, src/workspaces/media-pro/MediaImportPage.tsx:520)

## Missing

- A file copy of imported packs, so they are not lost with the browser storage.
- Add to this project, to the Timeline or to a character
- Real dates, ratings or tags on assets
- Caching

## Improvements, best first

- Save a finished conversion even when the page was left while it was working.
- Sort by a real date, newest first
- Add an Add to this project button that uses the same code as Import
- Name the clip button after the page it opens
- Use the shared useLibraryAssets hook
- Use a read-only, cached load without side effects

## Tests

- Asset packs have tests for reading, replacing and saving. The dialog itself has no test in my area.
- unsplashService.test.ts, assetPacks.test.ts and convertToSvg.test.ts cover the services. No test for sorting or the page.
- None seen for this hook.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0123 | P2 | Recent first in the Asset Library shows the oldest first | one reader only | src/workspaces/AssetLibraryWorkspace.tsx:297 |
| F-0124 | P2 | Assets of other projects cannot be used from the Asset Library | one reader only | src/workspaces/AssetLibraryWorkspace.tsx:652 |
| F-0510 | P3 | Asset Library details panel and 'Convert to SVG' disappear on windows 1100 px wide or less | one reader only | index.css:5822 |
| F-0511 | P3 | A paid SVG is thrown away when the page is left while it is being made | one reader only | src/components/ConvertToSvgDialog.tsx:52 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
