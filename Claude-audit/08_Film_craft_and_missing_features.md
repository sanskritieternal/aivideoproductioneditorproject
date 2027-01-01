# Film craft and missing features

The app seen by a director and an editor, stage by stage, from idea to delivery. Version 4.0.20, commit `9dfbd074`.

## How to read this

| Mark | Meaning |
|---|---|
| F-0001 | A finding. Full text in [data/backlog.json](data/backlog.json) |
| "read" | Checked in the code, not watched running. This is the default here |
| "seen running" | Watched in the app with stand-in providers. Nothing was checked with a real provider key |
| (one reader) | The finding has had no second check |
| (partly) | The second check agreed only in part |

Parts 1 to 3 are facts and my inferences. Part 4 holds proposals. Feature lists for each page are in [modules/](modules/) and are not repeated here.

## 1. Main conclusions

These are my inferences from the facts below.

1. **The breadth is already there.** Most stages of a film have a screen, from topic research to YouTube upload (read; the upload was not tried). A rough film went from script to a 1080p file (seen running, stand-in providers).
2. **What a professional would miss most is safety of the work, not features.** Shot lists, pictures and cards can be replaced, lost or swapped (F-0004, F-0014, F-0057, F-0089).
3. **What you approve is not always what you get.** Preview and export differ (F-0028, F-0030, F-0029, F-0033). Film order goes wrong after a scene is directed again (F-0054).
4. **A film cannot yet be revised calmly.** There are no screens for earlier scripts or saved shot lists, and shot numbers still carry media, notes and links (F-0014, F-0312, F-0066).
5. **The spending limit cannot be relied on** (F-0010, F-0087). For a film-maker this is production control, the same as a budget.
6. **Build new things only after the above.** The best new features are a review-and-take desk, a script revision view, a real animatic and a clean handoff to another editor.

## 2. What must work before any new feature

| Craft promise | What breaks it | Findings |
|---|---|---|
| My shots and pictures stay mine | Insert or renumber, save twice: one shot's picture overwrites another's (seen running) | F-0014 |
| | A new shot list replaces the old one; with no pictures there is no question (seen running) | F-0004 |
| | Analysing the script or making outfits again replaces cards and pictures | F-0057, F-0089 |
| The project saves | Several ordinary actions can make every later save fail | F-0001, F-0007, F-0008, F-0091 |
| Film order is the story order | Animatic, PDF, rough cut and chapters follow shot numbers | F-0054, F-0267 |
| Preview equals export | Titles differ in size and motion; a zero value exports as 100; proxies can be exported | F-0028, F-0030, F-0029, F-0033 |
| The cast looks right | Similar names send the wrong picture to a shot | F-0083 |
| | A child whose age is only in the Age field is drawn in underwear or a swimsuit | F-0084 |
| My choices reach the model | Light, lens, shot type, wardrobe or look changes are not sent on a second picture | F-0058 |
| | Nine video models are asked for 16:9 in a vertical project | F-0104 |
| Money stays inside my limit | The limit needs a hand-typed price; agents and autonomous runs can pass it | F-0010, F-0037, F-0087 |

F-0084 is a child-safety fault. I would fix it first.

## 3. Stage by stage

### 3.1 Idea, research and script

**There:** topic research, a generator wizard with research, bible, script, shots and extras; AI Writer; Script Doctor with revisions; upload of PDF, Word, spreadsheet and text; package import; a second script page (Auteur Script Studio) with branches and history; ScriptFlow Gen. See [PROJECT](modules/PROJECT.md), [SCRIPT_GEN_WIZARD](modules/SCRIPT_GEN_WIZARD.md), [AUTEUR_SCRIPT_STUDIO](modules/AUTEUR_SCRIPT_STUDIO.md).

