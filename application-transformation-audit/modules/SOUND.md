# SOUND — Sound Pro DAW, AI Audio & Mastering
<!-- Fully implemented | IMPROVE | P1 | Audio Finishing Suite | F-053, F-054 -->

## 1. Current purpose
Full audio post-production DAW offering three layout views (**Fairlight**, **Pro Tools**, **Studio**), track mixing, automation, beat markers, AI voice/music/SFX/stem separation, Mirelo video-to-audio, and mastering providers (`src/workspaces/SoundWorkspace.tsx`, `src/workspaces/sound-pro/*`, `src/services/sonautoService.ts`, `soniloService.ts`, `audioMastering/`).

## 2. Current implementation status
**Fully implemented** (`F-053` P1, IMPROVE) for Sound Pro DAW & AI Audio; **Placeholder** (`F-054` P3, DEPRECATE) for `remoteAudioMasteringProvider.ts`. Core DAW views and Mirelo paid-run guards work, but `handleGenerateVoice`/`handleGenerateMusic`/`handleDemucs` skip `spendGuard`, `sonautoService`/`soniloService` create unregistered `blob:` URLs, and `remoteAudioMasteringProvider.ts` is an unimplemented stub.

## 3. Exact source files inspected
- `src/workspaces/SoundWorkspace.tsx` (views L11, L23–25, L52–54, L232–234, `toolContext` L86, keyboard L156)
- `src/workspaces/sound-pro/SoundBrowser.tsx` (609 lines; `checkSpend` wrapper L24, L77, `handleGenerateVoice` L207–232, `handleGenerateMusic` L234–259, `handleDemucs` L271–285, `handleMirelo` L297–315)
- `src/services/audioMastering/providers/remoteAudioMasteringProvider.ts` (25 lines; stub L7–25)
- `src/services/sonautoService.ts` (264 lines; `downloadSongUrl` L158–165, polling loop L176–189)
- `src/services/soniloService.ts` (614 lines; `createSoniloVideoToMusicClient` L297–376, `createSoniloVideoToSfxClient` L416–520)
- `docs/application-transformation-audit/feature-registry.json:1181-1223`

## 4. User workflows
- **Fairlight view** (`SoundWorkspace.tsx:23,52,232`): picture monitor, loudness, console with EQ/dynamics, bus assignment.
- **Pro Tools view** (`L24,53`): Edit & Mix windows, tools, edit modes, automation.
- **Studio view** (`L25,54,234`): condensed layout with AI audio generation, stems, mix checks, output.
- **SoundBrowser AI panel**: voiceover (ElevenLabs/MiniMax/custom, `SoundBrowser.tsx:207-232`), music (Sonauto v3/Eleven Music/Lyria2) & SFX (ElevenLabs, `L234-259`), Demucs stem separation (`L271-285`), Mirelo video-to-audio (`L297-315`).

## 5. Architecture & state flow
`SoundWorkspace.tsx` hosts view switching over shared mix state and `toolContext` (`L86`). `SoundBrowser.tsx` dispatches paid AI calls: only `handleMirelo` wraps execution through `runPaidFalSound(paidFalDeps, ...)` which calls `checkSpend({ provider: 'fal' })` (`L77,L313`), while `handleGenerateVoice`, `handleGenerateMusic`, and `handleDemucs` call provider functions directly.

## 6. Integrations & dependencies
- Audio providers: ElevenLabs (TTS/Music/SFX), MiniMax Speech 02 HD, Sonauto v3, Lyria2, Replicate Demucs, FAL Mirelo, Sonilo (video-to-music & video-to-SFX, currently used in `NODES`), custom `ep-*` audio endpoints.
- Desktop backend: `electron/ffmpeg-handler.js`, `electron/sound/mixdown.js` (cited in prior module audit; outside direct read window here).
- Mastering: local mastering provider + stubbed `remoteAudioMasteringProvider.ts` (`F-054`).

## 7. Prompt, model, and provider behavior
- Sonilo supports NDJSON-streaming video-to-music (`soniloService.ts:297-376`) and async polling video-to-SFX (`L416-520`), keeping the `Authorization` header off presigned artifact download URLs (`L511-514`).
- Sonilo video-to-music/SFX are implemented in `soniloService.ts` and wired in `NODES`, but **not surfaced in `SoundBrowser.tsx`** (`F-053`).
- `remoteAudioMasteringProvider.ts:7-25` unconditionally returns `{ ready: false, available: false, error: 'Remote audio mastering is not configured yet.' }` and throws in `run()`.

## 8. Assets, storage, and persistence
- **Unregistered `blob:` URLs**:
  - `sonautoService.ts:164`: `return URL.createObjectURL(blob);` (bypasses `registerBlobUrl`).
  - `soniloService.ts:301,335`: default `createObjectUrl` uses raw `URL.createObjectURL(blob)` for streamed `.m4a` music.
  - `soniloService.ts:420,559`: default `createObjectUrl` uses raw `URL.createObjectURL(blob)` for downloaded SFX artifacts.
