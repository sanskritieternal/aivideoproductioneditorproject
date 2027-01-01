# AVATAR — Presenter Profiles, Lip Sync, Character Swap & Character Chat
<!-- Partially implemented | IMPROVE | P0 | Character & Performance Studio | F-050, F-051 -->

## 1. Current purpose
Creates presenter avatar profiles and generates talking-avatar videos, motion-transfer videos, lip sync, character swaps (`src/workspaces/AvatarWorkspace.tsx`, `src/workspaces/avatar/LipSyncTab.tsx`, `SwapTab.tsx`), plus the Character Chat sandbox (`src/characterChat/*`).

## 2. Current implementation status
**Partially implemented** (`F-050` P0, IMPROVE) for Talking Avatar / Lip Sync / Swap; **Fully implemented** (`F-051` P3, KEEP) for Character Chat. Main avatar tab misses consent/spend/word-rule guards on most modes, `SwapTab.tsx:63` revokes caller-owned seed `blob:` URLs, and ElevenLabs auto-fetch can stick permanently on error.

## 3. Exact source files inspected
- `src/workspaces/AvatarWorkspace.tsx` (847 lines; blob cleanup L163–184, ElevenLabs auto-fetch L186–204, avatar CRUD L218–251, voiceover L261–278, `handleGenerate` L280–369, `avatarPrice` L371–379, tabs L403–405, conditional `LikenessConsentCard` L630–632)
- `src/workspaces/avatar/SwapTab.tsx` (215 lines; `SwapSeed` L15, `upload` state L46, unmount revoke L63, `checkLikeness` L95, `LikenessConsentCard` L198)
- `src/workspaces/avatar/LipSyncTab.tsx` (present in directory; inspected for guard references)
- `src/characterChat/characterChatApp.ts:1-35` (`pay`/`checkSpend`/`recordSpend` L12–16, `ownVoice` L31–35)
- `src/App.tsx:3992` (avatar persistence)
- `docs/application-transformation-audit/feature-registry.json:1115-1157`

## 4. User workflows
- **Avatar tab**: create/select/delete avatar profile (stored as base64 data URI, `L228-235`), provide audio/ElevenLabs TTS/video, pick mode (`omni-human`, `aurora-fal`, `h3-lipsync-fal`, `wan-replace`, `wan-i2v`, `kling-26`, `kling-motion`, or custom `ep-*`), generate to Media Bin (`L339,L360`).
- **Lip Sync tab** (`L403`): separate tab component (`LipSyncTab.tsx`).
- **Swap tab** (`L404`): pick project video or passed `SwapSeed`, set range, detect cuts (`findVideoCuts`, `SwapTab.tsx:85`), assign project characters/avatars, complete `LikenessConsentCard`, run `runCharacterSwap`.
- **Character Chat** (`F-051`): text chat with character using Settings text route + locked character voice playback (`characterChatApp.ts:18-35`).

## 5. Architecture & state flow
`App.tsx:3992` stores avatar profiles. `AvatarWorkspace.tsx` manages tab switching (`avatar`/`lip-sync`/`swap`), ElevenLabs voice list fetching (`L186-204`), TTS synthesis (`L253-278`), and `handleGenerate` (`L280-369`), which dispatches to custom `ep-*` endpoints (`L332-341`) or `generateAvatarVideo` (`L344-357`). `SwapTab.tsx` handles multi-segment cut planning and calls `runCharacterSwap` (`L115`). `characterChatApp.ts` wraps `createChatStore` with `checkSpend`/`recordSpend` (`L12-16`).

## 6. Integrations & dependencies
- Providers: Replicate (`omni-human`, `wan-replace`, `wan-i2v`, `kling-26`, `kling-motion`), FAL (`aurora-fal`, `h3-lipsync-fal`, `characterSwap`), ElevenLabs TTS (`fetchElevenLabsVoices`, `generateSpeechWithElevenLabs`), custom `ep-*` endpoints (`L253,L335`).
- Shared services: `LikenessConsentCard` + `checkLikeness`, `PriceLine` (`L372-379`), `findVideoCuts` (`SwapTab.tsx:85`), `spendGuard` (Character Chat only, `characterChatApp.ts:7,13-15`).

## 7. Prompt, model, and provider behavior
- Talking-avatar mode mixes TTS voice generation (`speakVoiceText`, `L253-259`) inside `handleGenerate` (`L320-325`) when no audio file/URL is present.
- `voiceStatus` starts `'idle'`, transitions to `'loading'`, then `'ready'` or `'error'` (`L186-204`) with **no retry button or reset** when `voiceStatus === 'error'` (or when keys are added later).
- Custom endpoint mode (`L332-341`) forwards raw `prompt`, `imageBase64`, and `audioBase64` straight to user-configured endpoints.

