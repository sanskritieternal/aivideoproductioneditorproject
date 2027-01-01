# PROMPT_SYSTEM — Prompt Compiler, Model Guides, Style Locks & Word Rules

<!-- Module audit | Feature IDs: F-110, F-111, F-112 | Priority: P1 -->

## 1. Current purpose
Shapes, styles, locks, moderates, and filters image/video generation prompts across model families — applying per-model structure guides, reference isolation rules, medium/style locks, user-configured word-substitution rules, and fallback moderation softening.

## 2. Entry points & file inventory
- Compiler & guides: `src/services/promptCompiler.ts` (65L), `src/utils/modelPromptGuides.ts` (361L), `src/services/promptStyle.ts` (504L).
- Rules & locks: `src/services/referencePromptRules.ts` (94L), `src/services/styleLock.ts` (312L).
- Moderation & word rules: `src/services/wordRules.ts` (83L), `src/services/wordRulesGate.ts` (88L), `src/services/wordRulesStore.ts` (91L), `src/services/promptModeration.ts` (78L).
- Other prompt files in `src/services/*prompt*` (12 total): `cameraFeelPrompt.ts`, `cameraMovementPrompt.ts`, `cameraPromptCompiler.ts`, `characterPromptNotes.ts`, `characterSheetPrompts.ts`, `endpointPrompt.ts`, `objectPicturePrompt.ts`, `videoNarrationPrompt.ts` (audit counts 104 prompt builders repo-wide across workspaces/services/series).

## 3. Current architecture & runtime flow
`compilePrompt()` (`src/services/promptCompiler.ts:39`) is intended to assemble sections + model recipes, yet repo-wide search confirms **only 1 caller** (`src/series/scenePrompt.ts`). Every other generation surface (ImageGen, VideoGen, ProjectHub, Nodes, ScriptFlow, BulkQueue) composes prompts via ad-hoc template strings and scattered builders, optionally applying `promptStyle.ts`, `modelPromptGuides.ts`, `styleLock.ts`, `referencePromptRules.ts`, and `wordRulesGate.ts:53`.

## 4. Feature inventory & registry IDs
- `F-110` (CENTRALIZE, P1): Unified Prompt Intelligence & Compiler (`promptCompiler.ts`, 104 builders, `modelPromptGuides.ts`, `promptStyle.ts`).
- `F-111` (REDESIGN, P1): Creative-Preserving Moderation & Word Rules (`wordRules.ts`, `wordRulesGate.ts`, `wordRulesStore.ts`, `promptModeration.ts`).
- `F-112` (ADD, P2): Prompt Version History, A/B Compare & Eval.

## 5. Key dependencies & callers
`promptCompiler.ts` is called only by `src/series/scenePrompt.ts`. `wordRulesStore.ts:4-6` imports `wordRules.ts`, `customEndpoints.ts`, and `veoStudioOnline.ts`. `wordRulesGate.ts` imports `NotSentError` from `shotRunControl.ts`. Electron persists word rules via `window.electron?.wordRules?.save` (`wordRulesStore.ts:40`).

## 6. Data structures, storage & persistence
- `wordRulesStore.ts:8-9,11,40`: stores `word_rules_v1` and `word_rules_film_mode_v1` in `localStorage` plus disk copy via `window.electron.wordRules.save`.
- `wordRulesGate.ts:14-15`: keeps in-memory `approvals` and `changedKeys` sets (cleared on reload).
- `promptCompiler.ts:14-28`: stateless `CompileInput` -> `CompileResult` (`sections`/`recipe` stages).
- No immutable prompt revision history table exists (`F-112`: ImageGen saves `shapedPrompt` only; VideoGen stores no history).

## 7. External integrations & IPC/network surfaces
`window.electron.wordRules.save` IPC mirrors word lists to disk (`APP-1043`). No direct network calls originate from prompt helpers; transformed text flows directly into provider generation requests.

## 8. Security, privacy & trust boundaries
`wordRules.ts` and `promptModeration.ts` are **client-side creative filters**, NOT safety or compliance boundaries. Automated `localStorage` rules should never be conflated with provider-side policy or legal moderation. `wordRulesGate.ts:25-30` serializes interactive approval dialogs through a promise queue so concurrent shots do not clobber prompts.

