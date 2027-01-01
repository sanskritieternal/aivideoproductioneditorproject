# MUSIC_VIDEO — Music Video Beat-Synced Shot Generator

> Registry: `F-085` · Status: **Partially implemented** · Action: **IMPROVE** · Priority: **P2** · Target: Music Video Suite

## 1. Current purpose
Analyzes a song locally for BPM, beats, and sections, aligns written or transcribed lyrics, plans beat-synced visual shots via LLM, pushes approved shots into the project storyboard, and lays the song, shots, and lyrics onto timeline tracks.

## 2. Entry points & routes
Registered in `src/workspaces/studioToolsRegistry.ts:122-130` under group `CREATE` with all UI modes enabled, `mcpPrefixes: ['music_video_']`, and lazy import `../musicVideo/MusicVideoWorkspace`.

## 3. Feature inventory & registry IDs
- `F-085` (`MUSIC_VIDEO`): Local beat/section detection, LRC or transcribed lyric timing, LLM shot planning, shot/lyric/section editing, storyboard handoff, timeline placement, and 7 direct-store `music_video_*` MCP tools.

## 4. Current status & completeness
Partially implemented. Clean direct-store architecture lets UI and MCP share identical logic without DOM hacks. Gaps: draft persistence uses one global `localStorage` key that clobbers drafts across projects, `musicVideoTools.ts` lacks a unit test, and `textRoute`/`hearingRoute` still import from `clippingApp.ts`.

## 5. User flows & operator experience
Choose a song from the Media Bin, optionally paste lyrics/LRC and creative wish, choose pace, detect beats locally, optionally transcribe lyrics and run AI shot planning, edit/approve shots, send to Storyboard (`project_generate_shot_images`/`_videos`), and lay on the timeline in one undo step.

## 6. Architecture & file map
- UI: `src/musicVideo/MusicVideoWorkspace.tsx`, `src/musicVideo/musicVideoIcon.ts`.
- Domain/store: `src/musicVideo/musicVideoApp.ts` (51L), `musicVideoStore.ts`, `lyrics.ts`, `shotPlan.ts`, `songSections.ts`.
- MCP: `src/mcp/modules/musicVideoTools.ts` (112L, direct-store + `guardPaidTools`).

## 7. State, persistence & storage
`src/musicVideo/musicVideoApp.ts:13,44` saves drafts to a single global key `const DRAFT_KEY = 'music_video_draft_v1'` in `localStorage`. Switching between projects restores/overwrites the same global draft regardless of project ID or file path.

## 8. IPC, backend & filesystem boundaries
Uses browser-side audio decoding (`decodeInPage` from `src/editSound/mediaSound.ts`) and canvas-generated transparent title PNGs (`titleMedia`, `musicVideoApp.ts:18-24`). No dedicated Electron IPC file; transcription delegates to `hearClipWithServices` (`src/transcriptEdit/hearApp.ts`).

## 9. AI models, routing & spend guards
- `ask` (`musicVideoApp.ts:31-39`) checks `textRoute().ready`, enforces `checkSpend`/`recordSpend` for paid providers, then calls `generateTextWithGemini3Pro`.
- `spendProblem` (`:41`) pre-checks batch shot budgets before delegating generation to Storyboard.
- MCP paid tools (`music_video_time_lyrics`, `music_video_plan`) are wrapped by `guardPaidTools` (`musicVideoTools.ts:32`).

## 10. MCP tools & automation surface
`src/mcp/modules/musicVideoTools.ts:32-112` registers 7 clean direct-store tools: `music_video_get`, `music_video_analyse`, `music_video_time_lyrics` (paid), `music_video_plan` (paid), `music_video_edit`, `music_video_to_storyboard`, `music_video_to_timeline`.

## 11. Dependencies & cross-module coupling
- Imports `textRoute` (and `hearingRoute` in workspace) from `src/clipping/clippingApp.ts:2` (`musicVideoApp.ts:2`, `MusicVideoWorkspace.tsx:2`).
- Reuses `decodeInPage` (`src/editSound/mediaSound.ts`), `hearClipWithServices` (`src/transcriptEdit/hearApp.ts`), `timelineFps` (`src/utils/timecode.ts`), and `getVideoDuration` (`src/utils/helpers.ts`).

