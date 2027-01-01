# DESIGN — Graphic Design & Title Card Canvas
<!-- Partially implemented | IMPROVE | P2 | Visual Design & Photo Suite | F-055 -->

## 1. Current purpose
Structured vector/text/image canvas for title cards, thumbnails, covers, and social graphics using Brand Kit identity, reusable templates, AI background/asset generation, background cutout, and PNG/SVG export to Media Bin and timeline (`src/workspaces/DesignWorkspace.tsx`).

## 2. Current implementation status
**Partially implemented** (`F-055` P2, IMPROVE). Drag/resize, template application, Brand Kit integration, cutout (`checkSpend` wired!), PNG/SVG export, and MCP live actions work, but the workspace has **no undo/redo**, destructive one-click template replacement, unguarded `generateLayer` (missing `spendGuard` and `wordRulesGate`), rotation-blind resize math, and a hardcoded `slice(0, 24)` asset cap.

## 3. Exact source files inspected
- `src/workspaces/DesignWorkspace.tsx` (814 lines; `imageAssets` L125, `applyTemplate` L183–197, pointer move/resize L214–245, `generateLayer` L254–273, PNG/SVG export L289–314, `cutOutSelected` L317–338, MCP `useLivePage` L350+, template buttons L454–456, `imageAssets.slice(0, 24)` L492)
- `src/App.tsx:4001,5482,10454` (canvas persistence, PNG export handler, Brand Kit launch)
- `docs/application-transformation-audit/feature-registry.json:1225-1245`

## 4. User workflows
- Add text, rect, or ellipse layers, duplicate selected layer (`L425-443`), drag/resize directly on stage (`L199-245`).
- Apply grouped templates styled with Brand Kit colors, fonts, and logo (`L183-197,L449-461`).
- Pick project image assets (`L492`), generate an AI image layer (`L254-273`), or cut out background via Rembg (`L317-338`).
- Export PNG to Media Bin / timeline (`L289-295,L340-349`) or download SVG (`L297-314`).

## 5. Architecture & state flow
`App.tsx:4001` stores `designCanvas` directly in project state with no history stack wrapper. `DesignWorkspace.tsx` mutates via `onChange` / `setDesign` helpers (`addDesignElement`, `updateDesignElement`, `duplicateDesignElement`, `buildDesignFromTemplate`). `generateLayer` (`L254`) calls `drawPlainPicture` and appends a layer; `cutOutSelected` (`L317`) checks `spendGuard`, calls `removeBackgroundWithRembg`, and replaces layer `mediaId`/`imageUrl`.

## 6. Integrations & dependencies
- AI services: `drawPlainPicture` (`L258`), `removeBackgroundWithRembg` (`L328`, Replicate).
- Billing: `checkSpend`/`recordSpend` imported and used in `cutOutSelected` (`L325-327`), **absent in `generateLayer` (`L254-273`)**.
- Shared helpers: `designCanvas` utils (`renderDesignToPng`, `renderDesignToSvg`, `getGenerationAspectRatio`), `DESIGN_TEMPLATES`, Brand Kit (`kit`), `useLivePage('design', ...)` (`L350`).

## 7. Prompt, model, and provider behavior
- `generateLayer` (`L254-273`) passes raw `prompt` straight to `drawPlainPicture` with `aspectRatio: getGenerationAspectRatio(designRef.current.preset)` — no `wordRulesGate`, no `spendGuard`, no prompt preview, and no crop warning (e.g., 4:5 portrait mapped to 3:4, noted in prior audit stub).
- Only `model.id === 'imagen'` checks `apiKeyReady === false` (`L257`); other selected models bypass local key precheck.

## 8. Assets, storage, and persistence
- Project state holds a single `designCanvas` snapshot (`App.tsx:4001`) with **no undo/redo stack** and **no revision IDs**.
- Asset picker renders **`imageAssets.slice(0, 24)` (`L492`)** with no pagination, search, or overflow indicator — projects with >24 images silently hide older/newer assets!
- `saveSvg` (`L297-314`) uses `URL.createObjectURL` and revokes after a fixed `10_000 ms` timeout (`L306`) instead of `registerBlobUrl`.

