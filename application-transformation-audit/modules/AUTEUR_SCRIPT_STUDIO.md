# AUTEUR_SCRIPT_STUDIO — Auteur Script Grammar Studio & Co-Writer

<!-- Partially implemented (F-032) | EXPAND | P1 | Unified Script Platform | Disconnected project script/shots (`void`) vs Series `savedDocuments` bridge -->

## 1. Current purpose
A text-first screenwriting studio for the plain-text “Auteur Script” bracket grammar (macro-states, inline camera/dialogue/foley/music tags), offering Live editing, Graph, Timeline, Source, Export recipes, Eval grid (clip verification), Branches, version history, library documents, and card-based AI/agent co-writing.

## 2. Entry points and ownership
- **Sidebar route**: `AUTEUR_SCRIPT_STUDIO` in `src/App.tsx:10517-10524`, passing `state={auteurScriptState}`, `onChange={setAuteurScriptState}`, `shotPrompts={shotPrompts}`, and `storyBibleScript={storyBible.script}`.
- **Series bridge**: `src/App.tsx:9935-9947` exposes `auteur: { exists, save, open }` to Series Blueprint (“Open in Auteur Script Studio”), writing into `auteurScriptState` via `saveIntoLibrary` and `selectLibraryScript` (which persists `savedDocuments` inside `auteurScriptState`).
- **Owner**: `src/workspaces/AuteurScriptStudioWorkspace.tsx` + `src/auteurScript/`.

## 3. Core workflows and user journeys
- Edit one canonical `scriptText` via `LiveView` (round-trip line edits, 200-step undo/redo) or `Source` (`monoTextarea`, find/replace, format, jump-to-line lint & 5-lens audit).
- Inspect structure via `GraphView` (macro-state chain + camera slots) and `TimelineView` (color-coded segments).
- Propose AI/agent edits as reviewable change cards (`askChanges`, `askDraft`, `proposeText`) that mutate `scriptText` only after explicit accept (`useAuteurStudio.ts:96-144`).
- Run custom export recipes (with optional AI rewrite) (`ExportView`), verify filmed clips against script beats (`EvalView` + `checkClip`), manage branches (`BranchPanel`), snapshots (`versionHistory.ts`), and saved scripts (`scriptLibrary.ts`).

## 4. Source files and code footprint
- `src/workspaces/AuteurScriptStudioWorkspace.tsx` (588 L) — shell, Graph, Timeline, Source, Library/History modals.
- `src/auteurScript/ui/useAuteurStudio.ts` (223 L) — state orchestration, undo/redo, AI/video/branch/recipe actions.
- `src/auteurScript/ui/{BranchPanel,ChangeCards,EvalView,ExportView,LiveView,parts,useAuteurAgent}.ts(x)` (705 L combined).
- Pure core (`src/auteurScript/*.ts`): `grammarParser.ts` (181 L), `liveEdit.ts` (256 L), `linter.ts` (166 L), `audit.ts` (178 L), `aiCoWriter.ts` (151 L), `changeCards.ts` (130 L), `customRecipes.ts` (147 L), `exportRecipes.ts` (98 L), `evalGrid.ts` (96 L), `branches.ts` (56 L), `scriptLibrary.ts` (73 L), `versionHistory.ts` (108 L), `types.ts` (158 L).

## 5. State, persistence, and storage model
- Persisted inside `project.json` as `auteurScript` (`src/App.tsx:1093,3611,3707,4145`; `src/services/projectService.ts:17,80,186,221,1629,1892`).
- Undo/redo stacks (`UNDO_STEPS = 200`, `useAuteurStudio.ts:23,49-54`) live in React refs and reset whenever `scriptText` changes externally (Source blur, branch switch, Library load).
- Loaded reference video (`StudioVideo`) lives in volatile memory (`own: true` revokes object URL on unmount/replace, `L165-169`).

## 6. Data contracts and schemas
- `AuteurScriptState` (`src/auteurScript/types.ts`): `scriptText`, `proposal` (change cards), `branches`, `snapshots`, `evalRuns`, saved library docs (`savedDocuments` via `scriptLibrary.ts`).
- Note the **explicit disconnect**: `AuteurScriptStudioWorkspace.tsx:508-509` discards both incoming project props:
  ```ts
  void shotPrompts;
  void storyBibleScript;
  ```
