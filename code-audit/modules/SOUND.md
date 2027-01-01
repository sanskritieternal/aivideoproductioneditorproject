# Sound

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## X02 · Freeze delivery intent and verify published outputs · P1

**Module gate** — handleGenerate & handleDemucs enforce spendGuard/confirm; sonauto/sonilo use registerBlobUrl & AbortSignal poll timeouts; Sonilo video-to-music/SFX surfaced here too

Capture timeline revision, media dependencies, ranges, color, mix, captions and engine. Require a deliberate rebase if stale. Persist file-check results and attach delivery proof to the approved version. Distinguish manual package, private upload and public release.

**Risk** — Frozen manifests can reference purged proxies. Keep required assets until job retirement.

**Test** — Edit after enqueue, move a clip, mute a track, remove required dialogue, cancel and retry. Compare rendered duration, range and caption offsets. Never publish in CI.
