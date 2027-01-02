# PROJECT

## What it is for

Here: the World step of Project work, the setup rules, and the small help and brand kit panels in Concept.

The main film pipeline on one page: settings, script, world, concept pictures, directing, scene wall, storyboard, filming, review, marketing and publishing for the open film.

The main film pipeline page. In this unit: Setup (choices for the whole project), Script (write, import, analyse, fix), Concept (reference pictures of people, places, props and products), Director (an AI plan of shots) and Marketing (posters, thumbnails, publishing).

The Project page takes a film from script to finished shots. My files hold these parts: script breakdown, the moodboard on the Script step, reference cards and their pictures on the Concept step, the Director plan, style references, worldbuilding, marketing pictures, and the way Setup values are written.

The Storyboard, Filming and Review steps of a project: turn the shot list into pictures, the pictures into clips, check both for drift, and send the cut on to the Timeline or another editor.

The parts of the Project page read here: script upload, marketing assets, the plan of music, effects, cards and transitions, and finished extras for publishing.

My files here are the lists and helpers behind the World step, the Concept help, the Marketing pictures and the filming presets.

Helpers for the story side: world presets, creative DNA, and the shape of marketing pictures.

In this reading list: the sketch pad for a storyboard shot.

The video side of Project work: look and film look, camera per shot, burst for a shot or scene, and filming of single and long shots.

Only the two small helpers in this unit: the animatic timing plan and clip stabilising.

Project steps for publish details (Marketing), the Publishing step, clip quality checks and coverage review.

Helpers I read for take review and storyboard PDF paging.

The Director's scene splitting, shot coverage rules and safe applying of a shot plan.

Project progress, burst frames and storyboard burst generation.

My part: script package import, character chat, the concept picture run and custom camera items that travel with a project.

