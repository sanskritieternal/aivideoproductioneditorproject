# VOICE — Casting, Speech Takes, Dubbing & Captions
<!-- Fully implemented | IMPROVE | P2 | Voice & Dialogue System | F-052 -->

## 1. Current purpose
Multi-engine voice studio supporting 9 TTS/voice engines (`edge`, `azure`, `windows`, `local`, `gemini`, `sarvam`, `elevenlabs`, `minimax`, `custom`), character casting, voice cloning with explicit consent, batch line speaking, dubbing/narration, word timings, and a 300 MB persistent audio cache (`src/workspaces/VoiceStudioWorkspace.tsx`, `src/services/characterVoice.ts`, `voiceHistory.ts`, `voiceLineStore.ts`).

## 2. Current implementation status
**Fully implemented** (`F-052` P2, IMPROVE). Consent enforcement (`VoiceConsentCard` / `checkConsent`) and 300 MB IndexedDB line/history limits are solid, but `sarvam` is missing from `ENGINE_NAMES` in `characterVoice.ts`, `spendGuard` is missing in `VoiceStudioWorkspace.tsx`, `elevenLabsService.ts` uses an inaccurate 5 s duration fallback, and the 1,961-line UI needs modular splitting.

## 3. Exact source files inspected
- `src/workspaces/VoiceStudioWorkspace.tsx` (1,961 lines; `ENGINE_SHORT` L132, `trimFor` L256, Sarvam voices/key L369, L515, L1455–1459, fallback messages L638–658, dialogue placement L759–801, character narration L1013–1046, dub/trim UI L1122–1902)
- `src/services/characterVoice.ts` (284 lines; `VOICE_PROFILE_ENGINES` L7, `ENGINE_NAMES` L8–10, `checkConsent` L30, `describeConsent` L38–42, `lockVoice` L85–89, `describeProfile` L116)
- `src/components/CharacterVoicesDialog.tsx` (`checkConsent` L215, L275–276, `VoiceConsentCard` L24, confirmation L286, `lockVoice` L225, L297, display L370)
- `src/services/voiceHistory.ts` (`HISTORY_LIMITS` 300 entries / 300 MB L37, `addEntry` L84, `sanitiseIndex` L137)
- `src/services/voiceLineStore.ts` (`DEFAULT_LINE_LIMITS` 300 MB / 30 days / 8 MB max line L44–48, `planEviction` L53–60, `createLineStore` L134)
- `src/services/elevenLabsService.ts` (213 lines; `generateSpeechWithElevenLabsInner` L70–188, `duration = 5` fallbacks L121–123 and L164–168, `generateDialogue` L192–200)
- `docs/application-transformation-audit/feature-registry.json:1159-1179`

## 4. User workflows
- Browse and audition voices across 9 engines (including `sarvam` Indian-language voices, `VoiceStudioWorkspace.tsx:50,369,1455`).
- Speak single lines or batches with automatic fallback reporting (`voiceFallback`, `L638-658`).
- Lock character voices, design synthetic voices, or clone voices with mandatory consent (`CharacterVoicesDialog.tsx:215,275-297`).
- Trim takes, view word timings (`L1842`), place dialogue onto the timeline (`L759-776`), and browse persistent 300-entry/300 MB history.

## 5. Architecture & state flow
`VoiceStudioWorkspace.tsx` manages engine settings, voice lists, batch runs, trims, dubbing, and dialogue placement (`App.tsx:10534` supplies Media/timeline callbacks). Spoken audio pieces are cached via `voiceLineStore.ts` (`createLineStore` with injected backend) so restarts avoid re-billing unchanged lines; `voiceHistory.ts` maintains the searchable 300-entry / 300 MB history index. `characterVoice.ts` holds pure engine lists, consent types, and profile sanitization.

## 6. Integrations & dependencies
- Engines: Edge, Azure, Windows SAPI, Local, Gemini, Sarvam, ElevenLabs, MiniMax, and custom voice endpoints (`characterVoice.ts:7`).
- Shared services: `voiceFallback.ts`, `voiceHistory.ts`, `voiceLineStore.ts`, `voiceLineCache.ts`, `CharacterVoicesDialog.tsx`, `VoiceConsentCard.tsx`, `elevenLabsService.ts` (uses `registerBlobUrl` at `L162,L198` and `recordUsage` at `L125,L170,L200`).

