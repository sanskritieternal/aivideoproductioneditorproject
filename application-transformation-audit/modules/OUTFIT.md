# Module Audit: `OUTFIT` — Standalone Outfit Workspace (Orphaned)

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Disconnected · DEPRECATE · P2**

## 1. Current purpose
Legacy standalone wardrobe/outfit reference manager for attaching a swimsuit base image and per-outfit clothing reference images to character `ReferenceItem` records (`src/workspaces/OutfitWorkspace.tsx:1-354`). Fully superseded by `ProjectHub/ConceptPhase` + `useConceptPhase`.

## 2. Current architecture
- Single self-contained component `OutfitWorkspace.tsx` (`354L`) taking `{ references, setReferences, onOpenProject }`.
- Filters `references.filter(r => r.type === 'character')` (`L16-19`), renders a character list sidebar (`L132-164`) and an inline editor for `swimsuitBaseUrl` and `outfits[].clothingReferenceUrls` (`L166-348`).
- Still lazy-imported in `src/App.tsx:309` and handled in `renderWorkspace` `switch` at `App.tsx:10052-10059`, while `App.tsx:2984-2986` redirects `startupWorkspace === 'OUTFIT'` to `'PROJECT'`.
- Completely absent from `src/config/workspaceNav.ts` and `src/config/uiModes.ts` (`MODE_WORKSPACES`).

## 3. Existing functionality
- Select character, upload/reuse/clear `swimsuitBaseUrl` (`L183-244`).
- Add/remove/rename outfits, edit outfit `prompt`, upload/remove `clothingReferenceUrls` as inline base64 data URLs (`L38-42, L60-100`).
- Open full image via `window.open(url, '_blank', 'noopener,noreferrer')` (`L102-105`).

## 4. Implementation status
- **Disconnected** — `F-018` (*Standalone Outfit Workspace*, **DEPRECATE**, **P2**, target: *Character Identity System (ConceptPhase)*); consolidation `CON-01`.

## 5. User workflows
- **Unreachable in normal UI:** Not in sidebar, not in `uiModes`, not in `commandPalette`, redirected at startup (`App.tsx:2984-2986`). Only reachable if an external caller or legacy state invokes `setActiveWorkspace('OUTFIT')`.

## 6. Technical dependencies
- `fileToBase64` (`src/utils/helpers.ts`), `CharacterOutfit` & `ReferenceItem` (`src/types.ts`). Zero service, hook, or AI provider dependencies.

## 7. Data dependencies
- Mutates `references[].swimsuitBaseUrl` and `references[].outfits[]` in React state (persisted via `projectService` into `project.json` as inline base64 data URLs until extracted).

## 8. Integration points
- `src/App.tsx:309` (lazy import), `App.tsx:2984-2986` (startup redirect), `App.tsx:10052-10059` (unreachable `switch` case).
- Shares the underlying `ReferenceItem.outfits` schema with `ProjectHub/ConceptPhase` + `useConceptPhase.ts` (`1,885L`) and `CharacterSheetModal.tsx` (`1,669L`).

## 9. Existing limitations
- No AI outfit generation, turnaround angles, garment piece breakdown, or outfit approval locks (all present in `ConceptPhase`).
- `openImage` (`L102-105`) calls `window.open(dataUrl, '_blank')`, which Electron's `navigation-guard.js` / `window-open` handler denies for `data:` URLs — clicking thumbnails silently fails on desktop!
- `removeOutfit` (`L77-84`) deletes immediately with no confirmation or undo, risking losing shot references tied to `outfit.id`.
- `fileToDataUrl` (`L38-42`) embeds raw multi-MB base64 strings directly into React state / `project.json` without resizing or asset-folder extraction.
- Hardcoded copy (`"swimsuit base"`, `L184`) reflects an obsolete early workflow assumption.

## 10. Missing functionality
- All modern wardrobe capabilities (already shipped in `ConceptPhase`/`useConceptPhase`: garment categories, AI outfit generation, angle presets, outfit matching to shots).

## 11. UI/UX problems
- Dead route creates confusion for developers and contributors; raw `x` button (`L333`) has tiny hit area and no accessible label.
- Does not use design-system tokens/components (`ActionBar`, `EmptyState`, `confirmAction`) or `app-page-scroll`.

