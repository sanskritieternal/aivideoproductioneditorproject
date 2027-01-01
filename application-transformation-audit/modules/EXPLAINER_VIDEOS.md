# EXPLAINER_VIDEOS — Explainer Whiteboard & Stickman Videos

> Registry: `F-081` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P1** · Target: Short-Form Production Suite

## 1. Current purpose
Creates narrated whiteboard/chalkboard draw-on explainer videos (stroke-by-stroke animated sketches) and AI-generated stickman clip videos from a topic or user script, with autosaved local drafts, voice-over, and captions.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:85-93` under group `CREATE` with all UI modes enabled and lazy import `../explainer/ExplainerWorkspace`. Toggle switches between `whiteboard` and `stickman` inside `ExplainerWorkspace.tsx:64`.

## 3. Feature inventory & registry IDs
- `F-081` (`EXPLAINER_VIDEOS`): Topic-to-script generation, scene/cue planning, stroke draw-on preview, AI image generation per cue, stickman video clip chaining, voice recording, caption styling, autosaved desktop drafts, and FFmpeg MP4 export.

## 4. Current status & completeness
Partially implemented. Scene planning, draw-on composition, stickman chaining, atomic `.rendering.mp4` cleanup, and disk drafts work. Critical gaps: LLM script/plan calls bypass `textRoute`/`spendGuard`, autosave signature collides on equal byte length, stickman duplicates explainer IPC, and MCP coverage is absent.

## 5. User flows & operator experience
Pick Whiteboard or Stickman, enter a topic or script, plan scenes and visual cues, record voice narration, generate cue images (whiteboard) or chained clips (stickman), preview on canvas, and export MP4 via save dialog. Drafts autosave after 1.5 s (`AUTOSAVE_MS = 1500`).

## 6. Architecture & file map
- UI: `src/explainer/ExplainerWorkspace.tsx` (613L), `src/explainer/StickmanPanels.tsx`.
- Domain logic: `src/explainer/clipFrame.ts`, `compose.ts`, `drawOn.ts`, `explainerDraft.ts`, `explainerIcon.ts`, `explainerScript.ts`, `explainerSession.ts`, `scenePlan.ts`, `stickman.ts`, `stickmanExport.ts`, `styles.ts`.
- Main process: `electron/explainer-ipc.js` (81L), `electron/explainer-render.js`, `electron/explainer-drafts.js`, `electron/stickman-ipc.js` (88L), `electron/stickman-render.js`.

## 7. State, persistence & storage
Disk-backed drafts use `window.electron.explainerDrafts` (`electron/explainer-drafts.js`) storing settings, `planned`, `track`, picture files, clip files, and failure maps. Autosave runs via an effect on every render with `AUTOSAVE_MS = 1500` (`ExplainerWorkspace.tsx:27,217-226`), skipping writes when `sig === savedRef.current.sig`.

## 8. IPC, backend & filesystem boundaries
Two separate IPC handler modules coexist: `electron/explainer-ipc.js` (`explainer:render`, `explainer:cancel`, `explainer:progress`, `MAX_PICTURES = 120`, `MAX_PICTURE_BYTES = 40 MB`) and `electron/stickman-ipc.js` (`stickman:render`, `stickman:cancel`, `stickman:progress`, `MAX_CLIPS = 24`, `MAX_CLIP_BYTES = 400 MB`). Both reuse `preparePromoAudio` (`promo-ipc.js`) and `chooseOutput` (`reel-ipc.js`), and both clean up `.rendering.mp4` on error/abort.

## 9. AI models, routing & spend guards
- `src/explainer/ExplainerWorkspace.tsx:25` calls `generateTextWithGemini3Pro` directly via `askText`, bypassing `textRoute()` and `spendGuard`.
- Image and video generation use `routesFor('image')` and `routesFor('video')` from `bulkQueueRoutes` (reactive to custom endpoints via `subscribeCustomEndpoints`).
- Voice narration uses Edge/custom voice endpoints via `pageVoiceReady`/`pageVoiceSettings`.

## 10. MCP tools & automation surface
None. `src/workspaces/studioToolsRegistry.ts:91` declares `mcpPrefixes: []`, preventing agents from drafting scripts, planning scenes, listing drafts, or exporting explainer/stickman videos.

## 11. Dependencies & cross-module coupling
- Reuses `REEL_LANGUAGES`/`getReelLanguage` (`src/reel/reelTypes.ts`), `reelMediaItem`/`voiceLines` (`src/reel/reelSession.ts`), `preparePromoAudio` (`electron/promo-ipc.js`), and `chooseOutput` (`electron/reel-ipc.js`).
- Reuses `routesFor` (`src/services/bulkQueueRoutes.ts`) and `CAPTION_STYLES` (`src/captionStyles/captionStyles.ts`).

## 12. Overlap, duplication & consolidation targets
`electron/stickman-ipc.js` duplicates the structure, job map, temp-dir lifecycle, atomic rename, error cleanup, and cancel handler of `electron/explainer-ipc.js`. Both can consolidate into a parameterized short-form render IPC wrapper sharing `toBuffer`, `AUDIO_EXTENSIONS`, and `preparePromoAudio`.

## 13. Verified bugs & defects
1. **Spend/routing bypass:** `src/explainer/ExplainerWorkspace.tsx:25` invokes `generateTextWithGemini3Pro` without checking `textRoute()` or `checkSpend`/`recordSpend`.
2. **Autosave signature collision:** `src/explainer/ExplainerWorkspace.tsx:214` hashes images and clips strictly by `.bytes.length` (`${key}:${bytes.length}` and `v${scene}:${bytes.length}`). Replacing a picture or clip with a different asset of identical byte length causes `saveNow` to skip saving it.
3. **Always-true cancel handlers:** `electron/explainer-ipc.js:74-78` and `electron/stickman-ipc.js:81-85` always return `{ ok: true }` even when `jobId` is absent from `running`.
4. **Separate `stickman-ipc.js` duplication:** Adds parallel maintenance surface alongside `explainer-ipc.js` including a duplicated `toBuffer` helper (`stickman-ipc.js:20-25`).
5. **Missing timeline handoff & unguarded effect:** `ExplainerWorkspace.tsx:63` ignores `onAddToTimeline`; line 217 schedules autosave via a dependency-less `useEffect` on every render.

## 14. Security, privacy & safety risks
IPC validates picture keys (`/^\d+-\d+$/`) and clip scene keys (`/^\d{1,3}$/`), enforces count/byte limits, and restricts outputs to native save dialogs. Spend-guard bypass permits untracked paid LLM calls for script/plan requests.

## 15. Performance & scalability risks
`ExplainerWorkspace.tsx` decodes all picture bytes into `ImageData` pixel buffers up to 900 px (`WORKING_EDGE`) in React state, retains up to 24 × 400 MB stickman clips in memory, and runs `JSON.stringify({ ...draft, id: '' })` on every dependency-less `useEffect` timer firing (`:214,217`).

## 16. UX, accessibility & design-token compliance
Unmount properly cancels both `explainer` and `stickman` active jobs (`ExplainerWorkspace.tsx:146`). Progress fraction `-1` differentiates the open save dialog from `0%` rendering. Adding `onAddToTimeline` will match Motion/Ad Studio parity.

## 17. Error handling, resilience & observability
Both IPC modules remove `.rendering.mp4` on failure/abort and validate plans before prompting for a save path. Failed drafts display `saveNote`, and `removeDraft` requires two-step inline confirmation (`confirmDelete`).

## 18. Testing & verification coverage
Solid unit/IPC coverage: 7 tests in `src/explainer/` (`compose`, `drawOn`, `explainerDraft`, `explainerSession`, `scenePlan`, `stickman`, `styles`) and 4 Electron tests (`explainer-drafts`, `explainer-drawon`, `explainer-render`, `stickman-render`). Gaps: no IPC unit test for `explainer-ipc.js` / `stickman-ipc.js` cancel/cleanup, no spend-guard test, and no autosave collision test.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_EXPLAINER_VIDEOS.md`. Update when adding `explainer_*` MCP tools, spend-guard checks, and `onAddToTimeline`.

