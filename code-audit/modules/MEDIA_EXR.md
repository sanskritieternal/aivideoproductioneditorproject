# OpenEXR

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

src/media/exr/exrLoader.ts:25 distinguishes the original and :76 loads float layers lazily. The promise cache at :138–158 is count-bounded. Check memory by decoded bytes and invalidate by source revision. Verify negative values and highlights before the display transform. Never silently substitute an 8-bit preview for a float source.