Script package import button, per-shot and per-scene run controls, character sheet tabs and long-list window helpers.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PROJECT-01 | Start a world from a template | Partially implemented | IMPROVE | It fills everything in one step, but can wipe own looks and notes without a question. | src/components/ProjectWorldbuildingPanel.tsx:592-597, 716-744, src/data/worldbuildingPresets.ts:695-752, 792-794 |
| FT-PROJECT-02 | Describe the universe: genre, tone, era, technology, magic, conflict, rules, history | Fully implemented | KEEP | Each field is saved in the story bible and can be undone. | src/components/ProjectWorldbuildingPanel.tsx:340, 395, 753-794, src/workspaces/project-hub/WorldbuildingPhase.tsx:436-437 |
| FT-PROJECT-03 | Draw a map with regions, drag markers, set who controls each region | Fully implemented | IMPROVE | It works; two click areas behave in an unexpected way. | src/components/ProjectWorldbuildingPanel.tsx:382-385, 866-873, 933-949 |
| FT-PROJECT-04 | Add factions, places and lore terms, by hand or from presets | Fully implemented | KEEP | Lists, details and presets all save to the world. | src/components/ProjectWorldbuildingPanel.tsx:602-625, 1102 |
| FT-PROJECT-05 | Let AI suggest lore terms from the script and tick the ones to keep | Fully implemented | KEEP | The result is a proposal; nothing is added until the user ticks it. Not run, because it calls an AI provider. | src/components/ProjectWorldbuildingPanel.tsx, src/data/loreGuide.ts:195-203 |
| FT-PROJECT-06 | Choose up to four looks, write own looks, compare looks, read a look from a picture | Fully implemented | IMPROVE | It works; removing a look from the personal library has no question and no undo. | src/components/ProjectWorldbuildingPanel.tsx:531-590, 1278-1300, src/data/loreGuide.ts:226-250 |
| FT-PROJECT-07 | Set quality preset, export target, pause mode; save and use my defaults; copy from another project | Fully implemented | IMPROVE | It works and is tested, but copying from a project takes only three models and three switches. | src/services/projectSetup.ts:183-235, 365-374, src/workspaces/project-hub/SetupPhase.tsx:218-243 |
| FT-PROJECT-08 | Read a generator package and fill the setup, with ask, keep or overwrite | Fully implemented | KEEP | There are 13 passing tests, and an import can be reverted. | src/services/projectSetup.ts:317-360, src/services/projectSetup.test.ts |
| FT-PROJECT-09 | Choose the brand kit for this project and see where its logos sit | Fully implemented | KEEP | The choice is saved in the story bible; a deleted kit is reported clearly. | src/components/ConceptBrandKitPanel.tsx:14-65, src/workspaces/project-hub/ConceptPhase.tsx:965-973 |
| FT-PROJECT-10 | Read what goes into each Concept area | Fully implemented | KEEP | Plain help text shown under the headings. | src/components/ConceptAreaHelp.tsx, src/workspaces/project-hub/ConceptPhase.tsx:984, 1162, 1834, 2125 |
| FT-PROJECT-11 | Choose the models, frame shape, clip length, picture size and run settings in Setup | Partially implemented | CENTRALIZE | The choices work, but they are kept in the storage of this PC by folder path and not in the project file, so a copy or a moved folder loses them. | src/workspaces/ProjectHubWorkspace.tsx:650, src/workspaces/ProjectHubWorkspace.tsx:910, src/workspaces/project-hub/hubPrefs.ts:1 |
| FT-PROJECT-12 | Write a script from an idea, from pictures, from a PDF or by uploading a file | Fully implemented | IMPROVE | All ways end in the saved script, but they replace the present script with no question and no kept copy. | src/workspaces/ProjectHubWorkspace.tsx:2659, src/workspaces/ProjectHubWorkspace.tsx:2858, src/workspaces/ProjectHubWorkspace.tsx:3029, src/workspaces/ProjectHubWorkspace.tsx:3049 |
| FT-PROJECT-13 | Check and improve the script with Script Doctor and keep each revision | Fully implemented | KEEP | It keeps the original and every revision in the project, which is the right model for the other script tools. | src/workspaces/ProjectHubWorkspace.tsx:2687, src/workspaces/ProjectHubWorkspace.tsx:2728 |
| FT-PROJECT-14 | Rewrite a selected piece of the script | Broken | IMPROVE | It changes the first equal text in the script, not the selected one, and dollar signs in the new text break it. | src/workspaces/ProjectHubWorkspace.tsx:2937, src/workspaces/project-hub/ScriptPhase.tsx:1316 |
| FT-PROJECT-15 | Read characters, places and props out of the script | Fully implemented | KEEP | It merges into the present list and keeps pictures already made. | src/workspaces/project-hub/useScriptBreakdown.ts:330, src/workspaces/project-hub/useScriptBreakdown.ts:557 |
| FT-PROJECT-16 | Make concept pictures one by one or in a batch, with versions and relight | Fully implemented | KEEP | Results are written by reference id, each picture becomes a version, and the batch can be stopped. | src/workspaces/ProjectHubWorkspace.tsx:2111, src/workspaces/ProjectHubWorkspace.tsx:2603, src/workspaces/ProjectHubWorkspace.tsx:4652 |
| FT-PROJECT-17 | Write all concept prompts at once | Partially implemented | IMPROVE | It works, but failures are only written to the console and there is no Stop. | src/workspaces/ProjectHubWorkspace.tsx:3282 |
| FT-PROJECT-18 | Generate the shot list for the whole film or for one scene | Partially implemented | IMPROVE | It makes a usable list, but it can replace a present list without a question and gives the new shots of a scene the wrong place in the number order. | src/workspaces/ProjectHubWorkspace.tsx:3423, src/workspaces/ProjectHubWorkspace.tsx:3437, src/workspaces/ProjectHubWorkspace.tsx:3566 |
| FT-PROJECT-19 | Add one extra shot after a chosen shot | Partially implemented | IMPROVE | The shot is added and links are moved along, but later shots get new numbers while pictures and clips on their way are still written by the old number. | src/workspaces/ProjectHubWorkspace.tsx:3303, src/workspaces/ProjectHubWorkspace.tsx:3390 |
| FT-PROJECT-20 | Direct the film or one scene and look at the plan before applying it | Partially implemented | IMPROVE | The preview is good, but a second plan keeps the old camera, light and line, and applying it writes back an old copy of the whole list. | src/workspaces/ProjectHubWorkspace.tsx:4263, src/workspaces/ProjectHubWorkspace.tsx:5774, src/workspaces/project-hub/useDirectorPhase.ts:469 |
| FT-PROJECT-21 | Make storyboard frames in a batch with pause, stop, retry and a list of failures | Fully implemented | KEEP | Each item uses the newest state when its turn comes and failures keep their reason. | src/workspaces/ProjectHubWorkspace.tsx:4542, src/workspaces/ProjectHubWorkspace.tsx:4554 |
| FT-PROJECT-22 | Play the storyboard as an animatic | Partially implemented | IMPROVE | It plays in shot number order, which is not the film order after one scene has been directed again. | src/services/animatic.ts:52, src/workspaces/project-hub/AnimaticPlayer.tsx:16 |
| FT-PROJECT-23 | Film shots in a batch, also chained from clip to clip | Fully implemented | KEEP | It has screen order for chains, retries, a pause on failure, a price per clip and a question about who speaks. | src/workspaces/ProjectHubWorkspace.tsx:4599, src/workspaces/ProjectHubWorkspace.tsx:4603, src/workspaces/ProjectHubWorkspace.tsx:4513 |
| FT-PROJECT-24 | Film again all shots that drifted from the look | Partially implemented | REPLACE | It is an old loop with no question, no Stop and a wrong count; the filming batch already does this better. | src/workspaces/ProjectHubWorkspace.tsx:4395, src/workspaces/ProjectHubWorkspace.tsx:4417 |
| FT-PROJECT-25 | Attach an own clip to a shot | Fully implemented | KEEP | The clip is stored as a take of the shot like a generated one. | src/workspaces/ProjectHubWorkspace.tsx:4366 |
| FT-PROJECT-26 | Review takes, choose the best take and compare versions | Fully implemented | IMPROVE | The flow is complete, but the clip check reads only the first six seconds and the compare window has no keyboard support. | src/workspaces/ProjectHubWorkspace.tsx:4694, src/workspaces/ProjectHubWorkspace.tsx:5861, src/workspaces/ProjectHubWorkspace.tsx:3962 |
| FT-PROJECT-27 | Record a voiceover for a shot | Partially implemented | IMPROVE | It works, but narration on a shot without a listed character gets the voice of the first character. | src/workspaces/ProjectHubWorkspace.tsx:2034, src/workspaces/ProjectHubWorkspace.tsx:2031 |
| FT-PROJECT-28 | Send the filmed clips to the Timeline as a rough cut | Fully implemented | IMPROVE | The hub button uses the list order, but Assemble rough cut sorts by shot number and can put scenes in the wrong order. | src/workspaces/ProjectHubWorkspace.tsx:4431, src/components/NarratorPanel.tsx:159 |
| FT-PROJECT-29 | Export the storyboard and shot list as PDF or XML | Fully implemented | IMPROVE | It writes real files, but also sorts by shot number. | src/workspaces/ProjectHubWorkspace.tsx:5176, src/workspaces/project-hub/useProjectExports.ts:83 |
| FT-PROJECT-30 | Let the assistant or an outside agent run the pipeline steps | Fully implemented | KEEP | The steps are bound to the same handlers as the buttons. | src/workspaces/ProjectHubWorkspace.tsx:4853, src/workspaces/ProjectHubWorkspace.tsx:5174 |
| FT-PROJECT-31 | See progress and the next step | Fully implemented | KEEP | It is worked out from the real film state. | src/workspaces/ProjectHubWorkspace.tsx:5213, src/workspaces/ProjectHubWorkspace.tsx:5289 |
| FT-PROJECT-32 | Setup: choose quality preset, export target, picture and clip models, sizes, seconds and frame shape | Fully implemented | IMPROVE | The choices are the same state the pipeline pages use and are saved per project, but only on this computer and keyed by folder path. | src/workspaces/project-hub/SetupPhase.tsx:378, src/workspaces/project-hub/SetupPhase.tsx:416, src/workspaces/project-hub/SetupPhase.tsx:460, src/workspaces/ProjectHubWorkspace.tsx:974 |
| FT-PROJECT-33 | Setup: save my defaults, use my defaults, copy from another project | Fully implemented | KEEP | New projects without saved choices really start from the saved defaults. | src/workspaces/project-hub/SetupPhase.tsx:321, src/workspaces/project-hub/SetupPhase.tsx:325, src/workspaces/ProjectHubWorkspace.tsx:905 |
| FT-PROJECT-34 | Setup: import a script package with fill empty, overwrite or ask, then revert or undo | Partially implemented | IMPROVE | The import and row by row choice work, but Overwrite all records only its last row, so Undo import restores only that row. | src/workspaces/project-hub/SetupPhase.tsx:330, src/workspaces/project-hub/SetupPhase.tsx:272, src/workspaces/project-hub/SetupPhase.tsx:280 |
| FT-PROJECT-35 | Setup: limit spending | Partially implemented | REDESIGN | The switch and amount are saved, but the limit does nothing for a provider without a typed price per item. | src/workspaces/project-hub/SetupPhase.tsx:405, src/services/spendGuard.ts:75, src/services/batchEstimate.ts:63 |
| FT-PROJECT-36 | Setup: pictures and clips at once, and what to do when a provider limit is hit | Fully implemented | KEEP | The numbers are applied while the project is open and saved with it. | src/workspaces/project-hub/SetupPhase.tsx:396, src/workspaces/ProjectHubWorkspace.tsx:662 |
| FT-PROJECT-37 | Setup: voice, narrator, language, music, word rules, memory, auto-fix, film look and helper models | Fully implemented | IMPROVE | They write to the shared project state; only the voice list shows a wrong status for non-ElevenLabs voices. | src/workspaces/project-hub/SetupPhase.tsx:515, src/workspaces/project-hub/SetupPhase.tsx:554, src/workspaces/project-hub/SetupPhase.tsx:588 |
| FT-PROJECT-38 | Setup: at a glance, cost still to come and ready check | Partially implemented | IMPROVE | Counts and known list prices are shown, but the voice check only knows ElevenLabs voices. | src/workspaces/project-hub/SetupPhase.tsx:627, src/workspaces/project-hub/SetupPhase.tsx:638, src/workspaces/project-hub/SetupPhase.tsx:647 |
| FT-PROJECT-39 | Setup: Manual or Autonomous run with a pause rule | Fully implemented | IMPROVE | Starts the run and asks when there is no limit and no pause, but it treats a limit that cannot work as a real limit. | src/workspaces/project-hub/SetupPhase.tsx:650, src/services/runStatus.ts:17, src/services/autonomousFinish.ts:191 |
| FT-PROJECT-40 | Setup: shrink all pictures or send them to Upscale | Partially implemented | IMPROVE | Works, but writes back a full old copy of all shots and references, which can drop pictures made in the meantime. | src/workspaces/ProjectHubWorkspace.tsx:5700, src/workspaces/ProjectHubWorkspace.tsx:5721 |
| FT-PROJECT-41 | Script: write or paste in the editor, pick the text model | Fully implemented | KEEP | The text is stored in the story bible of the project. | src/workspaces/project-hub/ScriptPhase.tsx:1317, src/workspaces/project-hub/ScriptPhase.tsx:668 |
| FT-PROJECT-42 | Script: upload a file (PDF, Word, spreadsheet, text) | Partially implemented | IMPROVE | Reads the file but replaces the script and title without asking; Final Draft and Fountain files are not accepted. | src/workspaces/project-hub/ScriptPhase.tsx:703, src/workspaces/ProjectHubWorkspace.tsx:3017, src/services/documentParsingService.ts:52 |
| FT-PROJECT-43 | Script: import a script package folder with a preview | Fully implemented | KEEP | Shows what will change, keeps a restore point first and saves at once. | src/components/PackageImportButton.tsx:84, src/components/PackageImportButton.tsx:86 |
| FT-PROJECT-44 | Script: AI Writer makes a script from an idea | Partially implemented | IMPROVE | Writes a script, but over the old one and with a title cut from the idea. | src/workspaces/project-hub/ScriptPhase.tsx:1248, src/workspaces/ProjectHubWorkspace.tsx:2659 |
| FT-PROJECT-45 | Script: rewrite a selected part, suggest next beats | Partially implemented | IMPROVE | The rewrite goes to the first identical text in the script, not always the selected one. | src/workspaces/project-hub/ScriptPhase.tsx:1328, src/workspaces/ProjectHubWorkspace.tsx:2937, src/workspaces/project-hub/ScriptPhase.tsx:1350 |
| FT-PROJECT-46 | Script Doctor: score, plot holes, golden shots and one-click fixes | Partially implemented | IMPROVE | The Gemini route returns a checked shape; the Replicate route does not, and the saved old script cannot be opened. | src/workspaces/project-hub/ScriptPhase.tsx:1367, src/services/geminiService.ts:1631, src/workspaces/ProjectHubWorkspace.tsx:2978 |
| FT-PROJECT-47 | Analyze Script: find people, places and props and add them to Concept | Fully implemented | KEEP | Merges with the references that exist instead of replacing them. | src/workspaces/project-hub/ScriptPhase.tsx:727, src/workspaces/project-hub/useScriptBreakdown.ts:40 |
| FT-PROJECT-48 | Script inspector: story fields and production format | Fully implemented | KEEP | Fields are saved in the story bible; the format sets the frame shape. | src/workspaces/project-hub/ScriptPhase.tsx:800, src/workspaces/ProjectHubWorkspace.tsx:801 |
| FT-PROJECT-49 | Script inspector: visual style presets and film look | Broken | REFACTOR | A click on a preset adds it to the old style instead of replacing it. The film look part itself works. | src/workspaces/project-hub/ScriptPhase.tsx:1045, src/workspaces/ProjectHubWorkspace.tsx:3123, src/workspaces/ProjectHubWorkspace.tsx:1629 |
| FT-PROJECT-50 | Script inspector: moodboard with auto-link to references and undo | Fully implemented | KEEP | Removing or clearing pictures shows an undo note, and links are listed for review. | src/workspaces/project-hub/ScriptPhase.tsx:1101, src/workspaces/project-hub/useMoodboard.ts:60 |
| FT-PROJECT-51 | Concept: add, name, describe and picture characters, places, props and products | Fully implemented | IMPROVE | All four areas make and store pictures; the character card uses its own separate code path. | src/workspaces/project-hub/ConceptPhase.tsx:850, src/workspaces/project-hub/ReferenceCard.tsx:291, src/workspaces/project-hub/useConceptPhase.ts:273 |
| FT-PROJECT-52 | Concept: make all missing pictures in one batch, write all prompts | Fully implemented | IMPROVE | The picture batch has stop, retry and limits; Write All Prompts hides failed items. | src/workspaces/project-hub/ConceptPhase.tsx:702, src/workspaces/project-hub/ConceptPhase.tsx:709, src/workspaces/ProjectHubWorkspace.tsx:3133 |
| FT-PROJECT-53 | Concept: earlier versions of a picture, relight, start over from the text, library pick | Fully implemented | KEEP | Older pictures stay on the reference and can be picked again. | src/workspaces/project-hub/ReferenceCard.tsx:86, src/workspaces/project-hub/ReferenceCard.tsx:306, src/workspaces/ProjectHubWorkspace.tsx:2560 |
| FT-PROJECT-54 | Concept: approval and priority of a reference (including Locked) | Partially implemented | IMPROVE | The lock is checked for places and props, not for a character's Generate button, uploads or angles. | src/workspaces/project-hub/ReferenceCard.tsx:200, src/workspaces/project-hub/useConceptPhase.ts:229, src/workspaces/project-hub/ConceptPhase.tsx:1202 |
| FT-PROJECT-55 | Concept: angles of places and props, coverage zones | Partially implemented | IMPROVE | Angles are made and labelled, but the first one becomes the main picture and failures in the all-angles run are hidden. | src/workspaces/project-hub/useConceptPhase.ts:631, src/workspaces/project-hub/useConceptPhase.ts:735, src/workspaces/project-hub/ConceptPhase.tsx:2045 |
| FT-PROJECT-56 | Concept: time of day for a place | Partially implemented | EXPAND | It redraws the main picture; a place cannot hold a day picture and a night picture that shots choose from. | src/workspaces/project-hub/ConceptPhase.tsx:2060, src/workspaces/project-hub/ConceptPhase.tsx:2085 |
| FT-PROJECT-57 | Concept: build a 3D world or a 3D block model of a place, or ask the agent to do it | Fully implemented | KEEP | Code calls the provider and stores the model on the place and in the media list; no live run was made. | src/workspaces/project-hub/useConceptPhase.ts:351, src/workspaces/project-hub/useConceptPhase.ts:398, src/workspaces/project-hub/useConceptPhase.ts:425 |
| FT-PROJECT-58 | Concept: Brand Kit tab | Unable to verify | INVESTIGATE | This page only mounts the panel; the panel itself belongs to another reading unit. | src/workspaces/project-hub/ConceptPhase.tsx:964 |
| FT-PROJECT-59 | Concept: Next, go to Storyboard | Broken | REDESIGN | A button that looks like navigation also makes a new shot list and replaces the old one. | src/workspaces/project-hub/ConceptPhase.tsx:712, src/workspaces/ProjectHubWorkspace.tsx:3566 |
| FT-PROJECT-60 | Director: talk, choose a persona, plan shots for all or some scenes | Fully implemented | KEEP | The plan is checked, saved as a snapshot and shown before use. | src/workspaces/project-hub/DirectorPhase.tsx:531, src/workspaces/project-hub/DirectorPhase.tsx:555, src/workspaces/project-hub/DirectorPhase.tsx:590 |
| FT-PROJECT-61 | Director: apply the plan to the shot list, keep and reopen plans | Fully implemented | KEEP | Asks first and keeps pictures, clips and voice of matching shots. | src/workspaces/project-hub/useDirectorPhase.ts:458, src/workspaces/project-hub/DirectorPhase.tsx:675 |
| FT-PROJECT-62 | Director: voice recording to transcript, then to script | Partially implemented | IMPROVE | Works, but Use as Script replaces the whole script with one click. | src/workspaces/project-hub/DirectorPhase.tsx:738, src/workspaces/project-hub/DirectorPhase.tsx:795, src/workspaces/project-hub/useDirectorPhase.ts:206 |
| FT-PROJECT-63 | Marketing: posters and thumbnails with a chosen model and shape | Fully implemented | IMPROVE | Pictures are made with the cast and saved in the story bible; the Generate button is missing for users without a Gemini key on most models. | src/workspaces/project-hub/MarketingPhase.tsx:483, src/workspaces/project-hub/MarketingPhase.tsx:535, src/workspaces/project-hub/useMarketingImages.ts:78 |
| FT-PROJECT-64 | Marketing: publishing panel | Unable to verify | INVESTIGATE | Only the mount is here; the panel belongs to another reading unit. | src/workspaces/project-hub/MarketingPhase.tsx:445 |
| FT-PROJECT-65 | Analyze Script: find characters, places and products and make reference cards | Broken | REFACTOR | The first run works, but a second run removes existing cards such as 'Kitchen - Night' together with their pictures (tested). | src/workspaces/project-hub/useScriptBreakdown.ts:30, src/workspaces/project-hub/useScriptBreakdown.ts:452, src/workspaces/ProjectHubWorkspace.tsx:3072 |
| FT-PROJECT-66 | Long scripts are analysed in parts with progress, and a simple rule-based fallback when the AI fails | Fully implemented | IMPROVE | The parts and the fallback work, but the descriptions of all parts are glued together and can contradict each other. | src/workspaces/project-hub/useScriptBreakdown.ts:121, src/workspaces/project-hub/useScriptBreakdown.ts:228, src/workspaces/project-hub/useScriptBreakdown.ts:512 |
| FT-PROJECT-67 | Build or refresh the Scene Wall from the script | Fully implemented | KEEP | Scenes from the AI are completed with the scene headings found in the script and then saved. | src/workspaces/project-hub/useScriptBreakdown.ts:341, src/workspaces/project-hub/useScriptBreakdown.ts:568, src/workspaces/ProjectHubWorkspace.tsx:3035 |
| FT-PROJECT-68 | Script moodboard: upload pictures, remove one, clear all, with undo | Fully implemented | KEEP | Pictures are saved in the story bible, and removing them offers an undo notice. | src/workspaces/project-hub/useMoodboard.ts:42, src/workspaces/project-hub/useMoodboard.ts:60, src/workspaces/project-hub/ScriptPhase.tsx:1112 |
| FT-PROJECT-69 | Auto-link moodboard pictures to characters, places and products, then Approve or Reject | Partially implemented | IMPROVE | Linking works, but only for the first 12 pictures, Reject often leaves the picture in place, and hand-added shot references are dropped. | src/workspaces/project-hub/useMoodboard.ts:174, src/workspaces/project-hub/useMoodboard.ts:209, src/workspaces/project-hub/useMoodboard.ts:150, src/workspaces/project-hub/ScriptPhase.tsx:1138 |
| FT-PROJECT-70 | PDF to Moodboard: take text and page pictures out of a PDF | Broken | REFACTOR | It replaces the script without asking and then overwrites the cards it has just made (tested). | src/workspaces/project-hub/useMoodboard.ts:370, src/workspaces/project-hub/ScriptPhase.tsx:706 |
| FT-PROJECT-71 | Style references: choose from this project, moodboard, library or uploads; set the first one, the weight and the Midjourney defaults | Partially implemented | IMPROVE | Everything is saved and used, but the Library tab stays empty until another window has loaded the library. | src/workspaces/project-hub/StyleReferencePicker.tsx:75, src/workspaces/ProjectHubWorkspace.tsx:5407 |
| FT-PROJECT-72 | Edit a reference card, with the new name written into the shots | Partially implemented | IMPROVE | Normal renaming works; a pause on a name that is already in use can move another character's shots. | src/workspaces/project-hub/useConceptPhase.ts:187, src/workspaces/project-hub/useConceptPhase.ts:210, src/services/referenceLinks.ts:41 |
| FT-PROJECT-73 | Make or remake a reference picture, or start over from the text | Partially implemented | CENTRALIZE | The character card has its own copy of this code, so its Stop and its lock do not work and its prompt differs from the other paths. | src/workspaces/project-hub/useConceptPhase.ts:219, src/workspaces/project-hub/useConceptPhase.ts:273, src/workspaces/project-hub/ConceptPhase.tsx:1202 |
| FT-PROJECT-74 | Write the prompt with AI before the picture when the card has none | Fully implemented | KEEP | It writes in the style of the chosen picture model, and carries on from the description when the AI fails. | src/workspaces/project-hub/useConceptPhase.ts:160 |
| FT-PROJECT-75 | Character angles: standard four, chosen angles, or remake some of them | Partially implemented | IMPROVE | The angles are made and saved, but the first one (left side) becomes the main picture of the character. | src/workspaces/project-hub/useConceptPhase.ts:1501, src/workspaces/project-hub/useConceptPhase.ts:1673, src/workspaces/project-hub/useConceptPhase.ts:1810 |
| FT-PROJECT-76 | Place, prop and product angles, with coverage zones for a place | Partially implemented | IMPROVE | Single runs report errors; the run for all of them hides every failure. | src/workspaces/project-hub/useConceptPhase.ts:631, src/workspaces/project-hub/useConceptPhase.ts:687, src/workspaces/project-hub/useConceptPhase.ts:761 |
| FT-PROJECT-77 | Build a place in 3D (Hunyuan3D, Rodin, Trellis, Marble) or as an explorable world, or ask the agent to do it | Partially implemented | IMPROVE | The build is wired up and saved, but closing the app during a build can leave its buttons disabled. No live build was run. | src/workspaces/project-hub/useConceptPhase.ts:352, src/workspaces/project-hub/useConceptPhase.ts:412, src/workspaces/project-hub/useConceptPhase.ts:425 |
| FT-PROJECT-78 | Age versions of a character: add, make, make all missing, remove | Fully implemented | KEEP | Cartoon age variants follow the base wardrobe. Other projects request everyday clothing for under-18 variants. Batches generate only missing ages. | src/workspaces/project-hub/useConceptPhase.ts:132, src/workspaces/project-hub/useConceptPhase.ts:153, src/workspaces/project-hub/ConceptPhase.tsx:1701 |
| FT-PROJECT-79 | Auto Profile, character sheet, sheet pictures (turnaround, expression, pose, scale, material) | Fully implemented | KEEP | Results are saved on the character, and the sheet itself checks the spending limit. | src/workspaces/project-hub/useConceptPhase.ts:1304, src/workspaces/project-hub/useConceptPhase.ts:1578, src/workspaces/project-hub/useConceptPhase.ts:1744 |
| FT-PROJECT-80 | Creature workshop: clay, clay sheet, face, materials, combine | Fully implemented | KEEP | Each step is saved, keeps text typed while it ran, and checks the spending limit. | src/workspaces/project-hub/useConceptPhase.ts:1595, src/workspaces/project-hub/useConceptPhase.ts:1652 |
| FT-PROJECT-81 | Director: run on the whole script, chosen scenes or missing scenes | Fully implemented | KEEP | The scope is checked first and each plan is stored as a snapshot. | src/workspaces/project-hub/useDirectorPhase.ts:283, src/workspaces/project-hub/useDirectorPhase.ts:194, src/workspaces/project-hub/directorPersonas.ts:90 |
| FT-PROJECT-82 | Director snapshots (save, load, delete) and import of a plan file | Fully implemented | KEEP | A bad file is refused with a clear message and the current plan is kept. | src/workspaces/project-hub/useDirectorPhase.ts:102, src/workspaces/project-hub/useDirectorPhase.ts:151, src/workspaces/project-hub/useDirectorPhase.ts:483 |
| FT-PROJECT-83 | Apply the Director plan to the storyboard after a check window | Partially implemented | IMPROVE | It keeps finished pictures and only replaces the covered scenes, but removes cast and places that have no card yet. | src/workspaces/project-hub/useDirectorPhase.ts:402, src/workspaces/project-hub/useDirectorPhase.ts:455 |
| FT-PROJECT-84 | Turn a voice, audio or video recording into script text (replace or add) | Fully implemented | IMPROVE | It works, but 'Use as Script' replaces the script without asking or keeping the old one as a revision. | src/workspaces/project-hub/useDirectorPhase.ts:206, src/workspaces/project-hub/useDirectorPhase.ts:242, src/workspaces/project-hub/DirectorPhase.tsx:795 |
| FT-PROJECT-85 | Director personas, built in and your own | Fully implemented | KEEP | They are saved with the project and added to the Director prompt. | src/workspaces/project-hub/directorPersonas.ts:1 |
| FT-PROJECT-86 | Pick a picture from another project for a card or a shot | Fully implemented | MERGE | It works, but opens every recent project in full each time, and the app has a second shared library loader. | src/workspaces/project-hub/useLibraryPicker.ts:24, src/workspaces/project-hub/useLibraryPicker.ts:49 |
| FT-PROJECT-87 | Make a poster, thumbnail or other marketing picture | Fully implemented | IMPROVE | All marketing models are wired and the result is cut to the exact shape; one unreadable reference stops the job. Not checked live, by the owner's decision. | src/workspaces/project-hub/useMarketingImages.ts:35, src/workspaces/project-hub/useMarketingImages.ts:77 |
| FT-PROJECT-88 | Worldbuilding notes and Suggest lore | Fully implemented | KEEP | A thin wrapper that saves the text in the story bible and goes to the next or previous step. | src/workspaces/project-hub/WorldbuildingPhase.tsx:412 |
| FT-PROJECT-89 | Setup values from a package fill only what was never chosen; chips jump to their setting | Fully implemented | KEEP | This follows the owner's decision and has real tests. | src/workspaces/project-hub/setupApply.ts:20, src/workspaces/project-hub/setupPatch.ts:10, src/workspaces/project-hub/setupReveal.ts:1 |
| FT-PROJECT-90 | Make the shot list from the script, for the whole film or one chosen scene | Fully implemented | KEEP | It asks before dropping existing pictures, and a scene-only run replaces only that scene and saves into the project's shots. | src/workspaces/ProjectHubWorkspace.tsx:3430, src/workspaces/ProjectHubWorkspace.tsx:3566, src/workspaces/project-hub/StoryboardPhase.tsx:719 |
| FT-PROJECT-91 | Add an extra shot after a chosen shot, with suggested references | Broken | REFACTOR | The shot is added, but all later shots get new numbers and the next saves then copy wrong pictures and clips over the saved files. | src/workspaces/project-hub/StoryboardPhase.tsx:1060, src/workspaces/ProjectHubWorkspace.tsx:3303, src/workspaces/ProjectHubWorkspace.tsx:3390, src/services/projectService.ts:1328 |
| FT-PROJECT-92 | Generate one storyboard picture, or a batch (all, one scene, failed, selected) with pause, stop, resume and retry | Fully implemented | IMPROVE | The path from button to saved version is complete, but a second render reuses the first render's words (see findings). | src/workspaces/project-hub/StoryboardPhase.tsx:1206, src/workspaces/project-hub/useShotImageGeneration.ts:120, src/workspaces/project-hub/useShotImageGeneration.ts:850, src/hooks/useBatchRun.ts:194 |
| FT-PROJECT-93 | Change shot type, lighting, camera, lens, persona, wardrobe, film look or 'leave out' and make the picture again | Broken | REFACTOR | The choice is saved and shown, but after the first picture it no longer reaches the picture model. | src/workspaces/project-hub/useShotImageGeneration.ts:710, src/workspaces/project-hub/useShotImageGeneration.ts:854, src/workspaces/project-hub/StoryboardPhase.tsx:1548, src/workspaces/project-hub/StoryboardPhase.tsx:1742 |
| FT-PROJECT-94 | Continuity check and self-refine of a picture (Gemini Context Memory, Auto, Force On, Off, Smart Assist) | Fully implemented | KEEP | Traced from the switch to the review note and the saved best attempt; it is limited to two renders and stops asking Gemini after a quota error. | src/workspaces/project-hub/useShotImageGeneration.ts:716, src/workspaces/project-hub/hubPrefs.ts:16, src/workspaces/project-hub/storyboardBatchGuards.ts:1 |
| FT-PROJECT-95 | Repaint part of a picture (inpaint) with a brush | Partially implemented | REFACTOR | The result shows at once but is not stored as the chosen version, so it is gone after reopening the project. | src/workspaces/project-hub/ShotInpaintModal.tsx:131, src/workspaces/ProjectHubWorkspace.tsx:5828 |
| FT-PROJECT-96 | Relight a picture | Fully implemented | KEEP | Three routes run from the window; the result goes back to the reference or shot it was opened for. | src/workspaces/project-hub/RelightModal.tsx:78, src/workspaces/ProjectHubWorkspace.tsx:2590 |
| FT-PROJECT-97 | Make the picture from another camera angle | Fully implemented | IMPROVE | The new angle is saved as a version, but it has no Stop, no word rules and carries the wrong model name. | src/workspaces/project-hub/useShotImageGeneration.ts:928, src/workspaces/project-hub/CameraAngleControl.tsx:1 |
| FT-PROJECT-98 | Bring in a picture yourself: upload, library, sketch; download, full view, compare and step through versions | Fully implemented | KEEP | Each goes through the same version list and is written into the project folder. | src/workspaces/ProjectHubWorkspace.tsx:2504, src/workspaces/ProjectHubWorkspace.tsx:2519, src/services/projectService.ts:1320 |
| FT-PROJECT-99 | Steer a pose with an OpenPose source or map | Fully implemented | KEEP | Upload, making the map and saving both files were traced. | src/workspaces/project-hub/StoryboardPhase.tsx:2152, src/workspaces/ProjectHubWorkspace.tsx:3680, src/services/projectService.ts:1466 |
| FT-PROJECT-100 | Write a voice line, choose who speaks and make the voiceover | Unable to verify | KEEP | The fields are saved with the shot; the voice service behind the button was not read. | src/workspaces/project-hub/StoryboardPhase.tsx:1742, src/workspaces/ProjectHubWorkspace.tsx:2034 |
| FT-PROJECT-101 | Play the animatic (pictures in sequence with their lines) | Partially implemented | IMPROVE | It plays, but in shot-number order, which is not the film's order after a scene was directed again. | src/workspaces/project-hub/AnimaticPlayer.tsx:35, src/services/animatic.ts:52 |
| FT-PROJECT-102 | Export the storyboard as a PDF | Partially implemented | IMPROVE | The PDF is made safely, with the same ordering fault as the animatic. | src/workspaces/project-hub/useProjectExports.ts:83, src/workspaces/project-hub/useProjectExports.ts:530 |
| FT-PROJECT-103 | Cinematography score on a storyboard picture | Disconnected | INVESTIGATE | The scoring function exists and the badge exists, but nothing calls the function. | src/workspaces/project-hub/useShotImageGeneration.ts:1054, src/workspaces/project-hub/useShotImageGeneration.ts:1111, src/workspaces/project-hub/StoryboardPhase.tsx:2387 |
| FT-PROJECT-104 | Burst Frame, Coverage review, Review grid and Director from the Storyboard bar | Unable to verify | KEEP | The buttons are wired; the panels they open belong to other readers. | src/workspaces/project-hub/StoryboardPhase.tsx:702, src/workspaces/ProjectHubWorkspace.tsx:4262 |
| FT-PROJECT-105 | Film one shot or a batch, with Stop, retry, resume and a shared number of clips at the same time | Fully implemented | KEEP | Traced to the saved clip versions. A frame that cannot be read stops the shot before any money is spent. | src/workspaces/project-hub/FilmingPhase.tsx:2083, src/workspaces/project-hub/useShotVideoGeneration.ts:1682, src/workspaces/ProjectHubWorkspace.tsx:4646 |
| FT-PROJECT-106 | Choose the video model, seconds, resolution and the model's own options (Kling, LTX, P-Video, Veo) | Partially implemented | IMPROVE | Length and size are fitted to each model with a note, but the picture shape is fixed to 16:9 for nine models and starts at 16:9 for three more. | src/workspaces/project-hub/FilmingPhase.tsx:949, src/workspaces/project-hub/useShotVideoGeneration.ts:395, src/workspaces/project-hub/useShotVideoGeneration.ts:1056 |
| FT-PROJECT-107 | Let the app choose the video model (Auto) | Partially implemented | IMPROVE | It picks a model, but always asks for 5 seconds and never sends cast pictures. | src/workspaces/project-hub/useShotVideoGeneration.ts:916, src/workspaces/project-hub/useShotVideoGeneration.ts:468 |
| FT-PROJECT-108 | Start each clip from the shot's own frame or from the last picture of the clip before (Auto-chain, pin, off) | Fully implemented | KEEP | The chain uses the film's order and does not overwrite a frame the user changed while filming. | src/workspaces/project-hub/FrameChainControls.tsx:1, src/workspaces/project-hub/useShotVideoGeneration.ts:1525, src/services/frameChain.ts:103 |
| FT-PROJECT-109 | Film a shot longer than the model allows as several clips joined into one | Fully implemented | KEEP | A failed or stopped piece puts the earlier clip back, so nothing half-made is left. | src/workspaces/project-hub/useShotVideoGeneration.ts:1603, src/workspaces/project-hub/useShotVideoGeneration.ts:1660 |
| FT-PROJECT-110 | Motion prompt, camera movement, camera feel, lens and look per shot, with a preview of the final words | Fully implemented | IMPROVE | The Filming choices clear the old words as they should; changes to the spoken line do not. | src/workspaces/project-hub/FilmingPhase.tsx:581, src/workspaces/project-hub/useShotVideoGeneration.ts:544, src/workspaces/ProjectHubWorkspace.tsx:5310 |
| FT-PROJECT-111 | Attach your own clip, start frame, end frame or motion reference video | Fully implemented | KEEP | Uploads are held in memory and written to the project folder at the next save. | src/workspaces/project-hub/FilmingPhase.tsx:1677, src/workspaces/ProjectHubWorkspace.tsx:4370, src/services/projectService.ts:1363 |
| FT-PROJECT-112 | Take review by a vision model, take ranking and picking the best take | Unable to verify | KEEP | The panels and weights are wired; the review service was not read and no real clip was judged. | src/workspaces/project-hub/ShotTakeReviewPanel.tsx:1, src/workspaces/project-hub/RankingWeightsPanel.tsx:1, src/workspaces/ProjectHubWorkspace.tsx:4795 |
| FT-PROJECT-113 | Run the continuity review, see the drift list and film the drifted shots again | Partially implemented | IMPROVE | It works, but the queue does not use the batch system: no Stop for the queue, no spending limit, and failures are counted as filmed. | src/workspaces/project-hub/ReviewPhase.tsx:511, src/workspaces/ProjectHubWorkspace.tsx:4395 |
| FT-PROJECT-114 | Analyze Project: score, strengths, weaknesses and notes per shot | Unable to verify | KEEP | The screen handles empty, running and error states; the quality of the answer needs a real run. | src/workspaces/project-hub/ReviewPhase.tsx:427, src/workspaces/ProjectHubWorkspace.tsx:5178 |
| FT-PROJECT-115 | Export to Timeline, with a question whether to replace earlier clips | Fully implemented | IMPROVE | Clips are measured and placed; replacing goes wrong only after shot numbers changed. | src/workspaces/ProjectHubWorkspace.tsx:4431, src/App.tsx:9825, src/services/roughCutReplace.ts:41 |
| FT-PROJECT-116 | XML for DaVinci Resolve | Partially implemented | IMPROVE | The format is right for Resolve, but the sequence is always 1920x1080 at 30 frames and clips still in memory make it fail. | src/workspaces/project-hub/useProjectExports.ts:507, src/utils/fcpxmlExport.ts:222 |
| FT-PROJECT-117 | XML for Premiere | Broken | REPLACE | It writes a format the app itself says Premiere does not read, although a right exporter exists. | src/workspaces/project-hub/useProjectExports.ts:519, src/workspaces/project-hub/ReviewPhase.tsx:490, src/workspaces/export-pro/interchangeCompatibility.ts:68 |
| FT-PROJECT-118 | Upload a script file on the Script tab | Partially implemented | REPLACE | It uses the weaker reader, replaces the script and title without a question and accepts an empty result. | src/workspaces/ProjectHubWorkspace.tsx:3018-3035, src/workspaces/project-hub/ScriptPhase.tsx:703-711, src/services/documentParsingService.ts:52-75 |
| FT-PROJECT-119 | Make a Scene Wall from one PDF | Partially implemented | IMPROVE | Same weak reader and the same silent replacement. | src/workspaces/ProjectHubWorkspace.tsx:3037-3069 |
| FT-PROJECT-120 | Make marketing assets (poster, thumbnail and more) with references, AI pictures, upload and versions | Partially implemented | IMPROVE | Works one at a time; two at once lose a paid picture, and an upload removes earlier versions. | src/components/ExtraAssetsSection.tsx:41-126, src/workspaces/project-hub/MarketingPhase.tsx:536-551 |
| FT-PROJECT-121 | Build the soundtrack from the cues, by button or by itself after filming | Partially implemented | IMPROVE | Makes and places the pieces with a cost question and Stop, but does not notice changed cue text or moved clips. | src/components/CuePlanPanel.tsx:69-77, src/services/cueBuild.ts:44-54 |
| FT-PROJECT-122 | Choose what happens with music that the video model already made | Fully implemented | KEEP | One list asks keep, replace or both, and this is tested. | src/services/cueBuild.ts, src/components/CuePlanPanel.tsx:40-58 |
| FT-PROJECT-123 | Draw text cards on the Timeline | Fully implemented | IMPROVE | Works and skips existing cards; the question about titles already in the picture cannot be cancelled. | src/components/CuePlanPanel.tsx:79-114, src/services/textCard.ts |
| FT-PROJECT-124 | Set the planned transitions | Fully implemented | KEEP | Says how many were set and which text could not be read. | src/components/CuePlanPanel.tsx:116-128, src/services/cueTimeline.ts |
| FT-PROJECT-125 | Copy finished Script Generator extras (titles, descriptions and more) on the Publishing tab | Fully implemented | KEEP | The picked option and each field can be copied; 16 tests. | src/services/extraDocuments.ts |
| FT-PROJECT-126 | Build a world from chips, templates, regions, factions and places | Fully implemented | KEEP | Choices go into the world part of the story bible, which is saved with the project. | src/components/ProjectWorldbuildingPanel.tsx:371-373, src/components/ProjectWorldbuildingPanel.tsx:605-621, src/components/ProjectWorldbuildingPanel.tsx:758, src/workspaces/project-hub/WorldbuildingPhase.tsx:438 |
| FT-PROJECT-127 | Add, rename and remove chips of your own | Fully implemented | IMPROVE | It works for all projects, but the list is saved only in browser storage. | src/components/WorldChipPicker.tsx:63-80, src/data/worldChipLists.ts:182-203 |
| FT-PROJECT-128 | Let the app suggest lore terms from the script | Partially implemented | IMPROVE | It works for short scripts; of a long script only the first 24,000 characters are read and the page does not say so. | src/data/loreGuide.ts:150-154, src/workspaces/project-hub/WorldbuildingPhase.tsx:447-457 |
| FT-PROJECT-129 | Make posters, thumbnails and social pictures in Marketing | Partially implemented | IMPROVE | The pictures are made with the project's references, but the prompt joins words without a space. | src/workspaces/project-hub/useMarketingImages.ts:103-114, src/data/extraAssetTypes.ts:170-233, src/workspaces/project-hub/MarketingPhase.tsx:535-551 |
| FT-PROJECT-130 | Apply a cinematic preset or a movement of your own to a shot | Fully implemented | KEEP | The preset fills the known fields of the shot, which are saved and used by the prompt. | src/workspaces/project-hub/FilmingPhase.tsx:1507, src/workspaces/project-hub/FilmingPhase.tsx:1593, src/services/cinematicPresetApply.ts:17 |
| FT-PROJECT-131 | Start a world from one of 42 templates, or add ready regions, groups, places and word lists | Fully implemented | KEEP | I ran all templates: no double ids and no broken links between regions, groups and places. | src/data/worldbuildingPresets.ts, src/components/ProjectWorldbuildingPanel.tsx |
| FT-PROJECT-132 | Set the creative DNA of a project and of scenes | Fully implemented | KEEP | The profile is cleaned and turned into guidance for prompts and reviews; I did not follow every screen that edits it. | src/services/creativeDnaService.ts:173, src/services/creativeDnaService.ts:222 |
| FT-PROJECT-133 | Make marketing pictures in the wanted shape | Fully implemented | KEEP | The nearest shape a model offers is chosen and a wrong result is noticed; tested. | src/services/marketingShape.ts:47, src/services/marketingShape.ts:55 |
| FT-PROJECT-134 | Draw a rough sketch that guides the shot picture | Broken | REDESIGN | The pad closes after the first stroke, and closes with a blank sketch when the mouse only passes over it. | src/components/SketchCanvas.tsx:84, src/workspaces/project-hub/StoryboardPhase.tsx:1172 |
| FT-PROJECT-135 | Remove a sketch | Missing | ADD | No control empties the sketch field, and a sketch is sent with each later picture of the shot. | src/workspaces/project-hub/StoryboardPhase.tsx:1172, src/workspaces/project-hub/useShotImageGeneration.ts:347 |
| FT-PROJECT-136 | Film a shot longer than the model allows as chained clips | Partially implemented | IMPROVE | Planning and joining work, but every clip gets the same line, action and end frame, and a failure drops the paid clips. | src/services/longShotChain.ts:35, src/workspaces/project-hub/useShotVideoGeneration.ts:1603, src/workspaces/project-hub/useShotVideoGeneration.ts:676, electron/join-clips.js:1 |
| FT-PROJECT-137 | Fill a scene with stills from one burst clip | Partially implemented | IMPROVE | The full path works and old frames are kept, but the panel can put the stills of one scene into another. | src/components/BurstScenePanel.tsx:87, src/components/BurstScenePanel.tsx:157, src/services/burstStoryboard.ts:1 |
| FT-PROJECT-138 | Set up a burst for one shot | Partially implemented | IMPROVE | The prompt is saved and filmed, but it is not fitted to the filming model. | src/components/BurstFrameShotModal.tsx:104, src/workspaces/project-hub/useShotVideoGeneration.ts:684 |
| FT-PROJECT-139 | Build a film look with layers, strength and lock | Fully implemented | KEEP | Saved on the story bible, frozen when locked, and added to picture and clip prompts. | src/components/FilmLookPanel.tsx:15, src/services/filmLook.ts:1, src/workspaces/project-hub/ScriptPhase.tsx:1019 |
| FT-PROJECT-140 | Save looks and reuse recent ones | Fully implemented | KEEP | Named looks and the last five recent looks work and respect the lock, as the owner decided. | src/components/SavedLooksBar.tsx:20, src/workspaces/project-hub/ScriptPhase.tsx:1009 |
| FT-PROJECT-141 | Compare two to four looks on one scene | Fully implemented | IMPROVE | Draws with a price and spending check and keeps the winner; the pictures not chosen are gone when the panel closes. | src/components/LookCompare.tsx:19, src/components/ProjectWorldbuildingPanel.tsx:554, src/workspaces/ProjectHubWorkspace.tsx:2365 |
| FT-PROJECT-142 | Set focal length, aperture and focus per shot | Partially implemented | IMPROVE | The values reach the prompt, but common focal lengths cannot be typed. | src/components/ShotLookPanel.tsx:29, src/components/ShotLookPanel.tsx:53, src/workspaces/project-hub/FilmingPhase.tsx:1536 |
| FT-PROJECT-143 | Start each clip from the end of the clip before | Fully implemented | KEEP | Picks the best of the last frames and falls back to the storyboard still, as decided. | src/services/frameChain.ts:1, src/services/chainFramePick.ts:1, src/services/chainFrameRead.ts:1 |
| FT-PROJECT-144 | Play the storyboard pictures as an animatic | Fully implemented | KEEP | Pure timing plan read by the player. | src/services/animatic.ts:48-70, src/workspaces/project-hub/AnimaticPlayer.tsx:16 |
| FT-PROJECT-145 | Steady a filmed clip | Fully implemented | KEEP | Refuses unsaved clips with a clear message; the ffmpeg side was not read. | src/services/stabilizeClip.ts:16-25, src/workspaces/project-hub/StoryboardPhase.tsx:1861 |
| FT-PROJECT-146 | Edit title, description, tags, thumbnail text, pinned comment and upload settings; copy them | Partially implemented | IMPROVE | All save to storyBible.publishDetails, but tags cannot be typed by hand. | src/components/PublishPanel.tsx:26-111 |
| FT-PROJECT-147 | Rebuild chapter times from scenes | Partially implemented | IMPROVE | Uses a fixed 8 seconds per shot. | src/components/PublishPanel.tsx:30 |
| FT-PROJECT-148 | Publishing step: read and copy all details, remove extra documents, go back to Marketing | Fully implemented | KEEP | Remove asks first. | src/components/PublishingView.tsx:76-133 |
| FT-PROJECT-149 | Coverage review of script against shots | Fully implemented | KEEP | Warnings only, as decided. | src/components/CoverageReviewPanel.tsx, src/services/coverageReviewReport.ts |
| FT-PROJECT-150 | Score and compare video takes and pick the best | Fully implemented | KEEP | Pure scoring is used by the Filming page; the screen itself was not traced. | src/utils/videoReview.ts, src/workspaces/ProjectHubWorkspace.tsx:68 |
| FT-PROJECT-151 | Split long text over storyboard PDF pages | Fully implemented | KEEP | Imported by the project export code. | src/services/storyboardPdfLayout.ts |
| FT-PROJECT-152 | Split a script into scenes and set a target shot count | Fully implemented | KEEP | Read in full with tests. | src/utils/directorScenes.ts:23-103 |
| FT-PROJECT-153 | Write one scene's shots and review coverage | Fully implemented | KEEP | Names are snapped to references and unknown ones reported. | src/utils/directorAgent.ts:218-277 |
| FT-PROJECT-154 | Apply a Director treatment without losing existing pictures and clips | Fully implemented | KEEP | Invalid plans are refused and the apply waits for review. | src/utils/directorPlanValidation.ts:17,114, src/utils/directorScenes.ts:143 |
| FT-PROJECT-155 | Read project progress | Fully implemented | KEEP | Reads only values App supplies. | src/mcp/modules/projectProgressTools.ts:20-33, src/App.tsx:8535 |
| FT-PROJECT-156 | Set burst frames and generate a storyboard scene as a burst | Unable to verify | KEEP | Paid step guarded; the job runner was not traced. | src/mcp/modules/projectBurstTools.ts:26-80, src/mcp/modules/storyboardBurstTools.ts:167-290 |
| FT-PROJECT-157 | Import a written script package (brief, bible, script, shots, extras) with a preview of what changes | Fully implemented | KEEP | Exact parser with warnings for unused or wrong values; merges by name and shot number. | src/services/projectPackage.ts:470, src/components/PackageImportButton.tsx:73 |
| FT-PROJECT-158 | Chat with a character, save a line to the script, speak it with the character's own voice | Fully implemented | KEEP | Price is shown, spend limit is checked, only Save to script changes the project. | src/characterChat/CharacterChatPanel.tsx:14, src/characterChat/characterChatApp.ts:15 |
| FT-PROJECT-159 | Generate all concept pictures and stop the run | Unable to verify | KEEP | The run logic keeps state outside the page; the page wiring was not read. | src/services/conceptRun.ts:50 |
| FT-PROJECT-160 | Saved camera moves and lenses travel with the project | Unable to verify | KEEP | Pure functions read; callers not traced. | src/services/projectCustomCamera.ts:21 |
| FT-PROJECT-161 | Import a script package with a preview | Fully implemented | KEEP | Previews, keeps a copy, then asks for a save. | src/components/PackageImportButton.tsx |
| FT-PROJECT-162 | Stop, hold and release a shot or scene in a run | Fully implemented | KEEP | Buttons call the batch functions; behaviour matches the owner's decision. | src/components/ShotRunControls.tsx, SceneRunControls.tsx |
| FT-PROJECT-163 | Creature workshop and reference sheet tabs | Unable to verify | INVESTIGATE | The tabs were read; saving is done by the caller, which I did not trace. | src/components/CharacterSheetTabs.tsx |