## 7. Prompt, model, and provider behavior
- `speechModelFor` picks the ElevenLabs model; `canUseStyle === false` safely strips expression/tuning (`elevenLabsService.ts:84-87`).
- `sarvam` is listed in `VOICE_PROFILE_ENGINES` (`characterVoice.ts:7`) and handled in `VoiceStudioWorkspace.tsx:369,515,1455`, **but omitted from `ENGINE_NAMES` (`characterVoice.ts:8-10`)**, so `describeProfile` (`L116`) falls back to raw lowercase `'sarvam'`.
- `elevenLabsService.ts:121-123` and `L164-168` catch `getVideoDuration(audioUrl)` failures and silently assign `duration = 5` seconds, distorting usage minutes (`units: Math.max(0.01, (duration || 0) / 60)`, `L129,L174`) and returned `MediaItem.duration`! Compare `generateDialogue` (`L199`), which correctly uses `.catch(() => undefined)`.

## 8. Assets, storage, and persistence
- **300 MB persistent cache (`voiceLineStore.ts:44-48`)**: keeps up to `300 * 1024 * 1024` bytes, 30-day max age, 8 MB per line. `planEviction` (`L53-60`) **self-heals** unreadable/corrupted entries (non-string keys, non-finite or `<= 0` size, non-finite `usedAt`) by marking them for deletion before LRU eviction.
- `voiceHistory.ts:37` enforces `{ maxEntries: 300, maxBytes: 300 * 1024 * 1024 }`; `sanitiseIndex` (`L137`) cleans malformed entries.
- Spoken blobs use `registerBlobUrl` (`elevenLabsService.ts:162,198`), preventing orphaned leaks inside ElevenLabs flows.

## 9. AI/agent, safety, and billing controls
- **Consent enforced**: `CharacterVoicesDialog.tsx:275-276` runs `checkConsent(answer, person)` before cloning and shows an explicit confirmation listing clip count, seconds, cleanup notes, and ElevenLabs retention (`L286`); synthetic designed voices stamp `'synthetic'` (`L215`).
- **Missing `spendGuard`**: zero matches for `spendGuard`/`checkSpend`/`recordSpend` in `VoiceStudioWorkspace.tsx` — paid ElevenLabs, MiniMax, Gemini, Sarvam, and custom server batches run without `spendGuard` budget checks!
- `recordUsage` accurately logs ElevenLabs TTS (`L125,L170`) and dialogue (`L200`), though skewed by the `5 s` duration fallback when metadata probing fails.

## 10. Strengths & working capabilities
- Comprehensive 9-engine catalog including local/OS free tiers and `sarvam` multilingual voices.
- Strong, auditable consent model (`own`, `agreed`, `synthetic`, `not-agreed`) persisted right on `CharacterVoiceProfile` (`characterVoice.ts:15-42,164-169`).
- Self-healing 300 MB line cache (`voiceLineStore.ts:44-60`) avoids re-paying for identical lines across app restarts and never throws on corrupt storage.
- `elevenLabsService.ts` properly uses `registerBlobUrl` and supports BYOK proxy mode (`L76`) plus per-model style gating (`L84-87`).

## 11. Confirmed defects & bugs
1. **Missing `sarvam` label in `ENGINE_NAMES`** — `characterVoice.ts:7` includes `'sarvam'`, but `ENGINE_NAMES` (`L8-10`) omits it, causing `describeProfile` (`L116`) to emit raw `'sarvam'` instead of `'Sarvam'`.
2. **Missing `spendGuard` in `VoiceStudioWorkspace.tsx`** — paid single/batch TTS, narration, and ElevenLabs/MiniMax/Sarvam/Gemini calls do not invoke `checkSpend`/`recordSpend`.
3. **Inaccurate `duration = 5` fallback in `elevenLabsService.ts`** — both proxy (`L121-123`) and direct (`L164-168`) branches substitute `5` seconds on duration-read failure, corrupting `MediaItem.duration` and `recordUsage` billing minutes (`L129,L174`).
4. **No `wordRulesGate`** in `VoiceStudioWorkspace.tsx` (relevant if user policies govern spoken scripts/names).
5. **Dub/speaker matching risk** (noted in prior audit stub; not re-read in full here) — verify exact utterance ID mapping vs raw text matching during P2 refactor.

## 12. Hidden risks & edge cases
- `elevenLabsService.ts:121-123` / `164-168` `duration = 5` fallback can mis-place clips onto timelines when audio metadata decoding fails on long narrations (e.g., a 45 s clip reported as 5 s!).
- `voiceLineStore` never throws on backend write failures (by design, `L6-8`), so silent cache misses can silently re-bill unchanged lines if IndexedDB hits browser quota.
- Batch fallback (`L638-658`) may change speaker timbre if a backup engine substitutes silently mid-project without per-take confirmation.

