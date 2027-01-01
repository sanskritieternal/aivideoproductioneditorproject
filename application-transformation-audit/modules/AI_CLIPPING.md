# AI_CLIPPING — AI Clipping (Long-to-Short)

> Registry: `F-082` · Status: **Fully implemented** · Action: **REFACTOR** · Priority: **P2** · Target: Shared Studio Routing Core

## 1. Current purpose
Turns long-form local video files into captioned, speaker-cropped short clips by transcribing speech, ranking moments via LLM, detecting cuts, inspecting speaker framing, and exporting FFmpeg clips in batches.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:94-102` under group `CREATE` with all UI modes enabled, `mcpPrefixes: ['clipping_']`, and lazy import `../clipping/ClippingWorkspace`.

## 3. Feature inventory & registry IDs
- `F-082` (`AI_CLIPPING`): Audio extraction, local Whisper or cloud transcription, LLM moment selection, scene-cut detection, speaker crop paths, clip preview, batch folder export, saved drafts, and `clipping_*` MCP tools.

## 4. Current status & completeness
Fully implemented functionally, with spend limits and MCP tools wired. Architectural debt requires refactoring: `clippingApp.ts` serves as an accidental global routing hub for 7 other modules, and its module-level `runItems` spend counter is shared across runs.

## 5. User flows & operator experience
Open a local video, review hearing/text/picture route costs, transcribe speech (3× parallel for cloud, 1× for local Whisper), pick moments, inspect/adjust crop paths in `ClipInspector`/`ClipPlayer`, and export selected short clips to a chosen folder. Runs continue in the background while navigating away.

## 6. Architecture & file map
- UI: `src/clipping/ClippingWorkspace.tsx`, `ClipInspector.tsx`, `ClipPlayer.tsx`, `clippingIcon.ts`.
- Domain/store: `src/clipping/clippingApp.ts` (119L), `clippingStore.ts`, `clipDraft.ts`, `clipExport.ts`, `clipTypes.ts`, `cropPath.ts`, `findMoment.ts`, `moments.ts`, `sentences.ts`, `syntheticTalk.ts`, `transcriptParts.ts`.
- MCP & main: `src/mcp/modules/clippingTools.ts`, `electron/clipping-ipc.js`, `electron/clipping-drafts.js`, `electron/clipping-render.js`.

## 7. State, persistence & storage
One singleton store (`clippingStore()`, `src/clipping/clippingApp.ts:109-110`) persists across page changes so active jobs survive navigation. Drafts save to disk via `window.electron.clipping.drafts` (`list`/`save`/`read`/`remove`).

## 8. IPC, backend & filesystem boundaries
Uses `window.electron.clipping` (`audioPart`, `chooseFolder`, `exportClip`, `cancel`, `onProgress`, `drafts`, `preview`) and `window.electron.analysisTools` (`extractFrames`, `detectCuts`, `cancel`). Desktop-only; throws `NEEDS_DESKTOP` if either bridge is missing (`clippingApp.ts:15-18`).

## 9. AI models, routing & spend guards
`src/clipping/clippingApp.ts:24-47` defines `hearingRoute(minutes)`, `textRoute()`, and `pictureRoute()` (resolving Whisper/ElevenLabs/Deepgram/Gemini, Replicate/pipeline text providers, and local/Claude Code/Gemini image checks). Paid calls pass `checkSpend`/`recordSpend` at `:96-105`. Free local/agent routes skip spend counting.

## 10. MCP tools & automation surface
Exposed via `src/mcp/modules/clippingTools.ts` under prefix `clipping_` (`studioToolsRegistry.ts:100`).

## 11. Dependencies & cross-module coupling
**Accidental global routing hub:** 12 external files across 7 other modules import routing helpers directly from `src/clipping/clippingApp.ts`:
- `src/ads/adStore.ts:9`, `src/ads/AdStudio.tsx:8` (`textRoute`)
- `src/broll/brollApp.ts:3`, `src/broll/BrollWorkspace.tsx:3` (`hearingRoute`, `textRoute`)
- `src/characterChat/characterChatApp.ts:2` (`textRoute`)
- `src/layerSplit/splitApp.ts:4`, `src/layerSplit/LayerSplitWorkspace.tsx:2` (`pictureRoute`)
- `src/motion/motionApp.ts:4`, `src/motion/MotionStart.tsx:5` (`hasClippingBridge`, `hearingRoute`, `pictureRoute`, `textRoute`)
- `src/musicVideo/musicVideoApp.ts:2`, `src/musicVideo/MusicVideoWorkspace.tsx:2` (`hearingRoute`, `textRoute`)
- `src/transcriptEdit/hearApp.ts:2` (`hearingRoute`)

## 12. Overlap, duplication & consolidation targets
`hearingRoute`, `textRoute`, and `pictureRoute` belong in a neutral shared service (e.g. `src/services/studioRoutes.ts`) rather than inside the `clipping` feature folder. `hasClippingBridge` should live beside IPC capability helpers.

## 13. Verified bugs & defects
1. **Accidental global hub:** Coupling 7 unrelated modules to `src/clipping/clippingApp.ts` forces feature-to-feature imports and pulls clipping dependencies into non-clipping chunks.
2. **Shared mutable `runItems` counter:** `src/clipping/clippingApp.ts:49` stores `let runItems = 0` at module scope; `:104` increments it across every paid call and `:106` resets it to `0` whenever `startTask` is called. Starting a second task resets the per-run limit counter for an earlier in-flight task, and stale counts persist if `spend` runs outside `startTask`.
3. **Hardcoded model strings:** `textRoute()` (`:34-39`) hardcodes `'gemini-3.1-pro'` / `'gemini-3.1-pro-preview'` instead of importing shared lifecycle constants.

## 14. Security, privacy & safety risks
Local-only transcription (`local-whisper`) keeps audio on-device; cloud routes display billing metadata before dispatch. Enforcing per-run `runItems` prevents accidental per-run spend-cap bypass during concurrent tasks.

## 15. Performance & scalability risks
Cloud transcription runs 3 parts concurrently while local Whisper serializes at 1 part (`clippingApp.ts:59`). Pulling `clippingApp.ts` into 7 other modules risks unnecessary static bundle coupling with `clippingStore` and media helpers.

## 16. UX, accessibility & design-token compliance
Uses `PriceAsk` pricing lines beside paid actions, `startTask` integration with Task Center for cancellation, and persistent background runs across workspace switches.

## 17. Error handling, resilience & observability
Bridge errors are unwrapped through `failed(error, fallback)` (`:19`). Progress listeners clean up in `finally` (`:88`). `readPictures` verifies Claude Code sign-in via `assertAgentSignedIn` (`:68`).

## 18. Testing & verification coverage
Tests exist for core clipping logic and IPC: `src/clipping/clipping.test.ts`, `clippingStore.test.ts`, `cropPath.test.ts`, `electron/clipping.test.js`, `electron/clip-enable-render.test.js`. `src/mcp/modules/clippingTools.ts` is not in the untested list (verify/expand coverage when extracting `studioRoutes.ts`).

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_AI_CLIPPING.md`. No behavior change is needed in user docs for the internal routing extraction; update developer docs referencing `clippingApp.ts`.