**A professional would miss**
- A list of earlier scripts with compare and restore. Some old versions are saved but no screen shows them ([PROJECT](modules/PROJECT.md)).
- Final Draft (`.fdx`) upload, and Fountain upload in the Script step. That upload box accepts neither (read). ScriptFlow reads Fountain, and the Setup package import takes `.fountain` files as package text.
- Locked scene numbers and marked changes. Celtx has this ([Celtx†](https://support.celtx.com/hc/en-us/articles/360009310173-The-Film-TV-Script-Editor)).
- A link between the script pages. Auteur Script Studio cannot use the project's script or shots, or make shots from its beats.
- Undo for AI drafts in the wizard. Typed text can be lost to a late AI answer (F-0069). Changing chapter count deletes chapters (F-0005).

**Inference:** there are three places to write a script, and none is the clear master for the film.

### 3.2 Breakdown, cast and world

**There:** Analyze Script makes character, place and prop cards; concept pictures with earlier versions; outfits, ages, locks, voices; world book, factions, maps; series universe. See [SYS_CHARACTER_IDENTITY](modules/SYS_CHARACTER_IDENTITY.md), [SERIES](modules/SERIES.md).

This is stronger than a normal breakdown tool for AI work: the card feeds the picture and the voice.

**A professional would miss**
- A review list before a new breakdown changes cards: new, changed, same.
- A scene table: who and what is in each scene, with outfits by scene ([SYS_OUTFIT](modules/SYS_OUTFIT.md)). StudioBinder sells this as breakdown reports ([StudioBinder†](https://www.studiobinder.com/script-breakdown-software/)).
- Day, night and weather versions of one place kept side by side. A place has one time-of-day setting (read).
- Using a character from another film. The library shows them but cannot add them to the open project (seen running). Reuse works inside one series.
- In series work, settings that carry forward. Time skips and end-of-episode state do not reach the next episode (F-0077, F-0078).

### 3.3 Look and visual design

**There:** art styles, film look with layers and lock, camera, lens, movement and lighting libraries, moodboards, saved looks. The camera vocabulary is a real strength ([SYS_CAMERA_LOOKS](modules/SYS_CAMERA_LOOKS.md)).

**A professional would miss**
- A moodboard that is safe to use (F-0001, F-0002, F-0038).
- Sending a picture from the Moodboard page straight to a character, place or shot ([MOODBOARD](modules/MOODBOARD.md)). The mood board inside the Script step can already auto-link pictures to cards.
- Export of a board or the world book to show a client or crew.

### 3.4 Directing and shot planning

**There:** Director with personas, plan and apply; storyboard frames in batch; sketching; Scene Wall; Scene Map with floor plan, cameras and CSV; 3D Set Design; Previs; coverage review; camera rules including the 180-degree line and screen direction. See [SCENE_MAP](modules/SCENE_MAP.md), [SET_DESIGN](modules/SET_DESIGN.md).

**A professional would miss**
- Keep or change choices when a scene is directed again. Old camera, light and line stay (F-0053, partly).
- A stable link between a plan shot and a storyboard shot (F-0066).
- Drag to move a shot, plus visible delete and duplicate.
- A sketch pad that keeps more than one stroke (F-0052).
- A preview of what "Send all to storyboard" will change.

**Inference:** there are several planning tools (Director, Scene Wall, Scene Map, Previs, Set Design, Choreography, Cue Timeline). Their weak point is the joins, not the tools.

### 3.5 Animatic

**There:** storyboard pictures played in order, timed from the spoken words ([src/services/animatic.ts](../src/services/animatic.ts)).

**A professional would miss** (read)
- Sound. The player plays pictures and captions, with no voice or music.
- A video file of the animatic. I found no export in the player.
- Hand-set timing per picture that carries to the cut.

Boords offers an MP4 animatic ([Boords](https://boords.com/features)); Katalist adds a scratch voice ([Katalist](https://www.katalist.ai/agentic-storyboarder)). This is the cheapest place to judge a film before paying for clips.

### 3.6 Filming: images and video

**There:** per shot, per scene and whole-film runs with Stop and Hold; first and last frame; chaining; clip review by a vision model; takes with compare and best-take in Project work; lip sync; upscale; many providers and own endpoints.

**A professional would miss**
- One place for takes. Images and Video pages have no take comparison and a small result area (seen in screen captures, [report 06](06_Screens_and_UX.md)). Shot & Take Manager's use and archive of takes are listed as broken or unverified ([SHOT_MANAGER](modules/SHOT_MANAGER.md)).
- Several variations of one prompt side by side.
- Prompt, pictures and settings stored with each clip, so it can be remade with one change ([VIDEO_GEN](modules/VIDEO_GEN.md)). Flow keeps old versions with prompts ([Flow](https://support.google.com/flow/answer/16935718?hl=en)).
- A seed for cloud image models.
- A list of provider jobs that can be fetched again. The Activity list shows tasks, not this. Paid work can be lost (F-0060, F-0101, F-0492).
- A price before Generate Angles and Generate Outfits ([PROJECT](modules/PROJECT.md), one reader). Batch runs such as Film all already show an estimate when a price is known (read, `src/services/batchEstimate.ts:130`).

**Kept on purpose, not a gap:** clip length is one setting per project; one speaker per shot.

### 3.7 Review and continuity

**There:** scores, notes and drawings on shots; change requests with tasks; continuity review; out-of-date marks; review sets; Team page. See [REVIEW](modules/REVIEW.md), [SYS_CONTINUITY](modules/SYS_CONTINUITY.md).

**A professional would miss**
- Comments pinned to a moment in a clip or cut. Runway has this ([Runway](https://runway.com/changelog)). The saved data has a time field for a review comment (`src/types.ts:2316`), but I found no screen that writes one.
- Notes that stay with their shot after renumbering (F-0312).
- Side by side view of the last frame of one clip and the first frame of the next.
- Out-of-date marks for changed spoken lines (F-0411, one reader) and changed reference pictures (read: the mark compares names, not the card pictures, `src/services/shotIdentity.ts`).
- Review without switching profile. The Director page shows only for Director profiles.

### 3.8 Edit

**There:** timeline with pro and Classic layouts, source and program monitors, ripple and roll drags, markers, J K L, multicam by sound, edit by words, Auto Cut, edit agent, proxies, render cache, and a separate Cut page with slip and slide. My inference: this is far more editing than the AI studios in the market check offer. See [EDIT](modules/EDIT.md), [TRIM](modules/TRIM.md).

**A professional would miss**
- Correct Auto Cut results. Several of its actions play or keep the wrong part (F-0022, F-0023, F-0025).
- Free length for stills and titles (F-0024).
- A speed change that retimes the clip and previews as it exports.
- A saved sequence shape. Vertical films reopen as 16:9 (F-0185, one reader).
- Delete on the Cut page (F-0480). Linked sound following a ripple trim there (F-0478, one reader).
- Locked tracks that stay locked for agents (F-0177, one reader).
- Undo for markers and track changes.
- One behaviour across Edit, Cut and Sound. Each has its own split, trim and delete.

Multi-clip selection is left out by your earlier decision; it waits for you (O-201).

### 3.9 Voice, music and sound

**There:** many voice engines, one locked voice per character, narrator, dubbing, translation, captions; music from models or cues; a Sound page with mixer, buses, inserts including a limiter, ADR cue list, stems, loudness meters and a loudness target. Export also has targets (-14, -16, -23, -24 LUFS), and Check delivery measures the finished file (read, `src/workspaces/export-pro/ExportFields.tsx:55`, `electron/export-guard.js:173`). See [VOICE](modules/VOICE.md), [SOUND](modules/SOUND.md).

**A professional would miss**
- A safe mixdown (F-0008) and undo on the mix (F-0383, one reader).
- Narrator recording that leaves character lines alone (F-0106).
- Recording of voice-over or ADR takes in the app.
- A mastering limiter that reaches the target on uneven material. The Mastering tab only turns the whole track down (F-0615, one reader).
- Mastering that works in the installed app (F-0378).
- One audio result. The export can use clip levels or the Sound mix, and they behave differently; speed changes shift pitch with a mix (F-0388).
- A flag when a shot's line changed after its voice was made.

### 3.10 Colour and effects

**There:** wheels, curves, qualifiers, windows, nodes, scopes, LUT in and out, grade copy, film emulation; compositing with layers, keying, 3D and depth, and handoff to Nuke and Natron. See [POST](modules/POST.md), [COMPOSITING](modules/COMPOSITING.md).

**A professional would miss**
- A check that the exported grade matches the preview (F-0029, F-0033).
- Tracking for power windows and keyframed grades.
- A compare wipe against a saved still. The present wipe compares the original with the graded picture. Gallery stills lose an imported LUT (F-0252).
- A composite that keeps the clip's trim and speed and returns to the timeline in one step (F-0018, F-0020).
- Sound through a composition, and nested compositions.

### 3.11 Delivery and publishing

**There:** codec, size and bit depth, ProRes, hardware encoding, caption burn-in, loudness, AI label, Check delivery, FCPXML, OTIO, Premiere XML, EDL, SRT, VTT, publishing packages per platform and private YouTube upload with the altered-content question. See [EXPORT](modules/EXPORT.md), [DISTRIBUTION](modules/DISTRIBUTION.md).

Check delivery is a strong feature.

**A professional would miss**
- No silent overwrite of an earlier export (F-0031).
- A handoff that opens cleanly in another editor:
  - "XML for Premiere" on Review writes a file Premiere cannot open (F-0202).
  - Premiere XML drops the sound of video clips (F-0197, one reader).
  - Handoff exports fail for media imported in the same session (F-0200, one reader).
  - OTIO rounds 23.976, 29.97 and 59.94 (F-0533).
  - I found no handle (spare frames) setting for FCPXML, Premiere XML or OTIO. The Nuke and VFX handoff has one (`src/workspaces/export-pro/ExportFields.tsx:467`).
- A tested import into Resolve and Premiere. The guide says it is not verified for all of them.
- Automatic labelling of generated shots. The automatic label covers recorded AI changes such as lip sync and character swap, not every generated clip (read, [src/services/aiChange.ts](../src/services/aiChange.ts)).

AAF is not built, by your decision.

### 3.12 Producing: cost, versions, team

**There:** cost ledger by scene, budget targets, project list, a Team page with a shared folder and chat, a second hosted product. Live presence and shot locks exist in the code but need a server; they were not tried ([TEAM](modules/TEAM.md)).

**A professional would miss**
- A limit that holds and a total that survives restart ([SYS_COST](modules/SYS_COST.md)).
- All films listed, not only the last eight (F-0064).
- A sign that someone else has the project open when no team server is set up (read, [TEAM](modules/TEAM.md)).
- Scheduling and call sheets exist in film tools ([StudioBinder†](https://www.studiobinder.com/film-scheduling-software/)). I do not propose them: an AI film has no shooting days.

## 4. Missing features (proposals)

"Module" is the page or system that should own it. Faults already listed in part 2 are not repeated as features.

### 4.1 Needed now

| Feature | Why | Module |
|---|---|---|
| Fixed shot identity, separate from the shot number, for media, notes and links | Every revision depends on it (F-0014, F-0312, F-0066) | [SYS_PROJECT_SAVE](modules/SYS_PROJECT_SAVE.md) |
| "Before you replace" window with keep, add or replace, and Undo | Stops loss of script, shot list, cards and outfits | [PROJECT](modules/PROJECT.md) |
| Saved versions of script and shot list, with compare and restore | A director must be able to go back | [PROJECT](modules/PROJECT.md) |
| Export never overwrites; adds a version number | A delivered file must not vanish (F-0031) | [EXPORT](modules/EXPORT.md) |
| Preview-equals-export checks for titles, grade and effects | The approved picture must be the delivered one | [EXPORT](modules/EXPORT.md) |
| Saved sequence shape and frame rate for the whole film | Vertical and NTSC work (F-0185, F-0533) | [EDIT](modules/EDIT.md) |
| One spending limit for every paid route, with price before the run | Production control | [SYS_COST](modules/SYS_COST.md) |
| List of paid jobs that can be fetched again | Paid work is not thrown away | [SYS_JOBS](modules/SYS_JOBS.md) |

### 4.2 Useful

| Feature | Why | Module |
|---|---|---|
| Animatic with scratch voice and music, timing per picture, MP4 export | Judge pacing before paying for clips | [PROJECT](modules/PROJECT.md) |
| Take desk: large viewer, side by side, pick, reject, delete | Choosing takes is the director's main job | [SHOT_MANAGER](modules/SHOT_MANAGER.md) |
| Settings stored with each clip and "make again with one change" | Repeatable results | [VIDEO_GEN](modules/VIDEO_GEN.md) |
| Fountain and FDX import in Project work | Scripts arrive in these formats | [PROJECT](modules/PROJECT.md) |
| Scene breakdown table with outfits, props and places | One view of what each scene needs | [PROJECT](modules/PROJECT.md) |
| Add a library character, place or prop to the open film | Reuse outside a series | [ASSET_LIBRARY](modules/ASSET_LIBRARY.md) |
| Handoff with sound, exact frame rates and handles, tested in Resolve and Premiere | Finishing often happens elsewhere | [EXPORT](modules/EXPORT.md) |
| Mastering that works in the installed app, with a real limiter | The loudness target exists; the mastering step does not work yet (F-0378, F-0615) | [SOUND](modules/SOUND.md) |
| Voice and clip marked out of date when the line changes | Stops old words in a new cut | [SYS_CONTINUITY](modules/SYS_CONTINUITY.md) |
| Outgoing and incoming frame side by side | Continuity is judged at the cut | [REVIEW](modules/REVIEW.md) |
| Time-coded comments on a clip or cut | Notes belong to a moment | [REVIEW](modules/REVIEW.md) |
| Disclosure summary for the whole film: which shots are AI-made, ready text per platform | YouTube and Meta have rules for realistic AI content, and EU AI Act Article 50 adds disclosure duties for some uses ([Commission](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act), [YouTube](https://support.google.com/youtube/answer/14328491?hl=en), [TechCrunch](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/)). Not legal advice | [DISTRIBUTION](modules/DISTRIBUTION.md) |

### 4.3 Advanced

| Feature | Why | Module |
|---|---|---|
| Cheap draft, then full quality of the same shot | Saves money. One video model here has a draft switch; I found no step that finishes the same take in full quality. Few other tools have it ([Runway](https://runway.com/changelog), [Flow](https://blog.google/innovation-and-ai/models-and-research/google-labs/new-creative-controls-google-flow/)) | [VIDEO_GEN](modules/VIDEO_GEN.md) |
| Locked scene numbers and marked script changes | Revision control for longer films | [PROJECT](modules/PROJECT.md) |
| Live script-to-shot link with a list of affected shots | Could set the app apart; Boords imports a script once only ([Boords](https://boords.com/features)) | [PROJECT](modules/PROJECT.md) |
| Batch grid over seed, prompt and settings | Model tests ([ComfyUI](https://docs.comfy.org/tutorials/basic/batch-generation.md), [FLORA](https://flora.ai/updates)) | [NODES](modules/NODES.md) |
| Tracked windows and keyframed grades | Shot matching | [POST](modules/POST.md) |
| Record voice-over and ADR takes | Human voice beside AI voice | [SOUND](modules/SOUND.md) |
| Send to composite and replace in one step, with sound | Effects work without manual rebuilding | [COMPOSITING](modules/COMPOSITING.md) |
| Price and result history per model for your own films | Choose models on your own evidence | [SYS_COST](modules/SYS_COST.md) |

### 4.4 Later

| Feature | Why | Module |
|---|---|---|
| Keep and write Content Credentials (C2PA) | Provenance is spreading ([Frame.io†](https://blog.frame.io/2025/12/09/october-november-2025-product-releases/)). I found no C2PA code by search | [EXPORT](modules/EXPORT.md) |
| Plugins or exchange with outside editors and review sites | Runway has editor plugins ([Runway](https://runway.com/changelog)); a good export comes first | [EXPORT](modules/EXPORT.md) |
| Client review links without an account | Boords offers this ([Boords](https://boords.com/features)). Hard for a local app | [REVIEW](modules/REVIEW.md) |
| Scheduling a public release | Now upload is private only, by design | [DISTRIBUTION](modules/DISTRIBUTION.md) |
| Nested compositions and parent layers | Larger effects work | [COMPOSITING](modules/COMPOSITING.md) |
| Phone viewing | Convenience | [REVIEW](modules/REVIEW.md) |

## 5. Where the app can lead

This is my reasoning, supported by the benchmark's own reasoning, not proven fact.

| Strength to build on | Condition |
|---|---|
| One project from script to editor export. The benchmark found no tool documented as covering the whole chain | The joins must stop losing work |
| Your own keys and true provider prices | The limit and the ledger must be right |
| Takes kept on your own disk, safe from retired cloud models | Save faults fixed first; settings are not yet stored with each clip |
| Cast, voice and world carried through picture, clip and series | Name matching and carry-forward fixed |

It is likely to stay behind cloud tools on live team review, client links and phone use.

## 6. What I could not check

- No picture, clip or voice quality was judged. Only stand-in providers were used.
- No export was opened in Premiere or Resolve.
- Competitor facts come from a market check made for this audit in December 2026. It is called "the benchmark" here and is not one of the report files. Links marked † were seen only in search results. Competitor apps were not used.
- Premiere OTIO status, later Premiere updates, and C2PA in some competitor outputs could not be verified.
- "I did not find" means a search of the code or the module reports, not proof of absence.
- How far the files were read is in [01_Coverage.md](01_Coverage.md). The feature counts are in [02_Features_and_decisions.md](02_Features_and_decisions.md).
