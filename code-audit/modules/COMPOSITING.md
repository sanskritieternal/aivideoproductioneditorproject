# Compositing

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## E02 · Share edit semantics and keep effect intent · P1

**Module gate** — Divergent local and project compositions can be inspected and recovered, including unknown node records, without silently discarding a branch. 

Make one pure split preserve outer transitions, linked audio, locks, time mapping, retiming and keyframes. Compare render planning and preview. Preserve unsupported graph nodes. Label grade recommendations by actual samples and distinguish filename-only input.

**Risk** — Changes to split math can shift sound or drop keys. Differential-test both old paths before switching.

**Test** — Run EDIT-PROBE.md fixtures, gaps, reverse and mixed-rate media, duplicate sources and nested graphs. Compare frame indices and render plan at both boundaries after undo and reload.
