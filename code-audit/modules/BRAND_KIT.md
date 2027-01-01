# Brand Kit

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## D01 · Preserve last-good assets across partial writes · P0

**Module gate** — Slider saves debounced 200ms; name controlled (no blur loss); CampaignPanel routes through pipelineTextService instead of Gemini-only

Stage replacement under a new name, bound the copy, verify content, persist the new reference atomically, then retire unreferenced files. Surface copy failure and recovery. Reconcile the three known-key discrepancies. Distinguish deliberate offline links.

**Risk** — Premature cleanup and disk amplification. Limit staging and protect prior referenced revisions.

**Test** — Inject failure before copy, after copy, during metadata write and during reopen. Include an unavailable linked asset and an older build opening the prior copy.
