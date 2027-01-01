# SERIES

## What it is for

Here only: the World book tab of a series, which reuses the World panel.

One place for a whole show: its world, cast, seasons, episode plans and scripts, what is true in the story so far, and the way each episode becomes its own project, is filmed, checked, exported and prepared for YouTube.

Series, cast, episode, world and state tools, including paid text-model help.

Plan series, seasons and episodes and send episodes to Project work (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SERIES-01 | Write the world book of a whole series | Partially implemented | IMPROVE | Everything saves, but each letter waits for a save and a fresh read from disk, so quick changes can be lost. | src/series/WorldStep.tsx:19, 30-43, src/series/SeriesBuilder.tsx:94-97, src/series/useSeries.ts:21-31, src/series/store.ts:67-73 |
| FT-SERIES-02 | Make, open, rename, duplicate, archive, delete, search and filter series | Fully implemented | KEEP | Each button changes the saved record through one queue, and deleting asks first. | src/series/SeriesListPage.tsx:101, src/series/SeriesListPage.tsx:171, src/series/listModel.ts:36, src/series/store.ts:51 |
| FT-SERIES-03 | New series form (language, format, script mode, start from empty, open project or story) | Partially implemented | IMPROVE | It makes a series, but it replaces the open project's language, offers languages the script writer does not know, and never opens the Story step it promises. | src/series/SeriesListPage.tsx:33, src/series/SeriesListPage.tsx:42, src/series/SeriesListPage.tsx:146 |
| FT-SERIES-04 | Back up, export, import and restore a series | Fully implemented | KEEP | A series that is already here and differs is never replaced; the file comes in as a copy. | src/series/packageFile.ts:14, src/series/packageFile.ts:56, src/series/store.ts:92 |
| FT-SERIES-05 | Attach projects that already exist | Fully implemented | KEEP | Chosen projects get a season and episode, and skipped ones are named. | src/series/SeriesListPage.tsx:65, src/series/listModel.ts:54 |
| FT-SERIES-06 | Series Setup: language, format, look, models, sizes, quality, export target, context memory, continuity, run mode, pause rule | Fully implemented | KEEP | These values are written into the new project and its saved preferences. | src/series/setupMap.ts:78, src/series/SeriesBuilder.tsx:144 |
| FT-SERIES-07 | Series Setup: spending limit, frame chaining, voice mode, narrator, one voice per character, kind of music | UI only | IMPROVE | They are saved with the series, but the function that fills a project never reads them. | src/series/setupMap.ts:35, src/series/setupMap.ts:44, src/series/setupMap.ts:78 |
| FT-SERIES-08 | Series folder and folder name pattern | Partially implemented | IMPROVE | It works only when the path is typed by hand; the folder chosen at the first send is not remembered and there is no Browse button. | src/series/SetupStep.tsx:90, src/series/sendEpisode.ts:77, src/series/SeriesBuilder.tsx:128 |
| FT-SERIES-09 | Change the script mode of the series (plain, plain with Blueprint, Auteur) | Partially implemented | IMPROVE | It converts, but it writes back an old copy of the series and drops paid results when one episode fails. | src/series/SetupStep.tsx:32, src/series/auteurMode.ts:56 |
| FT-SERIES-10 | Import a story file, report on it, find episode breaks, plan a season | Fully implemented | KEEP | There is a free way and a paid way with the price beside it, and written episodes are not replaced. | src/series/StoryStep.tsx:82, src/series/StoryStep.tsx:107, src/series/StoryStep.tsx:110, src/series/episodeBreaks.ts:119 |
| FT-SERIES-11 | Cast: people, places and props with looks, fixed words, voice, profile and picture | Fully implemented | IMPROVE | All of it reaches a project, but nothing warns when a cast member has no picture. | src/series/CastStep.tsx:90, src/series/makeCastPicture.ts:9, src/series/sendEpisode.ts:17 |
| FT-SERIES-12 | Take the cast from the open project | Fully implemented | KEEP | It fills empty fields, copies pictures into the series and says which ones could not be read. | src/series/series.ts:87, src/series/CastStep.tsx:96 |
| FT-SERIES-13 | World book, map picture with pins, entries by season | Partially implemented | IMPROVE | The data reaches projects, but the text boxes save on every key and wait for the disk, so typing is unsafe. | src/series/WorldStep.tsx:15, src/series/WorldMapPicture.tsx:26, src/series/worldbook.ts:115 |
| FT-SERIES-14 | Season grid: seasons, episodes, beats, breaks and paywall point | Partially implemented | EXPAND | Adding, editing and deleting episodes works, but a season cannot be renamed or deleted and nothing can be reordered. | src/series/SeasonStep.tsx:75, src/series/SeasonStep.tsx:92, src/series/episodeBreaks.ts:90 |
| FT-SERIES-15 | Season timeline with nine progress dots for each episode | Fully implemented | KEEP | Progress is read from the real project folders, a few at a time, and an unreadable project shows as unknown. | src/series/SeasonTimeline.tsx:16, src/series/progress.ts:43, src/series/progressRead.ts:27 |
| FT-SERIES-16 | Write an episode script, choose looks by scene, pick world entries, check the script | Fully implemented | IMPROVE | It works and saves, but the question to the model leaves out the story so far and always asks for a vertical micro drama. | src/series/EpisodesStep.tsx:45, src/series/EpisodesStep.tsx:73, src/series/EpisodeWorldBox.tsx:11, src/series/seriesAi.ts:119 |
| FT-SERIES-17 | Parts of an episode: marker, rename, show one part, move to its own episode, join back | Partially implemented | IMPROVE | Moving and joining are careful, but a new marker can land in a different place from the one shown. | src/series/PartsStrip.tsx:12, src/series/parts.ts:120, src/series/parts.ts:169 |
| FT-SERIES-18 | Blueprint view, change a card, open in Auteur Script Studio | Fully implemented | KEEP | An offered change is shown first and only accepted by the owner. | src/series/BlueprintPanel.tsx:65, src/series/blueprint.ts:111, src/series/auteurSave.ts:35 |
| FT-SERIES-19 | Send an episode to Project work as its own project, remake it, open it | Partially implemented | IMPROVE | A real project with script, cast, world and locks is made, but every one is marked as a vertical micro drama and time skips and carried looks are lost. | src/series/SeriesBuilder.tsx:119, src/series/sendEpisode.ts:109, src/App.tsx:3744 |
| FT-SERIES-20 | Update the open project after a change in the series, and Make the final | Fully implemented | IMPROVE | Locks and looks are refreshed without touching shots, but the changed warning stays on and the final is always 1080p. | src/series/SeriesBuilder.tsx:152, src/series/SeriesBuilder.tsx:159, src/series/sendEpisode.ts:153 |
| FT-SERIES-21 | Continuity locks on each shot, with a count of shots that use them | Fully implemented | KEEP | Fixed words travel with the project and the side panel shows how many shots use them unchanged. | src/series/continuityLocks.ts:20, src/series/EpisodePanel.tsx:29 |
| FT-SERIES-22 | Rules and AI review of script, storyboard and cut, with fixes and requests | Partially implemented | IMPROVE | It works, but the storyboard review calls every format other than Microdrama a must-fix problem. | src/series/reviews.ts:19, src/series/reviews.ts:35, src/series/ReviewStep.tsx:47 |
| FT-SERIES-23 | What changed: find, accept, edit and confirm facts after an episode | Partially implemented | IMPROVE | Facts carry a checked proof line, but found facts stay on screen for the next episode and an edited name keeps the old person. | src/series/FactsPanel.tsx:41, src/series/storyState.ts:27, src/series/afterHelpers.ts:23 |
| FT-SERIES-24 | Use the last look at the start of the next episode | Disconnected | IMPROVE | The look is saved, but only the Blueprint reads it; the episode project does not. | src/series/FactsPanel.tsx:97, src/series/storyState.ts:103, src/series/blueprint.ts:32 |
| FT-SERIES-25 | Story so far panel and check against it | Partially implemented | IMPROVE | It catches a dead speaker and two places at once, but a told secret never closes. | src/series/StorySoFarPanel.tsx:15, src/series/storyState.ts:216 |
| FT-SERIES-26 | Take new characters, places and terms from an episode into the series | Fully implemented | KEEP | Everything is offered one by one and nothing in the series is replaced, as the owner asked. | src/series/PromotePanel.tsx:37, src/series/promote.ts:65 |
| FT-SERIES-27 | Footage check, fidelity score and trend | Fully implemented | IMPROVE | The result is saved with the episode, but the owner must find the finished video file by hand. | src/series/FootageCheckPanel.tsx:28, src/series/fidelity.ts:31, src/series/fidelity.ts:70 |
| FT-SERIES-28 | YouTube chapters from the parts | Fully implemented | KEEP | Times are checked against the YouTube rules and go into the description. | src/series/ChaptersPanel.tsx:11, src/series/fidelity.ts:112, src/series/publishDraft.ts:21 |
| FT-SERIES-29 | Time skips: age, words, looks and picture from a season or episode on | Disconnected | IMPROVE | The table saves, but the function that applies a stage is called only by tests. | src/series/StagesTable.tsx:62, src/series/timeSkips.ts:53, src/series/timeSkips.ts:60 |
| FT-SERIES-30 | Story time beside release order, with flashbacks and warnings | Fully implemented | KEEP | The order is saved and checked. | src/series/ChronologyTable.tsx:10, src/series/chronology.ts:50, src/series/castTimeOps.ts:33 |
| FT-SERIES-31 | Relationship graph that changes by episode | Fully implemented | KEEP | Relations can be added by hand or offered from facts, and the view follows the episode. | src/series/RelationGraph.tsx:17, src/series/relations.ts:18, src/series/relations.ts:61 |
| FT-SERIES-32 | Search across the whole series | Fully implemented | KEEP | It searches scripts, facts, cast and world and opens the episode of a hit. | src/series/SeriesSearchBox.tsx:6, src/series/search.ts:38, src/series/search.ts:72 |
| FT-SERIES-33 | A 3D stage and camera scores kept with a place | Fully implemented | KEEP | The stage goes into a new project and an existing scene of the owner is not overwritten. | src/series/PlaceStagePanel.tsx:10, src/series/stageGlue.ts:37, src/series/SeriesBuilder.tsx:137 |
| FT-SERIES-34 | Recap text and clips, and a teaser | Partially implemented | IMPROVE | Text and clip choice are saved, but the recap is never put into any cut. | src/series/RecapStep.tsx:16, src/series/packaging.ts:55, src/series/timelineBridge.ts:45 |
| FT-SERIES-35 | Series intro and end card | Partially implemented | IMPROVE | The Export page adds them correctly by hand, but the automatic final render uses the wrong length. | src/App.tsx:1213, src/series/timelineBridge.ts:43, src/services/autonomousFinish.ts:194 |
| FT-SERIES-36 | Series theme music | UI only | IMPROVE | The file path is saved and used nowhere. | src/series/PackagingPanel.tsx:14, src/series/typesExtra.ts:112 |
| FT-SERIES-37 | Season run: many episodes in one go with a limit and pauses | Partially implemented | IMPROVE | It really makes whole episodes, but the limit is not kept inside an episode and a failed step cannot be resumed. | src/series/SeasonRunStep.tsx:79, src/series/seasonRun.ts:86, src/series/seasonRunStore.ts:32 |
| FT-SERIES-38 | Cost per episode, season and series, with a budget that warns | Partially implemented | IMPROVE | Costs come from the real project ledger and unknown prices are named, but older remakes are not counted. | src/series/CostPanel.tsx:16, src/series/progressRead.ts:10, src/series/usageReading.ts:45 |
| FT-SERIES-39 | YouTube title and description patterns and Fill in the form | Fully implemented | IMPROVE | The form of the open project is filled after a confirm and nothing is uploaded; the summary text comes from planning notes. | src/series/PublishStep.tsx:27, src/series/publishDraft.ts:9 |
| FT-SERIES-40 | Playlist name and thumbnail style | UI only | IMPROVE | Both are saved, but no upload uses the playlist and nothing makes a thumbnail. | src/series/PublishStep.tsx:41, src/series/PublishStep.tsx:47, src/series/publish.ts:44 |
| FT-SERIES-41 | Read and save series, cast, episodes, breaks, world entries and state | Unable to verify | KEEP | Tool code read; the series store was not traced. | src/mcp/modules/seriesTools.ts:73-163, src/mcp/modules/seriesUniverseTools.ts |
| FT-SERIES-42 | Ask the text model to report, plan, write or check | Unable to verify | KEEP | Marked paid and guarded; it asks for consent even for a free local model. | src/mcp/modules/seriesTools.ts:164 |
| FT-SERIES-43 | Send an episode to Project work | Fully implemented | KEEP | The button calls the send action; the written project was not re-checked. | src/series/SeriesBuilder.tsx:216 |
| FT-SERIES-44 | Create, rename, duplicate, archive, delete, export and import series | Unable to verify | KEEP | Not traced. | docs/pages/PAGE_SERIES.md |

## How data moves

- Panel -> store.update (reads all series, writes one) -> notify -> all series read again -> the page is drawn again.
- In: story files (EPUB, DOCX, PDF, TXT), pasted text, the open project (script, references, world, shots, Set Design stage, usage ledger), the project folders on disk for progress and cost, and answers of the chosen text model. Saved: one record for each series in the browser database 'ai-video-series', written one change after the other, with a copy on disk; the open series in local storage; Setup defaults in local storage. Out: a new project folder for each episode (story bible, cast as references, locks, world part, setup preferences), a stage for Set Design, scripts to the Auteur Script Studio library, requests to Review, the intro and end card on the Export page, and the YouTube form of the open project. Backup and package files are saved where the owner chooses.
- Series library records in and out; text goes to the model chosen in Settings.
- Series data becomes one project per episode in the series folder.

## Works well, keep

- Changes are queued, so two saves do not write at the same time.
- All changes to a series go through one queue that reads the newest record first, so two saves do not overwrite each other
- A backup or package never replaces a series that is already here
- Facts found by a model keep a proof line only when that line really stands in the script
- New things are only offered, and locks or world entries are never replaced without the owner
- Unknown prices are named and never counted as zero
- A place's stage never overwrites a 3D scene the owner made in the project
- Most AI buttons show the model and price, and there is a free way next to many of them
- The pure logic has wide test cover
- Quotes not found in the text are not returned as proof.

## In use

- Twelve step buttons in one row plus a side panel is a lot for one person; the order is clear but there is no 'what is next' hint
- Empty states are written in plain words nearly everywhere
- The Season run keeps going when the page is left and shows why a project's run is waiting, with its own Resume button
- Text boxes made with the shared Field part are safe to type in; the World book, model, folder and folder name boxes are not
- Without a series folder, every episode of a season run opens a folder window, so it cannot run unattended
- Sending an episode saves and closes the open project first, which is said in the message afterwards

## Overlaps

- **MICRODRAMA**: Both write micro drama scripts and share the script checklist; every series project is marked as a micro drama Suggestion: Keep both pages, share the checklist as now, and let the series choose its format so the vertical rules belong to Microdrama only (src/series/ChecklistPanel.tsx:8, src/workspaces/MicrodramaWorkspace.tsx:357, src/series/sendEpisode.ts:122)
- **PROJECT**: The Series Setup repeats the fields of Project Setup with its own option lists Suggestion: Share one list of fields and options, so a field cannot exist on one page and do nothing (src/series/setupMap.ts:25, src/workspaces/project-hub/SetupPhase.tsx:455)
- **SYS_AUTONOMOUS**: The season run has its own steps, limit and pause on top of the project's autonomous run Suggestion: Keep the season run as the list of episodes, and put the money limit in the one place that spends (src/series/seasonRun.ts:86, src/services/autonomousProject.ts:140)

## Missing

- Lore suggestions and look tools are not offered in the series version
- Rename, delete or reorder a season, and reorder episodes
- Add a fact by hand, and mark by hand that a fact ends something or that a secret is told
- A Browse button for the series folder and for intro, end card and theme files
- A warning before sending when cast members have no picture
- The recap as real clips with a spoken voice in the cut
- Thumbnail making and playlist use at upload
- A way to go to the next season with the last season's cliffhanger in the script question
- A price shown before a season run that comes from the real shot count and the chosen models

## Improvements, best first

- Keep the typed text in the page and save after a short pause, as the other Series fields already do with onSave
- Give the project's autonomous run a hard limit from the season run and check it before every group of paid pictures and clips
- Use the packaged timeline for the length of the automatic final render
- Build each episode from the cast with its stage and carried looks applied, in one function used by project, script question, review and Blueprint
- Take format, wording and review rules from the series format instead of the fixed vertical text
- Write every Setup field into the project or take it off the page
- Remember the folder chosen at the first send as the series folder and make the episode folder inside it
- Give the World book its own draft state and save after a short pause
- Put the found facts and other page state under a key with the episode id
- Let a failed step of a season run be tried again with Resume
- Skip the paid gate when the chosen model is free.

## Tests

- The store is tested. The world tab with a slow save is not.
- About 34 test files cover the pure functions (progress run, story state, parts, setup map, packaging, publish, relations and more); four of them were run here and all 42 tests pass. No test opens a screen, and none checks that a Setup field, a time skip or a carried look arrives in the finished project, which is where the biggest faults are.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0006 | P0 | The spending limit of a season run does not hold inside an episode | confirmed | src/series/SeasonRunStep.tsx:102 |
| F-0073 | P1 | A 16:9 series is still written, directed and reviewed as a vertical micro drama | confirmed | src/series/sendEpisode.ts:122 |
| F-0074 | P1 | The series folder chosen at the first send is not remembered | confirmed | src/series/SeriesBuilder.tsx:128 |
| F-0075 | P1 | 'Limit spending' and 'Amount per episode' in the Series Setup never stop anything | confirmed | src/series/setupMap.ts:45 |
| F-0076 | P1 | Voice mode, narrator, frame chaining, one voice and the kind of music in the Series Setup do nothing | confirmed | src/series/setupMap.ts:78 |
| F-0077 | P1 | 'Use at the start of the next episode' does not change the next episode project | confirmed | src/series/storyState.ts:103 |
| F-0078 | P1 | Time skips (age, look and picture by season) never reach an episode project | confirmed | src/series/timeSkips.ts:60 |
| F-0079 | P1 | Typing in the World book and some Setup boxes can lose letters and move the cursor | confirmed | src/series/WorldStep.tsx:19 |
| F-0080 | P1 | The automatic final video of a series episode loses its ending when the series has an intro or end card | confirmed | src/services/autonomousFinish.ts:194 |
| F-0342 | P2 | Changing who a fact is about keeps the old person underneath | one reader only | src/series/afterHelpers.ts:25 |
| F-0343 | P2 | Facts that were found but not accepted move to the next episode | confirmed | src/series/FactsPanel.tsx:43 |
| F-0344 | P2 | A new part marker lands in a different place from the one shown | one reader only | src/series/PartsStrip.tsx:12 |
| F-0345 | P2 | The cost of older versions of an episode is not counted | one reader only | src/series/progressRead.ts:10 |
| F-0346 | P2 | Playlist, thumbnail style and theme music are saved but used nowhere | one reader only | src/series/PublishStep.tsx:41 |
| F-0347 | P2 | 'Press Resume' after a failed step of a season run cannot work | confirmed | src/series/seasonRun.ts:118 |
| F-0348 | P2 | A second season run can start while the first one is still working | confirmed | src/series/SeasonRunStep.tsx:42 |
| F-0349 | P2 | The season run writes plain scripts in an Auteur-only series | confirmed | src/series/SeasonRunStep.tsx:91 |
| F-0350 | P2 | Cast members without a picture get a new face, and a new cost, in every episode | one reader only | src/series/sendEpisode.ts:17 |
| F-0351 | P2 | The language is kept in two places that can differ | confirmed | src/series/sendEpisode.ts:129 |
| F-0352 | P2 | The script writer is not told the story so far | one reader only | src/series/seriesAi.ts:119 |
| F-0353 | P2 | The New series form changes the project language and does not open the Story step | one reader only | src/series/SeriesListPage.tsx:42 |
| F-0354 | P2 | Changing the script mode puts back an old copy of the series | confirmed | src/series/SetupStep.tsx:43 |
| F-0355 | P2 | A secret stays open after it is told, so later episodes get a false must-fix problem | one reader only | src/series/storyState.ts:79 |
| F-0356 | P2 | The recap is promised in the final cut but is never added | one reader only | src/series/timelineBridge.ts:45 |
| F-0357 | P2 | A changed series intro is ignored once the old one was put on the timeline | one reader only | src/series/timelineBridge.ts:47 |
| F-0609 | P3 | 'The series has changed since this episode was sent' stays after the project was updated | one reader only | src/series/EpisodePanel.tsx:39 |
| F-0610 | P3 | The intro is placed on a sound track when the first clip in the list is sound | one reader only | src/series/packaging.ts:57 |
| F-0611 | P3 | No test checks that series choices arrive in the finished project | one reader only | src/series/setupMap.ts:25 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