## 9. Correctness bugs & broken paths
- **Meaning-inverting starter rows** (`src/services/wordRules.ts:27`): `STARTER_ROWS` silently rewrites `'injured child' -> 'resting child'` and `'desperate child' -> 'hopeful child'` (plus `'scared child' -> 'young child'`, `'abandoned child' -> 'young child'`), inverting dramatic meaning instead of flagging or softening neutrally. `wordRulesStore.ts:23-35` auto-enables `STARTER_ROWS` for VEO Studio models when no user list exists!
- **Empty-replacement rows abort unattended runs** (`src/services/wordRules.ts:28-29,51`; `src/services/wordRulesGate.ts:64`): `kidnapping`, `suicide`, `drugs`, `abuse`, `terrorist`, and `extremist` have `replace: ''`. `applyWordRules` leaves them untouched (`L51`) **yet still pushes them into `matches`** (`L50`). When `gatePrompt()` runs in `unattended` mode or without a registered review window, `L64` throws and **aborts the job** even though no replacement exists.
- **Whole-sentence deletion in `promptModeration.ts`** (`L46-77`): level-2 softening splits text on sentence punctuation (`L73`) and **drops entire sentences** matching `RISKY_RX` (`L74`), destroying plot beats, character blocking, and dialogue; falls back to deleting matched words outright (`L75`). Also appends hardcoded `'Cinematic, tasteful, no graphic detail.'` (`L76`) — breaking animated/illustrated/style-locked prompts!
- **Non-human character / reference edge cases**: verify `referencePromptRules.ts:25-35` regex boundaries against stylistic metaphors so human subjects are not misclassified as non-human or vice versa.

## 10. Performance, limits & resource management
`wordRules.ts:45-46` compiles a dynamic Unicode regex per `applyWordRules` call (up to 500 rows, `L75`), which is fast for single prompts but should be memoized by list revision for large batches. `promptStyle.ts` (504L) and `modelPromptGuides.ts` (361L) duplicate regex word lists (`CAMERA_WORDS`, `LIGHTING_WORDS`, `STYLE_WORDS`, `RX`).

## 11. Error handling, retries & observability
`wordRulesGate.ts:64` throws a generic `Error` for unattended word-rule hits rather than a typed error code distinguishable from transient failures or `NotSentError`. `promptModeration.ts` retries silently without exposing a diff preview of deleted sentences to the user.

## 12. Cost, billing & spend-guard implications
Mid-run abortion from empty-replacement `wordRules` wastes upstream prep work in queued batches. Blind sentence deletion in `promptModeration.ts` triggers wasted paid retries returning off-brief images/videos that users immediately regenerate.

## 13. Duplication, overlap & drift
- **104 prompt builders** scattered across repo vs `compilePrompt` having **1 caller** (`src/series/scenePrompt.ts`).
- **Dual model-prompt classification**: `src/utils/modelPromptGuides.ts` (361L: `PromptSectionKey`, `PROMPT_GUIDES`, `splitBrief`, regex word banks) overlaps heavily with `src/services/promptStyle.ts` (504L: `PromptFamily`, `PromptSlot`, `classifyChunk`, `splitPrompt`, `RX`).
- **Dual word-substitution engines**: `src/services/wordRules.ts` (`STARTER_ROWS` including `nude`/`lingerie`/`blood`/`corpse`/`torture`/`kill`) overlaps with `src/services/promptModeration.ts` (`SWAPS_LEVEL_1` + `RISKY_RX` covering the same terms separately).

## 14. Documentation & contract drift
`wordRules.ts:2` states "Nothing is changed without the person seeing it," which holds interactively via `wordRulesGate.ts`, yet `promptModeration.ts:61-77` automatically rewrites/deletes sentences on retry without showing a diff, and appends `'Cinematic, tasteful'` contradicting `styleLock.ts` non-photo rules.

## 15. Test coverage & verification gaps
Tests exist for individual helpers, but no end-to-end invariant test checks: (a) `promptModeration` preserves `styleLock` non-photo mediums, (b) empty-replacement `wordRules` rows behave predictably in unattended queues, (c) meaning-inverting substitutions are absent from `STARTER_ROWS`, and (d) `modelPromptGuides` and `promptStyle` agree on model families.

## 16. CI, build & release coverage
Covered only by unit tests in `pr-checks.yml`. No automated prompt-eval regression suite tracks output stability across prompt compiler changes (`F-112`).

