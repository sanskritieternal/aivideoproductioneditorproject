# GUIDE — Searchable instructions and history
<!-- Fully implemented | KEEP | P2 | Context help | Offline help survives a malformed remote bundle and the visible source and version match the selected topic -->

**Fully implemented · KEEP · P2** · Context help

## Workflow and ownership

Built-in content, changelog and archived sync entries feed the page (src/workspaces/GuideWorkspace.tsx:3, :10). Search runs at :241, optional newer bundle fetch at :249 and parse at :252 through src/services/guideBundle.ts:48. Development sync (:213) calls a loopback plugin in scripts/guide-sync-plugin.mjs:10.

## Limits and operational exposure

Remote documentation can diverge from local behavior. Heavy archives can delay search. A version or hash alone cannot prove instructions apply to installed providers. Keep help text separate from trusted agent instructions and editing commands.

## Design and transition

Keep built-in fallback and developer-only sync. Add a source and compatibility badge with links to active page sections. Index headings once per bundle. Rank help by active action locally, retaining free search. Accept older schema only through existing parser paths.

## Verification

Try offline startup, invalid data, older guide and development sync cancellation. Check that no file writes result from reading help. **Pass when** Offline help survives a malformed remote bundle and the visible source and version match the selected topic.
