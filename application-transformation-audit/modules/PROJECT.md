# Module Audit: `PROJECT` — Project Hub 12-Phase Production Pipeline

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Fully implemented (`F-010`–`F-016`) / Partially implemented (`F-017`) · REFACTOR / IMPROVE / CENTRALIZE · P1–P2**

## 1. Current purpose
Flagship single-film production studio guiding creators end-to-end across Setup, Script, Worldbuilding, Concept/Characters, Director, Storyboard, Scene Wall, Filming, Review, Marketing/Publishing, and Team (`src/workspaces/ProjectHubWorkspace.tsx:1-6038`, `src/workspaces/project-hub/*`, `86` files).

## 2. Current architecture
- `ProjectHubWorkspace.tsx` (`6,038L`) receives 44+ drilled props via `renderProjectHub(teamMode)` (`App.tsx:9794-9900`) and composes extracted `*Phase.tsx` components plus hooks (`useConceptPhase.ts`, `1,885L`; `useShotImageGeneration.ts`, `1,112L`; `useShotVideoGeneration.ts`, `1,692L`; `useScriptBreakdown.ts`; `useMoodboard.ts`; `useDirectorPhase.ts`; `useTeamPhase.tsx`, `372L`; `useProjectExports.ts`).
- **4,158 lines of duplicated unused header imports** copied across 10 extracted `*Phase.tsx` files: `ConceptPhase` (`2,223L`, code at `L439`), `DirectorPhase` (`918L`, `L416`), `FilmingPhase` (`2,142L`, `L452`), `MarketingPhase` (`556L`, `L414`), `ReviewPhase` (`693L`, `L414`), `SceneWallPhase` (`527L`, `L420` — 80% imports), `ScriptPhase` (`1,483L`, `L422`), `StoryboardPhase` (`2,434L`, `L440`), `TeamPhase` (`986L`, `L419`), `WorldbuildingPhase` (`461L`, `L412` — 89% imports). `SetupPhase.tsx` (`669L`, `L43`) is clean.

## 3. Existing functionality
- **Setup (`SetupPhase.tsx`):** format, resolution, aspect ratio, pause rules, voice source.
- **Script (`ScriptPhase.tsx`, `1,483L`):** editing, revisions, AI generation, Script Doctor, breakdown, reference extraction, moodboard upload/PDF extraction.
- **Worldbuilding (`WorldbuildingPhase.tsx`, `461L`):** structured narrative lore/glossary (`src/data/worldbuildingTypes.ts`, `106L`) + AI lore suggestions (`L444`).
- **Concept (`ConceptPhase.tsx`, `2,223L` + `CharacterSheetModal.tsx`, `1,669L`):** cast/locations/props, turnarounds, outfits, age variants, garment matching, voice locks, approval locks.
- **Director (`DirectorPhase.tsx`, `918L` + `creativeDnaService.ts`, `315L`):** treatments, cinematography critiques, 4-level Creative DNA cascade.
- **Storyboard (`StoryboardPhase.tsx`, `2,434L`):** shot frames, inpainting, relighting, continuity review, camera/angle presets, burst frames.
- **Filming (`FilmingPhase.tsx`, `2,142L`):** video generation, frame chaining, motion-prompt fallback (`APP-1145`), rough cut handoff to `EDIT`.
- **Marketing/Publishing (`MarketingPhase.tsx`, `556L`), Review (`ReviewPhase.tsx`), Scene Wall (`SceneWallPhase.tsx`), Team (`TeamPhase.tsx`).**

## 4. Implementation status
- **Fully implemented** — `F-010` (*Project Hub 12-Phase Production Pipeline*, **REFACTOR**, **P1**).
- **Fully implemented** — `F-011` (*Script Phase*, **IMPROVE**, **P1**).
- **Fully implemented** — `F-012` (*Worldbuilding & Narrative Lore*, **IMPROVE**, **P2**).
- **Fully implemented** — `F-013` (*Concept, Characters & Turnarounds*, **CENTRALIZE**, **P1**).
- **Fully implemented** — `F-014` (*Storyboard & Continuity Review*, **IMPROVE**, **P1**).
- **Fully implemented** — `F-015` (*Filming & Frame Chaining*, **IMPROVE**, **P1**).
- **Fully implemented** — `F-016` (*Director Phase & Creative DNA*, **EXPAND**, **P2**).
- **Partially implemented** — `F-017` (*Marketing & Publishing Phases*, **MERGE**, **P2**).

## 5. User workflows
- New project → `Setup` → `Script` (or import ScriptGen package) → `Worldbuilding` → `Concept` (generate/approve refs & outfits) → `Director` → `Storyboard` (frames + continuity) → `Filming` (clips + rough cut) → `Review` → `Marketing`/`Publishing`.
- Re-open existing project → lands on `Script` (`App.tsx:3740`) or MCP-requested phase (`requestedPhase`).