## 17. Compatibility & migration risks
Removing or changing `STARTER_ROWS` affects only users who have NOT saved their own list (`wordRulesStore.ts:34`); existing saved `word_rules_v1` lists must stay intact (flag legacy meaning-inverting entries as advisory warnings rather than silently deleting user edits). Unifying `promptCompiler` must preserve existing shaped-prompt outputs behind diff tests.

## 18. Missing capabilities & industry gaps
Missing single `PromptCompiler` with Plain/Structured/Blueprint/Auteur/Hybrid modes, side-by-side diff preview before sending modified/moderated prompts, immutable prompt version history with seed/model/output linkage, and A/B quality eval (`F-112`).

## 19. Recommended target architecture
Merge `modelPromptGuides.ts` and `promptStyle.ts` into one declarative model-prompt profile table. Extend `promptCompiler.ts` into the sole pipeline stage (`raw brief -> slots -> styleLock -> referencePromptRules -> model format -> moderation/wordRules check -> diff -> compiled prompt + hash`). Merge `wordRules` + `promptModeration` into one rule engine separating **advisory provider hints**, **user-editable euphemisms**, and **hard safety blocks** (`F-111`).

## 20. Consolidation & decoupling plan
1. Immediately fix `wordRules.ts:27` (remove meaning-inverting starter pairs) and separate `replace: ''` advisory flags from hard-aborting unattended throws (`wordRulesGate.ts:64`).
2. Fix `promptModeration.ts:74-76` so level-2 never drops whole sentences silently and respects `styleLock` instead of injecting `'Cinematic, tasteful'`.
3. Unify `modelPromptGuides.ts` + `promptStyle.ts` regex classifiers and slot types.
4. Migrate ImageGen, VideoGen, Nodes, ProjectHub, ScriptFlow, and BulkQueue onto `compilePrompt()` one surface at a time (`F-110`).
5. Add immutable prompt revision store (`F-112`).

## 21. UX / operator / developer experience impact
Filmmakers keep dramatic intent (no "hopeful child" replacing "desperate child" and no deleted scene sentences), see exact inline diffs when softening is offered, and stop hitting opaque unattended batch aborts.

## 22. AI & agent integration opportunities
Once all 104 builders compile through `PromptCompiler` with structured slots and prompt version hashes, Continuity/Look agents can patch specific slots (e.g., lighting or wardrobe) without corrupting subject or style locks, and A/B evals can measure prompt edits objectively (`F-112`).

## 23. Concrete acceptance criteria
- `compilePrompt()` becomes the single entry point across ImageGen, VideoGen, Nodes, ProjectHub, ScriptFlow, and BulkQueue (with diff preview + mode selection).
- `modelPromptGuides.ts` & `promptStyle.ts` share one model-family & slot taxonomy.
- `wordRules.ts` removes meaning-inverting `STARTER_ROWS` (`injured child -> resting child`, `desperate child -> hopeful child`).
- Empty-replacement rows surface as explicit advisory warnings (or opt-in block) instead of silently aborting unattended runs unless flagged `block`.
- `promptModeration.ts` merged with `wordRules`; stops deleting whole sentences silently and honors `styleLock`.
- Prompt revision history persists prompt, compiled prompt, model, seed, refs, and output link (`F-112`).

## 24. Verification & proof plan
Add unit tests covering: `STARTER_ROWS` absence of meaning inversions, `gatePrompt` unattended behavior for `replace: ''` advisory vs `block` policy, `promptModeration` preserving non-photo `styleLock` and sentence count, `compilePrompt` golden fixtures across image/video model families, and diff parity during each workspace migration.

## 25. Dependencies, blockers & open owner questions
- Owner approval needed on revised `STARTER_ROWS` defaults (VEO Studio auto-default policy in `wordRulesStore.ts:23-35`).
- Owner decision on whether `replace: ''` terms should warn-and-pass vs block unattended runs by default.

## 26. Implementation priority
**P1** — fix `wordRules.ts` meaning-inverting rows + empty-replacement unattended abort + `promptModeration.ts` sentence deletion (`F-111`) first (small, high-impact fix), then unify `compilePrompt` + `modelPromptGuides`/`promptStyle` (`F-110`). **P2** for prompt version history & A/B eval (`F-112`).
