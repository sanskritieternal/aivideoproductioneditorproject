# IMAGE_GEN — Still Generation & Visual Development
<!-- Partially implemented | REDESIGN | P1 | Unified Generation Workbench | F-042, F-043, F-044, F-045 -->

## 1. Current purpose
Provides still-image generation, reference/moodboard conditioning, Relight, Photorealism Check, Director storyboard breakdown, LoRA training, and local ComfyUI/FreeFuse execution (`src/workspaces/ImageGenerationWorkspace.tsx:1001`).

## 2. Current implementation status
**Partially implemented** (`F-042` P1, REDESIGN); history persistence is **Broken** (`F-043` P1, REFACTOR); ComfyUI/FreeFuse is **Fully implemented** (`F-044` P2, IMPROVE); native inpaint/outpaint/compare take strip is **Partially implemented** (`F-045` P1, EXPAND). Core generation and tabs work, but Auto routing, billing validation, prompt shaping, and history reuse carry confirmed static defects.

## 3. Exact source files inspected
- `src/workspaces/ImageGenerationWorkspace.tsx` (5,743 lines; tabs L1001, shaping L1209–1226, history L1514–1547, photoreal L1913–1931, relight L2466–2494, generate L2565–3248, reuse L3251–3278, director L3290–3323)
- `src/workspaces/imageGen/imageGenModelUtils.ts`, `ImageModelPicker.tsx`, `ReferenceTray.tsx`
- `src/services/falAiService.ts:18-22,514-545` (`editImageWithFalQwenMultiAngle`)
- `src/services/comfyUiService.ts:510-597` (`createComfyWorkflow`, `waitForHistory`, `generateComfyImage`)
- `src/services/storageGuard.ts:6-60` (`PICTURE_HISTORY_PREFIX`, `HISTORY_LIST_BUDGET`, `HISTORY_TOTAL_BUDGET`)
- `src/App.tsx:5623,10162` (Animate handoff & workspace wiring)
- `docs/application-transformation-audit/feature-registry.json:939-1025`

## 4. User workflows
- **Generate**: brief, style/shot/lighting/camera/lens presets, negative prompt, character `@tags` (`L2498-2506`), moodboard or context refs, Auto or explicit engine, size/aspect, optional LoRA (`L711`), Animate handoff (`App.tsx:5623`).
- **Relight**: preset/direction/intensity/softness/color/env notes built via `buildRelightPrompt` (`L2478`) → Gemini 3 Pro or Replicate (`L2481-2483`).
- **Photorealism Check**: image URL/upload/latest result → `analyzeImage(PHOTOREALISM_PROMPT, payload)` (`L1925`).
- **Director**: script → `generateViMaxStoryboard(directorScript)` (`L3302`) → `handleApplyDirectorShot` switches to Generate (`L3313-3322`).
- **ComfyUI / FreeFuse**: server URL, checkpoint/VAE/CLIP/LoRA stack, custom JSON overrides, FreeFuse (`L3050-3195`), optional multi-step chain (`L3154-3195`).

## 5. Architecture & state flow
`App.tsx:10162` drills shot state, rates, look, and media callbacks into the 5,743-line monolith `ImageGenerationWorkspace.tsx`. `structuredPrompt` (`L1209-1226`) produces `finalPrompt` before submit. `handleGenerate` (`L2565`) runs hosted validation (`L2571`), reference conversion (`L2604-2615`), Auto resolution (`L2638-2641`), `adaptPromptForModel` + `gatePrompt` (`L2646`), dispatch (`L2647-3199`), media publish (`L3203`), capability evidence (`L3204`), and history write (`L3206-3222`).

## 6. Integrations & dependencies
- Providers: Gemini, Replicate, FAL, xAI, Runway, Higgsfield, MachGen, local models, Draw Things, ComfyUI, and custom `ep-*` endpoints (`L991-992,2647-3199`).
- Shared services: `wordRulesGate` (`forgetApproval`/`gatePrompt` L1, L2644–2646), `pickImageModel` (`L98,L2638`), `routeSmartModel` (`L1265`), `recordModelEvidence` (`L3204`), `storageGuard` (`L1543`).
- Downstream: `onAddGeneratedMedia` → `projectService.ts`; Animate sends still to `VIDEO_GEN` (`App.tsx:5623`).

