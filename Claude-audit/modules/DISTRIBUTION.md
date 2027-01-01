# DISTRIBUTION

## What it is for

Plan platforms and times, write upload packages, mark what was uploaded and upload to YouTube as private.

One list of what is planned, exported and uploaded across the open and recent projects.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-DISTRIBUTION-01 | Tick platforms, set a time, choose the finished video, see the checklist | Fully implemented | KEEP | Saved to storyBible.publishPlan. | src/components/PublishPlanPanel.tsx:99-268, src/services/publishPlan.ts |
| FT-DISTRIBUTION-02 | Write an export package per platform into the project | Fully implemented | KEEP | Staged, verified and swapped; the earlier package and the user's own files are kept. | electron/publish-files.js:107-213, src/services/publishPackageFiles.ts |
| FT-DISTRIBUTION-03 | Mark uploaded or take the mark away; outdated packages are shown | Fully implemented | KEEP | Revision of what was exported is recorded. | src/components/PublishPlanPanel.tsx, src/services/distributionQueue.ts |
| FT-DISTRIBUTION-04 | See delivery state per project and platform, with overdue and clash counts | Fully implemented | KEEP | Reads each project.json and lists what could not be read. | src/workspaces/DistributionWorkspace.tsx:40-158, src/services/distributionQueue.ts |
| FT-DISTRIBUTION-05 | Upload to YouTube from here (current project) | Unable to verify | KEEP | The panel is outside my files. | DistributionWorkspace.tsx (YouTubeUploadPanel) |

## How data moves

- Publish details and the chosen video path go to publish:writePackage; receipts come back into the publish plan of the project.
- Reads recentProjects and up to 50 project.json files; read only.

## Works well, keep

- Package writing is careful against half-written output
- A failed export is recorded with a plain reason
- Unreadable projects are named

## Missing

- Direct posting for other platforms (waits for the owner)
- A note when more than 50 recent projects are cut off

## Improvements, best first

- None urgent
- Refresh 'now' so overdue updates while the page stays open

## Tests

- publish-files, publish-package-write, publishPlan, publishPackage, publishRevision and distributionQueue tests exist.
