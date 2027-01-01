# LEGACY — Pre-move root implementation
<!-- Disconnected | KEEP | P3 | Compatibility archive | No active production entry resolves to a legacy renderer copy and old references remain available -->

**Disconnected · KEEP · P3** · Compatibility archive

## Workflow and ownership

Root index.tsx:1 and components, services, hooks, utils, constants.tsx and workspaces predate src. docs/LEGACY_ROOT_FOLDERS.md:3 records the retention decision. tsconfig.build.json:3 and vite.config.ts:47 select the modern tree. Hosted API handler files are assessed separately because direct HTTP routing can bypass imports.

## Limits and operational exposure

Duplicate names mislead search and automated coding tools. Missing imports do not establish a live editor failure. There is no active migration UI to repair. Building or serving obsolete examples by accident would add maintenance and exposure.

## Design and transition

Preserve the copies per O-240. Add an import boundary check for production entries, mark historical hits in search, and guide coding assistants toward the live file. No runtime dependency, deletion or folder relocation is needed.

## Verification

Resolve imports from every HTML and desktop entry and flag a deliberately introduced fixture edge. Verify that historical docs and examples remain readable. **Pass when** No active production entry resolves to a legacy renderer copy and old references remain available.