## 7. Prompt, model, and provider behavior
- **Double shaping**: `smartPromptStructure` runs `structurePromptForModel` at `L1219` to produce `finalPrompt`; `handleGenerate` passes `finalPrompt` into `adaptPromptForModel(resolvedModelId, finalPrompt, ...)` at `L2646`, stacking two formatting passes. Even Plain mode (`L1212-1216`) appends style, camera, lens, format suffix, and `Avoid:`.
- **Auto identity**: `autoPick` runs at `L2638` *after* reference slicing (`L2603`) and pricing (`L2572`), so Auto routing never governs ref limits, billing, or label lookup (`L3201`).
- **Qwen Max Edit mismatch**: `qwen-max-fal-edit` (`L504,L2929-2939`) calls misnamed `editImageWithFalQwenMultiAngle` (`falAiService.ts:514-545`), which hits `fal-ai/qwen-image-max/edit` but drops `qwenMaxAspectRatio` (not accepted in `opts` at `falAiService.ts:517`) and caps refs at `1` (`L434`) despite `image_urls` array support (`falAiService.ts:516,527`).
- **MachGen check bug**: `L2784,L2787` check `modelId === 'machgen-flux2-dev'` instead of `resolvedModelId`.

## 8. Assets, storage, and persistence
- Project media is added via `onAddGeneratedMedia(itemWithMeta)` (`L3203`).
- Browser history (`image_generation_history_v1:*`, `storageGuard.ts:6`) stores up to 20 entries on read (`L1524`) with raw `itemWithMeta.url` and `ref.url` (`L3210,L3223`) — ephemeral `blob:` URLs die on reload (`F-043`).
- `storageGuard.ts:8-10` caps one list at 6 MB (`HISTORY_LIST_BUDGET`) and all lists at 20 MB (`HISTORY_TOTAL_BUDGET`); `L1545-1547` silently swallows `localStorage` quota/private-mode errors.
- ComfyUI settings persist separately under `COMFY_STORAGE_KEY` (`L1552-1599`).

## 9. AI/agent, safety, and billing controls
- `gatePrompt` (`L2646`) enforces `wordRulesGate` only on the main `handleGenerate` path (passing `unattended: fromAgent === true`). Relight (`L2466`), Photoreal (`L1913`), and Director (`L3290`) have no `wordRulesGate` or `spendGuard` check.
- **No `spendGuard`**: `checkSpend`/`recordSpend` are completely absent from `ImageGenerationWorkspace.tsx`.
- **Hosted billing bypass**: `L2571-2585` looks up `IMAGE_MODEL_PRICING[modelId]` before `autoPick` (`L2638`); when `modelId === 'auto'`, lookup returns undefined and `onValidateHostedGeneration` is skipped.
- `handleGenerate` uses `findModelCapability(modelId, 'image-workspace')` (`L3204`), recording evidence under `auto` instead of `resolvedModelId`.

## 10. Strengths & working capabilities
- Broadest multi-provider still catalog plus custom `ep-*` endpoints and local models (`L254-300,L991-992`).
- Rich ComfyUI workflow support including FreeFuse multi-LoRA, custom JSON patching, and multi-step chains (`comfyUiService.ts:510-597`, `L3050-3195`).
- `wordRulesGate` user approval before main generation (`L2646`); smart router checks available BYOK keys (`L1254-1263`).
- Modular helper extraction already started in `src/workspaces/imageGen/` (`imageGenModelUtils.ts`, `ImageModelPicker.tsx`, `ReferenceTray.tsx`).

