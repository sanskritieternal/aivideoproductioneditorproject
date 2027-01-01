# Auteur Script Studio

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## G02 · Make script import reversible and acknowledge durable saves · P1

**Module gate** — Bridges savedDocuments with Series today; adds explicit Import/Push with storyBible.script & shotPrompts; Library delete confirmed; 60s snapshot throttle; spend recorded post-dispatch

Version source notes, run, topic and package identity. Preview scene-level diff against the expected project revision, preserve explicit writer choices and locks, then issue a save receipt. Mark imports complete only after acknowledgment. Keep a reversible proposal for out-of-budget text.

**Risk** — Overzealous repair loses creative intent. Keep source immutable and record each transformation.

**Test** — Import, fail save and retry. Include same-title topics, renamed references, multilingual locks, hand-edited shots and a restored draft. Verify one copy per shot and reproducible rules.