## 6. Technical dependencies
- `geminiService`, `falAiService`, `replicateService`, `veoStudioImage`, `elevenLabsService`, `spendGuard`, `audioPolicy`, `burstFrame`, `shotIdentity`, `creativeDnaService`, `referenceApproval`, `modelCatalogs`, `mcp/liveCommands`.

## 7. Data dependencies
- `storyBible`, `references`, `shotPrompts`, `mediaItems`, `sceneWallState`, `projectSync`, `projectCollaboration`, `hubPrefs` (`localStorage` scoped by folder path), `project.json` v2 + `media/`.

## 8. Integration points
- Rendered by `App.tsx:9794-9900` for both `PROJECT` (`teamMode=false`, `L10031`) and `TEAM` (`teamMode=true`, `L10049`).
- Hands off to `EDIT` (rough cut replacement), `UPSCALE` (`sendPicturesToUpscale`), `SET_DESIGN`, `DISTRIBUTION`, `SERIES`, `SCRIPT_GEN_WIZARD`, and MCP (`project_`, `storyboard_`).

## 9. Existing limitations
- **Monolith + import bloat:** `ProjectHubWorkspace.tsx` is `6,038L` with 44+ props and `teamMode` branching (`L578, 584, 676, 864, 966, 5213-5242`); 10 `*Phase.tsx` files carry `4,158L` of copied unused imports.
- **Split-brain Moodboard (`F-011`, `CON-02`):** `ScriptPhase` (`useMoodboard.ts`) writes legacy `storyBible.moodboard`, whereas `MoodboardWorkspace` hides legacy entries once `categorizedMoodboard` is edited.
- **Hardcoded Gemini in Worldbuilding (`WorldbuildingPhase.tsx:444`):** calls `generateTextWithGemini3Pro` directly instead of `pipelineTextService`.
- **Hardcoded model chip list in Marketing (`MarketingPhase.tsx:469-504`):** embeds a 26-item literal model array instead of reading `modelCatalogs.ts` / `modelCapabilityRegistry.ts`.
- **Cancel gaps (`F-015`):** `FilmingPhase` stop leaves underlying HTTP generation requests running on providers without `providerFetch` `AbortSignal`.
- **Delayed-result binding (`I02`):** renumbering shots mid-generation can mismatch delayed frames/takes if shot IDs and expected revisions aren't checked.

## 10. Missing functionality
- Unified `PromptCompiler` & `WordRules` batch preflight before autonomous/multi-shot runs (`F-014`, `F-015`, `CON-07`).
- Full `Creative DNA` 4-level cascade consumption by `ImageGen`, `VideoGen`, `Nodes`, `ScriptGen`, and `Color` with warnings on unknown personas (`F-016`).
- Single shared `PublishPanel` embedded cleanly across `MarketingPhase` and `Distribution` (`F-017`).

## 11. UI/UX problems
- High cognitive load across 12 phases with dense toolbars/model chips at 1024px width.
- Concept/Storyboard/Filming duplicate model pickers, cost displays, and continuity badges with slightly different affordances.
- `teamMode` branch forces `Team` navigation through `ProjectHub` lifecycle code (`App.tsx:10049`).

## 12. Performance concerns
- `ProjectHubWorkspace.tsx` (`6,038L`) + 4,158 unused import lines slow TypeScript checking, Vite HMR, and initial lazy-chunk parse.
- Un-memoized callback props drilled from `App.tsx:9794-9900` re-render deep phase trees on unrelated shell state updates.
- Large inline base64 images inside `references`/`shotPrompts` inflate autosave payloads.

## 13. Security concerns
- Multiple phases dispatch directly into 24 provider files where only 7 use `providerFetch` and 4 redactors diverge (`CON-08`, `CON-10`).
- `MarketingPhase.tsx:540` checks `apiKeyReady` inline per model name instead of central gateway capability checks.

## 14. Reliability concerns
- Delayed shot/frame generation without expected-revision checks (`I02`) risks overwriting a newer approved take after reorder/renumber.
- `ScriptPhase` moodboard split-brain silently hides images added in `ScriptPhase` when `MoodboardWorkspace` is later edited (`CON-02`).
- `Stop` in filming does not abort billed remote calls when provider bypasses `AbortSignal`.

## 15. Architectural weaknesses
- `ProjectHubWorkspace.tsx` serves as a second God component beneath `App.tsx`, owning business logic, orchestration, MCP bindings, and all phase props.
- `src/services/` imports back into `ws-project-hub` (5 reverse-dependency refs per `03-CURRENT-ARCHITECTURE-AUDIT.md`), creating cycles.

## 16. Duplicate or overlapping functionality
- `ScriptPhase` overlaps `SCRIPT_GEN`, `SCRIPTFLOW`, `AUTEUR_SCRIPT_STUDIO`, and `MICRODRAMA` (`CON-11`).
- `ConceptPhase` supersedes `OUTFIT` (`CON-01`).
- `MarketingPhase` duplicates `modelCatalogs.ts` (`L469-504`) and overlaps `DISTRIBUTION` (`PublishPanel`).
- `WorldbuildingPhase` narrative lore conceptually neighbors 3D `WORLD_GEN` (needs clearer naming).

