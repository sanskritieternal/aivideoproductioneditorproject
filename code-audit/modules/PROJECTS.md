# PROJECTS — Folder operations and recent projects
<!-- Fully implemented | IMPROVE | P1 | Project catalog | A stale folder cannot redirect a command to a different project and a failed rename leaves both lists usable -->

**Fully implemented · IMPROVE · P1** · Project catalog

## Workflow and ownership

Browse, filter, inspect and create folders. Summary reads at src/workspaces/ProjectsTableView.tsx:128 use src/services/projectService.ts:775 and electron/main.js:690. Rename, duplicate and removal (:197, :215, :235) delegate via src/App.tsx:3368 to desktop handlers at electron/main.js:633, :749 and :772. Recent records have separate persistence at :789. Classification covers this desktop folder workflow.

## Limits and operational exposure

List removal and trash are distinct operations with different stakes. Dashboard repeats the interaction. Folder paths are mutable locators, expensive to probe on unavailable drives and sensitive in diagnostics. Project duplication should fork identity while retaining source lineage.

## Design and transition

Centralize the operation result, item identity and pending indicator, leave both views intact. Cache summary by path and observed revision, bound parallel reads and dismiss late responses. Import old recent entries lazily. Suggest “locate moved folder” from evidence with confirmation before relink, never automatically delete.

## Verification

Simulate slow media, an open folder, duplicate names, missing permissions and cancellation. Verify original bytes and recent records. **Pass when** A stale folder cannot redirect a command to a different project and a failed rename leaves both lists usable.