## 9. AI/agent, safety, and billing controls
- **Inconsistent `spendGuard`**: `cutOutSelected` (`L325-327`) enforces `checkSpend({ provider: 'replicate' })` + `recordSpend`, **whereas `generateLayer` (`L254-273`) skips both `spendGuard` and `confirmAction`!**
- **Zero `wordRulesGate`**: `generateLayer` sends user/MCP `aiPrompt` straight to provider generation without `gatePrompt`.
- Note: `useLivePage` exposes `apply_template` directly (`L355-359`), which also overwrites the canvas with zero confirmation/undo!

## 10. Strengths & working capabilities
- Clean structured vector/text/shape model keeping SVG exports crisp (`saveSvg`, `L297-314`).
- Brand Kit integration automatically applies identity colors, fonts, and logo in templates (`L189-195`).
- `cutOutSelected` (`L317-338`) correctly preserves the original picture in Media Bin and enforces `spendGuard`.
- Locked-layer guard (`L201-204`) prevents accidental drag of locked elements.

## 11. Confirmed defects & bugs
1. **No undo/redo** — all edits, drags, deletes, and template applies invoke `onChange` directly with zero history stack (`DesignWorkspace.tsx:195,229,235`).
2. **Destructive one-click template apply** — clicking any template button (`L454`) immediately calls `applyTemplate(entry.id)` (`L183-197`), wiping all current layers without confirmation or undo!
3. **`generateLayer` skips `spendGuard` & `wordRulesGate`** — `L254-273` calls `drawPlainPicture` with neither `checkSpend`/`recordSpend` nor `gatePrompt` (unlike `cutOutSelected` at `L325-327`).
4. **Rotation-blind resize math** — `handleMove` (`L226-232`) adds raw screen deltas `(deltaX, deltaY)` directly to `width`/`height` without projecting into the rotated element's local coordinate axes.
5. **Hardcoded `slice(0, 24)` asset cap** — `L492` silently truncates project images beyond 24 with no search, scroll/load-more, or count message.
6. **Narrow key precheck** — `L257` only checks `apiKeyReady === false` when `model.id === 'imagen'`.

## 12. Hidden risks & edge cases
- Drag/resize emits `onChange` on every single `pointermove` event (`L228,L234`), which would explode undo snapshots unless coalesced per pointer gesture (`pointerdown` → `pointerup`) and risks heavy parent re-renders.
- `saveSvg` (`L306`) uses raw `URL.createObjectURL` with a 10 s timer instead of `registerBlobUrl`; huge embedded rasters can delay browser download past cleanup on slow disks.
- Exported PNG assigns a new media ID (`App.tsx:5482`) without binding the source design revision ID.
- MCP `apply_template` (`L355-359`) can wipe an unsaved user layout instantaneously with no undo to recover.

