# GPU effects

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

src/fx/renderer.ts:79 checks float support and :205 gates readback. src/fx/bake.ts:143 and :152 separate bake eligibility and native routing. Compare delivered frames to preview before, at and after a keyframe. Retain the stack and show unsupported precision on downgrade. GPU execution was not verified.