## 11. Confirmed defects & bugs
1. **Auto billing bypass** — `ImageGenerationWorkspace.tsx:2571-2585` reads `IMAGE_MODEL_PRICING[modelId]` before `autoPick` (`L2638`).
2. **Auto ref/label/evidence mismatch** — `mergedLimited` (`L2603`), `modelLabel` (`L3201`), `recordModelEvidence` (`L3204`), and history `modelId` (`L3213`) all read `modelId` instead of `resolvedModelId`.
3. **Double prompt shaping** — `structurePromptForModel` (`L1219`) followed by `adaptPromptForModel` (`L2646`).
4. **`handleReuse` compounding** — `L3252` puts `entry.prompt` (saved as `shapedPrompt` at `L3211`) back into raw `prompt` while also restoring style, shot, lighting, camera, lens, custom style, and negative presets (`L3253-3261`), duplicating directives every reuse.
5. **History `blob:` URLs & silent quota loss** — `L3210,L3223` persist ephemeral URLs in `localStorage` and `L1545-1547` ignore quota errors (`F-043`).
6. **`qwen-max-fal-edit` contract drift** — calls misnamed `editImageWithFalQwenMultiAngle` (`L2934` → `falAiService.ts:514-545`), omits `qwenMaxAspectRatio`, and limits refs to 1 (`L434`).
7. **MachGen `modelId` bug** — `L2784,L2787` read `modelId` instead of `resolvedModelId`.
8. **ComfyUI unchecked fetches & untimed polling** — `L3081` and `L3152` call `fetch(...).then((r) => r.blob())` without checking `response.ok`; `waitForHistory` (`comfyUiService.ts:539-549`) has a 120 s wall timer and no `AbortSignal`.
9. **Missing `spendGuard`** across Generate, Relight (`L2466`), Photoreal (`L1913`), Director (`L3290`), and LoRA training (`L2508`).

## 12. Hidden risks & edge cases
- `referenceImages` converts all `mergedLimited` refs concurrently via `Promise.all` (`L2604-2615`), spiking memory on large local images.
- `handleReuse` drops original `File` handles (`file: undefined`, `L3269`), forcing re-fetch of potentially dead URLs.
- Director `handleApplyDirectorShot` (`L3313-3322`) trusts AI-returned preset IDs without verifying membership in preset tables.
- Photoreal checks `hasGeminiKey()` / `!isPictureCheckExternal()` (`L1917`), while Director hardcodes `hasGeminiKey()` (`L3295`) even if another text provider is active.
- `activeJobs` tracks status in React state only — no abort or remote cancel exists.

## 13. Gaps & missing capabilities
- No interactive mask brush / inpaint / outpaint editor (`F-045`).
- No side-by-side compare take strip across seed/engine/reference sets (`F-045`).
- No cancellation (`AbortController`) for active HTTP or ComfyUI jobs.
- No pre-dispatch resolved-request preview showing effective Auto engine, quote, dropped refs, and prompt diff.
- No `rawPrompt` vs `shapedPrompt` separation or asset-ID-backed history.

## 14. Duplication & overlap
- Prompt formatting overlaps between `structuredPrompt` (`L1209-1226`), `adaptPromptForModel` (`L2646`), and `PromptPreview`.
- Two routing helpers coexist: `routeSmartModel` (`L1265`) and `pickImageModel` (`L2638`).
- `handleRelight`, `handlePhotorealCheck`, and `handleGenerate` duplicate key-readiness and media-conversion boilerplate; overlaps consolidation targets `CON-07` and `CON-08` (`08-MODULE-CONSOLIDATION-PLAN.md`).

## 15. Refactoring & architecture issues
- `ImageGenerationWorkspace.tsx` is a 5,743-line monolith mixing 5 tabs, 30+ provider switch cases, ComfyUI workflow patching, history persistence, and MCP bindings.
- Extract pure `compileImageRequest()` (Auto resolve → ref cap → quote → single prompt compile → guard checks) and split tabs into subcomponents under `src/workspaces/imageGen/`.

## 16. Performance & memory considerations
- Storing base64/data URLs in `localStorage` causes repeated `JSON.stringify` churn (`fitPictureHistory`, `storageGuard.ts:23-32`) up to 6 MB per project / 20 MB total.
- Concurrent `Promise.all` base64 encoding (`L2604-2615`) and keeping `generated` (12 items) + `latestResults` in memory risk spikes on 4K outputs.
- No image decode throttling or thumbnail proxies in history/library views.

## 17. Security, privacy & consent review
- Browser `localStorage` history is separate from portable project files and silently evicts other projects' histories (`storageGuard.ts:53-60`).
- No likeness consent check before sending reference portraits to external providers (compare `AVATAR` `LikenessConsentCard`).
- Unchecked `fetch(reference.url)` in ComfyUI (`L3081`) assumes local/trusted URLs.

