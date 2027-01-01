# DASHBOARD

## What it is for

The first page: how far the open project is, what is running, and quick ways back into work.

The home page in the Vivid style: what was made today, what waits for the user, and the state of the open film.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-DASHBOARD-01 | See counts: recent projects, shots filmed, active jobs, providers connected | Fully implemented | KEEP | The counts come from live project, task and key data and are tested. | src/workspaces/DashboardWorkspace.tsx:164-172, src/workspaces/dashboardCounts.test.ts |
| FT-DASHBOARD-02 | Continue working on, with Setup, Production and Delivery bars and a Resume button | Partially implemented | IMPROVE | Setup and Production work, but the Delivery bar counts exports of other projects. | src/workspaces/DashboardWorkspace.tsx:155-161, src/services/projectProgress.ts:81, src/App.tsx:8241-8248 |
| FT-DASHBOARD-03 | Progress by scene, with a list of shots whose video is older than the picture | Fully implemented | KEEP | It is computed from the shots and has five passing tests. | src/components/SceneProgressCard.tsx, src/services/sceneProgress.ts, src/services/sceneProgress.test.ts |
| FT-DASHBOARD-04 | Open, remove or delete a recent project | Fully implemented | KEEP | Delete moves the folder to a recovery folder and asks first. | src/workspaces/DashboardWorkspace.tsx:175-230, src/App.tsx:3370-3380 |
| FT-DASHBOARD-05 | See which AI providers and local agents are connected | Fully implemented | IMPROVE | It works, but local text models, local agents and several keys do not count toward the Setup bar. | src/workspaces/DashboardWorkspace.tsx:103-122, 144-153, src/App.tsx:821-837 |
| FT-DASHBOARD-06 | See the last six tasks | Fully implemented | KEEP | It reads the shared task list. | src/workspaces/DashboardWorkspace.tsx:165-168 |
| FT-DASHBOARD-07 | Vivid layout: jobs today, waiting items, clock, seven-day chart | Fully implemented | KEEP | It is a separate view of the same data and is tested. | src/services/homeSummary.ts, src/services/homeSummary.test.ts |
| FT-DASHBOARD-08 | See today's finished and failed jobs | Partially implemented | IMPROVE | The numbers are right, but the list shows only the six newest jobs, so failed ones can be hidden. | src/workspaces/VividHome.tsx:141, src/workspaces/VividHome.tsx:187 |
| FT-DASHBOARD-09 | See and do what is waiting | Partially implemented | IMPROVE | The buttons work, but only four items are shown and there is no way to see the rest. | src/workspaces/VividHome.tsx:125, src/workspaces/VividHome.tsx:200 |
| FT-DASHBOARD-10 | See how far the open film is | Fully implemented | KEEP | It is counted from the real shots and timeline. | src/workspaces/VividHome.tsx:117 |
| FT-DASHBOARD-11 | Open a recent film, a folder or start a new film | Fully implemented | KEEP | It shows six of the known films and says so. | src/workspaces/VividHome.tsx:165, src/workspaces/dashboardCounts.ts:1 |

## How data moves

- In: open project (shots, references, timeline clips), recent projects, task list, saved export queue, keys. Out: only navigation and project open/delete. Nothing of its own is saved except the job history in the browser store.
- In: job history, running tasks, shots, timeline count, recent projects and provider state. Out: only page changes and retries.

## Works well, keep

- Every number is derived from real data; no sample figures were found.
- Deleting a project is recoverable.
- All numbers come from real data
- The label says how many films are shown of how many

## In use

- No waiting state is needed; data is already in memory.
- Delete asks twice on the card itself.

## Overlaps

- **PROJECT**: The same progress is calculated in three places with different input Suggestion: Share one function that builds the input, because the three results already disagree. (src/workspaces/DashboardWorkspace.tsx:155, src/workspaces/ProjectHubWorkspace.tsx:1686, src/App.tsx:8242)
- **PROJECTS**: Recent project cards with open and delete Suggestion: Keep apart, but both should read the same longer list. (src/workspaces/DashboardWorkspace.tsx:175-230)

## Missing

- Total running time and total cost of the open project at a glance
- A picture of the last frame worked on for each recent project
- A See all link for jobs and for waiting items

## Improvements, best first

- Pass the timeline name to the progress function, as the Project page and the agent tool already do
- Use one shared helper to build the progress input, so the three callers cannot differ again
- Count local models and agents as a valid generation route
- Show failed jobs first, or open the job list filtered to failed
- Add See all to Waiting for you

## Tests

- projectProgress, sceneProgress, homeSummary and dashboardCounts test the pure functions. No test checks what the Dashboard passes in, which is where the Delivery fault is.
- The recent project count has a test. The home page parts are only checked by source text.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0167 | P2 | The Dashboard shows Delivery 100% for a project that was never exported | confirmed | src/workspaces/DashboardWorkspace.tsx:155 |
| F-0522 | P3 | The Dashboard Setup bar ignores local models, agents and several keys | one reader only | src/App.tsx:821 |
| F-0523 | P3 | The home page says See the list below for failed jobs, but the list can leave them out | one reader only | src/workspaces/VividHome.tsx:187 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
