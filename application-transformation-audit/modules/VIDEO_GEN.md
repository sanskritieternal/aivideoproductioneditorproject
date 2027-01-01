# VIDEO_GEN — Motion Generation & Take Review
<!-- Partially implemented | REDESIGN | P1 | Unified Generation Workbench | F-046 -->

## 1. Current purpose
Multi-model video generation studio supporting text-to-video, image-to-video, start/end frames, storyboard refs, element refs, audio-to-video, Kling motion/multi-prompt, local models, custom endpoints, and Burst Frame multi-shot prompting (`src/workspaces/VideoGenerationWorkspace.tsx`).

## 2. Current implementation status
**Partially implemented** (`F-046` P1, REDESIGN). Dispatch across Veo, Gemini Omni, FAL catalog, Seedance, Kling, LTX, P-Video, Grok, MachGen, local, and custom endpoints is wired, but Auto billing, lazy encoding, local-file handling, extra Veo elements, persistent history, audio toggles, and cancellation have confirmed gaps.

## 3. Exact source files inspected
- `src/workspaces/VideoGenerationWorkspace.tsx` (3,066 lines; pricing L445–485, storyboard collage L615–655, capability flags L789–835, seed consume L1177–1182, generate L1184–1814, stop L1816–1820, latestResults L1822–1833, burst L1846–1856, MCP live page L1868–1905, preview L2064, audio UI L2458–2570, element UI L2985–3002)
- `src/App.tsx:5623,5628,10186` (Animate handoff, Edit drag, media callback)
- `docs/application-transformation-audit/feature-registry.json:1027-1047`

## 4. User workflows
- Animate handoff from `IMAGE_GEN` (`App.tsx:5623`) seeds `referenceUrl` and clears `referenceFile` (`L1177-1182`).
- Configure engine (or `auto`), aspect, duration, resolution, start/end frames, storyboard refs, element refs, motion ref video, audio track, Kling advanced fields, or Burst Frame verbatim prompt (`L1846-1856`).
- Results appear in `latestResults` (`L1822-1833`, capped at 12) and publish to project media via `onAddGeneratedMedia` (`L1802`).

## 5. Architecture & state flow
`App.tsx:10186` connects media publication and project metadata. `handleGenerate` (`L1184`) checks prompt (`L1212`), hosted billing (`L1217-1231`), required inputs (`L1237-1255`), Burst length (`L1257-1261`), eagerly encodes all active files/URLs (`L1270-1340`), builds storyboard collage (`L1321-1326`), assembles prompt + camera + format + film look + elements (`L1364-1373`), runs `autoPick` (`L1377-1383`), fits resolution (`L1385-1388`), calls `gatePrompt` (`L1394`), switches on `resolvedModelId` (`L1397-1797`), checks `generationOperationRef` (`L1799`), and publishes (`L1800-1803`).

## 6. Integrations & dependencies
- Providers: Gemini Omni, Replicate (Veo/Seedance/Wan/Kling/LTX/P-Video), xAI (`grok-video`), FAL catalog & direct routes, MachGen, local video models, custom `ep-*` endpoints, and `custom-video` adapter (`veoResumeJobId`, `L1412`).
- Shared services: `wordRulesGate` (`L2,L1400`), `pickVideoModel` (`L70,L1385`), `burstModels` (`L98`), `recordModelEvidence` (`L1802`), `useLivePage('video_gen', ...)` (`L1868`).

## 7. Prompt, model, and provider behavior
- **Auto routing order**: `autoPick` executes at `L1377` *after* pricing validation (`L1218`), capability UI gating (`L801-815`), and eager base64 encoding (`L1270-1340`).
- `Burst Frame`: preserves verbatim numbered prompt (`L1365,L1372,L1377,L1394`), disables model audio flags in `applyBurstPrompt` (`L1846-1855`), sends `audio: false, enhancePrompt: false` to MachGen (`L1596`).
- **Prompt preview drift**: `PromptPreview` (`L2064`) passes `hasReferences={Boolean(referenceFile)}` (ignoring seeded `referenceUrl`!) and omits the final assembled hints from `L1370-1379`.
- **Legacy aliases**: `useLivePage` (`L1880-1895`) keeps `ltxResolution`, `pVideoResolution`, `seedanceResolution` mapped onto `wantedResolution`.

## 8. Assets, storage, and persistence
- **No persistent generation history**: UI stores only UI prefs in `localStorage` (`L318-338`) and an in-memory `generated` slice of 12 (`L1804`), plus filtered `mediaItems` (`L1823`). Leaving/reopening loses prompt, seed, resolved engine, input frames, and remote status.
- Eager `fileToBase64`/`getBase64FromUrl` encodes start frame, end frame, motion MP4, audio, storyboard refs, and Veo elements unconditionally (`L1270-1340`).
- No direct placement onto a designated shot or timeline track; users manually drag into Edit (`App.tsx:5628`).

