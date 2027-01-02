# Domain C: Script, Story, Previs, Genre (audit 2026-12-04)

Repo: /home/user/ai-video-production-editor, v3.2.208, branch claude/gifted-edison-347a1m. Upstream reference: /home/user/ludwigkienle/ai-video-production-editor (v3.4.0). Read-only audit; the only files written are this report and data/findings_C.json.

## 0. Method, evidence levels and honest limits

- Ground truth read first: tracker/SCRIPT_GENERATOR.md (45 rows GEN-001..GEN-045), grep of tracker/APP.md (301 lines), docs/CAPABILITY_MAP.md (95 lines), docs/SCRIPT_FORMAT_RULES.md (160 lines, first 50 read), qa-reports/script-generator-real-run-2026-12-04.md (60 lines, read), then source.
- Origin method: our repo is a shallow clone (`git rev-parse --is-shallow-repository` = true, 231 commits, merge-base a368af4 is NOT resolvable: `git ls-tree a368af4` fails). So `git log --diff-filter=A` against the merge-base was impossible. Origin was decided by presence/absence and diff against the upstream v3.4.0 tree. Anything absent from upstream v3.4.0 is labelled CUSTOM_ADDED (it could in theory have been added upstream and later removed, which I did not see evidence of). Differences in shared files were sampled (see 9).
- Tests: I RAN 56 scriptgen test files plus projectPackage, scriptImport, scriptFlow, src/data, shotdesigner, setdesign, scene, reel, explainer, promo tests with `node --test --test-concurrency=1` (node 22.23.5, node_modules present): tests 989, pass 980, fail 0, cancelled 0 (the other 9 were not classified by my grep). That is E4 for what those files cover; it is NOT E5. No Electron launch, no AI provider call.
- I did not read all of ProjectHubWorkspace.tsx (22,815 lines in ours vs 21,143 upstream), MoodboardWorkspace.tsx (1,288), SetDesignWorkspace.tsx (3,270), SceneMapWorkspace.tsx (867) or the 4,438 lines of src/workspaces/script-generator/*.tsx in full. See section 11.

## 1. Executive summary (verdict per area)

| Area | Verdict | Status | Evidence |
|---|---|---|---|
| Script Generator pipeline (7 steps) | Rich, tested, linear approval gate pipeline. NOT a dependency graph. | IMPLEMENTED (VERIFIED for ~75-shot film by the owner's own QA, E1+E4) | E3/E4 |
| Surgical updates after a script edit | Missing. Moving/adding/removing a scene does not re-key written shot drafts (confirmed defect). | BROKEN (data misalignment) | E2 |
| Scale to hundreds/thousands of scenes | Untested above 75 shots. One request per chapter for shots with no continuation; Scene Wall caps at 2000 scenes; no virtualized lists. | LIMITED | E2 |
| User-defined durations | One global secondsPerShot; no per-shot clip duration; ProductionFormat.shotDuration is dead data. | LIMITED / DISCONNECTED | E2 |
| Genre / niche intelligence | 26 niches (topic domains) in the Script Generator, 13 production formats, 14 genre-chip families, 9 camera-starter genres, 13 camera-feel families: all SUGGESTIONS or prompt text, none enforced by the checker. | PARTIAL | E3 |
| Cultural accuracy (devotional) | Strong prompt-level rules plus human source-ticking; no automated enforcement of "no orbit on a deity", disclaimers, DV- iconography locks. | PARTIAL | E2 |
| Story Bible / world / lore | Deep and wired into prompts; generator writes almost every field (fieldGuide.ts has 0 `planned` entries). | VERIFIED_COMPLETE for data path (E3+E4); structure (beats) does not survive import | E3 |
| Storyboard / Scene Wall / Scene Map / Set Design | Present, mostly UPSTREAM_INHERITED with custom English localisation and Scene Wall enhancements. 2D camera plan <-> 3D set <-> storyboard sync exists. | IMPLEMENTED_UNTESTED live (unit tests exist) | E3 |
| Upstream "3D Previs" (commit 096000a) | We have NO equivalent: no script-to-3D auto-blocking, no mannequins, no animatic WebM, no Mixamo retarget, no previs MCP tools. | MISSING (UPSTREAM_NEW) | E2 |
| Reel / Explainer / Promo | Real, shipped, tested, standalone (no StoryBible link, no MCP tools). | IMPLEMENTED (E4) | E3/E4 |
| Microdrama | Mostly hardcoded template text; the "AI script draft" makes no model call. | MOCK (upstream-inherited) | E2 |
| Avatar | Real provider integration (generateAvatarVideo, ElevenLabs). | IMPLEMENTED_UNTESTED | E2 |

Top risks (P1): (1) shot drafts keyed by scene index drift when the script is edited (C-001); (2) re-import keeps old images when a shot prompt changed (C-005); (3) niche rules are never enforced by the checker (C-009, C-010); (4) scale limits: shots have no chunking, no perf evidence above 75 shots (C-003, C-004, C-022); (5) the Python checker and generator workflow live outside the repo (C-019). No P0 (data loss/security) found in this domain.

## 2. Script Generator architecture (what exists)

Origin for every file below: CUSTOM_ADDED (absent from upstream v3.4.0: no `src/scriptgen`, no `src/workspaces/script-generator`, no `src/services/projectPackage.ts`).

Size: src/scriptgen = 102 entries, 13,702 lines of .ts at top level (wc total), 56 test files; src/workspaces/script-generator = 4,438 lines of tsx (28 components); checker = 1,680 lines. Library seed: src/scriptgen/seed/librarySeed.json (424,603 bytes) with 26 niches, 22 structures, 100 styles, 20 variations, 1 extra, 3 frame rules.

### 2.1 Steps (Run type, src/scriptgen/types.ts)

| Step | Module | AI? | Gate |
|---|---|---|---|
| 1 Brief | brief.ts (25 BRIEF_FIELDS, brief.ts:27-52), briefAi.ts | yes (fills fields) | approveBrief; reopenBrief un-approves all later steps (brief.ts:250-252) |
| 2 Research | research.ts, researchImport.ts, research search | yes + web search card | sources with link start `checked:false`; a human must open and tick each (research.ts:105,238) |
| 3 Bible | bible.ts (627 lines), bibleFields.ts, bibleCompleteness.ts | yes per section (world, places, characters, props) | reopenBible un-approves script (bible.ts:625) |
| 4 Script | script.ts (457 lines) | yes per chapter | `Script.approved`; reopenScript (script.ts:457) |
| 4b Shots | shots.ts (555 lines), shotFields.ts, shotCast.ts | yes per chapter, redo one shot | approveShots; reopenShots (shots.ts:553) |
| 5 Check | checker/* (core 461 lines), package.ts, fixes.ts | no (deterministic) + repair | approveCheck (package.ts:67) |
| 6 Extras | extras.ts (YouTube), extraBuilder.ts (custom extras), extraLimits | yes | approveAllExtras |
| 7 Import | importStep.ts -> services/projectPackage.ts (991 lines) | no | applyImport requires steps 1-5 approved (importStep.ts:35) |

Plus: runAll.ts (loop with refusal repair, MAX_REPAIR_ROUNDS=2, maxSteps=80, runAll.ts:38,41), agentRoute.ts (agent over MCP; four script_generator_* tools, mcp/modules/scriptGeneratorTools.test.ts:47-52), backup.ts, idbBackend.ts (IndexedDB), Library (niches, structures, styles, extras, music), Runs page.

### 2.2 Is it dependency-aware? No, it is a gated linear pipeline

Evidence (E2/E3):
- agentRoute.ts:159-169 only checks that earlier steps are approved (`needs(run,[1,2,3],...)`) and that a step is not locked.
- Reopening a step only un-approves later steps: brief.ts:250-252, bible.ts:625, script.ts:457, shots.ts:553. The downstream CONTENT is kept as written; nothing marks which scenes/shots/prompts are affected by an upstream edit. There is no content hash, dependency edge or "stale" flag in types.ts (grep for stale/invalidate/downstream returned no hit in types.ts, store.ts, script.ts, shots.ts, bible.ts, brief.ts).
- Granularity of regeneration: plan (chapter titles), one chapter's scenes (script.ts:421-444), one chapter's shots (shots.ts:500-508), one shot (redoShotWithAi, shots.ts:514-522), one bible section (draftBibleSection). That is chapter-level and shot-level, which is useful, but the user must decide what to redo; the app does not tell them which items an edit invalidated.
- Bible characters are referenced by code (CH-/DV-/PROP-/ENV-) in scenes and shots, and the checker validates codes (checker/core.ts:269). Renaming/deleting a bible item is guarded (bible.ts:598 guards the narrator), but no cascade report exists for scenes/shots using a removed code beyond the checker run.

### 2.3 CONFIRMED DEFECT: shot drafts are keyed by scene INDEX

- `ShotDraft` keys are `<scene index>.<n>` / `<scene index>.card.<kind>` (shots.ts:37). Written shot content lives in `Shots.drafts: Record<string, ShotDraft>` (types.ts, Shots type).
- ScriptStep.tsx:40-47 (moveScene swaps array positions), :48-52 (addScene splices a scene in), :136 (remove scene) change scene indices via `update(...)`, which only sets `approved:false` (ScriptStep.tsx:38). No code re-keys `run.shots.drafts` (grep of drafts in ScriptStep.tsx and script.ts: no hit).
- Impact: after the user moves, inserts or removes a scene, every later scene's written shot sheet (prompt, camera, music, SFX, transitions) is attached to the wrong scene. The user must notice and redo. mergeAiShots keys by index too (shots.ts:436). Confidence high (E2; I did not click it, E5 not claimed).

## 3. Scale: hundreds or thousands of scenes/shots

| Question | Finding | Evidence |
|---|---|---|
| Largest tested size | 75 shots / 69 scenes / 8 chapters / 2,984 words, 600 s, owner QA 2026-12-04 (real model, ~14 min in all: ~2 min brief+research, ~1.5 min bible world/places, ~11 min script+shots+check+extras) | qa-reports/script-generator-real-run-2026-12-04.md (E1) |
| Perf / load tests | None. Grep for `length: [0-9]{3,}` in scriptgen/services/projectPackage/sceneWall/shotdesigner/setdesign tests: no hits. | E2 |
| Script chapter continuation | Up to MAX_CHAPTER_CONTINUATIONS=3 extra requests when a chapter has fewer shots than planned (script.ts:421, 432). Comment says a model often stops early on 40+ shots. | script.ts:420-444 |
| Shots chapter continuation | None. draftShotsWithAi sends ONE request for the whole chapter and accepts any partial answer as long as one shot has a prompt (shots.ts:500-508, check at :505). | E2 |
| Chapters count | Bounded by structure beats (Story_Arc has 8) plus the one `1+` growing beat (types.ts Beat; script.ts:47). A 3-hour film at 8 s/shot = 1,350 shots in about 8-12 chapters means 110-170 shots per chapter in one shots request. | E2 inference, not run |
| Scenes per shot | 1 to 3 (script.ts:396). | E2 |
| Scene Wall | Reels of 20 scenes (DEFAULT_SCENES_PER_REEL=20, 6 reels default, data/sceneWallTypes.ts:30-32); normalizeSceneWallState caps scenes at 2000 (sceneWallTypes.ts:691). | E2 |
| UI virtualization | None found in script-generator, SceneWallWorkspace, ProjectHubWorkspace, MoodboardWorkspace (grep react-window / virtuoso / useVirtual / IntersectionObserver: no match). | E2 |
| Whole run stored as one record | store.ts Run collection in IndexedDB (idbBackend.ts); every approval saves the run. | E2 |
| Package import | `parseProjectPackage` is text/regex parsing of 5 markdown/txt files (projectPackage.ts); SCRIPT import has IMPORT_LIMITS fileBytes 40 MB, textChars 1,500,000 (services/scriptImport.ts:13). | E2 |

Verdict: designed and verified for short-to-mid films (tens to ~100 shots). For features/series (hundreds to thousands of shots) there is no chunking inside a chapter for shots, no scene-batch parallelism (runLimited exists in scriptFlow.ts:378 but is not used by the generator), no resume at shot granularity beyond "redo shot", and no perf evidence. Status LIMITED.

## 4. Durations (fixed clip, variable shot, multi-shot scene)

- One global `secondsPerShot` (brief.ts:32, default '8' at brief.ts:69). All planning (plannedShots, budgetFor, cardShotCount, PlanShot.seconds) divides by it (brief.ts:~113, script.ts:87-130, shots.ts:55).
- Cards (title/banner/end) can have their own seconds (titleCardSeconds, bannerSeconds, endCardSeconds; end card must be 5-20 s, brief.ts:143-145); a card is converted to ceil(seconds/per) shots.
- A scene can take 1 to 3 shots (multi-shot scene, script.ts:396) and groupLines splits narration across them by sentences (shots.ts:~73).
- There is no per-shot planned clip duration in ShotDraft (types.ts) and none stored in ShotPrompt by the importer (projectPackage.ts only writes voiceoverDurationSeconds, :528). The "| 8s |" first-description line is read by the checker for cards only (checker/structure.ts:103-110).
- Narration timing: words-per-second heuristic with two values, English 2.5, Hindi 2 (script.ts:191); every other language uses 2.5. The prompt tells the model the word budget per shot (script.ts:325,341). It is not measured against a TTS render.
- Dead data: `ProductionFormat.shotDuration` (feature 6, short 5, microdrama 4, ..., data/productionFormats.ts:18, values 3-15 across the 13 formats) is read by no code (grep `shotDuration` outside the data file: no hit). The generator brief ignores it (default 8 regardless of format). Documentary/microdrama/social would want different defaults.
- The Director has a microdrama rule "about one shot per 4-6 seconds" (utils/directorAgent.ts:34) as prompt text only.

## 5. Checker, fixes and importers

### 5.1 Checker (src/scriptgen/checker)
- TypeScript port of the generator's Python check_project.py; `checkProject` (core.ts:76). Message pushes counted by grep: core.ts 66, structure.ts 26, youtube.ts 24, appQa.ts 12 = 128 `E.push`/`W.push` sites. Frozen cases keep the TS checker identical to Python (checker/frozen, filmLookCases.ts; tracker GEN-045 mentions frozen cases juno:shot-leaveout).
- Rules covered (sampled from structure.ts and core.ts): beat count vs chapters; share of running time per beat (structure.ts:140); card placement and wording (structure.ts:64-121); spoken card needs narrator voice; no characters on cards; end-card silent; prompt text length (40 words, run-all repair); source citations; consistencyLocks repeated in shot prompts; prop prompts "object only"; Universe rules naming a creature (core.ts:150, GEN-036); YouTube limits (youtube.ts); niche NAME only (core.ts:100-104).
- Niche rules are NOT checked (see 8.3).
- fixes.ts (253 lines) provides FixKind repairs; runAllRepair.ts uses them for "tidy" and "repair" (runAll.ts:25-30).

### 5.2 Importers
Three different things share the word "import":
1. Generator Library import: importers.ts (458 lines) reads the generator folder's markdown (Niches/, Structures/, Styles, extras) into Library items; folderImport.ts reads from `D:\AI Video Production Editor Script Generator Main Files` (folderImport.ts:23 hardcoded default; needs the Electron bridge, `folderImportAvailable`).
2. Project package import (step 7 and the "Script package folder" button): services/projectPackage.ts parses 1_Brief.md, 2_Research.md, 3_Production_Bible.md, 4_Script.txt, 5_Shots.md, Extras/*.md "exact, not AI" (header comment, projectPackage.ts:1-8), then `applyProjectPackage` (:809) merges by shot number and reference name (importStep.ts:35-41). `components/PackageImportButton.tsx` is the UI. Chapters become Scene Wall reels (projectPackage.ts:948-957).
3. Plain script file import: services/scriptFileImport.ts accepts `.txt,.md,.fountain,.docx,.pdf,.epub` (SCRIPT_IMPORT_ACCEPT, :31) with OCR fallback for scanned PDFs (ScannedPdfError :12) and chapter splitting (scriptImport.ts: blocksToChapters :128, ASK_ABOVE_WORDS 4000 :15). `.fountain` is read as plain text, not parsed as Fountain (no Fountain parser; grep "fountain" hits only the accept list, projectPackage, voiceSpeakers, etc.).
- Not found: CSV or JSON import of a shot list/scene breakdown (scriptFlow.ts exports to txt/numbered/json/csv at :345-361 but there is no importer back). Screenplay formats other than sluglines-in-text (Final Draft .fdx, Fountain structure) are not parsed.
- Script format in the project is flat text; scenes are derived by regex (docs/SCRIPT_FORMAT_RULES.md:8-12 "There is no JSON/scene-object schema", isSceneHeading in utils/directorScenes.ts, identical in upstream, 172 lines both).

### 5.3 Re-import and change propagation (project side)
- upsertShots matches by shot NUMBER (services/projectAgentTools.ts:278-287), copies text fields over, and keeps media fields (imageUrl, videoUrl, versions) of that number. Only a motion edit clears the filming refinement (:299-305) and a prompt/description/camera edit clears the continuity refinement (:358-361). There is no "image/video is stale because the prompt changed" marker. Combined with C-001 (index drift) and shot renumbering on insert, a re-import can keep a picture on a shot whose text now describes something else. GEN-035 / replaceShots was fixed to merge listed shots rather than wipe (tracker), which protects pictures but does not detect staleness.
- SceneWall sync is better: syncSceneWallWithProjectContext matches scene cards by normalized source slugline, with number fallback for migration only (data/sceneWallTypes.ts:425-436), and parks scenes that disappeared instead of deleting (:438-440). That is a real incremental identity model, but it lives only for the Scene Wall.

## 6. Scene / beat / shot breakdown and extraction

| Capability | State | Evidence |
|---|---|---|
| Beats -> chapters -> scenes -> shots | Yes in generator (22 structures, share-of-time per beat, 1+ growing beat) | types.ts Beat/Structure; script.ts budgetFor 125-148 |
| Characters/locations/props extraction | Generator: research `show` list (character/environment/prop) -> bible draft per part -> scene `characters`/`environment` codes; project side: charactersInScene in utils/directorScenes (upstream, cue vs action) | types.ts ResearchShowItem; bible.ts; directorAgent.ts:46-70 |
| Costumes | Outfits per character; shot picks `Meera = Festival wrap`; checkOutfitPicks validates (shots.ts:~420); age variants | shots.ts:420-433; fieldGuide OUTFIT_GUIDE |
| Dialogue / narration / VO timing | speaker lines, one speaker per shot, groupLines (shots.ts:~73); voiceCharacterId, speakerType, voiceSource, voiceoverDurationSeconds written | fieldGuide SHOT_GUIDE |
| Transitions | 14 TransitionType ids + transitionSeconds 0.2-5 (shots.ts:24, shotFields.ts:45) | E2 |
| Sound | music cue, SFX, ambience per shot; 8 starter music styles (music.ts:9-18), `suitsNiches: []` for all (music.ts:23) so niche-based suggestion returns nothing until the user fills it | music.ts:23,52-55 |
| Start/end frames, previews | storyboard imageUrl/startFrameUrl/endFrameUrl are media (fieldGuide `S('media')`); generator writes no frames | fieldGuide.ts |

Notable: fieldGuide.ts (src/scriptgen/fieldGuide.ts) is the enforced contract required by CLAUDE.md: tables typed `Record<keyof AppType, Entry>` so the build fails when a saved field has no decision. Counts of entries by decision: `planned` = 0 (grep `P('` = 0), so every ShotPrompt/ReferenceItem/StoryBible/world key is either written or skipped with a reason. This is a strong, unusual quality control (CUSTOM_ADDED).

## 7. Story Bible, world-building, characters-as-story

- StoryBible type (src/types.ts:1285-): title, logline, plotBeats (one string, types.ts:1291), script, scriptRevisions (text + diff + summary, types.ts:1912), characters legacy, worldbuilding, creativeDNA, filmLook, etc. Structured beats/structure do NOT survive into the project: `plotBeats` is a string and the structure name only becomes Scene Wall reel names. So after step 7 the pacing/beat-share logic that governed the film is not available to editing-phase tools.
- Character-as-story fields: backstory, characterGoals, characterArc, relationships, personalityNotes, voiceNotes, speechStyle, gestureNotes, doDontRules, consistencyLocks and lock states, ageVariants, outfits (REFERENCE_GUIDE all `written`, fieldGuide.ts:53-70). Custom services: characterRelationships.ts (104 lines), characterLocks.ts (108), characterWardrobe.ts (67), none in upstream.
- World: WorldbuildingState with regions, factions, environments, glossary (lore), customLooks. Presets: worldbuildingPresets.ts 807 lines (upstream 726); WORLD_TEMPLATES (worldbuildingPresets.ts:684) = 11 base + 31 extra (worldTemplatesExtra.ts, 911 lines) in categories Comedy and family 3, Crime/spy/heist 3, Drama 4, Fantasy 5, Historical 4, Horror/thriller 3, Real-world/documentary 5, Sci-fi 4 (grep counts). worldPresetsExtra.ts (325), worldChipLists.ts (240; 15 genre chip groups), loreGuide.ts (273: per lore category a writing guide, example, and "Suggest from script"). All CUSTOM_ENHANCED/CUSTOM_ADDED (upstream has only the base worldbuildingPresets.ts).
- How world data reaches prompts: styleLock.ts:248-269 folds short genre/tone/era labels and lookStyleIds/customLooks into the look; "No ..." universe rules go to the never-show list (tracker APP-007); lore terms are deliberately NOT sent (APP-007). Checker warns when a universe rule names a thing (core.ts:150).
- Opportunity: lore/glossary has `visualCue`/`usage` but nothing validates that a lore term used in narration appears in the glossary except the Sanatan niche rule (prompt only).

## 8. Genre and niche intelligence

### 8.1 What is a reusable profile vs hardcoded

| Genre / niche | Reusable profile in app | Where | Influences |
|---|---|---|---|
| Feature, short film | ProductionFormat 'feature'/'short' (aspect, shotDuration (unused), lookSuffix, characterSuffix, colorPresetId, preferred models, tips) | data/productionFormats.ts (upstream 7 formats, ours 13) | aspect, look suffix on image/video prompts (ImageGenerationWorkspace.tsx:917-920, VideoGeneration:633-634); NOT shot duration; no DIRECTOR_FORMAT_RULES entry |
| Documentary (historical/spiritual/nature/botanical/wildlife) | Format 'documentary'; genre chips (Nature and scenic: wildlife, underwater, botanical macro, drone...); Library niches History_Archaeology, Nature_Earth_Environment, Science_Math_Space; camera starters 'nature' x3; camera-feel family nature/documentary | worldChipLists.ts:~49, cinematicPresets.ts:74-135, cameraFeel.ts:62-76 | suggestions in pickers; niche rules only in prompts |
| Sanatan / devotional / mythological | Niche Sanatan (default structure Story_Arc), Song_Bhajan and Verse_Teaching structures, 'Devotional film' chip, camera-feel family 'meditation' (very-slow, locked), Indian traditional styles | librarySeed.json; cameraFeel.ts:64 | prompt rules in script/shots/bible/research; no enforcement |
| Ayurveda / yoga / wellness | Niche Ayurveda; chips 'Wellness and yoga', 'Ayurveda and traditional medicine'; 'meditation' feel family | same | disclaimers in script prompt |
| Meditation | Niche Meditation (locked frame or slow dolly, no orbit/handheld, narration slow with silence); feel family meditation | librarySeed.json | prompt only |
| Children's / educational animation | Niche Cartoon (default Character_Story, format animated-series), Education_Careers; format 'animated-series' with rule keep proportions; chips Animation and family; feel family children (slow, gimbal) | brief.ts:69-70 (`animated-series` for Cartoon), directorAgent.ts:33 | prompt + format rule |
| Anime | chip 'Anime-style'; style library group Animation / Comics (100 styles, 7 groups); no anime camera/edit rhythm profile | worldChipLists.ts; librarySeed styles | look only |
| Horror, thriller, sci-fi, fantasy, action, drama, romance, crime, mystery | chip families + 3 camera starters each (9 genres x 3 = 27 starters; no comedy, mystery separate, no romance separate from drama) + camera-feel families (13) + 8 world-template categories | cinematicPresets.ts:74-135; cameraFeel.ts:62-76 | UI suggestions, "never applied without a click" (cameraFeel.ts:58) |
| Comedy | chips, template category, feel family comedy (steady, locked); no starters | | suggestion |
| Music video | ProductionFormat + Director rule "cut on rhythm" (directorAgent.ts:~37); feel family music and fashion | | one-line prompt rule; no beat/BPM sync tool in this domain |
| Commercial / product | Format commercial + COMMERCIAL_SUBJECTS (product, fashion, food, sports, automotive, real-estate) each adding one Director rule (data/commercialSubjects.ts) | | Director prompt |
| Arch-viz | chip 'architecture' via APP-191 genres and commercial subject real-estate; no format, no niche, no walkthrough camera profile | | MISSING as a profile |
| Travel | niche Travel_Geography, chip 'Travel and culture', Journey structure | | prompt |
| YouTube long-form / Shorts | Extra 'youtube' with limits as numbers (types.ts DEFAULT_YOUTUBE_LIMITS), chapters rules, titles/tags/thumbnail; production formats social and explainer; Shorts: brief note "60 for a short" (brief.ts:30) | extras.ts, checker/youtube.ts | metadata check is real; no hook/retention structure profile for Shorts beyond microdrama rules |
| Social | format 'social' | productionFormats.ts | aspect/look only |

### 8.2 How a genre/niche setting really influences output (traced)
1. Script Generator niche -> `niche.sections` snapshot frozen on brief approval (RunSnapshots, types.ts; takeSnapshots brief.ts) -> injected as text bullets into prompts: research (research.ts:181-183), bible per part via bibleRulesForPart (bible.ts:255-256, nicheRules.ts:17-27 maps §3-§10 to 4 AI parts), script (script.ts:268-271 scriptAndShots, must, never, disclaimers), shots (shots.ts:374 scriptAndShots only; `must`/`never` not sent to shots), brief (briefAi.ts:31-35 incl. stopAndAsk), extras (extras.ts:145 niche name only). Sections `checklist` has no reader in code (grep `sections.checklist` no hit) and `stopAndAsk` is read only by briefAi.ts:35.
2. Structure (22 beat templates) -> shot budget per beat by share midpoint (script.ts:136-148, largest remainder) and checker share warnings (structure.ts:140). This is the only quantitative genre/structure influence on pacing.
3. Production format -> brief default format (Cartoon -> animated-series, brief.ts:69-70), then `bible.basics.projectGroup = niche` (bible.ts:75), Director format rules (directorAgent.ts:28-40, 7 of 13 formats), look suffix and aspect on generation.
4. Genre chips (World) -> short labels join the style look (styleLock.ts:267-269); camera starters and camera-feel are suggestions (CinematicPresetPicker.tsx:15 `matchGenreIds(genre)`, CameraFeelControls.tsx:38).
5. Emotion -> camera recipes: data/emotionCamera.ts (123 lines, ids validated by emotionCamera.test.ts) consumed by services/cameraAdvice.ts:40 (hint, never overwrites).
6. Camera rules block (data/cameraRules.ts, 10 rules: 180-degree line, screen direction, one lens, no cut in a clip) added to shot drafting (shots.ts:12), Director (directorAgent.ts:7) and motion prompt (utils/motionPromptRequest.ts:5).
Lighting/color/transitions/audio by genre: no genre -> lighting/color/transition/audio default mapping exists beyond the above; ProductionFormat.colorPresetId exists in data but I did not trace its consumer (see 11). Editing rhythm: Creative DNA `editRhythm`, `pacingMode`, `lightingIntent` exist in the project (types.ts:1640-1649) and the Sanatan niche rule recommends values (prompt text), but no genre auto-sets DNA.

### 8.3 CONFIRMED: niche rules are advisory text, not checked
- checker/core.ts:100-104 validates only that the niche name exists in the Library. No check reads `niche.sections.never/must/disclaimers`.
- Example: Meditation says no `orbit`, `handheld`, `camera-shake`; Sanatan says no orbit around a deity, no aerial, deity framing slow (librarySeed Sanatan scriptAndShots). A model can write `orbit` on a deity shot and step 5 passes. Disclaimer presence (Ayurveda, Meditation, Sanatan) is not verified either.
- **Cartoon update (GEN-093):** The brief sets the audience and tone. The film’s rules and Must avoid field supply any extra limits. The preset still calls for steady close-ups on faces and consistent character designs.
- Impact: for devotional and health content the safety net is the human + the model's compliance.

### 8.4 Cultural-accuracy review support (devotional)
Present (E2):
- Niche Sanatan: source order (Vedas, Upanishads, Itihasa, Puranas, Agamas, named edition), record Devanagari + transliteration + meaning, record sectarian variants under "Disputed" (research prompt), never invent verse/mantra, DV- codes for deities with iconography fields and consistencyLocks, no above-looking-down framing, disclaimer in Hindi, stop-and-ask for step-by-step ritual and contested depictions, checklist of 7 items.
- Real human gate: research sources with links start unchecked and must be opened and ticked (research.ts:105,238; Run all stops there, runAll.ts:47-50). The model cannot browse so most sources arrive without link (real run: 4 of 5 had no link).
- Checker accepts DV- codes (core.ts:269); bible draft prompt asks kind deity (bible.ts:311, DV code at :493).
- Devanagari rendering: Promo uses bundled Noto Sans Devanagari (APP-262); a verse is meant to appear only as an exact text card (niche rule) and the app draws card text (GEN-012).
Missing: automated iconography check (arms, weapons, vahana per deity) across shots; a "reviewer sign-off" status for a sacred-content film; verse verification against an authority; cross-tradition variant tracker beyond free text. Status PARTIAL.

## 9. Storyboard, Scene Wall, Moodboard, Scene Map, Set Design, previs

### 9.1 Origins (diff against upstream v3.4.0)
| File | ours / upstream lines | Verdict |
|---|---|---|
| workspaces/SceneWallWorkspace.tsx | 958 / 929 | SHARED_MODIFICATION: custom scope filter all/active/parked (sceneScope), moveSceneWallScene extracted to data/sceneWallTypes.ts:644, confirmAction dialogs, English strings (upstream had German "hinzugefuegt") |
| workspaces/MoodboardWorkspace.tsx | 1288 / 1259 | SHARED_MODIFICATION (not diffed in detail); 14 categorised moodboard sections per tracker APP-022 |
| workspaces/SceneMapWorkspace.tsx | 867 / 867 | UPSTREAM_INHERITED (same size) |
| workspaces/SetDesignWorkspace.tsx | 3270 / 3270 | UPSTREAM_INHERITED |
| src/setdesign (18 files), src/shotdesigner (22 vs 21 files), src/scene (3) | file counts near-equal; `diff` of commands.ts shows 135 lines, all translation of German labels (e.g. group 'Grundriss' -> 'Floor plan') | CUSTOM_ENHANCED (English localisation, APP-166/168 tracker) plus ours-only shotdesigner/storyboardLink.test.ts |
| workspaces/MicrodramaWorkspace.tsx | 844 / 839 | UPSTREAM_INHERITED + notify/confirm swap |
| workspaces/AvatarWorkspace.tsx | 741 / 728 | UPSTREAM_INHERITED + dialogs |
| workspaces/ProjectHubWorkspace.tsx (storyboard, filming, director) | 22,815 / 21,143 | SHARED_MODIFICATION (large) |

### 9.2 2D storyboard <-> 3D blocking <-> generation (traced across layers, E3)
- Scene Map (2D camera plan + overview) and Set Design (3D, three.js ^0.166.1, package.json:130) share ONE document: SetDesignState (scene/setDesignAdapter.ts:1-12 "one source of truth, no copies"; cameras, characters as 1.75 m 'person' primitives, stage tracks/shots).
- Selection and undo are shared: shotdesigner/setDesignSelectionSync.ts:1-12, session.ts.
- Shot list is derived from cameras (setups 1,2,3; versions 1A,1B), with drag order and detach (shotdesigner/shotList.ts:1-5); exports PDF, CSV, XLSX, JSON (shotdesigner/exporters.ts, exportService.ts).
- Plan -> storyboard: `syncStoryboard` (shotdesigner/storyboardLink.ts:33) creates/updates ShotPrompt description, camera angle, lens, characters and uses the viewfinder as composition reference (sketchUrl); camera note prefix 'Camera plan:' replaced on re-sync. Storyboard -> set: a set-design command labelled 'Camera from storyboard shot' (setdesign/commands.ts:1065-1074, id not read) sets the view from a storyboard shot's lens preset, yaw and pitch.
- Frames: renderFrame.ts renders headless PNG; useSetDesignAppBridge.ts puts frames onto storyboard shots and references. MCP: setdesignTools.ts (10 names), sceneMapTools.ts (23 names), 34 set-design commands and 34 shot-designer commands counted by `id:` lines.
- Moodboard -> prompts: categorizedMoodboard in StoryBible, written by the generator package (STORY_GUIDE).
- Scene Wall: scene cards with reels, parking, linking to shot numbers and references; drag between reels/parked (SceneWallWorkspace.tsx:260-286, 570-578). It does not reorder storyboard shots when scenes move (no call from moveSceneWallScene to shotPrompts; moveSceneWallScene only edits SceneWallState, sceneWallTypes.ts:644). I did not trace ProjectHub for a separate reorder; treat shot ordering drag-drop in the storyboard as UNVERIFIED.

### 9.3 Upstream "3D Previs" (commit 096000a, 2026-12-02, 15 files, +1,756 lines)
Upstream added: PrevisWorkspace.tsx (468), previs/PrevisEngine.ts (307), mannequin.ts (204), staging.ts (306, text -> blocking pure functions: detectShotSize ECU..EWS, actors on a line of action, camera per shot on one side of the 180-degree line, actions read from shot text), retarget.ts (Mixamo FBX/GLB onto mannequin), Trellis 2 image-to-prop, WebM animatic recording, previs_* MCP tools (mcp/modules/previsTools.ts 94), nav entry '3D Previs' (config/workspaceNav.ts:80). Also upstream src/playback (12 files).
Do we have an equivalent? NO. `src/previs` does not exist (ls fails), grep for animatic, mannequin, mixamo, previs in src finds nothing relevant (matches for "retarget" are unrelated timeline code). Our closest pieces: Set Design 3D + camera path + render-to-storyboard + Scene Map shot list; they require the user to place cameras/characters by hand (or via 34 commands/MCP) and there is no script -> blocked scene auto-staging, no animatic of camera-to-camera playback, no moving characters from shot text. Origin UPSTREAM_NEW; action SELECTIVELY_PORT (staging.ts is pure, tested, and fits our Scene Map/Set Design model: it could output blocking commands via the existing command bus rather than a second engine).

## 10. Reel Maker, Explainer, Promo, Microdrama, Avatar (brief verdicts)

| Workspace | Size | Verdict | Evidence |
|---|---|---|---|
| Reel Maker (src/reel) | 44 files, 5,177 lines, 16 test files | IMPLEMENTED. Voiced, captioned 1080x1920 reels from topic/script/website; ad script and claim check, catalogue batch, presenter (Creatify Aurora needs a paid check), 8 looks (reel/looks), variants. ffmpeg export in electron/studio-render.js (reelExport.ts:1-12). Tracker APP-154/167: two paid checks pending. Output goes to media library via onAddGeneratedMedia (ReelMakerWorkspace.tsx:379). Standalone: 0 references to storyBible/shotPrompts. CUSTOM_ADDED. | E3/E4 |
| Explainer (src/explainer) | 20 files, 3,199 lines, 7 tests | IMPLEMENTED. Whiteboard draw-on and stickman paths, composer used by preview and export (compose.ts:1-4), work saved (APP-240). Live clip checks of the stickman path done per tracker (APP-265). Standalone (0 storyBible refs). CUSTOM_ADDED. | E3/E4 |
| Promo (src/promo) | 40 files, 2,120 lines, 7 tests, 18 template files | IMPLEMENTED. 18 template entries (promo/templates), Hindi fonts, captions contrast, MP4 export. Standalone. CUSTOM_ADDED. | E3/E4 |
| Microdrama | 844 lines | MOCK for the headline AI feature: handleAIScriptDraft (MicrodramaWorkspace.tsx:233-258) writes one of three hardcoded scripts (billionaire, enemies_to_lovers, default); no model service imported (imports at :1-3 are React, types, appDialogs). Prompt "formula engine" builds strings only (:296-300). Adds a ShotPrompt to the storyboard but hardcodes `environment: 'Rainy City Street'` and `lightingPresetId: selectedSubgenre` (a subgenre id in a lighting field, :306-313). Audio spec is text appended to productionGuidelines, not applied to any sound chain (:322-337). Compare with the real microdrama rules in DIRECTOR_FORMAT_RULES (directorAgent.ts:29-35). UPSTREAM_INHERITED. | E2 |
| Avatar | 741 lines | IMPLEMENTED_UNTESTED. Calls generateAvatarVideo and ElevenLabs TTS (AvatarWorkspace.tsx:5-6,219,286); model catalog via modelCapabilityRegistry. avatarTools MCP module exists (mcp/modules/avatarTools.ts + test). UPSTREAM_INHERITED. | E2/E4(mcp test) |

## 11. Preserve list (do not overwrite on upstream merge)

| Item | Origin | Path |
|---|---|---|
| Script Generator engine, 7-step wizard, Library, Runs, Run all and repair | CUSTOM_ADDED | src/scriptgen/**, src/workspaces/script-generator/** |
| TS checker with frozen parity to Python checker | CUSTOM_ADDED | src/scriptgen/checker/** |
| fieldGuide contract (build fails on undecided field) | CUSTOM_ADDED | src/scriptgen/fieldGuide.ts |
| Package parser/importer (exact, not AI) and merge rules | CUSTOM_ADDED | src/services/projectPackage.ts, docs/PRODUCTION_BIBLE_FORMAT.md (1,428 lines), docs/GUIDE_HOW_IMPORT_WORKS.md |
| Script file import (docx/pdf/epub/txt/md/fountain, OCR) | CUSTOM_ADDED | src/services/scriptFileImport.ts, scriptImport.ts |
| Film look, style lock, textCard, character locks/relationships/wardrobe | CUSTOM_ADDED | src/services/{filmLook,styleLock,textCard,characterLocks,characterRelationships,characterWardrobe}.ts |
| 13 production formats (6 added), format rules for explainer/audiobook/animated-series/game-trailer | CUSTOM_ENHANCED | src/data/productionFormats.ts, src/utils/directorAgent.ts:28-40 |
| World templates (31 extra), region/faction/place presets, chip lists, lore guide | CUSTOM_ENHANCED | src/data/worldTemplatesExtra.ts, worldPresetsExtra.ts, worldChipLists.ts, loreGuide.ts |
| Cinematic presets, genre starters, camera feel, emotion camera, camera rules, commercial subjects | CUSTOM_ADDED | src/data/{cinematicPresets,cameraFeel,emotionCamera,cameraRules,commercialSubjects,shotPresetIds}.ts |
| Scene Wall scope filter + extracted move helper + parking sync | CUSTOM_ENHANCED | src/workspaces/SceneWallWorkspace.tsx, src/data/sceneWallTypes.ts |
| English localisation of Set Design / Scene Map | CUSTOM_ENHANCED | src/setdesign/**, src/shotdesigner/**, src/scene/** (do not take upstream's German strings back) |
| Reel Maker, Explainer, Promo | CUSTOM_ADDED | src/reel/**, src/explainer/**, src/promo/** |
| Tracker and QA evidence | CUSTOM_ADDED | tracker/*.md, qa-reports/script-generator-*.md |

## 12. Findings index (full objects in data/findings_C.json, 38 findings)

Confirmed defects or confirmed gaps (type=confirmed): C-001, C-003, C-005, C-007, C-009, C-010, C-011, C-012, C-020, C-026, C-027.
Opportunities (type=opportunity): 27, e.g. C-002 dependency graph, C-013 genre profile engine, C-018 Fountain/CSV import, C-023 previs port, C-038 animatic.
Priority spread: P1 core reliability (C-001, C-003, C-005, C-019); P2 pro cinematic control (C-006, C-007, C-009..C-014, C-018, C-020, C-023, C-024, C-026, C-035, C-038); P3 advanced AI intelligence (C-002, C-015, C-016, C-017, C-027, C-028, C-033, C-034, C-036, C-037); P4 large scale/unverified (C-004, C-022, C-029, C-030, C-031); P5 preserve (C-021, C-032).

## 13. Recommended sequencing

1. C-001 + C-005: key shot drafts by a stable scene id and mark media stale when a re-import changes a prompt. Small, high value, no new UI concepts.
2. C-003 + C-004: shot batching with continuation, then synthetic 500/2,000-shot perf tests.
3. C-009 + C-010: make niche rules checkable (forbidden movements, required disclaimer text, required locks) and wire the niche checklist.
4. C-006 + C-007: honour ProductionFormat.shotDuration and add optional per-shot seconds.
5. C-023 + C-024 + C-038: port upstream previs/staging.ts onto our command bus, then add an animatic.
6. C-013 + C-014 + C-035: one genre profile object (DNA, camera feel, lighting, transitions, music tags, duration) and new profiles for cinematic genres, arch-viz, travel, devotional.

## 14. Unknowns / not inspected

- Did not launch Electron or any provider; no E5 anywhere in this report. The owner's own QA reports are cited as E1.
- Did not read: ProjectHubWorkspace.tsx beyond targeted greps (storyboard reorder/drag-drop, filming, start/end frame UI, animatic-like playback unverified); MoodboardWorkspace.tsx internals (only tracker APP-022/063 and the types); SceneMapWorkspace.tsx and SetDesignWorkspace.tsx bodies; src/workspaces/script-generator/*.tsx bodies except ScriptStep.tsx lines 30-60 and ShotsStep.tsx headline lines; the 56 test files' contents (only ran them); docs/PRODUCTION_BIBLE_FORMAT.md (1,428 lines) and GUIDE_HOW_IMPORT_WORKS.md; the generator folder on D:\ (outside repo, absent here), Python check_project.py; src/reel, src/explainer, src/promo internals beyond headers; MCP tool schemas.
- Origin could not be verified through `git log --diff-filter=A` against merge-base a368af4 because the clone is shallow (231 commits); origins are from tree comparison with upstream v3.4.0.
- Did not verify: that ProductionFormat.colorPresetId is consumed; that genre chip camera-feel suggestions are shown in the live UI; that drag-drop shot ordering exists in the storyboard; whether Fountain structure is parsed anywhere beyond plain-text reading.
- Of 989 tests, 980 passed and 0 failed; the other 9 were not classified by my grep (skipped/todo lines were not captured).