- **Contrasting active bridge**: `App.tsx:9935-9947` actively connects Series Blueprint into Auteur's `savedDocuments` library (`libraryEntryNamed`, `saveIntoLibrary`, `selectLibraryScript`) and switches workspace to `'AUTEUR_SCRIPT_STUDIO'`.

## 7. Cross-module dependencies and integrations
- `useAuteurStudio.ts:6` imports `askStructuredJson` and `askVideoJson` directly from `../../services/geminiService` (not `scriptWriterAsk`), while reading `getResolvedPipelineTextSelection()` (`L26`) only to decide whether to run `spendGuard`!
- `checkClip` (`useAuteurStudio.ts:178-193`) uses `planAnalysisRoute('deep', readAnalysisRouteState(), model)` (`analysisRouting.ts`).
- `useAuteurAgent` exposes studio actions to MCP agents (`proposeText` enforces change-card approval).
- `useDialogFocus` handles modal focus inside Library/History dialogs.

## 8. AI, prompt, and model usage
- Text actions: `askChanges` (patch proposal with optional one-round clarifying questions), `askDraft`, `reviewScriptIssues` (Source suggestions), `rewritePieces` (export recipe rewrite).
- Video action: `checkClip` sends video URL (at 2 fps for ≤ 60 s, 1 fps otherwise) to `askVideoJson` (`useAuteurStudio.ts:189`).
- **Routing mismatch**: `askText` (`useAuteurStudio.ts:25-32`) checks `providerId === 'gemini-api'` for `spendGuard` but *unconditionally* calls `geminiService.askStructuredJson`.

## 9. IPC, Electron, and external boundaries
- Remote clip URL validation (`loadVideoUrl`, `useAuteurStudio.ts:171-176`) properly restricts protocols to `https:`/`http:` (`/^https?:$/.test(parsed.protocol)`).
- Local clip playback uses `URL.createObjectURL` and revokes cleanly.

## 10. Feature registry alignment
- **`F-032`** (*Auteur Script Grammar Studio & Co-Writer*): `Partially implemented / EXPAND / P1`. Evidence: `AuteurScriptStudioWorkspace.tsx:267,377,508-509`, `App.tsx:9935-9945`, `useAuteurStudio.ts:29-33,183`.

## 11. Current implementation status
- **Partially implemented** — grammar engine, Live editing, change cards, branches, and Series `savedDocuments` bridge are real and well-tested; however, the main Project script/storyboard integration is intentionally stubbed out with `void shotPrompts; void storyBibleScript;`.

## 12. Verified strengths and reusable assets
- Single-source `scriptText` invariant with pure, unit-tested round-trip `liveEdit.ts`, `grammarParser.ts`, `linter.ts`, and 5-lens `audit.ts`.
- AI and agent edits NEVER silently overwrite the script: every proposal flows through reviewable `changeCards.ts` with an automatic pre-accept safety snapshot (`useAuteurStudio.ts:138`).
- Clean Series Blueprint → Auteur library bridge (`App.tsx:9935-9947`) preserves existing scripts via `libraryEntryNamed`.
- Proper `https:`/`http:` validation on `loadVideoUrl` and blob revocation on unmount.