## How data moves

- World: panel -> updateBible({worldbuilding}) -> story bible -> project.json. Personal looks: browser store plus a file beside the app data. Setup: story bible and per-project choices in the browser store; my defaults and presets in the browser store.
- In: the script, references, shots, Scene Wall and review data held in App.tsx, plus models and keys from Settings. Out: the same lists are written back to App.tsx and autosaved into project.json; pictures, clips and recordings are stored in the project folder; clips go to the Timeline. Setup choices go to the browser storage of this PC under project_hub_ui_prefs_v1, by folder path, and not to the project.
- In: typed text, uploaded files, a script package folder, AI answers and pictures from the chosen providers. The story, script, style, moodboard and marketing pictures go to the story bible; people, places and props go to the reference list; shots go to the shot list. These three are part of the project that App.tsx saves. Setup models, sizes, seconds, frame shape, export target and run rules go to browser storage (project_hub_ui_prefs_v1) under the project folder path, or the title when there is no folder (ProjectHubWorkspace.tsx:650). Out: shots and references feed Storyboard and Filming; export target and pause rule feed the Autonomous run.
- The script comes from typing, a file, a PDF or a recording. The breakdown sends it to the text model and writes cards into the project's reference list. Picture jobs read a card, the style and the style frame, call the chosen provider, and write the picture back as a new version of the card. Shots hold names (and ids) of cards, and the pictures of the matching cards go along with every storyboard picture. References and shots live in App.tsx with 100 undo steps and are saved in the project folder. The moodboard, style references, personas and worldbuilding are in the story bible. Picker model choices are in localStorage.
- In: the script, Story Bible, references (characters, places, products), style, persona, camera and lens choices, and the project's Setup choices. Work happens on one list of shots (ShotPrompt). Out: prompts and pictures go to the chosen picture or video provider; results come back as in-memory data and become versions of the shot. The list is saved by saveProjectToFolder into project.json, and pictures, clips, voices and frames are written to media/images/storyboards, media/videos/storyboards and media/audio/storyboards under names made from the SHOT NUMBER. Screen choices such as model and seconds are kept in the browser store per project (project_hub_ui_prefs_v1). Finished clips go on to the Timeline, an FCPXML file or a PDF.
- In: files, shot cues, references and picture or sound models. Out: the script and title, marketing assets and extras in the story part of the project; sounds, cards and transitions on the Timeline.
- The lists are fixed files in the app. The user's choices are saved in the story bible and in the shots of project.json. Own chips, lenses and movements are saved in browser storage and are shared by all projects.
- Presets are copied into the world and story fields of the project and saved with it.
- In: the shot picture or an older sketch as the base. Out: a PNG kept on the shot as sketchUrl, which is sent as the layout guide with the next paid picture of that shot.
- In: shots, references and the story bible of the open project. Out: a clip request per shot; the result is saved on the shot as videoUrl and videoVersions, stills as imageVersions. Burst jobs live only in memory. Film look and saved looks: the story bible and localStorage.
- Shots come in from the project; stabilise sends a project-relative path to the desktop app and gets a new file address back.
- Fields are read from and saved to the project's storyBible; copy goes to the clipboard.
- Shot data in; review results and PDF page chunks out.
- Script and references come from the project; shot lists go back to the project's shots.
- Shot prompts in, stills and settings out to the project.
- Package text files are parsed into story, world, references and shots and merged into project state, then saved with the project. Chat lives in memory only; a saved line is appended to the script.
- Package files in, shots and world data into the open project; run controls act on the batch queue.

