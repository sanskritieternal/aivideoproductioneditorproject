# ASSET_LIBRARY — Reusable media, stock and packs
<!-- Partially implemented | CENTRALIZE | P1 | Asset catalog | A stock item reused through Library and Import retains identical source, licence and parent revision after reopen -->

**Partially implemented · CENTRALIZE · P1** · Asset catalog

## Workflow and ownership

Upload, search across recent work, bring stock in, move to Photo or Composite, or import a pack manifest. See src/workspaces/AssetLibraryWorkspace.tsx:207, :238, :356, :389 and src/App.tsx:10061. The recent read loads projects through projectService. The projection at :95 overlaps src/hooks/useLibraryAssets.ts:52 and :229.

## Limits and operational exposure

Project deserialization per recent folder competes with editing. A partial load can look like an empty result. URL-based reconstruction at src/App.tsx:4714 and :5508 risks losing credit or exposing another project path. A reachable file does not establish reuse permission.

## Design and transition

One indexed read model should serve browsing and ingest. Persist parent media ID, revision, rights, content fingerprint and copy versus link choice. Retain pack-specific actions. Backfill only known metadata and retain source paths locally. Offer opt-in visual grouping with local thumbnails and cancellable indexing.

## Verification

Index two folders containing same-named variants and one offline folder. Import a pack, revoke access and reopen the copy with source offline. Measure reads on second search. **Pass when** A stock item reused through Library and Import retains identical source, licence and parent revision after reopen.