## 18. UX & workflow friction
- Auto hides which engine will run, its price, and whether references will be truncated until after clicking Generate.
- Reuse silently mutates the prompt by compounding presets, forcing manual cleanup.
- Silent `localStorage` drop gives no warning when history is evicted or cannot save.
- Relight/Photoreal/Director results do not share the same unified history or `spendGuard` feedback.

## 19. Feature classification & consolidation mapping
- `F-042` (`IMAGE_GEN` studio): Partially implemented → **REDESIGN** (P1) → Unified Generation Workbench (`CON-07`, `CON-08`).
- `F-043` (history persistence): Broken → **REFACTOR** (P1) → Generation History System (IDB + asset IDs).
- `F-044` (ComfyUI & FreeFuse): Fully implemented → **IMPROVE** (P2) → Local AI Runtime.
- `F-045` (inpaint/outpaint/compare strip): Partially implemented → **EXPAND** (P1) → Unified Generation Workbench.

## 20. Proposed target state
- Single pure `imageRequestBuilder` shared with `VIDEO_GEN` and `NODES`: resolve Auto *first*, validate billing/`spendGuard`/consent against `resolvedModelId`, slice refs accurately, compile prompt once (`{ raw, structured, adapted, diff }`), and dispatch via `executeProviderRequest()` with `AbortSignal`.
- Persistent IndexedDB + project-linked history storing `assetId`, `rawPrompt`, `shapedPrompt`, `presetSnapshot`, `resolvedModelId`, `seed`, and ordered ref IDs.
- Split tabs cleanly, rename `editImageWithFalQwenMultiAngle` → `editImageWithFalQwenMax` with aspect/multi-ref support, and add compare strip + mask canvas (`F-045`).

## 21. Migration & backward compatibility
- Keep reading legacy `image_generation_history_v1:*` entries as read-only fallback; mark unknown Auto engines explicitly as `"unknown"` (do not guess).
- Preserve `COMFY_STORAGE_KEY`, custom workflow JSON patch maps, and existing MCP live commands (`relight`, `photoreal_check`, `director_plan` at `L3534-3536`).
- Treat legacy `entry.prompt` entries without `rawPrompt` as shaped-only so `handleReuse` resets presets instead of compounding them.

## 22. Dependencies & sequencing
1. `CON-08` gateway + `spendGuard` + Auto-first resolution (unblocks billing/evidence correctness).
2. `CON-07` single-pass prompt compiler + `rawPrompt` history schema (`F-043`).
3. ComfyUI `response.ok` + `AbortSignal` hardening (`F-044`) and `qwen-max-fal-edit` fix.
4. Monolith split + mask/compare take strip (`F-045`).

## 23. Verification & test strategy
- Extend `src/utils/modelAutoSelect.test.ts` and `src/services/wordRules.test.ts` with stubbed dispatch asserting: Auto resolves before billing/ref-limit/shaping; `resolvedModelId` matches pricing, MachGen, evidence, and history.
- Add unit tests for `handleReuse` round-trip idempotency (zero preset compounding), `fitPictureHistory` quota failure surfacing, `qwen-max-fal-edit` payload args, and ComfyUI non-OK fetch + abort timeout.
- Check UI in dark/light at 1600 and 1024 widths via `node scripts/audit-ui-pages.mjs`.

## 24. Acceptance criteria
- Hosted Auto generation blocks when `onValidateHostedGeneration` denies the *resolved* model; `spendGuard` gates all paid tabs.
- Reusing a history entry twice produces the exact same submitted prompt as the original run.
- Reloading the app restores history thumbnails via asset IDs with zero dead `blob:` URLs and surfaces storage-limit warnings.
- ComfyUI fails clearly on non-OK reference fetches and aborts cleanly within timeout.

## 25. Open questions & unverified live behavior
- Live FAL `fal-ai/qwen-image-max/edit` response shape and exact `aspect_ratio` / multi-image parameter support were not probed live.
- Sustained peak memory across 4K multi-reference runs and live FreeFuse multi-LoRA output fidelity remain unverified.

## 26. Implementation priority
**P1** — First fix Auto billing/evidence/MachGen bypasses, `handleReuse` compounding, double prompt shaping, and `spendGuard` gaps (`F-042`, `F-043`). Follow with IDB history migration, ComfyUI abort/status checks (`F-044`), and monolith split + mask/compare strip (`F-045`).