## 12. Overlap, duplication & consolidation targets
Direct-store MCP pattern in `musicVideoTools.ts` is superior to DOM-coupled `createLivePageModule` and should serve as the reference template. Route helpers should move to `src/services/studioRoutes.ts`.

## 13. Verified bugs & defects
1. **Cross-project draft clobbering:** `src/musicVideo/musicVideoApp.ts:13,44` uses a single global `music_video_draft_v1` `localStorage` key, so editing or analyzing a song in Project B overwrites Project A's saved music video draft.
2. **Untested MCP module:** `src/mcp/modules/musicVideoTools.ts` has no sibling `musicVideoTools.test.ts` (note: `src/musicVideo/musicVideoStore.test.ts` tests the store directly).
3. **Routing hub coupling:** Imports `textRoute`/`hearingRoute` from `src/clipping/clippingApp.ts`.

## 14. Security, privacy & safety risks
Beat/section detection runs locally on-device. Paid MCP actions require confirmation and spend-guard approval. Project handoff writes shots through standard storyboard APIs without touching unrelated shots.

## 15. Performance & scalability risks
`titleMedia()` (`musicVideoApp.ts:18-24`) creates a full 1920×1080 PNG `data:` URL per lyric overlay clip in memory; songs with dozens of lyric lines inflate project JSON size if stored inline as data URLs.

## 16. UX, accessibility & design-token compliance
Uses `startTask` (`kind: 'agent'`) for cancellable work; MCP tool handlers call `store.actions.restore(studio)` so UI and agent always stay in sync.

## 17. Error handling, resilience & observability
Validates `shotId`, `lineId`, `sectionId`, and `pace` enum values explicitly in `music_video_edit` / `music_video_analyse` (`musicVideoTools.ts:46,79-81`).

## 18. Testing & verification coverage
`src/musicVideo/musicVideo.test.ts` and `src/musicVideo/musicVideoStore.test.ts` exist. **Missing:** `src/mcp/modules/musicVideoTools.test.ts` testing tool schemas, validation errors, `guardPaidTools` wrapping, and store delegation.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_MUSIC_VIDEO.md`. Update note on per-project draft storage once fixed.

## 20. Data migration & compatibility
When keying drafts per project (e.g. `music_video_draft_v2:<projectKey>` or project extra), lazily offer/read legacy `music_video_draft_v1` if the project-scoped key is absent and its `songId` matches the open project's media bin.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**IMPROVE** — Preserve the exemplary direct-store MCP pattern; scope draft storage per project, add `musicVideoTools.test.ts`, and decouple from `clippingApp.ts`.

## 22. Target architecture & shared-system reuse
Persist music video drafts inside project extras (or project-scoped key via `projectId`/path hash) and move route imports to `src/services/studioRoutes.ts`. Share one transparent 1×1/reusable overlay asset for title clips rather than regenerating 1080p PNGs per line.

## 23. Concrete implementation changes
1. Scope `DRAFT_KEY` in `src/musicVideo/musicVideoApp.ts:13,44` per project (with `music_video_draft_v1` fallback when `songId` exists in the active bin), or store inside `ctx.extras`.
2. Add `src/mcp/modules/musicVideoTools.test.ts` covering all 7 tools via stubbed `musicVideoServices`.
3. Update `musicVideoApp.ts:2` and `MusicVideoWorkspace.tsx:2` to import from `src/services/studioRoutes.ts`.

## 24. Acceptance criteria & verification gate
Unit tests verify: switching projects preserves separate music video drafts without clobbering; legacy `music_video_draft_v1` migrates safely only when matched; `musicVideoTools.test.ts` passes in `npm test`.

## 25. Dependencies, risks & rollout notes
Coordinate `studioRoutes.ts` with `AI_CLIPPING`. Low migration risk with backward-compatible draft fallback.

## 26. Implementation priority
**P2** (Effort: **S**, Complexity: **Low**, Risk: **Low**) — High-value data-safety fix against multi-project draft clobbering plus MCP test gap.
