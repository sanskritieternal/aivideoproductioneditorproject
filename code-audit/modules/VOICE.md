# Voice

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## V02 · Keep character, dialogue and likeness consent linked · P1

**Module gate** — Adds sarvam label to ENGINE_NAMES; wires spendGuard for paid calls; removes inaccurate 5s duration fallback; splits 1,961L UI; adds sarvamVoice & IDB tests

Match by cue ID, speaker and voice revision. Bind consent to purpose, subject, backend and revocation. Reverify at generation and reuse. Align captions and lip-sync versions without replacing original sound.

**Risk** — Reusing old voice caches can bypass changed permissions. Key and invalidate by consent revision.

**Test** — Two speakers repeat the same phrase, swap order, change voice, withdraw consent and reopen. Assert correct time slots and no blocked outbound call.
