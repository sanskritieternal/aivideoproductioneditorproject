# Prompt intelligence

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

Plain text, a derived blueprint and Auteur have distinct editorial roles. src/series/blueprint.ts:117 retains a source fingerprint. At src/scriptgen/shots.ts:478 the writer must repeat locks while staying within 40 words. src/scriptgen/checker/core.ts:298 enforces the limit. Check the combined lock length before asking for a draft. Preserve quoted text, dialogue language and the immutable source. Show a diff of each adaptation. src/series/scenePrompt.ts:44 calls the compiler while the standalone pages use separate shaping and adaptation paths. Keep these adapters behind a shared preview and record the actual submitted prompt against the resulting take.
