# SCRIPT_GEN_WIZARD — Script Generator Wizard (Steps 0–7)

<!-- Fully implemented (F-029) / Partially implemented (F-031) | IMPROVE | P1 | Script Generator Platform | End-to-end 7-step authoring, RunAllPanel, Research, Import & fieldRoundtrip -->

## 1. Current purpose
Guides users step-by-step through creating an approved, checked, import-ready film package: Step 0 Setup, Step 1 Brief, Step 2 Research, Step 3 Production Bible, Step 4 Script + Shots, Step 5 Package Check, Step 6 Optional Extras, and Step 7 Import into the open or a new Project.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_GEN_WIZARD` in `src/App.tsx:10459-10493`, wiring `project` (`pickFolder`, `createNew`, `name`, `folder`, `state`, `applySetup`, `apply`) and `onOpenProject(area)`.
- **Active run**: `useCurrentRunId()` (`currentRun.ts`).
- **Owner**: Script Generator module (`src/workspaces/script-generator/WizardWorkspace.tsx` + step components).

## 3. Core workflows and user journeys
- Sequential gating (`WizardWorkspace.tsx:266-278`): each step unlocks only after approving the previous step; Steps 6 and 7 both unlock after Step 5 (`approved.includes(5)`).
- **`RunAllPanel`** (`RunAllPanel.tsx:19-86`): when `approvalMode === 'run-all'`, drives `runAll` across Steps 1–6 via `askStructuredJson`, auto-repairing refusals (`repairRefusal`, `L40`), tidying checks (`tidyCheck`, `L41`), and stopping at full-research source ticks, unrepairable refusals, failures, Stop, or Step 7.
- **`ResearchStep`** (`ResearchStep.tsx:1-437`): AI draft, live Brave Search (`searchBrave`, `L92-104`), import saved sources/notes from the open project's Research page (`offerFromProject` / `importFromProject`, `L114-121`), source-opened verification checkboxes, skip option for fiction.
- **`ImportStep`** (`ImportStep.tsx:1-181`): previews merge vs new-project creation, applies `applyImport` (`L72-76`), writes setup prefs (`applySetup`, `L74`), records `projectImport`, and links to `script` / `storyboard` / `publishing`.

## 4. Source files and code footprint
- `src/workspaces/script-generator/WizardWorkspace.tsx` (342 L) — step shell, Step 0/1 form, autosave/flush.
- `src/workspaces/script-generator/RunAllPanel.tsx` (86 L) — autonomous Steps 1–6 driver.
- `src/workspaces/script-generator/ResearchStep.tsx` (437 L) — web search + project research import.
- `src/workspaces/script-generator/ImportStep.tsx` (181 L) — merge/create-new import UI.
- Other step UIs: `BibleStep.tsx` (323 L), `ScriptStep.tsx` (208 L), `ShotsStep.tsx` (350 L), `CheckStep.tsx` (140 L), `ExtrasStep.tsx` (215 L), `AgentRouteNotice.tsx` (38 L), `useFilmFolder.ts` (48 L).
- Core contracts & tests: `src/scriptgen/fieldGuide.ts` (178 L), `src/scriptgen/fieldRoundtrip.test.ts` (68 L), `src/scriptgen/fieldFiles.test.ts` (40 L), `src/scriptgen/runAll.ts`, `src/scriptgen/agentRoute.ts` (297 L).

## 5. State, persistence, and storage model
- Holds local `draft` + refs (`latest`, `pending`, `timer`) (`WizardWorkspace.tsx:68-97`), debouncing writes to `getScriptGenStore().runs.put` by 500 ms (`L96`); `immediate = true` flushes synchronously on approve/AI/back/unmount.
- `applyRunChange` functional updater prevents slow AI responses from clobbering concurrent edits (`GEN-087` pattern).
- `useFilmFolder` attaches/maintains `run.folder` on desktop.

## 6. Data contracts and schemas
- **`fieldGuide.ts`** (`L1-178`): exhaustive `Record<keyof AppType, Entry>` tables covering 12 types (`SHOT_GUIDE`, `REFERENCE_GUIDE`, `STORY_GUIDE`, `WORLD_GUIDE`, `MAP_REGION_GUIDE`, `FACTION_GUIDE`, `WORLD_PLACE_GUIDE`, `GLOSSARY_GUIDE`, `CUSTOM_LOOK_GUIDE`, `OUTFIT_GUIDE`, `GARMENT_GUIDE`, `AGE_VARIANT_GUIDE`). Every key must be `written`, `planned`, or `skipped` (`media` / `runtime` / `set-in-app` / `app-level` / `legacy`), enforced by `tsc`.
- **`fieldRoundtrip.test.ts`** (`L1-68`): runs `cartoonFixture.ts` + `sampleFilms.ts` (commercial, documentary) through `packageOf` → `checkProject` → `parseProjectPackage` → `applyProjectPackage` and fails if any `written` field is dropped (save for shrinking `KNOWN_GAPS` at `L16-23`).

## 7. Cross-module dependencies and integrations
- Consumes `projectPackage.ts` (`parseProjectPackage` / `applyProjectPackage`), `pipelineTextService.ts`, `scriptWriterAsk.ts`, `braveSearchService.ts`, `appDialogs.ts`.
- `App.tsx:10465-10491` bridges `handleCreateNewProject` (`createNew`), `setupPrefsPatchFromPackage` (`applySetup`), and `requestSaveSoon` (`apply`).
- Supports MCP agent interception via `useAgentRoute` (`WizardWorkspace.tsx:99`, `ResearchStep.tsx:55`).

## 8. AI, prompt, and model usage
- Step 1 (`askAi`, `WizardWorkspace.tsx:133-155`), `RunAllPanel` (`L35`), and `ResearchStep` (`L77`) route through `src/services/scriptWriterAsk.ts` (`askStructuredJson`).
- `RunAllPanel` disables itself cleanly when `routeFor(library.settings) === 'mcp'` (`RunAllPanel.tsx:27-28`).
- `backupBeforeRedo` (`WizardWorkspace.tsx:138-143`) clones the run before destructive `redo` brief rewrite.

## 9. IPC, Electron, and external boundaries
- Desktop-only features: `pickFolder` / `createNew` in `ImportStep` (`App.tsx:10465-10469`) and `useFilmFolder`.
- `ResearchStep` invokes `searchBrave` (outbound HTTPS API) and opens source links (`L183,283`).
- Package text downloads (`1_Brief.md`, `2_Research.md`) use `Blob` + `URL.createObjectURL`.

## 10. Feature registry alignment
- **`F-029`** (*Script Generator Runs, Wizard & Library*): `Fully implemented / IMPROVE / P1`.
- **`F-031`** (*Script Generator Kit & TS/Python Parity Checker*): `Partially implemented / IMPROVE / P1` (shares `fieldGuide.ts` contract).

## 11. Current implementation status
- **Fully implemented** (most mature authoring pipeline in the repository), with targeted improvements needed around URL checks, step-import receipts, `KNOWN_GAPS`, and inline cost visibility.

## 12. Verified strengths and reusable assets
- Type-checked `fieldGuide.ts` + `fieldRoundtrip.test.ts` + `fieldFiles.test.ts` form an industry-grade schema-drift guard across `types.ts`, package writer, checker, and importer.
- `latest` ref + functional `RunChange` prevents lost-update races during long AI calls.
- `RunAllPanel` has explicit Stop ref (`stopped.current`), auto-repair pass, and hard stops before human-verified research and Step 7 project import.
- `ImportStep` previews overwrites, guards populated open projects with `confirmAction`, and supports safe `createNew` (saving the open project first).

## 13. Bugs, broken paths, and silent failures
- **Unvalidated URLs in `ResearchStep`**: `ResearchStep.tsx:183` and `:283` render `<a href={hit.url}>` and `<a href={source.url}>` directly without an `http:`/`https:` scheme check (unlike `offerFromProject`, which checks usable links).
- **Silent `applySetup` catch**: `ImportStep.tsx:74` swallows setup-transfer errors (`catch { /* the import is done; Setup keeps what it had */ }`) with no warning.
- **`RunAllPanel` `result` lacks cancellation mid-request**: pressing Stop (`RunAllPanel.tsx:66`) sets `stopped.current = true` and waits for the active step's LLM call to finish; no `AbortSignal` reaches `askStructuredJson`.
- **Remaining `fieldRoundtrip.test.ts` `KNOWN_GAPS`** (`L16-23`): `story.styleReferences` (`GEN-054`), `story.directorPersonaPresets`, `story.publishDetails`, `story.extraDocuments`, and 8 `world.*` list fields are not yet exercised by the 3 sample fixtures.
- **`ImportStep` `commit` nuance**: `reopenImport(run)` (`L92`) uses snapshot `run` rather than a functional updater (minor race if run mutates).

## 14. Security, privacy, and URL/input validation
- `ResearchStep.tsx:183,283` should enforce `https:`/`http:` URL checks before rendering `href`.
- `ResearchStep.tsx:194` strips HTML tags in snippets with `.replace(/<[^>]+>/g, '')` (safe inside React text nodes, though fragile for formatting).

## 15. Cost, spend-guard, and quota exposure
- `RunAllPanel` executes multiple sequential LLM calls (Steps 1–6 + optional `repairRefusal`) with no upfront multi-step cost estimate or run-level token cap.
- `askAi('redo')` can trigger full brief regeneration; protected only by `confirmAction` + optional backup copy.

## 16. Performance, memory, and scalability issues
- `WizardWorkspace` memoizes `briefIssues` and `briefToText` cleanly, but loads full `useLibrary()` (all runs + all library items) even though it edits one run.
- Autosave debounce (`500 ms`) serializes the entire `Run` object on every keystroke pause.

## 17. Duplication and architectural overlap
- Step 7 overlaps in concept with `ScriptFlow.sendToStoryboard` (`CON-11`), though Wizard is strictly richer (full bible, world, outfits, cues, check).
- `ResearchStep` Brave search duplicates `ProjectResearchPanel` search UI.

## 18. Missing capabilities and UX/accessibility gaps
- No mid-flight `AbortController` cancel button on `RunAllPanel` or individual AI steps.
- No per-step undo/redo history (only `backupBeforeRedo` full-run copy on Step 1 redo).
- `ImportStep` does not persist a durable project path/ID receipt (only `projectName`).

## 19. Testing and verification coverage
- Strong automated coverage: `fieldRoundtrip.test.ts`, `fieldFiles.test.ts`, `brief.test.ts`, `briefAi.test.ts`, `bible.test.ts`, `bibleCompleteness.test.ts`, `importers.test.ts`, `importTarget.test.ts`, `runAll` tests.
- Missing: end-to-end UI check for `createNew` + `applySetup` error surfacing + `RunAllPanel` cancellation.

## 20. Target-state design and ownership
- Keep Wizard as the canonical structured script-package pipeline.
- Close remaining `KNOWN_GAPS` in `fieldRoundtrip.test.ts` (world lists, extras documents, persona stacks).
- Wire `AbortSignal` and `PriceLine` / run budget bounds into `RunAllPanel` and step AI buttons.

## 21. Consolidation and integration actions
- Centralize URL validation helper (`safeHttpUrl`) and Brave search service wrapper with `SCRIPT_GEN_TOPICS` and `NOTEBOOKLM`.
- Anchor **`CON-11`** unified `ProjectScriptDocument` export/import on `projectPackage.ts`.

## 22. Migration and backward compatibility
- Preserve 7-step approval array schema (`run.approved`), `packageOf()` Markdown contract, and `applyProjectPackage` merge semantics (matching shots/refs by number/name so existing media is preserved).

## 23. Open questions and owner decisions
- Should `RunAllPanel` require a single upfront spend confirmation when using paid APIs?
- Should `story.styleReferences` remain reference-only (`GEN-054`) or map to image slots?

## 24. Risks and edge cases
- Closing the window before the 500 ms debounce timer fires relies on React unmount cleanup (`WizardWorkspace.tsx:86`), which does not reliably await async IDB writes on abrupt Electron quit.
- `createNew` succeeds then `applyImport` throws → user lands in a new empty project.

## 25. Acceptance criteria and proof required
- `npx tsc -p tsconfig.build.json --noEmit` and `src/scriptgen/fieldRoundtrip.test.ts` pass with `KNOWN_GAPS` reduced.
- `ResearchStep` rejects non-HTTP URLs; `ImportStep` surfaces `applySetup` failures as warnings; `RunAllPanel` aborts in-flight requests cleanly.

## 26. Implementation priority
- **P1** — aligns with `F-029` / `F-031`. High-value hardening: `safeHttpUrl` in `ResearchStep`, `AbortSignal` + cost preview in `RunAllPanel`, durable receipt in `ImportStep`, and shrinking `KNOWN_GAPS`.