## Works well, keep

- The world step is broad and practical, with a readiness list of four items.
- Lore and looks explain what the AI will do with them.
- Setup rules are pure functions with good tests.
- Links from reviews, the scene map and the Scene Wall follow a shot when its number changes (src/App.tsx:1251-1266)
- Batches read the newest state for every item and keep the reason of each failure (src/workspaces/ProjectHubWorkspace.tsx:4498-4651)
- The Director shows a preview before its plan is applied (src/workspaces/ProjectHubWorkspace.tsx:5774)
- Script Doctor keeps the original and all revisions
- One rule picks the voice for every part of the app (src/services/resolveVoice.ts)
- Undo works on script, shots and references during a session
- Script package import shows a preview, lists what will be replaced and keeps a restore point (PackageImportButton.tsx:86).
- Director plans are saved as snapshots and applying one asks first and keeps finished frames, clips and voices (useDirectorPhase.ts:458).
- Undo and redo cover story, references and shots while the app stays open (App.tsx 1317-1396).
- Reference pictures keep their versions, and renaming a reference follows into the shots (useConceptPhase.ts 176-206).
- Setup changes the same values as the pipeline pages, so there are no two truths (SetupPhase.tsx, setupApply.ts).
- The batch for missing concept pictures has stop, retry and rate limit handling.
- Long clips are offered as an honest chain of shorter clips instead of a hidden stretch (SetupPhase.tsx:460-513).
- Reference pictures keep older versions, so a poor new picture can be switched back.
- The Director apply window shows what will be replaced and keeps finished pictures and clips.
- The breakdown has a rule-based fallback, so a failed AI answer still gives cards from the scene headings.
- 'Generate All' for base pictures, outfits and ages only fills what is missing.
- Failures of character angles are named in one clear message.
- A storyboard frame that cannot be read stops the shot before a paid clip is started.
- Every picture and clip is kept as a version, and a failed or stopped long shot puts the old clip back.
- Word rules, series locks and the spending ledger go through the same steps for the single button and the batch.
- Batches share one pool of places, slow down when the provider says too many, and can be resumed after a restart.
- The final prompt preview for filming uses the same functions as filming itself.
- Costs and size changes are shown next to the choice before the money is spent.
- The soundtrack never plays over the model's own music without a question
- A second build of the same plan makes nothing twice
- Story changes can be undone with Ctrl+Z in the same session
- Every list has fixed ids and tests.
- Documentary templates ask for real facts and do not invent them.
- The lore helper accepts untidy answers from the text model and says when there is no usable list.
- Movements carry honest notes on what was tested.
- World lists are large and agree with each other
- Pure functions that are easy to test
- The sketch really reaches the picture model as a layout guide
- An unreadable start frame never silently becomes a text-only clip.
- A burst still never replaces a frame unless the person picks that, and the old frame stays a version.
- The locked film look keeps its exact words.
- The length list shows only real model lengths and chaining is a separate choice with the clip count.
- Clear refusal messages
- Length warnings for title and tags
- One place to copy everything
- A missing review is never read as score 0
- The same rules serve the app and agents
- Prepare step before paid generation.
- The importer reports fields it cannot place
- A changed script is kept as a revision
- A locked film look is not overwritten by a file
- Import is previewed before it changes anything

