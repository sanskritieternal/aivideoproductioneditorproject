# Shot Manager

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## I02 · Bind project, shot, task and take revisions · P1

**Module gate** — Desktop IPC folder export replaces blocked multi-download loop; report keyed by shotId (no dup overwrite); NearViewport virtualization; Storyboard surfaces archive counts

Attach stable project, shot and take IDs plus input revision to delayed commands, annotation anchors, cues and worklist exports. Compare expected revision before apply. Show ambiguous links and stale results in Review. Preserve the displayed numbering.

**Risk** — Identity repair can misassociate old notes. Avoid name-only joins and require confirmation on collisions.

**Test** — Renumber, switch folders, restore an archived take, edit the source mid-generation, reject a conflicting update and reload. Include portable cue media and annotation coordinates.
