# Choreography

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## K02 · Transfer staged shots without changing the wrong scene · P1

**Module gate** — .glb models extracted to media/models/ (not 20 MB base64 in project.json); MP4 saved outside auto-pruned playback cache; shared CameraPose adapter

Send a previewable patch containing stable shot and scene references, camera transform, units and source revision. Use media revision in draft signatures. Flag competing positions. Leave stage-specific animation data in its owning view.

**Risk** — Coordinate axes differ. Publish conversion fixtures with expected framing and timing.

**Test** — Repeat a send after renumbering, change frame rate, replace equal-length audio, close the draft then reopen it. Verify no duplicate or silent reassignment.