## 17. Opportunities for consolidation
- Strip `4,158L` of unused imports across 10 `*Phase.tsx` files (`PKG-14`).
- Decouple `TeamPhase` out of `ProjectHub` (`CON-14`, `F-026`) and remove `teamMode` dead branch.
- Unify `storyBible.moodboard` → `ensureCategorizedMoodboard()` (`CON-02`, `PKG-05`).
- Centralize `Character Identity System` (`F-013`) and `PromptCompiler` (`CON-07`) across studio workspaces.

## 18. Opportunities for AI automation
- Pre-filming continuity & word-rule preflight agent flagging missing refs, outfit drift, lighting clashes, and unapproved triggers in one batch report.
- `Creative DNA` director assistant propagating approved visual/tone rules automatically across Storyboard, Filming, ImageGen, VideoGen, and Color.

## 19. Opportunities for professional improvement
- Surface `ShotManager` archive/notes directly inside `StoryboardPhase` (`F-014`).
- Show real abort/cancel status (`Aborted locally` vs `Cancelled remotely`) on filming jobs.
- Bind `shotIdentity` hashes to `visualStyle`, `aspectRatio`, and world look so stale frames show exact invalidation reason (`F-014`).

## 20. Proposed future architecture
Thin `ProjectHubShell` (phase router + shared status bar) reading typed `ProjectContext` (`PKG-20`) with zero `teamMode` branch and zero 44-prop drilling; independent domain stores/services (`IdentitySystem`, `UnifiedMoodboard`, `PromptCompiler`, `ProviderGateway`, `AbortBus`, `JobQueue`) powering clean, import-minimal phase views.

## 21. Recommended new features
- Batch word-rule & continuity preflight sheet before autonomous/storyboard/filming batches.
- Shot revision compare strip (take lineage + staleness diff) inside `Storyboard`/`Filming`.
- Explicit `Import/Push` bridge with `AuteurScriptStudio` and `ScriptGen`.

## 22. Detailed implementation requirements
- **`PKG-14` (`F-010`):** Strip the 4,158 unused header import lines from the 10 `*Phase.tsx` files; remove `teamMode` branch after decoupling `TeamWorkspace`; replace 44-prop drilling incrementally with `ProjectContext`.
- **`PKG-05` (`F-011`, `CON-02`):** Migrate `ScriptPhase`/`useMoodboard.ts` to `ensureCategorizedMoodboard()` preserving legacy entries read-only until v3.
- **`F-012`:** Switch `WorldbuildingPhase.tsx:444` to `pipelineTextService` and clarify label (`Narrative Lore / Worldbuilding`).
- **`F-013`:** Extract canonical `CharacterIdentityService` (sheets, outfits, age variants, voice locks, likeness consent).
- **`F-014`/`F-015`/`I02`:** Bind delayed frame/clip callbacks to stable `shotId` + `inputRevision`; route filming HTTP through `providerFetch` `AbortSignal`; add batch word-rule preflight.
- **`F-016`/`F-017`:** Warn on unknown Creative DNA personas; replace `MarketingPhase.tsx:469-504` hardcoded array with `modelCatalogs.ts`; embed single shared `PublishPanel`.

## 23. Migration and compatibility considerations
- Keep `project.json` v2 field compatibility and `src/scriptgen/fieldGuide.ts` / `fieldRoundtrip.test.ts` sync rules whenever adding/changing saved fields.
- Idempotently migrate `storyBible.moodboard[]` using `legacy-mb-<id>` prefix.

## 24. Testing requirements
- Regression: `fieldRoundtrip.test.ts`, `storyboardBatchGuards.test.ts`, `filmingControls.test.ts`, `pipelinePagesControls.test.ts`, `setupPhase.test.ts`.
- New tests: `I02` delayed frame survives renumbering without replacing newer approved take; `CON-02` moodboard edit preserves ScriptPhase uploads; `WorldbuildingPhase` routes through non-Gemini `pipelineTextService`; `MarketingPhase` chip list derives from `modelCatalogs.ts`.

## 25. Acceptance criteria
- ~4,158 unused import lines stripped; dead `!teamMode` branch removed; phases consume typed context instead of 44 props.
- `ScriptPhase` uses `ensureCategorizedMoodboard()`; `WorldbuildingPhase` uses `pipelineTextService`; `MarketingPhase` reads `modelCatalogs.ts`.
- Delayed frames/clips survive renumbering by `shotId` + revision check; Stop aborts `providerFetch` requests.
- `Creative DNA` cascades consistently with warnings on unknown personas.

## 26. Implementation priority
- **P1 (Effort: L–XL)** for `F-010`, `F-011`, `F-013`, `F-014`, `F-015` (`PKG-05`, `PKG-14`, `I02`); **P2 (Effort: S–M)** for `F-012`, `F-016`, `F-017`.