## 9. AI/agent, safety, and billing controls
- `gatePrompt` runs at `L1394` (`unattended: fromAgent === true`) before provider dispatch.
- **No `spendGuard`**: `checkSpend`/`recordSpend` are absent from `VideoGenerationWorkspace.tsx`.
- **Auto billing bypass / divergence**: `VIDEO_MODEL_PRICING.auto` (`L451`) hardcodes `bytedance/seedance-2.5/image-to-video` regardless of what `pickVideoModel` (`L1377`) actually selects; `onValidateHostedGeneration` (`L1217-1231`) runs before Auto resolves.
- Evidence logging (`L1803`) and `generatedBy` (`L1801`) use `modelId`/`modelOption?.label` instead of `resolvedModelId`.

## 10. Strengths & working capabilities
- Single catalog router (`generateCatalogVideo`, `L1567`) serves 10 FAL catalog models cleanly.
- Burst Frame guardrails prevent prompt reshaping/truncation and turn off audio for Burst runs (`L1257,L1365,L1846-1856`).
- `fitResolution` resolves against `resolvedModelId` (`L1393-1396`), avoiding wrong resolution API params for Auto.
- Stale-result guard (`generationOperationRef.current !== operationId`, `L1799`) prevents stopped local waits from polluting Media.

## 11. Confirmed defects & bugs
1. **Auto billing & evidence divergence** — `VIDEO_MODEL_PRICING.auto` (`L451`) hardcodes Seedance 2.5; validation (`L1217-1231`) runs before `autoPick` (`L1377`); `generatedBy` (`L1801`) and `recordModelEvidence` (`L1803`) log `modelId`, not `resolvedModelId`.
2. **Hidden ref/audio/element controls under Auto** — capability booleans (`supportsVeoElements`, `supportsStoryboardRefs`, `supportsMotionReference`, `supportsAudioInput`, `supportsEndFrame` at `L800-815`) derive from raw `modelId`, hiding controls when `modelId === 'auto'`.
3. **No persistent history** — only in-memory `generated.slice(0, 12)` (`L1804`); losing prompts, resolved model, input frames, and job IDs on unmount.
4. **Eager MP4/audio/image base64 encoding** — `L1270-1340` base64-encodes motion videos, audio tracks, end frames, storyboard refs, and Veo elements *before* `autoPick` determines whether the target model accepts them.
5. **`grok-video` silently drops local files** — `L1450-1456` sends `imageUrl: referenceUrl && /^https?:\/\//.test(referenceUrl) ? referenceUrl : undefined` with zero warning when a local file or `data:`/`blob:` URL is attached.
6. **Veo silently drops extra element refs** — `L1374` defines `veoStartReference = reference || veoElementReferences[0]` and `L1421,L1428,L1441` send only that single frame, ignoring `veoElementReferences[1..N]` (even though `elementImageLimit` is `3` at `L804`).
7. **Hardcoded audio-on** — catalog route (`L1573`: `audio: true`), `flux-3-t2v-fal`/`flux-3-i2v-fal` (`L1613,L1622`: `audio: true`), `kling-26` (`L1644`: `generateAudio: true`), and `ltx` (`L1750`: `generateAudio: true`) ignore user intent and Burst silence; `kling-motion` also hardcodes `keepOriginalSound: false` (`L1742`).
8. **Uncancelled Stop** — `stopWaitingForGeneration` (`L1816-1820`) only increments `generationOperationRef.current` with no `AbortController` or remote cancellation call; remote jobs keep running and billing.
9. **Preview mismatch** — `PromptPreview` (`L2064`) ignores seeded `referenceUrl` and omits final prompt hints (`L1370-1379`).

## 12. Hidden risks & edge cases
- Concurrent `Promise.all(sources.map(loadImageForStoryboardPanel))` (`L624`) + `2048px` collage canvas (`L627-637`) risk memory spikes with large storyboard sets.
- `veoResumeJobId` (`L1412`) only covers `custom-video`; other async jobs have no crash-recovery or universal reconciliation.
- `motionReference` checks `modelOption?.supportsImage !== false` is *not* applied to motion video, so unused uploads still get base64-encoded (`L1286-1293`).
- `referenceFile` vs `referenceUrl` duality creates edge cases where `PromptPreview` says T2V while dispatch runs I2V.

## 13. Gaps & missing capabilities
- Persistent job & take history (IDB/project-backed) with remote status reconciliation.
- True remote cancellation and per-request `AbortSignal`.
- Explicit audio toggle on catalog/Flux 3/Kling 2.6/LTX routes and `keepOriginalSound` toggle on Kling Motion.
- Synchronized first/last frame and adjacent-shot review playback; direct placement into a shot slot or timeline track.
- Pre-dispatch warning for dropped local files (`grok-video`) or excess/unsupported element refs (Veo).