- Unlike `elevenLabsService.ts:162,198`, blobs from Sonauto and Sonilo are never registered for lifecycle cleanup, risking retained audio buffers in long sessions.

## 9. AI/agent, safety, and billing controls
- `handleMirelo` (`SoundBrowser.tsx:313`) uses `runPaidFalSound` with `checkSpend({ provider: 'fal' })` (`L77`) and confirmation prompt (`mireloQuestion`).
- **Missing `spendGuard` / confirm**:
  - `handleGenerateVoice` (`L207-232`) skips `checkSpend`, `recordSpend`, and `confirmAction`.
  - `handleGenerateMusic` (`L234-259`) skips `checkSpend`, `recordSpend`, and `confirmAction` for Sonauto, Eleven Music, Lyria2, and ElevenLabs SFX.
  - `handleDemucs` (`L271-285`) skips `checkSpend`, `recordSpend`, and `confirmAction`.
- Zero `wordRulesGate` checks for lyrics/TTS/SFX prompts in `SoundBrowser.tsx`.

## 10. Strengths & working capabilities
- Three polished DAW paradigms (`Fairlight`, `Pro Tools`, `Studio`) over one unified timeline/command model (`SoundWorkspace.tsx:11,52-54`).
- Clean `runPaidFalSound` pattern in `SoundBrowser.tsx:77,313` already provides a ready-made template for gating paid calls.
- Security-aware presigned URL download in `soniloService.ts:511-514` (omits API key on storage domain).
- Detailed task-ID recovery messages in Sonilo SFX polling (`soniloService.ts:482,499`).

## 11. Confirmed defects & bugs
1. **`handleGenerateVoice` skips `spendGuard`** — `SoundBrowser.tsx:207-232` runs paid ElevenLabs/MiniMax/custom calls with no `checkSpend`, `recordSpend`, or confirm.
2. **`handleGenerateMusic` (music/SFX) skips `spendGuard`** — `SoundBrowser.tsx:234-259` runs paid Sonauto/Eleven Music/Lyria2/SFX with no `checkSpend`, `recordSpend`, or confirm.
3. **`handleDemucs` skips `spendGuard`** — `SoundBrowser.tsx:271-285` runs paid stem separation with no `checkSpend`, `recordSpend`, or confirm.
4. **Unregistered `blob:` URLs in `sonautoService.ts:164`** — raw `URL.createObjectURL(blob)` without `registerBlobUrl`.
5. **Unregistered `blob:` URLs in `soniloService.ts:301,335,420,559`** — raw `URL.createObjectURL(blob)` in both music and SFX clients without `registerBlobUrl`.
6. **No `AbortSignal` in Sonauto / Sonilo fetch & poll loops** — `sonautoService.ts:176-189` and `soniloService.ts:466-505` only check optional `isCancelled?.()` between requests; in-flight `fetch` and `sleep(pollIntervalMs)` cannot abort immediately.
7. **Stubbed `remoteAudioMasteringProvider.ts` (`F-054`)** — `L7-25` always returns unavailable and throws `'Remote audio mastering is not configured yet.'`.

## 12. Hidden risks & edge cases
- `soniloService.ts:449-456` ignores local duration-check errors and proceeds to upload over-length videos (`> 180 s`), relying on backend rejection after upload bandwidth/time is spent.
- `soniloService.ts:333` keeps the entire streamed NDJSON audio chunk buffer in RAM before assembling the `Blob`.
- Unchecked `mixdown` offline-file handling (from prior audit of `electron/sound/mixdown.js:158`): missing dialogue clips should fail preflight rather than silently mixing silence.

## 13. Gaps & missing capabilities
- Surface Sonilo video-to-music and video-to-SFX inside `SoundBrowser.tsx` (`F-053`), matching `NODES`.
- `AbortSignal`-driven cancellation for Sonauto/Sonilo polling and downloads.
- Removal or explicit "Unavailable (local mastering only)" UI badging for `remoteAudioMasteringProvider.ts` (`F-054`).
- Signal-path audibility/offline-dialogue preflight inspector (per existing `SOUND.md` audit target).

## 14. Duplication & overlap
- Voice generation in `SoundBrowser.tsx:207-232` overlaps `VOICE` (`VoiceStudioWorkspace.tsx`) and `AVATAR` (`AvatarWorkspace.tsx:253`).
- `sound-pro/editOps.ts` overlaps `edit-pro/editOps.ts` and `cut-pro/editOps.ts` (`CON-06`: extract shared `src/timeline/clipOps.ts`).