## In use

- The last opened world section is remembered.
- Props onBack and backLabel are accepted by the panel but no back button is drawn.
- Steps are in a strip with a next step panel; one scene can be chosen for Storyboard and Filming
- Some work covers the whole page while it waits (rewriting, extra shot, all prompts, re-film queue); batches do not
- Errors show in a red bar at the top; two success messages use the same red bar
- Ctrl+Z undoes script and shot changes, but not while the cursor is in a text field, and only until the project is closed
- The Concept header has many buttons in one row, and the last one, Next: Storyboard, turns into the main coloured button when all pictures are ready.
- Short text tasks cover the whole page while they run. Outfit, angle and shot list runs show only a small bar at the top.
- The run bar has Stop only for the concept picture run and the shot list (ProjectHubWorkspace.tsx 5409-5419).
- A new reference is added but not selected in the grid, so the panel on the right still shows the old one (ReferenceInspectorGrid.tsx:22).
- Ctrl+Z restores replaced work only while the app is still open.
- The Script step opens the breakdown with one button; a cover blocks the page while it runs, and picture runs use a small bar so work can go on.
- The Approve and Reject list for auto-links is on the Script step, but the app jumps to the Concept step when linking ends, so it is easy to miss.
- The style reference window has no Escape key handling of its own and closes by Done or a click outside.
- The PDF import does not clear its file box, so choosing the same file again does nothing.
- Storyboard: 1) make the shot list, 2) check Setup chips, 3) Generate, 4) open a shot in the panel on the right to correct it, 5) Next: Filming.
- The bar keeps four main buttons and puts the rest under More; Setup opens as a drawer on the chosen control.
- Empty Storyboard says 'Complete the storyboard phase first' although the user is already on that step.
- The model lists on Storyboard and Filming open only with the mouse.
- The windows for library, full view, relight, inpaint and new project have no Escape key handling; only the animatic has.
- Re-Film Drift Queue covers the hub with a waiting message until the last shot is done.
- The upload gives no message when a scan has no text
- The Generate button for marketing disappears when no key is ready, without a reason
- A chip row has search, groups and a tab for the user's own chips.
- A chip that already exists is refused with a clear sentence.
- Brush size, Clear and Done are practically out of reach because the pad closes when the mouse leaves the drawing
- Long shots show clip 1 of N in the status line.
- The scene burst overlay does not close with Escape; the shot burst dialog does.
- Chat: Enter sends, Shift+Enter adds a line, errors show under the chat and the message returns to the box