## 14. Duplication & overlap
- Capability metadata is duplicated across `MODEL_OPTIONS` (`L203-248`), `MODEL_ASPECT_RATIOS`, `VIDEO_DURATION_OPTIONS`, `VIDEO_MODEL_PRICING`, and boolean sets (`L800-815`).
- Prompt compilation and request dispatch duplicate `IMAGE_GEN` and `NODES` (`CON-07`, `CON-08`).

## 15. Refactoring & architecture issues
- 3,066-line workspace mixes 30+ provider dispatch branches, storyboard canvas rendering, capability flags, Burst logic, and MCP registration.
- Extract a pure `videoRequestBuilder` resolving Auto first and lazily encoding only accepted inputs for `resolvedModelId`.

## 16. Performance & memory considerations
- Eagerly converting full MP4 motion refs to base64 strings (`L1286-1293`) multiplies RAM by ~3–4× per video file before HTTP upload.
- Prefer `Blob`/file upload or streaming IPC where providers accept multipart/presigned URLs; decode storyboard thumbnails sequentially or with bounded concurrency (`L624`).

## 17. Security, privacy & consent review
- Private cast/storyboard frames and voice tracks are encoded and uploaded to external third-party APIs without a unified pre-dispatch destination disclosure or consent gate.
- `stopWaitingForGeneration` warning (`L1819`) acknowledges remote continuation, preventing false comfort, but lacks confirmed cancellation status.

## 18. UX & workflow friction
- Auto mode hides necessary frame/audio/element controls, forcing users to manually guess which concrete model exposes them.
- Hardcoded `audio: true` surprises users wanting silent footage (and conflicts with Burst silent intent outside MachGen).
- Reopening the page wipes take history, parameters, and active remote job status.

## 19. Feature classification & consolidation mapping
- `F-046` (`VIDEO_GEN` studio): Partially implemented → **REDESIGN** (P1) → Unified Generation Workbench (`CON-07`, `CON-08`).

## 20. Proposed target state
- Shared generation request resolver (`IMAGE_GEN` + `VIDEO_GEN` + `NODES`) extended with a motion contract: frame roles, normalized duration, motion source, optional audio flag, and `resolvedModelId`.
- Lazy encoder invoked *only* for inputs supported by `resolvedModelId`; explicit warning/block for `grok-video` local files and dropped Veo elements.
- Distinguish *detached*, *remote cancel requested*, and *remote cancel confirmed*.
- Project-backed persistent take/job history with remote job reconciliation and direct shot/timeline placement.

## 21. Migration & backward compatibility
- Keep legacy MCP parameter aliases (`ltxResolution`, `pVideoResolution`, `seedanceResolution`, `L1880-1895`).
- Keep Burst verbatim pass-through and existing `mediaItems` playable with `"unknown"` historical metadata where prior inputs were never saved.

## 22. Dependencies & sequencing
1. `CON-08` gateway + `spendGuard` + Auto-first `videoRequestBuilder` + lazy encoding.
2. Persistent job/take journal + remote cancel/reconcile interface.
3. Explicit audio/element/Grok-file UI disclosures + `PromptPreview` parity.
4. Take-review playback & direct shot-slot placement.

## 23. Verification & test strategy
- Extend `src/config/videoResolutions.test.ts` and `src/utils/modelAutoSelect.test.ts` with stubs for: Auto pricing/evidence matching `resolvedModelId`, seeded URL preview parity, `grok-video` local-file warning, Veo 3-element handling, Burst silent flag, audio-off propagation, and late completion after Stop.
- Assert zero redundant base64 encoding for inputs rejected by the resolved model.

## 24. Acceptance criteria
- Hosted Auto generation validates and records `resolvedModelId`; `spendGuard` gates every paid submit.
- Stopping a request sends `AbortSignal` and clearly labels detach vs remote cancel confirmation.
- `grok-video` never silently drops a local file; Veo never silently discards elements 2–3.
- Reloading Video restores recent takes with actual engine, prompt, frame roles, duration, and remote status.

## 25. Open questions & unverified live behavior
- Provider-side cancellation APIs vary across FAL/Replicate/xAI/MachGen/custom endpoints and were not verified live.
- Actual Veo multi-reference API parameter support across Gemini vs Replicate routes needs live contract confirmation before changing `L1374`.

## 26. Implementation priority
**P1** — Fix Auto billing/evidence divergence, `grok-video` local file drop, Veo dropped elements, hardcoded audio-on, lazy encoding, `spendGuard`, and `PromptPreview` parity first; then add persistent history and real cancellation (`F-046`).
