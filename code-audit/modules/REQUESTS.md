# REQUESTS — Change execution and handoff
<!-- Fully implemented | IMPROVE | P1 | Review revisions | Resolving a task and approving a replacement are distinguishable in the filtered report and after reload -->

**Fully implemented · IMPROVE · P1** · Review revisions

## Workflow and ownership

The task-status and report workflow reads the same ReviewData as Director (src/App.tsx:10432). src/workspaces/RequestsWorkspace.tsx:40, :44 and :55 change status and export JSON or printable HTML via src/services/reviewLogic.ts:256. This classification covers local reporting, without assuming remote assignment.

## Limits and operational exposure

Report generation can lose context when a target shot changes or a filter hides dependencies. Exports can contain private notes. Large reports can be costly to print. A completed task alone conveys no frame-level approval.

## Design and transition

Keep a separate worklist over the shared review store. Add revision links, selected-view versus all counts, a redaction preview and a reopen reason. Infer likely duplicate requests by shared target and require editorial confirmation. Keep existing export fields alongside optional anchors.

## Verification

Filter a multi-shot request, close one task, export both scopes, reopen, then remove a target. Confirm numbering, escaped note text, missing-target count and stable IDs. **Pass when** Resolving a task and approving a replacement are distinguishable in the filtered report and after reload.
