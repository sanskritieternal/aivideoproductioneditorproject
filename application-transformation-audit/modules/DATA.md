# DATA — Portable project files, migration and recovery
<!-- Partially implemented | REFACTOR | P0 | Project repository | An interrupted save or future schema never silently discards the last valid project or its asset references -->

**Partially implemented · REFACTOR · P0** · Project repository

## Workflow and ownership

The app saves at src/App.tsx:3985 and :4184. src/services/projectService.ts:818 collects assets, assembles known fields (:1600), applies passthrough and awaits the bridge (:1639). electron/main.js:428 writes assets, electron/project-file-recovery.js:91 replaces JSON and :134 loads with recovery. src/services/projectSchema.ts:13 sets v2 and :53 leaves the ordered migration list empty.

## Limits and operational exposure

JSON replacement cannot alone guarantee that all referenced bytes changed together. Unknown root fields are preserved, nested behavior is contract-dependent. cueTimeline, choreography and auteurScript at projectService.ts:1627 are absent from the known set at projectSchema.ts:16. Known values currently win (:47), so this is redundant classification, not proof of overwriting. Large snapshots and path-keyed caches need bounded lifetimes.

## Design and transition

Keep folders and read-only newer-version behavior. Stage media, verify references and lengths, commit the manifest and last-good pointer, then prune only unreferenced staging. Derive the known-key set from the serializer. Surface recovery as compare or save copy. Suggest relinks locally by fingerprints, never write on open.

## Verification

Inject failures between media and JSON writes and reopen v1, v2 and higher fixtures including sidecars, renamed folders and unknown fields. Assert a usable recovery path without silent replacement. **Pass when** An interrupted save or future schema never silently discards the last valid project or its asset references.
