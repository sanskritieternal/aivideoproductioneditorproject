# TEAM

## What it is for

The Team page, live presence, locks, and cloud copies of a project.

The Team page: who is here, the recent films as shared spaces, and the project hub in team mode.

The Team part of a project: a shared cloud folder, the people, meeting and storage links, and a chat for the project or one shot.

Shared spaces, cloud folder sync, collaborators, links and chat (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-TEAM-01 | See the crew, locks and latest agent activity | Fully implemented | KEEP | It shows local data on one computer and live data only when a server is configured. | src/workspaces/TeamWorkspace.tsx:27-49, src/components/PresenceBar.tsx |
| FT-TEAM-02 | Shared spaces list | UI only | IMPROVE | It is the recent-projects list under another name; private projects are shown as shared spaces. | src/workspaces/TeamWorkspace.tsx:51-72 |
| FT-TEAM-03 | See other people's pointers | Unable to verify | INVESTIGATE | The code is complete but needs a Supabase server that this copy does not have. | src/components/RemoteCursorOverlay.tsx, src/App.tsx:2528-2600, 10811 |
| FT-TEAM-04 | Copy a project to and from Dropbox or Google Drive | Broken | REPLACE | Sign-in cannot finish in the desktop app, so upload and download can never be reached. | src/services/cloudAuthService.ts:106-153, electron/main.js:369-374, electron/navigation-guard.js:3-20, src/services/cloudSyncService.ts |
| FT-TEAM-05 | Edit the same project together | Unable to verify | INVESTIGATE | It works only with a server address set when the app is built. | src/services/collaborativeProjectService.ts, src/services/realtimeCollaborationService.ts, src/App.tsx:2605 |
| FT-TEAM-06 | See who is present | Unable to verify | INVESTIGATE | The bar is shown, but it needs other people on a shared project, which was not tried. | src/workspaces/TeamWorkspace.tsx:1 |
| FT-TEAM-07 | Open a recent film as a shared space | Fully implemented | KEEP | It opens one of the first eight recent films. | src/workspaces/TeamWorkspace.tsx:1 |
| FT-TEAM-08 | Work in the pipeline in team mode | Fully implemented | KEEP | It is the same hub, and the owner decided to keep the page. | src/App.tsx:10049 |
| FT-TEAM-09 | Choose Dropbox or Google Drive and a shared folder, with auto sync | Unable to verify | KEEP | The choice is saved with the project; the copying itself is in App.tsx, outside my list. | src/workspaces/project-hub/useTeamPhase.tsx:346, src/workspaces/project-hub/useTeamPhase.tsx:353, src/workspaces/project-hub/TeamPhase.tsx:562 |
| FT-TEAM-10 | Push to cloud, pull from cloud, reload the project | Unable to verify | KEEP | The buttons call real functions passed in from the app; I did not trace those. | src/workspaces/project-hub/TeamPhase.tsx:644, src/workspaces/project-hub/TeamPhase.tsx:651, src/workspaces/project-hub/TeamPhase.tsx:658 |
| FT-TEAM-11 | Add, rename, give a role to and remove collaborators | Fully implemented | KEEP | This is a saved list in the project, not real accounts. | src/workspaces/project-hub/useTeamPhase.tsx:58, src/workspaces/project-hub/useTeamPhase.tsx:75, src/workspaces/project-hub/useTeamPhase.tsx:84 |
| FT-TEAM-12 | Meeting links and storage links | Fully implemented | KEEP | Links are saved, opened and removed. | src/workspaces/project-hub/useTeamPhase.tsx:266, src/workspaces/project-hub/useTeamPhase.tsx:296 |
| FT-TEAM-13 | Chat for the project or one shot, with mentions and attachments | Partially implemented | IMPROVE | Messages are saved with the project, but a shot chat is tied to the shot number and nobody is notified. | src/workspaces/project-hub/useTeamPhase.tsx:156, src/workspaces/project-hub/useTeamPhase.tsx:196, src/workspaces/project-hub/useTeamPhase.tsx:228 |
| FT-TEAM-14 | Open shared projects, set up folder sync, add collaborators, save links, chat | Unable to verify | KEEP | Not traced. | docs/pages/PAGE_TEAM.md |

## How data moves

- Presence and locks go over Supabase channels. Shared documents go over a Hocuspocus server. Cloud copies hold project.json and assets in a folder named after the project.
- In: recent projects and the open project from App.tsx. Out: the same as the Project page.
- What is typed goes into the project's collaboration and sync data and is saved in the project file. Other people see it only when the shared folder has copied the project. Attachments are stored as text inside that data.
- Per the guide, sync uses a Dropbox or Google Drive folder.

## Works well, keep

- Nothing is sent when no server is set.
- Uses the same hub, so there is no second copy of the pipeline
- Works without an account or a server.
- Empty states and labels are clear.

## In use

- Reached by the 'Team & sync' button below the steps.

## Overlaps

- **PROJECT**: The whole pipeline Suggestion: Keep apart as decided (src/App.tsx:10031, src/App.tsx:10049)

## Missing

- A plain message on the Team page that live sharing is not set up in this copy
- For one local owner nothing important is missing
- A sign that someone else has the project open.
- A notice when a new message arrives.

## Improvements, best first

- Hide cloud and live parts when they cannot work, or use the sign-in flow that publishing accounts already use
- Use a stable project id in place of the folder path for live rooms
- Say on the page that shared spaces are the recent films on this PC
- Tie shot chats to the shot id.
- Save attachments as files in the project folder.
- Remove the long list of unused imports in TeamPhase.tsx (lines 1-417) and WorldbuildingPhase.tsx (lines 1-410).
- Remove the owner's test project names from the Team reference page.

## Tests

- Only the channel name is tested. Cloud sign-in, upload, download and conflicts have no tests.
- Only a source text check in src/workspaces/calmProjectPages.test.ts.
- I found no test for useTeamPhase or TeamPhase.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0700 | P3 | Dropbox and Google Drive sign-in cannot finish in the desktop app | confirmed | src/services/cloudAuthService.ts:108 |
| F-0701 | P3 | Cloud copies would fail for Hindi names and mix projects with the same name | one reader only | src/services/cloudSyncService.ts:58 |
| F-0702 | P3 | Projects with Hindi names in one folder share the same live room | one reader only | src/services/realtimeChannelId.ts:8 |
| F-0703 | P3 | Shot chats stay with the number when shots are renumbered | one reader only | src/workspaces/project-hub/useTeamPhase.tsx:179 |
| F-0704 | P3 | The Team page calls all recent projects 'Shared spaces' | one reader only | src/workspaces/TeamWorkspace.tsx:52 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
