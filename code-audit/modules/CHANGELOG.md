# CHANGELOG — Search release history
<!-- Fully implemented | KEEP | P2 | Context help | The package version is discoverable after filtering and clearing search without a second release list -->

**Fully implemented · KEEP · P2** · Context help

## Workflow and ownership

The local feed and APP_VERSION enter src/workspaces/ChangelogWorkspace.tsx:3. Query and kind select entries (:15) and the installed badge is computed at :48. No server mutation is needed. src/config/appVersion.test.ts:1 protects release order.

## Limits and operational exposure

A filter can hide the current release. Large history is a reading and rendering cost. The release feed should never be treated as an executable update command. Guide shares the data but has different search intent.

## Design and transition

Keep one generated feed. Add an explicit jump to installed version, a no-results reset and optional local topic grouping for “what changed here”. Preserve version anchors and full history. Avoid a second index of manually written release content.

## Verification

Simulate many versions, no results and a preselected kind. Test keyboard navigation, installed badge and agreement with the package version. **Pass when** The package version is discoverable after filtering and clearing search without a second release list.
