# SCRIPTFLOW — ScriptFlow Quick Script-to-Prompts & Rough Cut

<!-- Broken (F-033) | MERGE | P1 | Unified Script Platform | Hardcoded Gemini3Pro, global localStorage split-brain, sceneNumber collision, customVideo-only film -->

## 1. Current purpose
A fast three-column paste-to-scenes workspace: paste or import a script (TXT/DOCX/PDF/EPUB/Fountain/CSV/JSON), split into scenes, generate/vary one video prompt per scene from templates, film clips via custom video endpoint, synthesize narration, assemble a rough cut on the Timeline, or push to Bulk Queue / Storyboard / Voice.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPTFLOW` in `src/App.tsx:10504-10516`, wiring `shotPrompts`, `setShotPrompts`, `onAddGeneratedMedia`, `studioContext`, `onOpenProject`, `onOpenVoice`, `references`, `onOpenBulkQueue`, `onOpenSettings`.
- **Owner**: `src/workspaces/ScriptFlowWorkspace.tsx` + `src/services/scriptFlow.ts`.

## 3. Core workflows and user journeys
- **Column 1 — Script**: paste text or import `.csv`/`.json`/`.fountain`/book files (`importScript`, `ScriptFlowWorkspace.tsx:154-191`), choose `splitMode` (`auto` / `headings` / `paragraphs` / `lines` / `words` / `dialogue`), split into scenes (`doSplit`, `L140-145`).
- **Column 2 — Scenes**: generate prompts in parallel (`writeAll`, `L206-222`), vary wording (`rewrite`, `L224-243`), reorder/merge/edit scenes, preview speaker cast (`planNarrationCast`, `L125-134`), film single or all scenes (`film`, `L251-285`).
- **Column 3 — Style & Output**: manage prompt templates (incl. VEO Studio `prompt_templates.json`), assemble rough cut (`assembleRoughCut`, `L330-369` via `roughCut.ts`), append filmed clips (`addFilmedToTimeline`, `L287-297`), send to Bulk Queue / Storyboard / Voice, or export TXT/numbered/CSV/JSON.

## 4. Source files and code footprint
- `src/workspaces/ScriptFlowWorkspace.tsx` (669 L) — 3-column UI, `localStorage` persistence, orchestration.
- `src/services/scriptFlow.ts` (411 L) — pure splitting, templates, prompt builders, `exportScenes`, `scenesToShotInputs`, `runLimited`, `scenesToRoughCut`.
- Related helpers: `src/services/roughCut.ts`, `src/services/customVideoAdapter.ts`, `src/services/voiceBatch.ts`, `src/services/sceneTableImport.ts`, `src/services/scriptOcrFlow.ts`.

## 5. State, persistence, and storage model
- **Global `localStorage` split-brain (`ScriptFlowWorkspace.tsx:59-64,88,96,99,107-111`)**:
  - `scriptflow_draft_v1` (script, scenes, settings)
  - `scriptflow_assemble_v1` (rough-cut toggles)
  - `scriptflow_templates_v1` (custom templates)
- **NOT scoped to the open project** and **NOT saved in `project.json`**: switching projects leaks the previous project's script, scenes, `videoUrl`s, and `voiceUrl`s right into the new project! `saveJson` (`L69`) silently swallows quota errors (`catch { /* full */ }`).

## 6. Data contracts and schemas
- `ScriptFlowScene` (`scriptFlow.ts:20-39`): `text`, `slugline`, `speaker`, `mood`, `prompt`, `status`, `videoUrl`/`videoMediaId`, `voiceUrl`/`voiceMediaId`/`voiceDuration`/`voiceText`.
- `PromptTemplate` (`scriptFlow.ts:41-49`): `{ id, name, description, category, content, builtIn? }`.
- `scenesToShotInputs` (`scriptFlow.ts:354-368`) maps each scene to a `ShotPrompt` input, hardcoding `sceneNumber: index + 1` (`L360`).

## 7. Cross-module dependencies and integrations
- Consumes `upsertShots` (`projectAgentTools.ts`), `appendClipsInOrder` (`src/services/cueTimeline.ts`), `addBulkPrompts` (`bulkQueue.ts`), `applyRoughCut` / `planRoughCut` (`roughCut.ts`), `makeNarration` / `planNarrationCast` (`voiceBatch.ts`), `findCharacterForSpeaker` (`characterVoice.ts`).
- `film()` dynamically imports `src/services/customVideoAdapter.ts` (`L252`).
- Imports `describePipelineTextSelection` / `getPipelineTextAvailability` (`pipelineTextService.ts`) — **yet ignores them when calling Gemini!**

## 8. AI, prompt, and model usage
- **Hardcoded model mismatch**: `ScriptFlowWorkspace.tsx:80` hardcodes:
  ```ts
  const generateText = async (prompt: string) => (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);
  ```
  even though line `441` displays `Text model: {describePipelineTextSelection()}` and `textReady` checks `pipelineTextService`. Selecting OpenAI/Claude/local/Flash in Settings is silently ignored; Gemini 3 Pro is always invoked!
- **CustomVideo-only filming**: `film()` (`L251-258`) checks only `customVideoAdapter` (VEO Studio / custom endpoint); it cannot use Fal, Replicate, Runway, LTX, or the app's configured default video model — users must bounce to Storyboard or Bulk Queue.

## 9. IPC, Electron, and external boundaries
- Outbound calls via `geminiService.generateTextWithGemini3Pro`, `customVideoAdapter.generateWithCustomVideoAdapter`, and `voiceBatch.makeNarration`.
- Reads user-uploaded script/template files (5 MB cap for CSV/JSON, 2 MB cap for Fountain/text, no explicit cap check on book files before `readScriptFileOffering`).

## 10. Feature registry alignment
- **`F-033`** (*ScriptFlow Quick Script-to-Prompts & Rough Cut*): **`Broken` / `MERGE` / `P1`**. Evidence: `ScriptFlowWorkspace.tsx:59-64,80,253,441`; `src/services/scriptFlow.ts`.

## 11. Current implementation status
- **Broken** — active routing bug (`generateTextWithGemini3Pro`), cross-project `localStorage` data bleed, `sceneNumber` collision on append, and customVideo-only film lock-in.

## 12. Verified strengths and reusable assets
- Excellent fast workflow UX: Fountain/CSV/JSON/DOCX/PDF/EPUB import, dialogue speaker casting, `runLimited` concurrency with Stop ref, rough-cut assembly (`withMeasuredDurations` + `applyRoughCut`), and VEO Studio template compatibility.
- Clean pure logic inside `src/services/scriptFlow.ts` suitable for extraction into the unified script platform (`CON-11`).

## 13. Bugs, broken paths, and silent failures
- **Hardcoded `generateTextWithGemini3Pro` (`ScriptFlowWorkspace.tsx:80`)**: UI claims `Text model: {describePipelineTextSelection()}` (`L441`) and gates on `getPipelineTextAvailability()` (`L121`), yet always calls Gemini 3 Pro directly.
- **Global `localStorage` split-brain (`L59-64,88,107-111`)**: drafts, `videoMediaId`s, and `voiceMediaId`s persist in global browser keys across all projects; switching projects risks attaching Project A's scenes/clips to Project B's Timeline or Storyboard!
- **`sceneNumber` collision (`src/services/scriptFlow.ts:360`)**: `scenesToShotInputs` sets `sceneNumber: index + 1` even when **appending** after existing shots (`replace === false`, `ScriptFlowWorkspace.tsx:376-378`). Appending 5 scenes to a project that already has Scene 1–3 creates duplicate `sceneNumber: 1..3` alongside `shot: 4..8`!
- **CustomVideo-only `film()` (`ScriptFlowWorkspace.tsx:252-258`)**: fails and redirects to Settings → Custom video if VEO Studio / custom endpoint is unconfigured, instead of offering the app's unified video provider router.
- **Silent `localStorage` save failure** (`L69`: `catch { /* full */ }`).
- **No `confirmAction` before `writeAll(false)`** (“Rewrite all from script”) or `addFilmedToTimeline` duplicates.
- **Stale `scenes` state after `voiceScenes` inside `assembleRoughCut`** (`L345`): uses closure `scenes` rather than latest ref if user edited during narration synthesis.

## 14. Security, privacy, and URL/input validation
- `parseTemplateFile` (`scriptFlow.ts:323-339`) validates JSON shape and slices lengths (`name` ≤ 80, `content` ≤ 4000), safe against prototype-less junk.
- `downloadText` uses safe Blob URLs.
- CSV export (`csvCell`, `L346`) escapes quotes but does not mitigate spreadsheet formula injection (`=`, `+`, `-`, `@`).

## 15. Cost, spend-guard, and quota exposure
- `writeAll` and `rewrite` invoke `generateTextWithGemini3Pro` up to `parallel = 5` concurrently with zero `spendGuard` check, zero `PriceLine`, and zero confirmation dialog.
- `film()` confirms count/duration (`L263`) and `assembleRoughCut` confirms paid TTS (`L340`), which is good, though neither integrates `spendGuard` reservations.

## 16. Performance, memory, and scalability issues
- Debounced 400 ms `JSON.stringify({ script, scenes, settings })` into 5 MB `localStorage` (`L107`) can hit quota with large books or long scene arrays containing data/blob URLs.
- `preview` memo (`L120`) re-splits the entire script on every keystroke.

## 17. Duplication and architectural overlap
- Third script authoring surface alongside `SCRIPT_GEN_WIZARD` and `AUTEUR_SCRIPT_STUDIO` (`CON-11`).
- `scenesToRoughCut` + `film()` overlap `BulkQueueWorkspace` and `ProjectHub` filming pipelines; template prompt builder bypasses `promptCompiler.ts` (`CON-07`).

## 18. Missing capabilities and UX/accessibility gaps
- No Undo/Redo when merging/deleting scenes.
- No project switcher warning when global draft belongs to a different project.
- No model picker or video-provider fallback inside `film()`.

## 19. Testing and verification coverage
- Pure logic tests exist for `scriptFlow` helpers (check `src/services/scriptFlow.test.ts` coverage); zero tests catch `ScriptFlowWorkspace.tsx:80` hardcoded model, global `localStorage` bleed across project switches, or `sceneNumber` collision on append.

## 20. Target-state design and ownership
- Under **`CON-11`**, retain ScriptFlow as the **Quick (Paste-to-Scenes)** authoring mode inside the unified Script Platform, persisting drafts per-project in `project.json` (keeping templates global in user library).
- Replace line 80 with `askPipelineText` / `scriptWriterAsk` (`CON-08`).
- Route `film()` through the unified Video Provider / Bulk Queue runner while keeping VEO Studio as one selectable engine.
- Compute `sceneNumber` offset from existing `shotPrompts` when appending (`maxSceneNumber + index + 1`).

## 21. Consolidation and integration actions
- **`CON-11`**: share `ProjectScriptDocument` + Storyboard sync adapter with Wizard & Auteur.
- **`CON-08`**: eliminate direct `generateTextWithGemini3Pro` call and add `spendGuard` + `AbortSignal`.
- **`CON-07`**: route generated scene prompts through `compilePrompt` without double-shaping.

## 22. Migration and backward compatibility
- On first load inside a project with no ScriptFlow slice, offer a one-time “Import unsaved browser draft from `scriptflow_draft_v1`?” prompt instead of auto-attaching it.
- Keep `scriptflow_templates_v1` global (moving to IDB if larger than quota) and maintain VEO Studio `prompt_templates.json` import compatibility.

## 23. Open questions and owner decisions
- Should `film()` inside ScriptFlow directly call the app's default video provider, or always enqueue into Bulk Queue for unified retries/spend control?
- Keep `ScriptFlow` as a top-level Quick mode tab or nest it inside Project Hub → Script?

## 24. Risks and edge cases
- Clearing `localStorage` or switching machines loses all ScriptFlow work silently.
- Appending shots with colliding `sceneNumber` corrupts Scene-grouped Storyboard, Cue Plan, and Project Hub views.

## 25. Acceptance criteria and proof required
- Switching from Project A to Project B isolates ScriptFlow drafts cleanly (0 cross-project `videoUrl`/`voiceUrl` bleed).
- Text generation honors `pipelineTextService` selection (verified with a non-Gemini fake/provider).
- Appending scenes sets `sceneNumber` strictly greater than `max(existing sceneNumber)`.
- `film()` works with standard app video providers or explicitly delegates to Bulk Queue.

## 26. Implementation priority
- **P1** — matches `F-033` (`Broken` / `MERGE`) and **`CON-11`**. Fix hardcoded `generateTextWithGemini3Pro`, `sceneNumber` collision, and per-project persistence immediately.
