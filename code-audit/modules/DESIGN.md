# Design

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## T03 · Preserve specialist drafts and reusable creative direction · P2

**Module gate** — Adds undo/redo + template-overwrite confirm; gates generateLayer via spendGuard/wordRules; rotation-aware resize; font/stroke inspector; removes 24-asset cap

Apply the linked module design and gate to each adapter. Exchange source version, timebase, rights, editability and supported fields. Distinguish editable draft from flattened media. Redirect duplicate wardrobe entry only after parity.

**Risk** — Oversized scope if bundled. Each adapter releases independently and must pass its own module gate.

**Test** — Use a representative shot and a vertical variant across each adapter, switch projects, restart, edit one input and re-send. Prove intended fields change once and unrelated fields survive.