## 8. Assets, storage, and persistence
- New avatar profiles store full `data:<mime>;base64,...` strings directly in `AvatarProfile.imageUrl` (`L228-235`), inflating persisted app state.
- `AvatarWorkspace.tsx:163-184` revokes `newAvatarPreviewUrl`, `audioPreviewUrl`, and `audioUrl` on cleanup.
- **`SwapTab.tsx:63`**: `useEffect(() => () => { if (upload) URL.revokeObjectURL(upload.url); }, [upload]);` unconditionally revokes `upload.url` even when `upload` was initialized from the caller's `seed` prop (`L46`)! Revoking a borrowed `blob:` URL breaks playback in the calling page.

## 9. AI/agent, safety, and billing controls
- **`LikenessConsentCard` gap**: `AvatarWorkspace.tsx:300` and `L630` only enforce `checkLikeness` / render `LikenessConsentCard` for `modelMode === 'wan-replace'`. All other main-tab modes (`omni-human`, `aurora-fal`, `h3-lipsync-fal`, `wan-i2v`, `kling-26`, `kling-motion`, and custom `ep-*` endpoints) skip likeness consent entirely!
- **Missing `wordRulesGate` & `spendGuard`**: zero matches for `wordRules`/`gatePrompt`/`checkSpend`/`recordSpend` in `AvatarWorkspace.tsx`, `SwapTab.tsx`, or `LipSyncTab.tsx`.
- By contrast, `SwapTab.tsx:95,198` enforces `checkLikeness` + `characterOk`, and `characterChatApp.ts:12-16` enforces `checkSpend`/`recordSpend` and refuses voice substitution (`ownVoice`, `L31-35`).

## 10. Strengths & working capabilities
- `SwapTab` cleanly combines cut detection, piece planning, `LikenessConsentCard`, character-source confirmation, and synchronized Before/After playback (`SwapTab.tsx:21-38,95-103`).
- `characterChatApp.ts` strictly enforces `spendGuard` (`L13-15`) and refuses to swap another voice when the character's locked voice is unavailable (`L31-35`).
- `handleDeleteAvatar` filters current state safely inside an updater after async confirmation (`L247-251`).
- Clear `PriceLine` cost estimates on the main Avatar tab (`L372-379`).

## 11. Confirmed defects & bugs
1. **Main tab skips `LikenessConsentCard` on non-`wan-replace` modes** — `AvatarWorkspace.tsx:300,630` only checks/renders likeness consent when `modelMode === 'wan-replace'`, leaving `omni-human`, `aurora-fal`, `h3-lipsync-fal`, `wan-i2v`, `kling-26`, `kling-motion`, and `ep-*` endpoints ungated (`F-050`).
2. **Main tab skips `wordRulesGate` & `spendGuard`** — verified absent across `AvatarWorkspace.tsx` (including `handleGenerateVoiceover` L261 and `handleGenerate` L280) and `SwapTab.tsx`.
3. **`SwapTab.tsx:63` revokes caller's seed `blob:` URL** — `upload` initializes from `seed` (`L46`) with no ownership flag, so replacing or unmounting revokes the caller's URL.
4. **ElevenLabs auto-fetch stuck on error** — `AvatarWorkspace.tsx:188-204` guards fetch with `voiceStatus !== 'idle'` and never resets to `'idle'` or provides retry after catching an error (or changing keys).
5. **Non-`AvatarWorkspace` `voiceModelId` duplication** — custom voice dropdown/fetch logic in `AvatarWorkspace.tsx:186-204` diverges from shared `VoiceStudio` picker.

## 12. Hidden risks & edge cases
- `selectedVoiceId` is in the `useEffect` dependency array (`L204`) of ElevenLabs auto-fetch (safe only because `voiceStatus` blocks re-entry, obscuring intent).
- Avatar profiles store base64 images inline (`L228-235`), risking `localStorage`/project JSON bloat with many high-res avatars.
- `handleGenerate` encodes full image, audio, and video payloads into memory simultaneously (`L313,L321,L349-350`).
- Late completion after deleting the selected avatar has no profile-existence check.
- `voiceText` auto-TTS inside `handleGenerate` (`L320-325`) triggers a hidden paid ElevenLabs call even if video dispatch subsequently fails.

## 13. Gaps & missing capabilities
- Unified consent gate covering likeness, voice cloning/reuse, destination disclosure, and permission expiry across main tab, Lip Sync, Swap, custom endpoints, and agent tools.
- `spendGuard` + `wordRulesGate` across all Avatar/Swap/LipSync generation & TTS calls.
- Retry UI and shared `VoicePicker` component replacing the one-shot ElevenLabs fetch.
- Optional link from avatar profile to canonical Project character cast ID and approved voice take.