## 20. Data migration & compatibility
Zero saved-data migration needed. Re-export `hearingRoute`, `textRoute`, `pictureRoute`, and `hasClippingBridge` from `clippingApp.ts` temporarily if external branches still reference them during rollout.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**REFACTOR** — Feature behavior is complete; decouple global routing helpers into `src/services/studioRoutes.ts` and scope `runItems` per task/run.

## 22. Target architecture & shared-system reuse
Create `src/services/studioRoutes.ts` hosting `ServiceRoute`, `hearingRoute`, `textRoute`, `pictureRoute`, and bridge checks; have `REEL_MAKER`, `EXPLAINER_VIDEOS`, `B_ROLL`, `LAYER_SPLIT`, `MUSIC_VIDEO`, `Motion`, `AdStudio`, `characterChat`, and `transcriptEdit` import from there.

## 23. Concrete implementation changes
1. Extract `hearingRoute`, `textRoute`, `pictureRoute`, and `ServiceRoute` from `src/clipping/clippingApp.ts:21-47` into `src/services/studioRoutes.ts`.
2. Update all 12 external importers across 7 modules (`ads`, `broll`, `characterChat`, `layerSplit`, `motion`, `musicVideo`, `transcriptEdit`) to import from `src/services/studioRoutes.ts`.
3. Move `runItems` (`clippingApp.ts:49,104,106`) into a per-run counter object passed from `createClippingStore` / `startTask` so concurrent runs never reset each other's budget count.
4. Replace hardcoded Gemini model strings in `textRoute()` with `modelLifecycle.ts` exports.

## 24. Acceptance criteria & verification gate
Zero imports of `clipping/clippingApp` remain outside `src/clipping/`. Unit test proves two overlapping runs track independent `runItems` counts against `checkSpend`. Existing clipping tests pass unchanged.

## 25. Dependencies, risks & rollout notes
Pure refactor touching import paths in 7 modules; execute before wiring `REEL_MAKER` and `EXPLAINER_VIDEOS` to `studioRoutes.ts`. Low runtime risk if verified with `npx tsc -p tsconfig.build.json --noEmit`.

## 26. Implementation priority
**P2** (Effort: **S**, Complexity: **Low**, Risk: **Low**) — Clean architectural extraction that unblocks spend-guard unification across short-form tools.
