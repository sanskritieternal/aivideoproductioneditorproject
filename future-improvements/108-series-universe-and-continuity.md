# Plan 108: Series (universe, parts, story so far, setup, production loop)

Status: Built 2026-12-26 on branch claude/plan108-series (all 16 stages). Unit-tested; the list, Setup, World and timeline were opened in the browser pane; panels of stages 3 to 12 are type-checked only; at that time nothing was run with paid providers or in the packaged app. Since then the installed app (4.0.14 to 4.0.20) was run live with the hosted VEO Studio models: see the last section of Results. Owner decision 2026-12-30: ready to release (O-341 Done). Still open: the footage check, which waits for working Gemini quota (O-350), and the real VEO price, which the owner types on the Cost page (O-351). See Results and tracker APP-1105 to APP-1121, APP-1132 to APP-1142 and APP-1149 to APP-1151.

Mockups: [108-series-screens.html](mockups/108-series-screens.html). Twelve screens; every button, chip, row and field opens a note saying what it does, what it saves and what it costs.

Source: owner request 2026-12-26 (chat). Tracker: APP-1105 to APP-1121. Builds on plan 103 ADD-05 (APP-1004, the Series builder in `src/series`), plan 100 (Project Setup page), plan 102 (Choreography, Script Cue Timeline, Auteur Script Studio, Shot & Take Manager) and plan 98 (cost ledger).

## What the owner asked for

Series made of many videos: long drama such as Game of Thrones (used only as a size example; the plan sets **no limit** on seasons or episodes) and short mythology such as Ramayana (Season = a Kanda, Episode = one video, Chapter = Intro, Main story, Ending). Every story keeps its script, world (universe, map, factions, places, lore, look), concept (characters, environment, props), storyboard and filming. The owner wants to know how to organise it, where it is saved, and how the next video follows the last. Later the owner added: a Setup page like the pipeline has, a list page with create, read, update and delete like the Projects page, a page of its own in the sidebar, and a way for three scene tools (3D stage and choreography, script-to-screen sync and fidelity, script editor and scene blueprint) to work with a series.

## Owner decisions (2026-12-26)

1. **Both kinds of story** are in scope. One structure; an optional "Part" level covers both.
2. **A Part is a marker inside one episode by default;** the owner may split a part into its own episode, per episode.
3. **The world bible is structured** (typed entries) **and the map is a picture** with pins that point to place entries.
4. **New things are offered, not copied.** The owner accepts each one.
5. **Series folder:** one folder chosen once; "Send episode" creates `S01E03 - Title` inside it. Another folder for one episode still works.
6. **Season filter:** a season can add or hide world entries; an episode picks from what its season allows.
7. **Series gets its own sidebar page** (list page, Setup, timeline). Fallback if the owner changes their mind: the same screens as a Microdrama tab.
8. **Story-so-far model:** the Pipeline text provider from Settings, Agents, with the price line shown before the run.
9. **Series Setup page and series list page** (create, open, rename, duplicate, archive, delete, export, attach existing projects) are part of the plan.
10. **Recap and teaser** ("Previously on…", "Next time") from the story so far.
11. **Season run with progress dots:** make a whole season, with pauses for approval, and nine-step progress dots on each episode.
12. **Series intro, end card and music theme** reused by every episode.
13. **Publishing and cost:** a playlist per series, `S01E08 · Title` names, thumbnail style, chapters; cost per series and per season.
14. **Time skips and search:** cast age and look by season; search across the whole series.
15. **Chronology and relations:** story time next to release order; a character relationship graph that changes by episode.
16. **Script format is chosen per series, hybrid.** First priority: **plain script + Blueprint view** (a derived, optional second text, see below). After that, by the owner's choice: **Auteur only** or **plain only**. Auteur-only is built last.
17. **The three scene tools join the series loop:** places can carry a reusable 3D stage and camera scores; the footage check feeds fidelity, flags and YouTube chapters back to the series.

## What is already in the app (so this is smaller than it looks)

