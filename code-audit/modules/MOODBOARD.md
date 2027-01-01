# MOODBOARD — Visual research canvas
<!-- Partially implemented | EXPAND | P2 | Creative context | An approved board item remains pinned to its source revision after reordering or changing the research result -->

**Partially implemented · EXPAND · P2** · Creative context

## Workflow and ownership

Resolve images, extract frames and import research into categorized boards, then place, connect and resize items using src/workspaces/MoodboardWorkspace.tsx:332, :466, :566, :608 and :847. Assistant imports enter src/App.tsx:7044. Project serialization handles legacy and categorized forms in src/services/projectService.ts:1235 and :1256.

## Limits and operational exposure

Board geometry, artistic intent and approved generation references have distinct lifetimes. Drag-heavy selection needs keyboard equivalents. Remote fetches have consent and provenance implications. Full-size images in a large canvas add decode pressure.

## Design and transition

Keep the canvas. Add a “use as direction” action that previews crop, role, scope, attribution and destination before creating a reference link. Cache thumbnails separately. Make suggested palette clusters reversible. Preserve old coordinates and leave prior images unapproved until explicitly selected.

## Verification

Use a broken URL, duplicate images, keyboard-only placement and a second category. Reopen with networking disabled and compare coordinates and credit. **Pass when** An approved board item remains pinned to its source revision after reordering or changing the research result.