## 20. Data migration & compatibility
Draft format is `version: 1` (`ExplainerDraft`). Replacing `.bytes.length` with a fast content fingerprint (e.g. SHA-256 or FNV-1a + length) keeps existing saved drafts 100% compatible with zero schema bump.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Preserve draft persistence, draw-on preview, and stickman chaining; route `askText` through `studioRoutes` + `spendGuard`, fix autosave hashing, consolidate `stickman-ipc.js` helper logic, and add MCP coverage.

## 22. Target architecture & shared-system reuse
Use shared `src/services/studioRoutes.ts`, shared `electron/shortform-ipc-utils.js` (also used by `REEL_MAKER` and `PROMO_TEMPLATES`), and a fast content-hash helper for binary draft dirty-checking.

## 23. Concrete implementation changes
1. Route `ExplainerWorkspace.tsx:25` `askText` through `studioRoutes` + `checkSpend`/`recordSpend`.
2. Replace `.bytes.length` in `ExplainerWorkspace.tsx:214` with a real content hash (or tracked object revision counter) and scope the autosave `useEffect` dependencies.
3. Parameterize shared render job boilerplate between `electron/explainer-ipc.js` and `electron/stickman-ipc.js`, returning `{ ok: !!controller }` on cancel.
4. Wire `onAddToTimeline` into `ExplainerWorkspace.tsx:63` and add `src/mcp/modules/explainerTools.ts` (`explainer_*`), updating `studioToolsRegistry.ts:91`.

## 24. Acceptance criteria & verification gate
Unit tests verify: `askText` respects spend limits; replacing an image with equal byte length triggers autosave; `explainer:cancel` / `stickman:cancel` return `false` for unknown jobs; `explainerTools.test.ts` passes with stubbed bridge.

## 25. Dependencies, risks & rollout notes
Shares helper extraction with `REEL_MAKER` and `PROMO_TEMPLATES`, and `studioRoutes.ts` with `AI_CLIPPING`. Existing v1 drafts remain compatible.

## 26. Implementation priority
**P1** (Effort: **M**, Complexity: **Medium**, Risk: **Low**) — Unbudgeted LLM calls and silent autosave skips directly impact spend control and data durability.