## Overlaps

- **SERIES**: The same World panel is used for the series world book Suggestion: Keep one panel, but give it its own typing buffer so it is safe with a slow save. (src/series/WorldStep.tsx:30-43)
- **SYS_SCENE_WALL**: The wall is a step inside the hub and also its own page Suggestion: Keep one shared part, as now, and let both show the same state (src/App.tsx:1309, src/workspaces/project-hub/pipelineB.test.ts:58)
- **TEAM**: The Team page shows the same hub in team mode Suggestion: Keep apart as decided; the hub itself is shared (src/App.tsx:10031, src/App.tsx:10049)
- **SYS_AUTONOMOUS**: Two ways to assemble a rough cut with nearly the same code Suggestion: Share one function, so the order fix is made once (src/components/NarratorPanel.tsx:155, src/services/autonomousFinish.ts:102)
- **Storyboard step of the same page**: Two buttons make the whole shot list: Next: Storyboard in Concept and Generate from Script in Storyboard Suggestion: Keep one. The button in Storyboard is the honest one; the Concept button should only navigate. (src/workspaces/project-hub/ConceptPhase.tsx:712, src/workspaces/project-hub/StoryboardPhase.tsx:709)
- **Character card and the other reference cards**: Two code paths make a base picture Suggestion: Share one part, so the lock, Stop and prompt rules are the same for all types. (src/workspaces/project-hub/ConceptPhase.tsx:1202, src/workspaces/project-hub/useConceptPhase.ts:219)
- **Reference tools of the agent**: The agent tool removes a deleted reference from shots; the page does not Suggestion: Share one remove function. (src/services/projectAgentTools.ts:1932, src/workspaces/project-hub/ConceptPhase.tsx:1222)
- **MOODBOARD**: Two moodboards: the tab on the Script step and the Moodboard page Suggestion: Share one picture list and make the tab a small view of the Moodboard page, so auto-link also works from there. (src/workspaces/project-hub/useMoodboard.ts:42, src/workspaces/project-hub/StyleReferencePicker.tsx:117)
- **ASSET_LIBRARY**: Two loaders for pictures of other projects Suggestion: Share useLibraryAssets; that also fills the empty Library tab of Style references. (src/workspaces/project-hub/useLibraryPicker.ts:49, src/hooks/useLibraryAssets.ts:191)
- **SCRIPT_GEN_LIBRARY**: Both make characters, places and outfits from a script Suggestion: Keep both, but use the same rules to decide that two names are the same card. (src/workspaces/project-hub/useScriptBreakdown.ts:389, src/services/projectPackage.ts:358)
- **EXPORT**: Two XML exports for other editors Suggestion: Share one part: the Review buttons should call the Export page's exporters. (src/workspaces/project-hub/useProjectExports.ts:519, src/utils/xmemlExport.ts:2)
- **SOUND**: Shot order for cues, music and narration is worked out again in several services Suggestion: Share one order function, because each copy sorts by shot number. (src/services/cuePlan.ts:81, src/services/animatic.ts:52, src/services/autonomousFinish.ts:122)
- **BULK_QUEUE**: Three ways to run many shots: the batch bar, the older 'generate all' functions, and the re-film loop Suggestion: Merge into the batch bar's system, so limits, Stop and failures work the same. (src/hooks/useBatchRun.ts:194, src/workspaces/ProjectHubWorkspace.tsx:4283, src/workspaces/ProjectHubWorkspace.tsx:4395)
- **SCRIPTFLOW**: Script reading Suggestion: Merge into one reader. (src/services/pdfParsingService.ts versus src/services/scriptImport.ts)
- **VIDEO_GEN Burst Frame**: Three entry points for a burst with different rules for length and prompt size. Suggestion: Keep the three places, share one fit function. (src/components/BurstFrameShotModal.tsx:104, src/components/BurstScenePanel.tsx:123, src/workspaces/VideoGenerationWorkspace.tsx:1262)

