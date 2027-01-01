# Project

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## I02 · Bind project, shot, task and take revisions · P1

**Module gate** — Unused ~4,100 copied import lines stripped; dead !teamMode branch removed; phases share typed context store

Attach stable project, shot and take IDs plus input revision to delayed commands, annotation anchors, cues and worklist exports. Compare expected revision before apply. Show ambiguous links and stale results in Review. Preserve the displayed numbering.

**Risk** — Identity repair can misassociate old notes. Avoid name-only joins and require confirmation on collisions.

**Test** — Renumber, switch folders, restore an archived take, edit the source mid-generation, reject a conflicting update and reload. Include portable cue media and annotation coordinates.

## F05 · Evaluate a continuity-aware planning assistant offline · P4

**Module gate** — Unused ~4,100 copied import lines stripped; dead !teamMode branch removed; phases share typed context store

Rank alternative pickup shots by unresolved beats, setup reuse, expected cost and canon risk. Display evidence, uncertainty and exceptions. Make no remote calls or project mutations.

**Risk** — Speculative value and stylistic homogenization. Keep the feature disabled pending measured benefit.

**Test** — Blind-review proposed pickups against a human baseline with deliberate flashbacks and an incomplete scene. Stop if reviewers cannot trace the suggestions or the controls do not improve on current coverage review.