| What | Where | Used by this plan |
| --- | --- | --- |
| Series → Season → Episode, one cast for the series, looks with fixed words (locks) | `src/series/types.ts` | Kept. Version 1 records keep opening. |
| An episode becomes a project; the project keeps `SeriesEpisodeLink` | `src/series/sendEpisode.ts`, `StoryBible.seriesEpisode` | The link grows (story so far, world slice, setup, stages). **No new key on `StoryBible`.** |
| "Changed since send" fingerprint, draft and final, remake | `episodeFingerprint`, `changedSinceSend` | Must not flip on upgrade (Stage 1). |
| Full world type: universe, genre, tone, era, rules, history, map regions with x and y, factions, environments, glossary, looks | `WorldbuildingState` in `src/types.ts`, `src/components/ProjectWorldbuildingPanel.tsx`, `src/data` presets | The series world reuses it; a project receives a slice in the same shape. |
| A series is one record in the browser database with a disk copy | `src/series/store.ts`, `idbBackend.ts`, `useSeries.ts` (`withListCopy`) | Stays. Size measured in Stage 1. |
| Taking the cast of an open project into a series without replacing a face | `takeCast` | The promote step uses the same rule. |
| Series today has: New series, a dropdown, Delete. **No** rename, duplicate, search, status or archive | `SeriesBuilder.tsx` | Stage 2 replaces it with a list page. |
| Per-project Setup page, fields and "save as my defaults" | plan 100, `SetupPhase.tsx`, `hubPrefs.ts`, `setupPatch.ts` (being changed in another session on 2026-12-26) | Series Setup reads the **same field table**; it does not copy it. Stage 2 starts by reading that table as it is then. |
| Projects page: list, search, filter, create, open, rename, duplicate, delete, "Run autonomous" for many projects | `src/workspaces/ProjectsTableView.tsx`, `docs/pages/PAGE_PROJECTS.md` | The model for the series list; the autonomous runner is reused for the season run. |
| Production phases of one video: Setup, Script, World, Concept, Storyboard (Director, Scene Wall), Filming, Review, Marketing, Publishing | `src/workspaces/project-hub/phases.ts` | The nine progress dots. |
| Auteur Script Studio: strict format, parser that never throws (a line it cannot read becomes a lint error and parsing goes on), lint, audit, change cards, AI co-writer, library, export recipes | `src/auteurScript` | Blueprint view and Auteur-only mode. **Checked 2026-12-26:** a plain `=== PART: x ===` line would show as a lint error in Auteur, so Parts need an Auteur-safe form (Stage 4 test). |
| Choreography Sketchbook (score text, 3D stage, score library saved with the project), Set Design (3D scene: assets, lights, cameras), Scene Map | `src/choreography`, `src/setdesign`, `src/scene` | Places carry a stage and scores. |
| Script Cue Timeline: cues with times, "Generate cues with AI", **prompt match report** (a video model says for each script part: shown, partly shown, missing, with a suggested time) | `src/cueTimeline` | The fidelity score and the chapter times. |
| Cost ledger, spending limit | plan 98, `veoStudioPlanLimit.ts` | Cost per series and season; the season run's cap. |
| YouTube prepare-draft and upload (private, confirmation before every post) | plan 103, `publish_youtube_*` | Series publishing. |
| Brand Kit (logo stamped on the finished video) | `BRAND_KIT` page | The series intro and end card. |
| Autonomous runner for many projects | Projects page "Run autonomous" | The season run. |
| MCP tools `series_*` | `electron`, `src/series` | New siblings in Stage 15. |

## The design

### The levels

| Level | Meaning | Stored |
| --- | --- | --- |
| Series | Everything that does not change from video to video: world, cast, setup defaults, film look, intro, story so far | `Series` record |
| Season | A story arc: goal, which world entries and cast it allows, paywall point | `Series.seasons[]` |
| Episode | One finished video. It is the project. | `SeriesEpisode` + one project folder |
| Part | A chapter (Ramayana: Intro, Main story, Ending) or a storyline (Game of Thrones: Winterhold, Beyond the Wall). A tag on a run of scenes. | Marker lines in `episode.script`; `episode.parts[]` has names, colours, notes |

A Part is a marker and not a project because one script, one storyboard, one timeline and one export per video is how the app works, and a storyline that cuts back and forth cannot be separate projects without breaking the cut. Splitting stays possible.

### The Series page and the Project work pipeline are different things

Project work is the pipeline of **one** video. The Series page is the level **above** it and does not repeat its steps:

- Series owns what persists: world, cast, setup defaults, film look, intro, story so far, the seasons plan.
- Each episode, once sent, goes through the normal nine steps in its own project.
- The Series timeline shows those nine steps as dots per episode (read-only, from the project's saved state), and a **Season run** can drive them with the existing autonomous runner.

### Where it is saved

- **A series stays one record in the app's database with the disk copy that exists today** (it already survives a full drive, APP-1043). Pictures move to a second store only if Stage 1's measurement says so.
- **Episode projects stay in folders.** `Series.folder` is chosen once; the next project goes to `<folder>\S01E03 - Title`.
- **Export and import series package:** one `.series.json` (series, world, map, cast pictures, stages, scores, state, intro files by reference). Project folders are not inside the package (clips are large). Import never overwrites: an existing id becomes a copy "(imported)".
- A project works with the series gone: its link keeps the locks, the world slice and the setup it needs.

### Setup inheritance

`app defaults → my defaults (plan 100) → Series Setup → episode override → the project's own Setup page`. Each project field shows where its value came from ("from series" / "from you" / "set here"). "Update setup in the open project" brings changed series defaults into a project but never overwrites a field the owner set on the project's own Setup page (compare with the setup stored in the link).

### How the next video follows the last

1. **Story so far:** facts true after each episode; the next episode starts from the sum.
2. **Look carry-over:** each character starts in the look they ended with.
3. **Recap and teaser:** "Previously on…" made from the story so far; a teaser from the cliffhanger.
4. **Promoted things:** places, factions, lore, characters, props the owner accepted into the series.

### The three script modes (decision 16)

| Mode | How the episode is written | Blueprint view | Built |
| --- | --- | --- | --- |
| **Plain + Blueprint** (default) | Plain screenplay with part markers | Optional | Stage 7 |
| **Plain only** | Plain screenplay | No button | Stage 4 (it is the base) |
| **Auteur only** | Every episode is an Auteur Script; writer prompts and novel import output Auteur | It is the editor | Stage 16 (last) |

- The mode is **per series** (on Setup). Part markers, the dead-character check, "where is everyone" and the cue sync all read the script text; mixing formats inside one series would double every code path. Changing the mode later converts the episodes after a confirmation; each episode keeps its old text as a version.
- **Correction to what was said in chat:** in Plain + Blueprint the Blueprint is **not** the same text. It is a **derived** second text (the app's rewrite turns the scenes into Auteur beats), saved as `episode.blueprint` with the hash of the script it came from, and marked **stale** when the script changes. Changes made in Blueprint reach the plain script **only as change cards** the owner accepts (an AI "apply this to the plain script" step, shown before and after). Only in Auteur-only mode is there one text.
- Part markers: in plain text `=== PART: Intro ===`. In Auteur the same part is written as `[[part: Intro]]` at the start of the beat (the Auteur tag grammar already uses `[[...]]` tags such as `[[on-screen: text]]`). Stage 4 starts with a test that the Auteur linter accepts it; if it does not, the marker is stripped when the blueprint is made and re-attached by beat position on accept.

### The world bible

- `Series.world` (text) is replaced by `Series.worldbook` = `WorldbuildingState` plus `mapImageUrl`, `mapPins[]`, `notes` (the old text, word for word), `lookPrompt`.
- **Season filter** (`SeriesSeason.world`): hide entries from a season, or add entries that exist only from that season on. Hiding an entry that an earlier episode of the season uses asks first and keeps that episode's choice.
- **An episode uses** a chosen list of entries; `worldPromptText(series, episode, limit)` carries only those (limit 6,000 characters; if they do not fit, the longest are cut at a sentence and the report says so).

### Places with a stage (decision 17, 3D tools)

A place entry can attach `stage`: a Set Design scene (assets, lights, cameras as JSON), a list of imported model **references** (a model file is saved by path, not inside the record; limit 5 MB of JSON per stage), and `scores[]`: Choreography scores (the text) saved as templates ("council scene blocking"). Sending an episode copies the stage and scores of the places it uses into the project (the stage as a named Set Design scene "Great Hall (series)", the scores into the project's score library). "Save this stage to the series place" does the reverse. Nothing is overwritten without asking; a stage edited in the project is kept and the series version is offered next to it.

### The footage check feeds the series (decision 17, cue timeline)

After filming, the owner (or the season run) runs the **prompt match report** on the cut or a scene. For each script part it says shown, partly shown, missing, with a suggested time (a part the model did not answer is "not checked", never "missing"; that rule exists already).

- **Fidelity score** per scene = (shown + 0.5 × partly) ÷ checked × 100, saved in `episode.fidelity` with the model, date and price. A season trend shows on the Series page.
- **Story-so-far flags:** a fact whose script line is "missing" in the footage gets `verified: 'not shown'`; the next episode shows it as "said in the script, not seen on screen" so the owner can re-film or drop the fact.
- **Chapters:** the cue time of the first scene of each Part gives `episode.chapters`. Publishing writes them into the YouTube description (first at 00:00, at least three, each at least 10 seconds; if the rules cannot be met, no chapters are written and the page says why).

## Data model (Series version 2)

```ts
// src/series/types.ts (new and changed only)
type Series = { /* … version 1 … */
  version: 2;
  world: string;                              // old field; read-only, equals worldbook.notes
  worldbook: SeriesWorld;
  folder?: string; folderPattern?: string;    // default 'S{season}E{episode} - {title}'
  setup?: SeriesSetup;                        // same keys as the project Setup table; every key optional
  scriptMode: 'plain-blueprint' | 'plain' | 'auteur';   // default 'plain-blueprint'
  status?: 'active' | 'paused' | 'finished'; archivedAt?: string; coverUrl?: string;
  packaging?: SeriesPackaging;                // intro, end card, theme, logo (Brand Kit id)
  publish?: SeriesPublish;                    // playlist, title pattern, description template, thumbnail style, chapters on/off
  relations?: Relation[];                     // who stands to whom, from which episode to which
  budget?: { limit?: number; currency: string };
};
type SeriesWorld = WorldbuildingState & { mapImageUrl?: string; mapPins: Pin[]; notes: string; lookPrompt?: string; stages?: Record<string /*entry id*/, PlaceStage> };
type PlaceStage = { scene: unknown /* Set Design scene JSON */; models: Array<{ name: string; path: string }>; scores: Array<{ id: string; name: string; text: string }>; updatedAt: string };
type SeasonWorld = { hidden: EpisodeUses; added?: Partial<SeriesWorld> };          // SeriesSeason.world
type EpisodeUses = { regions: string[]; factions: string[]; environments: string[]; glossary: string[] };
type SeriesPart = { id: string; title: string; kind: 'chapter' | 'storyline'; color?: string; note?: string; flashback?: boolean; splitInto?: string };
type StateFact = { id: string; subject: { castId?: string; entryId?: string; label: string }; kind: 'status'|'injury'|'location'|'relationship'|'secret'|'object'|'world'|'cliffhanger'; text: string; ends?: boolean; quote?: string; verified?: 'shown'|'not shown'|'unchecked'; storyTime?: string };
type EpisodeAfter = { at: string; by: 'rules'|'model'|'owner'; facts: StateFact[]; endLooks: Array<{ castId: string; lookId: string }>; checked: boolean };
type SeriesEpisode = { /* … */ uses?: EpisodeUses; parts?: SeriesPart[]; after?: EpisodeAfter; partOf?: { episodeId: string; partId: string };
  blueprint?: { text: string; fromHash: string; at: string };
  fidelity?: { at: string; model: string; scenes: Array<{ scene: number; score: number | null }>; total: number | null };
  chapters?: Array<{ partId: string; seconds: number }>;
  progress?: { at: string; steps: Record<'setup'|'script'|'world'|'concept'|'storyboard'|'filming'|'review'|'marketing'|'publishing', 'done'|'part'|'none'|'unknown'> };
  recap?: { text: string; clipIds: string[]; at: string }; teaser?: { text: string; at: string };
  storyTime?: { label: string; order: number };   // story order, next to release order
  setupOverride?: Partial<SeriesSetup>; cost?: { at: string; total: number } };
type CastMember = { /* … */ stages?: Array<{ fromSeasonId?: string; fromEpisodeId?: string; age?: string; descriptionAdd?: string; lookIds?: string[]; imageUrl?: string }> };
type SeriesEpisodeLink = { /* … */ storySoFar?: string; worldSlice?: WorldbuildingState; setup?: SeriesSetup; stages?: string[] };
type Promotion = { id: string; episodeId: string; kind: CastKind | 'region' | 'faction' | 'environment' | 'glossary'; name: string; payload: unknown; status: 'new'|'accepted'|'dismissed' };
type Relation = { id: string; a: string; b: string; kind: 'family'|'ally'|'rival'|'enemy'|'love'|'other'; fromEpisodeId?: string; untilEpisodeId?: string; note?: string };
```

- `readSeries` accepts versions 1 and 2 and returns version 2; old text goes to `worldbook.notes`; every new field has an empty default; nothing is deleted.
- `StoryBible` gets **no new key**. `seriesEpisode` exists (marked `set-in-app` in `src/scriptgen/fieldGuide.ts`); the link type is in `src/series`. Stage 3 runs `fieldRoundtrip.test.ts`, `fieldFiles.test.ts` and `kit.test.ts` to prove no generator rule moved; if one fails the repo rule applies (decide `written` / `planned` / `skipped`, change the master document in the same pull request).
- No new key on `ShotPrompt` or `ReferenceItem`: a Part is a range of scene numbers worked out from the script; the progress dots and fidelity live on the series episode.

## Stages

Every stage ends with: `npm test`, `npx tsc -p tsconfig.build.json --noEmit`, the page guide updated, tracker rows set, `npm run tasks`, and the UI looked at in dark and light at 1600 and 1024 wide (`node scripts/audit-ui-pages.mjs`). "Checked live" or "unit-tested only" is written into each tracker row.

### Part A: the base

**Stage 1: Series version 2, the structured world and the map (APP-1105).** Types and `readSeries` migration; the World step with tabs Universe, Places and map, Factions, Lore, Look, reusing the presets and chip lists in `src/data`; map picture (upload or drag, scaled to 2,048 px on the long side, JPEG 0.85), click to place a pin, a pin points to a region or place entry; season filter data model. `episodeFingerprint` for a series without world data keeps the exact old calculation (unit test) so no sent episode flips to "changed". **Measure first:** a fixture of 10 seasons, 300 episodes of 2,000 words, 60 cast pictures and a 2,048 px map; if the record passes 20 MB or a save takes over 300 ms, pictures move to a second store `series-media` with the same disk copy. Tests: migration keeps every field; pin place and move; scaling; fingerprint; disk-copy round trip; the fixture inside the limits. *Done when* an old series opens as before, the old world text is under Universe notes, and the owner can fill every tab, pin a map, reopen the app and find it all.

**Stage 2: Series page, list (CRUD) and Setup (APP-1111, APP-1112).** New sidebar entry **Series** (Simple and Pro mode, `workspaceNav.ts`) with `docs/pages/PAGE_SERIES.md`; the Microdrama tab keeps a link.
- *List page:* cards with cover, seasons, episodes, filmed count, last saved, status; search; filter (Active, Paused, Finished, Archived); **New series** (name, language, format, script mode, optional start from the open project or an imported story); **Open, Rename, Duplicate, Archive/Unarchive, Delete** (delete asks and says project folders stay on disk), **Export package, Import package**, **Attach existing projects** (pick saved projects, give each a season and episode number; the project gets a `seriesEpisode` link and its cast is offered to the series through `takeCast`).
- *Setup (step 0):* script mode; language; episode length; format (16:9, 9:16, others from `productionFormats.ts`); film look and style; picture model and resolution; video model, resolution and seconds per clip; voice mode, narrator, one voice per character; music card; quality preset; export target; context memory and continuity switches; spending limit toggle with amount; autonomous mode and pause rule; series folder and naming pattern. Each field comes from the same table as the project Setup page (read it first), with search in model dropdowns and greyed-out options with a reason, as plan 100 decided.
- *Timeline:* seasons collapsed, rows drawn only when on screen (no episode limit; checked with 300); columns for title, parts, nine progress dots, fidelity, story-so-far state.

Tests: list actions; duplicate copies the record and not the project folders; attach; setup inheritance order and the "from series / from you / set here" labels; the virtualised list draws at most 40 rows; the new page appears in Simple and Pro. *Done when* the owner can create, rename, duplicate, archive, delete and attach, and a new episode project starts with the series Setup values.

**Stage 3: the world goes into the project (APP-1106).** "World for this episode" box (suggest from the script by name, free); `worldSlice` replaces appending the whole world text; "Update world in the open project" (never overwrites an entry the owner edited in the project); `worldPromptText` in `seriesAi.ts`. Run the three generator tests. *Done when* episode 3's project shows only the entries it uses, with map regions where the owner pinned them.

**Stage 4: Parts and script modes plain / plain+blueprint (APP-1107).** Marker syntax and `parseParts` (no markers = no parts and nothing cut by length; the same title twice = one storyline; CRLF; marker inside a quote); parts strip; storyline filter; Storyboard and Filming "Part" chip read from the link; per-part writing; **Move to its own episode** and **Join back** (allowed until both are sent); break tools never cut a marker; **first test: Auteur accepts `[[part: x]]`**. Tests: parser, scene ranges after an edit, split and join leave the text identical. *Done when* a Ramayana episode shows Intro, Main story, Ending, a Game of Thrones episode shows two storylines, and split and join lose no text.

**Stage 5: story so far, look carry-over, continuity check (APP-1108).** `storySoFar` fold (a later fact replaces an earlier one on the same subject and kind; `ends` closes it); "What changed" panel (rules, free; or model with a quote for every fact, same "quote missing → not shown as proof" rule as `reviews.ts`; the owner confirms; unconfirmed facts go forward labelled "not confirmed"); `endLooks` and default start look; the story so far at the top of the episode, in the project's `plotBeats`, in writer prompts and in the link; a Review check "against the story so far" (dead person speaks, someone in two places, a secret used before it is revealed) with the existing `ReviewProblem` shape and "Add to Requests". *Done when* finishing episode 2, confirming the facts and opening episode 3 shows the story so far, carried looks and a warning for a dead character's line.

**Stage 6: promote new things (APP-1109).** `findNewThings` compares the project with the series by plain name; list "New in this episode: 2 places, 1 character, 3 terms" with Accept, Edit then accept, Not for the series; never replaces an existing picture or text ("Fill empty fields"); dismissed items are remembered; "Look again". No auto-accept switch (the owner chose "offer").

### Part B: the production loop

**Stage 7: Blueprint view (APP-1113).** "Open in Blueprint" makes the derived blueprint (rewrite to Auteur beats with a price line), opens it in Auteur Script Studio as a library script named `<Series> S01E08` (first step: read how the page loads text and add an "episode source" input), shows lint, audit and the co-writer; changes return to the plain script only as accepted change cards; a stale mark when the script changes; the `[CONTINUITY PROTOCOL]` section is filled from the locks and the story so far (read-only block, regenerated on open). Audit rule added: a dead character speaks. Tests: blueprint hash and stale; cards round trip; protocol block content; lint clean on a fixture.

**Stage 8: places with a stage and camera scores (APP-1114).** `PlaceStage` on place entries; "Attach a stage" (from the open project's Set Design scene), "Save this stage to the series place", scores from the project's score library; copy into a project on send and on "Update"; the 5 MB limit with a clear message; model files by path with a "missing file" note. First step: read how Set Design stores a scene in the project and whether it holds more than one. Tests: round trip of a scene JSON; an edited project stage is kept; size limit; missing model path.

**Stage 9: the footage check feeds the series (APP-1115).** Run the match report per scene or per cut; save `fidelity`; season trend; `verified` on facts; chapters from cue times; "Re-film this scene" jumps to the shot. Price line before every run; free alternative: manual cues. Tests: score formula (unchecked excluded), flags, chapter rules (00:00 first, at least three, at least 10 s apart), a part with no cue time gets no chapter.

**Stage 10: recap, teaser, intro, end card and theme (APP-1116).** *Recap:* "Previously on…" text of at most 20 seconds of narration from the story so far, plus a draft timeline that picks key clips from the previous episode (no new paid generation by default; optional new clips with a price line). *Teaser:* from the cliffhanger and open secrets. *Packaging:* intro clip, end card, theme music and a Brand Kit logo chosen on Setup; added to the episode's final cut. First step: choose the mechanism by reading the timeline and Brand Kit export; preferred is adding the clips to the project timeline when "Make the final cut" runs, proved by a test render. Tests: recap length limit, clip pick from the previous episode only, packaging added once.

**Stage 11: season run and progress dots (APP-1117).** *Dots:* the nine steps from each project's saved state (cached with a time on `episode.progress`, refreshed when the page opens for the visible rows and after Send or a finished shot; a missing folder shows "unknown", never "none"). *Run:* choose episodes, choose "write missing scripts" (price line), choose when to pause (never / before each step / before spending), set a cap; the run uses the existing autonomous runner one project at a time, stops at the cap or on error, can be stopped (parks the project as "Needs you", as the Projects page does) and resumed; a report at the end (done, paused, failed, cost). It never starts until the cap question is answered.

### Part C: growth

**Stage 12: publishing and cost (APP-1118).** Playlist per series; title pattern `S{season}E{episode} · {title}`; description template with chapters and "next episode" link; thumbnail style (frame from the cut + title text style); uses the existing YouTube prepare-draft and the rule "private upload, confirmation before every post". *Cost:* a series and season total and a per-episode line from the cost ledger (actual, with the estimate beside it) against the optional series budget. Tests: pattern rendering, playlist order by episode, cost sum, budget warning at 80 and 100 percent.

**Stage 13: time skips and search (APP-1119).** *Time skips:* `CastMember.stages` (age, wording added to the description, look list, optional face picture) from a season or an episode on; locks and carry-over read the stage in force; reuse the existing age and outfit types. *Search:* one box on the Series page searching scripts, parts, facts, world entries and cast (local, free, grouped; a result opens the episode at that line).

**Stage 14: chronology and relations (APP-1120).** *Chronology:* `storyTime` (a label and an order number) on episodes and parts, a flashback flag, a toggle on the timeline "Release order / Story order"; the story so far stays in release order (what viewers have seen) and a fact can carry a `storyTime`; v1 shows the two orders and warns only when two facts about the same subject have story times in the opposite order to their facts. *Relations:* edges between cast members with kind and an episode range, a graph (SVG) with a slider for the episode, suggestions from `relationship` facts that the owner accepts.

**Stage 15: package, MCP tools, guides, documents (APP-1110).** The series folder naming; export and import of the package (schema versioned, extended by every stage); MCP tools `series_world_get/save`, `series_setup_get/save`, `series_parts_get`, `series_state_get/save`, `series_promotions_list/accept`, `series_run_start/stop/status`, `series_fidelity_get`; updates to `PAGE_MICRODRAMA.md`, `PAGE_SERIES.md`, `CHANGELOG.md`; the MCP, Changelog and Design system pages read from the app, so no hand-written lists.

**Stage 16: Auteur-only mode (APP-1121), last.** Writer and novel-import prompts that produce Auteur Scripts; conversion of a plain series to Auteur (every episode keeps the plain text as a version); the continuity protocol block, Parts and the dead-character check work on the Auteur text; one text only. Not started until Blueprint view (Stage 7) has been used and the owner says so.

## Order, builds and agents

1 → 2 → 3 first (base, page, world). Then 4, 5, 6 can go to different agents (files: `partsParse.ts` and `EpisodesStep.tsx`; `storyState.ts` and `ReviewStep.tsx`; `promote.ts`). Stages 7 to 11 depend on 4 and 5; 8, 9 and 10 touch different files. 12 to 14 are independent of each other after 5. At most three agents at once, on tasks that share no files. Builds (one version each, annotated tag, tags local until the owner says push): after Stage 3, after Stage 6, after Stage 11, after Stage 15. Size, rough: 1 large, 2 large, 3 medium, 4 medium, 5 large, 6 small, 7 medium, 8 medium, 9 medium, 10 large, 11 large, 12 medium, 13 medium, 14 medium, 15 medium, 16 large.

## Risks and how they are handled

| Risk | Handling |
| --- | --- |
| The series record grows (hundreds of scripts, pictures, a map, stages) and every save rewrites it | Measured in Stage 1; pictures and stages move to `series-media` if the limits are passed |
| Upgrading marks every sent episode "changed" | The fingerprint of a series without world data stays the old one; unit test |
| A model writes wrong "story so far" facts | Every model fact needs a quote from the script; the owner confirms; unconfirmed facts are labelled |
| Prompts too long for the model | Only used entries, a character limit, a message saying what was cut |
| A split episode and its old project drift apart | The old episode is marked "changed since send"; join only before both are sent |
| Blueprint text goes out of step with the script | It is derived, hashed and marked stale; it reaches the script only through accepted cards |
| Auteur rejects the Part marker | Tested first in Stage 4; fallback described above |
| Series Setup drifts from the project Setup field table | One table; Stage 2 reads it as it is then (another session is changing it on 2026-12-26) |
| The season run spends money unexpectedly | A cap question is required, price lines, pause rule, stop and resume; never starts without a cap answer |
| Match report costs money and a model can be wrong | Price line first; "not checked" is never "missing"; manual cues are free |
| Progress dots show a wrong state when a folder moved | "unknown" is its own state; cached with a time |
| Large 3D model files | Saved by path, 5 MB limit for the JSON, a "missing file" message |
| The generator rule (`fieldGuide.ts`) | No new key on `ShotPrompt`, `ReferenceItem`, `StoryBible` or the world types; the three generator tests run in Stage 3 |
| Another session edits `src/series`, `SetupPhase.tsx` or the tracker | Work in the main folder after `git status`; stage own files; recheck free numbers (APP-1105 to 1121, O-341) against `origin/main` before the first commit |
| Paid models | Stages 1 to 4, 6, 8, 13 to 15 use no model. Models appear in 5, 7, 9, 10, 11 and 16; each has a stub-provider test and a line in the live checklist; "not checked live" is written in the tracker until it runs |

## Still to choose

Nothing blocks a start. Two small choices can wait until their stage: the wording of the thumbnail style choices (Stage 12) and whether the recap may generate new clips by default (Stage 10; this plan says no).

## Not in this plan

- Putting the whole world bible into the project's files (the project gets a slice).
- Syncing one series between two PCs at once (the package is a copy).
- Cutting a long novel into parts by length (the existing "Find breaks" cuts a story into episodes).
- A shared team edit of one series (the Team page is separate).

## Results

- **Record size (stage 1):** a series of 10 seasons and 300 episodes of 2,000 words each is about 3 MB of JSON; a save and a list take well under 100 ms in the memory store (test `seriesWorld.test.ts`). The 20 MB and 300 ms limits were not reached, so pictures stay in the one record and `series-media` was not needed. Cast pictures and a 2,048 px map were not in the fixture and are the next thing to watch.
- **Auteur and parts (stage 4):** the real linter accepts `[[part: x]]` in [EXECUTION] without an error, but the parser reads it as a beat of its own, so beat numbers shift and a camera warning appears. The blueprint therefore strips part markers and puts them back by beat position (the fallback in the plan).
- **Auteur parts, decided (follow-up):** in Auteur-only mode no marker is ever written into the script (the parser has no comment line inside [EXECUTION]). A part is an anchor in `episode.auteurParts`: the beat number and the first line of the beat it stands in front of, or the end. After a script edit the anchor follows its beat by that line, and stays at its number when the line is gone. The script text, the S numbers and the lint result are identical with and without parts (test `auteurParts.test.ts` runs the real parser and linter). Scenes of a part are its beat numbers, ranges are offsets into the script (CRLF safe), so the project link, the chapter times and the flashback check work as before. Limits: a part cannot be moved to its own episode in this mode; a plain to Auteur conversion places parts by their share of the script, which is an estimate.
- **Open in Auteur Script Studio (follow-up):** the button saves the Blueprint in the Auteur library as `<Series> S01E08 - Title` (folder: the series, tag: series), asks before replacing a script of that name, selects it on the page and shows the page; the clipboard stays as the fallback. Pure helpers in `auteurSave.ts` are unit-tested; the click itself was not tried in the app.
- **Set Design (stage 8):** a project holds one scene, not a list. The first used place gives the project its scene when it has none; a scene the owner built is kept and the series scene is returned as an alternative.
- **Final cut (stage 10):** there is no final-cut object, only `timelineClips`. The packaging logic is generic over a small clip type; the app timeline call is not wired.
- **Cost (stage 12):** only the open project's usage ledger can be read; other episodes show their saved cost or "not read yet".
- **Progress dots (stage 11):** `project:statSummary` now also says whether a project has a script and a world; the other steps show "unknown", never "not started".
- **Auteur-only mode (stage 16):** conversion is all or nothing and keeps the plain text. Parts are not read from an Auteur Script yet.
- **Checked live:** the Series page in the browser pane (list, new series, Setup, World book with a template, timeline with 300 episodes and 17 rows drawn). **Not checked:** every panel of stages 3 to 12, Send with a real folder, the footage check, the season run, YouTube drafts, the packaged app.
- **Follow-up (intro, cost):** the intro and end card are put on the project timeline by Make the draft timeline and into the export of an episode project (`timelineBridge.ts`, idempotent, unit-tested on the real clip type). Other episodes' costs are read from their folders (`project:statSummary` sends the ledger in groups and the project rates; `usageReading.ts` prices them). The season run counts the change in the project's ledger over the autonomous run. Electron-only parts were not run live.

### Live pass in the desktop editor, 2026-12-27

An isolated desktop editor (clean profile, the worktree's dev server, a stand-in for the Gemini text model) was driven over CDP.

- **Send into the series folder works:** `S01E01 - The Gate` was made inside the series folder. The project had the world slice (only the used entries, with the pin position), the Setup values (language, 480p, 16:9 and the draft and pause rule in the project Setup prefs) and the parts in its link.
- **Progress dots read from a real project:** Script and World done, Concept, Storyboard and Filming not started, the others unknown.
- **Auteur hand-over works:** the Blueprint was saved into the Auteur library as "Live Iron Crown S01E01 - The Gate" and the page opened.
- **Panels:** every step of the Series page opens with seeded data and no console error; the Episodes, After the episode (four tabs), Recap, Publishing and cost, Cast over time and World (place stages) panels respond to clicks. Story so far, the carried look and the dead-speaker check ran in the browser.
- **Season run, what the live pass found and fixed:** (1) Send always jumped to Project work, which unmounted the run: Send and open now stay on the page. (2) The autonomous run needs a shot list and an episode project has none: a "Shots" step now breaks the script into shots with the app's own question and waits until the project has saved them (checked: 2 shots saved with the stand-in model). (3) `autonomousRun.run` only starts a queue and returns, so the season run thought the episode was done at once: the bridge now waits for the projects to be done or held, and a held run ends the step with its reason. (4) The autonomous run needs Project work on screen, so the run state moved out of the page into `seasonRunStore` and the page shows it again when you come back. (5) A run that stops before making anything is no longer charged the planning number.
- **What the clean profile could not do:** the autonomous run reached the storyboard and stopped with "Image generation failed" because the profile has no image provider. A run that goes all the way to clips, the footage check (needs a Gemini key and a video) and a YouTube draft were not exercised. Nothing was spent.

### Live passes in the installed app, 2026-12-28 and 2026-12-29

The installed app (4.0.14 to 4.0.20, real profile, hosted VEO Studio picture and video models, text model Claude Code agent for the test) was driven over CDP.

- **Two test series, 3 seasons each:** the first (QA Realm, 9 episodes) and the second (Lantern Quay, 10 episodes). In the second, 9 episodes were filmed through the Season run, each with a final video; episode 10 has a script and an empty project only.
- **Seen working:** the Season run from a plan, the Send step into the series folder, the shots step, the autonomous run to clips and the final render, the run folder with its report, both pause rules (Before each step, Before spending), the held-run display with Resume on the Season run page, the stopped run, the Cast picture button, the folder-name warning, the run form kept when the page is left.
- **Found and fixed on the way:** APP-1132 to APP-1142 (4.0.14 to 4.0.17) and APP-1149 to APP-1151 (4.0.19 and 4.0.20): a run filming the wrong project, a run marked Done with nothing filmed, the pause rule ignored, a shared folder name, the held run not followed, a missing script never written, and finished videos named after another project.
- **Not seen live:** the exact stop message when the editor cannot switch to the episode's project (APP-1136, unit-tested only); a real price for VEO Studio calls (they are unpriced, so the run counts the planning number until the owner types a rate on the Cost page); the footage check, the intro and end card in an export, and the Read the costs button against a project's Cost page were not looked at in these runs.
- **A limit of the hosted model:** VEO Studio refuses a clip when the picture shows a child (PUBLIC_ERROR_MINOR). Test stories that must film every shot need adult characters.