## 15. Refactoring & architecture issues
- Reuse `runPaidFalSound`-style guard helper (`spendGuard` + confirm) across all 4 `SoundBrowser` paid handlers instead of guarding only `handleMirelo`.
- Inject `registerBlobUrl` as the default `createObjectUrl` implementation in `sonautoService.ts` and `soniloService.ts` (preserving DI override for node tests!).

## 16. Performance & memory considerations
- Unregistered `blob:` URLs in Sonauto/Sonilo retain full MP3/M4A/WAV payloads until tab reload.
- In-memory NDJSON chunk concatenation (`soniloService.ts:294,333`) temporarily doubles peak memory for long audio streams.
- `useSoundPlayback` / span mixdown memory usage for multi-stem long projects needs profiling.

## 17. Security, privacy & consent review
- Good practice: `soniloService.ts:511-514` intentionally omits `Authorization: Bearer` on presigned artifact URLs.
- External audio generation uploads full project video (`soniloService.ts:314`, `SoundBrowser.tsx:314`) and audio (`handleDemucs:271`) with no unified destination disclosure outside Mirelo's confirm prompt.

## 18. UX & workflow friction
- Paid buttons for Voice, Music, SFX, and Demucs submit immediately without the confirmation/budget check Mirelo shows (`L313`).
- Sonilo video-to-music/SFX users must jump to `NODES` instead of running from the Sound Studio view.
- `remoteAudioMasteringProvider.ts` creates dead UI/config surface if exposed without an "unavailable" badge.

## 19. Feature classification & consolidation mapping
- `F-053` (Sound Pro DAW + AI Audio): Fully implemented → **IMPROVE** (P1) → Audio Finishing Suite (`CON-06`, `CON-08`).
- `F-054` (Remote Audio Mastering Provider): Placeholder → **DEPRECATE** (P3) → Audio Finishing Suite.

## 20. Proposed target state
- Every paid AI audio handler (`Voice`, `Music`, `SFX`, `Demucs`, `Mirelo`, `Sonilo`) runs through one `spendGuard` + confirmation wrapper.
- `sonautoService.ts` and `soniloService.ts` default to `registerBlobUrl` and accept `AbortSignal` across `fetch`, poll, and sleep.
- Surface Sonilo video-to-music/SFX in `SoundBrowser` Studio view.
- Deprecate/remove `remoteAudioMasteringProvider.ts` or badge it explicitly unavailable until a backend exists.

## 21. Migration & backward compatibility
- Keep all three DAW views (`fairlight`, `protools`, `studio`), existing mix/automation fields, and DI parameters (`createObjectUrl`, `fetchImpl`, `sleep`) in `soniloService.ts` so node unit tests keep passing.
- Preserve existing local mastering path unchanged.

## 22. Dependencies & sequencing
1. **P1**: Wire `spendGuard` + confirmation into `handleGenerateVoice`, `handleGenerateMusic`, and `handleDemucs` (`SoundBrowser.tsx`); default `sonauto`/`sonilo` to `registerBlobUrl` + `AbortSignal`.
2. **P2**: Surface Sonilo video-to-music/SFX in `SoundBrowser.tsx`; unify `editOps.ts` (`CON-06`).
3. **P3**: Deprecate/badge `remoteAudioMasteringProvider.ts` (`F-054`).

## 23. Verification & test strategy
- Extend `src/workspaces/sound-pro/falSoundRuns.test.ts` and `commands.test.ts` with: `spendGuard` denial blocking Voice/Music/SFX/Demucs before fetch, `registerBlobUrl` spy assertions in `sonautoService` and `soniloService` (music + SFX), and `AbortSignal` cancellation breaking out of poll/sleep immediately.
- Verify `remoteAudioMasteringProvider` is either removed or explicitly badged unavailable in UI.

## 24. Acceptance criteria
- Zero paid calls in `SoundBrowser.tsx` execute when `checkSpend` returns `{ ok: false }`.
- Every generated `blob:` URL from Sonauto and Sonilo is registered in the central blob registry.
- Cancelling a Sonauto or Sonilo request aborts active `fetch`/polling immediately with no orphaned timer.
- Remote mastering stub cannot appear selectable as a working provider.

## 25. Open questions & unverified live behavior
- Live Sonauto v3, Sonilo streaming/SFX endpoints, and Demucs stem separation quality/latency were not tested live.
- `electron/sound/mixdown.js` missing-dialogue behavior was referenced from the prior stub and should be re-audited separately during export preflight work.

## 26. Implementation priority
**P1** — Close `spendGuard` bypasses in `handleGenerateVoice`/`handleGenerateMusic`/`handleDemucs`, register Sonauto/Sonilo `blob:` URLs, and add `AbortSignal` polling timeouts (`F-053`). Deprecate stubbed `remoteAudioMasteringProvider.ts` (`F-054`, P3).
