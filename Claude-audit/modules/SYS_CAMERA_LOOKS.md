# SYS_CAMERA_LOOKS

## What it is for

The knowledge registry: one list of shot types, lenses, movements, light, composition, weather and more, with other names, prompt words and rules for choices that do not fit together.

One place for the words and ids of shot types, lenses, cameras, lights, movements, film looks and picture styles.

Own lenses, own camera movements and saved looks.

One set of camera words, feel lines, advice notes and rule checks for all pages.

Keep the user's own custom looks as a file beside the app data as well as in browser storage.

Developer tools that make look pictures and tiles and test whether a look shapes a render.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_CAMERA_LOOKS-01 | Find an entry by its id, name or another common name | Fully implemented | KEEP | Agents and pages can use normal wording and get the same entry. | src/knowledge/registry.ts:59, src/knowledge/registry.ts:63 |
| FT-SYS_CAMERA_LOOKS-02 | Warn when two choices for a shot work against each other | Fully implemented | KEEP | The rules are data and the shot panel shows them. | src/knowledge/registry.ts:87, src/knowledge/registry.ts:118, src/components/ShotLookPanel.tsx:1 |
| FT-SYS_CAMERA_LOOKS-03 | Give the Director the full list of allowed words | Fully implemented | KEEP | The list comes from the libraries, so it cannot fall behind. | src/knowledge/registry.ts:135, src/utils/directorAgent.ts:48 |
| FT-SYS_CAMERA_LOOKS-04 | Add composition, weather, eyeline and lens words to picture and video prompts | Fully implemented | KEEP | The words are used by the picture and clip steps and are not added twice. | src/knowledge/registry.ts:156, src/knowledge/registry.ts:184, src/knowledge/registry.ts:200 |
| FT-SYS_CAMERA_LOOKS-05 | A document that says where each kind of knowledge is used | Fully implemented | KEEP | It is made from the registry and a test keeps it up to date. | src/knowledge/coverageDoc.ts:5, src/knowledge/coverageDoc.ts:23 |
| FT-SYS_CAMERA_LOOKS-06 | Give the same words for a lens, shot type or movement on every page | Partially implemented | IMPROVE | The words are in one place and are shared, but some shot types also carry a lens, which fights the lens the user picked. | src/data/promptPhrases.ts:5-120, src/services/cameraPromptCompiler.ts:31-35, src/workspaces/ProjectHubWorkspace.tsx:1841-1855 |
| FT-SYS_CAMERA_LOOKS-07 | Check the camera rules and warn | Fully implemented | KEEP | One rule list is used by the Director, the storyboard check and the review, and it never blocks. | src/data/cameraRules.ts:1, src/services/cameraRuleChecks.ts:2, src/workspaces/project-hub/useDirectorPhase.ts:68 |
| FT-SYS_CAMERA_LOOKS-08 | Choose from 150 picture looks and the film looks | Partially implemented | IMPROVE | The film looks keep names out of prompts, but three picture looks still name a studio or an artist. | src/data/styleData.ts:221, src/data/styleData.ts:239, src/data/styleData.ts:251, src/data/filmLookData.ts:1 |
| FT-SYS_CAMERA_LOOKS-09 | Add, use and remove own lenses | Fully implemented | KEEP | Checked for length and double names, and a failed save is reported. | src/services/customLenses.ts:89, src/components/MyLensesControl.tsx |
| FT-SYS_CAMERA_LOOKS-10 | Add, use and remove own camera movements | Fully implemented | KEEP | Same rules as lenses, and they reach the prompt. | src/services/customMovements.ts:88, src/components/MyMovementsControl.tsx |
| FT-SYS_CAMERA_LOOKS-11 | Save a look by name and pick one of the last five | Partially implemented | IMPROVE | Works, but it says saved even when the storage refused it. | src/services/savedLooks.ts:58, src/services/savedLooks.ts:50, src/components/SavedLooksBar.tsx |
| FT-SYS_CAMERA_LOOKS-12 | Get camera words for movement, second movement, lens and shot type | Fully implemented | KEEP | One compiler feeds Create Videos, Filming and the node page. | src/services/cameraPromptCompiler.ts:1, src/services/cameraMovementPrompt.ts:1, src/components/CameraFeelControls.tsx:1 |
| FT-SYS_CAMERA_LOOKS-13 | See notes when camera choices fight each other | Fully implemented | KEEP | Probe: no false note in 72 single presets or 5112 pairs; notes only advise, as decided. | src/services/cameraLint.ts:1, src/services/cameraRuleChecks.ts:1, src/components/CameraAdviceNotes.tsx:1 |
| FT-SYS_CAMERA_LOOKS-14 | Check pictures for film look drift | Fully implemented | KEEP | Runs on the computer without a paid call and names the shots that differ. | src/components/FilmLookDriftCheck.tsx:8, src/services/filmLookDrift.ts:1, src/workspaces/project-hub/ScriptPhase.tsx:1026 |
| FT-SYS_CAMERA_LOOKS-15 | Save custom looks for reuse in other projects and restore them when browser storage is empty | Fully implemented | KEEP | Traced from the look page to the file and back. | electron/look-library.js, src/data/loreGuide.ts:233-272, src/components/ProjectWorldbuildingPanel.tsx:529 |
| FT-SYS_CAMERA_LOOKS-16 | Make one picture per look and camera setting, with dry run and resume | Unable to verify | KEEP | Paid calls, not run. | scripts/look-tools/generate-pictures.mjs:1, scripts/look-tools/generate-camera-pictures.mjs:1 |
| FT-SYS_CAMERA_LOOKS-17 | Crop pictures into app tiles | Unable to verify | KEEP | Read only. | scripts/look-tools/make-tiles.mjs:1 |
| FT-SYS_CAMERA_LOOKS-18 | Render test a look in a scratch project | Unable to verify | KEEP | It makes sure the scratch project is open before each paid call. | scripts/look-tools/render-test.mjs:49 |
| FT-SYS_CAMERA_LOOKS-19 | Render film looks on fixed scenes | Broken | IMPROVE | It has no scratch project guard and replaces the open project's shots. | scripts/look-tools/film-look-test-set.mjs:45 |
| FT-SYS_CAMERA_LOOKS-20 | Check a packaged editor over the debugging port and the continuity review activity | Unable to verify | KEEP | Read only. | scripts/look-tools/cdp.mjs:1, scripts/look-tools/review-activity-check.mjs:1 |

