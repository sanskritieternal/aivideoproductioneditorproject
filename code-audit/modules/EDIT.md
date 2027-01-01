# Edit

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## E02 · Share edit semantics and keep effect intent · P1

**Module gate** — Only the original outgoing boundary receives the fade after a split

Make one pure split preserve outer transitions, linked audio, locks, time mapping, retiming and keyframes. Compare render planning and preview. Preserve unsupported graph nodes. Label grade recommendations by actual samples and distinguish filename-only input.

**Risk** — Changes to split math can shift sound or drop keys. Differential-test both old paths before switching.

**Test** — Run EDIT-PROBE.md fixtures, gaps, reverse and mixed-rate media, duplicate sources and nested graphs. Compare frame indices and render plan at both boundaries after undo and reload.

## A04 · Separate historical search hits and explore timeline comparison · P3

**Module gate** — Only the original outgoing boundary receives the fade after a split

Filter historical sources in code search, diff clip moves, trims and replaced takes by ID, then preview cherry-picks with a conflict list. Keep downloads and source mirrors unchanged.

**Risk** — False matches can mislead users. Expose uncertainty and require confirmation.

**Test** — Compare two known cuts with duplicate clip labels and one offline asset. Verify deterministic diff and unchanged source folders.
