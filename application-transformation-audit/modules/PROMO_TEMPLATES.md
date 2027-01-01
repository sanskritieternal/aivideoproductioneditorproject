# PROMO_TEMPLATES — Promo Templates & Motion Graphics Studio

> Registry: `F-080` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Short-Form Production Suite

## 1. Current purpose
Produces templated promotional videos from JSON templates (text, color, image fields, contrast check, voice-over, captions, music) and houses a lazy-loaded Motion Graphics studio tab for beat-driven multi-look animated films.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:76-84` under group `CREATE` with all UI modes enabled and lazy import `../promo/PromoWorkspace`. `PromoWorkspace.tsx:188-195` renders two tabs: `Templates` (`PromoGallery`) and `Motion graphics` (lazy `src/motion/MotionWorkspace.tsx`).

## 3. Feature inventory & registry IDs
- `F-080` (`PROMO_TEMPLATES`): Template gallery with favourites/recents, editable template form, live canvas preview, contrast validation, optional voice-over/captions/music, desktop export, and Motion Graphics studio (`src/motion/`).

## 4. Current status & completeness
Partially implemented. Template loading, Hindi/Unicode export, contrast checking, atomic `.rendering.mp4` cleanup, and Motion Graphics four-look preview all work. Missing MCP tools, template-switch confirmation/preservation, truthful cancel status, and `onAddToTimeline` on the Promo tab itself.

## 5. User flows & operator experience
- **Templates tab:** Filter gallery, pick a template, fill fields and upload images, optionally record narration and attach music, check live preview & contrast warnings, export MP4, and add to project.
- **Motion graphics tab:** Write prompt/brief, approve beat list (`BeatList`), compare four visual looks (`LookGrid`), customize layers/voice (`MotionEditor`), and render.

## 6. Architecture & file map
- Promo UI/logic: `src/promo/PromoWorkspace.tsx` (257L), `PromoGalleryView.tsx`, `PromoSoundPanel.tsx`, `promoCaptions.ts`, `promoContrast.ts`, `promoFonts.ts`, `promoGallery.ts`, `promoLoader.ts`, `promoMotion.ts`, `promoPieces.ts`, `promoRender.ts`, `promoSchema.ts`, `promoTemplates.ts`, `promoTypes.ts`, `templates/*.json`.
- Motion UI/logic: `src/motion/MotionWorkspace.tsx` (242L), `BeatList.tsx`, `MotionEditor.tsx`, `MotionPreview.tsx`, `MotionStart.tsx`, `change.ts`, `cutOut.ts`, `film.ts`, `looks.ts`, `motionApp.ts`, `motionLanguages.ts`, `motionTypes.ts`, `plan.ts`, `textFit.ts`.
- Main process: `electron/promo-ipc.js` (124L), `electron/promo-render.js`, `electron/promo-fonts.js`.

## 7. State, persistence & storage
Gallery favourites and recents persist in `localStorage` under `promo_prefs_v1` (`src/promo/PromoWorkspace.tsx:19`, pruned against valid templates). In-progress template field values, uploaded images, and recorded voice tracks live only in React state and reset on reload or template switch (`:96`). Motion Graphics persists voice preference via `VOICE_KEY`.

## 8. IPC, backend & filesystem boundaries
`electron/promo-ipc.js` handles `promo:render` and `promo:cancel`, emitting `promo:progress`. Reuses `chooseOutput` from `electron/reel-ipc.js`. Caps: `MAX_IMAGE_BYTES = 40 MB`, `MAX_SOUND_BYTES = 400 MB`. `AUDIO_EXTENSIONS` (`:21`) includes `'audio/flac': '.flac'`. Cleans up `${save.filePath}.rendering.mp4` on error/abort (`:95-105`).

## 9. AI models, routing & spend guards
Promo Templates itself uses zero paid LLM/media calls (only Edge/custom voice endpoints via `pageVoiceReady`/`pageVoiceSettings`). Motion Graphics imports `hasClippingBridge`, `hearingRoute`, `pictureRoute`, and `textRoute` from `src/clipping/clippingApp.ts` (`src/motion/motionApp.ts:4`, `src/motion/MotionStart.tsx:5`) and renders `PriceLine` before paid image generation.

## 10. MCP tools & automation surface
None. `src/workspaces/studioToolsRegistry.ts:82` sets `mcpPrefixes: []`, so agents cannot list templates, fill fields, trigger renders, or drive Motion Graphics.

## 11. Dependencies & cross-module coupling
- Reuses `reelMediaItem`, `textToLines`, and `voiceLines` from `src/reel/reelSession.ts` (`PromoWorkspace.tsx:4`).
- `electron/promo-ipc.js` exports `preparePromoAudio`, reused by both `electron/explainer-ipc.js:15` and `electron/stickman-ipc.js:14`.
- `src/motion/` couples to `src/clipping/clippingApp.ts` for route metadata.

## 12. Overlap, duplication & consolidation targets
`toBuffer` and `AUDIO_EXTENSIONS` duplicate `electron/reel-ipc.js` and `electron/stickman-ipc.js`. Voice recording + caption style selection + ffmpeg muxing overlap with `REEL_MAKER` and `EXPLAINER_VIDEOS`.

## 13. Verified bugs & defects
1. **Template switch wipes work silently:** `src/promo/PromoWorkspace.tsx:96` runs `useEffect` on `[template]` that replaces `values` with `exampleValues(template)`, clears `pictures`, and discards `sound` (`script`, `track`, `music`, `musicLevel`, `captionsOn`), keeping only `language`, `voiceName`, and `captionStyleId`.
2. **Always-true cancel return:** `electron/promo-ipc.js:117-121` returns `{ ok: true }` unconditionally even when no matching `jobId` is running (compare `electron/reel-ipc.js:140`, which returns `{ ok: !!controller }`).
3. **Unused `onAddToTimeline` prop on Promo tab:** `PromoWorkspace.tsx:76` destructures `onAddToTimeline` and passes it to `MotionWorkspace` (`:194`), but the Promo result card (`:245-250`) offers only Add to the project (`onAddGeneratedMedia`).
4. **No draft persistence:** Switching away or closing the app loses edited template fields, images, and recorded voice-over.

## 14. Security, privacy & safety risks
Request validation (`checkPromoRequest`) and `preparePromoAudio` run before opening the save dialog or writing temp files. Image uploads enforce a 40 MB cap per field; caption styles are checked against `CAPTION_STYLES`. No direct path traversal exposure on renderer-supplied paths.

## 15. Performance & scalability risks
`PromoWorkspace` keeps raw `Uint8Array` image and audio buffers in state and posts them across Electron IPC on render. In Motion Graphics, `LookGrid` runs a continuous `requestAnimationFrame` loop across four canvases simultaneously (`MotionWorkspace.tsx:229`).

## 16. UX, accessibility & design-token compliance
Gallery/Motion tabs use `role="tablist"`/`role="tab"`/`aria-selected`; preview canvas exposes `role="img"` and `aria-label`; contrast violations disable export with `role="alert"` (`PromoWorkspace.tsx:232-238`). Both views scroll via `overflow-y-auto` without hiding vertical overflow.

## 17. Error handling, resilience & observability
Atomic `.rendering.mp4` rename + `catch` removal protects existing outputs (`electron/promo-ipc.js:95-105`). Stale voice recording protection discards results if script or voice changed mid-recording (`PromoWorkspace.tsx:148`). Missing accurate cancel result hides silent no-op cancels.

## 18. Testing & verification coverage
Good unit/IPC coverage: 8 tests in `src/promo/` (`promoCaptions`, `promoContrast`, `promoGallery`, `promoHindi`, `promoMotion`, `promoRender`, `promoSchema`, `promoTemplates`), `src/motion/motion.test.ts`, and 6 Electron tests (`promo-bad-pictures`, `promo-fonts`, `promo-hindi-export`, `promo-ipc`, `promo-render`, `promo-sound`). Gaps: no test covering template-switch state preservation or `promo:cancel` returning `false` for unknown job IDs.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_PROMO_TEMPLATES.md`. Update when adding `promo_*` MCP tools, template-switch preservation, and timeline placement.

## 20. Data migration & compatibility
`promo_prefs_v1` prunes removed template IDs safely on load (`pruneUnknown`). Any new draft persistence or value preservation map should version its key (e.g., `promo_draft_v1`) and map matching field IDs cleanly.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Strong template/font/contrast/IPC foundation; fix state reset on template switch, truthful cancel response, add `promo_*` MCP tools and `onAddToTimeline` parity.

## 22. Target architecture & shared-system reuse
Move `AUDIO_EXTENSIONS` and `toBuffer` into a shared `electron/shortform-ipc-utils.js` module, move `motionApp.ts` route imports to `src/services/studioRoutes.ts`, and reuse the shared Short-Form voice/caption panel across Reel, Promo, and Explainer.

## 23. Concrete implementation changes
1. On template change (`PromoWorkspace.tsx:96`), preserve matching field IDs and existing `sound` (script/music/track/captions) or prompt before clearing unsaved edits.
2. Return `{ ok: !!controller }` from `promo:cancel` (`electron/promo-ipc.js:120`) to match `reel:cancel`.
3. Add an Add to timeline button on the Promo export result (`PromoWorkspace.tsx:245-250`) using `onAddToTimeline`.
4. Create `src/mcp/modules/promoTools.ts` (`promo_*`) and register it in `studioToolsRegistry.ts:82`.
5. Keep `preparePromoAudio` in a shared Electron helper module consumed by Reel, Promo, Explainer, and Stickman.

## 24. Acceptance criteria & verification gate
Unit tests verify: switching templates preserves shared `sound` and matching keys (or confirms reset); `promo:cancel` returns `{ ok: false }` for unknown `jobId`; Promo result triggers `onAddToTimeline`; `promo_*` tools list templates and render with stubbed IPC.

## 25. Dependencies, risks & rollout notes
Coordinate shared IPC helper with `REEL_MAKER` and `EXPLAINER_VIDEOS`, and `studioRoutes.ts` with `AI_CLIPPING`. Very low migration risk; existing template JSON files stay unchanged.

## 26. Implementation priority
**P2** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Functional core with clean IPC safety; primarily polish, state preservation, and MCP parity.