## How data moves

- In: the preset lists in src/data. Nothing is saved. Out: prompt words, warnings and word lists for the storyboard, filming, director, script generator and agent tools.
- Fixed lists give words by id. The Images page, the storyboard, filming, Node Space and the Video page put the words into prompts. The Script Generator takes the ids from the same files.
- All three lists stay in the app's local storage and are shared by all projects on this PC.
- In: preset ids and feel values from the shot or page. Out: short text lines added to the prompt, and notes on screen. Nothing is saved here; the ids are saved on the shot or in the page preferences.
- Look list from the worldbuilding panel goes to localStorage and by IPC to a JSON file in the app's user data folder.
- Look data from src/data goes to the running editor's tool API; frames come back into a work folder and tiles into src/assets/styles/looks.

## Works well, keep

- Reads the libraries where they live and does not copy them
- Plain functions with no pictures or screens, so tests and agent tools use the same code
- The words live in one plain file that tests and pages share.
- A painted project removes lens and photo words from the prompt.
- Film look names that are trademarks are labels only.
- Damaged stored lists are cleaned entry by entry
- Good tests
- Checks are plain rules, so they are free and repeatable.
- Well covered by tests.
- The file copy is a fallback if browser storage is cleared
- The token is never printed or saved
- Dry run and resume

## In use

- The user can read the final prompt before making the picture, so the double lens can be seen there.

## Missing

- The Series cast looks and place words are not part of the conflict checks
- A test that a shot type never names a lens, a genre or a picture style.
- A test that no look prompt names a studio or an artist.
- Export and import of own lenses, movements and looks
- A small moving preview of each camera movement next to its name.
- A confirm or cost line before paid runs in every script

## Improvements, best first

- Show the same conflict warnings on the Microdrama prompt builder, which has its own lens and look lists
- Take the lens and the picture style out of the shot type words.
- Describe the three looks without names.
- Return an error from saveNamedLook when the write fails, as the lens and movement helpers do
- Show a typed focal length and a chosen lens preset together, so a clash is visible.
- Say when the file copy drops looks or pictures over its limits
- Use ensureScratchProject in the film look test set

## Tests

- registry.test.ts and coverageDoc.test.ts cover finding, conflicts and the document. Nothing important seemed missing.
- Tests check ids, names, pictures and that a lens id matches its own number. They do not check that shot type words are free of lens words.
- customLenses, customMovements and savedLooks each have a test file.
- cameraAdvice, cameraFeelPrompt, cameraLint, cameraMovementPrompt, cameraPromptCompiler and cameraRuleChecks have tests. I ran cameraRuleChecks: 14 of 14 pass. ShotLookPanel has none.
- electron/look-library.test.js (not opened).
- lookData.test.mjs covers reading the look list and connection (by name); no test covers the scratch project guard.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0402 | P2 | Some shot types add their own lens and picture style, which fights the lens the user chose | confirmed | src/data/promptPhrases.ts:8 |
| F-0625 | P3 | The film look test script replaces the shot list of whatever project is open | partly right | scripts/look-tools/film-look-test-set.mjs:45 |
| F-0626 | P3 | Three looks name a studio or an artist in the prompt, against the owner's rule | one reader only | src/data/styleData.ts:221 |
| F-0627 | P3 | Own style presets and saved looks can fail to save without telling the user | one reader only | src/services/savedLooks.ts:50 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
