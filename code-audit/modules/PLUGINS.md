# PLUGINS — Plugin discovery and color assets
<!-- Partially implemented | REFACTOR | P2 | Extension catalog | A failed update preserves the installed LUT and the catalog states whether a pack contributes data or invokes a host -->

**Partially implemented · REFACTOR · P2** · Extension catalog

## Workflow and ownership

Inspect GitHub sources, install, enable and update records via src/workspaces/PluginsWorkspace.tsx:184, :200, :216 and src/services/pluginService.ts:261, :359, :397. Installed records use a local key (:66). Color integration explicitly adds a LUT (:127). Native OFX is a distinct process reached through electron/preload.js:255.

## Limits and operational exposure

Repository discovery and asset activation can look like arbitrary executable plugin support. Remote source changes, partial downloads, quota and untrusted content have different impacts from a native host failure. Repeated inspection can be slow.

## Design and transition

Keep separate execution boundaries. Use one descriptor for origin, pinned revision, contribution kind, required permissions, installed bytes and compatibility. Stage downloads, validate locally and retain rollback. Convert prior records to unverified descriptors and suggest matching grades by metadata only.

## Verification

Exercise missing branch, stale preview, invalid LUT, storage failure, offline reload and absent host. Ensure disabled assets stop appearing without erasing project looks. **Pass when** A failed update preserves the installed LUT and the catalog states whether a pack contributes data or invokes a host.