## 13. Gaps & missing capabilities
- Gesture-coalesced Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Shift+Z`).
- Confirmation dialog (or undoable toast) when `applyTemplate` replaces non-empty layers.
- Searchable/paginated project asset picker removing the silent 24-asset cap.
- Rotation-aware resize handle math and full font/stroke inspector (`F-055`).
- Generation crop/aspect preview before dispatching `generateLayer`.

## 14. Duplication & overlap
- Separate from raster editing (`PHOTO`), though sharing exported Media Bin assets.
- Should share crop, safe-area, and brand-rule helpers with `PROMO_TEMPLATES` (`CON`/design system target) and `spendGuard`/`wordRulesGate` with `IMAGE_GEN`.

## 15. Refactoring & architecture issues
- Introduce a small immutable history reducer (`past`/`present`/`future`) wrapping `designCanvas` changes, committing one entry per drag/resize gesture.
- Unify `generateLayer` with the same `spendGuard` + `wordRulesGate` + key-readiness helper used in `IMAGE_GEN` (`CON-07`, `CON-08`).

## 16. Performance & memory considerations
- Calling `onChange` on every `pointermove` (`L228,L234`) propagates full `designCanvas` updates upward to `App.tsx:4001`; throttle via `requestAnimationFrame` or preview transform during drag, committing on `pointerup`.
- Large inline PNGs in SVG/PNG exports (`L291,L301`) create transient memory spikes.

## 17. Security, privacy & consent review
- Missing `wordRulesGate` on `generateLayer` (`L254`) lets restricted text prompts reach external image models unchecked.
- Imported SVG or untrusted remote `imageUrl` values should be sanitized/validated before rendering or exporting into SVG output (`saveSvg`).

## 18. UX & workflow friction
- One misclick on a template button (`L454`) permanently destroys a finished title card with zero undo!
- Users with >24 project images cannot even find older/extra assets in the sidebar (`L492`).
- Resizing a rotated shape or caption feels erratic because deltas ignore element rotation (`L228-231`).
- `cutOutSelected` respects spending caps while `generateLayer` unexpectedly ignores them.

## 19. Feature classification & consolidation mapping
- `F-055` (Graphic Design & Title Card Canvas): Partially implemented → **IMPROVE** (P2) → Visual Design & Photo Suite.

## 20. Proposed target state
- Coalesced Undo/Redo stack (`Ctrl+Z`/`Ctrl+Y`) + confirmation dialog before destructive `applyTemplate` replacement (when layers exist).
- `generateLayer` routed through `spendGuard`, `wordRulesGate`, accurate key-readiness for all models, and a crop-ratio overlay preview.
- Rotation-aware local-space resize math (`cos(θ)`/`sin(θ)` projection).
- Searchable, un-capped (or paginated/virtualized) asset picker replacing `slice(0, 24)`.
- Full font/stroke inspector and design revision IDs stamped onto PNG exports.

## 21. Migration & backward compatibility
- Wrap existing single-canvas `designCanvas` payload seamlessly as initial revision (`past: []`, `future: []`).
- Preserve all existing `DESIGN_TEMPLATES` IDs, MCP `design_*` tool signatures (`apply_template`, etc.), and previously exported PNG snapshots in Media Bin.

## 22. Dependencies & sequencing
1. **P2 (quick wins)**: Wire `spendGuard` + `wordRulesGate` into `generateLayer`, add confirm modal on `applyTemplate`, fix rotation-aware resize math, and remove silent `slice(0, 24)` cap.
2. **P2 (structural)**: Add gesture-coalesced Undo/Redo stack, `rAF` drag batching, font/stroke inspector, and crop preview overlay.
3. **P3**: Share safe-area/brand helpers with `PROMO_TEMPLATES` and stamp revision IDs onto PNG exports.

## 23. Verification & test strategy
- Extend `src/utils/designCanvas.test.ts` with: rotation-aware resize at 45°/90°/180°, `generateLayer` blocked by `spendGuard` and `wordRulesGate`, `applyTemplate` requiring confirmation (or restoring cleanly via undo), undo/redo coalescing a multi-move drag into 1 step, and asset picker displaying >24 items.
- Verify PNG/SVG export parity in dark/light themes at 1600 and 1024 widths (`node scripts/audit-ui-pages.mjs`).

## 24. Acceptance criteria
- `Ctrl+Z` undoes template applies, drags (1 step per gesture), AI layer inserts, and deletes cleanly.
- Clicking a template with existing layers never wipes work silently without confirmation or undo.
- `generateLayer` obeys both `spendGuard` and `wordRulesGate` identically to `cutOutSelected`/`IMAGE_GEN`.
- Resizing a rotated element tracks the cursor smoothly along its local axes; projects with 50+ images show all assets.

## 25. Open questions & unverified live behavior
- Whether `getGenerationAspectRatio` mapping for 4:5 → 3:4 still clips edge text on real provider outputs was not tested live.
- SVG sanitization of untrusted external image URLs / multilingual font rendering during PNG rasterization requires manual/live browser checks.

## 26. Implementation priority
**P2** — Add undo/redo, template-overwrite confirmation, `generateLayer` `spendGuard`+`wordRulesGate`, rotation-aware resize, and remove the `slice(0, 24)` asset cap (`F-055`).
