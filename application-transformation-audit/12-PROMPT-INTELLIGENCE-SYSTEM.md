# 12 — Prompt Intelligence System

## 1. Current State & Critical Findings (Verified)

The repository has rich cinematic prompt knowledge (`src/knowledge/registry.ts`, `cameraData.ts`, `lightingData.ts`, `filmLookData.ts`, `promptPhrases.ts`, `modelPromptGuides.ts` [15 guides], `promptStyle.ts` [17 `PromptFamily` types]), **yet prompt compilation is severely fragmented**:

- **104 separate prompt-builder functions** exist across `src/` (`src/services/`, `src/utils/`, workspaces, `src/scriptgen/`, Studio Tools).
- **`src/services/promptCompiler.ts` (`compilePrompt`, 65L)** was explicitly designed to merge `modelPromptGuides.ts` and `promptStyle.ts`, **yet has only 1 caller (`src/series/scenePrompt.ts`)**!
- **Double prompt shaping under Auto:** Both `ImageGenerationWorkspace.tsx:1218,2647` and `VideoGenerationWorkspace.tsx:1344,1365` call `structurePromptForModel(..., 'auto')` *then* `adaptPromptForModel(resolvedModelId, ...)` — polluting output with conflicting format hints.
- **Compounding on history reuse:** `ImageGenerationWorkspace.tsx:3210,3251-3277` saves the *already-shaped* prompt into `generationHistory` and restores *both* `entry.prompt` AND `selectedStyleId`/`shotType`/`lighting`/`camera`/`lens`/`customStyle`, duplicating modifiers every time the user clicks Reuse.
- **`@Character` tag leak:** `buildPromptWithCharacterTags` (`ImageGenerationWorkspace.tsx:2496-2506`) binds the reference image but leaves literal `@Name` tags inside the outgoing prompt string.
- **Model-specific drift:** `prompt_templates.json` (4 templates, `ScriptFlow`-only) hardcodes `"photorealistic"` even when artistic styles are selected; `ProjectHub`, `Nodes`, `ScriptFlow`, and `VideoGen` each maintain divergent camera/aspect/look injection logic.

## 2. Overly Restrictive Rules That Damage Creative Intent (Key Audit Concern)

Two **separate, duplicated** word-substitution engines currently exist:

### Engine 1: `src/services/wordRules.ts` + `wordRulesGate.ts` + `wordRulesStore.ts`
- `STARTER_ROWS` (`wordRules.ts:24-31`, 36 pairs across 6 groups despite comment saying "seven groups") **silently distorts dramatic and narrative meaning**:
  - `"injured child"` → **`"resting child"`** *(reverses the scene's stakes completely!)*
  - `"desperate child"` → **`"hopeful child"`** *(inverts emotional arc!)*
  - `"abandoned child"` / `"scared child"` → `"young child"` *(erases conflict!)*
  - `"blood"` → `"dark red stain"`, `"corpse"` → `"motionless figure"`, `"slum"` → `"urban neighborhood"`, `"kill"` → `"confront"`.
- **Empty-replacement trap:** `kidnapping`, `suicide`, `drugs`, `abuse`, `terrorist`, `extremist` have `replace: ''` — they are *left verbatim* in text **yet still match and trigger the gate!** In unattended/autonomous runs (`wordRulesGate.ts:62`), `useShotImageGeneration` and `useShotVideoGeneration` **throw and abort the shot** on any matched word when mode is `'send'` or `'both'`.
- **Forced default:** `wordRulesStore.ts:24-35` auto-attaches `STARTER_ROWS` to `veo-studio-image` and any VEO Studio custom endpoint.
- **Inconsistent coverage:** `handleRelight`, `klingNegativePrompt`, `klingMultiPrompt`, `NodeWorkspace`, `BulkQueue`, `Avatar`, `Voice`, `Design`, and `Sound` bypass `wordRulesGate` entirely.

### Engine 2: `src/services/promptModeration.ts` (Midjourney-only duplicate)
- Hardcodes a separate regex list (`SWAPS_LEVEL_1`, L27-44: e.g. `rape/molest/sexual assault` → `threatened`, `nazi/hitler` → `1940s uniformed officer`).
- **`Level 2` (`L68-75`) deletes ENTIRE sentences** matching `RISKY_RX` (`blood|gore|dead|death|kill|horror|terror|weapon|gun|knife|violence|hell|demon...`) and appends `--no blood, gore, nudity, text, watermark` — stripping plot-critical beats from thrillers, horror, war, and historical dramas without preserving story meaning.

> **Product Principle Violation:** Safety guardrails must block genuinely prohibited/harmful content (CSAM, non-consensual likeness, self-harm instructions), **NOT sanitize legitimate filmmaking drama, historical subjects, or artistic vocabulary** by replacing `"injured child"` with `"resting child"` or deleting sentences!

## 3. Target Unified Prompt Intelligence System (`F-110`, `F-111`, `F-112`)

Replace the 104 ad-hoc builders and 2 restrictive engines with a **transparent, composable 7-Stage Prompt Compilation Pipeline** that preserves **full creative freedom**:

```mermaid
flowchart LR
  I["1. Authoring Intent\n(Plain / Structured / Blueprint / Auteur / Hybrid)"] --> C["2. Context Injection\n(CreativeDNA, Locks, Lore, @Entities, Camera/Light)"]
  C --> R["3. Reference Binding\n(Ordered Refs, Strip/Map @Tags per Provider)"]
  R --> M["4. Model Adapter\n(EXACT resolvedModelId guide & token budget)"]
  M --> P["5. Tiered Policy Check\n(Hard Safety vs Advisory Provider Hint)"]
  P --> D["6. Diff & Pre-Spend Gate\n(Raw vs Compiled, Excluded Refs, Version Hash)"]
  D --> V["7. Prompt Revision Store\n(Immutable link: PromptRev -> Seed/Model -> Output)"]
```

### Key Architectural Guarantees

1. **Five Equal First-Class Authoring Modes (Zero Forced Restructuring):**
   - **Plain:** Sends user prose verbatim (only binds explicitly selected refs & optional aspect/size API fields — *no* hidden style fluff appended!).
   - **Structured:** Slot-based cinematic fields (Subject, Action, Framing, Optics, Lighting, Atmosphere, Sound, Negative).
   - **Blueprint:** Reusable project/studio templates (replacing isolated `prompt_templates.json`).
   - **Auteur:** Compiled directly from Auteur bracket grammar (`[INTENT]`, `[AESTHETIC]`, `[EXECUTION]`).
   - **Hybrid:** Locked Creative DNA + Camera/Look prefix merged cleanly with freeform user prose, with toggleable layers (`Lock Style`, `Lock Camera`, `Include Film Look`, `Allow User Override`).
2. **Resolve Model First — Never Compile for `'auto'`:** `resolveModelId()` always executes *before* reference truncation, token budgeting, and provider adaptation.
3. **Tiered Policy Engine (Replaces `wordRules.ts` + `promptModeration.ts`):**
   - **Tier 1 — Non-Negotiable Safety Block:** Narrow, legally/ethically required blocks (e.g., CSAM, self-harm encouragement, unconsented real-person likeness/voice clone).
   - **Tier 2 — Opt-In Provider Moderation Advisor:** Non-destructive, provider-specific warnings (*"Kling / VEO frequently rejects 'blood' — click to review 2 optional phrasing alternatives or keep original"*). **Never silently rewrites dramatic meaning**, never deletes whole sentences, never swaps `"injured"` → `"resting"`.
   - **Tier 3 — User/Brand Tone Dictionary (Opt-In):** Custom project-level vocabulary preferences (default **OFF**), with explicit unattended behavior policy (`allow_original` | `pause_for_review` | `use_approved_mapping`).
4. **Immutable Prompt Versioning & A/B Evaluation (`F-112`):**
   - Every generation records `promptVersionId` storing `{ rawIntent, selectedPresets, creativeDnaSnapshot, orderedReferenceIds[], excludedReferenceReasons[], compiledPrompt, resolvedModelId, providerParams, seed, policyDecisions[] }`.
   - Clicking **Reuse** restores `rawIntent` + `selectedPresets` cleanly (zero compounding!).
   - Side-by-side **Prompt Compare** shows token diff, quality score (from Vision Review / human rating), and cost delta across revisions.
5. **Single Source of Model Guides:** Merge `modelPromptGuides.ts` (15 guides) and `promptStyle.ts` (17 families) into declarative `ModelPromptProfile` entries attached to `ModelCapabilityRegistry`.