## 12. Performance concerns
- Embedding raw unresized base64 image files into `references` state bloats autosave JSON serialization and memory.
- Lazy chunk is still emitted in Vite build bundles solely because of `App.tsx:309` and `L10052`.

## 13. Security concerns
- Low practical risk since unreachable, though `window.open(url, ...)` passes arbitrary image URLs unchecked.

## 14. Reliability concerns
- Destructive `removeOutfit` lacks confirmation and leaves dangling outfit IDs referenced by shots.
- Legacy callers issuing `setActiveWorkspace('OUTFIT')` receive a degraded editor missing modern fields (`garmentPieces`, `angles`, approval locks).

## 15. Architectural weaknesses
- Lingering half-removed route: removed from navigation/startup, left wired in `App.tsx` lazy imports, `Workspace` union type, and `renderWorkspace` switch.

## 16. Duplicate or overlapping functionality
- 100% overlapped and superseded by `src/workspaces/project-hub/ConceptPhase.tsx` (`2,223L`), `useConceptPhase.ts` (`1,885L`), `CharacterSheetModal.tsx` (`1,669L`), and `useWardrobeMatching.ts`.

## 17. Opportunities for consolidation
- **`CON-01`:** Fully retire `OutfitWorkspace.tsx` into the unified **Character Identity System** inside `ConceptPhase`.

## 18. Opportunities for AI automation
- Handled in `ConceptPhase` (AI outfit plans, turnaround generation, automatic shot-to-outfit matching).

## 19. Opportunities for professional improvement
- N/A — invest exclusively in the canonical `ConceptPhase` Character Identity System (`F-013`).

## 20. Proposed future architecture
Remove `OutfitWorkspace.tsx` and its `App.tsx` lazy import/switch case; map any legacy `'OUTFIT'` identifier in persisted prefs, links, or agent calls cleanly to `PROJECT` (`activePhase: 'concept'`, focused on outfits/wardrobe).

## 21. Recommended new features
- None for `OUTFIT` itself. Verify garment-piece parity and legacy `swimsuitBaseUrl` preservation inside `ConceptPhase` before deletion.

## 22. Detailed implementation requirements
- Verify every `CharacterOutfit` / `swimsuitBaseUrl` field editable in `OutfitWorkspace.tsx` is preserved and editable in `ConceptPhase` / `CharacterSheetModal` (`T03`).
- Remove `OutfitWorkspace` lazy import (`App.tsx:309`) and `case 'OUTFIT'` (`App.tsx:10052-10059`).
- Redirect any residual `'OUTFIT'` value in `setActiveWorkspace` / startup prefs (`App.tsx:2984-2986`) to `PROJECT` + `setProjectHubRequestedPhase('concept')`.
- Delete `src/workspaces/OutfitWorkspace.tsx` (and drop `'OUTFIT'` from `Workspace` union only after confirming no saved prefs/tests require it as a migration alias).

## 23. Migration and compatibility considerations
- Keep `swimsuitBaseUrl` and `outfits[].id` / `clothingReferenceUrls` readable in `src/types.ts` and `projectSchema.ts` so older projects round-trip cleanly through `ConceptPhase` without losing IDs or images.
- Maintain legacy startup alias `'OUTFIT' → 'PROJECT' ('concept')` for at least one major release.

## 24. Testing requirements
- Round-trip test loading a project containing legacy `swimsuitBaseUrl` + `outfits[]` IDs in `ConceptPhase`, saving, and verifying no IDs or clothing references are dropped.
- Route test confirming legacy startup preference `'OUTFIT'` lands cleanly on `PROJECT` (`concept`).
- Verify `npm run build` drops the dead `OutfitWorkspace` chunk.

## 25. Acceptance criteria
- Dead unreachable `OutfitWorkspace` route and lazy import removed from `App.tsx`.
- Legacy `'OUTFIT'` startup/deep-link redirects to `PROJECT` (`concept` / outfits).
- Every legacy garment reference, `swimsuitBaseUrl`, and outfit ID survives a round trip through `ConceptPhase`.

## 26. Implementation priority
- **P2 (Effort: XS)** — Scheduled in `PKG-14` (`CON-01`), zero risk once round-trip parity test passes.