## 13. Bugs, broken paths, and silent failures
- **Disconnected from Project script & shots (`AuteurScriptStudioWorkspace.tsx:508-509`)**: `void shotPrompts; void storyBibleScript;` means users cannot import the project screenplay into Auteur or push Auteur scenes/camera tags to Storyboard/Shots, even though `App.tsx:10521-10522` passes both props in! (Contrast with `App.tsx:9935-9947`, which *does* connect Series into Auteur's `savedDocuments` library.)
- **Pre-response `recordSpend`**: `useAuteurStudio.ts:29` (`askText`) and `:188` (`checkClip`) call `recordSpend({ provider: 'gemini' })` *before* `askStructuredJson` / `askVideoJson` resolves, permanently deducting budget even when the API call fails or is aborted.
- **Hardcoded `geminiService` call in `askText`**: `useAuteurStudio.ts:6,31` bypasses `scriptWriterAsk` / `pipelineTextService`, skipping `spendGuard` when another provider is selected while still calling Gemini!
- **Undo cleared on external edits**: switching tab to Source and blurring clears the 200-step Live undo stack (`useAuteurStudio.ts:52-54`).

## 14. Security, privacy, and URL/input validation
- `loadVideoUrl` properly enforces `http:`/`https:`.
- Agent `proposeText` refuses empty replacements and requires user acceptance via change cards.
- Check `Source` / `ExportView` file downloads and `reviewScriptIssues` prompt escaping for untrusted script content.

## 15. Cost, spend-guard, and quota exposure
- `checkSpend` / `recordSpend` only check `provider: 'gemini'` without model-specific cost units or post-response reconciliation (`useAuteurStudio.ts:27-30,186-188`).
- `askText` + `checkClip` lack `PriceLine` previews and `AbortSignal` cancellation.

## 16. Performance, memory, and scalability issues
- `lintAuteurScript` and `auditAuteurScript` re-run synchronously in `useMemo` on `safeState.scriptText` (`AuteurScriptStudioWorkspace.tsx:523-524`).
- Storing `snapshots`, `branches`, and `evalRuns` inside a single `auteurScriptState` JSON blob can bloat `project.json` on heavily branched scripts.

## 17. Duplication and architectural overlap
- Third competing script/screenplay editor alongside Script Generator Wizard (`SCRIPT_GEN_WIZARD`) and Quick ScriptFlow (`SCRIPTFLOW`).
- Duplicate video-model evaluation flow (`EvalView` + `checkClip`) alongside Script Cue Timeline’s `MatchReportPanel.tsx` (`check`).

## 18. Missing capabilities and UX/accessibility gaps
- No “Import from Story Bible script” or “Push macro-states to Storyboard shots” actions despite receiving both props.
- No link back from Auteur to its originating Series Blueprint episode when opened via `App.tsx:9943-9946`.
- `GraphView` and `TimelineView` lack click-to-jump back into Live/Source line editing.

## 19. Testing and verification coverage
- Strong pure-logic test suite in `src/auteurScript/*.test.ts` (9 test files covering grammar, liveEdit, linter, audit, changeCards, aiCoWriter, versionHistory, scriptLibrary, export/eval recipes).
- Missing integration test verifying `App.tsx` Series→Auteur bridge (`savedDocuments`), `projectService.ts` roundtrip persistence, and post-response spend reconciliation.

## 20. Target-state design and ownership
- Position Auteur as the precision grammar/branching/co-writing view over the shared **`ProjectScriptDocument`** (`CON-11`), keeping the Series `savedDocuments` bridge intact.
- Replace `void shotPrompts; void storyBibleScript;` with explicit opt-in **Pull from Story Bible** / **Push to Storyboard** actions routed through change cards or diff preview.
- Route `askText` through `scriptWriterAsk` / unified AI Gateway (`CON-08`) and reconcile spend only on success (or reserve → settle).

## 21. Consolidation and integration actions
- **`CON-11`**: unify Script Generator, ScriptFlow, and Auteur behind shared script/shot sync adapters.
- **`CON-08`**: move `askText` and `checkClip` onto the unified provider gateway with `AbortSignal` and accurate spend tracking.
- Consider sharing the video-vs-script evaluation runner between Auteur `EvalView` and `SCRIPT_CUE_TIMELINE` `MatchReportPanel`.

## 22. Migration and backward compatibility
- Preserve existing `AuteurScriptState` grammar, `savedDocuments`, `branches`, and `snapshots`.
- Never auto-overwrite `storyBible.script` or `shotPrompts`; keep bidirectional sync explicit and reversible.

## 23. Open questions and owner decisions
- Should `AuteurScriptState` store `savedDocuments` globally (like Series) or strictly per-project?
- Should Series Blueprint maintain a live episode backlink ID inside `savedDocuments` entries?

## 24. Risks and edge cases
- Opening a second project that lacks a Series link while editing a Series script could overwrite or strand edits if `savedDocuments` is project-scoped.
- Accepting a change card after a failed `checkClip` still works, but `recordSpend` already consumed daily budget quota.

## 25. Acceptance criteria and proof required
- `AuteurScriptStudioWorkspace` implements explicit Story Bible pull & Storyboard push (removing `void shotPrompts; void storyBibleScript;`) while keeping Series `savedDocuments` bridge working.
- Unit test verifies failed `askText` / `checkClip` calls do not permanently consume spend quota and non-Gemini text selections route through `scriptWriterAsk`.

## 26. Implementation priority
- **P1** — aligns with `F-032` (`EXPAND`) and **`CON-11`**. Fix `askText` routing + pre-response `recordSpend` first, then wire Story Bible / Storyboard sync.
