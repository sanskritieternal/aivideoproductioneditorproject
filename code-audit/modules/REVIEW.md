# REVIEW — Director feedback and annotations
<!-- Partially implemented | EXPAND | P1 | Review revisions | A note remains attached to the reviewed take after a shot reorder and a replacement demands a fresh decision -->

**Partially implemented · EXPAND · P1** · Review revisions

## Workflow and ownership

Score and annotate in src/workspaces/ReviewWorkspace.tsx:107, :113 and :188. A change request (:171) expands into shot tasks via src/services/reviewLogic.ts:116 and :135. Shared ReviewData is supplied by src/App.tsx:10403 and persisted via src/services/projectService.ts:1523.

## Limits and operational exposure

Annotation lookup uses shot number and asset type. A corrected number can still describe a different version of the image. Large drawings increase save cost. Approval must identify the reviewer and the exact material shown. Links to changes should survive switching workspaces.

## Design and transition

Use existing shotId tracking plus take and media revision, actor and frame coordinates. Keep numeric labels as presentation data. Expose unresolved legacy anchors for confirmation. Offer an optional summary grouping similar notes, always showing the original drawings and reviewer.

## Verification

Review take A, request a change, reorder and select B. Reopen offline and compare overlays at two preview sizes. Reject unauthorized approval and mark the old decision historical. **Pass when** A note remains attached to the reviewed take after a shot reorder and a replacement demands a fresh decision.
