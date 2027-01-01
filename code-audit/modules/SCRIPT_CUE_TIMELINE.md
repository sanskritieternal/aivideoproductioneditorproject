# Script Cue Timeline

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## I02 · Bind project, shot, task and take revisions · P1

**Module gate** — No dead blob: URL saved to project.json; URLs revoked; shared Eval helper with Auteur; rename services/cueTimeline.ts collision; dedupe import IDs

Attach stable project, shot and take IDs plus input revision to delayed commands, annotation anchors, cues and worklist exports. Compare expected revision before apply. Show ambiguous links and stale results in Review. Preserve the displayed numbering.

**Risk** — Identity repair can misassociate old notes. Avoid name-only joins and require confirmation on collisions.

**Test** — Renumber, switch folders, restore an archived take, edit the source mid-generation, reject a conflicting update and reload. Include portable cue media and annotation coordinates.