## 14. Duplication & overlap
- Duplicates ElevenLabs voice fetching and selection logic from `VOICE` (`VoiceStudioWorkspace.tsx`).
- `checkLikeness` is wired independently in `AvatarWorkspace.tsx:300` (partial) and `SwapTab.tsx:95` (full); should centralize behind one pre-dispatch consent guard (`CON-08`).

## 15. Refactoring & architecture issues
- `AvatarWorkspace.tsx` (847 lines) handles avatar CRUD, ElevenLabs voice state, TTS, custom endpoint payloads, and 7 provider modes in one component.
- Separate `ownsUploadUrl: boolean` state in `SwapTab.tsx` (only revoke URLs created by `SwapTab`'s own `URL.createObjectURL`).

## 16. Performance & memory considerations
- Base64 avatar portraits stored inline in React/persisted state (`L228-235`) inflate serialization and RAM.
- Loading full source video + avatar image + audio simultaneously into base64 (`L313,L349-350`) spikes peak renderer memory.

## 17. Security, privacy & consent review
- **High-severity gap**: talking-avatar, lip-sync, and custom `ep-*` modes transmit human likeness images and voice audio to external servers with no `LikenessConsentCard` check outside `wan-replace` (`L300,L630`).
- Custom endpoints (`L335`) receive raw `imageBase64` + `audioBase64` with zero consent or destination confirmation.
- Character Chat properly enforces `spendGuard` (`characterChatApp.ts:13-15`) and never substitutes another voice silently (`L31-35`).

## 18. UX & workflow friction
- If ElevenLabs key is missing or fails transiently, `voiceStatus` locks into `'error'` (`L202`) until the page reloads.
- `SwapTab` silently breaks the caller's preview video when it unmounts (`SwapTab.tsx:63`).
- Users cannot see whether a combined TTS + video run will hit spending limits before TTS executes.

## 19. Feature classification & consolidation mapping
- `F-050` (Talking Avatar, Lip Sync, Swap): Partially implemented → **IMPROVE** (P0) → Character & Performance Studio.
- `F-051` (Character Chat Sandbox): Fully implemented → **KEEP** (P3) → Character Identity System.

## 20. Proposed target state
- Single pre-dispatch guard across main Avatar tab, Lip Sync, Swap, custom `ep-*`, and MCP agent calls enforcing: `LikenessConsentCard`/voice consent, `wordRulesGate`, `spendGuard` (covering both TTS and video), and destination disclosure.
- `SwapTab` tracks `ownsUploadUrl` before calling `URL.revokeObjectURL`.
- Replace stuck ElevenLabs fetch with shared `VoicePicker` featuring retry and engine reuse (`VOICE`).
- Optionally link `AvatarProfile` to project cast ID + locked `CharacterVoiceProfile`.

## 21. Migration & backward compatibility
- Treat existing avatar profiles as unlinked until paired with a cast ID; preserve prior generated outputs in Media Bin.
- Request likeness/voice consent only for new external submissions, never blocking playback of historical clips.

## 22. Dependencies & sequencing
1. **P0**: Fix `SwapTab.tsx:63` ownership check before `revokeObjectURL`; extend `LikenessConsentCard`, `spendGuard`, and `wordRulesGate` to all `AvatarWorkspace` modes (incl. `handleGenerateVoiceover` and `ep-*`).
2. **P1**: Add ElevenLabs fetch retry or swap in shared `VoicePicker`; store avatar images via asset store instead of inline base64.
3. **P3**: Optional Character Chat export to dialogue scenes (`F-051`).

## 23. Verification & test strategy
- Extend `src/mcp/modules/avatarTools.test.ts` with: denied likeness on `omni-human`/`aurora-fal`/`ep-*`, missing `spendGuard` budget, blocked `wordRules` prompt, `SwapTab` unmount with caller-provided `seed` (assert `revokeObjectURL` NOT called), and ElevenLabs transient error followed by retry.
- Verify `characterChat.test.ts` stays green for `spendGuard` and locked voice refusal.

## 24. Acceptance criteria
- Every talking-avatar, lip-sync, swap, custom endpoint, and agent submission blocks *before* any external call (including auto-TTS) when likeness consent, `wordRules`, or `spendGuard` fails.
- Unmounting `SwapTab` never revokes a caller-owned `seed` `blob:` URL.
- ElevenLabs voice fetch recovers cleanly via retry without reloading the page.

## 25. Open questions & unverified live behavior
- Whether `LipSyncTab.tsx` duplicates any unguarded dispatch or blob-revoke behavior was only checked via grep for guard symbols, not read line-by-line.
- Live Replicate/FAL talking-avatar and ElevenLabs error recovery behavior were not probed live.

## 26. Implementation priority
**P0** — Fix `SwapTab.tsx:63` URL revoke bug, enforce `LikenessConsentCard` across all main-tab modes, and wire `spendGuard` + `wordRulesGate` before dispatch (`F-050`). Keep Character Chat as-is (`F-051`, P3).
