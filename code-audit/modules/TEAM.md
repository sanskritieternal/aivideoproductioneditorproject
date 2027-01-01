# TEAM — Presence and shared project context
<!-- Partially implemented | REDESIGN | P1 | Collaboration sessions | Two users can distinguish local recents, connected presence and synchronized edits, and recover divergent changes offline -->

**Partially implemented · REDESIGN · P1** · Collaboration sessions

## Workflow and ownership

Team composes PresenceBar, recent paths and the Project hub (src/workspaces/TeamWorkspace.tsx:8, :59 and src/App.tsx:10034). Presence sessions start at src/App.tsx:2534 via src/services/realtimeCollaborationService.ts:107. Collaborative state starts at :2610 via src/services/collaborativeProjectService.ts:217 and its Y.Doc. Separate cloud JSON/asset transfer exists at src/services/cloudSyncService.ts:256 and :460.

## Limits and operational exposure

Being listed locally does not mean a collaborator can open the same media. Presence, locks, document convergence and folder writes have different failure modes. Whole-document replacement (:357) warrants conflict and latency tests. Presence and cursor data need project scope and expiry.

## Design and transition

Keep presence ephemeral. Present independent indicators for membership, document state and missing media. Introduce a base revision for offline reconciliation, per-resource authority and a read-only diff before merge. Offer a local summary of changed shots with links. Old folders stay standalone unless shared deliberately.

## Verification

Connect two isolated fixtures, partition one, edit different shots then the same shot, revoke a member and reconnect. Verify no duplicate messages and compare exported snapshots. **Pass when** Two users can distinguish local recents, connected presence and synchronized edits, and recover divergent changes offline.