## 13. Gaps & missing capabilities
- `spendGuard` gating across paid speech batches and character narration.
- Shared `VoicePicker` component reusable by `AVATAR` (eliminating `AvatarWorkspace`'s stuck ElevenLabs fetch).
- Explicit utterance identity `(project, scriptRev, speaker, slot)` preventing cross-speaker take collisions.
- Unit tests specifically covering `sarvamVoice` and real IndexedDB edge cases (`F-052`).

## 14. Duplication & overlap
- Engine short names exist in `ENGINE_SHORT` (`VoiceStudioWorkspace.tsx:132`) separately from `ENGINE_NAMES` (`characterVoice.ts:8-10`).
- Voice picking/fetching is duplicated in `AvatarWorkspace.tsx` and `SoundBrowser.tsx` (`SOUND`).

## 15. Refactoring & architecture issues
- `VoiceStudioWorkspace.tsx` (1,961 lines) combines engine voice browsers, batch orchestration, trimming, word timings, dubbing, and narration UI.
- Split into voice browser, line/batch runner, dub/trim inspector, and shared `VoicePicker`.

## 16. Performance & memory considerations
- Persistent 300 MB IDB line cache + 300 MB history index (`voiceHistory.ts:37`, `voiceLineStore.ts:45`) could theoretically approach 600 MB combined if stored independently; verify whether they share a budget or pool.
- Individual line cap (`maxLineBytes = 8 MB`, `voiceLineStore.ts:47`) guards against huge raw WAVs exhausting IDB transactions.

## 17. Security, privacy & consent review
- Strong cloning consent enforcement (`CharacterVoicesDialog.tsx:275-297`) with explicit person attribution and ElevenLabs cloud-retention disclosure (`L286`).
- Voice samples and history stay device-local; avoid copying raw sample bytes into exported logs or audit files.
- Verify consent expiration/revocation flow when a previously consented speaker withdraws permission.

## 18. UX & workflow friction
- Raw lowercase `sarvam` displays in character voice summaries (`characterVoice.ts:116`).
- Users have no `spendGuard` cap feedback before firing large batch TTS jobs.
- Long clips whose duration probe fails display as `5s` in `elevenLabsService.ts`, misleading timeline placement and trimming.

## 19. Feature classification & consolidation mapping
- `F-052` (`VOICE` studio): Fully implemented → **IMPROVE** (P2) → Voice & Dialogue System.

## 20. Proposed target state
- Add `sarvam: 'Sarvam'` to `ENGINE_NAMES` (`characterVoice.ts:8-10`) and derive `ENGINE_SHORT` from one canonical engine descriptor table.
- Wire `spendGuard` (`checkSpend`/`recordSpend`) into all paid single/batch generation and narration calls.
- Return `duration: undefined` on probe failure in `elevenLabsService.ts` (matching `generateDialogue` at `L199`) and estimate usage conservatively or mark unmeasured.
- Split `VoiceStudioWorkspace.tsx` and export shared `VoicePicker` for `AVATAR` and `SOUND`.

## 21. Migration & backward compatibility
- Preserve `CharacterVoiceProfile` schema, existing `VoiceConsent` records, and 300 MB IDB cache keys without wiping cached audio.
- Keep `sarvam` key storage (`SARVAM_KEY_STORAGE`) and fallback message shapes intact.

## 22. Dependencies & sequencing
1. Fix `ENGINE_NAMES.sarvam`, remove `elevenLabsService.ts` `duration = 5` fallback, and wire `spendGuard` (quick P2 wins).
2. Extract shared `VoicePicker` (unblocks `AVATAR` cleanup).
3. Split 1,961-line workspace and add utterance-ID dubbing protection.

## 23. Verification & test strategy
- Add unit tests for: `describeProfile` with `engine: 'sarvam'` → `'Sarvam'`; `elevenLabsService` returning `duration: undefined` (never `5`) when `getVideoDuration` throws; `spendGuard` blocking paid batch runs before API calls; `sarvamVoice` & IDB quota/corruption self-healing tests (`F-052`).
- Keep `src/services/voiceFallback.test.ts`, `voiceHistory.test.ts`, and `voiceLineStore.test.ts` green.

## 24. Acceptance criteria
- `ENGINE_NAMES` covers all 9 entries of `VOICE_PROFILE_ENGINES` (enforced by a typed `Record<VoiceProfileEngine, string>`).
- Zero unguarded paid TTS/batch calls bypass `spendGuard`.
- `elevenLabsService.ts` never fabricates `5 s` duration on decode failure.
- Corrupted cache rows are evicted cleanly without crashing Voice Studio.

## 25. Open questions & unverified live behavior
- Whether `voiceHistory` and `voiceLineStore` share one IDB quota pool or consume up to 600 MB separately on Chromium/Electron storage.
- Live `sarvam` and ElevenLabs proxy duration-decode failure rates were not measured live.

## 26. Implementation priority
**P2** — Fast low-risk fixes first (`ENGINE_NAMES.sarvam`, `elevenLabsService` 5 s fallback, `spendGuard`), then split 1,961-line UI and share `VoicePicker` with `AVATAR` and `SOUND` (`F-052`).