## Missing

- Undo button on the World page itself (only Ctrl+Z works)
- Export of the world as a readable document for a client or crew
- Swap order of factions, places and terms
- Saved versions of the shot list, so an earlier list can be brought back after a restart
- Moving a shot to another place by dragging
- A message with an Undo button after a script or shot list was replaced
- A choice, when directing again, between keeping and changing camera, light and spoken line
- A list of earlier scripts with view, compare and restore. The app already saves some old versions but no screen shows them.
- Import of Final Draft (.fdx) and Fountain files as a single script; the upload box accepts neither.
- A question before a new script, a new shot list or new outfits replace existing work.
- Day, night and weather versions of one place, stored side by side, so a shot can choose.
- A Stop button for runs that make outfits, angles and ages for the whole cast.
- A clear cost before Generate Outfits and Generate Angles, because one click can make 4 to 8 paid pictures.
- Setup choices saved inside the project file, so they travel with the project.
- A review list before a new breakdown changes existing cards (new, changed, same).
- An automatic copy of the script before it is replaced.
- One reference picker on the shot that works by card, not by similar names.
- A clear 'main picture' choice that angle making cannot change.
- The count and price of pictures before 'Generate All' on the Concept step.
- A lasting file name per shot (by its fixed id), so that numbers can change without touching media.
- Drag to reorder shots inside a scene.
- Delete or duplicate a shot with a button (deleting exists only as an agent tool, as far as I found).
- Handles: extra frames at the start and end of clips in the XML export.
- A frame-rate choice for the XML exports that follows the project.
- Final Draft (.fdx), Fountain and EPUB in the script upload
- A saved earlier version of the script before an upload
- A sound piece that can be made again when its cue changes
- A file copy of the user's own chips.
- A note of how much of a long script was read.
- Undo a stroke
- Colour choice and eraser
- Pen pressure
- A way to say what happens in each part of a long shot.
- Continue a long shot from the clip that failed.
- A strip that shows the joins of a chained shot for checking.
- Chapter times taken from the cut film
- The chat is not kept, so a good exchange is lost on close (by design; only single lines can be saved)

## Improvements, best first

- Count looks and notes in the empty check and keep them when a template is used
- Name looks and notes in the Replace and Clear questions
- Ask before a library look is removed, or offer Undo in a notice
- Copy sizes, seconds, frame shape and style too when copying from another project, or say in the menu that only models and switches are copied
- Never replace a shot list or script without a question when one exists, and keep a dated copy in the project
- Write every long-running result back into the newest list, by shotId and not by number
- Give all shots new numbers in screen order after one scene is replaced, or use screenOrder everywhere
- Save the Setup choices in project.json and use browser storage only as a default for new films
- Send Re-Film Drift Queue and Write All Prompts through the same batch as the other steps
- Make Next: Storyboard only change the page. When there is no shot list, show the existing Generate from Script button there (StoryboardPhase.tsx:709).
- Add one shared step, replaceScript, that keeps the old script as a revision and asks when there is one; use it for upload, AI Writer, PDF import and transcript.
- Use one function for setting the visual style that always writes storyBible.selectedStyle, and remove the second copy visualStyle.
- Send all paid picture calls in the hub through one place that checks the lock, the spending limit, the double click and Stop.
- Save Setup choices in the project file and use browser storage only as a cache.
- Match shots to cards by saved id first, then by exact name, and only then by similar name with whole words.
- Let the breakdown add new cards and never merge two cards that already exist; show suggested changes for approval.
- Use one function for every reference picture, with the lock, Stop, spending check and same prompt inside it.
- Keep the base picture as main when angles are made.
- Pass updater functions to setReferences after every AI wait, never a list copied before the wait.
- Limit the scene range box (such as 1-10000000) to the real number of scenes before it counts through the range; the tested function took 7 seconds for that value.
- Progress text such as 'Generating world' should use the status line, not the red error banner.
- Name saved pictures, clips, voices and frames by shotId instead of shot number, or give the in-memory shots their new addresses after every save.
- Keep the user's prompt and the last sent prompt in two fields; always rebuild from today's settings and use the refined words only while nothing changed.
- Put one function in charge of film order (screenOrder already exists) and use it in the animatic, PDF, rough cut, chapters, cue plan and exports.
- Use the project's picture shape for every video model through one helper, and warn when a model cannot make it.
- Count every paid start in one place just before the provider call, not in the batch only.
- Run the Re-Film Drift Queue through the same batch system as filming.
- Use the ScriptFlow reader for every script upload, and ask before a script is replaced
- Save marketing changes against the newest list
- Remember the cue text of each built piece, and offer to renew only the changed ones
- Read a long script in parts, or say which part was read.
- Join the marketing prompt with spaces and add a test for the full sentence.
- Add a small test for creativeDnaService
- Save only on Done, and only if something was drawn
- Add Remove sketch and Undo
- Give each chained clip its own part of the action and the line.
- Keep chained pieces until the join is accepted.
- Tie burst jobs to project and scene.
- Fix the tags box
- Use real shot or Timeline durations for chapters
- Make includeUrls return usable paths.
- When a package is applied to a project whose shots were renumbered, match shots by lasting id or warn
- Save before taking the pre-import snapshot so it holds the newest edits

## Tests

