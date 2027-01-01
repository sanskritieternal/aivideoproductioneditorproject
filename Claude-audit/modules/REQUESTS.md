# REQUESTS

## What it is for

A list of changes the director asked for, with one task per shot.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-REQUESTS-01 | See requests and filter them by status | Fully implemented | KEEP | The filter and its counts come from the saved review data. | src/workspaces/RequestsWorkspace.tsx:30, src/workspaces/requestsFilter.ts:1 |
| FT-REQUESTS-02 | Set a task to open, in progress or done | Fully implemented | KEEP | The status is written to the review data, which is saved in project.json. | src/workspaces/RequestsWorkspace.tsx:40 |
| FT-REQUESTS-03 | Export the requests as JSON or PDF | Fully implemented | KEEP | Both make a real file or print page. | src/workspaces/RequestsWorkspace.tsx:44, src/workspaces/RequestsWorkspace.tsx:55 |
| FT-REQUESTS-04 | Open the shot of a task | Missing | ADD | The shot is only shown as text, so the user must find it by hand. | src/workspaces/RequestsWorkspace.tsx:118 |

## How data moves

- In: change requests and shot tasks from the review data of the open project (made on the Director page) and the shots. Out: task status back into the review data, and exported files.

## Works well, keep

- Small, clear page
- Shows when the picture or clip of a shot is missing
- Links follow a shot when its number changes

## In use

- The empty page says that requests are made on the Director page, but has no button to go there

## Missing

- A button to open the shot
- Adding or removing a request here

## Improvements, best first

- Make Shot N a button that opens the shot in Storyboard or Filming
- Give the status list a label that names the shot

## Tests

- The filter and the request logic have tests; the page is only checked by source text.
