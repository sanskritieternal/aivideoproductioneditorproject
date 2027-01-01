# PROJECTS

## What it is for

Here: the list of recent projects and its safety copy.

The list of saved films: start, open, rename, copy, delete and queue films for an autonomous run.

The recent-project list that App.tsx keeps and passes to the Projects and Dashboard pages.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PROJECTS-01 | Find and open any saved project | Partially implemented | IMPROVE | Only the last eight projects are kept; older ones drop out of the list with no word. | src/App.tsx:3350-3362, 3394-3403, electron/recent-projects-store.js:8, docs/pages/PAGE_PROJECTS.md:5 |
| FT-PROJECTS-02 | Keep the list safe when the browser store is lost | Fully implemented | KEEP | A second copy is written to a file and read back when the first is missing. | src/services/recentProjectsStore.ts, src/services/recentProjectsStore.test.ts, src/App.tsx:2834-2850 |
| FT-PROJECTS-03 | Duplicate, rename, remove from list, delete to a recovery folder | Fully implemented | KEEP | Each action works on the folder and updates the list. | src/App.tsx:3365-3404 |
| FT-PROJECTS-04 | See, search and filter all saved films | Partially implemented | IMPROVE | Only the eight newest films are kept in the list; older ones cannot be found by search. | src/App.tsx:3358, src/App.tsx:3399, src/workspaces/ProjectsTableView.tsx:64 |
| FT-PROJECTS-05 | Start a new film with name, start page and narrator voice | Fully implemented | KEEP | It makes the project and opens the chosen page. | src/workspaces/ProjectsTableView.tsx:128, src/App.tsx:3744 |
| FT-PROJECTS-06 | Open a film from the list or from a folder | Fully implemented | IMPROVE | It works, but a missing folder is not named as missing in the list. | src/workspaces/ProjectsTableView.tsx:512, src/App.tsx:3346 |
| FT-PROJECTS-07 | Rename a film | Fully implemented | KEEP | The title is changed on disk; the open film is left out on purpose. | src/App.tsx:3383 |
| FT-PROJECTS-08 | Duplicate a film | Partially implemented | IMPROVE | The folder is copied, but the Setup choices are not, because they are not in the folder. | src/App.tsx:3393, electron/main.js:772 |
| FT-PROJECTS-09 | Remove a film from the list or delete its files | Fully implemented | KEEP | The two choices are clear and deleted files go to a recovery folder. | src/App.tsx:3368 |
| FT-PROJECTS-10 | Select films and run them autonomously, with stop, hold, skip and retry | Fully implemented | KEEP | The buttons are connected to the autonomous run list. | src/workspaces/ProjectsTableView.tsx:400 |
| FT-PROJECTS-11 | See all saved projects | Partially implemented | EXPAND | Only the newest 8 are remembered. | src/App.tsx:3358, src/App.tsx:3399 |

## How data moves

- Opening or saving a project -> list in the browser store -> copy in recent-projects.json in the app data folder.
- In: the recent project list from browser storage (recent_projects_v1) with a saved copy on disk, and the state of each project.json. Out: new, copied, renamed and moved project folders, and entries in the autonomous list.
- Open and save events update the list, which is written to localStorage recent_projects_v1 and to a copy in the app data folder.

## Works well, keep

- The project folders are never touched by the list limit.
- Delete asks what to delete and uses a recovery folder
- Rename writes the project file and not only the list
- The autonomous list can be controlled from the same page
- A second copy of the list survives a lost page store

## In use

- Search and status filter work on the short list only
- An empty list explains how to start

## Overlaps

- **DASHBOARD**: Recent films and the New project and Open folder buttons Suggestion: Keep both, but store the list once without the limit of eight (src/workspaces/VividHome.tsx:165, src/workspaces/dashboardCounts.ts:1)
- **TEAM**: Shared spaces shows the same recent films Suggestion: Keep apart; it is only a short view (src/workspaces/TeamWorkspace.tsx:1)

## Missing

- Archive of older projects
- Search for projects on disk
- All films, not only eight
- A clear mark and a Find folder button when a folder is missing
- Sorting by date, length or cost
- A picture for each film
- A full project library beyond 8 entries

## Improvements, best first

- Raise the limit to the 50 that the file already allows and add search
- Say in a notice when an entry leaves the list
- Keep all known films and let the Dashboard show the newest six
- Scan a chosen projects folder for films that are not in the list
- Show Folder not found for a missing path
- Remove the 8 limit for the stored list and limit only what Dashboard shows

## Tests

- Three tests for the saved copy. No test for the limit of eight.
- A source text test checks the button names. The saved recent list has its own test. Nothing tests that a ninth film stays in the list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0064 | P1 | The Projects page keeps only eight films; older ones disappear without a word | confirmed | src/App.tsx:3358 |
| F-0587 | P3 | A film whose folder is missing shows as Pending | one reader only | src/workspaces/ProjectsTableView.tsx:64 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