- projectSetup has 13 tests. Nothing tests isWorldEmpty with looks or notes, or the panel's typing with a slow save.
- There are tests for the pure helpers (merging scenes, keeping production data, voice choice). The page tests mostly look for words in the source text. No test runs the shot list step, the extra shot step, the direct scene step or a script replacement.
- setupPhase, pipelineB and pipelinePagesControls tests check mostly that words exist in the source files. setupPatch, setupReveal and outfitEndpointModel test small pure functions. No test runs Next: Storyboard, Edit Selection, the style presets, Overwrite all with Undo import, script upload over an existing script, or the lock on a character card.
- Real tests run setupPatch, setupReveal and the model choice rules of outfitAngleModels. Several others only search the source text (character start over, age line, Director bias, angle failure notice). I found no test that runs conceptMatching, useMoodboard, useScriptBreakdown, useDirectorPhase, useLibraryPicker or useMarketingImages, which is where the main faults are.
- Existing tests mostly check that button names and function names are present in the source text (pipelineB, filmingControls, storyboardBatchGuards), plus small pure functions (hub settings, clip error words, text cards, angle notice). Nothing tests a save after shots were renumbered, a second render after a setting changed, reopening after an inpaint, film order in the animatic or PDF, or whether the Premiere file is a Premiere format.
- cueBuild (8), cuePlan (6), cueTimeline (15), textCard (10), extraDocuments (16) and scriptMinutes (2) are tested. No test for the marketing section, documentParsingService or pdfParsingService, which hold the most serious faults found here.
- Good tests for the lists, chips, lore guide, genre words and camera rules. buildExtraAssetPrompt has no test.
- worldPresets.test.ts and marketingShape.test.ts exist; none seen for creativeDnaService.
- None.
- longShotChain, burstStoryboard, burstStoryboardJobs, filmLook, filmLookScene, defaultShotSeconds and frameChain have tests. Nothing tests what each chained clip receives, the panels, or a scene change after a burst.
- animatic.test.ts and stabilizeClip.test.ts exist; not opened.
- publishDetails.test.ts covers the pure chapter and text functions; no screen test of the tags box was seen in the list.
- directorAgent, directorScenes and directorPlanValidation cover splitting, coverage, merging and keeping media.
- projectPackage has a large test file (parse and apply); characterChat and conceptRun have tests.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0004 | P0 | Next: Storyboard on the Concept step writes a new shot list over the present one | confirmed | src/workspaces/project-hub/ConceptPhase.tsx:713 |
| F-0051 | P1 | Two marketing pictures at once: the first paid picture is lost and its button stays blocked | confirmed | src/components/ExtraAssetsSection.tsx:98 |
| F-0052 | P1 | The storyboard sketch pad closes after the first stroke and can save a blank sketch | confirmed | src/components/SketchCanvas.tsx:84 |
| F-0053 | P1 | Directing a scene again keeps the old camera, light, movement and spoken line | partly right | src/utils/directorPlanValidation.ts:102 |
| F-0054 | P1 | After one scene is directed again, the animatic and the assembled rough cut play the scenes in the wrong order | confirmed | src/utils/directorScenes.ts:156 |
| F-0055 | P1 | A locked character is still regenerated, and Stop on its card does nothing | confirmed | src/workspaces/project-hub/ConceptPhase.tsx:1202 |
| F-0056 | P1 | PDF to Moodboard replaces the script without asking | partly right | src/workspaces/project-hub/useMoodboard.ts:397 |
| F-0057 | P1 | Running Analyze Script again deletes existing cards and their pictures | confirmed | src/workspaces/project-hub/useScriptBreakdown.ts:452 |
| F-0058 | P1 | After the first picture, changes to light, lens, shot type, persona, wardrobe or film look are not sent when the picture is made again | confirmed | src/workspaces/project-hub/useShotImageGeneration.ts:710 |
| F-0059 | P1 | Every clip of a chained long shot gets the full spoken line, the full recording, the same action and the end frame | partly right | src/workspaces/project-hub/useShotVideoGeneration.ts:676 |
| F-0060 | P1 | A failed or stopped long shot throws away the clips already paid for | confirmed | src/workspaces/project-hub/useShotVideoGeneration.ts:1606 |
| F-0061 | P1 | A new shot list for one scene overwrites work done in other scenes meanwhile | confirmed | src/workspaces/ProjectHubWorkspace.tsx:3566 |
| F-0062 | P1 | A visual style set from Setup, a package or a suggestion is lost | partly right | src/workspaces/ProjectHubWorkspace.tsx:5397 |
| F-0063 | P1 | An inpainted picture is lost after reopening the project, and a second inpaint throws away the first | confirmed | src/workspaces/ProjectHubWorkspace.tsx:5828 |
| F-0259 | P2 | The burst of a single shot is not fitted to the filming model | one reader only | src/components/BurstFrameShotModal.tsx:104 |
| F-0260 | P2 | After a scene burst, changing the scene keeps the old stills and puts them into the new scene | confirmed | src/components/BurstScenePanel.tsx:87 |
| F-0261 | P2 | Upload on a marketing asset throws away its earlier pictures | one reader only | src/components/ExtraAssetsSection.tsx:90 |
| F-0262 | P2 | Removing a look from the personal library has no question and no undo | one reader only | src/components/ProjectWorldbuildingPanel.tsx:1291 |
| F-0263 | P2 | Rebuild chapter times assumes every shot is 8 seconds and ignores each shot's own length | confirmed | src/components/PublishPanel.tsx:30 |
| F-0264 | P2 | Tags cannot be typed in Marketing, Publish details: the comma and the space vanish as you type | confirmed | src/components/PublishPanel.tsx:82 |
| F-0265 | P2 | Focal length cannot be typed: 50 becomes 80, 35 becomes 85 | confirmed | src/components/ShotLookPanel.tsx:29 |
| F-0266 | P2 | A world template replaces your own looks and art notes without asking | confirmed | src/data/worldbuildingPresets.ts:792 |
| F-0267 | P2 | The animatic, storyboard PDF, automatic rough cut and chapter times use shot numbers instead of film order | confirmed | src/services/animatic.ts:52 |
| F-0268 | P2 | The export target stays when the frame shape is changed, and the Autonomous render uses it | one reader only | src/services/autonomousFinish.ts:191 |
| F-0269 | P2 | A changed music or effect cue is not built again, and moved clips give a second soundtrack | confirmed | src/services/cueBuild.ts:47 |
| F-0270 | P2 | Script Doctor through Replicate can break the Script page | one reader only | src/services/geminiService.ts:1655 |
| F-0271 | P2 | The Project script from a PDF is full of tags such as [ACTION] and [DIALOGUE] | confirmed | src/services/pdfParsingService.ts:112 |
| F-0272 | P2 | Export to Timeline with 'Replace' can show one shot twice after shot numbers changed | confirmed | src/services/roughCutReplace.ts:9 |
| F-0273 | P2 | Removing a reference does not remove its picture from the shots | one reader only | src/workspaces/project-hub/ConceptPhase.tsx:1222 |
| F-0274 | P2 | Marketing hides the Generate button for users without a Gemini key | one reader only | src/workspaces/project-hub/MarketingPhase.tsx:541 |
| F-0275 | P2 | Clicking a visual style preset adds it to the old style instead of replacing it | confirmed | src/workspaces/project-hub/ScriptPhase.tsx:1046 |
| F-0276 | P2 | Overwrite all in Setup is recorded for one row only, so Undo import is incomplete | confirmed | src/workspaces/project-hub/SetupPhase.tsx:279 |
| F-0277 | P2 | Setup says a character has no voice when the voice is not from ElevenLabs | confirmed | src/workspaces/project-hub/SetupPhase.tsx:545 |
| F-0278 | P2 | Failed angles and prompts for places and props are hidden | partly right | src/workspaces/project-hub/useConceptPhase.ts:773 |
| F-0279 | P2 | The Library tab of Style references is empty until another window has loaded it | one reader only | src/workspaces/project-hub/useLibraryPicker.ts:50 |
| F-0280 | P2 | Auto-link removes hand-added references from every shot | confirmed | src/workspaces/project-hub/useMoodboard.ts:106 |
| F-0281 | P2 | Reject on an auto-link often leaves the picture in place | confirmed | src/workspaces/project-hub/useMoodboard.ts:151 |
| F-0282 | P2 | Auto-link only ever looks at the first 12 moodboard pictures | one reader only | src/workspaces/project-hub/useMoodboard.ts:209 |
| F-0283 | P2 | PDF to Moodboard throws away the characters and places it has just found | confirmed | src/workspaces/project-hub/useMoodboard.ts:352 |
| F-0284 | P2 | Each Analyze Script run adds more, sometimes opposite, text to the descriptions | one reader only | src/workspaces/project-hub/useScriptBreakdown.ts:477 |
| F-0285 | P2 | A shot filmed once without a line keeps 'no speech' in its prompt after a line is added | confirmed | src/workspaces/project-hub/useShotVideoGeneration.ts:562 |
| F-0286 | P2 | Setup choices are kept on this PC by folder path, not in the project | partly right | src/workspaces/ProjectHubWorkspace.tsx:650 |
| F-0287 | P2 | Narration on a shot without a listed character is spoken by the first character, not by the narrator | confirmed | src/workspaces/ProjectHubWorkspace.tsx:2031 |
| F-0288 | P2 | One picture that cannot be read stops every concept picture | one reader only | src/workspaces/ProjectHubWorkspace.tsx:2100 |
| F-0289 | P2 | Edit Selection can rewrite the wrong place in the script | confirmed | src/workspaces/ProjectHubWorkspace.tsx:2937 |
| F-0290 | P2 | A picture or clip still being made can land on the wrong shot after Add Extra Shot | confirmed | src/workspaces/ProjectHubWorkspace.tsx:3390 |
| F-0291 | P2 | The clip review looks only at the first six seconds | one reader only | src/workspaces/ProjectHubWorkspace.tsx:3962 |
| F-0292 | P2 | Re-Film Drift Queue cannot be stopped as a whole and counts failed shots as filmed | confirmed | src/workspaces/ProjectHubWorkspace.tsx:4416 |
| F-0293 | P2 | Shrink all pictures can drop pictures made at the same time | one reader only | src/workspaces/ProjectHubWorkspace.tsx:5721 |
| F-0571 | P3 | The scene burst window and the picture preview cannot be closed with Escape | one reader only | src/components/BurstScenePanel.tsx:177 |
| F-0572 | P3 | Marketing "Generate with AI" disappears without a reason when no key is ready | one reader only | src/components/ExtraAssetsSection.tsx:412 |
| F-0573 | P3 | Clicking the words 'Controlled by' changes the first faction | one reader only | src/components/ProjectWorldbuildingPanel.tsx:936 |
| F-0574 | P3 | Marketing prompts join words without a space | one reader only | src/data/extraAssetTypes.ts:233 |
| F-0575 | P3 | Suggest from script reads only the first part of a long script and does not say so | one reader only | src/data/loreGuide.ts:154 |
| F-0576 | P3 | Choosing the same file again does nothing | one reader only | src/workspaces/project-hub/ReferenceCard.tsx:70 |
| F-0577 | P3 | The model lists and several windows cannot be used with the keyboard | one reader only | src/workspaces/project-hub/StoryboardPhase.tsx:841 |
| F-0578 | P3 | Two texts on Storyboard are wrong | one reader only | src/workspaces/project-hub/StoryboardPhase.tsx:2428 |
| F-0579 | P3 | One unreadable reference picture stops a marketing picture | one reader only | src/workspaces/project-hub/useMarketingImages.ts:57 |
| F-0580 | P3 | The same PDF cannot be chosen twice in a row | one reader only | src/workspaces/project-hub/useMoodboard.ts:429 |
| F-0581 | P3 | An angle picture gets the wrong model name, skips the word rules and cannot be stopped | one reader only | src/workspaces/project-hub/useShotImageGeneration.ts:964 |
| F-0582 | P3 | The cinematography score can never appear | one reader only | src/workspaces/project-hub/useShotImageGeneration.ts:1054 |
| F-0583 | P3 | The choice All scenes is not kept when a Scene Wall is in use | one reader only | src/workspaces/ProjectHubWorkspace.tsx:1663 |
| F-0584 | P3 | Write All Prompts hides failures and cannot be stopped | one reader only | src/workspaces/ProjectHubWorkspace.tsx:3295 |
| F-0585 | P3 | Good news is shown in the red error bar | one reader only | src/workspaces/ProjectHubWorkspace.tsx:3600 |
| F-0586 | P3 | The Compare Versions window cannot be used well with the keyboard or a screen reader | one reader only | src/workspaces/ProjectHubWorkspace.tsx:5861 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
