# Changelog

User-visible changes to AI Video Production Editor are recorded here. Keep the newest release first. This file covers **shipped application changes**; planned work belongs in [future improvements](future-improve/README.md), and page-level before/after evidence belongs with the [live UI improvement plan](docs/live-studio-ui-improvement-plan.md).

## [Unreleased]

## [4.0.24] - 2027-01-01

### Changed

- The part of the app that creates, opens and saves projects was moved into its own module. Nothing should look different.

### Fixed

- Saving a project that has no folder yet into a folder that already holds a project now asks first and keeps a copy of it. (APP-1312)
- With a spending limit set, a model on your own endpoint is no longer counted at another model's price; the app asks first. (APP-1313)
- Node Space keeps a change made just before you leave the page. (APP-1314)
- Adding a very large video from the Library, or saving such a project under a new folder, no longer crashes the editor. (APP-1318)

## [4.0.23] - 2027-01-01

### Added

- The Season run's episodes are made in the background, and the Runs page can move a run ahead of the others ("Run next").
- The assistant goes on working with its panel closed. It pauses while another project is open, and each of its turns can be undone.
- Set Design: the newer tabs now have the sun, sky, render settings and HDRI, the camera move and storyboard camera, the AI Director, AI blockout, floor grid, material presets and "Copy Blender script".

### Changed

- A project has one moodboard, and there is one list of looks.
- Node Studio and the Natron panel are removed. A saved setup becomes a composition.
- The Set Design Classic tab is removed. Before the newer tabs first save a set, a copy of the project file is kept.
- Script Flow and Voice read a PDF the same way Project work does.

### Fixed

- A converted Natron setup applies saturation before exposure and gamma, so its colours match.
- Pressing Stop on a Season run no longer marks the waiting episode as failed.
- A short screenplay PDF keeps its scene and character marks.
- Set Design: AI Director changes can be undone, it works with Claude Code without an API key and says what it could not do; ambient occlusion shows at room scale; values and icons are readable in both themes.

### Not checked on real providers

- AI blockout (3D from a picture) was only tried with a stand-in. The background assistant was not tried with a real chat model.

## [4.0.22] - 2026-12-31

### Added

- **Background runs**: filming, voice, music, the final video and a whole Autonomous run go on in the background while you work in another project. The new Runs page shows them, with Pause, Cancel, Retry and Resume. An Autonomous film can be opened and edited while it runs; where you and the run changed the same thing, you choose "Keep mine" or "Use the generated one".
- Closing the editor while runs work asks whether to keep them running behind an icon near the clock, or quit.
- A large view and a compare window for takes; unfinished paid jobs are listed under Activity with a Fetch button; earlier scripts and shot lists can be compared and restored; a character or file of another project can be added to this one.
- An optional small tool list for agent programs, and a Local only switch.

### Changed

- **Spending limits**: every paid button and agent tool is counted and asks or stops at your limit. A model whose price is not known asks first. "Most items per batch" now also holds for the Autonomous run and agent requests.
- Exported titles use the margins the monitor shows and no longer fade.

### Fixed

- Many faults found by an independent review: saving, opening and switching projects; stopping work; asking before something is replaced or deleted; keeping paid results that arrive late; export matching the preview.

### Not checked on real providers

- Music; the video-shape field names of Clarity, Topaz, WAN, Seedance, Grok and PixVerse; Gemini and Replicate refusals; Midjourney. Most review fixes are covered by automated tests only.

## [4.0.21] - 2026-12-30

### Fixed

- **The final video of an autonomous run now has the series intro and end card** (APP-1152): the run made its video from the saved timeline (40 s) before the Export page knew about the intro and end card, so the video of the same episode was shorter than the one made from the Export page (45 s). The run now has the Export page add its job, and the page reads the series intro and end card as soon as the project is open.
- Resolution buttons an engine cannot make on the Make Video page keep readable text and show a dashed outline instead of fading; the small arrow on the shot cards of Concept, Storyboard and Filming is no longer faded
- The Sonauto key card, the AI Assistant and the pricing notes link to treblo.com/developers, where Sonauto moved its developer pages (the app still calls api.sonauto.ai, which answers; a song with a real key is still to be tried)

### Added

- Asset Library: a selected picture has a Convert to SVG button (price shown first, needs a fal.ai key); Upscale says an SVG picture cannot be upscaled instead of queuing it
- Depth Map shows a hint when it is set to Every frame on a long clip: how many frames and about how long the depth work takes, and to choose "Once (steady camera)" or Resolution 364 to make it faster.

## [4.0.20] - 2026-12-29

### Fixed

- **Series and autonomous runs named the finished video after another project** (APP-1151): when a run made the final video before the Export page had been opened for the project, the file took the name of the project the page was last used with (for example Episode 1 came out as the title of a deleted test project). The run now names it after the project's own title first.
- **Series, Season run could not write a missing script** (APP-1150): an episode with no script now gets its script written before its project is made, as the run says it does. Before, it stopped at the first step with a message about a folder.

## [4.0.19] - 2026-12-29

### Changed

- **Series, Season run follows the project's own run** (APP-1149): when an episode's autonomous run is held for your OK or a problem, the Season run page now keeps waiting, shows why, and has a "Resume the project's run" button. Resume on the Projects page still works. Stop on this page also stops the held run. Before, the page gave the step up and said to press Resume on the Projects page.

## [4.0.18] - 2026-12-28

### Added

- **3D compositing and depth maps** (APP-713): the Composite page has new 3D nodes - Text 3D (extruded text), Image Plane 3D (a picture as a plane in 3D space), Camera 3D, Renderer 3D and Depth Map (called Text3D, Card, Camera, ScanlineRender and DepthGenerator in the Nuke view). Depth Map estimates how far each part of a shot is from the camera with the small Depth Anything V2 model, which runs on your computer; the first use downloads about 99 MB once from Hugging Face. Renderer 3D can hide 3D objects behind things in the shot. Two new MCP tools, `fusion_3d_title` and `fusion_depth_estimate`, build a 3D title over a shot and run the depth estimate. The page security rule now also allows WebAssembly and the Hugging Face download addresses, and nothing else.

## [4.0.17] - 2026-12-28

### Fixed

- The finished video of a project is no longer named after the project that was open before it: after a project change the Export page names the file after the folder, then the project's own title.
- An autonomous run keeps its pictures and clips in a folder of its own inside Output (run_ and the date), so an earlier run's files are never mixed in with the new ones.
- The Source monitor on the Edit page and the clip strip on the Colour page now show an OpenEXR file; before, the Source monitor said "File missing" for it (APP-1146).

## [4.0.16] - 2026-12-28

### Added

- **OpenEXR** (APP-702): the Media Bin, Timeline, Program monitor, Media page and Colour page show `.exr` files (scanline, tiled and multipart; half, float and 32-bit integer; NONE, RLE, ZIP, ZIPS, PIZ, PXR24, DWAA and DWAB). A Media node in Composite has a layer picker, the Nuke view keeps the float values (above white and below black), and the new **Write EXR** button (agent tool `fusion_render_exr`) saves the comp as a half or float EXR. Not supported: B44, HTJ2K and deep files. Checked: unit tests with real Blender files, and the decoder and a thumbnail in a browser; not yet tried on your own EXR files in the desktop editor.

### Fixed

- Filming a shot that has no motion prompt no longer stops when the text model that writes it fails (for example Gemini over its quota): the clip is filmed from the shot's own prompt, the reason goes to the Error log and the status line says so (APP-1145).
- The "N failed" count in the top bar and the red "Failed to film Shot N" notice no longer stay after that shot was filmed again successfully (APP-1145).

## [4.0.15] - 2026-12-28

### Fixed

- A series folder name with no {season}, {episode} or {title} no longer gives every episode the same folder: the season and episode number are added, and Setup warns and shows where Episode 1 goes.
- A season run no longer films the wrong project: if the editor stays on another project, the episode stops with a plain message instead of being marked Done with someone else's clips.
- The Season run page keeps the ticked episodes, the spending limit and the pause choice when you leave it and come back.
- The pause choice on the Season run page now counts for the episode projects; a held episode says to press Resume on the Projects page.

### Added

- The series **Cast** step can make a picture for a person, place or thing (Make a picture), with the picture model and visual style of the series Setup, instead of only taking one from a file.

## [4.0.14] - 2026-12-27

### Fixed

- A season run that stopped at its cost limit now continues after you raise the limit and press Resume; it takes the same step again.

### Added

- The series Cost step names the models that have no price set (for example VEO Studio calls) and says to type a rate for them on the Cost page. The Cast step now tells the two voice fields apart (Sound of the voice, Speech style).
- The series **cast** now keeps the same detail as the Concept page (backstory, goals, arc, rules, locks, tags, character sheet and turnarounds); every episode project starts from the full reference, not a thin copy.
- A **Series** page of its own in the sidebar: a list of series (search, filters, new, open, rename, duplicate, archive, delete, export, import, attach saved projects), Setup defaults every episode starts with, and a timeline of all seasons with no limit on episodes and nine progress dots for each (plan 108).
- A series has a structured **world book** (universe, places, factions, lore, look) with a **map picture** and pins, a **season filter** and notes. An episode picks the world entries it uses and its project receives exactly those.
- Episode projects are made in the **series folder** as `S01E03 - Title` and start with the series Setup.
- Seasons run, story so far, parts, recap, publishing, cost, cast over time, relationships and chronology (see the Series page guide).

### Changed

- The Series builder moved from a Microdrama tab to the Series page; Microdrama keeps a link. Series saved before this open as before; their world text is kept as notes.


## [4.0.13] - 2026-12-24

Tag `v4.0.13`.

### Fixed

- German words that were left in the English app now read in English: Photo tabs and Generative Fill, the Shot Designer PDF, the Nuke view, the Sound dialogue insert and Burst frame subjects.
- A missing picture or video now says so on Trim and Edit timeline clips, in the Program monitor and on thumbnails, instead of staying blank.

## [4.0.12] - 2026-12-24

Tag `v4.0.12`.

### Changed

- Degrees, seconds, zoom and Set Design numbers use a decimal point. You can still type a comma.

### Fixed

- A picture whose file is missing or cannot be read now says "File missing" instead of showing an empty box.

## [4.0.11] - 2026-12-24

Tag `v4.0.11`.

### Changed

- **Easier to read**: the smallest text is now 13 px, and many places that could not be read in the light theme or overlapped at narrow widths are fixed across the app (design audit, plan 106). (APP-1047 to APP-1088)
- **Clearer controls**: one On/Off switch, delete questions start on Cancel, fewer doubled buttons, and unavailable choices say why.
- **Spending asks first**: an Autonomous run set to never pause and with no spending limit asks before it starts. (APP-1075)
- **File sizes** read "12.8 MB", with a point. (APP-1091)

### Fixed

- **Folders**: a project that already has its script or film folder is not asked for one again. (APP-1053, APP-1060)
- **Making concept pictures** no longer covers the whole page: it shows progress, has a Stop button and you can keep working. (APP-1069)
- **Autonomous run**: a voice-only Narrator no longer stops it at Concept, and after Stop it no longer says "waiting for you". (APP-1068, APP-1089)
- **Export**: a damaged picture stops the export with its name instead of rendering without end, and Cancel works after you have left the Export page. (APP-1090)
- A model on your own endpoint is no longer priced from a listed model with the same name. (APP-1089)

## [4.0.10] - 2026-12-24

### Changed

- **Starter word list**: "blood" now becomes "dark red stain", "hot girl" becomes "confident woman" and "crying child" becomes "tearful child". "kills", "killed", "killing", "stabs", "stabbed", "stabbing" and "gunshots" are caught too. A list you have saved yourself is not changed.

## [4.0.9] - 2026-12-24

### Fixed

- **A lost database no longer loses your work**: the desktop app now keeps a copy of Script Generator runs and Library, series, motion films, ad sets and kept presenters as files in its data folder. If its database comes up empty, they are brought back and you are told. (APP-1043)

## [4.0.8] - 2026-12-23

### Added

- **Word rules per model**: keep a list of words to send more mildly for each picture and video model (Script Generator, Library, Word rules). In Project Setup, choose whether the lists apply when sending, while writing, both or not at all. A changed prompt is shown to you before it is sent. (APP-1045)

### Fixed

- **Custom video server**: a job refused at once now shows the server's reason, instead of "Cannot read properties of undefined". (APP-1046)
- **Error log**: a failed video now shows its shot and model, a background job no longer shows an internal project ID, and a missing key is named as such. (APP-1044)

## [4.0.7] - 2026-12-23

### Added

- **Error log** (new page, under Help): every failed generation is kept on this computer with its reason and what to do. Search it, filter it, copy it or clear it. It starts from this version. (APP-1042)

### Fixed

- **A full drive no longer stops saving until you restart**: the Script Generator, series and voice stores open their database again after a failed write. (APP-1039)
- **Child-safety refusals** now say so, instead of telling you to remove references or simplify the sketch. (APP-1040)
- **A full queue or a video that took too long** now says what happened and what to do. (APP-1041)

## [4.0.6] - 2026-12-23

### Fixed

- **# or ? in a file or folder name**: a project folder such as "Film #1" shows its pictures and clips again, and files with these signs in their names play everywhere. (APP-1014)
- **Media clean-up** no longer sees a file with # in its name as unused. (APP-1014)
- **Sideways phone videos** are measured as you see them, so checks and joined clips keep the upright shape. (APP-1015)
- **Agents and video files**: an agent can open a video in AI Clipping by its path again, and the YouTube form it fills in gets a path the upload can read. (APP-1038)

## [4.0.5] - 2026-12-23

### Added

- **Lip sync**: make the person in a clip say a recording, from the Avatar page, a clip's menu on the timeline or a filmed shot. It asks who is in the video first, and the original stays. (APP-989)
- **AI label**: a film with a changed person gets a small "AI-generated content" label. You can move it or turn it off in Export. (APP-990)
- **Sarvam voices** for Hindi, Gujarati and nine more languages of India. (APP-991)
- **Speak as one conversation**: several ElevenLabs voices in one recording. (APP-992)
- **Sound**: Eleven Music, saved lyrics and tags, beat markers, a search in the sound library, and ambience that repeats without a gap. (APP-993, APP-994)
- **Swap character**: put a character of your project in the place of a person in a clip, on the Avatar page. The price comes first, long clips are divided at their cuts, the sound of the original stays, and before and after play side by side. (APP-998)
- **Compare looks**: draw one scene in two to four looks next to each other in World, Look, and keep one for the project. You can also read a look from a picture. (APP-999)
- **Channels**: keep the look, voice, characters, music, length and captions of a channel once, on the Topics page. Every new film starts with them, and the page suggests the next topics. (GEN-088)
- **AI Clipping** (new page): turn a video of up to about an hour into clips of 15 to 90 seconds. Your text model finds the best moments with a score, a title and a reason, and no word is cut off. Choose the shape, drag the crop for each shot, trim by word, add captions, then save the clips or send one to the timeline. There is no automatic face tracking yet. (APP-1007)
- **Script Cue Timeline**: a video model can check a clip against the script and mark each part as shown, partly shown or missing. Its times stay unconfirmed until you confirm them, and missing parts can go to Requests. (APP-1008)
- **Scene Map**: measure in metres or feet, draw roads, pavements and camera tracks, load a location picture with a true scale, see what is in focus, check cameras, and set the sun by place and time. Set Design uses the same sun. (APP-1009)
- **Nodes**: plan a graph from a brief and see its cost before anything runs, save and open recipes without keys, and look at a preview before you send results to shots. (APP-1010)
- **Compare pace** on the Analysis page: shot length, talking time, hook and ending of reference videos beside your episode. Free, on your computer. (APP-1011)
- **Series builder** on the Microdrama page: one cast and world for all episodes, story import with a report, episode breaks you can move, a season grid with the paywall point, and reviews of script, storyboard and cut. Each episode becomes its own 9:16 project, first as a 480p draft, and can be made again alone. (APP-1004)
- **Continuity locks**: your fixed words for clothes, hair, props and places go into the picture and video prompts of an episode unchanged, and a check shows which shots miss them. Burst Frame prompts and Kling multi-shot text are sent as you wrote them. (APP-1004)
- **After filming**: lip sync or swap a character in a filmed shot from the Microdrama page. The result is a new take. (APP-1003)
- **Brand Kit**: colours, fonts, tone and forbidden words of a brand, also read from your website, and a **Campaign** that plans and makes posters, posts, stories, thumbnails and a short video. A number you did not write cannot appear. (APP-1016)
- **Design**: 18 templates, SVG export, background removal and your own choice of picture model. (APP-1016)
- **Motion graphics** in Promo Templates: describe a film, approve its scenes, see it in four looks, change it in plain words and export it with voice and captions. (APP-1017)
- **UGC ads** in Reel Maker: test hooks, formats and presenters for one product. You confirm every claim and see the total cost before anything is made. An AI presenter never speaks as a customer. (APP-1018)
- **Upload to YouTube** on Distribution and in Publishing: a finished film goes up as a private video. You confirm every upload, and you can stop and resume it. (APP-1019)
- **B-roll Finder** (new page): free stock video from Pexels or Pixabay for what is said, or an AI clip, laid over your main clip. Source, author and licence are saved. (APP-1020)
- **Split into Layers** (new page): cut a flat picture into subject, objects and background, fill the gaps, and open the layers in Photo, Design or Composite. (APP-1021)
- **Talk to a character** on the Character Sheet: test how a character speaks, hear it in its own voice, and save a good line to the script. (APP-1022)
- **Auteur Script Studio**: edit in the Live view, accept or refuse each AI change, make your own export recipes, compare clips in the Eval grid, and work in branches. (APP-1023)
- **Choreography Sketchbook**: send a camera move to a Storyboard shot, see true focus distances, save a contact sheet, cut between cameras live, and use your own GLB models. (APP-1024)
- **Scene Map, Lighting**: real lights and shapers, light meters, contrast on a face, a setup for each shot, a gear list and a power estimate. It can put the same light into all AI shots of a scene. An electrician must check the power. (APP-1025)
- **Edit by words** (right-click a clip): read what is said and delete words; the timeline is cut for you. It also finds filler words and long pauses. (APP-1029)
- **Multicam** (right-click a clip): line up 2 to 6 cameras by their sound and switch between them while playing. (APP-1030)
- **Edit a moment** (right-click a clip): change one thing in a part of a clip. The rest of the clip stays the same. (APP-1031)
- **Music Video** (new page): turn a song and its lyrics into planned shots, cut on the beat, with timed lyrics. (APP-1032)

### Changed

- Microdrama video prompts use only your scene, mood and chosen model. Rain, tears and Midjourney flags are no longer added. (APP-1001)
- The Microdrama pacing checklist works in any language and shows the line behind each result. (APP-1002)

### Fixed

- Names and lengths on the Scene Map are readable in the light theme. (APP-1012)
- The Script Cue Timeline page has margins and tidy cards. (APP-1013)
- A Microdrama character called "The Ice King" is no longer saved as "The". (APP-1005)
- The AI Tools button no longer covers the last button of the Avatar page. (APP-1006)
- The older replace tools (Avatar, Compositing, the timeline effect and the agent tools) also ask who is in the video now. (APP-1000)
- Restoring a Script Generator backup also brings back your own topics, types and default setups. (GEN-089)
- Generated music, sound effects, voices and separated stems no longer land on top of clips already on the track: each goes to a free audio track, or a new one (APP-997).
- Gujarati text with ElevenLabs uses a model that knows Gujarati. (APP-991)
- Warnings in nine places have their warning colour again. (APP-995)
- Typing in the Choreography Sketchbook no longer deletes saved scores, and Cancel stops a recording. (APP-1026)
- Loading a script in Auteur Script Studio keeps the right safety copy, and speaker names in Hindi work. (APP-1026)
- Google sign-in for YouTube accepts a client secret, which some Google apps need. (APP-1027)
- The last German words on the Scene Map and Photo pages are English, and the open view of the Scene Map is marked. (APP-1028)
- Hindi, Gujarati and other Indian titles have correct letters in exported videos. (APP-1033)
- The clip menu on the timeline no longer runs off the screen. (APP-1034)
- Text fields have a visible border in the light theme. (APP-1035)
- A sound that could not be read once is tried again, so it no longer stays silent until a restart. (APP-1036)

## [4.0.4] - 2026-12-23

### Added

- **What it costs**: Avatar, Compositing, Sound, Nodes and the project steps show the price next to the paid button. A model without a known price says so. (APP-979)
- A model that its provider will stop is marked 30 days before and hidden after; a saved project moves to the replacement by itself where the same request works. (APP-978)
- **Undo for removals**: clearing the moodboard and removing a moodboard picture, preset, asset pack, team member, meeting link or storage link shows a notice with Undo. Ctrl+Z now also covers the story and script. (APP-983)

### Changed

- **Sound effects** from a description are made with ElevenLabs (0.5 to 30 seconds) and need your ElevenLabs key. Before, a music model made them. (APP-985)
- **Music**: Lyria 2 always makes about 30 seconds, so its length field is gone. For Sonauto you choose about how long the song should be. Music from your cues is repeated until its shots end. (APP-984)
- **Nodes**: the Sampler node, which did nothing, is gone from new graphs. Saved graphs that use it still work. (APP-987)
- The smallest text on many pages is larger. (APP-988)

### Fixed

- A Replicate job whose answer got lost is no longer sent (and paid) again, and a job still running when the app closed is picked up afterwards. (APP-975, APP-976)
- Gemini, lip sync, reframe and sound-from-video models that had stopped or changed are replaced by the current ones. (APP-977)
- An older project now gets the prices of newer models; a price you typed stays. (APP-980)
- **Microdrama** no longer cuts your script, and asks before it replaces the project script. (APP-981)
- **Live Director Mode** finds the saved Gemini key and switches the microphone off at every end. (APP-982)
- Security updates for the parts that read Word files and build the app. (APP-986)

## [4.0.3] - 2026-12-23

### Fixed

- Script Generator, **Wizard**: the Check step's "Fix" and "AI Fix" buttons, "Fix all", and the Shots step's fix button now put their repair on your newest work. Before, a repair that waited for the model could overwrite something you changed (or the film folder written) while it ran. (GEN-087)

## [4.0.2] - 2026-12-22

### Fixed

- Agent tools: `project_set_models` could answer "Project Hub automation is not ready yet" on a cold start (it gave up too soon while the page's own code was still loading), and a failed `project_generate_shot_videos`/`project_generate_shot_images` call (for example, a provider's credits depleted) did not say which model it had tried — only a successful one did. Both now wait long enough for a first-time load, and every result names the model, whether it succeeded or failed. (APP-966)
- Script Generator, **Wizard**: work done in the few seconds after a step was approved could be lost. When the film folder finished writing, the Wizard saved the copy of the film it had started with, which wiped anything changed meanwhile (for example extras the model had just drafted). The late result is now added to the newest copy. The Extras drafts work the same way. (GEN-087)
- Script Generator, **Wizard**: the same safeguard now covers the Research, Bible, Script, Shots and Import steps: a model answer that arrives after you changed something else is added to your newest work instead of replacing it.

## [4.0.1] - 2026-12-22

### Added

- Settings > AI providers > Custom endpoints: a custom endpoint's edit form has a **"Default model"** dropdown, shown whenever it has two or more models. Every endpoint you add (any kind — text, image, video or voice) now has a say in which of its own models a page opens with, instead of that silently depending on whichever model was last picked on that page. (APP-972)

### Changed

- Auteur Script Studio, Choreography Sketchbook, Script Cue Timeline and Shot & Take Manager — previously scattered across Create, Review and Project — now sit together in one new **Scene Tools** sidebar group, right after Script Generator. (APP-974)
- Script Generator, **Topics**: the **Added** column now shows date and time for a topic you added, and the release date for the topics that came with the app. "Add a topic" is now the first card. **Default setup** and **Types** are buttons at the top that open their own pages, with a Back button.
- Script Generator, **Topics**: pressing **Use** on a topic now opens a full page, filled in for you: audience and length from the niche's setup, episodes as 1 (a single film), and, when a text model is ready, the main characters, moral, must include and must avoid for that topic. Length has a **Custom** choice with your own seconds. Main characters are a list, one a line. You only check it and change what you want, then press "Start the brief".

### Fixed

- The built-in VEO Studio online catalog listed a third image model as "Nano Banana Pro"; VEO Studio's hosted API has no such model, and the real one is "Nano Banana 3". Fixed the id and label; this only affects a Custom endpoint on the VEO Studio address when its own saved model list is empty or incomplete. (APP-973)

## [4.0.0] - 2026-12-22

First build under the new version numbering (see RELEASE_PROCESS.md): the old series (3.2.0-3.2.299) is closed, this and every build after it follows 100-per-minor-series/10-per-major-series numbering.

### Added

- A fourth new page, **Auteur Script Studio** (Create): write a script in a block-and-beat grammar (Intent, Aesthetic, Execution and more, with inline camera/dialogue/sound/music/on-screen-text tags), with six views — Live (staging and the beat-by-beat execution read-out), Graph (a read-only sequence diagram), Timeline (a colour-coded strip), Source (the plain-text editor, find/replace, a 5-rule checker and a 5-angle review), Export (three ready-made export layouts) and Eval (ask your text model to score a generated clip against the script). Ask your text model to patch the script, draft a new one from a one-paragraph brief, or suggest fixes for what the checker found. Automatic version snapshots as you work, plus a small library of saved scripts. (APP-970)
- The three pages from 3.2.297 gain their full feature sets:
  - **Script Cue Timeline** (Review): cues now come in 8 colour-coded kinds (dialogue, action, camera, shot, audio, VFX, transition, environment), can be placed by highlighting script text, and stay anchored to that text with a Resync button after you edit the script. List, Timeline, Cards and Compact views; nudge/loop controls; auto-scroll-follow; per-category timing buffers; or ask your text model to propose cues from the script itself.
  - **Choreography Sketchbook** (Create): 10 camera moves (dolly, arc, swoop, orbit, sweep, spiral, dive, recoil, spline, cut) with 9 easing choices, a tripod/track/spline rig sketch, and an optional second "observer" camera. Scripted, Free Orbit and Stage Cam viewing modes, angle snaps, a telemetry panel you can copy, a PNG snapshot button, a "Record Video" export to a real video file, and a small library of saved scores.
  - **Shot & Take Manager** (Project): a third take kind, **voice**, alongside pictures and clips. Per-shot notes and captions, a contents panel you can filter to active or archived shots, a Ctrl+Shift+F search across every shot's prompt/notes/caption, a visual drag-to-reorder view for the whole shot order, and an Export dialog that downloads your chosen takes plus an optional report, with a "Copy Shot Order" button for pasting into another editor.
  (APP-970)

## [3.2.299] - 2026-12-22

### Added

- Script Generator, **Topics**: the table now has a **No.** column before the topic and an **Added** column with the day you added each topic (topics that came with the app say "Built in"). Press "Added" to show the newest first.

### Changed

- Script Generator, **Topics**: the "Find topics about ..." result now says which source gave the pages, for example "Based on 10 web pages (Brave Search 10) and the model."
- Script Generator, **Topics**: Ideas from AI, Find trending and Find upcoming now work only on the niche and type you chose, and say which one. With "All types" they wait for you to choose a type; before, they quietly used the first type of the niche.
- Script Generator, **Topics**: the page now scrolls, so you can reach every topic in a long table. The rule is written into the design notes and checked by a test, so a page with a long list does not get cut off again.
- The sidebar page that splits a script into scenes and writes one video prompt per scene is renamed from "ScriptFlow" to **"ScriptFlow Gen"**, to avoid confusion with the separate, unrelated "ScriptFlow" idea now planned for the new Script Cue Timeline page (see future-improvements/101-taruma-tools-gap-analysis.md). No change to what the page does.

### Fixed

- **Shot & Take Manager**: choosing "Use this one", Archive or Restore looked like it worked (the take strip updated) but never actually changed which take the rest of the app used for playback, export or the saved project, because it never touched the shot's real `imageUrl`/`videoUrl` field. Fixed; it now always does.

## [3.2.298] - 2026-12-22

### Fixed

- **Shot & Take Manager**: choosing "Use this one", Archive or Restore now changes which take the rest of the app uses (APP-969). This is also listed under 3.2.299.

## [3.2.297] - 2026-12-22

### Added

- Three new pages: **Script Cue Timeline**, **Choreography Sketchbook** and **Shot & Take Manager** (APP-968). Their full feature sets, plus a fourth new page, arrived in 4.0.0 (APP-970).

## [3.2.296] - 2026-12-22

### Added

- Every dropdown in the app with eight choices or more now has a search box: click it (or press Enter or Space on it), type a few letters, and press Enter to choose. Shorter dropdowns stay as they were.
- Script Generator, **Topics**: every niche now comes with about thirty types and starter topics (about 3,000 topics in all). A list you saved earlier gets the new types added once, and nothing you wrote or changed is touched.
- Script Generator, **Topics**: when a search finds no topic (for example the name of a person or a place), the page offers "Find topics about ...". It searches the trend sources you switched on, asks your text model for up to eight topics, and lets you tick the ones to keep and choose the type to save them in. A topic links to its web page only when it came from one; a model-only answer is marked.
- Script Generator, **Topics**: a "Suggest more types" button asks the text model for fifteen new types of the niche, to tick and add.

## [3.2.295] - 2026-12-21

### Added

- Script Generator, new page **Topics**: pick a niche, a type and a topic and start a film with that niche's default setup. All 34 niches come with types and sample topics (for Cartoon: Adventure & Fantasy, Animal Stories, Funny & Comedy, Moral & Life Lesson, Magical & Educational, Mystery & Treasure, Space Adventures). You can add, edit and delete topics and types, give a topic its own audience, length, episodes (one run for each), cast size, moral and must-include and must-avoid lists, and see which topics already have a film (Unused, In progress, Done). The page warns when a type runs low on topics and can ask the model for more by itself (switch it off on the page).
- Script Generator, **Describe your film**: on the Runs page, write the whole film in your own words (topic, niche, length, shot length, aspect ratio, sizes, voice, look, cards, extras, no niche rules, Run all). The model fills the brief; what you leave out comes from the niche's default setup; the brief opens with a card that says what was understood.
- Script Generator, **research for this film**: full research, light research (a link may stay unopened) or no research for an invented story. The niche sets the first choice; Cartoon, Anime, Horror, Thriller, Mystery, Action, Romance, Comedy and Music Video start with none, and Run all no longer stops at the research sources then.
- Settings, new section **Trend sources**: Brave Search, GDELT, YouTube Data API, NewsAPI, Reddit, Tavily, SerpAPI and Google Trends (through SerpAPI), each with a key box, an on/off switch and a Test button. On the Topics page, Find trending and Find upcoming search every source that is on and ready and turn the pages into topics that link back to them. Checked with a Brave Search key and with GDELT; the other sources are covered by tests only.
- Script Generator extras: ready-made extras for TikTok, Instagram Reels, YouTube Shorts, Facebook, X, LinkedIn, Threads, Pinterest, a blog article, a newsletter, WhatsApp and Telegram, with their limits as the app has them on record (not re-checked).
- Script Generator, **Script Format kit**: Library, Generator kit writes one clean folder for agents and chat tools (rules, the steps, the Library, three finished example films, a checklist for every step, a ready-to-run checker `node tools/check.mjs <project folder>` and the skill files). The app keeps the folder current after an app update or a Library change, and keeps a file you edited by hand. Tried with Claude Code, Gemini and the Codex CLI: each wrote a project that passes the checker.
- Script Generator brief: a grey example under each free-text box that follows the niche, and an even three-column grid for the brief and Setup boxes.
- Script Generator, Runs page: Duplicate and Delete are spaced icon buttons.

### Fixed

- Script Generator, Run all stopped at the brief for ever when the model left an optional box (such as Preferred sources) empty for an invented story.
- Script Generator: a script line spoken as a character code (such as CH-BEE) was refused as an unknown speaker; it now becomes the character's name.

## [3.2.294] - 2026-12-20

### Fixed

- A final render of a long timeline (about twenty clips or more) never ended: Windows refused to start ffmpeg because the command line was too long (spawn ENAMETOOLONG), and the job showed "running" for hours. A long filter graph is now handed to ffmpeg as a file (found in a real 20-shot run).
- A hosted service that answers with a web page instead of data (for example "502 Bad Gateway") is now shown by the page title with a short "try again" hint, not as raw HTML in the Autonomous run's pause message and the batch banners (seen in a real 20-shot run).
- Project Setup: the two Final picture size buttons ("Shrink all pictures", "Send pictures to Upscale") use the shared button look.

## [3.2.293] - 2026-12-20

### Added

- Project Setup, **Final picture size**: SD and HD shrink every picture of the project on this computer (one button, a picture already small enough is left alone); 8K sends every picture to the Upscale page queued at the 8K size, where the cost is shown before anything runs. The old greyed SD, HD and 8K buttons are gone.
- The Export target chosen on Project Setup now sets the picture size (width and height) of the Autonomous final render on the Export page; the other Export settings stay as you set them.

### Fixed

- A chained long shot no longer leaves its piece files (`_v1`, `_v2`) in the project's media folder: the pieces stay in memory until they are joined, so a save made while the shot is filming writes none.
- Autonomous run: a project whose rough cut was assembled before the narration was recorded now gets the narration placed on its Timeline (each recording at the start of its shot) instead of staying silent.
- A shot with no Length of its own is filmed at the seconds its script header plans ("| 8s |"), not at the model's shorter default (APP-945).
- A Concept batch that cannot reach VEO Studio's local engine now says so in plain words (switch on the API Engine, or choose a hosted VEO Studio model) instead of the raw "connect ECONNREFUSED 127.0.0.1:38108" (APP-921).

## [3.2.292] - 2026-12-19

### Fixed

- The Autonomous run skipped Voice, Music and the final render: the three finishing tools were run as background jobs, so the run never got their answers (found in a live run with hosted VEO Studio). A check now answers at once and the run waits for the real call (APP-961).
- Project Setup: the Autonomous description no longer says Voice, Music and Export are not part of the run, and the chain text no longer reads "chain 2 chained clips".

### Added

- **Only for this project** next to **Pictures at once** and **Clips at once** on Project Setup: a project can have its own number, saved with it; other projects keep your account's number (APP-962).
- The Autonomous run now **renders the final video** (the Export page's Media job) after the rough cut, waits for it, and treats a failed or cancelled render as a problem that holds the run (APP-961). New agent tool `project_render_final_video`.
- **Longer: chain N clips** (APP-960). A shot wanted longer than the video model's longest clip can be filmed as chained clips: each clip starts from the last picture of the one before, the clips are joined into one clip (desktop app) and cut to your length. Turn it on from Project Setup when the length is above the model's maximum; it is off by default because it costs several clips.
- The Autonomous run now records the narration, builds the soundtrack and assembles the rough cut before it saves the output (APP-961), and **any problem pauses it** instead of moving on: a refused clip, a missing key, a credits error or a spending limit holds the run, the Projects page says why, and Resume tries that step again.
- On Project Setup: the language of the film, the narrator voice picker, music level, dip under speech and fades (used by the rough cut and the soundtrack), **When a limit is hit** (stop and tell me), and a **Cost still to come** figure (APP-962).
- New agent tools `project_record_narration`, `project_build_soundtrack` and `project_assemble_rough_cut` (each takes `check: true` to report what is waiting).

- **Project Setup**, a new first step in Project work (APP-959). It holds the settings of the whole project in one place: pictures and clips at the same time, the picture model, picture size and aspect ratio, the video model, video resolution and seconds per clip, frame chaining, voice, music, context memory, auto-fix continuity and the review models. Each one is the same value as on the Concept, Storyboard, Filming and Marketing pages, so a change on either side shows on both. It also has quality presets (Draft, Standard, Final, which you can redefine), export targets, a spending-limit switch (off by default), **Save as my defaults** / **Use my defaults** / **Copy from another project**, and a drop zone that fills fields from a script package (fill empty fields only, overwrite all, or ask per field, with Revert and Undo import). **After saving**, choose Manual (go to Script) or Autonomous (start the same run as the Projects page, pausing for your OK before each step, before spending, or never). A new project opens on Setup.
- A search box in every model list on Concept, Storyboard and Filming, and a searchable list with recent choices on Project Setup.
- **HappyWan** (Alibaba, through fal) as a video model: 2 to 45 seconds in one take with sound, start and end frame, 480p to 1080p. MAGI-2 (4 to 30 seconds) was already there.

### Changed

- Pictures and clips now have their own "at the same time" number (1 to 32). Concept and Storyboard show **Pictures at once**, Filming shows **Clips at once**; a kind with no number of its own follows the shared one, and **From my plan** sets both.
- A project now remembers its picture size, seconds per clip and aspect ratio when you reopen it.

## [3.2.291] - 2026-12-19

### Changed

- The "At the same time" number now counts pictures and clips separately (APP-957). VEO Studio limits them separately (a plan that allows 4 lets 4 videos and 4 pictures run at the same time), so a Storyboard batch and a Filming batch can run together, while the Concept and Storyboard batches share the places for pictures.

### Added

- **From my plan** next to the "At the same time" box (APP-958): with a VEO Studio key saved, it asks your VEO Studio account how many may run at the same time and sets the number to that.

## [3.2.290] - 2026-12-19

### Changed

- The "At the same time" number is now the most that all the batches on Concept, Storyboard and Filming make together, not per batch (APP-956). A Storyboard batch and a Filming batch that run at the same time share it, so together they stay within your provider plan. A picture or clip you make by hand with a Generate button is not counted.

## [3.2.289] - 2026-12-18

### Changed

- Concept, Storyboard and Filming now make as many pictures or clips at the same time as a new **At the same time** number says (APP-954). Before, Filming and Concept made one at a time and Storyboard three, even when the provider plan allowed 8 or more (VEO Studio plans allow 4, 8, 12, 16 or 20). The number starts at 4 and is one setting for all three steps; type the number your plan gives you. Shots that start from the end of the clip before them (Auto-chain) still go in order while the others use the free places. When the provider says it is asked for too many at once, the batch takes one place away for a while and says so, and a clip that was refused waits for a free place and is sent again, instead of giving up after a few quick tries (a clip takes minutes).

### Fixed

- A batch with fewer items than places started too few at once (for example 4 clips with 4 places started 2) (APP-954).
- In a Filming batch, a clip that the provider refused for "too many at once" and that is tried again no longer adds to the "failed" count in the header or shows a red "Failed to film" banner (APP-955). Each clip also keeps its own failure message now, so two clips running at the same time cannot show each other's reason.

## [3.2.288] - 2026-12-17

### Fixed

- The editor pages (Edit, Trim, Post, Compositing, Export, Sound) no longer keep a hidden video, picture or sound element for every file of the project (APP-953). The player made one for each of the 212 clips, 160 pictures and 47 sounds of a large project each time such a page opened, and kept them until the browser next collected garbage, so going quickly through a few pages took the page to 1.5 GB and more. The player now makes elements only for media that a clip of the timeline uses and lets go of them when they are no longer used or the page is left.
- Asking for the Midjourney status (the Settings keys view) no longer opens a hidden Midjourney browser window, with two extra processes of about 500 MB each, for someone who never signed in to Midjourney (APP-952).

## [3.2.287] - 2026-12-17

### Added

- Export: an optional "Hide corner mark" setting in the Effects section (APP-949), off by default. "Blur" covers a box of 14% by 9% at the bottom-right corner (ffmpeg delogo), "Crop" takes 5% off every edge and scales back. It is also in the export settings tools (`export_settings_set`, `export_ai_options`) and each queued job keeps its own copy.
- Test tools, not part of the app: `scripts/fake-gemini-server.mjs` (a local stand-in for the Gemini API that counts renders, reviews and refines per frame and can answer 402 or 429) and `scripts/stress-hunt.mjs` (drives a running editor through fast page tours, export, resize and scrolling and writes a report if the window stops answering). The Gemini address can be pointed at 127.0.0.1 only, through a page storage key, for the stand-in (APP-926, APP-925).

### Fixed

- Export no longer refuses voice lines made with `voice_speak` or on the Voice page ("source file is missing or offline") until the project is reopened (APP-950). Sounds made in a session stay at an in-page address that the export process cannot open; before an export or review render the editor now writes each such sound used by an enabled clip into the project folder once and hands the export its file address.

## [3.2.286] - 2026-12-17

### Fixed

- The Edit page media tiles, the Post page clip strip and the Edit page list thumbnails now draw a picture or clip only while it is near the view (APP-951), as the Library lists and the strip under the editor pages already did. With a 44-clip project the Edit page held 54 clips with about 190 MB of decoded frames, and the Post page 44 clips with about 155 MB, for boxes of 60 to 110 px.

## [3.2.285] - 2026-12-17

### Fixed

- The clip strip under the editor pages (Edit, Trim, Post, Compositing) no longer decodes a full frame for every clip (APP-951). Each clip drew a 69 x 40 px thumbnail from its whole 1280 x 720 video, so a project of 44 clips held about 160 MB of frames just for the strip, and the Compositing page added about 180 MB when opened. A thumbnail is now drawn only while it is near the view.

## [3.2.284] - 2026-12-17

### Fixed

- The Library page no longer builds a card for every asset at once (APP-948). It built all of them (473 for 16 on screen in a 44-clip project: about 41,000 page elements and a decoded first frame for each of the 212 clips), which added about 470 to 580 MB each time the page was opened. A card is now built only while it is near the view, and the others are small placeholders of the same shape, so the scroll length does not change.

## [3.2.283] - 2026-12-17

### Added

- **Stop, Hold and Skip for one project in the Autonomous list (APP-946).** The project that is running has **Stop project**: it stops at its next step, the generation it has open is asked to end after the shot it is on, it is parked as "Needs you" with "Stopped by you", and the next project starts. A waiting project has **Hold** (skipped until **Release**) and **Skip**. If only held projects are left, the run waits and says so. The whole-run Pause, Resume and Stop are unchanged. Unit-tested (the queue); not yet seen in the running app.

### Fixed

- Stop on a shot no longer lets the shot start another paid clip or picture. Stop pressed while the continuity review or the prompt refinement ran could still start the next refine pass, the reverse-angle picture or the card-plate clean; each of these now checks Stop. In the Bulk queue, Stop on one row also ends that row's retries (APP-944). Unit-tested for the Bulk queue; the shot pages are checked by reading and the typecheck only.
- The pages that list the project's pictures and clips (Image, Video, Node Space and the Edit page's media bin) no longer decode every full-size original at once (APP-947). Each list now draws only the pictures and clips near the view. Before, opening one of these pages on a project with about 200 assets added 0.5 to 0.7 GB of decoded pictures that stayed until the browser's next clean-up, and going from page to page took the whole page to 1.5 to 1.9 GB.

## [3.2.282] - 2026-12-16

### Added

- **Stop, Hold and Pause for one shot or one scene (APP-940).** While a batch runs on Concept, Storyboard or Filming, a shot card has **Stop** (cancels that shot now and keeps everything already made; a provider job already started may still be charged), and a waiting shot has **Hold**, **Release** and **Remove**. Under the scene chips each scene with work has **Pause scene**, **Resume scene** and **Stop scene**. A stopped shot is not a failure and never pauses the batch by itself. Reference cards on Concept have **Stop** too. The Bulk queue rows have **Stop** (running) and **Hold** / **Release** (queued), and the `bulk_queue_control` tool takes `stop_row`, `hold_row` and `release_row`. Fal and Replicate are told to drop the job when the shot was the only one running. Unit-tested only; not yet seen in the running app.

### Fixed

- Concept: a character card now has Start over from the text in its ... menu, as props and environments already had. Generate again hands the old picture to the model, so a wrong base picture came back; Start over makes a new one from the written prompt alone and keeps the old one as an earlier version (APP-943). Unit-tested only (the source check), and the same action as the other cards.
- Stopping a shot no longer starts a second provider job. Several Replicate pictures and clips (Veo 3.1, FLUX, Z-Image, GPT Image, Nano Banana Pro) sent the request again with a simpler payload after any error, so a cancelled call started, and paid for, a new job. A cancel now ends the call (found in the packaged check of Stop on a shot; the cancel test is unit-tested).
- The Project Hub no longer stalls for several seconds while storyboard pictures are being made (APP-937). A new picture is held as a data address of 3 to 4 MB, and the page worked out a key for it, shot by shot, on every redraw (about 50 ms each, so 2 seconds for 44 shots, again with every frame that landed). Such an address is now keyed by its length and a few pieces taken along it. Checked with a CPU profile and a timing of real pictures, and unit-tested; not yet seen in a new package (O-291).
- Concept: a character written as an animal, an insect or a creature (a moth, a robot) no longer gets the line "The person looks about N years old, not older" in its base picture prompt. It made the model draw a toddler in a moth costume for a moth with a base age of 2 (APP-941). A hedgehog girl or a grandmother hedgehog keeps the line. Unit-tested only; an existing picture changes only when it is made again.

## [3.2.281] - 2026-12-16

### Fixed

- The Project Hub no longer stalls for several seconds while storyboard pictures are being made (APP-937). A new picture is held as a data address of 3 to 4 MB, and the page worked out a key for it, shot by shot, on every redraw (about 50 ms each, so 2 seconds for 44 shots, again with every frame that landed). Such an address is now keyed by its length and a few pieces taken along it. Checked with a CPU profile and a timing of real pictures, unit-tested, and seen working in this version: a 44-frame batch had no page stall (before: up to 15.5 seconds).


## [3.2.280] - 2026-12-16

### Changed

- Filming: the cost line before a batch and the cost estimates saved with the project now price each clip at its own length (a shot's Length, else the Seconds setting). Before, every clip was priced as a 5 s clip. The line before filming uses the average length of the clips. Seen in the dev server; the packaged app is not checked.
- Filming: the Narrator check judges a shot that has its own Length against that length, and the per-shot note about what the model will change reads the shot's own length. The "use a longer length" suggestion only counts the shots that follow the Seconds setting.
- Script Generator: each shot line in the shot prompt now says how long its spoken line needs when that is more than the shot's planned seconds, and the model is asked to set that shot's `clipSeconds` then (GEN-051). Checked with a real model: a 45-word line got `clipSeconds: 20`, ordinary shots stayed empty. The in-app wizard screen was not run (Gemini credits).

### Fixed

- Filming: when Gemini answers "credits are depleted" (HTTP 402) in a side step (Context memory ranking or the clip review), Gemini is now paused for an hour, references are matched by name, and the notice says "Gemini has no credit left" (APP-936). Before, a 402 was not treated like a limit. In the QA editor a shot stopped at this answer until Context memory was switched off; the exact place it threw was not found, so this needs a re-check in the packaged app (O-290).

## [3.2.279] - 2026-12-16

### Fixed

- Concept: Generate All Angles now says when a character's angles failed. A message names the character and the reason, and tells how many of the four angles failed when only some did. Characters that failed for the same reason are named together, so the message fits the page's error banner. Before, the failure went only to the browser console and the character just had no angles (APP-934). Unit-tested only; not yet seen with a real failure.

## [3.2.278] - 2026-12-16

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.277] - 2026-12-16

### Changed

- The Seconds default per model and project and the Length per shot shipped in 3.2.276 (APP-933). This build adds the Script Generator side of the shot length (GEN-050): a shot can carry `clipSeconds: N` (1 to 60) in `5_Shots.md`; the model's answer can set it, the checker reports a value outside 1 to 60, and the importer and the project tools (`project_upsert_shots`) keep it (GEN-050). Unit-tested only; not run with a real model.

## [3.2.276] - 2026-12-16

### Changed

- Filming: the Seconds setting now starts from the video model and the project, not one shared value (APP-933). It starts from your own default for that model (new "Set as default" button in the Seconds row, kept on this computer), then from the project format's planned shot length snapped to the nearest length the model offers; with no format it uses the model's own default, and a fixed-length model keeps its own length. It resets when you change the video model or the project format; a value you pick in between is kept.
- Filming: each shot has an optional Length in the shot panel, which filming uses before the Seconds setting (APP-933). Checked in the dev server only; the length actually sent to a provider when filming was not seen, and the cost estimate, the Narrator fit check and the limit notes still read the one Seconds setting.

## [3.2.275] - 2026-12-16

### Changed

- No change to the app. This build is packaged again from main after the tracker update for APP-932; the app code is the same as 3.2.274.


## [3.2.274] - 2026-12-16

### Changed

- Character Sheet, Look tab: the two three-quarter turnaround views now ask for a real three-quarter angle (body turned about 45 degrees, face toward the camera, both eyes visible), and the side views ask for a true profile with one eye visible. Every view tells the model not to copy the camera angle of the base picture. In 3.2.273 both three-quarter views came out as profiles (APP-932). Unit-tested only; to be checked in this build.

## [3.2.273] - 2026-12-16

### Changed

- Character Sheet, Look tab: the turnaround now has six views, not three: front, front 3/4 left, left side, back, front 3/4 right and right side (APP-932). The old Side picture is the left side and stays; the new views are empty until you make them. Unit-tested only; not yet seen in the editor.

## [3.2.272] - 2026-12-16

### Changed

- Storyboard: the batch bar now makes three frames at a time with an API model, not two (APP-926). A provider rate limit (429) is retried as before. Unit-tested only; the time saved is not measured yet.
- Storyboard: when self-refine is on, a frame is now rendered at most twice (the first render and one rewrite), not three times (APP-926). Filming still allows three. Unit-tested only; the time saved is not measured yet.
- Storyboard: "Self-refine storyboard continuity" now starts switched off for a new profile, so a frame is one render instead of up to three renders with reviews (APP-926). A choice you already saved is kept; Filming is unchanged. Unit-tested only; the time saved is not measured yet.

## [3.2.271] - 2026-12-16

### Fixed

- Gemini "credits depleted" answers (HTTP 402) stop at once with a plain message. Before, each call was retried five times, about 33 seconds, as if it were a short rate limit, which made Storyboard frames and Concept pictures crawl or fail slowly while the key had no credit.

## [3.2.270] - 2026-12-15

### Changed

- Extra assets: the pictures are saved as files in the project folder instead of inside project.json; old projects still open and convert on their next save.

### Fixed

- Storyboard: after the first Gemini "credits depleted" answer in a batch the per-shot reviews stop and one notice is shown. Every frame logs how long each step took, and the two Gemini checks before a render now run side by side.
- When the window stops responding, the log records where the page is stuck (or that it is not running script).

## [3.2.269] - 2026-12-15

### Changed

- Settings > AI providers explains why each key is needed, and no longer shows "recommended" chips or "Add a key" buttons.
- Settings > Defaults > Voice lists every engine of the Voice page (Edge, Azure, Windows, Local and others) as a default voice.

### Fixed

- Concept: the tab you pick stays; the page follows the pictures being made only until you choose a tab.
- Outfits, angles and turnarounds: "Same as image model" now uses a project image model that is a custom endpoint (for example the hosted VEO Studio images) when it takes reference pictures. Before, it fell back to Seedream or Qwen on Replicate and failed with "Insufficient credit". An endpoint that takes no pictures falls back to VEO Studio (for VEO endpoints) or Seedream, and the picker label names the model.
- Storyboard: a shot whose text names a character now gets that character's reference picture even when its cast list is empty.
- A health probe records which page the editor was on when it stops responding, so the next report can name it.

## [3.2.268] - 2026-12-15

### Added

- Edit page: "Remake proxies" in the Playback menu remakes old long key-frame proxies with the short interval, with progress and a Stop; the old files are removed once nothing reads them. The MCP tool playback_set_proxies takes a remake option.
- Make Video: Veo can be made at 4, 6 or 8 s, Kling 2.5 Turbo at 5 or 10 s, and P-Video at 1 to 20 s; the chosen length is now sent to the provider.

### Changed

- The Vivid, Clean, Cinema, Blocks, Playful and Studio design styles use fonts that ship with the app, so choosing one makes no request to Google Fonts.

### Fixed

- Removed a Make Video MCP setting (ltxAudioResolution) that no longer did anything.

## [3.2.267] - 2026-12-15

### Added

- Node Space: Seedance 2.5 and 2.5 Flash (BytePlus) in the Video node, and a Video node with an empty Image In now makes the clip from the prompt alone and says so (APP-898, APP-900).
- The shot-length note also covers Veo, Kling 2.5 and 2.6, Wan, the LTX models and P-Video, from each provider's own docs (APP-899).
- Node Space: the Video node offers the nine built-in fal catalog video models and the five MachGen models, run through the same calls as Make Video (APP-876).
- Filming and Make Video say before anything is made when the chosen video model will change the shot's length, in plain words (for example "makes 6 or 10 s; your 5 s shot will be made at 6 s") (APP-877).

### Fixed

- Make Video offers only the lengths the model takes: Veo 8 s, Wan 5 to 7 s, P-Video 1 to 10 s; Lightricks audio-to-video follows the audio and no longer sends a length, size or seed (APP-919, APP-920).
- Edit render cache: a section played from its file keeps the colours of the live picture (the file is now BT.709 and tagged), cancelling a render no longer leaves a .part file on Windows, a reloaded project knows its proxies exist, and renders are 1.5 to 2 times faster (APP-901, 903 to 905).
- Edit Playback menu: opens downward when there is more room below, so it is not cut off in a short window (APP-902).
- Export: Lower music under voices says when it is not applied because the project has a Sound mix; the finished job names the video encoder used; the Pacing note and the ducking use one rule for what is a voice (APP-907 to APP-909).
- Export page at 1024 wide keeps a usable preview and the transport row is no longer overlapped (APP-910). Dashboard: the Recent projects tile and its heading agree (APP-911).

### Changed

- The app ships its interface fonts (Instrument Sans, IBM Plex Mono) and no longer asks Google Fonts for them (APP-897).
- Make proxies encodes with a key frame every 12 frames, so cached renders from proxies are about 2.5 times faster; the render cache deletes files unused for 7 days (APP-903, APP-906).

## [3.2.266] - 2026-12-14

### Added

- Edit page: a render cache. A Playback menu in the Program monitor renders heavy sections (many effects) to a file that plays smoothly; a green, amber or accent strip over the ruler shows which sections are rendered; an edit makes a section draw live again at once. Eight playback_* tools for agents, and Use proxies and Make proxies controls.
- Projects page: a Duplicate button copies a project folder next to the original (audit A-014).
- Dashboard: progress by scene and a Needs attention list of out-of-date shots (audit A-033).
- Script flow reads a scene list from CSV and JSON files and a Fountain screenplay by its parts, and names the columns it used (audit C-018).
- Export: "Lower music under voices" (off by default) dips music 0.15 s before a voice and brings it back 0.4 s after; a Hardware encoder choice for AMD AMF and Intel Quick Sync, and Automatic now tries each card once before using it (audit E-025, E-012).
- Export page: pacing numbers counted from the clips (shot length, cuts per minute, gaps, share spoken) (audit E-022).
- Director prompt: the chosen persona or Creative DNA mode gives a shot-size mix, preferred and avoided moves, lens habit and pace (audit B-016).
- Coverage review: a warning when a shot's type and its own prompt disagree on size (audit B-027).
- Script and shots checks: a niche's camera bans and required disclaimers are checked, and its must and never lines reach the shots prompt (audit C-009).
- Dialogs keep keyboard focus inside, give it back, and close on Escape (audit A-018).
- The recent-projects list is also saved in the editor's data folder and restored if the page's own storage is cleared (audit A-015).

### Changed

- The desktop build packs only the editor page, not the website pages (audit F-031).
- Concept page: four unused ElevenLabs voice-list props are removed (APP-549).

### Fixed

- Concept: a failed picture counts once in the header "failed" chip, not twice (APP-872).
- Microdrama: the shot it adds to the storyboard no longer gets a made-up environment, a subgenre id as the lighting preset or a lens as the camera angle (audit C-026).
- Genre matching: "Surrealism" no longer counts as "realism" (drama) in camera feel and starters (audit B-031).
- Cost: more shot image and video routes pass their scene and shot to the usage ledger (APP-826, partly).

## [3.2.265] - 2026-12-14

### Fixed

- Cost screen (APP-852): pictures, clips and voice lines made with a custom endpoint model (your own gateway or the hosted VEO Studio plan) are now written to the usage ledger. Before, they left no row, so a project made only with them showed "No usage recorded yet", no Cost by scene table and an empty invoice. Such a line reads **Not priced** until you add a rate for the model, and it never counts as 0 or goes to the cloud charge route. Filming and storyboard calls carry their scene and shot. Unit-tested; found in a real run on the hosted plan.
- The sign-in screen no longer asks an outside picture host for a background (APP-860): it draws a local gradient.
- Scene Wall (APP-861): the intro bar no longer sticks over the heading, the reels scroll one way with the scrollbar corner styled, and at 1100 px and under the inspector sits below the reels.
- Scene Wall (APP-865): moving a card numbers the reel it left again.
- The project panel in Project work shows the project name, not the folder name (APP-863).
- Studio MCP screenshots: a text lookup also finds text inside a closed drawer or hidden tab and opens it (APP-864).
- The splash screen no longer throws "removeChild" when the app fails to start (APP-866).
- Light theme: cards, the step rail and fold boxes had dark borders because one border token was worked out with the dark value (APP-867).
- Concept: the "failed" chip and the old finish toast clear after a later run succeeds, provider errors read as a sentence with the HTTP code below, and the action bar no longer covers the tiles when a batch has failures (APP-868 to APP-870).
- The sidebar pin stars and the aspect ratio buttons reach the minimum click size (APP-871).
- Scene Wall: the Auto Sync checkbox is no longer cut off in a narrow window, a scene you parked no longer shows an "unmatched shots" warning, and a single loose shot reads "needs" not "need".
- Concept tiles: the Add tile no longer runs under the inspector, the inspector sticks below the Concept bar, and in a narrow window a click on a tile brings the inspector into view.

## [3.2.264] - 2026-12-14

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.263] - 2026-12-14

### Fixed

- Set Design, Timeline (APP-718): each object's row opens into one line per channel (location, rotation, scale, focal length, power), and a selected key shows its numbers so you can type the time and every value, take a channel out of the key or add one. New agent tool `setdesign_edit_keyframe`. Keyboard: **Ctrl+G** groups, **Ctrl+Alt+G** ungroups, **I** sets a key; a group can be renamed by double-clicking its name in the Outliner. Checked and not checked: seen in a dev build in a browser (Play button, typing a value into a key, Ctrl+G and rename, dark and light at 1600 and 1024 wide, page audit with a filled set); not seen in the desktop app or from Claude or Codex.
- Set Design number fields (APP-850): typing a number or a sum such as 1,2*2 into a field now works. The text was run as code, which the app's security policy blocks, so a typed value did nothing (dragging and the arrows worked). A small calculator replaces it (+ - * / ^ and brackets). Seen in a dev build in a browser, which enforces the same policy.
- Set Design look (APP-851): the tool strip on the left of the 3D view is readable in the light theme (its icons were dark on a dark strip), the viewport header scrolls sideways in a narrow window instead of cutting off Global, and Timeline keys have a full-size click area.
- Check delivery on the Export page (APP-818): if this copy of FFmpeg lacks one of the detectors (frozen picture, black picture, silence, loudness), only that check is skipped, with a plain note such as "The check for silence was skipped: this copy of FFmpeg has no silencedetect filter.", and the others still run; before, a missing detector skipped both checks of its kind with a general note. The Check delivery block now has its own look (it no longer acts like a checkbox) and its title no longer splits over two lines in a narrow column. Tested with stand-in FFmpeg programs and a real test file; looked at in a dev build in a browser, not in a packaged build.
- Concept and World, small windows and the light theme (APP-781): the four **Generate All** buttons on Concept (Characters, Angles, Outfits, Ages) are solid, so their white text is readable in the light theme, and the Base wardrobe Auto/Neutral/Outfit buttons and the World picker tabs and chips are tall enough to click at 1024 wide. Looked at in a dev build in a browser with a stand-in project, not in the desktop app.

## [3.2.262] - 2026-12-14

### Added

- Cost by scene (APP-820, plan 98): shot images, their reviews, angle edits and take reviews now put their scene and shot on the cost entries, and a Bulk queue row can carry a scene and shot (optional `scene` and `shot` columns in an imported CSV or JSON file). The scene and shot are handed to the generator for the fal and Higgsfield catalog video models and for Gemini Nano Banana and reference images, so they are right even when several shots or rows run at once. Other generators still show under No scene when two or more run together, rather than being given a guess. Checked by unit tests only, not yet in a real filming or bulk run.
- Model evidence (APP-809 follow-up, O-251): Settings, **Test key** for Replicate, ElevenLabs, xAI and Google Gemini (its free model list only, never the credit request; APP-815) now adds a free "Credentials checked" line (cost 0, once a day) to every model of that maker when the key is accepted. These three tests only read account details and send no prompt. The Google Gemini test is not recorded because it also sends a one-token request that can cost a little, and no button that runs a paid sample was built. No key or key ending is stored. Checked and not checked: unit-tested with stand-ins only; no real provider was called and the new line was not seen in the running editor.
- Check delivery on the Export page (APP-818, plan 97): after an FFmpeg export the finished video is read again for a picture that does not move, a black picture, silence, a sound that may clip, a loudness that misses the target you set, and a frame rate that differs from the project. Each finished video job shows what was found, with the time in the file and the proof, and a way to read an older file again. **Accept** marks a problem as meant; the mark belongs to that one exported file. It only warns and never stops an export. The reading is tested with a real FFmpeg file, and the panel was used in a test copy of the editor run from the source (Accept, Check again and Undo worked); it has not been seen in a packaged build yet (O-254).
- Cost window, estimate beside the real cost (APP-822, plan 98): when a Filming batch starts, the estimate from the start dialog (the app's own price list, one clip price per shot, a 5 s clip assumed) is saved per shot with the project. The **Cost by scene** table then has an **Estimate (not a charge)** column; a scene with no saved estimate shows nothing, never 0. A price you typed yourself is not saved, because its currency is not known. Older projects open unchanged. Unit-tested only; not seen in the running editor.
- Cost window, budget targets (APP-823, plan 98): optional targets for Images, Video and Voice and audio, saved with the project. A category over its target shows a warning with the amount over. A target only warns; it never stops work. A category that still has a model with no price, or a failed attempt with no known charge, is never called within budget, because the total is not the whole cost. Whether targets should belong to the project or to the person is not decided; they are project-level for now (O-256). Unit-tested only; not seen in the running editor.
- Invoice, scene table (APP-824, plan 98): the printed invoice and the Invoice PDF now have a **Usage by scene** table under the item table (Scene, Paid entries, Retries, Cost, **No scene** last, "+ N not priced" where a price is missing) that adds up to the same usage total; the invoice total is unchanged and no estimate is printed. It appears only when at least one entry has a scene. Unit-tested as text; the printed paper was not seen.

### Changed

- Concept: characters, environments, props and products now show a grid of small tiles (picture, name, state) with one sticky inspector that holds the full reference card of the tile you pick; a reference that is being made opens in the inspector.
- Script: the panel beside the script now has four tabs (Story, Art style, Film look, Moodboard) in place of two folding sections, and the chips under the bar open the matching tab. Concept: a Size chip joins the Aspect and Model chips for image models that have a size choice, and opens the Image setup drawer at the size control.

### Fixed

- Scene Wall: with Auto Sync on, a sync no longer puts the cards back in script order and no longer makes a second, active card for a scene you parked.
- Script: the script editor box is tall again (it had shrunk to about two lines) and the blank band above it is gone.
- The Marketing model chips and the World picker tabs reach the minimum click size at 1024 wide.
- Cost window (APP-829): the default rate list had two rows with the same id for LTX 2.5 Pro (FAL), which made the page log a repeated-key warning; the picture model now has its own id and the text model keeps the one it had. Unit-tested.
- Cost screen (APP-827): a model that only ever failed or was cancelled is no longer offered under "Add rates for newly used models"; a failed attempt is never priced, so there was nothing to give a rate to. Unit-tested.
- Cost screen (APP-821, plan 98): a shot video or shot image that fails or is cancelled while the model is on **Auto** is now recorded as an attempt with no known charge, against the engine Auto picked (or as "unknown" when that could not be told), instead of leaving no row. It is never priced and never counted as 0; the total says Partial. Checked by unit tests only.
- Cloud accounts (APP-828): a failed or cancelled attempt kept in the usage ledger as pending is no longer sent to the usage service to be charged. Not checked live.
- Sound page, light theme (APP-816): the active Generate and Voice buttons use white text on the indigo accent, so they are readable.

- Edit page Program monitor: a paused picture no longer shows the frame before the one the timecode box names (at 24, 23.976, 29.97 and 59.94 fps some frames, for example 00:00:10;16, showed the previous frame). 25 and 30 fps were not affected.
- Captions on Linux: bold Hindi captions no longer hang out of their background box on a computer that has its own Noto Sans Devanagari font; the export now draws Hindi in the bundled font, the one the box was measured with (APP-804).
- Publishing export failures (APP-814): a failed export or video pick no longer shows the Electron text ("Error invoking remote method ...") or a temporary folder path. The message is plain: for example "The app cannot write to this folder. Choose another folder or check its permissions." or "The disk is full." The raw text is still written to the console. Unit-tested only.
- Effects baked to ProRes (Composite, FX bake): the BT.709 colour tags are now put on the frames as well as on the file, because ffmpeg 7.1 and newer ignored the file options alone and wrote a file with no colour tags (APP-805). The colours themselves were already right. Checked and not checked: unit-tested with ffmpeg 6.1.1, 7.0.2 and 8.0.1; not run with 7.1.5 and no clip was played in an editor.
- Cost screen (APP-819, plan 98 stage 1): a model with no rate used to be added to the total as 0, so the total looked complete and quietly left it out. It now shows **Not priced**, the totals say **Partial: N lines not priced**, and the printed invoice and the JSON export say the same (`priced`, `unpricedLines`, `partial`). Adding the rate prices the line. Work on this computer (local) is still priced at 0 on purpose. Unit-tested, and seen in a test copy of the editor with a seeded ledger; not seen in a packaged build yet (O-255).
- Cost screen (APP-819, plan 98 stage 3): a paid shot video or bulk-queue row that fails or is cancelled is now recorded as an attempt with no known charge, and the total says so (**Partial: N failed or cancelled attempts with no known charge**); it is not counted, because whether a provider bills a failure is not known. Filming a shot and the bulk queue also record which scene, shot, job and try each entry belongs to, only when one call is running alone (parallel calls are left unattributed rather than guessed). Nothing on screen shows the scene yet. Unit-tested. The Partial note was seen in a test copy of the editor with a seeded ledger; no real filming or bulk run has recorded a scene yet.
- Cost screen (APP-819, plan 98): a rate row that is 0 now says so ("This rate is 0, so the model counts as free"), because adding a rate for a model with no known price creates it at 0 and a 0 reads as a price nobody typed. Seen in a test copy of the editor.
- Cost screen (APP-819, plan 98 stage 4): a **Cost by scene** table lists, for each scene, the paid entries, the retries, the failed attempts, the costliest shot and the cost, marks the highest scene, and keeps everything no tool tagged under **No scene**; it adds up to the same total as the lines above it. It appears once at least one entry has a scene, and the JSON export has the same data (`byScene`). There is no estimate beside it: estimates are not saved anywhere. Unit-tested, and seen in a test copy of the editor with a seeded ledger (not a real filming run).

## [3.2.261] - 2026-12-13

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.260] - 2026-12-13

### Changed

- Model evidence line (APP-812): the line under a model on Images, Video and the Models page is now the size of the text around it (about 12 px, was 10.2 px, 9.5 px at 1024 wide and 10.8 px on Models), shows a disclosure triangle on the Models page, and wraps long words in a note so the Models list gets no sideways scrollbar. Checked and not checked: seen in a dev build in dark and light at 1600 and 1024 wide.
- Picture tiles in the pickers (APP-813): the name on a tile (Relight lighting, and the other pickers that use the same grid) is always light on the dark strip, so "Cinematic Warm", "Fantasy / Ethereal" and "Rembrandt" can be read in the light theme. Checked and not checked: seen in a dev build in dark and light at 1600 and 1024 wide.
- Look (plan 96 leftovers): every page now has exactly one page heading for screen readers (the editors, Nodes, Set Design, Scene Map, 3D Previs, Export and the Script and World steps get a hidden one); Sound's Generate and Voice tab pills use the Sound accent instead of amber; the Loudness target and Dialogue preset lists in Sound have names for screen readers.

## [3.2.259] - 2026-12-13

### Added

- Model evidence history (APP-809): the engine pickers of Image and Video generation and each row of the Models page can show the last ten checks of a model: date, provider, operation, output type, cost when known, and whether it was a credentials check, a sample that worked, a sample that failed or a fixture test. A check that costs money, or whose cost is unknown, is refused unless you confirm the exact cost shown. Checked and not checked: unit-tested only (9 tests); no button that runs a provider check exists yet, and the new lines were not seen in the running editor.
- `npm run diag:edit-recovery` (APP-808): one offline command that saves a tiny synthetic project, reopens it, trims one frame, renders and checks the result. Unit-tested only.
- Doc link checker (`scripts/check-doc-links.mjs`) and a test for it (APP-800); the old root folders are described in `docs/LEGACY_ROOT_FOLDERS.md`.

### Fixed

- Frame-accurate editing outside 24 fps (APP-794): the timecode box, Trim steps, the cut tools and the timeline agent tools now use the project's real frame rate (23.976, 25, 29.97 drop-frame, 30, 50, 59.94, 60) instead of a fixed 24. Checked and not checked: unit-tested only; the timecode box was not hand-checked at 30 and 29.97 drop-frame (O-229).
- Lighting: Cinematic Warm has its own preview picture; it was a copy of Fantasy / Ethereal (APP-802). A test now fails if two lighting choices share a picture.
- Tests: five FX test suites read the wrong bytes on Node 24; they share one reader now (APP-799). Test and documentation changes only for APP-799 and APP-800; `layout-white-scroll-review.html` is now a short pointer to `layout-playful-review.html` (APP-803).

Not reproduced on this PC and still open: bold Hindi caption box, ProRes colour metadata and the caption sweep colour test on FFmpeg 7.1.5 (APP-804, 805, 806; run them on Linux, O-231).

## [3.2.258] - 2026-12-13

### Changed

- Look (plan 96, second pass): Storyboard has a shot grid with a sticky inspector; Review, Director and the Scene Wall have their bodies on the shared look (Review moves Re-Film Drift Queue into the inspector); Script has an editor with an inspector beside it; Concept has one tab strip for its areas; Sound, Import, Moodboard and the four Script Generator pages follow the calm look. Every Filming setup chip now opens the right tab of the setup drawer and focuses its control. Every page with the new top bar has a real page heading. The studio MCP tools can now find controls inside a closed drawer or a hidden tab. Research, Export and a few contrast spots were fixed at 1024 wide. No setting or control was removed. Checked and not checked: unit-tested; looked at in the browser (calm style, dark and light at 1600 and 1024 wide, audit script clean on 47 pages and the project steps); not run with real shots from a film, with Review feedback from a model, or in the packaged app.

### Added

- Set Design agent tools: `setdesign_place_on` (rest an object on the floor or on top of another), `setdesign_align_objects`, `setdesign_distribute_objects` (equal gaps) and `setdesign_rename_group` (APP-714). Unit-tested only; not tried from Claude or Codex.

### Fixed

- Publishing: an export is now made aside and swapped in only after every file is checked, so a failed copy, a full disk or a cancel leaves the last good package as it was (APP-795). A re-export removes the files the app wrote earlier and no longer needs and keeps files you added (APP-796). A replaced video or an edited caption no longer counts as exported or uploaded: exports and upload marks are tied to the video and text they were made from (APP-797). Readiness counts the caption the package really holds (description, blank line, hashtags) and the title limit (APP-798). The readme names the file that is really copied, and accented, Hindi and CJK file names are kept (APP-801). Each platform has a delivery review: files, final caption, measured length, missing facts, and what changed since the last export (APP-807). Checked and not checked: unit-tested only (write, swap, cancel and failure cases on real folders; receipts; caption limits); not yet seen in the running editor.

## [3.2.257] - 2026-12-13

### Added

- Composite, Nuke view: **float compositing nodes** (APP-713, plan 95). About 99 Nuke-style nodes (Grade, Merge with 30 operations, Premult, Shuffle, keyers, Blur, Defocus, Glow, Transform, Expression, Lens looks and more) that calculate in 32-bit float, scene-linear and premultiplied, so values above white and below black survive from node to node. The viewer gets exposure, gamma, a clipping warning and a pixel readout, and a **Learn** tab holds nine exercises that check your graph. Eight new agent tools (`fusion_nk_nodes_list`, `nuke_exercise_*`, `fusion_lens_preset_from_json`). Checked and not checked: unit-tested at pixel level (grade and merge maths, premult, blur energy, 8-bit round trip, every node on a small picture, all exercises); not yet looked at in the running editor. 3D nodes, depth and OpenEXR are not built.
- Set Design: a **Timeline** for keyframe animation (play, scrub, **Set key**, drag keys, easing, length, frames per second, loop), groups shown as a **tree** in the Outliner (a group can sit inside another group; **Group selection** and **Ungroup** buttons), and simple **patterns** on shapes (checker, stripes, bricks, planks, dots, grid, noise) from the base color, with no picture file and no paid call (APP-718). MCP: `setdesign_set_texture`, `setdesign_set_group_parent`, `setdesign_set_keyframe_easing`. Mixamo animation, a graph editor and patterns from picture files are not done.

Checked and not checked: unit-tested (the group tree, the pattern drawing, the timeline maths and the tools); the screens are checked as noted in the tracker row APP-718.

- Timeline: the playback resolution of the Program monitor now also has **1/8**, and a separate **Paused** resolution for a still or scrubbed picture (APP-712). Export always uses full size. The agent tool `timeline_set_playback_resolution` takes `pause` and `eighth` too. Groundwork for the render cache (plan 89) is in but not switched on: the code that cuts the timeline into sections with content keys, and a cache file store with a 10 GB limit. Unit-tested only; not seen in the running app.
- Look: a new **Calm single sidebar** style, now the **default look** (owner, 2026-12-13); Vivid and Classic stay selectable on the Design system page. It has one sidebar for the whole app with a Pinned group, folding groups, a shrink-to-icons button and a find box (**Ctrl K**; not on the Timeline page, where Ctrl K splits a clip). The Project work page gets a step panel with nine steps (Script, World, Concept, Storyboard, Filming, Review, Marketing, Publishing, Export), and many pages get the same action bar, setup chips and empty states. Requests has a status filter; Microdrama has a beat bar and a phone preview; Bulk queue run controls moved into its top bar (plan 96, APP-781). Checked and not checked: unit-tested and typechecked; not yet seen in the desktop app with a real project.
- Video: **MAGI-2 (FAL)** on Make Video and the Project hub: one clip of 4 to 30 seconds at 1080p with sound, from text or from a start frame (and an optional end frame) (APP-711). Price shown is fal's listed $0.10 a second, not yet checked on a real bill. Its reference-to-video mode is not offered (fal's page does not list its field names). Checked and not checked: unit-tested only (request fields, durations, shapes); no clip was made and no key was used.
- Guide: a **Reference** group with one page per app area (Project work, Microdrama, Script Generator and the rest), a master field list and a **Timeline** of every guide sync. The pages are built from the app's source (`npm run docs:build`), so they cannot fall behind it; a failed sync keeps the last good pages and shows the failure in the Timeline. Development builds also get a **Run guide sync** button. See `docs/GUIDE_SYNC.md`.
- Images: **Convert to SVG** under each finished picture turns it into an SVG with your fal.ai key (APP-580, plan 69). **Standard** uses Recraft ($0.01 a picture); **Detailed** uses Unlimited-SVG with a token limit you pick, and the window shows the most it can cost first and the real cost after. The result is cleaned (no scripts, outside links or embedded pictures) and saved as a new library picture; the original is unchanged. Not yet done: the same action in the Library, and checking which pages cope with an SVG picture.

Checked and not checked: unit-tested only (the cleaning, the request, the limits and the cost sums, with a stand-in for fal). No real conversion has been run and no key was used, so the prices and the result format are still unconfirmed (O-85).

### Fixed

- Filming: the camera hint for a feeling no longer fires on a denied one ("she is not afraid" gave the fear camera), and "terrified" counts as fear (audit B-007, APP-790). Unit-tested only.
- Script Generator: a niche's "Checklist before finishing" is now sent to the model in the plan, chapter and shot steps (audit C-010, APP-791). Unit-tested only; no model was asked.
- Script Generator: the checker now also warns about camera grammar in the shots, such as opposite moves in a row or a jump cut (audit B-038, APP-793). Unit-tested only.
- Keyboard: a "Skip to the page" link is the first Tab stop (audit A-018, APP-792). Checked in the source only, not seen in the editor.
- Guide: the arrow in front of **Reference** in the Guide sidebar showed as garbled characters in the packaged app; it is now a plain arrow (APP-782). A test now fails when `index.css` contains a control character.
- Plain web browser: calls to fal, Replicate, Runway, xAI and the moodboard web reader no longer go through the third-party service corsproxy.io, which could see your API key (APP-720). In a plain browser they now stop at once and say the provider needs the desktop app; the key goes nowhere except the provider's own address. The desktop app is not changed.
- Filming: a project drawn in a painted, illustrated or cartoon style (for example "Bright 2D cartoon") is no longer asked for a photoreal clip (APP-731, plan 52). The video prompt now names the art style at its start and its end, carries the looks of the shot's characters and place from Concept, and leaves out photo words (photorealistic, cinematic, lens, bokeh, film grain) and the lens preset. The motion-prompt writer is told the style too. Projects with a photographic style get the same prompts as before.
- Filming: the line asking the model to keep the look of the reference pictures says "characters" instead of "people", and is left out when no picture is sent with the clip.
- Filming: a shot that needs a start frame and has none, or whose frame cannot be read, now shows a message and sends nothing, also in a batch. Before, a batch skipped it with "The provider gave no reason", and an unreadable frame could go out as a clip made from words alone.

Checked and not checked: unit-tested only. No clip was filmed with the change; the live check (plan 52, steps 3 and 5) needs VEO Studio credits and the owner.

## [3.2.256] - 2026-12-12

### Changed

- This version number was used for a build that was replaced by 3.2.257 before release.

## [3.2.255] - 2026-12-12

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.254] - 2026-12-12

### Added

- Filming: a new **Music** setting next to Sound policy says where a shot's music and sound effects come from: **Model's own music** (the default, nothing changes), **Build from my cues** or **No music**. It can be set for the whole film, for a scene and in a shot's settings. For the last two choices the clips you film afterwards are asked for no music.
- Filming: shots set to **Build from my cues** now get their music and sound effects made by themselves when filming finishes, and the planned transitions are set (APP-728). The first time you choose it in a project the editor says what it will make and that each piece spends credits. A tick, **Put the clips on the Timeline when filming finishes**, lets it place the clips too. A clip that may already have the video model's music is listed once so you can keep that music or replace it with your cue. **Build soundtrack from cues** works as before and now skips pieces already on the Timeline.

### Fixed

- A project made with the new-project tool no longer starts with the previous project's Sound policy, Music setting and sound mix (APP-729).
- Filming: a warning from the soundtrack and transition buttons (for example "No shot has a clip on the Timeline yet") no longer stays on screen under the newer result; the newest message about those buttons replaces the older ones (APP-727).

Tag `v3.2.254`.

Checked and not checked: seen working in an isolated copy of the editor with a stand-in for the video call and for the music service (the Music setting, the saved choice, filming then clips on the Timeline then soundtrack then transitions on its own, the keep-or-replace list, the New project button keeping nothing from the last project, dark and light at 1600 and 1024 wide). Two real VEO Studio clips of one scene, with and without the sentence "No music, no score.", were measured: with it the sound was much quieter and had no steady tones. Not checked: real music from Lyria (needs a Replicate key and spends credits), the sentence in a request from the editor to a real video model.

## [3.2.253] - 2026-12-11

### Added

- Filming: **Frame mode** has a new **Auto-chain** choice. Each shot of a scene starts from a frame near the end of the clip before it, so the clips continue each other. **Manual** is still the default. A shot can opt out, pin its own picture or continue across a scene cut; later clips are marked out of date when an earlier one changes (APP-595).

### Fixed

- Filming: a start or end frame you cleared no longer comes back when the project is opened again (APP-726).

## [3.2.252] - 2026-12-11

### Fixed

- Export: still pictures, logos and standard-definition video keep their colours in an HD or Rec.709 export (pure red came out orange-red) (APP-724).
- Agent tools whose page is hidden in the current UI mode (for example the Photo tools in Simple mode) now say so and how to switch, instead of failing with "command not available" (APP-723).

## [3.2.251] - 2026-12-11

### Changed

- Filming: when a shot starts from a picture, the Lens and framing panel says that the picture decides the lens look (APP-600).

### Fixed

- VEO Studio voice endpoint: Premium and Standard voices (such as `grace` or `heart`) are now sent as chosen instead of being replaced by the endpoint's default voice, and **Load voices** lists them. A voice of a different type than the one saved on the endpoint is sent without that type's speed or instructions.

## [3.2.250] - 2026-12-11

### Fixed

- Filming a shot again: the earlier takes are no longer lost when the project is saved (APP-594).

## [3.2.249] - 2026-12-11

### Fixed

- Filming: the lens chosen for a shot now reaches the video prompt. Each shot has a Lens and framing panel, and the prompt preview shows the final text that is sent (APP-596).
- Custom server voice (Character Sheet and Narrator): with a voice endpoint chosen on the Voice page, **Load voices** no longer asks for a server address. It lists the VEO Studio voices, or says to type the voice id, and the picker names the endpoint that speaks.
- Narrator: the record window, the message after recording and the "Who speaks the narration?" window no longer say clips are filmed silent when Clip sound under the narration is Ambience only.

## [3.2.248] - 2026-12-11

### Fixed

- Importing a Word file: footnotes go to the Footnotes chapter even when a heading mentions footnotes, the contents list with its page numbers is no longer read, and a drop cap stays part of its word (APP-591).
- Reading a scanned book: a Sanskrit or Hindi verse quoted between English lines is no longer taken as a chapter title (APP-592).
- Filming a Silent shot: the take with sound that the note mentions is now still there after the project is saved (APP-593).

## [3.2.247] - 2026-12-11

### Added

- Edit timeline: move the selected clip one track up or down with Alt+Up and Alt+Down or from the clip menu. The time stays the same and locked tracks are skipped. At the top video track a new track is made, and dragging a clip above the first row or below the last row drops it on a new track. Taken from the original project (upstream 5da7fcbf).
- Film Emulation effect, version 3: new tone curves, colour, grain and halation, and two data-based stocks (Vision3 50D 5203 and 500T 5219 on 2383) worked out from the Kodak data sheets. Old projects keep their saved stock choices; settings you never changed may look slightly different. The look can be written as .cube files with scripts/film-emulation-luts.mts (they are not stored in the repository). Taken from the original project (upstream 243871fd to 57c26f72); the method document is in English.
- 360° Reframe effect and 360° viewer: a virtual camera inside equirectangular footage (yaw, pitch, roll and field of view with keyframes, fisheye, little planet, sphere rotation, stereo eye choice, horizon correction), a mouse-driven viewer, a Spherical Video V2 metadata writer, and `vr_*` agent tools. Taken from the original project (upstream 40cf0d52); the text is translated to English.
- Burst Frame now fits the prompt to the video model: MiniMax models get a prompt of at most 2,000 characters with `#01` numbering and a `[Static shot]` command, and a model that cannot render 5 seconds gets the nearest clip length.
- Storyboard: **Fill scene with Burst Frame** turns one frame of a scene into 20 continuity-locked stills. You pick which ones fill the scene's shots. The same is available to the MCP tools.
- Filming: **Review all takes** (and a **Take review** panel under each filmed shot) lets Gemini watch the takes with sound, score them, and pick the best take of a shot. New MCP tool `project_review_videos`.
- Make Image: the Creative Engine list is searchable and grouped, and shows which models take reference images. Reference pictures are now under the prompt (drop, paste, upload or pick from the project or library). A text-only model switches to its edit version when you add a picture. A format a model does not support maps to the closest one, with a note. A failed job keeps the provider's error text. MCP: `image_gen_add_reference` takes a `mediaId`, and there is a new `image_gen_switch_to_edit_variant`.
- Character Sheet: a new **Sheet** tab makes (or takes your upload of) one picture with a front, back and close-up view, which storyboard frames then use as the character's reference. Creature characters get a **Creature** tab (clay shape, real face, materials, combined photo). New MCP tools `project_generate_character_sheet` and `project_creature_workshop`.
- Edit: sequence shapes 1.85:1 and 2.39:1, and a custom shape typed as a ratio. **P** (or your own key) shows the program monitor full screen. Videos added from the library or by path (.mov, .mxf and similar) get an editing copy, which keeps transparency; the export still uses the original. Audio from any source gets a waveform, with more detail for long files.
- Photo: layer masks (a generative fill now keeps the whole picture and shows the selection through a mask you can paint), a **Selection Brush**, and **Image > Shot-Matcher**, which grades a picture like a reference (local and free). MCP `photo_layer_mask` and `photo_shot_match`. A fill result now goes to the picture it was started in, even if you switch tabs.
- Sound: **Dialog Pro**, a free local effect that cleans up speech (noise, room echo, harsh "s" sounds, uneven volume), with presets and an A/B switch in the Studio view (**Polish dialogue**). MCP `sound_dialogue_apply` and `sound_dialogue_bypass`.
- **3D Previs**, a new page: builds your storyboard scenes in 3D with figures and a camera per shot, plays them as an animatic, sends frames back to the storyboard and records the animatic. MCP `previs_*` tools.
- Set Design: free 3D libraries under **Assets** (Poly Haven, ambientCG, Sketchfab, Smithsonian) for models and HDRI lighting, with licences saved on the object. MCP `library_*` tools.
- New image engines on fal: **GPT Image 2.6** (Flare and Sunburst, make and edit) and **Seedream 5.5** (make and edit), on the Images page and in Project work. Auto and your default model are unchanged.
- Images: **Soul**, **Soul 2** and **Soul Cinema** (Higgsfield key), which Project work already had.
- Agent (MCP) tools: `photo_view`, `photo_fill`, `photo_paint`, `photo_selection_polygon`, `photo_selection_color`, `photo_selection_modify` and `photo_selection_paint` for the Photo page, and `cut_speed_ramp` for the timeline.
- **ACES Transform** colour effect (ACES 1.3): Rec.709 or sRGB into ACEScct and back.

### Fixed

- Importing a book or script: a chapter title written all in capitals now keeps its Roman numerals ("BOOK XIV" shows as "Book XIV", not "Book Xiv"), and words with an apostrophe are written normally ("I'm", not "I'M").
- The editor could open to a blank window and stay blank once its browser storage was full. A write that does not fit now never stops the app: the picture history of other projects on the Make Image page is removed, least recently used first, to make room, and you are told once. Your projects and files are not touched.
- Make Image: the picture history is now held to a size (about 6 million characters for one project and 20 million for all of them, the newest picture always kept), so it cannot fill the storage.
- Export: an overlay title with transparency (a lower third imported as ProRes 4444 or VP9 with alpha) no longer exports on an opaque black frame. The export prefers the imported master next to the project copy and decodes VP9 alpha with libvpx. Taken from the original project (upstream d60890b6).
- Export: baked effect frames were reused for every job of a run that had the same frame rate, even after the grade, clips or range changed. The reuse now depends on the whole content. Taken from the original project (upstream 96a13b70).
- Sound mixdown: a clip whose file is known by the project or source path is no longer silent when the app holds only a temporary address for it.

## [3.2.246] - 2026-12-11

### Added

- Custom endpoints, Import: AI provider generator. Paste your API’s documentation and the text AI chosen in the app writes the settings, asks one question, or says why the API cannot be connected. Anything that looks like a key is hidden before sending, and you check the filled form before saving.

## [3.2.245] - 2026-12-11

### Fixed

- Export: a video clip with a Lens & Film FX could stay at "Rendering Lens & Film FX" for ever. It now goes on, gives up on a video that does not load in 30 seconds, and **Cancel** stops the effect rendering.

## [3.2.244] - 2026-12-10

### Added

- Custom endpoints: Import fills the form from endpoint settings in JSON, pasted, from a file or from a link. The file holds no key and runs no code, and nothing is saved until you press Save endpoint.
- Custom endpoints: Copy prompt for another AI. Give it to ChatGPT, Claude or another assistant with your API’s documentation and paste the JSON it writes into Import.

### Fixed

- Filming, Narrator: the suggested free Edge voice is now chosen for every new narrated film. Before, only the first film opened in a session got it; later ones stayed on the Gemini voice, so **Record narrator** would have used a paid voice.

## [3.2.243] - 2026-12-10

### Fixed

- Export: a video clip with any Lens & Film FX came out with shifted colours (pure red picked up green, green lost about 15%), even when the effect changed nothing.

## [3.2.242] - 2026-12-10

### Fixed

- Importing a PDF that has its own text, with tables: each row is now one line with "; " between the cells, instead of the whole table running into one paragraph.
- Importing a book that has no chapter headings and only numbers its parts (I, II, III or 1, 2, 3): it is now cut into chapters at those numbers.

## [3.2.241] - 2026-12-10

### Removed

- Custom endpoints: the OpenAI voice Quick add button. OpenAI’s speech guide says the models it filled in shut down on January 6, 2027. An endpoint you already saved from it stays.

## [3.2.240] - 2026-12-10

### Added

- Settings → AI providers → Custom endpoints has Quick add buttons, grouped by type: Groq, Together AI, Fireworks AI and Cerebras for text; OpenAI, Together AI and Gull Auto Boot for images; Gull Auto Boot for video; OpenAI and a local Kokoro server for voice. Each fills in the address and format, so you add the key. None was run with a real key yet.
- Custom JSON endpoints can use {{width}} and {{height}} in the request body.

### Fixed

- Installing the offline voice, speech or OCR models on Windows: if a virus scanner holds a downloaded file for a moment, the install now waits and tries again instead of failing.

## [3.2.239] - 2026-12-10

### Fixed

- Filming: when a video model speaks a line and the voice notes name an accent (for example one taken from the character's locked voice), the prompt no longer also asks for a "neutral accent". A character who is seen is described as an adult rather than middle-aged.

## [3.2.238] - 2026-12-10

### Changed

- Starting the app: if the editor page fails to load, it is now tried again (up to three more times) instead of leaving the window blank, and the diagnostics log records how long loading took and when a start is slow.

### Fixed

- Importing a book or script: a chapter title written all in capitals now keeps its Roman numerals ("BOOK XIV" shows as "Book XIV", not "Book Xiv"), and words with an apostrophe are written normally ("I'm", not "I'M").
- The editor could open to a blank window and stay blank once its browser storage was full. A write that does not fit now never stops the app: the picture history of other projects on the Make Image page is removed, least recently used first, to make room, and you are told once. Your projects and files are not touched.
- Make Image: the picture history is now held to a size (about 6 million characters for one project and 20 million for all of them, the newest picture always kept), so it cannot fill the storage.

## [3.2.237] - 2026-12-10

### Fixed

- Importing an EPUB or Word file: footnote numbers no longer stay in the sentences, and the notes go to a last chapter, "Footnotes" (a book that already has its own notes section keeps it as it is).
- Importing an EPUB or Word file with tables: each row is now one line with "; " between the cells. Before, a row could break into one line for every cell.
- Importing an EPUB with poetry: the lines of a stanza stay together and stanzas are separated by a blank line.
- Importing an EPUB or Word file: a contents page and a list of illustrations are left out, and so are Project Gutenberg's header and licence pages. The import says which chapters were left out.

### Changed

- Filming, **Voice**: the hints for **Automatic** and **Recorded voiceover** now say that a character who speaks on screen moves their mouth to the recording on a model that takes one. Before, they said such a clip is filmed without speech, which is only true for other shots.

## [3.2.236] - 2026-12-10

### Changed

- Filming: where the sound setting allows no sound from the video model (**Silent**, **Narration only**), a clip that has sound anyway is now cleared after filming, whichever model made it. Before, models with no sound switch (such as Grok, Gemini Omni and the hosted VEO Studio) kept their sound until you used "Remove clip sound". The clip with sound stays as the version before it, and a note on the shot says what happened. Desktop app only.

## [3.2.235] - 2026-12-10

### Fixed

- Importing a scanned PDF: footnotes at the foot of a page are now taken out of the text into the "Footnotes" chapter, as for a PDF with real text. Before, they stayed in the middle of the story.
- Importing a scanned PDF with tables: a table with ruled borders was left out completely, with no message. It is now read, one row to a line with "; " between the cells. A dense table of small print can still have wrong figures: check it.
- Importing a scanned PDF of yellowed paper with a white scanner margin: such a page gave no text at all and is now read. The import also says on how many pages no text was found.

## [3.2.234] - 2026-12-10

### Fixed

- Filming: a shot written for two speakers (for example "Meera: ... / Aarav: ...") is refused by name, and is now also left out of **Record the speaking shots** and **Change the voices**. Before, it was still counted, so one voice would have read both lines.
- Filming, Record the speaking shots: the question now says that the voice it names speaks for characters who have no voice chosen (it can be the narrator's voice, not the default one).

## [3.2.233] - 2026-12-10

### Added

- Filming, characters who speak on screen: a new **Characters on screen** choice (and a **Dialogue voice** choice on each shot of a character) says how a character the viewer sees gets their voice. **Automatic** gives a model that takes a recording the character's recorded voice, and has any other speaking model say the line and change its voice afterwards. The other choices are **Recorded voice into the model**, **Change the voice afterwards** and **Video model speaks**.
- Filming: before you film, the page lists the speaking characters whose voice will not match the chosen model (a recording the model ignores, a model that films only from a recording, a model that makes no sound, a choice the model cannot do), each with a one-click fix where there is one. Nothing changes until you click.
- Filming: **Record the speaking shots** records every speaking shot with its character's own locked voice, in shot order, after asking about credits and any character with no voice chosen. Before any credit is spent it lists the lines that are too long for the model (a model that follows the recording makes a clip as long as the line; Wan allows 15 s; a model with a fixed length needs the line to fit the clip).
- Filming: **Change the voices** sends the sound of each clip the video model spoke itself to ElevenLabs' voice changer and turns it into the character's locked ElevenLabs voice, keeps it as the shot's recording and takes the model's sound off the clip (desktop app, saved project). It asks first, because the sound leaves your computer and uses ElevenLabs credits. A character whose voice is on another engine, or a film in a language ElevenLabs does not list (such as Gujarati), keeps the model's voice, and the panel says why.
- Filming: conversations. Consecutive speaking shots of one scene with different speakers are listed in order, with a mark on any speaker who has no usable voice on this model and a framing hint per shot (two speakers: one on each side of the frame, looking at each other, camera on one side of the line). **Set up the framing** fills only what is still empty, and **Record this conversation** and **Change the voices of this conversation** do the work for those shots in order. A shot written for two speakers is refused with a message: make one shot for each speaker.
- Filming: when the video model speaks a character's line from the prompt, the voice description is filled in from the character's locked voice where the character's own notes are empty (an Edge voice gives gender and country, an ElevenLabs voice gives gender and accent). What you wrote is never replaced.

### Changed

- Storyboard: the tick named **Voice Changer** is now **Use the character's voice for the generated voiceover**. It only ever chose the character for the generated voiceover; it did not change a voice.

### Fixed

- A character who speaks on screen to a model that takes a recording (Aurora, LTX, P-Video, Wan, Seedance Omni) was filmed under the narrator's "ambience only, nobody speaks or moves their lips" instruction, which fights the lip sync. Such a shot is now filmed as Automatic, with the model's sound setting left alone. Narrator shots are unchanged.

## [3.2.232] - 2026-12-10

### Fixed

- Offline transcription (Hindi and other languages Whisper reads poorly): a sentence said twice in a row that Whisper wrote only once is now found again and written twice, with the words after it back in place. Before, it was found only when the two readings of it agreed in four words out of five, which real Hindi never does. On real Hindi sentences said twice, 4 of 6 lost repeats are recovered, and sentences that are not repeats are unchanged.
- Importing a scanned book with two columns (PDF of page pictures): the pages are now read one column after the other, the left column first. Before, a gutter of half a line height was not noticed and the two columns came out joined, line by line, across the page. The ruled line between columns is left out of the text.
- Importing a scanned Hindi or Gujarati book (PDF of page pictures): the app now finds the book's script from its first pages and reads every page in that one language. Before, all three languages were used together and 15 to 49 percent of the letters of a Hindi or Gujarati page came out as junk Latin or wrong-script letters; now they are all in the right script. English words inside such a book are not read as English, and the import notes say which language was used.

## [3.2.231] - 2026-12-09

### Changed

- Filming, Narrator: a new **Clip sound under the narration** choice says what the video model may still make when the narrator is recorded once and the clips are filmed under it: **Ambience only** (the default: room sound and effects, no voice, no music), **Silent**, or **Leave as it is**. It applies only where no Sound policy is set for the shot, the scene or the film, so a policy you chose always wins. Video models have no "effects but no music" switch, so Ambience only is asked for in the prompt and a clip may still have some music.
- Sound policy (film, scene and shot lists): a new **Ambience only (may still contain some music)** entry. **Silent** now also switches off Veo's own sound on Replicate (its generate_audio switch); a model with no switch still needs "Remove clip sound" on the clip.
- Filming, Narrator: before you film, one sentence sums up how the narrated lines fit the project's clip length, for example "34 narrated lines: 29 fit the 6 s clip, 4 would be slowed (shots 7, 15, 22, 30), 1 is too long (shot 12, about 14 s)". Only the lines that need attention are listed, each with **Edit the line**, and **Use N s clips** offers the smallest length that fits nine lines in ten, with the extra seconds. Nothing changes until you click.
- Filming, Narrator, Assemble rough cut: a tick, **Add music and lower it under the narration**, with a choice of music from the Media Bin. The music is one bed that drops under each narration line and comes back between them. Without the tick the rough cut has no music, as before.
- Filming, Narrator: the panel suggests a free Edge voice for the film, in the language the narrated lines are written in and of the narrator's type (needs the desktop app). A film with no narrator and no recordings yet starts with it; any other film is offered it with **Use it**.

### Fixed

- A film that asks for no music (No music, Dialogue only, Narration only, Silent) is no longer sent "ambience and music only" next to "no music".

## [3.2.230] - 2026-12-09

### Fixed

- Explainer videos, draw-on: a picture on a dark, textured ground (a chalkboard from an image model) no longer draws specks along its borders. The draw-on measures how rough the ground is and ignores chalk dust, and leaves out tiny specks. Pictures on a clean ground draw exactly as before.

## [3.2.229] - 2026-12-09

### Fixed

- Offline transcription (Hindi and other languages): when Whisper small or turbo falls into a loop and writes one word over and over, the loop is cut off, and that stretch is read again with the other model if it is installed. On 8 real Hindi sentences the mean word error fell from 0.70 to 0.60 for small and from 0.95 to 0.65 for turbo.
- Dub a clip, **Tell the speakers apart on this computer**: saying how many people speak no longer ends with "The local voice worker did not answer in time" on a recording of a minute or two. The search for that many speakers now gets more time, stops when the next try would not fit, and returns the closest result it has with a note.

## [3.2.228] - 2026-12-09

### Changed

- Character Sheet: the **Voice** box is now one picker for the character's voice. Choose any engine (Edge, Azure, Windows, Local, Gemini, ElevenLabs, MiniMax or your own server), then a voice from that engine's list; **Fetch Voices** or **Load voices** reads the list when you press it. ElevenLabs keeps its model and output format boxes. **Test voice** says a short line (a paid engine asks first). A line under the voice says when an engine needs a key or the desktop app. **Remove voice** takes it away. It is the same voice that Character voices on the Voice page locks, so the two agree.
- Filming: **Narrator** is now a character's voice or its own voice with any engine, using the same picker. Narrators saved before this still work.
- A shot's voiceover is spoken by the first of these that has a voice: the voice endpoint picked for the project, the voice of the shot's character, the narrator, then the Voice default in Settings, AI providers, Defaults. A shot whose character has no voice chosen says which voice was used instead.
- Settings, AI providers, Defaults: a line says what the Voice default does.
- Agents: the `elevenLabsVoiceId` setting of a character speaks only while the character has no voice locked by you; a locked voice always wins, and agents still cannot change it.

### Fixed

- A character locked to Edge, Azure, Gemini or another engine on the Voice page no longer has its shot voiceover sent to ElevenLabs with an empty voice.
- A character that only had an ElevenLabs voice id on its sheet now has that voice locked when the project opens, so the Voice page and Filming see it. Removing a voice on the Voice page also clears that id, so it does not come back.

## [3.2.227] - 2026-12-09

### Changed

- Dub a clip, **Tell the speakers apart on this computer**: when the offline transcription language is not English, the speaker tools start at a looser setting (0.7) and a note says the speaker model was made for English voices, because it split one person into several speakers on Gujarati. A filled-in speaker count still wins.
- Offline transcription: when a recording comes out as noise (Whisper small cannot read Gujarati speech), the error now says so instead of blaming the recording, and the model's note says the same.
- Script Generator: a shot whose line the narrator speaks now lists the narrator in its characters line. Importing a script package keeps the narrator voice-only (heard, never shown, no picture made).
- Settings, Models: image and video models of your own endpoints list the same assistant and automatic-choice entry points as the built-in ones. Nothing is chosen for you from an endpoint model, and no price is added.
- A test editor started with its own profile now keeps its voice models inside that profile and no longer reads or writes the voice-models folder on the D: drive.

## [3.2.226] - 2026-12-09

### Changed

- Faster start: each page now loads the first time you open it, so the editor's first screen no longer loads the code of every page. The first load shrank from about 12 MB to about 5.4 MB (3.5 MB to 1.6 MB compressed). A page you open for the first time shows a short "Opening page…" line. (APP-540)
- Script Generator, Research: a book or manuscript with no web page is accepted when you write its **edition and page**. "Run all" no longer waits on such a source, the research text marks it as an offline source and the checker does not ask for a link for it. A model asked for research can give a book's edition and page in place of a link. (APP-535)
- Script Generator, Research: in the "Search the web" card each result has **Add** and **I opened it** boxes and one **Add the ticked** button, so results are attached and ticked in one view. A result is never ticked as opened for you. (APP-536)
- Script Generator, Library: niches and structures for the cinematic genres **Horror, Thriller, Romance, Comedy, Action, Mystery, Music Video and Anime**, each with must and never rules, camera notes, a checklist and a default structure with beats. A Library you already have gets them once; items you made are not replaced. A run with the Horror niche gets its camera notes in the shot prompts. (APP-537)
- Script Generator, Script: a warning lists the capitalised or Devanagari terms in the narration that the bible's glossary does not define, with their scenes. (APP-538)
- Script Generator, Shots: a shot that mentions a glossary term with an on-screen look shows that look as a hint, with a button to add it to the shot's action. The glossary is still not sent to picture prompts on its own. (APP-539)
- Export: interchange files (FCPXML, EDL, OpenTimelineIO, Nuke, Natron, the VFX and color manifests) are now saved in the project folder under exports/interchange, and the finished job shows the full path. With no project folder they are saved with Save as, as before. The color manifest note is now in English. A new test reads the generated OpenTimelineIO file and checks every clip range against the timeline. (APP-525, APP-526, APP-527; audit E-009)
- Settings, Agents: a new Permissions and folders section. Each running agent session shows whether it asks first or allows without asking, and you can switch it (Allow asks you to confirm and lasts only until the agent stops). Agents may only work inside an approved folder: the open project, the editor's own agent workspace, or a folder you add with Add folder; any other folder is refused with the reason. Every permission answer, policy change and refused folder is written to an activity log you can read there and export. (APP-528, APP-529; audit F-010)
- Agents (Claude Code, Codex, Gemini CLI) now start in the open project folder instead of your home folder, or in the editor's agent workspace when no project is open. (APP-529)
- Create Images and Create Videos: **Upscale to 8K** under a finished picture and **Upscale to 4K** under a finished clip open the Upscale page with that file and the size already set. Clips stop at 4K because the video upscalers there do. (APP-511)
- Project Hub: "Tips for ..." under the Format choice now also names a colour grade to start from on the Color page and the image and video engines that suit the format. They are suggestions only; nothing is switched for you. (APP-521)

### Added

- Library: an **Upload files** button in the toolbar adds your own pictures, video and audio to the project (the same import as the Media Bin). It is hidden on the Stock and Asset packs views. Checked in the dev server in the browser pane with an image, a WAV and a WebM; the packaged app is checked in 3.2.226. (APP-516)

- Video: a **Camera: shot type, lens, movement** box under the prompt. Pick a shot type, a lens and a camera movement (and a second movement that follows); the page adds the same camera words the Filming step of a project writes, and the **Prompt for ...** box under the prompt shows them. The choice is remembered. (APP-533)
- Nodes: a **Camera** node (under Inputs). Put it between a Prompt and a Model, Video or LLM node to add a shot type, a lens and a camera movement to the prompt, with the same words as the Video page and the Filming step. (APP-534)
- Director and Coverage review: the 10 camera rules now have an id each, and 8 of them are checked on the shot data (180-degree line, screen direction, opposite moves, at most two movements, one lens, a reveal that settles, a move that matches the preset, no cut inside a shot). The notes appear as warnings, with the rule id, in the review box before **Apply validated plan**, in the Coverage review, in the result of an agent that writes a scene, and in the Script Generator's shot check. They never block. The two rules that depend on the story or the genre say so. The older Director prompt now carries the rules too. (APP-531)
- The review of rendered frames (continuity check and visual continuity review) now names the rule of each finding with the same id the storyboard checks use for it (jump-cut, screen-direction, eyeline, axis-180, prop-continuity). (APP-532)
- Shot types: the 34 shot-type ids are now described by a table of size, angle, framing, movement and focus (`shotTypeAxes`). Saved projects are unchanged. The Director's coverage review and the camera notes read that table instead of their own lists. A Dirty Single now counts as a close shot in the coverage review, and a shot-type id now outranks words in the angle or prompt when the size is read. (APP-530)
- Three new production formats in the Project hub: Architecture walkthrough, Travel and Devotional / Wellness. Each sets the look, colour and shot length and gives the Director two rules, and the Script Generator accepts them (audit C-014, APP-515).

## [3.2.225] - 2026-12-08

### Added


### Changed


- Script Generator: an optional `videoResolution` for the project (3_Production_Bible.md, Project basics) and for each shot (5_Shots.md), with the AI shot prompt, the checker and the importer. A value that is not 480p, 720p, 1080p, 1440p or 2160p is said and left out. (APP-512)
- Upscale: **Bria Video (up to 8K)**, a video model that makes a clip 2x or 4x larger up to 8K (7680 x 4320). **Upscale to 8K** under a finished clip now opens the Upscale page with it chosen; before, clips could only go to 4K. It costs about $0.05 per second of output and has not been run with a real key. (APP-514)
- Video: one **Resolution** choice (480p to 2160p) for every engine that lets you pick a size, in place of the separate boxes for LTX, P-Video and Seedance. An engine that cannot make the size you pick uses the nearest one it can and says so. Before you pick, each engine keeps its own default size. Engines with a fixed size say so. (APP-506)
- Video: Veo 3.1 and Veo 3.1 Fast (Replicate), Veo 3.1 Lite on VEO Studio, and the VEO Studio API Engine can make 1080p as well as 720p, chosen for each clip. Veo keeps 720p until you pick. (APP-507, APP-508)
- Project work, Filming: a project **Resolution** and a **Video Resolution** for each shot (the shot's wins). The Project Hub now sends the size for every engine that takes one, in place of fixed 720p or 1080p, and for the FAL catalog models and VEO Studio. Until you pick, each engine keeps its own default. Both choices are saved in the project. The separate LTX and P-Video size boxes are replaced by this one. (APP-509)
- Nodes: a Model node for Gemini 3 Pro, Nano Banana 2 (fast), Nano Banana Pro or Seedream has a **Picture size** (1K, 2K, 4K), in place of a fixed size. Left on the model default, a saved graph makes the same pictures as before. The Project Hub poster path for Nano Banana Pro follows the page's size instead of always 1K. Create Images says plainly that Imagen sets its own size. (APP-510)
- Create Images and Create Videos: **Upscale to 8K** under a finished picture or clip opens the Upscale page with that file and the size already set; for a clip it also chooses the Bria Video model, the one that reaches 8K. (APP-510, APP-514)

### Changed


### Fixed

- Project work, Filming: Veo is filmed 9:16 when the project or the shot is tall; before, it was always 16:9. (APP-513)
- Video: Seedance 2.0, Grok Imagine, Wan 2.7, Happy Horse, FLUX.3 video, PixVerse C1, Aurora and the FAL catalog models (Kling 3.0, MiniMax H3, PixVerse 6, LTX 2.5 Pro, Wan 3.0) no longer ignore the size: they send the one you choose. (APP-506)

## [3.2.224] - 2026-12-08

### Fixed

- Settings, AI providers: "Fetch models" for Anthropic Claude no longer ends in "HTTP 400: anthropic-version: header is required". The request now carries Anthropic's own key and version headers and asks for the whole list instead of the first 20 models. Other providers are unchanged.

## [3.2.223] - 2026-12-08

### Changed

- The editor page now lets frames show only the World Labs viewer (before, any https page). The in-app world viewer checks the address first and, for any other host, points you to Open Viewer (New Tab). Pictures and clips from the web are unchanged, because the providers' file hosts and your own custom endpoints cannot be listed in advance (audit F-015, APP-504).

## [3.2.222] - 2026-12-08

### Added

- Filming: a vision model can judge a filmed clip by its own frames, next to the shot's reference pictures. Choose it with "Review model" under "Continuity & context memory" (saved for the project, with "Use as default for all projects"). The list has Gemini, OpenAI, Claude, Kimi and DeepSeek models that take pictures. A clip saved in the project folder is reviewed once and an unchanged clip is reused; if the chosen model cannot be reached, the still picture is checked as before. Each review is a paid call, and Gemini embeddings stay the default. None of these models has been run with a real key yet.

- Filming: "Ranking model" picks which model chooses the references that go into a shot (Gemini, OpenAI, Claude, DeepSeek, Kimi, GLM and Qwen models). It scores each reference for the shot with a reason and a confidence; your approval and priority settings add to the score; a large library is narrowed first by Gemini embeddings when a Gemini key is set; and if the model cannot answer, references are matched by name and a note says so. "Ranking weights" under it sets the weights, the lowest score kept, how many references one shot gets and the size above which the library is narrowed. The batch dialog says it is one paid call for each shot. None of these models has been run with a real key yet.

### Fixed

- A VEO Studio video endpoint saved as "Custom JSON" now offers the clip lengths the service takes: Omni 10 makes 10 second clips only (before, the page offered 4, 6 and 8 and the service refused every one). Endpoints on other hosts keep the lengths of their own mapping.

### Changed

- Collaboration in a packaged build: if the app is built with a Supabase project or a Hocuspocus server (VITE_SUPABASE_URL, VITE_HOCUSPOCUS_URL), the editor page's security policy now allows calls to exactly those hosts and nothing else. Before, it only allowed this computer, so the connection was blocked. Builds made without those values are unchanged.

- Every other place that starts ffmpeg on a clip (analysis frames and scene cuts, audio stats, the clip check before export, effect baking, finishing, stabilize, strip audio, stickman and studio renders, reel voice, mixdown, mastering and remaster) now reads its input files through local routes only, like the export already did. A media file or playlist that names a web address inside itself can no longer make the app reach out (audit F-016, APP-503).

## [3.2.221] - 2026-12-08

### Fixed

- The changelog lists 3.2.220 as the newest release again: after a merge its section had been placed under 3.2.219, which broke the version sync test in CI. No app code changed since 3.2.220.

## [3.2.220] - 2026-12-08

### Changed

- VEO Studio online (Settings, AI providers): an OpenAI-compatible endpoint on its address now keeps its options: video quality (1080p on Veo 3.1 Lite), auto rewrite, image thinking (Nano Banana 2.1), and voice type, speed and instructions. Veo 3.1 Lite and Omni 10 modes are sent with each video. A queued job cancelled in the app is cancelled on VEO Studio too, and the Test button checks the account and, for voices, the voice list. Listing and deleting finished jobs exist as calls but have no button yet.
- Custom endpoints (Settings, AI providers): each request for an image, clip or voice now writes one line to the Activity drawer (Recent messages) saying what it carried: the model, the video mode, whether a start frame was sent (NO when a custom JSON card has no place for a picture), the end frame, the reference count and the prompt length. Built and unit-tested; not yet seen in the app.

## [3.2.219] - 2026-12-08

### Added

- Avatar: your own video endpoint (Settings, AI providers, custom JSON) can now make avatar clips. Put `{{audioBase64}}` (and `{{audioMimeType}}`) in its request body next to `{{imageBase64}}` and the endpoint is offered on the Avatar page, which sends the avatar picture and the voice track. Other pages do not list such an endpoint, because they have no voice track to send. Unit-tested, not run against a real avatar service.

### Changed

- Safety: the NotebookLM server is started from a fixed version (0.1.15) instead of whatever was newest; the export tells ffmpeg to read your project's files through local routes only, so a file that names a web address inside itself cannot make the export reach out; a plugin that lists a SHA-256 for a LUT has the file checked before it is used, and the Plugins page shows the first digits of any listed hash; tests keep the editor page's content security policy as strict as it is today.
- Text models: a hosted text model (OpenAI, Anthropic, OpenRouter, DeepSeek and the others) says **not tried yet** next to its name in the pickers until it has been run with a real key. Its id is still the provider's name from the time of writing; Fetch models on the Models page asks the provider for the real list.
- The Team page now lives in its own file; it looks and works the same. A new test fails when a page is in the sidebar but missing from Pro mode, or when a mode lists a page the sidebar does not have.
- The editor window states its sandbox setting outright (it was already on); a test keeps it that way.
- Project hub: the last models whose id differed from Make Image / Make Video now share it: Flux 1.1 Pro, Gemini Omni Flash, Veo 3.1, Veo 3.1 Fast, LTX 2.3 Fast, Grok Imagine Video and Seedance 2.5 (text and image). The hub's "Veo 3.1 HQ (Replicate)" is called "Veo 3.1 (Replicate)", as on Make Video. A hub model choice saved under one of the old ids goes back to the default once (APP-457).
- Images and Video (Make Image, Make Video): the "Estimated cost" now has a price for the models added from the Project hub (Nano Banana 2.1, Grok Imagine (FAL), Qwen 2511, Qwen Multi-Angle, Kling 3.0 Standard and 4K, MiniMax H3, Hailuo 2.3, PixVerse 6, LTX 2.5 Pro, Wan 3.0 Prime); MiniMax H3 Reference still shows none, because fal.ai's pages disagree on its price. The prices are approximate (APP-460).
- Your own voice endpoint (Settings, AI providers) can now be used for narration: Reel Maker, Explainer Videos and Promo Templates have a **Voice source** list (free Edge voices or your endpoint), the Avatar page lists it among its voice models, the Sound page offers **Your voice endpoint**, and Settings, Defaults can make it the default voice. Explainer Videos now lists a picture or clip endpoint you add without restarting. Avatar video models still cannot use your own endpoint, because they need an audio track (APP-463).
- Project hub: the 22 models that only Make Image and Make Video had are now in the hub pickers too, with the same ids and labels: Runway Gen-4 Turbo, FLUX.3 Klein and Klein Edit, WAN 2.7 Pro Edit, Nano Banana 2 Edit, Qwen Image 2.1 Edit, GPT Image 2.5 Flare and Sunburst with their Edit versions, Z-Image Turbo Img2Img, Happy Horse 1.0 (text and image), FLUX.3 Video (text and image), Kling 2.6 and the five MachGen video models. The edit models and Z-Image Turbo Img2Img need a base or reference picture. The outfit and angle model lists use the GPT Image 2.5 Edit versions. Only the local models (ComfyUI, Wan 2.2 5B, LTX-2.5) stay on Make Image / Make Video, and Midjourney and Higgsfield stay in the hub (APP-458).

## [3.2.218] - 2026-12-07

### Added

- Settings → **Publishing accounts** (new tab): sign in to YouTube, TikTok, Instagram, Facebook Pages, Threads, X, Pinterest, LinkedIn, Vimeo and Dailymotion with your own developer app, or to Telegram with a bot token. The sign-in opens in your browser and comes back to this computer; tokens and secrets are kept encrypted by the operating system and are never shown on screen. Not checked against any real platform account yet (APP-541).
- Publishing: the Publishing step has a **Platforms and schedule** panel. Tick the platforms a film goes to (16 are listed, from YouTube to Rumble), set a time for each, and choose the finished video. Each platform shows a checklist and any length, size, shape or caption limit it breaks. **Export package** writes a folder per platform into the project (Export/…) with the caption, tags, a readme and the video; **Mark uploaded** records an upload you did by hand. Nothing is posted from the app (APP-467).
- **Distribution** sidebar page: every chosen platform of your recent projects in one list, with its time, its state (not ready, ready to export, exported, uploaded, overdue) and a flag when two projects share a platform and a minute. Read only; open a project to change it (APP-467).

### Changed

- Offline transcription: choosing Gujarati with Whisper small or turbo now says plainly that they cannot read Gujarati speech (a real-file check showed wrong words and one word repeated to the limit), and points to another provider.
- Colour on pages: the small capital section labels on many pages (such as Visual style and Shot type) now take the colour of the page too.
- Colours: warnings, errors and success marks in several pages (Reel Maker, Explainer, Promo, Project hub and others) now use the theme's status colours instead of fixed ones, so they read well in both light and dark.
- Earlier versions: a new name box and **Keep this version** keep a named copy of the project as last saved. Copies you keep by name are not thrown away with the automatic ones.
- Activity: **Recent messages** lists what the editor said (the last 200 notices) after the pop-ups have faded, with a Clear button.
- Video (Make Video): MiniMax H3 Reference is now on the page (it uses the storyboard reference pictures). Wan 3.0 is one model, Wan 3.0 (FAL), as in the Project hub, instead of separate text-to-video and image-to-video entries: it is text-to-video without a start frame and image-to-video with one. A saved choice of the old two entries goes back to the default (APP-458).
- Video (Make Video): seven models that only the Project hub had are now on the page too: Kling 3.0 Standard, Kling 3.0 4K, MiniMax H3, MiniMax Hailuo 2.3, PixVerse 6, LTX 2.5 Pro and Wan 3.0 Prime. The hub's Kling 2.6 Turbo Pro is the same model as Make Video's Kling 2.5 Turbo and now carries that name in both (APP-458).
- Images (Make Image): five models that only the Project hub had are now on the page too: Nano Banana 2.1, Nano Banana 2.1 (FAL), Grok Imagine (FAL), Qwen 2511 and Qwen Multi-Angle. Qwen 2511 and Qwen Multi-Angle edit a reference picture, so they need one (APP-458).
- Project hub and Make Video: six more FAL video models (Seedance 2.0, Seedance 2.0 Omni, Seedance 2.5 Omni, WAN 2.7 text-to-video and image-to-video, PixVerse C1 Reference) now have the same id in both. Qwen: Make Image's Qwen Image 2512 and the hub's Qwen 2512 are one model; the hub's Qwen 2511 edit model has its own id (APP-457, APP-458).
- Settings: the list of Settings sections (AI providers, On this computer, Agents and so on) now sits in the sidebar panel beside the rail, like the page list of the other groups, so there is one sidebar and not two. The Settings button shows as the current page, and choosing a group in the rail closes Settings.
- Colour on pages (Vivid look): each page takes the colour of its kind of work (pictures pink, video and editing blue, voice teal, sound amber, export green, script violet). It colours the page title in the header, the section titles and large headings, and the main button. The rest of the page stays neutral.
- Project hub: sixteen models now use the same id as on Make Image and Make Video (for example WAN 2.7 Image Pro, FLUX.2 Klein, GPT Image 1.5, Seedream 5.0 Pro Edit, Krea 3 Edit, Seedance 1.5 Pro, Kling 2.6 Motion Control, LTX 2 Fast and LTX Audio to Video). Node Space models use the same ids too (Gemini 3 Pro, Grok Imagine (FAL), Qwen Image Max (FAL), Runway Gen-4 Turbo, Kling 2.6). GPT Image 2 and GPT Image 2 Edit now have the same ids in the hub as on Make Image (before, `gpt-image-2-fal` was one model on the page and another in the hub), and Nano Banana 2 has one id everywhere and is called Nano Banana 2 (fast) in the hub and in Node Space. A hub model choice, or a Node Space node, saved under one of the old ids goes back to the default or shows as an unknown model once (APP-457).
- Script Generator: the speaker of a shot is now written as `voiceCharacterName`, the character's name exactly as the bible writes it, as the generator folder has done since 2026-12-06 (GEN-048). The importer reads the name, and still reads a package written with the older `voiceCharacterId` line. The built-in checker follows the generator's checker: an unknown name is an error, and a `voiceCharacterId` line is an error (GEN-048).
- Edit: a new **Follow a point** (Inspector, Transform) makes a title or picture move with a spot in the video under it, by making position keyframes.
- Filming: a new **Stabilize this clip** button makes a steadier copy of a filmed clip and adds it as a new version; the original is kept. The Node Studio nodes that only showed a preview (Tracker, Stabilize, Match Move, AI Inpaint) now say so.
- Storyboard: a new **Play animatic** button plays the pictures in shot order, each for the time of its narration (or the format's typical shot length), so you can judge the pace before making any clips.
- Script Generator: narration length is worked out with a pace for Spanish, French, German, Portuguese, Bengali, Indonesian, Turkish, Russian, Italian, Arabic and Urdu as well (English and Hindi are unchanged).
- Filming: when the world's genre gives no camera-feel suggestion, the project's Creative DNA camera behaviour (locked, gliding, handheld, aggressive) suggests a stability and pace. Press Apply to use it.
- Agents: before an agent deletes shots or a reference, the app keeps a copy of the saved project that you can bring back with Restore Earlier Version.
- Microdrama: the audio specs button now says it adds notes to the Production Guidelines; it does not change the export.
- Export: half-made temporary files left by an export that was killed are cleaned up before the next export.
- Script import: a running page header that a scanned PDF reads a little differently on every page is now recognised and dropped from the imported text, instead of appearing in the middle of sentences.
- Models: the two provider entries Robbyant and Experimental Labs, which were listed as planned but never wired, are removed from the list.
- Settings → AI providers → Defaults: the Image model and Video model lists now show every model of the chosen provider that Make Image and Make Video can run, the same models the Models tab lists (for fal.ai 26 image and 19 video models instead of 3 each), and the Models tab's Make default works for all of them (APP-441).
- Settings → AI providers → Defaults: MachGen can now be the starting provider for images and video (FLUX.2 dev and MiniMax H3 Turbo are its presets; every MachGen model of Make Image and Make Video can be picked) (APP-442).

## [3.2.217] - 2026-12-06

### Changed

- Local AI no longer has a page of its own. The Local AI entry in the sidebar, the Activity drawer and agent tools that open it all land on Settings → On this computer (APP-436).
- Color: a new **Export .cube** button saves the selected clip's colour grade as a LUT file. Nodes with a window, qualifier, blur or sizing are saved without that part, and the app tells you.
- Director: every production format now has at least two shot rules (feature, short, documentary, social, podcast and corporate were missing).
- Offline cut detection: a long pause right after a two-word filler such as "you know" is now cut too when long pauses are being removed.
- The diagnostics log starts a new file when it grows past 5 MB (the old one is kept as diagnostics.log.1).
- NOTICE lists FFmpeg and OpenFX.
- Bulk queue: the "Run rows?" question now shows a rough cost in US dollars from the app's price list, with the count of rows it cannot price.
- Script Generator: the starter music styles now say which niches they suit, so a new library suggests music for Sanatan, Ayurveda, crime, tech and food films. A library made before this keeps its own settings; tag its styles by hand.
- Project hub: a batch's start line and dialog now show a rough cost in US dollars from the app's own price list when you have not saved a price for that model. A price you save still wins. The estimate is a guide only.
- Project hub: the production format hint now says how long a typical shot is for that format (for example 3 s for a social video, 8 s for a documentary).

## [3.2.216] - 2026-12-06

### Changed

- Settings → AI providers is split into four tabs: Connect (keys), Custom endpoints, Defaults and Models, so the page is no longer one long scroll. Nothing you typed is lost when you switch tabs, and one Save button still saves everything (APP-428).
- Settings → AI providers now opens on an Overview: one tile per task (images, video, voice, music, subtitles, text) says whether it can run, a "Needs attention" list says what to fix, and a search box finds any provider, model or endpoint (APP-430).
- Local AI is now in Settings, under On this computer (Text models, Image & video models, Draw Things). The Local AI entry in the sidebar and the Activity drawer open it there (APP-429).
- Local agents and Claude & Codex are one Agents page in Settings with two tabs: Run inside the editor, and Control from outside. Messages that said "Settings → Local agents" or "Settings → Claude & Codex" now say "Settings → Agents" (APP-429).

## [3.2.215] - 2026-12-06

### Fixed

- Small buttons on the dense editing pages are now at least 22 pixels tall and wide: timecodes, bin filters, timeline track toggles, the Export and Import switches, the voice section headers, assistant buttons, the Upscale switch, text links and the Color page buttons (APP-418).

## [3.2.214] - 2026-12-06

### Fixed

- The Color page no longer scrolls sideways in a narrow window; its palette and tab strips scroll by themselves (APP-418).
- Make Video no longer asks for API keys when your own endpoint's key is saved (APP-421).
- The development editor keeps waiting for a slow dev server (APP-423).
- The worker that reads project files is included in builds (APP-424).
- Agents can add pictures from a local file path in the development editor (APP-425).
- While the editor is still starting, agent calls say so instead of "Unknown tool" (APP-420).
- The controls under the Timeline's monitors wrap onto a second line in a narrow panel instead of scrolling out of view.
- The playback buttons under the monitors no longer overlap the timecode in a narrow window.
- An agent's paid request no longer hangs on the approval box or runs later; it is answered at once and must be asked again (APP-422).
- Paid voice tools used by an agent now need your approval in the editor and count against the spending limit (APP-426).
- Insert and Overwrite no longer say no video track is free when an audio track is active (APP-414).
- Offline transcription can find a repeated sentence it had skipped, and writes Gujarati in Gujarati letters (APP-139).
- Test key no longer shows the result of an old key after you edit it (APP-278).

### Added

- VEO Studio online models take pictures: up to 5 reference pictures on Make Image; a start frame, an end frame (Veo 3.1 Lite) or element references on Make Video; a start frame in the Bulk queue. A reference picture and a start frame were checked with a real key; the end frame, element references and the Bulk queue were not (APP-417).
- Your custom endpoints can be chosen in Project Hub and Node Space, and OpenAI-style image and video endpoints can take a picture (APP-399).
- Agents can list your custom endpoints (never their keys) and choose a saved voice endpoint (APP-416).
- PDF import reads two-column pages in order, moves footnotes to a last chapter and cleans speckled scans before reading them (APP-141).

## [3.2.213] - 2026-12-06

### Changed

- The editing pages (Timeline, Cut, Color, Composite, Export, Upscale, Set Design, Photo, Sound and the media page) take their greys from the chosen style. Classic keeps their own colours.
- In the Vivid style the Create pages draw their panels as rounded cards.
- Fewer buttons look like the main action: template, model and rough-cut buttons are now secondary.
- Small controls on Timeline, Sound, Set Design, Color and Promo Templates have larger click areas.

### Fixed

- Export no longer scrolls sideways in a window 1024 wide.
- Low-contrast text on Script Generator status lines, Sound, Photo, Set Design, Microdrama and Design.
- The program monitor's timecode is no longer cut off.

## [3.2.212] - 2026-12-05

### Added

- A custom endpoint saved as OpenAI-compatible on VEO Studio’s online address (api.veostudio.net) now gets VEO Studio’s own image, video and voice requests and offers only the models of its type. Text prompt only; not yet run with a real key (APP-415).

### Fixed

- The Fast (browser) export records your original video where the computer can play it, and warns when it can only record the preview copy (APP-411).
- Running a SAM Audio or Mirelo request again while fal is still working on it fetches the result without asking or counting against your spending limit a second time (APP-412).

## [3.2.211] - 2026-12-05

### Added

- Vivid cards, the new default look (Classic stays available on the Design system page): an icon rail with a page panel, rounded cards with soft shadows, one colour per kind of work, and a Home page with today's jobs on a clock, what is waiting for you, project progress and the week's output.
- Finished jobs are kept for 30 days on this computer, for those charts.
- A Help group in the sidebar with Guide, Changelog (every release, with search and filters), MCP (connect an agent and see every tool it gets) and Design system (Pro mode).
- Five new visual styles (Studio dark, Clean light-first, Cinematic warm, Bold colour blocks, Playful) that can be tried on the whole app from the Design system page.
- A guide for every sidebar page, in the Guide under "Pages".
- Checks that fail the build when a page has no guide, the changelog and version differ, new hard-coded colours appear or a shared button is defined twice.

### Changed

- Each shared button style is defined once. Secondary buttons in the light theme no longer have a beige fill.
- Faint text in the light theme is darker.

### Fixed

- The Guide page scrolls.
- The About dialog shows the real version and links to the releases page.
- The Voice page no longer cuts off its right column in a window narrower than 1280.
- Form controls that had no name for screen readers now have one.
- Importing a MOV, MKV or very large video now makes a smaller preview copy that plays in the editor; export and the saved project keep using your original file (APP-391).
- Retrying SAM Audio or Mirelo on a file from your computer picks up the job already running instead of paying for a second one (APP-393).
- The agent review draft has sound and effects; export keeps the computer awake, stops early when the drive is too full, and checks the finished file; an imported shot plan names preset names the editor does not know (APP-394).

### Removed

- The old Design System popup; the Design system page replaces it.

## [3.2.210] - 2026-12-05

### Settings

- Settings opens as a page in the main area (the first-run key prompt stays a popup); the AI providers tab groups the defaults and spaces the key cards (APP-396).
- The Save button on the Settings page is no longer under the floating AI Tools button.

## [3.2.209] - 2026-12-05

### Windows follow-ups (2026-12-05)

- Paid jobs that are still running are not sent again; a spending limit holds when several agent calls wait on one approval (APP-371, 373, 375, 376).
- Director apply keeps the shot identity; the export vignette follows its strength; project-file channels refuse credential folders (APP-372, 374, 377).
- Node Space: models stored as ids, and nodes can be linked to storyboard shots (APP-384, 385).
- Sound browser: Mirelo SFX and SAM Audio screens (not yet run against fal). Photo: documents stay open, clone options, magic wand and selection tools (APP-386 to 389).
- macOS microphone permission; release builds refuse keys in `VITE_` variables (APP-380, 382).
- The program preview reads custom `.cube` LUTs in the right order and draws the chroma key, matching the export (APP-369, APP-370).
- The project history keeps a copy before an import or agent edit even when another copy was just made (APP-367).
- Managed keys: the page no longer receives the real key, and switching the mode off while it runs asks in a native dialog (APP-363, APP-365).
- FCPXML export writes timelines with several tracks as lanes and leaves disabled clips out; no target application import was run (APP-366).
- Two tests that failed only on Windows now pass (APP-364).

Work from the 2026-12-04 audit and roadmap, Releases 1 to 7 and part of 8. How each part was checked (seen live, unit-tested or only type-checked) is in the tracker rows APP-294 to APP-351 and in audit-reports/2026-12-04-cinematic-studio-audit/84_FINAL_STATUS.md. First numbered as 3.2.209; no installer was built for it.

### Added

- Shot lists scroll smoothly at 5,000 shots: Storyboard and Filming draw only the tiles in view (APP-353). Long scripts are turned into shot lists in chunks (APP-358).
- Costume, prop, sound and cut-grammar libraries, and one source for shot-type, light, camera and lens prompt phrases (APP-355, APP-356). Shots link references by id, so a rename keeps the link (APP-357).
- Optional managed keys: the desktop app adds the provider key to requests so the page never holds it (APP-354; needs a keyring, not yet tried on a real machine).
- Agent tools for video prompts (`project_video_prompt_guide`, `project_set_video_prompts`), and SAM Audio and Mirelo SFX in the sound tools; both paid, unit-tested with fakes only (APP-359, APP-360).
- Frame-rate selector in the Pro program monitor; the dropped-frame badge is easier to read (APP-352).
- Cinematic library: composition (14) and weather (14) presets, a conflict check between choices (for example a fisheye lens on a close-up), and the Director now draws on the whole shot-type and lighting library. Shots can carry a composition, weather, focal length and f-stop that go into the storyboard picture prompt; agents get project_cinematic_vocabulary and project_check_shot_knowledge. No picker in the shot inspector yet (APP-323, APP-324).
- Export: EDL (CMX 3600 cut list), SRT and WebVTT subtitle files; FCPXML and OpenTimelineIO now export timelines with transitions, speed changes, effects or titles as plain cuts and list what was left out instead of refusing (APP-321).
- The HQ video export now draws chroma key, custom clip LUTs and opacity keyframes like the preview (APP-320).
- The Bulk queue and the batch checkpoints are kept in the project folder (bulk-queue.json, batch-checkpoints.json): one queue per project, up to 5,000 rows, and a batch can be resumed on another computer. The queue from the old global storage moves into the first project you open (APP-319).
- Storyboard and Filming offer 'Redo N out of date' to make new versions of only the pictures or clips that no longer match their shot (APP-318).
- Edit: press D (or use the clip menu) to disable a clip: it stays on the timeline but is not played, mixed or exported, so the track below shows through; agents can do the same with timeline_clip_enable (APP-315, from upstream).
- Agents can take screenshots of the editor (the window, pages, one element or a region) and list the elements on screen (APP-316, from upstream).
- Export: blend modes (screen, multiply, overlay, darken, lighten, colour dodge, soft light, difference) and halation and bloom are rendered in the FFmpeg export (APP-325); a loudness target in LUFS (APP-326); Premiere / Final Cut 7 XML (xmeml) (APP-330).
- Frame rates: 23.976, 29.97 and 59.94 with drop-frame timecode, chosen per project in the Edit program monitor; timecode, frame steps, EDL, FCPXML, xmeml and the export follow it (APP-327).
- Sound policy per film, scene and shot (automatic, narration only, dialogue only, no music, silent, model sound on); it decides whether the video model may make sound and adds a line about music (APP-328).
- Shots: eyeline, screen side and focus distance; a Shot look panel with composition, weather, eyeline, screen side, focal length, aperture and focus distance, with the conflict notes; the Script Generator writes and reads them (APP-322, 324, 337).
- Storyboard: Review coverage panel (scene coverage, camera direction notes, conflicting choices, continuity defects with an Intended mark) and an agent tool project_continuity_check (APP-338, 341).
- References: Approval (draft, approved, locked) and Priority on every reference card; a locked reference is not regenerated; ranking uses both (APP-343).
- The auto-refine loops of Storyboard and Filming now respect the spending limits (APP-342); a retry, a Cancel running button and keep-awake for the Bulk queue; provider failures are classified, and only the ones that may pass are retried (APP-331, 332, 336).
- Node Space: ports have types and a wrong connection is refused, a failed run can resume without redoing finished steps, graphs can be saved to and opened from a file (APP-333 to 335).
- Project menu > Media Health: unused files, missing files and copies of the same file; cleanup moves files to the project's .trash and can be undone; relink finds missing files in another folder (APP-346).
- Program monitor: dropped-frame badge while playing (from upstream, APP-351).
- Scale: measured 100 to 5,000 shots (qa-reports/scale); shot tiles skip off-screen work and the Bulk queue table renders only visible rows (APP-344, 345, 347).
- A custom video server's auth value, custom endpoint keys and the Unsplash key move to the encrypted key store; Save As keeps keys this build does not know; shot links follow a shot when shots are renumbered (APP-348 to 350).
- Electron 45.6.1; the public-release check passes by path allow-list; `npm audit` shows no high or critical advisory (APP-304, 305).
- Each shot has a stable id, and the Storyboard shows 'Out of date' on a shot whose picture or clip no longer matches its prompt, camera, cast, place or motion; an agent tool lists those shots (APP-313, APP-314).
- Spending limits (paid items per run and per session) on the Bulk queue page, enforced in batch runs, the bulk queue, agent paid tools and the fal queue; the first paid agent tool call per session now asks you in the editor (APP-306, APP-308).
- A fal video job that was submitted is remembered, so a retry or a restart polls it instead of submitting and paying again (APP-307).
- Project menu > Restore Earlier Version, and a copy of the project kept before a package import and before an agent's timeline edits (APP-296).
- Project files now carry a checked format version. A project saved by a newer editor opens read-only with a banner and "Save a copy", and keys this editor does not know are written back unchanged (APP-295).
- A rolling history of `project.json` (`.history` folder: the previous version, at most one per 10 minutes, newest 10 kept) next to the single backup. The restore screen is not built yet (APP-296).
- A page error boundary: when one page fails to draw, a panel offers Try again, Save project now and Go to Dashboard, and the sidebar and header keep working (APP-294).
- ComfyUI starts only from a command line you allowed in a native dialog; a changed program, argument or folder asks again (APP-300).
- A pull-request workflow (typecheck, tests, tracker check). It cannot run until the GitHub Actions account issue is fixed (APP-302).

### Changed

- API keys and cloud sign-in tokens are encrypted with the operating system's credential store and no longer sit in plain text in the page's storage. On a Linux session without a keyring nothing changes (APP-298).
- An error or promise rejection that nobody caught no longer replaces the whole app with a stack trace after start-up; it shows a notice (APP-294).
- Renaming a character, location or prop updates the shots that use it once typing pauses; renaming onto an existing name is refused with a notice (APP-297).
- Reading a file for the editor refuses places that hold secrets (ssh keys, cloud credentials, browser profiles, system folders, the editor's own data), and "Open folder" only opens folders (APP-299).
- Updated cross-spawn, ws and tar to fix security advisories (the critical one included). The Electron upgrade is not part of this (APP-305).

### Fixed

- A clip with opacity 0 was exported at full opacity; it is now transparent (APP-320).
- The Director's Apply button now sets the shot's movement dropdown, like the agent tools do (APP-310); Auto model choice on the Video page finds its models (APP-311); written shots stay with their scene when scenes are moved, added or removed (APP-312).
- After a restart the bulk queue no longer runs a row again by itself when it was running at the time: it shows that the provider may have charged, and runs again on Retry (APP-309).
- Opening or closing another project from a read-only (newer-format) project no longer tries to save it first.
- The export filename cleaner now strips Windows-style separators on every system (APP-303).

### Removed

- Nothing recorded yet.

## [3.2.208] - 2026-12-04

Script Generator: Run all after a run on the Claude Code route. Tag `v3.2.208`.

### Fixed

- **Run all no longer stops at spoken lines that open with a label and a colon (APP-292).** The History niche asks for labels such as "Established fact", and a model wrote lines like "Established fact: it grew over time.", which the checker reads as a speaker label (8 shots in one run), so Run all stopped at the shots. The chapter prompt now says to say such a label as words, and Fix, Fix all and Run all repair the message: the colon becomes a full stop ("Established fact. It grew over time."); a label that is a character's name is dropped.

### Checked and not checked

- Checked: 4 new tests (the full suite and the typecheck); live in a source build with the real Claude Code route: a saved run with 8 labelled lines was repaired by Run all and finished steps 1 to 6 with 0 errors in step 5.
- Not checked: the new prompt line on a fresh run, Hindi lines with a label, the Gemini route.

## [3.2.207] - 2026-12-04

Run all and step 5 of the Script Generator, after a fresh run on a real model (the Codex CLI, a 600 s and a 120 s film). Tag `v3.2.207`.

### Fixed

- **Run all no longer stops for a film told by the narrator alone (APP-289).** When the research shows no character and the model answers that there is none besides the narrator, the bible keeps a note ("no characters besides the narrator"), the Characters tab says so, and Run all goes on to the props. Before, it stopped with "The model's answer had nothing usable for this section" although you could approve the bible by hand. It still stops when the research lists a character, the film has no narrator, or characters are already written.
- **Run all repairs a refused approval before it stops (APP-291).** One shot prompt of 41 words (the limit is 40) stopped Run all at the shots. It now does what Fix all does for what the refusal names (a prompt over 40 words, a figure with no limit phrase, tags with spaces, a high rating on one weak source), up to two rounds, and stops with the refusal only when that does not help.
- **Step 5: repairs for what a real model leaves (APP-290).** Fix and Fix all now also repair, without asking a model: a title or chapter card whose spoken preview line cites no source (it cites the opened sources of its chapter's facts, or says "No factual claim"), narrated shots with a blank music and sound cue (they carry on the music of the shot before), source titles over 10 words, and glossary meanings over 25 words. Run all tidies these warnings once before it approves the check. A prop id cut for length no longer ends on a small word such as "ON-THE".

### Checked and not checked

- Checked: new tests for each change (the full suite and the typecheck); live in a source build with the real Codex CLI: a repair of a 45-word prompt by Run all (35 words back, run finished), the narrator-only answer through the app's own agent tools and on the page, and a 120 s film through Run all to the end with 0 errors and 2 warnings in step 5.
- Not checked: a Run all where the model itself answers that there are no characters, a repair that does not cure, the Fix buttons of step 5 by mouse, and the same on the Claude Code and Gemini routes.

## [3.2.206] - 2026-12-04

### Changed

- **Models, Providers: the label-only entries are gone.** "Qwen (maker label)", "Seedream (maker label)" and the like were left over from before each Project Hub and Node model was traced to the service that runs it; no model used them any more (APP-284).

### Fixed

- **A failed text call says why.** Through OpenRouter and similar gateways the answer "Provider returned error" hid the real reason (for example a free model rate-limited upstream) and was labelled a "Local model" error. The message now adds the reason the gateway gives and names the provider (APP-285).

### Checked and not checked

- Checked: both changes by unit tests. A real OpenRouter test key in an isolated Electron dev copy answered a free model and showed "User not found" for a wrong key; the same dev copy added a custom endpoint through the native allow-this-host dialog and a real text call through it worked. The Providers list without the label-only entries was not looked at in a running app, and the new rate-limit wording was only unit-tested.

## [3.2.205] - 2026-12-04

### Changed

- **Script Generator frame rules are read now (Library, Structures, Frame rules).** Two things you can set there reach the shots. (1) **"Shots one card takes"**: when the brief gives a card no seconds of its own, a title card, chapter banner or end card lasts that many shots of the usual length (one by default, as before), and the shot budget counts them the same way. The brief's own card seconds still win. (2) **The wording of a card**: if you change the text of "What is added" for the title card, the chapter banner or the end card, that text becomes the ACTION line of that kind of card in 5_Shots.md. While the wording is the generator's own, the files are exactly as before. The "Where" column stays a note: the structure decides where cards go. The page now says what is read (APP-252).

### Checked and not checked

- Checked: new tests (with the generator's own wording and one shot a card the files do not change; a changed wording becomes the ACTION of that card kind only; two shots a card doubles a card's seconds and the budget; the brief's own card seconds win), and the existing shot and script tests; the full test suite and the typecheck.
- Not checked live: the new behaviour in the real editor.

## [3.2.204] - 2026-12-04

Stickman videos: keep the figure steady across clips, and an export button that says what it is waiting for (APP-268, APP-286, APP-287). Unit-tested; see "Checked and not checked" for what was seen live.

### Added

- Keep the figure steady (VEO Studio). On the clips step of a stickman video, a tick box (on by default, saved with the work) makes the clips one at a time: each clip starts from the last picture of the clip before it, so the same plain stick figure carries from scene to scene. A clip whose picture cannot be taken starts from the words alone. Other video models run two at a time as before.

### Changed

- A clip that starts from a picture is told to keep only the stick figure from it: any vehicle, bag, building or pile of things in the picture goes away at once and the new scene plays on the plain white ground. In a real run the bus of one scene was still blurring past at the start of the next.

### Fixed

- Make the video (whiteboard and stickman) said "Making the video… 0%" for as long as the Save window was open. It now says "Choose where to save the video…" while the window is open, then the percentage.

### Checked and not checked

- Checked: the full test suite and the typecheck pass on this tree.
- Checked in the packaged 3.2.204 (the QA copy, your own profile, real text model): an 8-scene script in the tall 9:16 shape was planned (one action sentence per scene, no props named), the voice recorded, and the clips step showed '8 clips, 48 s of video: 8 requests to VEO Studio (Custom video)'; the tick box Keep the figure steady was on; with VEO Studio's API Engine off all 8 clips failed at once with the raw socket error and Try the failed ones again was offered.
- Not checked: a real VEO Studio run in this build (the API Engine was off and was not switched on), so the effect of the new 'keep only the figure' note on chained clips, a 9:16 video and an 8-scene chain are not seen; the new 'Choose where to save the video…' label while the Save window is open (a native window the test harness cannot see); the other video models.

## [3.2.203] - 2026-12-04

### Changed

- **A rejected or empty-balance key is named in the error.** When Google Gemini, Replicate, xAI, ElevenLabs or fal.ai answers 401, 402 or 403 (including Google's "API key not valid"), the error now ends with the provider and the key's last four characters, for example "Google Gemini key ending …-L8w was used. Settings → AI providers → Test key shows whether it is accepted and has credit." The key itself is never shown. Gemini errors are annotated in the shared client, so text and picture calls get it; the other four at their request error sites. Not covered: Gemini Imagen calls and the video routes of other providers (APP-279). Checked with unit tests and by the full suite; not yet seen with a real failing key.

## [3.2.202] - 2026-12-04

### Added

- **Script Generator step 4 (shots): a live seconds count, Redo shot, Redo all shots, and who is in frame.** A card above the chapters says "N s in M shots" with the narrated shots and the cards, and compares it with the length the brief asked for ("120 s over" or "30 s short"). Each narrated shot has a **Redo shot** button: the model writes only that shot again (the other shots of the chapter stay even if the model answers for them), and an answer with nothing usable changes nothing. **Redo all shots with AI** writes every chapter's shots again, one chapter at a time, after one confirmation; the chapters done before a failure are kept. Each shot also says who is in frame and who speaks it (APP-248).

- **Script Generator Library, Visual styles: a group dropdown, "Mine only" and a real "Offered by" column.** Under the search box the list of styles can be cut to one group and to the styles that are yours (made by you, or a built-in one you edited). On the Variation types page the "Offered by" column names the styles that offer each variation ("3 styles: Ink Wash, Oil Glow ..."), where it showed the variation's own id (APP-252).
- **The niche's music styles reach the shots.** The shot prompt now lists the music styles the Library suggests for the run's niche (up to four) as a starting point for each scene's music cue; nothing is added when none is suggested for the niche. It is used by Redo shot, Redo all, Draft the shots of a chapter and Run all (APP-252).

- **Script Generator step 2 (research): a "Search the web" card.** It searches with Brave Search (the key you add in Settings, API keys; without it the card says so) for the box's words, or for the research question or the topic when the box is empty. Each result shows its title, link and snippet with **Open** and **Add as source**. An added result becomes the next source (S1, S2 ...) with its link, a clean title, the snippet as the reason it is trusted and a type (official for a government or university site, reference otherwise); it is never ticked as opened, so you still open the link and tick it yourself. The same page is not added twice, however its link is written (APP-250).

- **The image page's style picker offers the Script Generator styles too (APP-246, second step).** "Select Cinematic Style" on the image page shows a **Script Generator** group after the app's own looks: every Library style that has a look line, with its sample picture or a soft lettered tile. A style picked there puts its look line into the picture prompt, like an app look; it has the same id as the copy the World page makes, so both pages mean the same style. The two lists are still not merged.

- **Step 2 asks for a source for each disputed point.** A line in "Disputed or uncertain" that names no source (an id such as S2, or a link) now gets a warning ("Disputed point 1 (...) does not name a source. Write the source id, such as S2, with each view."), and one that names an id that is not in the sources gets a warning too. They do not stop the approval. The research draft is now asked to write each disputed point with the id of its source (APP-250).

- **The project's own shot editor picks the music cue from the Library music styles.** On a shot card (Storyboard and Filming), above the "Music cue" box, a list of the Script Generator Library's music styles ("Write my own" keeps your text) fills the cue with the style's words; the box is still free to edit, and the list shows the style whose words the cue holds. Before, only the Script Generator wizard read the music styles (APP-252).

### Checked and not checked

- Checked live on 2026-12-04 in a packaged build of this code (isolated editor, its own profile, Claude Code as the model, on the run of the last round): step 4 showed "600 s in 75 shots ... That is the 600 s the brief asked for", 75 "Redo shot" buttons and a line "In frame: nobody. Voice: NARRATOR (V.O.)." under each shot; Redo shot on shot 2 took 22 seconds, changed shot 2 only (35 words, the other 74 prompts identical) and said "Wrote S02-01 again."; Redo all asked "Write every shot of every chapter again?" with Cancel and "Replace them all", and Cancel changed nothing; the Visual styles list had a Group dropdown (8 groups, "Animation" gave 21 styles) and "Mine only" (none in that group were mine); the Variation types "Offered by" column read "74 styles: 2D Storybook, 3D Family Animation (Pixar-like), Aerial Drone ..."; the image page's "Select Cinematic Style" listed 251 options with a "Script Generator" group, and picking "Tanjore Gold" from it showed in the Visual Style slot; the step 2 "Search the web" card showed "Searching the web needs a Brave Search key: add it in Settings, API keys." (no key saved here).

- Checked: new tests for Redo shot (one shot asked, one shot changed, a model answer for another shot ignored, a bad answer, an answer for another key and a card change nothing), the seconds total and the cast line; the full test suite and the typecheck.
- Not checked live: Redo all with the model (only its question was seen), and a picture made with the picked Library style.
- Also tested: the group and "Mine only" filter, "Offered by" and the music line of the shot prompt. Not checked live: whether a real shot answer uses the music line.
- Also tested (search): adding a result, a clean title and reason, no duplicates by link, a link that is not usable, the type of a link. Not checked live: the search itself (it needs a Brave Search key, which is not saved on this PC).
- Also tested (style picker): a Library style as a preset (its id, look line, avoid line, picture or placeholder), the Library order, a style with no look line left out. Not checked live: a picture made with a Library style.
- Also tested (disputed points): a point with an id, with a link, with none, with an unknown id, empty lines, and that it only warns. Not checked live: the warning on the real step 2 page.
- Music list in the shot editor: it reuses the tested cue functions of the wizard; not checked live in the packaged app.
- Not built (still APP-250): importing notes from the Research page of the project.
- Not built (still APP-248): the "Leave out" field of a shot, and an editor for the cast and voice of a shot (they are shown, not edited).

## [3.2.201] - 2026-12-04

### Added

- **One list of every model and provider (Settings, Models).** Every provider and model the editor knows is listed in one place with what each needs (a key, a local setup), whether its output was ever seen working, and a "Show in pickers" switch. A switched-off model is hidden from the model dropdowns of Settings, Make Image, Make Video, Avatar, World, Nodes and Project Hub; it is never deleted and a project that already uses it keeps working. A picker always keeps the model that is chosen now (plan 49, APP-280).
- **Connect hosted text providers with a key.** OpenAI, Anthropic Claude (through Anthropic's OpenAI-compatible endpoint), OpenRouter (Llama, Gemini, Claude, GPT, DeepSeek, Qwen, Kimi, GLM, Mistral, Grok and more with one key), DeepSeek, Kimi, GLM, Qwen, Mistral, Grok and MiniMax. "Fetch models" asks the provider which models your key can use and "Add selected" keeps them; "Use for text and planning" makes one the text model for scripts and planning. Keys stay on this computer and are never saved in a project. The model names that ship with the editor were written from the providers' documentation and have not been run with a real key.
- **Add your own endpoints.** Any server that speaks the OpenAI chat protocol: a gateway, a hosted provider or a server on your own network, each with its own name, address, key and model list. On the desktop, the first time you use a new internet host a dialog asks you to allow it; only HTTPS to public addresses is ever allowed, and the page cannot allow a host by itself.
- **Add or update a model.** When a provider releases a newer version, add it in Models: a text model works at once, and a fal video model is a copy of an older one with new endpoint paths (it needs a restart and appears in Project Hub filming and the Bulk queue). "Newer version…" hides the older model and moves your saved choices (default models, the text model, Image and Video choices) to the new one; Undo reverses it. New image, voice and music models still need code.
- **Deepgram Nova-3 as a subtitle transcription choice** (Settings, Subtitle transcription; needs a Deepgram key). Word times and speakers. Not run with a real key yet.
- **Whisper and Kokoro (on this computer) are listed** with the other models.

### Changed

- **Maker names in Project Hub and Nodes now point at the real service.** Seedream, Qwen, Seedance 1.5, Wan 2.2, Kling 2.5/2.6 and GPT Image 1.5 call Replicate models, Nano Banana is the Gemini image model, and each of the 26 Node model names calls the Gemini, Replicate or fal service; the Models list now says which key each needs instead of asking for a key that does not exist (APP-281).

### Not done

- Recraft, Luma, SkyReels, Decart, Topaz Labs, Bria AI, VEED, HeyGen, Mirelo AI and MAGI are listed as planned and cannot be used yet (APP-283). Robbyant and Experimental Labs are listed as planned; it is not clear which models are meant (APP-282). No provider was run with a real key for this release.

## [3.2.200] - 2026-12-04

### Added

- Settings: a "Test key" button under the Gemini, Replicate, ElevenLabs and xAI key fields. It tests the key as typed, so it can be checked before pressing Save, and says whether the provider accepts it, has no credit, rejects it or could not be reached. The result names the provider and the key's last four characters and never shows the key. For Gemini it also sends a one-word request to see an empty prepaid balance (APP-278). Checked in the browser pane with stubbed provider answers.

## [3.2.199] - 2026-12-03

### Changed

- No separate release notes were written. The changes of this build are listed in the releases around it.

## [3.2.198] - 2026-12-03

### Added

- Settings: an eye button on every API key field (Gemini, fal.ai, Replicate, ElevenLabs and the custom video / VEO Studio key) shows or hides the saved key, so a wrong or old key can be seen and replaced (APP-277). Checked in the browser pane with the dev server; the typed value is kept and the other fields stay hidden.

## [3.2.197] - 2026-12-03

### Added

- **Script Generator step 3 (the bible) shows how complete it is.** A "Completeness N of 8 done" card lists the eight parts (Basics, Moodboard, World, Look, Direction, Places, Characters, Props) with a mark each and what the unfinished ones lack; a click on a part opens its tab. It is only a guide: the Check card still decides whether the bible can be approved (APP-249).
- **Colour drift check.** When a character's consistency locks fix a colour ("red scarf") and the description, the reference prompt or the design notes name another colour for the same thing ("blue scarf"), the Check card shows a warning that names both. It does not stop the approval; "gold" and "golden", "gray" and "grey", "scarlet" and "red" count as the same colour.
- **Draft one character again.** Each character (not the narrator) has a "Draft this character again" button. The model writes only that character, keeping its name and code and its ElevenLabs fields; every other character and the narrator stay exactly as they are, and an answer with nothing usable changes nothing.
- **Script Generator Library: Duplicate for styles and extras.** A style or an extra can be copied ("Name copy", then "Name copy 2"), as structures, niches and music already could. The copy is yours (not the built-in one) and keeps the text, the pictures of a style and the sections of an extra.
- **Library, Shot presets: a "Used in runs" column.** Each preset id shows the runs whose shots hold it and how many shots, for example "04 Juno (3 shots), Kites (1 shot)", or "no run".
- **Script Generator: "Run all" now works.** On the New run form the choice "Run all (stops at the research sources for you to tick)" is no longer greyed out, and a run set to it (or switched to it in the brief's Approval field) shows a **Run all the steps** button under the step tabs. The app's own model then goes through the steps one after another: it drafts each step that is empty (the brief, the research, the four parts of the bible, the chapter plan, each chapter, the shots of each chapter, the YouTube extra and the extras the brief asks for) and approves each step that is ready, with the same checks as your own Approve button. Every step is saved as it finishes (APP-244).
- **Where Run all stops, and what it tells you.** At the research step it stops and says how many sources have a link you have not opened and ticked yet (each one has to be opened and ticked by you), and takes you to step 2; press Run all again after you tick them. It also stops when the app refuses an approval (an error is left in the step: it shows the app's own message), when the model fails or its answer does not fill a step after two tries, when you press **Stop** (after the step it is on), and before step 7, the import into a project, which you do yourself. It does nothing while the run is set to the agent route in Generator settings, or while no text model is connected, and says why.
- **The Look page offers the Script Generator styles as one more group.** On the World page, Look tab, below the app's own Library of looks, a new group **Script Generator styles** lists the styles of the Script Generator Library (the 100 built-in ones and the ones you made or edited there), in the Library's order, with their sample pictures when they have a small one. The search box above filters this group too. Picking one copies it into the project as a look of its own (the style's look line as its text, its "Keep out of the picture" line as "Never show", its small sample picture as the tile), so the project keeps it even if the Library changes later; picking it again selects or clears that copy. The limit of looks per project still applies (APP-246, first step).
- **What this does not do yet.** The two lists are not merged: the app's own looks and the Script Generator styles stay separate lists, and only the Look page shows the new group (the style picker of the image page and the project agent still read the app's own list). A style's variations are not offered here. The "Keep out of the picture" line of a built-in style is still empty in all 100 seeded styles.

### Changed

- **Structures: "Also suggested for" is now a row of niche names to click.** Before it was a text box that held niche ids under the label "niche names", so a name typed by hand never linked. Every niche shows by name; clicking adds or removes it; an older entry typed as a name is matched to its niche; an entry that matches no niche stays visible, marked "not in the Library".
- **Structures: a structure whose live checks fail cannot be saved.** The Save button is off while a check is marked ! (no beats, shares that cannot add to 100%, two beats marked 1+, a minimum above a maximum), says why, and a warning sits under the checks. The importer warns as before.
- **Frame rules say what is read.** The generator reads only "Applies to films of"; the wording of the four cards and "Shots one card takes" are kept with the Library but nothing reads them yet, and the page now says so.
- **Run all opens the step it was refused at.** When the app refuses an approval during Run all, the page opens that step and the message says "Step N is open: read what it names, fix it, then press Run all again" (it used to leave you on the page you were on with only the app's short message, for example "The shots still have errors."). Unit-tested; not checked live.

### Checked and not checked

- Checked: new tests for the completeness list (full, unfinished, no props, no places), the colour pairs and the drift check (a drift, and three cases that stay quiet), and the one-character redo (only that character changes; a bad answer, an unknown code and the narrator change nothing); the full test suite and the typecheck.
- Checked live in a packaged build of the code of 3.2.199 (isolated editor, its own profile, Claude Code as the text model, 2026-12-03): the "Completeness 8 of 8 done" card on step 3 with its eight marks; the colour drift warning (locks "red scarf", description "blue scarf" gave the warning naming both); "Draft this character again" with the real model (about 20 seconds: the name and code stayed, the new description agreed with the locks, the warning went, the narrator was untouched).
- Not checked live: the redo when the model returns nothing usable.
- Checked: new tests for the niche chips (by name, by id, a typed name, an unknown entry), the save checks, the copy name and the preset uses; the full test suite and the typecheck.
- Checked live in a packaged build of the code of 3.2.199 (isolated editor, its own profile, Claude Code as the text model, 2026-12-03): 26 niche chips with the listed ones marked, a chip switched on and Save enabled; a first beat's minimum share set to 99 turned Save off with the reasons and the warning under the checks; Duplicate of a style ("Indian Miniature copy") and of the YouTube extra ("YouTube metadata copy"); the "Used in runs" column ("no run", and on the Lighting tab "Why the moon changes shape (10 shots)" for practical).
- Not checked live: an entry that matches no niche (shown "not in the Library"), a typed niche name linking to its niche.
- Not built in this round (still in APP-252): the music dropdown in the app's own shot editor, the niche's music suggestions in the shot step, bible rules per section and "add rule" on the niche page, "Import from D:" on each tab, the group dropdown, "Mine only" and the "Offered by" column of styles.
- Checked: new tests for the Run all loop (drafts and approves in order and stops at step 7; stops at the research sources and carries on after they are ticked; stops with the refusal or the model failure; stops on Stop, when a draft changes nothing, and after the step limit); the full test suite and the typecheck.
- Checked live in a packaged build of the code of 3.2.199 (isolated editor, its own profile, Claude Code as the text model, 2026-12-03): a real Run all on a new run set to Run all. It drafted and approved the brief, drafted the research and stopped with "Step 2 has 7 sources with a link that you have not opened and ticked yet" and step 2 open; after the 7 boxes were ticked it approved the research, drafted the four parts of the bible and approved them; Stop finished the step it was on (about 90 seconds) and reported "Stopped. Everything done so far is saved"; a later Run all drafted the chapter, the shots (about 140 seconds for the shots) and stopped with the app's own refusal "The shots still have errors." (the model had written two spoken lines with a speaker label inside; Check read S11-01 and S42-01); after those were fixed by hand Run all approved the shots, the check and the extras and stopped with "Steps 1 to 6 are done. Step 7 puts the package into a project". About 16 requests to Claude Code in all.
- Not checked live: a model failure in the middle (a quota or sign-in error), the "did not fill it in after two tries" stop, the agent-route and no-model messages, and the 80-step limit (all unit-tested).
- Checked: new tests for the conversion (a stable id, the look line, the avoid line, a small picture kept and a big one left off), and for the search (name, group, summary or look line; the Library order; a style with no look line left out); the full test suite and the typecheck.
- Checked live in a packaged build of the code of 3.2.199 (isolated editor, its own profile, Claude Code as the text model, 2026-12-03): the Look tab of the World page showed "Script Generator styles 100" under the app's Library; picking "Tanjore Gold" added it to "Your looks" (1) and marked it as picked (its tile is plain: no style had a sample picture).
- Not checked live: a style with a sample picture on its tile, and the picked style in a picture prompt.

## [3.2.196] - 2026-12-03

### Changed

- **The import says what it used to do quietly.** (1) A camera-feel id (focus, stability, pace), a second movement or a director persona that the editor does not know is now named in the import warnings, with the ids that are allowed; the editor still keeps the value as written and ignores it, as before. A persona that the package defines in section 10 is accepted. (2) One wrong Creative DNA value (or a name that is not a Creative DNA field) no longer makes the whole shot fail after the import: the wrong pair is named and left out, and the shot and its other values import. (3) The message for a table in section 7 no longer says that outfits are not imported; it says that the table is not read and that outfits go in each character's block as the `outfits:` line.

### Checked and not checked

- Checked: the typecheck and the full test suite pass.
- Checked live in a packaged build of this code (isolated editor with its own profile): a package whose first shot had a wrong focus id, a wrong second movement, an unknown persona and a Creative DNA value `cameraBehavior: sleepy` gave the four warnings in the import preview and again after the import; nothing was skipped, all 8 shots were imported, and shot 1 had only the right Creative DNA value (`pacingMode: urgent`); the three ids were stored as written, as before.
- Not checked: the message for a section 7 table in the running editor (only in tests); a persona that the project already had before the import.
- Not changed: the three-outfit limit is still the generator's rule, not the import's.

## [3.2.195] - 2026-12-03

### Changed

- **Script Generator step 7 now counts the sound notes and the moodboard notes.** The preview "What it will do to the project" lists, besides shots, references and script, the sound notes the import writes on the shots (music cues, SFX or ambience cues, planned transitions, for example "Sound notes: 9 music cues, 15 SFX, 3 transitions") and the moodboard notes of the bible ("Moodboard notes: 14"). The import already applied them; the preview did not say so (APP-253).

### Checked and not checked

- Checked: a new test that counts the cues, the SFX, the transitions and the filled moodboard lines (an empty line is not counted, a package with none says 0); the typecheck and the full test suite.
- Not checked live: the two new lines on the real Step 7 page (see the tracker row APP-253 for the live check, if one was made).

## [3.2.194] - 2026-12-03

### Changed

- **The AI no longer writes one person as two characters.** In the first real draft of the wardrobe fields (Codex CLI), a story about one girl across a festival day came back with "Meera at dawn" and "Meera in her festival dress" as two characters, because the research listed her in two sets of clothes. The research prompt now says to list a person once, with a short plain name, and the bible prompt says to write one character with outfits and age variants. The documents `SCENE_TEMPLATE.md` (now lists all 14 transitions) and `BIBLE_TEMPLATE.md` (the region and place type values are lowercase in a package) were corrected.

### Checked and not checked

- Checked: the typecheck and the full test suite pass.
- Checked with the real text model (Codex CLI), from source: the same costume-change brief before and after. Before, two characters with the same two outfits each; after, one character "Meera" with two outfits ("Work clothes", "Festival dress"), neutral base mode, and outfit choices on 10 of 12 shots, no error in step 4. A fantasy-world brief and an explainer brief were also drafted end to end (14 model calls each, no failures, 0 import warnings); the explainer left the World lists empty as intended.
- Packaged build: only the new prompt text was confirmed inside it (the packaged app was not run for this release; the draft functions are the same code).
- Not checked: the Check step on a real run in the app screen (only through the draft functions), and the format quirks listed in the generator sync report (a wrong shot id is not reported by the import; a bad Creative DNA value skips the shot; a stale "Outfits are not imported yet" message; the three-outfit limit is the generator's rule, not the import's).

## [3.2.193] - 2026-12-03

### Added

- **The Script Generator now writes the World page.** Step 3 has lists for map regions, factions, places of the world (lore, not the shootable sets) and looks of the world, lore details for glossary terms (type, details, on-screen look, example line), and a story blend. The AI drafts them only when the story turns on a world of its own (fantasy, history, science fiction) and returns nothing for an explainer or a documentary; kinds, types and categories come from the app's lists, a faction or place can name a region of the list, and a look of the world can be chosen by its name. The import puts them on the World page, links factions and places to regions, and turns the look names into the project's custom looks.
- **The Script page fields and the director lists.** The bible's project basics now carry the script length type (started from the production format), the commercial subject, an audience analysis, the plot beats (filled from the chapters of the script unless written), the project group (started from the niche) and subgroup. The project's own director personas and persona presets are two lists on the Direction tab. All of it is imported into the project; a length type or commercial subject that the app does not have is now said instead of dropped.

### Changed

- **`project_get_story` shows what the import writes:** the Script page fields, the director personas and presets, the story blend, and the rows of the world lists in full (links as names).
- **The package documents (`BIBLE_TEMPLATE.md`, `SCENE_TEMPLATE.md`) describe the new fields:** outfits, age variants, the framing choices, the shot choices of 3.2.191 and 3.2.192, the world tables and the Script page fields. `outfitSelections` is no longer listed as not scripted.

### Checked and not checked

- Checked: the typecheck and the full test suite pass (the Python checker comparison on 834 deliberate breakages, the document drift test and the field guide included). One unrelated voice-history test failed once during the full run and passed on its own and on a second look.
- Checked live in a packaged build of this code (isolated editor with its own profile): a package with every new field imported with no warning; read back through `project_get_story`, the project had the length type, commercial subject, audience analysis, plot beats, group, subgroup, the persona and the preset, the story blend, both regions, the faction linked to its region by name, the place of the world linked to its region, the lore details of a term, and the custom look chosen by its name; in the Script Generator wizard step 3 showed the lists with the right counts (2, 1, 1, 1), the Script page fields with the imported values, the Direction tab showed the persona and the preset lists, and editing a region name was saved.
- Not checked: a real AI draft of the World and Direction lists (no model was asked), the Check step on a real run in the app (only in tests), and the generator's own markdown rules in the separate generator folder, which are not updated.

## [3.2.192] - 2026-12-03

### Added

- **The Script Generator now writes wardrobe.** A character can have up to three outfits ("Name = what is worn | when: why"), written in step 3 (the AI drafts them only for a character the script dresses in more than one costume) and imported into the character's Wardrobe. Age variants ("Child = 8; Elder = 72") are written and imported the same way. In step 4 each shot has a select for the outfit of every character in frame, the AI fills it from the outfits you listed, the Check step reports an outfit that does not exist or a character that is not in frame, and the import turns the choices into the app's per-shot wardrobe choice.
- **More of the Concept page is written.** Per character: what the base picture wears (auto, neutral, outfit), the framing (perspective) and background of the reference picture from the app's own lists, a scale note and the "use notes in prompts" switch. Per prop or product: a "leave out" line. Per place: coverage zones. The new table columns appear only when something is written, so a film without them reads as before. A value outside the app's lists is now said by the import instead of being dropped silently.

### Changed

- **`project_list_references` shows age variants, the base picture mode, the scale note and the leave-out line; `project_upsert_shots` accepts a shot's outfit choice.**

### Checked and not checked

- Checked: the typecheck and the full test suite pass (the TypeScript checker still agrees with the Python checker on all 834 deliberate breakages).
- Checked live in a packaged build of this code (isolated editor with its own profile): a package with outfits, age variants, the framing choices, the scale note, the notes switch, coverage zones, a leave-out line and two shot outfit choices imported with no warning and skipped nothing; reading it back, the character had both outfits (with the note of one), the age variants, neutral / full_body / white, the scale note and the notes switch, the place had its two zones, the prop its leave-out line, and two shots had the right outfit; in the Script Generator wizard step 4 showed an "Outfit of Meera" select for each shot with the seeded values, and changing one was saved.
- Not checked: a real AI draft of outfits, age variants and the framing choices (no model was asked); the Check step on a real run in the app (only in tests); the editor's own outfit planner rendering a picture from an imported outfit.

## [3.2.191] - 2026-12-03

### Added

- **The Script Generator now writes more of what a shot can hold.** Each shot can carry a second camera movement ("then ..."), the three camera-feel choices (focus, stability, pace), the continuity context (Auto, Force On, Force Off), a director persona for that shot, a Creative DNA override for that shot, visual triggers, who speaks the line (the project's choice, the video model, a voice provider or nobody) and the length of the transition. Step 4 has a "More choices for this shot" section for them, the AI draft fills them with the app's own ids (anything else is left out and listed), the Check step reports an unknown id, and the import puts them into Project work. They are written to `5_Shots.md` only when filled, so a shot that leaves them out reads as before.
- **A field guide keeps the generator in step with Project work.** `src/scriptgen/fieldGuide.ts` lists every saved field of shots, characters, props, places, the story bible, the world and outfits, and says whether the generator writes it, plans to, or skips it and why. The build fails when a field is added to the app without a decision, and a test checks that every written shot field is read back by the import. Plan 48 lists what is still missing (outfits, age variants, the World page and others).

### Changed

- **The import reads "Continuity context: Force On / Force Off" and a shot's voice source.** Before, Force On and Force Off were dropped with a warning and the voice source was not read. `project_list_shots` shows both.

### Checked and not checked

- Checked: the typecheck and the full test suite pass (the TypeScript checker still agrees with the Python checker on all 834 deliberate breakages).
- Checked live in a packaged build of this code (isolated editor with its own profile): a package with the new fields imported with no warning; shot 1 then showed the second movement, focus, stability, pace, persona, Creative DNA, visual triggers, voice source and a 2.5 s transition, and another shot showed Force Off; in the Script Generator wizard the step 4 section showed all ten values of a seeded run and an edit of the focus was saved.
- Not checked: a real AI draft of these fields (no model was asked), the Check step on a real run in the app (only in tests), and the generator's own markdown rules in the separate generator folder, which are not updated.

## [3.2.190] - 2026-12-03

### Changed

- **Every page change is now logged with its cause.** When the app moves to another page, `diagnostics.log` (in the app data folder) gets a line such as `[workspace] SCRIPT_GEN_WIZARD -> PROJECT by project agent (openPhase)`. Changes made by a project agent, the Studio Agent, the assistant, an editor tool call (for example `workspace_open` from a connected Claude session), opening or creating a project, the UI-mode fallback, the Activity drawer, the startup page setting and a manual page switch are named; a click on a button inside a page reads "a button on a page, or a path that is not named". Nothing moves differently; this is only for tracing the Script Generator wizard jump that was seen once during AI steps (APP-228).

### Checked and not checked

- Checked: the typecheck and the full test suite pass.
- Checked live in a packaged build of this code (built before the version was renumbered from 3.2.189 to 3.2.190; isolated editor): three page changes made with the editor tool `workspace_open` (wizard, Runs, Export) each gave a line naming the editor tool call; a sidebar click gave "a manual page switch"; the wizard's own Go to Runs button gave "a button on a page, or a path that is not named". Lines appear in `diagnostics.log` as renderer console warnings.
- Not checked: the project agent, Studio Agent, project-open and Activity drawer lines (the same code path, not triggered in the live check); and the wizard jump itself, which is still not reproduced.

## [3.2.189] - 2026-12-03

Stickman videos: the figure stays the same plain stick figure from clip to clip, and the scene ideas ask for the action only (APP-266, APP-267). Unit-tested; see "Checked and not checked" for what was seen live. This build was packaged and tagged (v3.2.189, local) from a tree whose package.json said 3.2.189; the merge into main keeps the later version number of main.

### Changed

- The stickman clip prompt describes the figure strictly: every person, a second one too, is the same plain stick figure (a white circle head with a thick black outline, no hair, no ponytail, no face, no clothes, a body and limbs of single thick black lines) on a plain white ground with at most a thin ground line, no furniture or scenery, never a realistic or cartoon person. In a real run with VEO Studio the figure had long hair in one clip and was drawn as two realistic children in another; with the stricter words the figures came out as the same plain stick figure.
- Plan the scenes on the Stickman kind now asks the text model for what the stick figure does in each scene, as one short action sentence, with no rooms, furniture, scenery, clothes, colours or props unless the story needs one object. Before, the ideas were written as pictures to draw, so a bed and an alarm clock named in an idea came back in the clip. The whiteboard planning is unchanged. Changing the kind with a plan on the page says to press Plan again.

### Checked and not checked

- Checked: the typecheck passes and the new tests pass (scenePlan, explainerSession, stickman); the figure wording was run live with real VEO Studio clips in the packaged 3.2.186 (qa-reports/stickman-veo-live-2026-12-03.md).
- Checked in the packaged 3.2.189 (the QA copy, your own profile, real text model and real VEO Studio): Plan the scenes on Stickman gave one action sentence per scene ("A stick figure jolts awake, springs up, and runs.", "A stick figure trips and drops an outlined bag that spills open.", "Two stick figures crouch and gather things, then stand, laugh, and walk side by side."), no bed or alarm clock; the 3 clips (1920x1080, 5.88 s) and the 16.6 s export show the same plain circle-headed stick figure in every scene, two plain figures in scene 3 (qa-reports/stickman-veo-live-run4-3.2.189.png). Rough edges seen: a motion-blurred leg and a ground line that breaks up in scene 1, and the spilled things in scene 2 drawn as scattered shapes and letters.
- Not checked: other video models, the tall 9:16 shape, more than 3 scenes, a different script.

## [3.2.188] - 2026-12-03

Everything merged since the 3.2.186 package that no earlier section describes (the Quick Scan fix of 3.2.187 is described below): the Script Generator status line, extras builder and extras on the Publishing tab, the bundled Hindi font in the promo templates and in every caption look, a fix to step 7's import, and a fix in the video breakdown of the Analysis page. Built from main `de68d39`. Tag `v3.2.188`.

### Added

- **Script Generator, a status line (APP-245):** a line at the foot of the four pages (Runs, Wizard, Library, Generator settings) with the Library's counts (niches, structures, visual styles, music styles, extras; "empty" and where to fill it when there is nothing), the runs by state ("2 runs: 1 draft, 1 in progress", or "no runs yet") and the AI route ("App model (Gemini API · …)", with "not ready: …" in orange when the model cannot be used, or "MCP agent"). It follows what is saved.
- **Script Generator, the YouTube limits are numbers the check reads (APP-247, part 1):** Library, Extras, YouTube metadata has a "Numbers the check reads" card: title most and warn above, description most, tags most and the number aimed for, hashtags, chapters. A changed number is used by the check at once and sets "Limits last checked on" to today; numbers that do not fit together are named; "Use the generator's numbers" puts them all back. Step 6 shows them and warns when they are over 90 days old.
- **Script Generator, the extras builder (APP-247, part 2):** an extra is made in the Library from sections, each with a name, a kind (text, list, several options, a choice, the chapters worked out from the shots, or rules only), its limit, and rules and checks from a fixed menu (length, no leftover `<...>`, times that match the shot list, links only from the bible's sources, may be left empty). The brief's Extras field lists the extras as tick boxes. Step 6 shows a form built from them with counters and each extra's errors, **Draft with AI** asks the model from the sections, and approval waits for every wanted extra. A finished extra is saved with the run and written as `Extras/<Name>.md` in step 5 and in Export as folder. The agent route has the step `extra:ID`. Also fixed: step 5's package check used 3 for "at least N chapter lines" instead of the Library's number.
- **Script Generator, finished extras reach the project (APP-263):** step 7 now takes each finished extra with the package ("Finished extras: Instagram caption. They go to the project's Publishing tab") and keeps it in the project. The Publishing tab shows one card per extra (name, made date, the run, the file) with Copy for each section, Copy all, and Remove (it asks; the run keeps its own copy); for a section of several options Copy takes the option that was picked, and a list copies without its dashes. The same extra imported again replaces the earlier one. The Import menu's "Script package folder…" and the `project_import_package` tool read the Extras folder too.
- **Hindi in the promo templates, a bundled font (APP-156):** Noto Sans Devanagari (SIL Open Font Licence) now ships with the app and is used by the promo export and the preview. Before, whether Hindi letters drew or came out as empty boxes depended on the fonts the computer happened to have. English is unchanged.
- **Hindi caption lines, the same bundled font in every look (APP-262):** with the bundled fonts beside the subtitle file (Export page, Reel Maker, Promo page), a Hindi caption line now asks for Noto Sans Devanagari by name in all 35 caption looks, so Hindi captions look the same on every computer instead of falling back to the computer's own font. The font draws smaller than the usual one, so the line is drawn 1.65 times the look's size; the boxes of Dark Box, Light Box, Pebble, Milk Card and Pen Note are measured with a shaping measure (the old one made Pen Note's box too small for Hindi). Boxes round a Hindi line are 30 to 40 percent taller than round an English line, because the font's line is tall. A caption file that travels to other programs keeps the look's own font.

### Fixed

- **Script Generator, step 7 import (APP-264):** the shots were imported without the Library's preset aliases, so a shot that names a preset id the app does not have (for example `golden_hour`, which the Library's Shot presets > Replace maps to the alias `golden`) reached the project with the unknown id and showed the editor's default. The preview and the import now get the aliases, as step 4, the check, the exported files and the agent route already did.
- **Video breakdown (APP-261):** a title card, flat graphic, plain colour, logo card or black frame no longer gets a camera shot size the model made up (the real model had called a "GRAND OPENING" card a Medium Long Shot, and the shots file then labelled it MLS). Such a frame now gets no size and no angle, the size menu says "No camera shot", and the words on a card are still read. Filmed shots keep their size and angle.

### Checked and not checked

- Checked: each change by unit tests in its own pull request (status line 12 tests, YouTube limits 24, extras builder 43, finished extras 16 and 5, preset aliases 5, bundled font 8 plus the Hindi fit tests, Hindi caption lines 7 and 39 with the real ffmpeg, title card 1); the Script Generator changes live in the browser pane in a source build (each pull request lists what was seen); the promo and caption changes live with the real ffmpeg (all 35 looks with a Hindi line, the real promo export); the title card fix live on the real Claude Code route (three reads of a clip with a title card, two reads of a clip with a black frame and a logo card; the model's size for a filmed shot still varies from read to read); the full test suite and the typecheck on the built tree.
- Not checked: the Script Generator extras with a real model (a stand-in only), the extras and the step 7 aliases in the running app on a real project file and the real clipboard, the folder dialog; a computer with no Devanagari font, Mac or Linux, Marathi or Nepali caption lines; listening to the Hindi voice or a native reading of the Hindi wording.
- Checked in the package (a copy of the unpacked build, run isolated on the real Claude Code route): 675 tools, the Analysis page with its four tabs, the picture check refusing a cut-short PNG and a GIF, two pictures read, the packaged ffmpeg finding the four cuts of a real clip and the real model reading the four shots (the title card with no size and its words read). Not checked in the package: a caption export with Hindi lines, the Script Generator pages (status line, limits, extras builder, Publishing tab), the promo templates, the installer. Details: `qa-reports/packaged-3.2.188-check-2026-12-03.md`.

## [3.2.187] - 2026-12-03

### Fixed

- **Quick Scan on the Analysis page now follows "Picture checks".** With Settings, Local agents, Picture checks set to Claude Code and no Gemini key, the page said "No AI model is connected for Analysis yet" and Quick Scan could not start. Quick Scan now runs on Claude Code in that case (the frames go to your Claude Code sign-in, with no Gemini key), the model box shows "Claude Code", and outside the desktop app it says why it cannot run. The Picture checks setting wins over a Gemini key or a local model, as it does for Check frames, and there is no automatic fallback. Deep Analysis and the Audio Pass still need Gemini (video and sound), and Audience Fit still follows the text provider (APP-255).

### Checked and not checked

- Checked: new tests for the route plan (Claude Code with and without the desktop bridge, over a Gemini key and over a local model, the other passes unchanged); the full test suite and the typecheck.
- Not checked live: a real Quick Scan on Claude Code in the running editor, and the reading of Claude Code's reply as the scan result (it uses the same reader as the local model, which accepts fenced or partial JSON).

## [3.2.186] - 2026-12-03

Everything merged since 3.2.184, and the Claymation look wording listed under 3.2.185 below: the rest of the Reel Maker (pictures of a website, Synced to the voice), three analysis tools, twelve more promo templates with Hindi text, the stickman path of Explainer Videos, and Script Generator fixes with an optional film look section. Each change was unit-tested in its own pull request and seen live in a source build; the check of this package comes last.

### Added

- **Reel Maker, pictures of the website (APP-167):** the website tab can photograph the page. A rights note and a tick ("I own this site or have permission to use its pictures") come first. Then up to four pictures of the page (the top, then further down) appear with a tick each, unticked at first; the ticked ones become scene pictures of the ad. The photo is taken in a hidden, empty, sandboxed window with none of your sign-ins: only https addresses of public sites are accepted (not http, not localhost, not a private network address, not file addresses, not an address with a user name and password), and every request the page makes is checked before it is sent.
- **Reel Maker, Synced to the voice or Classic layouts (APP-167):** a new choice, Synced to the voice by default. You can add pictures (your own files or the ticked site pictures) and word cards (the key word of a line, shown big), and say for each one which word of which line it belongs to (it starts on the line's strongest key word). In Synced mode a picture or card appears when the voice says its word, and the words of every look show on the voice's own word times; in Classic mode each one appears with its line and the words are spread by length as before. A visual stays until the next one replaces it, and the words move below the picture. The preview and the export use the same code.
- **Reel Maker, your own facts (APP-256, APP-258):** a box under the website facts adds a fact you type; it stays ticked through a new reading of a site. A note appears when the ticked facts are much shorter than the length you asked for (the writer would otherwise pad the ad with general advice that is not about the product).
- **Analysis page, three new tabs (APP-158):** Image to prompt (pictures or a folder in, one generation prompt per picture, CSV out), Video master prompt (frames at even intervals described and merged into Subject, Setting, Camera, Lighting, Style, Pacing, Avoid; "Make a look from this" adds the camera, light and style lines to your Library of looks) and Video breakdown (scene-change cuts into a shot table, an optional model reading of each shot, CSV, "Send to a project"). Local files only. Every picture is checked in the main process before it is read; a rights note, a cost note before each run, caps, and a stop when one failure would hit every picture.
- **Promo templates, twelve more (eighteen in all) and Hindi text (APP-156):** two more for each of the six categories (Case Study, How We Work, Grand Opening, Service Menu, Flash Sale, Collection Showcase, App Teaser, What's New, Podcast Episode, Three Tips, Product Demo, Customer Story), each with a vertical and a wide one, and a Hindi example set. Every word a template shows is a field, so a Hindi text can replace all of it.
- **Explainer Videos, the stickman path (APP-241, APP-260):** a Whiteboard or Stickman choice. Stickman adds a clips step (the video model from your routes, a cost sentence before it runs, Make the clips, Try the failed ones again, Stop), a scene list, and an export that fits each clip to its scene with the Reel Maker's voice and captions on top. Saved work keeps the kind, the model and the clips; older drafts open as whiteboard.
- **Script Generator, film look in the production bible (APP-239):** an optional section 9a with the seven film look keys, an optional film look per shot and an optional film look line in the brief; the importer reads them, the checker words its findings the same way as the Python checker, and the wizard has the fields and an AI draft that fills them from the brief's wish using only the app's own look names.

### Changed

- **Script Generator (APP-242, APP-243, APP-244):** an approved run is checked by the copy it froze at brief approval (editing or deleting a structure no longer changes an approved run's check, the Runs column or the MCP tools); the brief writes the style's written look line, the one the Library shows, and a Library made before 3.2.175 gets its 900 lines once; the wizard opens a run on the step it reached, closed step tabs say which step to approve first, the Runs list shows niche names, and the "Run all" choice is shown off with the reason.
- **Reel Maker claim check (APP-258):** it now also sees digits of other scripts (for example Hindi "१०,०००"), amounts written as words ("ten thousand", "percent"), more hype words, and the loaded words of twelve languages.
- **Reel Maker Make button (APP-259):** while the native "Save the reel" window is open the button says "Choose where to save the video… (a window may be open behind this one)" instead of "Making the video… 0%".

### Fixed

- **Reel Maker website tab (APP-256):** a page that could not be read left the previous site's facts in the list (the ad for Blender was written from Rust's facts). A new reading now clears them, the message is no longer doubled ("The page could not be read" twice), and you can type the facts yourself.
- **Reel Maker, Hindi and Bengali (APP-257):** vowel signs were dropped from saved file names, key words and word cards ("सबह क भगदड स थक गए.mp4"). They are kept now ("सुबह की भागदौड़ से थक गए.mp4").
- **Promo export, Hindi (APP-156):** every Hindi letter drew as an empty box in the export. The renderer now names fonts that have Devanagari letters (Nirmala UI on Windows; Kohinoor Devanagari and Devanagari Sangam MN on Mac) and gives Hindi lines more room.

### Checked and not checked

- Checked: each change by unit tests in its own pull request (the Reel Maker part adds tests that render real frames with ffmpeg and read them back); the Reel Maker part live in a source build with real Edge voices and a real model (frames read back: a picture appears 0.08 to 0.13 s after the voice's word in English and Hindi), and its leftover checks in the earlier packaged copy (report qa-reports/reel-maker-rest-2026-12-03.md); the analysis tools and the generator changes live in source builds. On the built tree the full test suite passes (3588 tests, 3587 passed, 1 skipped, 0 failed) and the typecheck is clean. A copy of this package was run in an isolated profile (real Edge voices, real network): the Reel Maker photographed python.org (4 pictures in 5 s) and refused an http:// address; Synced reels showed their pictures 0.06 to 0.13 s after the voice's word (English and Hindi) and Classic reels 0.30 to 1.33 s before it; the Promo gallery lists 18 templates; the Explainer page has the Stickman choice; the Analysis page has its four tabs. (This paragraph was added after the package was built, so the version inside the app does not show it.)
- Not checked: a real presenter video (Aurora or OmniHuman, paid) and a real Lyria music piece (paid); listening to the Hindi, Bengali and Urdu voices; a real video model drawing the stickman clips, and the stickman export from the page in the real app; the Reel Maker site pictures on a site that blocks automated browsers.

## [3.2.185] - 2026-12-03

### Fixed

- **The Claymation look now reads as clay.** Its text was "stop motion claymation, plasticine texture, handmade look, studio lighting, aardman style", and with it metal props such as a bell or a telescope came out as shiny metal. It now says "stop-motion clay animation in the style of Aardman: everything is modelled from soft coloured plasticine, with visible thumbprints and fingerprint marks, slightly lumpy rounded forms, a matte clay finish and soft studio lighting, a handmade miniature set" (APP-050).

### Checked and not checked

- Checked: a new test for the wording; the full test suite passes and the typecheck passes.
- Checked live with real VEO Studio pictures (Nano Banana Pro, each picture its own reference with no art style or world look in the way, so only the wording differs): three props (a bronze bell, a brass telescope, a cup), two pictures each, old wording against the new. With the old wording the bell and the telescope look like shiny metal (the cup already looked like clay); with the new wording all six are matte clay with thumbprint dents. The new wording on a character and on a village street (one picture each): both clear plasticine figures and houses. Then through the app's own path in the built 3.2.185 editor (the Claymation look set as the project's World look, so the built-in text is used): the character and the street are clear clay; the bell is a sculpted clay-bronze bell, less lumpy than in the direct test.
- Not checked: other image models (only VEO Studio; the other services of APP-050 need a key); the look on shots and scenes with several characters; one picture per case, so a pattern and not a rate.

## [3.2.184] - 2026-12-03

### Fixed

- **Character sheet, Look tab:** when a Generate button fails, its message now shows beside that button. Before, every message appeared under the "Turnarounds" heading at the top of the tab, so pressing "Generate swatches" with no materials typed looked like it did nothing (the message "Type the materials first, for example: leather, linen, brass." was off screen). Each of the five buttons (turnaround, expressions, poses, swatches, scale picture) has its own message line (APP-103).
- **Character sheet pictures no longer ask for a name or border:** one pose picture came back with the character's name printed on it and a gold frame. The turnaround, expression and pose prompts now end with "no text, no lettering, no caption, no title, no name label, no border or frame", and the scale picture prompt allows only the marker lines (APP-103).

### Checked and not checked

- Checked: new tests for the prompts and for the message lines; the full test suite passes and the typecheck passes.
- Checked live in the built editor (3.2.184 build on your profile, project image model VEO Studio Nano Banana Pro, a character with a base picture): the Look tab buttons made and saved 3 turnaround pictures, 4 expressions (Neutral, Happy, Sad and one more), 3 poses, 2 swatches from typed materials ("leather, wool": flat squares, no person) and the scale picture (a full-body figure next to a ruler and a door). After the wording change the regenerated poses came back without a printed name or frame. With the project image model set to Draw Things (not running) the message beside the button says Draw Things is not reachable and how to turn its server on; with Seedream and no Replicate token it says "Replicate API Token is missing. Please add it in settings."; the buttons recovered both times, and the model was put back.
- Not checked: the sheet buttons with a real image model other than VEO Studio (no key is saved; you said to wait until you have one); the pose wording on more than one character (the name came back in 1 of 3 poses before the change, and the three after it were clean, so a small sample); the sheet in Light and Dark theme.

## [3.2.183] - 2026-12-02

Explainer videos: the work is kept as you go and can be opened again (APP-240). Unit-tested, seen in the browser pane with stand-ins, and run in the packaged app (see below). This build also carries everything merged since 3.2.180, including the film look work of 3.2.181.

### Added

- Explainer Videos keeps its work. A new Saved work card at the top lists what you have made (name, style, scenes, pictures, whether a voice is recorded) with Open, Delete (it asks first) and Start a new one. The narration, style, shape, speed, voice, caption look, scene plan, voice clips and every picture are saved a moment after each change, in the app's data folder, so closing the page or the app loses nothing and a picture that cost credit is not made twice. A later save sends only what is new, and a picture you replaced is deleted from disk. The work is kept on this computer, not inside the project file.

### Checked and not checked

- Checked: the full test suite passes on the built tree and the typecheck passes; 12 new tests on the draft shape and on a real folder (read back byte for byte, incremental saves, a missing file refused, paths that try to leave the folder, damaged or partly lost drafts, the limits).
- Checked in the packaged app (an isolated copy, 477 files): through the REAL bridge and the real folder a draft of 2 scenes with 3 pictures and 2 voice clips was saved and listed; the bridge refused a read, a save and a remove with a path that leaves the folder; after closing and starting the packaged app again the Explainer page listed the saved work, Open brought back the style (Storybook Parchment), the script, the voice (10 s) and the caption look (Soft Serif) and the preview drew the pictures; Delete removed it from the real folder. Full suite on the built tree: 3386 tests, 3385 pass, 0 fail, 1 skipped. The draft's word times were a stand-in, so the page counted 2 pictures in its plan of the 3 stored.
- Not checked: a very large draft, a real image model drawing in the new styles, saved work being part of the project file or its backup.

## [3.2.182] - 2026-12-02

Script Generator: sample pictures in the Library (APP-224). Unit-tested and seen on the dev server; no real picture was made, because the Gemini key saved on this PC is refused by Google.

### Changed

- Generate (sample picture of a visual style or variation) uses the image model chosen for the whole app when that model has a single-picture route (for example VEO Studio); otherwise the Gemini picture call as before.
- A failed sample picture shows one plain sentence instead of raw JSON, and a refused Gemini key says where it is changed (Settings).

### Not done

- A real picture was not made in the packaged app (no working image key on this PC for the app default image model).
## [3.2.181] - 2026-12-02

The film look work of APP-150 (plan 47), seven parts in one release.

### Added

- **A shot can have its own film look** (part 1). On the shot card, in edit mode: "Project film look", "Off for this shot" or "Other strength" with a slider, and a short reason that shows on the card. The storyboard picture, the camera-angle picture and the motion-prompt writer use the shot's own film look text. A locked project look is not changed by this. `project_upsert_shots` takes `filmLookOverride` ({mode "off" or "strength", intensity, reason}; "project" or null follows the project again).
- **A shot whose film look differs from the shot before it no longer uses that previous picture as a reference** (part 1). A shot is drawn anchored on the picture of the shot before it, and that picture carries its look, so a shot set to "off" could come out with the look of its neighbour. The previous picture is now left out for that render when the two film look texts differ, unless you forced "previous shot context" on for the shot.
- **Adapt the film look to each scene** (part 2), a project switch in the film look panel, off until switched on. When on, each shot's film look gets one extra sentence for its kind of scene (night, dusk or day; inside or outside), read from its scene heading ("INT. KITCHEN - NIGHT"), then its lighting preset, then plain words in its prompt; nothing else is guessed. The lock does not freeze it. `project_update_film_look` takes `sceneAdapt`, also while the look is locked.
- **A stated share of the blend** (part 3). With a secondary look the film look panel has a "Blend" slider (10 to 50 percent for the secondary); the prompt then says "a blend of 70 percent X with 30 percent Y". Not set: the old lighter touch, unchanged. `project_update_film_look` takes `secondaryShare` (0 goes back to a lighter touch).
- **A drift hint** (part 4): a "Check the pictures for look drift" button under the film look, and the tool `project_check_film_look_drift`. It measures the colour cast and the colour strength of the shot pictures and names the shots that stand out from the middle of the others ("much cooler", "much less colourful"). It is a hint, never a block, needs at least 4 pictures, and compares the project's own shots with each other. Brightness, contrast and corner brightness are measured but not compared: they change too much from scene to scene.
- **The project package carries the film look** (part 6). In the project-wide look block (the one with styleWeight and midjourneyParams, so the generator needs no new section) the keys filmLook, filmLookSecondary, filmLookSecondaryShare, filmLookLayers, filmLookIntensity, filmLookLocked and filmLookSceneAdapt; on a shot the key `filmLookOverride: off | flashback` or `strength 90 | night`. Names may be ids or the names shown in the editor; a name that is not a look is reported and left out. The import preview lists the film look and how many shots carry their own setting; a locked project look is not replaced by a file. Documented in docs/PRODUCTION_BIBLE_FORMAT.md.
- **The Film Look Bible and the style test set** (part 7). docs/FILM_LOOK_BIBLE.md lists every film look with what it must show and what it must not turn into, written from the library by `node scripts/write-film-look-bible.mjs`; a test fails when the file and the library disagree. `node scripts/look-tools/film-look-test-set.mjs --looks amber,noir --scenes night-street` renders chosen looks on three fixed scenes, each picture as the only shot of the project (it spends credits; `--dry-run` first).
- A report of real video clips with five film looks (part 5): qa-reports/film-look-video-clips-2026-12-02.md.

### Changed

- **Light Leak is back to its gentle wording.** 3.2.173 made it ask for "a visible warm orange-red light leak washing over one side edge of the frame". That change was based on a test in which the pictures were made one after the other in one project, so each picture was anchored on the one before it. With each picture alone in its project, the gentle wording already shows a leak at the default strength in 4 of 4 pictures, and the 3.2.173 wording drew heavier leaks (a big orange stripe through the frame, film-frame borders). The Bloom and Halation wording of 3.2.160 stays: with each picture alone, the old wording drew nothing and the new wording shows. A look you have locked keeps the text it had when you locked it.

### Checked and not checked

- Checked: new tests for every part; the full test suite passes and the typecheck passes.
- Checked live in a built editor (3.2.179 build, on your profile, VEO Studio Nano Banana Pro pictures): a package with the film look keys was previewed and imported (Amber + Noir at 30 percent + Mist + Light Leak, scene switch on, a shot override read from its key); on screen the shot card shows the film look select, the strength slider and the reason, and changing the select to "Other strength" at 90 stored {strength, 90, reason}; the film look panel shows the scene checkbox, the blend slider ("70% primary, 30% secondary") and the drift button. Five shots in one project, four following Amber 70 and one set to off: the four have warmth 86 to 102 and saturation 0.63 to 0.66, the fifth warmth 10 and saturation 0.31 and its own composition (not pulled toward the amber of the shot before it), and the drift tool named exactly that shot. Real clips (VEO Studio, one scene, 8 seconds): Noir, Amber and Light Leak held from the first frame to the last.
- Checked live with real pictures, each alone in its project (the corrections above): Light Leak old wording 4 of 4 show a leak, new wording 4 of 4 and heavier; Bloom current wording 4 of 4 show lamp halos; Bloom and Halation old wording look like the plain picture, Halation new wording shows a warm fringe.
- Not checked: the scene adaptation sentence on real pictures (unit-tested only: the wording of a night or day sentence may change little in a picture); the blend share is in the prompt and in the pictures only as a trend (two pictures per setting, one leaned noir and one stayed amber, so two pictures do not show the ratio is followed); the drift hint button was not pressed in the app (the tool, which does the same, was); the drift thresholds come from a small set of pictures of one scene and one model; a project with a miniature-painting art style (left by the package test) was used for the five-shot check, so those pictures are not photographs; other picture models; the generator's production bible section and per-attribute strengths are not built (see APP-239).
## [3.2.180] - 2026-12-02

Explainer videos: four more whiteboard styles (APP-157, slice C4). Unit-tested, a real ffmpeg export of each style, and the six boards looked at with the same drawing on them; no real image model has drawn in any of them yet.

### Added

- Four more styles for explainer videos, so there are six: Lined Notebook (ruled cream paper with a red margin line and a blue ballpoint pen), Storybook Parchment (old paper that is darker towards its edges, brown ink), Blueprint Plans (blueprint blue with a fine grid and a white drafting pencil) and Marker Board (a white board with a tray and two markers, a black marker with a red cap). Each has its own picture words, pen and starting caption look; the page lists them from the data.
- In the release before this one the engine for explainer videos had no page; this build also carries the page itself (Create > Explainer Videos): narration from a topic or your own script, scene plan, free Edge voice, pictures from an image model, preview and MP4 export.

### Checked and not checked

- Checked: unit tests of the styles and the board markings, and a real ffmpeg export of the four new styles (board colour, ruled lines and grid survive encoding); the six boards looked at side by side.
- Checked in the packaged app (an isolated copy, 477 files): the Explainer Videos page opens from the Create tools with all six styles, choosing Marker Board moves the caption look to its own; each of the four new styles was exported through the page's real export bridge (1920x1080, 10.2 s, real ffmpeg of the package) and the board colour came out as planned (within 4 of 255 per channel) with 33,000 to 35,000 pixels of drawn ink by the end. Full suite on the built tree: 3337 tests, 3336 pass, 0 fail, 1 skipped.
- Not checked: a real image model keeping to each style's picture words, a picture whose background is not the plain colour asked for, the marker tray at 16:9 (small), and the page's work is not saved in the project (closing the page loses the plan and the pictures).

## [3.2.179] - 2026-12-02

Script Generator: two small fixes after the packaged 3.2.177 check. Unit-tested; the 3.2.177 build itself was run live with the real model (see APP-234, APP-235).

### Fixed

- Step 5: the summary line ("N errors, M warnings") counts the same errors and warnings as the two lists; it still counted the YouTube chapter-lines rule as an error after it became a warning.
- MCP: script_generator_approve_step says the step must be a name (brief, research, bible, script, shots, check, extras), not a number.

### Not done

- Create a new project in step 7 with the real folder dialog, sample picture Generate with real credits, and the APP-228 workspace jump with the FX Export QA project were not run or not reproduced.
## [3.2.178] - 2026-12-02

Promo Templates: burned-in captions no longer cover a template's own text (APP-233). Unit-tested and seen in real exports (real ffmpeg, a tone voice-over, the Dark Box look) from the source build.

### Fixed

- The captions of an exported promo no longer cover the template's own text. They were the Reel Maker's captions, placed for a bare picture, so Product Drop's caption box lay over its one-line description; measured over all six templates with their example text, five (Product Drop, Free Tool Launch, Creator Intro, Local Business, App Launch) drew text where captions go at some moment. A template can now say where its captions go; those five put them on the bottom edge, where no template draws text, and Agency Showreel keeps the old place. The template's place is used whichever caption look you pick, middle looks such as Yellow Pop included. The Reel Maker is unchanged (APP-233).

### Checked and not checked

- Checked: the full test suite passes on the exact built tree (3317 tests, 3316 pass, 1 skipped, 0 fail) and the typecheck passes. Real exports of Product Drop (1.6 s, 5.5 s) and App Launch (7 s) from the source build show the caption on the bottom edge, clear of the text.
- Checked in the packaged app (an isolated copy, a real Edge voice, the package's own ffmpeg, exports through the page's buttons, each template exported with and without captions and compared frame by frame every half second): Product Drop's captions lie between 92.8% and 97.7% of the picture height and App Launch's between 95.5% and 97.9%; the frames were looked at (Product Drop at 1.6 s, the caption below "Your new everyday bottle"; App Launch at 9.8 s, the caption below "Works without a connection"). The bad-picture check of 3.2.174 to 3.2.176 (APP-231, APP-232) was run through the package too: 15 of 15 cases as expected, the app stayed running.
- Not checked: Local Business, Creator Intro and Free Tool Launch in a real export (measured only); text you type yourself that fills a whole text box (the measurement uses the examples); caption looks other than Dark Box; the Promo page's captions with a voice other than the Edge voice.
- In this build without a page: the engine and the export bridge for explainer videos (whiteboard styles, scene composer, MP4 export; APP-157 slices C1 to C3a) are included but nothing in the app opens them yet.

## [3.2.177] - 2026-12-02

Script Generator: follow-ups to 3.2.175 (APP-224, APP-225, APP-235). Unit-tested and seen on the dev server; Fix all, the MCP tools over the editor server and an AI step with a project open were run live in the packaged 3.2.175 with the real model. Not checked in the packaged 3.2.177 itself.

### Added

- Step 4: a Music style dropdown for the first shot of each scene (the Library styles, or write your own); the shot, lighting, camera and lens dropdowns show the id an alias replaced.
- Step 7: shows whether the open project has the Scene Wall on, before and after the import.

### Changed

- A preset alias from the Library is applied in the files too: Download all, Export as folder, the settings export, the step 7 preview and import and the MCP shots text write the replaced id.
- The YouTube rule "description needs at least three chapter lines" is a warning, not an error, for a film with fewer than three chapters, so a one-chapter film can approve its extras and its package.

### Not done

- Create a new project in step 7 with the real folder dialog, the MCP tools with a real agent session, and sample picture Generate with real credits were not run in the packaged app.
- The app jumping to another workspace during an AI step when the FX Export QA project is reopened after an unclean close (APP-228): not reproduced with a scratch project.
## [3.2.176] - 2026-12-02

### Fixed

- The street in the privacy statement now reads "Gärtnerweg 15", like the imprint in the footer, and the owner's name is spelled "Maximilian" (one l) everywhere it appears: the imprint, the privacy statement, the footer copyright line in English, German and French, the team card, the landing page metadata, and the copyright lines of NOTICE, AUTHORS.md, README.md and TRADEMARK.md. The owner gave both spellings (APP-174). A test now keeps them.

### Checked and not checked

- Checked: the full test suite passes and the typecheck passes.
- Not checked live: the pages were not opened in a browser or in the packaged app after this text change; it is a plain text replacement covered by the test.
## [3.2.175] - 2026-12-02

Script Generator: the rest of the first mockup gaps (APP-222 to APP-225, part), an MCP route for the wizard (APP-234), and fixes found by running 3.2.171 with the real Codex model (APP-221, APP-230, APP-236). Unit-tested and seen on the dev server; the same steps 1 to 7 were run in the packaged 3.2.171 with the real model (AI Fix, 75 of 75 shots, YouTube draft, Test the model, step 7 and Publishing). Not checked in the packaged app: this build itself, the new project choice in step 7, the MCP tools with a real agent, Generate for sample pictures with real credits.

### Added

- Step 4: a Beats card with each beat of the structure, its share range, planned and written shots, an under/ok/over mark, a live "N of M narrated shots" count and the niche rules for script and shots.
- Library: a sample picture for each visual style and variation (Upload, Generate, Remove; Generate uses your image credits and runs only when pressed); a Music styles tab with starter styles you can edit; a Replace flow on the Shot presets tab that points an unknown preset id at an app preset (the check uses it).
- Step 7: a choice between Update the open project and Create a new project from this package (a folder you pick; the open project is saved and left untouched). Desktop app only.
- MCP route: four editor tools (script_generator_list_runs, _get_run, _submit_step, _approve_step) so a connected agent can do the wizard steps, and an AI route setting (App model or MCP agent) with a Waiting for your agent notice and a Test the MCP bridge button.
- Step 4 shows a Fix or AI Fix link on its errors, like step 5; a character who never speaks gets a Fix that writes "silent" in the missing voice fields.

### Changed

- The bible prompts ask the model to copy research names exactly and to write voice notes and speech style for silent characters too (they blocked step 4 otherwise).
- The built-in Library snapshot grows with the 900 variation look lines.

### Not done

- The YouTube extra cannot be approved for a film with one chapter (APP-235).
- The app jumping to another workspace during an AI step with a project open (APP-228); the shot step music dropdown; the alias in package export; Fix all with the real model.
## [3.2.174] - 2026-12-02

Promo Templates: a voice-over, captions and music (APP-156, step 6 of the plan). Unit-tested with the real ffmpeg and seen in the browser pane. Checked in the packaged app (an isolated copy, a real Edge voice, real ffmpeg): the Sound section lists the real voices; a three-line voice-over was recorded (9.1 s in the 15 s Product Drop); the export with captions and a music file took 31 s and the one without captions 17 s, both 1080 x 1920, 15.00 s, one audio track; the sound is louder while the voice speaks (0.056) than the music alone after it (0.021); the captions changed 11,799 pixels in the bottom 40% of a frame, and the frame was looked at. Not checked: listening, the other templates with sound, a non-Latin voice-over. Known limit: the caption box sits at the bottom of the picture and can cover a template's own text there (seen in Product Drop: it covers part of the one-line description); shorten the lines, pick another look, or leave captions off (APP-233).

### Added

- A Sound section on the promo page (optional, closed until you open it). Write the words to speak, one line per row, pick a language and one of the free Edge voices, and press Record the voice; it says how the voice fits the video ("The voice is 8.3 s in a 15 s video"), or, when the voice runs longer than the template, by how much and that the last scene stays on screen until the voice ends.
- Burned-in captions timed by the voice, in any of the 35 caption looks (Dark Box first). Captions need a voice-over; without one they are left out.
- A music file with a level: it is looped, lowered under the voice, and fades in and out. Music alone also works. Voice, captions and music are made by the same code as the Reel Maker's, so a promo sounds and reads like a reel.
- The exported video is as long as the template, or as long as the voice when the voice runs on; then the template's last scene holds, so nothing fades out and pops back.

### Fixed

- A recording that finishes after you changed the words or the voice is dropped, so the page never keeps a recording that is not for what it shows.
- A picture file that is not a picture, given to a promo or used as a depth guide, no longer hangs or crashes the editor: it is checked first and refused with a message that names the file (APP-231).

## [3.2.173] - 2026-12-02

### Fixed

- The film look effect Light Leak now shows at the default strength. Its wording said "subtle analogue accident", and with it a real picture showed a leak in only 1 of 4 pictures. It now asks for "a visible warm orange-red light leak washing over one side edge of the frame, like light getting into the film", with the subject and the middle of the frame kept clear, and avoids covering the subject, strobing and leaks on every edge (APP-219). A film look you have locked keeps the text it had when you locked it.

### Checked and not checked

- Checked: a new test for the wording; the full test suite passes and the typecheck passes.
- Checked live with real VEO Studio pictures (Nano Banana Pro, one night street scene, the effect alone at the default strength, the new text set in the shot prompt in the form the editor builds it): a warm leak along the right edge in 4 of 4 pictures, subject and centre clear, against 1 of 4 with the old wording.
- Not checked: the new text selected through the film look panel (the live test put the same text into the prompt); other scenes (a bright daytime scene); other picture models; the leak is strong on one edge in these pictures, so some people may want it gentler. Bloom was left unchanged: one extra "avoid" line tried for it made the pictures show an edge wash in 4 of 4, so it was dropped; its edge wash in about 1 of 4 pictures at the default strength remains.
## [3.2.172] - 2026-12-02

Promo Templates: a new page with six starter templates, a gallery, a live preview and MP4 export (APP-156). Unit-tested and seen in the browser pane. Checked in the packaged app (an isolated copy, real ffmpeg, no stand-ins): the gallery shows the six templates; Product Drop with a picture added exported in 19 s to a 1080 x 1920 H.264 MP4 of 15.00 s (the picture, the brand colour and the dark background read back from the video at the right places); Agency Showreel exported in 16 s to a 1920 x 1080 MP4 of 18.00 s; no partial file was left. Not checked: the other four templates exported from the package (they were rendered with real ffmpeg in node, one by one), your own photos, sound (there is none yet), the Mac build.

### Added

- A new page, Create > Promo Templates. It opens on a gallery of six starter templates: Product Drop, App Launch, Creator Intro, Agency Showreel, Local Business and Free Tool Launch (12 to 40 seconds, vertical or wide). Chips filter by category, a star keeps a favourite, the last eight you used are listed under Recent, and a card plays the template in a loop while the pointer is on it.
- Use template opens a form made from the template's fields (text, long text, price, colour, picture) next to a live preview with Play and a time slider. The preview and the video are drawn by the same code, so the video matches what you saw.
- Make the video asks where to save and writes an H.264 MP4 (1080 x 1920 or 1920 x 1080, 30 frames a second, no sound yet). It writes under a temporary name and moves the file into place when it is whole, so a cancel or a failure never replaces a good file. Add to the project puts the file in the media bin.
- The text is checked for contrast (4.5 to 1) with the colours you chose; text that cannot be read is listed and the button stays off until you change a colour.
- More templates can be added as JSON files in `src/promo/templates/`; a file with a mistake is left out and named in the console.

### Fixed

- A file that is not a picture, added to a promo, no longer leaves the export waiting for ever; the export names the field and asks for a PNG, JPEG or WebP file.

## [3.2.171] - 2026-12-02

Script Generator: the rest of the first mockup gaps (APP-222 to APP-225, part), shots a long chapter was missing (APP-230, part). Unit-tested (full test run passes) and seen on the dev server; not checked in the packaged app, and the project save/load and the desktop folder export were not run there.

### Added

- Steps 1 to 3: a side panel with the niche rules (Must and Never), the structure beats with their share ranges, the look line and the planned shots; the shot-count warning is a card with buttons (drop the YouTube extra, use a shorter structure, raise the length).
- Generator settings: an AI route card (the text model in use and a Test the model button; the MCP agent choice is shown as not built yet) and a Storage card (Export everything, Import a backup, Export a run as folder, and a setting that saves a copy of a run before Redo all with AI).
- Library: Used by runs on niches, structures and styles (each run opens the wizard); every style keeps its 900 variation look lines and lists them; a read-only list of what the checker looks at on the Extras tab. The built-in Library snapshot is larger (250 KB to 425 KB).
- Projects: a Publishing view in the project hub showing the YouTube metadata of an imported run with a Copy button per field; step 6 lists the extras; step 7 shows the target and offers Open the project, Open Storyboard, Open Publishing and Back to Runs after the import.

### Changed

- A chapter the model writes with fewer shots than planned is asked again for the missing shots (up to three extra requests); the app no longer cuts a chapter at 40 scenes (the cap is 150). This is why a 75-shot chapter came back with 40.
- Codes the app makes for bible items stay short (whole words, 30 characters at most).
- An already-seeded Library keeps its old styles; only a new or empty Library gets the 900 look lines.

### Not done

- Step 4 beats panel and live shot count; the Music styles tab, the preset replace flow and sample pictures of the Library; a separate New project in step 7; the MCP route.
- The app jumping to another workspace during an AI step (APP-228): cause not found.
- Bible names that differ from the research names; unused bible entries (APP-230).
## [3.2.170] - 2026-12-02

Caption looks and Reel Maker, on top of the Script Generator fixes of 3.2.167. The caption and Reel Maker changes below were already in the 3.2.167 package, whose notes list the Script Generator fixes only; this is where they are recorded (APP-155, APP-226).

### Added

- Promo templates, first steps (APP-156): a renderer for template layers (text and shapes, with a fade) and the template schema with its checks and loader are in the code. No screen uses them yet, so nothing changes on screen.

### Changed

- Eight caption looks now draw their Latin text in fonts that come with the app, so they look the same on every computer: Yellow Pop, Ember and One Word in Bebas Neue (instead of Impact), Typed in Courier Prime (instead of Courier New), Soft Serif and Cinema Low in Lora (instead of Georgia), Comic Shout in Comic Neue (instead of Comic Sans) and Pen Note in Kalam (instead of Segoe Print). This applies where captions are burned in from the Export page and in Reel Maker, and the caption look tiles on the Export page show the same fonts. The new faces are not identical to the old ones (Bebas Neue is narrower than Impact, Lora is another serif than Georgia), so these looks appear a little different. Lines in Urdu, Arabic and Persian are drawn as before. Caption files saved from the Voice page keep the Windows fonts, because they are opened in other programs.
- Caption files saved from the Voice page (ASS) now draw the rounded box of Pebble and Milk Card, and one clean box for the box looks that fade in (Dark Box, Light Box, Pen Note, Green Slate), sized by the desktop app from the look's font, as Export and Reel Maker already did. Without the desktop app a file keeps the plain box.

### Fixed

- Reel Maker no longer stops a whole reel when the free Edge voice service drops one request (it said "Line 1 could not be spoken ... closed the connection before sending audio"). A line that fails in a way that can pass by itself (a dropped connection, an empty answer, a timeout, a busy service) is tried again up to three times, waiting a little longer each time. A wrong key, no credit or a wrong voice name still fail at once and name the line (APP-226).

### Checked and not checked

- Checked: the full test suite passes (3153 tests, 3152 pass, 1 skipped, none fail) and the typecheck passes.
- Checked in the 3.2.167 package (a copy of it, run in an isolated profile, 12 of 12 checks): the five caption fonts reach the Export page's picker; five real exports from the page's own queue over a real VEO Studio clip drew their Latin lines in the new fonts (the caption area is 30 to 107 times closer to the picture made with the bundled fonts than to the one made with the Windows fonts); the Voice page's Save captions gave the drawn box for Pebble; a real Reel Maker reel (free Edge voice, four of four lines timed) drew Comic Shout in Comic Neue. The Nastaliq size and Persian were looked at on real clips and left as they were.
- Checked in this package (3.2.170, a copy of it run in an isolated profile): the same 12 of 12 checks and a real Reel Maker reel with Comic Shout drawn in Comic Neue.
- Not checked: the Reel Maker retry beyond unit tests (the service cannot be made to drop a request on purpose); macOS; the looks that use Consolas, Trebuchet MS, Palatino Linotype or Verdana keep those Windows fonts (no stand-in comes with the app).

## [3.2.169] - 2026-12-02

### Changed

- No separate release notes were written. The changes of this build are listed in the releases around it.

## [3.2.168] - 2026-12-02

### Changed

- No separate release notes were written. The changes of this build are listed in the releases around it.

## [3.2.167] - 2026-12-02

Script Generator: fixes from a first run with a real model (APP-227, APP-229, APP-230) and Fix and Fix all in step 5 (APP-221). Unit-tested and seen on the dev server with a stand-in for the model; not checked in the packaged app.

### Added

- Step 5: a Fix or AI Fix link on each message the checker can repair, and Fix all above the errors. No model is needed for tags with spaces (they get hyphens) and for a "high" rating that rests on one weak source (it becomes "medium"; the same Fix link is on step 2). The text model is asked to rewrite one shot prompt that is over 40 words or that shows an unseen figure with no limit phrase; a bad answer changes nothing and says why. Fix all stops at the first failure.

### Changed

- The research draft writes source tags in lower case with hyphens.
- The built-in Script Generator Library is also loaded when the Library already holds items you made yourself; your items are never overwritten.

### Fixed

- Step 6: Draft YouTube metadata with AI no longer asks "Replace it?" when nothing is written yet; the unanswered question was why the draft seemed to do nothing.
- The test that reads the real generator folder accepts structures with 3 beats (GEN-040).

### Not done

- The app jumping to another workspace while an AI step runs (APP-228): cause not found.
- The model giving too few shots for the plan, bible names that differ from the research, and Fix links for those (APP-230).

## [3.2.166] - 2026-12-02

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.165] - 2026-12-02

### Fixed

- The historical starter "Relic or object" no longer invites the video model to add a hand. Its note now says the object lies completely still, nobody touches it, no hand, fingers or person enters the frame, and only the camera moves (APP-214).

### Checked and not checked

- Checked: the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live with real VEO Studio clips (Nano Banana Pro pictures, custom video model, one render each, no auto-refine): with the old note one clip of a bronze coin showed a hand lifting it; with a first reworded note the coin clip was clean but a dagger clip still showed a hand although its starting picture had none; with the note now in the starter, two dagger clips showed no hand and a steady push-in.
- Not checked: the starter used through the app screen (the live test set the same note on the shot through the tool); other objects and scenes; other video models. Three objects and four clips in all, so it lowers the chance of a hand but cannot rule it out.

## [3.2.164] - 2026-12-02

Script Generator: the Runs page shows the check and the import, and step 5 lists what the checker looks at (APP-220, APP-221). Unit-tested and seen live on the dev server; not checked in the packaged app.

### Added

- Runs page: columns for the step reached, the check result (errors and warnings) and whether the run was imported into a project; search, niche and state filters; Duplicate. The intro text no longer says the check, extras and import come later.
- Step 5: a list of what the checker looks at; a Package box with the things left to do by hand; Export as folder, which writes the package files into a new folder named after the run; a "Go to step" link on every error and warning.

### Changed

- Step 5 shows the preset warnings as "not one of the app's preset ids (Library > Shot presets)" instead of naming the old PRESET_IDS.md file. The checker itself is unchanged.

### Not done

- The AI Fix and Fix all buttons of step 5 are not built yet (APP-221).

## [3.2.163] - 2026-12-02

### Changed

- This version number was reserved or skipped. No build was released under it.

## [3.2.162] - 2026-12-02

### Fixed

- The film look effects Bloom and Halation now show in the picture. Their wording was so gentle ("gentle glow, controlled", "warm halation glow bleeding around bright edges") that a picture model drew nothing different from the plain picture. The texts now say what must be visible: Bloom, "bright lights, neon signs and street lamps glow with a luminous halo that spreads into the surrounding darkness"; Halation, "a glowing orange-red fringe around every bright light and bright edge", and its avoid list now also says "an orange cast over the whole picture". The Vignette text was already working and is unchanged. A film look you have locked keeps the text it had when you locked it (APP-215).

### Checked and not checked

- Checked: a new test for the new wording; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live with real VEO Studio pictures (Nano Banana Pro, one night street scene, the effect alone at the strongest setting, measured and looked at): with the old wording Bloom and Halation looked like the plain picture (the ring around the brightest lights 76 to 91, as plain pictures 86 to 88); with the new wording the ring is 127 to 129 for Bloom and 116 to 121 for Halation, and the pictures show glowing halos round the lamps and neon signs. Stacked together (Bloom, Halation and Vignette) all three show: glowing lamps, much darker corners (0.11 of the centre against 0.45 to 0.52 plain) and a warm cast.
- Not checked: other picture models (only VEO Studio Nano Banana Pro); other scenes (a bright daytime scene may show these effects less); the optical looks Lens Flare, Anamorphic Flare, Light Leak, Soft Glow and Bokeh, which were not tested and keep their wording; the orange-red fringe of Halation is less distinct than its glow.

## [3.2.161] - 2026-12-02

The Script Generator Library is filled from the start (APP-218). Unit-tested and seen live on the dev server; not checked in the packaged app.

### Fixed

- Script Generator: the Library was blank on a fresh install until the old generator folder was imported by hand. The app now carries a snapshot of that folder (26 niches, 22 structures, 100 styles, 20 variations, 1 extra) and loads it once, the first time the Library is opened empty. What you edit stays yours, a later import from the folder never overwrites it, and a Library you empty by hand is not refilled. Four lines of text that still said steps were coming later now describe the current version.

### Added

- `node scripts/build-script-generator-seed.mjs` rebuilds the snapshot (`src/scriptgen/seed/librarySeed.json`) from the generator folder.

## [3.2.160] - 2026-12-02

### Changed

- No separate release notes were written. The changes of this build are listed in the releases around it.

## [3.2.159] - 2026-12-01

Two caption looks with rounded corners (APP-155). This package is built from main after the merge of PR #177, so it also contains the changes listed under 3.2.158, 3.2.157 and 3.2.156. Another session's build took the number 3.2.158 at the same time, so this one is 3.2.159.

### Added

- Two caption looks with a rounded box, 35 looks in all: **Pebble** (a dark slate box, white text, an amber word sweep) and **Milk Card** (a cream box, dark text, a pink word sweep). On the Export page and in Reel Maker the box is drawn as one rounded shape round the line, sized from the line's measured width, so the corners are round and the padding is even. A line the app cannot measure keeps the square box of the other box looks: Urdu, Arabic and other right-to-left lines, a line too wide for the picture, and the subtitle file the Voice page writes for other editors. The picker tiles show the round corners. These two looks only fade in (no pop, slide or typewriter), because the box is a shape behind the line (APP-155).

### Checked and not checked

- Checked: 14 tests with the real ffmpeg (both looks at 1080x1920 bottom, middle and top and at 1920x1080 bottom: the box lies round the letters with even padding at the sides, above and below, and its corners are round; an Urdu line keeps the square box; the look through the real Export render); a Pebble Urdu frame was looked at. Unit tests 3031 of 3034 (1 skipped, the 2 known script-generator failures); type check clean.
- The first build of this version did not start: the rounded-box measuring needs opentype.js, which was listed under devDependencies, so it was left out of the packaged app and the main process stopped on an Error dialog before a window opened (the tests, run in the source tree, passed). The packaged check caught it. It is fixed in this version (opentype.js is a dependency, the measuring loads it only when a line is first measured, and a test now fails when the main process requires a package that is not packaged). Main as merged in PR #176 has the same fault; this version is the fix (APP-217).
- Checked in the packaged 3.2.159 app (an isolated copy, `app.asar` sha256 `932dd9729caf7be6`, 477 files, ProductVersion 3.2.159.0; the real export call, frames measured): it starts; a caption look is burned in and the plain line is not drawn as well; Urdu with a look reads right to left, Latin left to right, also with the glow look Tube Light; Pebble on a Latin line has round corners (none of the four corner pixels of its bounding box is the box colour) and on an Urdu line keeps the square box; the plain text line and every look export with the app's temp folder named O'Brien's temp, and no work folders are left behind.
- Not checked: Milk Card in the packaged app; the picker tiles on screen; Reel Maker with a rounded look; subtitle clips made by the app's own Subtitles tool; a bundled Arabic font drawn in the packaged app by the looks of 3.2.156.

## [3.2.158] - 2026-12-01

### Added

- The filming tool (`project_generate_shot_videos`) takes an `autoRefine` argument. `false` renders each shot once; `true` lets the editor review each clip and re-render it up to three times. It applies to that one call only: the editor's own "continuity auto-refine" setting for filming is put back afterwards, also when the render fails, and the result says which value was used. Leaving it out changes nothing. The storyboard image tool has had such an argument for a long time, but it changes the setting of the open project and leaves it changed (APP-216).

### Checked and not checked

- Checked: a new test (off for one call and the setting back afterwards, left out changes nothing, a failing render still puts the setting back, asking for what is already set changes nothing); the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build on your profile with a real VEO Studio clip: the editor's saved setting for the project read on before the call, off during it, and on again after it; the clip came back ok:true in 206 seconds with a single render, and the result said autoRefine false.
- Not checked: the call without the argument on a real clip (covered by the test only); the storyboard image tool still leaves its setting changed (not part of this change).

## [3.2.157] - 2026-12-01

### Fixed

- A finished render no longer reports "failed". The editor shows lines such as "Shot 1 auto-refined to 85% filmed continuity after 3 passes" in the same banner as errors, and the editor tools read that banner as an error, so every refined filming (and every refined storyboard frame) came back as `ok:false` although the clip or frame was saved. These status lines now show in the banner without counting as errors, and a status line clears only itself, never a real error (APP-213).
- A motion prompt or camera movement set through the editor tools now replaces the prompt that an earlier filming refinement kept on the shot. The Filming page already cleared that kept text when you edited the prompt or chose another movement; the tool path did not, so the refined text of the last render silently won over the new prompt (APP-213).

### Checked and not checked

- Checked: a new test (a new motion prompt or movement clears the kept refinement; the same prompt or an edit of something else keeps it); the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build on your profile with real VEO Studio clips: a shot carrying a stale refined prompt was filmed and kept using it; after a new prompt was set through the tool, the next clip followed the new prompt (the woman raised a hand and waved, as written) and the stored prompt held the new text and none of the stale text.
- Not checked: the status-line fix with a real refinement (the refinement did not run during the live clips of this session, so no "auto-refined" line appeared; the fix was read in the code and every clip came back ok:true); the tool still has no option to switch the filming refinement off for one call (APP-216).

## [3.2.156] - 2026-12-01

Urdu and Arabic caption lines are drawn in the bundled Arabic fonts by the looks that lack Arabic letters (APP-155). Everything else is as in 3.2.155 (Export captions, the three glow looks, the apostrophe fix).

### Added

- Nine caption looks whose own font has no Arabic letters (Yellow Pop, Ember, Typed, Soft Serif, Cinema Low, Comic Shout, One Word, Sunrise and Gold Serif) now draw Urdu and Arabic lines in the bundled open-licence fonts when you burn captions in on the Export page or in Reel Maker: a line with an Urdu-only letter in Noto Nastaliq Urdu, any other Arabic or Persian line in Noto Naskh Arabic. Before, the renderer picked a substitute face, and Typed pulled the letters apart. The Noto fonts draw about 1.7 times smaller than Segoe UI at the same size (libass sets the size from the font's whole line height), so the line is drawn at 1.7 times (Naskh) and 2.2 times (Nastaliq, chosen by eye) the look's size. Latin and Hebrew lines, the looks whose own font has Arabic letters, the three box looks (Terminal, Pen Note and Green Slate, which show stray blocks under the box with Arabic letters from another font, APP-211) and the Voice page's ASS file are written exactly as before. On the Export page the picker says "Urdu and Arabic: drawn in a bundled Arabic font" for these looks, and Typed is no longer dimmed there.

### Checked

- Unit tests: 3016 of 3019 pass, 1 skipped; the 2 that fail (APP-153) read the real script generator folder and fail the same way on main. Type check clean.
- By the author of the change: all 12 affected looks burned with the real ffmpeg at 1080x1920 with an Urdu and an Arabic line, before and after, and looked at: Arabic reads clean in Naskh, Typed no longer pulls the letters apart, Urdu in Nastaliq is the authentic hand and the highlight sweeps through it, but it is narrower and smaller than Segoe UI. A real-ffmpeg test (`electron/caption-arabic-fonts.test.js`) checks that the bundled font changes the picture for the nine looks, that the other cases are pixel for pixel unchanged, and that the first word stays at the right in Urdu and Arabic and at the left in Latin.
- Added after the package was built: the packaged build (`release-3.2.156`, unpacked, `app.asar` sha256 `d68fe0bae6f65c360a9128ad2458ca25e7f74f0053643083d9fe3d44a4998802`, 477 files, the 7 caption fonts in `resources/fonts/captions`) run in isolation with its own profile folder. General checks, 8 of 8: it reports 3.2.156, opens on the Dashboard with a local session and no cloud sign-in, its tool API answers with 670 tools, the voice history store works, `landing-en.html` and `datenschutz.html` read from inside the package show the postcode 89081 and not 898081, and no process of the build is left running. Caption export through the real export call of the packaged app (640x360 test project, subtitle clips shaped like the app's own, the package's own ffmpeg): Typed and Sunrise with an Urdu line and with an Arabic line, 4 of 4 drew the bundled font. In each case the exported picture was compared in the caption area with two references made by the package's ffmpeg from the same captions with the bundled fonts on and off, and was 8 to 11 times closer to the one with the fonts (a pixel difference of 21,000 to 32,000 against 203,000 to 259,000).

### Not checked

- The real picker with its layout; the Nastaliq size on real clips or with the Customise size slider; Persian by eye; a Reel Maker render with Urdu in the packaged app (only the Export page was run). Not done, your choice: Latin stand-ins for Impact, Georgia, Comic Sans, Segoe Print and Courier New. Still open on APP-155: rounded boxes.

## [3.2.155] - 2026-12-01

### Added

- Burn captions in Export. The Export page has a "Captions" control in the Overlays section: none (the plain text lines, as before) or one of the 33 caption looks, with a picker and the customise drawer, and a note that counts the subtitle clips on the timeline that will be burned in. The subtitle clips are drawn in the chosen look, with the word highlight, instead of as plain text lines (they are not drawn twice). It is for video files with the FFmpeg engine. A word's place on the timeline follows its clip, so dragging a subtitle clip moves its words; text you edited keeps your words, spread evenly over the clip (the highlight is then approximate); exporting a part of the timeline keeps each caption on its words (APP-155). This was already inside the 3.2.154 package, whose notes did not list it.
- Three glow caption looks: Tube Light (cool blue glow, cyan word sweep), Soft Halo (white glow, plain, fades) and Lantern (amber glow, warm word sweep), 33 looks in all. A glow look burns about 3 times slower than a plain look (APP-155).

### Fixed

- Titles and subtitle lines now export when the temp folder's path has an apostrophe (for example C:\Users\O'Brien). The apostrophe was dropped from the path of each text line's file and ffmpeg could not find it. The text files now sit in the render's own work folder and are used by a short name (APP-210).
- The caption fonts are found wherever the app is installed: the same apostrophe problem broke the folder of bundled caption fonts in the subtitle filter. Reel Maker's burned-in captions use the same way (APP-155).

### Checked and not checked

- Checked: the real-ffmpeg end-to-end tests of Export captions (a look is burned in and the plain line is not drawn as well; Urdu in reading order; a part-range export keeps captions on their words; an apostrophe in the temp folder, with and without a look; no subtitle clips gives the plain export); and the same Export checks in the 3.2.154 packaged app.
- Checked in this packaged build (an isolated copy, real export call, frames measured): a caption look burns in and the plain line is not drawn as well; Urdu with a look reads right to left and Latin left to right; the glow look Tube Light draws and keeps the same order for Latin and Urdu; the plain text line and the looks export with the app's temp folder named O'Brien's temp, and no work folders are left behind; the bundled fonts folder (7 fonts, licences, manifest) is in the package.
- Not checked: subtitle clips made by the app's own Subtitles tool (the test clips are shaped like them); the timing of a part-range export in the packaged app; a bundled font drawn by a look (none uses one in this build).

## [3.2.154] - 2026-12-01

### Added

- A character's notes now reach the prompts. Each character has a switch, "Use these notes when drawing and filming", in the Character panel and in the Concept step list. It is off until you turn it on, so existing projects and characters render exactly as before. When it is on: the **do and don't rules** go into the character's own picture prompt and into the picture prompt of every shot the character is in ("Rules for Mira: never smiles"); the **design notes** go into the character's picture prompt; the **gestures** and the **personality** go to the writer of the shot's motion prompt ("Mira plays it: guarded; her gestures: touches her ring when she lies"). The full text of each note is used. Backstory, goals and arc stay on the sheet, and a voice-only character is never drawn or filmed from these notes. The agent tools can read and set the switch (APP-205).

### Checked and not checked

- Checked: tests for the helper (switch off adds nothing, the reference picture lines, the shot rules in the shot order with project names and once per character, voice-only characters, the motion lines, long notes not trimmed); the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project, no credits spent: a fake key and an interceptor answered the image and text requests before they left the computer, so the real prompt text could be read): with the switch on, the character picture prompt contained the design notes and the rules, the shot frame prompt contained the rules line, and the motion writer prompt contained the personality and gestures; with the switch off, none of the three contained any of these notes. The switch shows in the Concept step list, starts off, and turning it on is saved in the project.
- Not checked: how the image and video models respond to these lines (no real picture or clip was made); the switch in the Character panel's Bio tab on screen (the code is the same as the list's; the Concept step list was checked); an existing project package from the script generator (the package does not carry the switch).

## [3.2.153] - 2026-12-01

### Added

- A switch "Use the open project's film look" on the Make Image and Make Video pages. It is off by default. When it is on and a project with a film look is open, that film look (the locked text, if the look is locked) is added to the style of what you make on those pages, the way Project work does it. The line under the switch says what will be added, or why nothing will be (no project open, or the project has no film look). The choice is remembered and is shared by both pages (APP-206, part C).

### Checked and not checked

- Checked: tests for the remembered choice (off by default, no storage, a storage that throws), the added text (off, on, no look, strength 0, a locked look) and the note; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project with an Amber and Bloom film look): the switch is off by default on both pages; on Make Image the final prompt has no film look while it is off and gains the film look text when it is on; the choice is remembered and shared between the two pages.
- Not checked: the film look text in a real Make Video generation (the final video prompt is built when you press generate, and a real clip spends credits); whether the film look survives the continuity refinement calls in Project work (still open, plan 45); a picture or clip made with the switch on.

## [3.2.152] - 2026-12-01

The caption picker has ten more looks, 30 in all, and the imprint shows a five-digit postcode (APP-155, APP-174). Everything else is as in 3.2.151.

### Added

- Ten more caption looks, 30 in all, with our own names: Sunrise, Ocean Calm, Violet Glow, Newsroom, Plain Yellow, Pen Note, Green Slate, Gold Serif, Hot Pink and Centre Stage. Each was burned with a Latin, an Urdu and an Arabic line through the real ffmpeg and all 30 pictures were looked at: the word order is right in all of them. The Urdu and Arabic flags are "good" for six (Ocean Calm, Violet Glow, Newsroom, Plain Yellow, Hot Pink and Centre Stage, whose fonts have Arabic letters) and "fallback" for four (Sunrise, Pen Note, Green Slate and Gold Serif, where a substitute face is drawn); none is "avoid". The names were checked so that none copies a reference style's name (one was changed, and so were three older ones) (APP-155).

### Fixed

- The postcode in the imprint block of the footer (shown on every landing and legal page, in German, English and French) and in the privacy statement read "898081 Ulm", six digits. It is "89081 Ulm" now. The contact texts keep "Berlin · Remote" (APP-174).

### Checked

- Unit tests: 2971 of 2974 pass, 1 skipped; the 2 that fail (APP-153) read the real script generator folder and fail the same way on main. Type check clean.
- By the author of the caption looks: the real-ffmpeg word-order test (`electron/caption-rtl.test.js`) now covers every look that sweeps a highlight (16 of the 30); the picker with 30 tiles and a note on each new one was checked in the browser pane. For the postcode: a test that both pages name the same five-digit postcode, and five pages (landing in German, English and French, contact, privacy) seen in the browser pane from the dev server.
- The packaged build (`release-3.2.152`, unpacked, `app.asar` sha256 `834c2349168ce559f17f8073a8e29c11999835219c3cda9f7bbc3b6082ac97e6`) run in isolation with its own profile folder: it reports 3.2.152, opens on the Dashboard with a local session and no cloud sign-in, its tool API answers with 670 tools, the voice history store saves, lists, reads back and clears a clip, `landing-en.html` renders from inside the package, and the footer of `landing-en.html` shows "89081 Ulm · Deutschland" and `datenschutz.html` "Gaertnerweg 15, 89081 Ulm, Deutschland", with no "898081" on either; no process of the build is left running. In the first run the check of `landing-en.html` found the page not yet loaded after a fixed 3-second wait (6 of 8 checks); the same checks passed 8 of 8 on a second run (the heading appeared after 0.7 seconds) and the shorter set passed 6 of 6 twice more. I did not find out why the first run was slow.

### Not checked

- The ten new looks in a packaged build or on a real clip (the pop, box and plain looks were checked by eye, not by the sweep measurement; the package was only started and its pages read, so the picker was not opened in it). Not in this build: the bundled caption fonts (PR #160, on main after this package was built, for the next package), canvas-only looks (glow, rounded boxes) and "Burn captions" in Export (APP-155).

## [3.2.151] - 2026-12-01

### Changed

- A locked film look is now frozen. When you lock it, the project stores the finished look text, and that text is what goes into every picture and video prompt while it is locked. A later version of the editor that changes the wording of a look can no longer change a locked project. If the library text now differs from the stored text, the Film look panel says so and offers "Refresh from library". A project locked in an earlier version stores its text the first time it is opened (APP-206, part A).
- Optical effects (Bloom, Halation, Vignette and the rest) now stack: up to three at once, where only one was allowed. Choosing a fourth replaces the oldest, clicking a chosen tile removes it, and the clash warnings still apply. The other layer types still keep one each, and the five-layer cap stays (APP-206, part B).

### Checked and not checked

- Checked: new tests for the frozen text (kept when the library changes, reported as changed, refreshed, stored for an old locked project, dropped on unlock) and for three stacking optical effects; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project): a project locked with an older stored text keeps using it; the panel shows the library-changed message with a Refresh button, and Refresh brings the current text and removes the message while the look stays locked; asking for four optical looks keeps three; unlocking uses the library text and locking again freezes it.
- Not checked: a real picture or video made with three stacked effects (it spends credits, so no one has seen whether the models draw three effects well); the app version is not stored with the locked text (only the text itself); part C (the standalone pages) is not built yet.

## [3.2.150] - 2026-12-01

### Added

- A "Broad genres" group of 10 chips on the World page genre picker: Thriller, Action, Adventure, Comedy, Drama, Romance, Horror, Sci-fi, Fantasy and Crime. They head your own starter list, and each still picks the camera starters of its family (Comedy and Musical have no starters). Also new: Noir (with Crime and noir), Epic and Historical drama (with Historical and period), Folklore (with Fantasy) and Musical (with Music and performance). The genre picker now has 150 chips in 15 groups. The Popular tab is unchanged (APP-204).

### Changed

- Plan 30 and the APP-119 tracker row no longer say "planned" and "not started".

### Checked and not checked

- Checked: tests for the new counts and for the camera starters each new chip reaches; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project): the World page genre picker shows the "Broad genres" tab with Thriller, Action and the rest; picking Thriller selects it; Folklore is in Fantasy, Musical in Music and performance, Noir in Crime and noir, Historical drama in Historical and period.
- Not checked: the camera starters offered on the Filming page after picking a broad chip on screen (only the unit test); the compact era ranges and genre pictures were not built.

## [3.2.149] - 2026-12-01

Burned-in captions: lines in Urdu, Arabic and Hebrew now read right to left, and the caption picker says which looks suit Urdu and Arabic (APP-208, APP-155). Everything else is as in 3.2.148, which also carries the request-bridge fix of APP-207. Unit-tested, and checked by its author with a real ffmpeg render; see Checked and Not checked.

### Fixed

- Burned-in captions put the words of Urdu, Arabic and Hebrew lines in the wrong order: each word was shaped correctly, but the sentence read left to right and the highlight swept from the wrong end. The caption style told the renderer to read left to right (the ASS `Encoding` field was 1). It works out the direction from the text now (`Encoding -1`), and a line that is mostly Arabic-script or Hebrew starts with an invisible right-to-left mark, so a line that starts with a Latin brand name still reads right to left. Latin and Hindi captions are unchanged. It reaches the Voice page's ASS export and the burned-in captions of Reel Maker (APP-208).

### Added

- Caption looks carry a flag for Urdu and Arabic text, decided by burning real Urdu and Arabic lines through ffmpeg for all 20 looks and looking at contact sheets: 12 looks are "good" (their own font has Arabic letters: Segoe UI, Arial), 7 are "fallback" (Impact, Georgia, Comic Sans and Consolas have none, so a substitute face is drawn: joined and in the right order, but not the look's own letters), and 1 is "avoid" (`typed`, Courier New: the letters are pulled apart). A consistency check refuses a "good" look whose font has no Arabic letters. The picker has a toggle "Urdu, Arabic or Persian captions": it shows an Urdu sample on the tiles and a note on each look, dimmed for "avoid" (APP-155).

### Checked

- Unit tests: 2964 of 2967 pass, 1 skipped; the 2 that fail (APP-153) read the real script generator folder and fail the same way on main. Type check clean.
- By the author of the change: a test with the real ffmpeg (`electron/caption-rtl.test.js`) puts a Latin first word at the left and an Urdu, an Arabic and a mixed Latin and Urdu line at the right, for the styled looks and the original look; it failed on the old code and passes on the fix. The picker toggled in the browser pane: notes on all 20 tiles, the Urdu sample, right-to-left direction, "typed" dimmed.
- The packaged build (`release-3.2.149`, unpacked, `app.asar` sha256 `e4820394de77acdd57f0773001169c4edbe39a8230214c5aaf96964bb9b036a2`) run in isolation with its own profile folder: it reports 3.2.149, opens on the Dashboard with a local session and no cloud sign-in, its tool API answers with 670 tools, the voice history store saves, lists, reads back and clears a clip, a website page from inside the package (`landing-en.html`) renders with no language switch, and no process of the build is left running. 6 of 6 checks. The asar holds the new picker text and the request-bridge code.
- Added after the package was built, by another session (`qa-reports/urdu-captions-packaged-qa.md`): the same package run in an isolated profile made a Reel Maker reel in Urdu with burned-in captions (the real Edge Urdu voice, four lines voiced and timed; only the writing model was stood in, so nothing was spent). It is 1080x1920 and 13.87 s. In all 15 measured frames that show both the already-said words and the words still to come, the said words are on the right, and two frames looked at by eye read right to left, both the caption bar and the Urdu on the card.

### Not checked

- The Voice page's own ASS export from the packaged app (same builder, covered by the real-ffmpeg test; it needs the native save dialog); Arabic and Hebrew by eye in the packaged app (only Urdu was run there; the rule is tested for all three); caption looks other than Dark Box in the packaged app; Persian and Hebrew by eye (the rule is tested, only Urdu and Arabic were looked at in the picker work). Still open on APP-155: bundled fonts, more looks, and "Burn captions" in Export.

## [3.2.148] - 2026-12-01

### Fixed

- Two genre-to-camera starters no longer go against the genre plan. The fantasy starter "Transformation" (a character changing, which video models draw badly) is replaced by "Floating citadel" (extreme wide, crane up, 24 mm). The historical starter "Manuscript or artifact", which pushed in so writing could be read, is now "Relic or object", a push onto an old object with no text. The starter ids `fantasy-transformation` is gone and `fantasy-citadel` is new; `historical-artifact` keeps its id (APP-203).

### Changed

- This build also carries the request-bridge change merged before it (the upload read stream is closed before its temp file is deleted, APP-207).

### Checked and not checked

- Checked: a new test that no starter asks for a transformation or for text to be read; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project): the Cinematic preset list on the Filming page shows "Floating citadel" and "Relic or object" and no longer shows "Transformation" or "Manuscript or artifact"; choosing "Floating citadel" on a shot set extreme wide, crane up and 24 mm.
- Not checked: how a video model draws the two new starters (no video was generated; this spends credits).

## [3.2.147] - 2026-12-01

### Fixed

- Reel Maker, "From a website" now reads ordinary websites in the desktop app. Before, the desktop request bridge answered "Remote host is not allowed" for any site that is not one of the provider hosts, so the tab could not read python.org or obsidian.md. The page is now read by a small reader in the main process: https only, no user name or port, a website name and not an address, only public addresses (checked on the real connection, so a private network or a local address cannot be reached), at most 5 redirects that are each checked, 15 seconds, 1.5 MB, and only HTML or plain text. The request bridge and its list of provider hosts are unchanged (APP-202).

### Changed

- This build also carries the website changes merged before it (APP-180, APP-181, APP-182): the numbers block shows true facts, the English and French landing pages share one page, and the web login says the desktop app is free. Another session's package 3.2.146 has the same website changes in its own changelog text; this build does not contain that package's version bump.

### Checked and not checked

- Checked: 7 new tests for the page reader (private, loopback and link-local hosts, redirects to http or to a private host, redirect loops, error pages, non-HTML types, the size limit, the timeout); the typecheck passes; in node against the real network the reader read python.org, obsidian.md and sublimetext.com and refused http, 127.0.0.1, localhost and an image.
- Checked live in the packaged build (isolated profile, tag v3.2.147, commit ca65e93; app.asar sha256 768ff526...0c88, 12,912 entries, 462 files, isexe present, ProductVersion 3.2.147.0): the Reel Maker website tab read python.org and obsidian.md for real (title, description, headings, keywords; no stand-in for the page request) and refused http://, 127.0.0.1 and localhost with a clear message.
- Not checked: the private-address and redirect refusals through the packaged app (they are unit-tested and were run in node against the real network, but the screen refuses those addresses before the main process is asked), a site that blocks the reader (HTTP 403), real model replies for the ad script, and the QA copy (it still holds the build someone last copied there; this package was not copied).

## [3.2.146] - 2026-12-01

The website pages inside the app package: the numbers block shows true facts, `landing-en.html` and `landing-fr.html` are the landing page in one language, and the web studio login says the desktop app is free. Everything else is as in 3.2.145. Unit-tested, and checked live in Chrome from the dev server; see Checked and Not checked. Packaged and tagged (`v3.2.146`) on 2026-12-01; its notes are entered after 3.2.147 had been packaged, and everything in it is also in 3.2.147.

### Changed

- The numbers block on the landing page and on `portfolio.html` showed "120+", "48h" and "92%" under the labels "Open-source license", "Mandatory cloud accounts" and "Local-first workflow". It shows "GPL-3.0", "0" and "Yes" ("Ja", "Oui") now. The licence is the one in `package.json`, and "0" is true for the desktop app: it starts a local session and only the web build asks for a login (APP-182).
- `landing-en.html` and `landing-fr.html` are the landing page of `landing.html` in one language each, with no language switch, instead of two pages of their own about a commercial production studio (APP-181). All three addresses tell the same offer, the free open-source app, with the same texts; their titles and descriptions are the open-source ones.
- The login page of the web app says "The desktop app is free and open source and needs no login. This web app needs a login: ...", keeps what it says about the web app's trial, licence and credits, and links to the free desktop app. The "Open Billing" buttons of `pricing.html` say "Web studio billing" (APP-180). The payment settings are not changed.

### Checked

- Unit tests: 2949 of 2953 pass, 1 skipped; 2 fail (APP-153: they read the real script generator folder and fail the same way on main) and one file, `electron/secure-network-proxy.test.js`, failed on an EPERM on its temp file after a test had ended and passed in one of two reruns (APP-207; nothing under `electron/` changed). Type check clean.
- In Chrome from the dev server (15 checks): the numbers block in English, German and French and after switching the language; `landing-en.html` and `landing-fr.html`, each with nothing saved and with each language saved, have exactly the text of `landing.html` in their language, no switch and no page errors; the pricing buttons. The login text and link were read from the component on a throwaway page.
- The packaged build, run as an isolated copy with its own profile and connection file (10 checks): it starts, reports 3.2.146, opens on the Dashboard with a local session and no cloud sign-in, and offers 670 tools; the voice history store saves, reads back and clears; the website pages opened from inside the package are right: `landing.html` with French saved (GPL-3.0 / 0 / Oui, the switch is there), `landing-en.html` with German saved (English, no switch, the price cards of the free app, no old studio text), `landing-fr.html` (the same text as `landing.html` in French, no switch) and `pricing.html` (both buttons say "Web studio billing"). (Added after the build; the notes inside the package do not have this line.)

### Not checked

- The web login in the web app's own flow (the dev server sets a local user), a deployed web app, and the French and German wording by a native reader.

## [3.2.145] - 2026-12-01

### Fixed

- The Director's camera words now set the Filming movement dropdown. "dolly in", "dolly out" and "handheld" choose the matching preset and write the same line the dropdown writes ("Camera movement: slow dolly in."); "static" sets No Movement. Before, the words went in as free text ("Camera: dolly in") and the dropdown stayed on No Movement while the text moved. The words pan, tilt, tracking, crane and drone do not say a direction, so they stay free text as before (APP-193).

### Checked and not checked

- Checked: a unit test for all seven words (and a capital-letter spelling); the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, test project): the Director tool wrote six shots; the shot list shows the preset and motion line for static, dolly in, dolly out and handheld, free text for pan and tracking, and the Filming page shows the motion line for the dolly-in shot.
- Not checked: whether a locked-camera sentence for No Movement helps a video model (it needs a real video generation and spends credits, so nothing was changed there); the Director run by the Gemini Director button (same code, no key used); the dropdown's selected label on screen (the stored preset was read, not the label).

## [3.2.144] - 2026-12-01

### Added

- My lenses on the Make Image page. The lenses you saved on the storyboard are now offered in the lens list there, and the "+ Add my lens" and "x Remove" control sits under the Lens card. A lens saved on one page shows on the other. The lens card shows the generic lens picture, "My lens" and a dash for the focal length when the lens is one of yours (APP-201).
- Restoring an image from the history whose saved lens was removed since now sets the lens to Auto instead of an unknown lens.

### Checked and not checked

- Checked: unit tests for the card text of a saved lens and for the history fallback; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Checked live in the packaged build (isolated editor, no project open): the Make Image page shows "+ Add my lens" under the Lens card; a lens saved earlier (as the storyboard would) is listed in the lens modal and selecting it shows its name, "My lens" and a dash; adding a lens on the page saves it and selects it; removing it puts the lens back to Auto Lens.
- Not checked: the other direction on the storyboard page (it reads the same saved list, but was not opened); that a saved lens text reaches the image prompt (read in code, not generated); restoring a history entry in the app (only the unit test). No image was generated (it would spend credits).

## [3.2.143] - 2026-12-01

### Fixed

- Fade to White no longer ends with a sudden jump. The white veil used to rise to 70 percent and vanish in one frame when the next shot arrived; it now rises to 70 percent in the middle and falls back to nothing as the next shot comes in. The preview and the exported video use the same curve (APP-200).

### Checked and not checked

- Checked: a real ffmpeg export of a blue clip into a red clip, with the colours just before and just after the end of the transition no more than a small step apart; the other five transitions are unchanged and their export tests still pass; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Not checked: the preview on screen (the change is one line in the preview and was read, not watched); the exported look on real footage.

## [3.2.142] - 2026-12-01

### Fixed

- The exported video now draws Fade to White, Dip to White, Zoom In, Glitch Cut, Lightning Flash and Film Burn the way the preview does, instead of a plain cross fade (APP-197). Fade to White and Dip to White lay a white veil over the picture; Zoom In pushes into the old picture while the new one fades in; Glitch Cut shakes both pictures sideways and flashes lightly; Lightning Flash cuts through a bright white flash; Film Burn washes the frame in a warm orange burn.
- The export check no longer says that Swipe Left, Whip Pan, Push Up and the other sliding transitions are exported as a cross fade; they have been drawn since 3.2.138. It now notes only a transition kind the export does not know.

### Changed

- The transition tiles no longer carry the line "the exported video draws it as a cross fade".

### Checked and not checked

- Checked: a real ffmpeg export of a blue clip into a red clip for each of the six, with the colour of the frame before, in the middle of and after the transition; frames of Film Burn, Lightning Flash and Zoom In were looked at; the full test suite passes (two known tests that read the live generator folder still fail) and the typecheck passes.
- Not checked: an export from the Export page of the packaged build (the tests use the classic export path; the Export page uses the same graph code); the look of Glitch Cut, Fade to White and Dip to White on real footage; a transition on a clip that is also zoomed or moved by keyframes.

## [3.2.141] - 2026-12-01

### Added

- Pictures for the 13 shot types and 8 lenses that had none (APP-199). The shot type picker no longer shows "No Image" tiles for Medium Close-Up, Big Close-Up, Medium Long, Two-Shot, Group, Profile, Insert, Reaction, Environmental Portrait, Frame Within Frame, Dirty Single, Knee-Level and Waist-Level. The lens picker and the Project Hub lens chips show a picture of their own for 20, 28, 40, 65 and 70 mm, 100 mm macro, 200 mm and the 8 mm fisheye (the picker used the generic lens picture before).
- A script that made them, `scripts/look-tools/generate-camera-pictures.mjs`, with the picture descriptions in `cameraPictureData.mjs` (not shipped in the app).

### Checked and not checked

- Checked: all 21 pictures were looked at one by one before they were wired in; the tests and the typecheck pass (two known tests that read the live generator folder still fail). The pictures are made by an image model and are examples of each shot, not exact: for instance the 28 mm picture shows readable shop signs, and the fisheye picture has an odd reflection under the circle.
- Not checked: how the new pictures look in the pickers on screen in the packaged build.

## [3.2.140] - 2026-12-01

### Changed

- The note under Drone Top-Down now gives the VEO Studio result (APP-196): followed once. From a close eye-level frame the camera rose and tilted to a straight-down view of the street; the subject ended at the bottom edge of the frame, not centred under the camera. All eight movements of the sample have now been tested.

### Checked and not checked

- Checked: the movement-list tests and the typecheck pass. The movement was filmed once from one start frame, so the note is a sample, not proof. The note was not looked at on screen in the packaged build.

## [3.2.139] - 2026-11-30

### Changed

- The notes under seven of the new camera movements now say what the VEO Studio sample showed (APP-196). Followed once: Orbit Clockwise, Orbit Counter-Clockwise, Spiral Up, POV Hands in Frame and Night-Vision Look. FPV Dive was only partly followed (a drone drawn into the frame, or a rise to a top-down view). POV Walking was not followed (the shot stayed third-person with no steps). Drone Top-Down is still untested: the video model timed out twice.

### Checked and not checked

- Checked: the tests for the movement list and the typecheck pass. Each movement was filmed once from one start frame, so the notes are samples, not proof. The notes were not looked at on screen in the packaged build.

## [3.2.138] - 2026-11-30

Camera follow-ups: advice on the Filming page, My lenses, a Commercial subject, and two more transitions drawn in the export (APP-191, APP-194, APP-195, APP-197, APP-198).

### Added

- **Camera advice on every Filming shot card.** When the shot's description names a feeling the editor knows (tension, hope, power, ...), a line shows the camera recipe for it (movement, shot type, lens) with a "Use movement" button that sets only the movement. When a shot moves in the opposite direction of the shot before it in the same scene (pan left then pan right), or a movement that needs a wide frame is used on a close shot, a warning appears on the later shot. Nothing is changed unless you press the button.
- **My lenses.** Next to the lens chips of the storyboard, "+ Add my lens" saves a lens with a name and prompt text (like My movements); it appears in the lens chips and in each shot's lens list, and can be removed again.
- **My movements and My lenses travel with the project.** The project keeps a copy of the saved movements and lenses its shots use; opening it on another computer adds the ones that computer does not have (it never overwrites one it already has).
- **Commercial subject.** When the format is Commercial, an optional choice (Product, Fashion and beauty, Food and drink, Sports and fitness, Automotive, Real estate and interiors) adds one camera guide line to the Director's rules. "None" leaves Commercial as it was; other formats are untouched.
- **Swipe Left and Whip Pan are drawn in the export** (as slides, like the other directional transitions); the preview now uses the same easing. The transition tiles for Fade to White, Dip to White, Zoom In, Glitch Cut, Lightning Flash and Film Burn now say that the exported video draws them as a cross fade.

### Fixed

- "Set clip length to ..." for a speed ramp no longer makes a clip run over the next clip on its track: the button is disabled and says how much room there is.

### Checked and not checked

- Checked: the type check and the full test suite (2,928 of 2,931 pass and 1 is skipped; the 2 failures are the known tests that read the generator folder on D:); in the packaged 3.2.138 a feeling in a shot description showed its camera recipe and the Use movement button set dolly in and wrote the prompt line; Commercial showed the subject picker (and Other formats did not) and the Director guide returned the Food line; My lens was added, shown as a chip, kept in the project file, and came back after the computer's copy was removed and the project reopened; real ffmpeg exports of Swipe Left and Whip Pan slide the two pictures across and keep the film length (6 transition export tests pass).
- Not checked: the warning for opposite directions on a real screen (the test shots had no scene numbers, so it did not show; the rule is unit-tested); the tile notes in the transitions panel and the disabled speed-ramp button on a real screen (unit-tested or read in code only); My lenses on the Make Image page (not built); how a video model follows any of the 23 movements from 3.2.137 (the VEO Studio sample was tried again and its first video had not finished after about 40 minutes, so nothing was filmed).

## [3.2.137] - 2026-11-30

Camera and Timeline: 23 new movements and a fisheye lens, Focus, stability and pace controls, a second movement, four new transitions and speed ramps (APP-187, APP-190).

### Added

- **23 new camera movements.** Orbit clockwise and counter-clockwise, a quarter and a half orbit, spiral up and spiral in; drone top-down and flyover; FPV dive, gap pass and close pass; and a new group "POV and subjective" with 12 first-person looks (hands in frame, walking, driving, through a visor, swimming, handlebars, peephole, binoculars, night vision, thermal, body cam, dash cam). None has been tried with a video model yet, and each says so in the dropdown; the orbit variants say that the model follows the direction but not how far the camera turns. A new 8 mm Fisheye lens joins the lens list.
- **Focus, Camera stability and Camera pace** on every Filming shot card. Each adds one line to the motion prompt ("Focus: ...", "Camera stability: ...", "Camera pace: ..."), choosing again replaces that line, and "Auto" removes it. Pace describes how fast the camera moves, not playback speed. Under them the app can suggest a pace and stability for your project's genre (for example slow and subtle handheld for Horror); you press Apply, nothing is set for you. The three fields are saved with the shot, in packages and through the agent tools. Rack focus, focus pull, "very slow" and found-footage carry a "may not work" note.
- **A second movement ("Then...")** under the movement dropdown. The prompt reads "Camera movement: slow dolly in, then gentle tilt down." and a short note warns about reversals (pan left then pan right), a fast move followed by a slow reveal, two zooms, and moves that tested as not followed. Choosing No Movement as the first movement clears the second. The second movement reaches the clip prompt and the motion-prompt writer.
- **Four new transitions, drawn in the export:** Whip Pan Left, Whip Pan Right, Push Up and Push Down (real exports of two test clips came out at the expected 4.0 s with the right colour on the right side). The older Whip Pan, Swipe Left and the other picture transitions still export as plain cross fades, as before.
- **Speed ramp on a video clip** (start speed, end speed and a shape: even, late or early), with a control in the Inspector, a preview and the export (a real export of a 4 s clip ramped from 1x to 0.25x came out at 7.40 s against 7.39 s expected). The sound of a ramped clip is silent in the export and in the Sound mixdown, and the Inspector says so. The preview shows the ramp with single frames, so the slow part looks steppy; Ken Burns and keyframes run at the average speed.

### Checked and not checked

- Checked: the type check and the full test suite (2,907 of 2,910 pass and 1 is skipped; the 2 failures are the known tests that read the generator folder on D:); in the packaged build the new movements are in the dropdown, the three feel controls add, replace and remove their lines, the second movement writes its line and shows the reversal note; real ffmpeg exports for the transitions and the ramp (done by the agent, not through the Timeline screens).
- Not checked: how a video model follows any of the 23 new movements (the planned sample with VEO Studio could not run: its local API was not reachable); the Timeline screens for the new transitions and the ramp control; the speed ramp with the old transitions around it; the "Set clip length to ramp" button has no overlap check.

## [3.2.136] - 2026-11-30

Camera: a cinematic preset picker, your own saved movements, camera rules for the shot writers, and a better continuity check (APP-186, APP-188, APP-189).

### Added

- **Cinematic preset picker** on each Filming shot card (above "Camera Movement Preset"): 29 cinematic presets in 7 groups (portrait and emotion, power and hero, reveal and scale, follow and chase, nature and aerial, macro and detail, dialogue and calm) and 27 genre starters (the starters for your project's genre are listed first). One choice sets the shot type, the movement and, where the preset has one, the lens; it replaces what was set before. No preset uses a movement that tested as not followed.
- **My movements:** under the movement dropdown you can save your own camera movement (a name and the prompt text) and pick it like a built-in one; it appears in the group "My movements". It is kept in this app on this computer, not in the project file, so a shared project shows a "movement removed" note on shots that use one. Saving, opening, importing and the agent tools keep a custom movement's id. Lenses are not done yet.
- **Camera rules for the shot writers:** a short block of ten rules (180-degree rule and screen direction within a scene, at most two camera movements per shot, one lens or focal length stated, a reveal ends on what is revealed, a locked camera for text cards, and similar) is now part of the prompts that write shots: the script generator's shot drafting, the Director, and the motion-prompt writer.

### Changed

- **The continuity review is told what the neighbouring shots do.** The prompt now names the previous and next shot's camera movement and lens and asks the reviewer to judge the cut (screen direction continues; a change of lens or movement type is not an error by itself).
- **The composition check no longer marks down a shot for what it asked for.** A centred or symmetrical frame, a profile, a top-down view or a text card is not penalised for ignoring the rule of thirds, and a big close-up or an insert is not penalised for little headroom.

### Built but not shown yet

- A table of 50 emotions with a camera recipe each, and a warning for opposite-direction movements on consecutive shots in one scene. Both exist as tested code and are not wired into the screens yet.

### Checked and not checked

- Checked: the type check and the full test suite (2,864 of 2,867 pass and 1 is skipped; the 2 failures are the known tests that read the generator folder on D:); the live check in the packaged 3.2.136 is in the git tag message.
- Not checked: the continuity and composition prompts with the real Gemini review (the key has no quota); how a video model reacts to the preset prompts; the rules block in a real shot-writing run.

## [3.2.135] - 2026-11-30

More shot types, camera angles, lenses and genre chips (APP-185, APP-191, APP-192).

### Added

- **13 new shot types:** Medium Close-Up, Big Close-Up, Medium Long Shot, Two-Shot, Group Shot, Profile, Insert, Reaction, Environmental Portrait, Frame Within Frame, Dirty Single, Knee Level and Waist Level. They have no picture tile yet and show the "No Image" tile; Worm's Eye, which already existed, is now also accepted by the script generator and the agent tools. Four of them (Medium Close-Up, Two-Shot, Insert, Reaction) are also offered to the Director.
- **3 new angle chips** in the shot angle box: Above Eye (10 degrees), Below Eye (-10 degrees) and Top-Down (90 degrees, straight down). The old "Top" stays at 45 degrees.
- **7 new lenses:** 20, 28, 40, 65, 70 and 200 mm, and a 100 mm Macro. They use the generic lens picture. The 200 mm lens prompt has not been tried with a video model.
- **15 new genre chips** on the World page: Wildlife documentary, Bird and insect behaviour, Underwater documentary, Landscape film, Scenic drone film, Botanical macro (new group "Nature and scenic"); Medical explainer, Wellness and yoga, Ayurveda and traditional medicine, Meditation and relaxation, Devotional film (new group "Wellness and spirit"); Podcast and talk show, Urban street film, Architecture film, Property showcase (documentary group). You can still add your own under "My genres".

### Checked and not checked

- Checked: the type check and the full test suite (new tests for the ids, labels, prompts and the chips); the live check in the packaged 3.2.135 is in the git tag message.
- Not checked: how a video model reacts to the new lens and shot-type prompts; the angle slider still stops at 45 degrees (the 90-degree view comes from the chip only); production formats for product, fashion, food, sports and automotive are not added (decision pending).

## [3.2.134] - 2026-11-30

Filming: changing the camera movement no longer leaves the old movement in the motion prompt (APP-183), and the writer of the motion text is told the movement (APP-184).

### Fixed

- **Choosing another camera movement replaces the old one.** The Filming page added a line "Camera movement: ..." to the shot's motion prompt each time a preset was chosen and never removed the earlier one, so Pan Left and then Dolly In left both in the prompt, and No Movement left the old line in place. Now the line a preset added is replaced by the new one, and No Movement removes it. Only a line exactly as a preset would have written it is replaced; words you typed yourself are kept. Older projects that already hold two lines are cleaned the next time a clip is made.
- **The motion-prompt writer knows the chosen movement.** When you press "Generate motion prompt" (or make a clip with no motion prompt yet), the AI that writes the text is now told the movement preset of the shot and to agree with it, instead of getting the preset line only afterwards.

### Checked and not checked

- Checked: the type check and 8 new tests for the movement line; the live check in the packaged 3.2.134 is in the git tag message.
- Not checked: how a video model reacts to the cleaner prompt; the Director's movement words still go in as free text ("Camera: dolly in") and do not set the movement preset (tracker APP-184); "No Movement" still adds no locked-camera sentence (APP-184, to test live first).

## [3.2.133] - 2026-11-30

All of `main` as of 2026-11-30 (after PR #127) in one package: Reel Maker phases 2 to 4 (website ad and catalogue, versions to test, an optional presenter), the voice history, about 300 more interface texts in English, and a website that tells one offer in three languages. It is also the first package that holds 3.2.130 (Reel Maker phase 1), 3.2.131 and 3.2.132 together. Unit-tested, and checked live in the browser pane and in Chrome with stand-ins; see Checked and Not checked. Packaged and tagged (`v3.2.133`) on 2026-11-30, but its notes and tag were pushed only on 2026-12-01, so this section sits below 3.2.134 to 3.2.144; everything in it is also in those later versions.

### Added

- Reel Maker, phase 2: website ad and catalogue (APP-167). A "From a website" tab: the address, fetch and fill, facts you tick, edit or delete, product name, audience and offer. The ad may use only the ticked facts plus the offer text, and a claim check flags numbers and loaded words (best, free, only, guaranteed ...) that are not in the allowed text, live while you edit the line. 13 looks (11 of them new), a brand colour with swatches taken from the site, and three shapes (9:16, 1:1, 16:9). A "From a catalogue" tab: a CSV (Shopify, WooCommerce, sheets) or an XML (Google Merchant, Atom) feed, one video per product; the price is used only when the feed has one; a script the claim check flags is not rendered and shows "needs review"; videos are saved only into a folder you pick, named after the product, never over an existing file.
- Reel Maker, phase 3: versions to test (APP-167). Your script is version 1; one model call asks for 2, 4 or 9 new hooks and calls to action (3, 5 or 10 versions in all) and the body stays word for word. The new lines go through the same claim check, the cost is shown first, a flagged version is never made, more than 3 videos ask for a confirmation, and each version is saved as "<title> - V2 - <start of hook>". Each different line is spoken once and reused. The screen says it does not predict a winner.
- Reel Maker, phase 4: an optional presenter with lip-sync (APP-167), through the talking-avatar modes of the avatar workspace (Creatify Aurora via fal, OmniHuman via Replicate). The cost is worked out first from the app's cost table and an explicit confirmation comes before any provider call; length limits are checked before anything is sent. The export lays the presenter video over the picture as a circle or a rounded square in a corner you pick (over the picture, under the captions). For a single reel only, not for batches or versions.
- Voice page: history (APP-179). Every voice-over is remembered with its audio, newest first, and survives closing the page. Search, engine filter, grouped by day; Play, Add to Media, Add to Timeline, Speak again (it says when the engine uses credits), Delete and Delete all (both ask first). Kept in the app data folder, at most 300 entries or 300 MB, the oldest dropped first.

### Changed

- Interface texts: German texts left in the source are English now. The Edit, Export and Set Design pages (APP-166), and about 300 texts in about 90 files in Fusion, After Effects, Nuke, Effects, Color, Photo, Export, Sound, Upscale, Media, Edit and the Scene Map (APP-168): undo names, panel names, settings, hints, toasts and MCP tool descriptions. Saved projects keep working: compositions and bins already saved keep their names (new ones are "Composition n" and "Bin n"), a storyboard note saved as "Kameraplan: ..." is still recognised and replaced by the new "Camera plan: ..." note, and the media name "Sound-Mixdown" stays. German on purpose: the legal pages, the word lists that read German scripts and prompts, and the German camera description.
- The website (landing pages) tells one offer in English, German and French, the free open-source app (APP-177). The French text is translated from the English one; the old French text sold a 7-day trial, a 29 € lifetime licence and hosted credits. `landing-en.html` and `landing-fr.html` show the same price table as `landing.html`, and `pricing.html` says "Start free with the local app". The web studio login and the payment settings are not changed and still mention the trial and the licence (APP-180).
- The website follows the language of the page (APP-169 to APP-171, APP-173, APP-175, APP-176, APP-178): the logo strip and price table labels, the "Recommended" badge and the `lang` of the page; the footer and the navigation bar of a page written in one language are in that language; the grids on the English pages stay English whatever language was chosen on landing.html; "Outcome:", "Project", "Result", the portfolio card, "Switch to German", "Scroll to top" and the logo labels come from the language files; the German page lost its English leftovers and the French page its missing hero texts.

### Fixed

- The footer of every website page showed the word "contact_phone" instead of "Phone" (APP-172).

### Checked

- Unit tests: 2794 of 2797 pass, 1 skipped; the 2 that fail (APP-153) read the real script generator folder and fail the same way on main. Type check clean.
- Interface texts: the language audit over all 27 workspaces an artist sees, in Light and Dark (54 checks, 824 tabs read), finds 0 German and 0 French in Chrome from the dev server.
- Website: all three languages of `landing.html` and the pages written in one language (footer, navigation bar, grids, labels, price tables), in Chrome from the dev server with each language saved, hundreds of checks and no page errors; screenshots looked right.
- Reel Maker phases 2 to 4 and the voice history, by their authors, live in the browser pane with the desktop bridges and the model or provider stood in: site read and claim flagging, 13 looks, a catalogue of 3 products (2 made, 1 "needs review"), 3 and 5 versions with the confirmation, the presenter cost line and the confirmation before a call, two voice clips saved, searched, played, added and deleted. A real ffmpeg render of a wide look, and of a circle and a rounded presenter frame with a stand-in clip.
- The packaged build, run as an isolated copy with its own profile and connection file: it starts, reports 3.2.133 and offers 670 tools. The voice history store in the app data folder saved two clips, read the audio back byte for byte, kept both after a restart, deleted the files on remove and on clear, and refused an id that is not a plain file name. The website pages opened from inside the package show the French and the German texts, the one offer and the right page language. (Added after the build; the notes inside the package do not have this line.)

### Not checked

- A real provider call and a real presenter video (about $1 to $1.50 for a short reel), a real website through the desktop request bridge, real model replies for Reel Maker, the real folder dialog, batch renders in the packaged app, a full 1080p export of every shape and look, Urdu and Hindi in the new looks, a real shop feed, paid voices, a very long history, and the Voice page itself with the real store in the packaged app.
- Interface texts that only show in states the audit does not reach (the Sound mixer strip and insert editor, the Photo taskbar, the Upscale job queue, the Edit safe-area guides, the After Effects layer switches, the Blender export, toasts); the French wording of the website by a native reader.

## [3.2.132] - 2026-11-29

Script Generator step 7: the approved package goes straight into the open project (APP-147).

### Added

- Script Generator, step 7, import into the project: the approved package goes straight into the project that is open, with no files to download and no folder to pick. The screen shows what it will do (title, words of script, shots new and updated, characters, places, props, chapters, extra assets, YouTube details) and what it will replace; if the project already has content it asks first. It merges by shot number and name, like the "Script package folder" import, so pictures already made are kept and the old script stays as a revision. The extras (step 6) stay optional. The run remembers when and where it was imported; reopening any earlier step takes the import back (the project keeps what was imported).

## [3.2.131] - 2026-11-29

Filming: a Gemini limit no longer reads as the cause, timeouts are retried, and the video request timeout is a setting (APP-165). Unit-tested; not checked live in the editor.

### Changed

- Filming: a Gemini limit (HTTP 429) no longer shows a red warning. Filming carries on, references are matched by name instead, and Gemini is skipped for the next hour (APP-165).
- Filming: a timed-out or busy video server gets 5 more tries per shot; if it still fails the batch pauses right away with a suggested next step and two buttons, "Resume, skip failed" and "Retry only the N failed" (APP-165).
- Custom video and VEO Studio: the request timeout is now a setting (Settings > Custom video > Request timeout), 300 s by default instead of a fixed 120 s (APP-165).

## [3.2.130] - 2026-11-29

Reel Maker, phase 1: a voiced, captioned vertical reel from a topic or your own script (APP-154).

### Added

- Reel Maker (Create): write a topic (the writer is told never to invent numbers, prices or offers) or paste your own script (used word for word, cut into short lines), pick a free Edge voice in one of 13 languages, one of two looks (Sticky notes, Big words), burned-in captions and an optional music file, then make a 1080x1920 mp4 with the voice, captions and music lowered under it. Edit the lines, preview the picture with a time slider, cancel while rendering, add the finished file to the project.
- A shared render step for the Studio Tools (`electron/studio-render.js`) and a safe save: the video is rendered beside the target and moved into place only when whole, so a cancel or a failure never replaces a file that was already there.

### Checked

- Checked live in the packaged editor with a real Edge voice and a real render (see `qa-reports/reel-maker-phase-1-qa.md`). Not checked: the real model's scripts, the save dialog, music from the music assistant, and Hindi, Bengali and Urdu exports.

## [3.2.129] - 2026-11-29

Script Generator steps 5 and 6: the whole-package check and the YouTube extras (APP-147).

### Added

- Script Generator, step 6, extras: the YouTube metadata as a form (three titles and the one you recommend, description, tags, hashtags, thumbnail brief, pinned comment, upload settings, what to decide by hand). The chapters are calculated from the shots and the links come from the opened sources in the bible; the model can draft the rest, and its answer is read strictly (three titles or none, only codes and shots that exist, yes or no and the disclosure from their lists). The generator's checker runs on the file. The file is part of the package of step 5 and can be downloaded. The extras are optional: skip them or write YouTube metadata even when the brief says none.
- Script Generator, step 5, check and package: the generator's checker runs on the five files together (brief, research, bible, script, shots), errors and warnings are listed by file, and the screen shows what the app's own package importer reads back from them (title, shots and scenes, characters, places, props, words of script, chapters, sources). The five files can be downloaded one by one or all at once, and the package is approved when no error is left. Reopening any earlier step reopens it.

## [3.2.128] - 2026-11-29

Packaged and tagged v3.2.128 from main after PRs #99 and #101: a warning for comma-separated consistency locks in the Script Generator checker (GEN-039), and the VEO Studio default port (APP-152).

### Changed

- **The Script Generator checker warns about locks written with commas.** A character whose `consistencyLocks` has commas and no semicolon now gets a warning ("...so the app reads it as ONE lock; separate the locks with semicolons"). The app makes one lock for each semicolon, so a comma list became one long lock and a lock state could not name a single detail of it. The Python checker in the generator folder gives the same line, and the generator's step file, reference, workbook and example now say to use semicolons (GEN-039). It is a warning, never an error; a comma inside one of several locks is fine.

### Fixed

- **The VEO Studio connection now defaults to port 38108, and the first-run check finds VEO Studio on 38108 or 51008.** VEO Studio v1.6 and later answer on port 38108, but the editor's default address was still the 51008 of v1.5.8, so a connection saved with the default could not reach VEO Studio and the first-run hint "VEO Studio is running on this computer" never showed. Picking the VEO Studio API type in Settings now fills in `http://127.0.0.1:38108/v1`; the first-run check tries 38108, then 51008, so an older VEO Studio is still found (APP-152). Checked from source in an isolated editor with VEO Studio running on 38108: the first-run screen shows the hint, the packaged 3.2.127 does not, and the Settings prefill reads 38108.

## [3.2.127] - 2026-11-28

Packaged and tagged v3.2.127 from main after PRs #89 to #96: the four parts of APP-149 (pose sheet, relationships, lock states with a recognition signature, change history) and the follow-ups to 3.2.125 (the film look agent tools, the Photoreal check without a Gemini key, camera movement caveats).

### Added

- **A change history on the character sheet.** The Versions tab has a Change history: what changed, why, how long it holds (Permanent, Story arc, Episode, Scene, Temporary) and from which scene. Add entries by hand; the editor also writes one by itself when a consistency lock is added, removed or changes state, and when another picture version is chosen as the primary. Entries can be removed, are kept oldest first and capped at 200. The agent tool `project_upsert_reference` takes `changeNote` ("what | why | scope | scene"), writes lock changes to the history by itself and shows the last 20 entries on a full read (APP-149, part 4 of 4).
- **Lock states and a recognition signature on the character sheet.** Each consistency lock on the Look tab now has a state: Locked (the default, so every old lock reads as Locked), Flexible, Scene-dependent or Not applicable; quick-add chips offer the framework's nine groups (Face, Hair, Eyes, Body, Skin, Costume, Signature colours, Accessories, Species features). Picture prompts say Locked locks as "must keep consistent" and Scene-dependent ones as "keep the same within one scene"; Flexible and Not applicable locks are left out. A new Recognition signature line (what makes the character recognisable at a glance) goes first among the identity details of every picture prompt. The agent tool `project_upsert_reference` takes `lockStates` and `recognitionSignature`. In the script generator's bible, each character block can have optional `lockStates` and `recognitionSignature` lines: the importer and the wizard read and write them, both checkers warn about a malformed lock state, and neither expects a Flexible or Not applicable lock to be repeated in a shot prompt (APP-149, part 3 of 4).
- **Relationships between characters.** The character sheet's Bio tab has a Relationships list: who this character is to another character of the project, the kind (a mentor, a rival, a best friend; the framework's 18 kinds are suggested, any word works) and a short note. When two related characters share a shot, the continuity review and the video prompt writer are told how they should behave toward each other. The agent tool `project_upsert_reference` takes `relationships` ("Bolt: best friend (note); Ana: student"). The script generator's production bible has a new optional `relationships` line in each character block: the importer reads it (a bad entry or an unknown name is a warning, not a lost character), the wizard writes it, and both checkers warn about it (APP-149, part 2 of 4).
- **A pose sheet on the character sheet.** The Look tab has a new Pose Set under the Expression Set: 12 poses from the Character Sheet Master Framework (Neutral Standing, Sitting, Walking, Running, Resting, Working, Thinking, Listening, Speaking, Greeting, Praying, Dancing). Pick the poses and Generate makes one whole-body picture each from the base picture, keeping face, hair, outfit and proportions; you can also add a pose by hand, upload your own picture, clear or remove it. Poses are saved with the project as files and load back (APP-149, part 1 of 4).
- **Two agent tools for the film look.** `project_get_film_look` reads the film look, the prompt text it adds, advice-only warnings and the library of looks by type; `project_update_film_look` sets the primary, secondary, layers, strength and lock by id or by the name shown in the editor (only the fields passed change). A locked film look refuses changes until a call passes `locked: false` (APP-121).

### Changed

- **Two camera movements say what they need.** Crane Down and Aerial Descent do not move from a close-up portrait but do come down to street level from a high or wide frame, so the dropdown now shows them as "(needs a high or wide frame)" instead of "may not work". The test notes of Pan Reveal, Shoulder Follow, Forward Tracking, Slow Motion and Speed Ramp now name both tries (close-up and wide frame) (APP-118).

### Fixed

- **The Photoreal check no longer asks for a Gemini key when Claude Code is the chosen picture checker.** It refused to run without a key before it reached the picture provider (APP-115).

### Removed

- Nothing recorded yet.

## [3.2.126] - 2026-11-28

Packaged and tagged v3.2.126 (the tag is on 3685c7a and is pushed). Checked in the packaged exe in an isolated profile: the Kokoro English and Hindi voices, the speaker tools (0.91 same voice, 0.71 different), Whisper small in Hindi, OCR of an image-only PDF, and the Whisper model and language warning. Not checked: macOS, the installer, the voice changer.

### Added

- **A new take or a changed voice is compared with the character's reference voice.** On the Voice page, a line made again with New take (a paid engine) or changed into a character's voice with the voice changer is now compared with the reference voice of that character, like the lines of a batch: the clip is badged "same voice" or "different voice" with the score, and a notice says when it sounds like another voice. Before, only the lines of a Speak batch were compared. Checked live from source with an ElevenLabs stand-in over `window.fetch` that answered with real recordings (the reference voice first, another man's voice for the second take): the first line scored 0.91 (same voice), the new take scored 0.65 and was badged "different voice" with the notice. The voice changer path is the same call and was not run (it needs a real ElevenLabs account).
- **The Offline transcription box warns about a choice that was measured to read badly:** Whisper base with Hindi or Gujarati ("cannot read this language: choose Whisper small"), turbo with Hindi ("repeats one syllable"), and small or turbo with Gujarati ("comes out in Devanagari letters"). Other languages were not measured, so nothing is said about them.

### Changed

- `NOTICE` credits the offline components: sherpa-onnx (Apache-2.0), Kokoro (Apache-2.0, with the eSpeak NG data of its archive), pyannote segmentation 3.0 (MIT), the WeSpeaker CAM++ speaker embedding (CC-BY-4.0, trained on VoxCeleb: the credit it asks for), OpenAI Whisper (MIT) and Tesseract with tesseract.js and the tessdata_fast language files (Apache-2.0).
- The Import button's tooltip on the Voice page says that a scanned PDF is read with OCR.

## [3.2.125] - 2026-11-28

Packaged and tagged v3.2.125 from main after PRs #80 to #85 (the six planned items: chips, expressions, lighting, camera movements, Claude picture checks, film look). 3.2.124 is used by another branch and skipped.

### Added

- **A film look next to the art style.** Script step, Visual Style now has two tabs: Art style (as before) and Film look. The film look says how the picture is rendered (colour, tone, texture, air, lens) and is added to every picture and video prompt of the project. 79 entries in six types (30 complete looks, 12 palettes, 6 atmospheres, 18 film and medium looks, 5 tonal, 8 optical) with a type filter and search; pick one complete look as the primary and one lighter secondary, and one layer per other type. A strength slider (Off, Subtle, Light, Balanced, Strong, Extreme) sets how far it goes, "Lock film look" freezes the film look for the whole production (the art style is not affected), and advice-only warnings flag clashes such as High Key with Obsidian. Names of film stocks and processes are labels only ("Portra-inspired"): the picture prompt carries a generic description, never the brand. Checked with VEO Studio on one character: no film look, Amber, Noir, and Pastel with a Super 8 layer (APP-121).
- **Picture checks can use Claude Code instead of Gemini.** Settings, Local agents has a new "Picture checks" choice (Gemini by default). With Claude Code chosen, Check frames, the continuity review, the photoreal check, burst analysis and the picture questions in QA and the Assistant send the picture to your own Claude Code sign-in (no Gemini key, no tools, no project files; large pictures are shrunk to 1568 px first). There is no automatic fallback: if the chosen one fails, the check says so (APP-115).
- **34 more camera movements** (50 in all) in the Filming camera movement dropdown, grouped: Crash, Snap and Whip Zoom, Pull Back Reveal, Whip Pan, Pan and Tilt Reveal, Arc Left and Right, Orbit Reveal, Parallax, Crane, Jib and Pedestal Up and Down, Aerial Rise and Descent, Low-Angle Rise, FPV Drone, Shoulder Follow, Snorricam, Side, Backward, Forward and 360 Tracking, Lead and Follow Shot, Slow Motion, Speed Ramp, Time-lapse, Hyperlapse and Bullet Time. Each was filmed once with VEO Studio from one close-up frame: 16 followed, 11 partly, 7 did not show the movement (Pan Reveal, Crane Down, Aerial Descent, Shoulder Follow, Forward Tracking, Slow Motion, Speed Ramp). Those seven and Bullet Time (the camera orbits but nothing freezes) are marked "may not work" in the dropdown. The script generator's preset list and checker accept the new ids (APP-118).
- **20 more lighting presets** (39 in all) from the 36 lighting styles list: Soft Mist, Even Daylight, Overcast Light, Sunrise / Dawn, Sunset / Dusk, Moonlight, Tungsten Light, Fluorescent Light, Spotlight, High-Key Lighting, Firelight, Colored Gel Lighting, Loop, Top, Underlighting, Bounce, Diffused, Direct Flash, Strobe and Laser. Each has a picture made with the VEO Studio image model. The lighting picker now shows three sections (natural and environmental, artificial and studio, advanced cinematic and portrait), and Direct Flash, Strobe and Laser carry a "May not work" badge because a still picture or short clip may not show them well. The script generator's preset list and checker accept the new ids (APP-117).
- **32 face expressions instead of 8** for the character sheet. The Expressions row now has a Core row (18) and a More row (14: Sarcastic, Mischievous, Suspicious, Exhausted, Determined, Devotional, Peaceful, Compassionate, Nostalgic, Shocked, Guilty, Relieved, Awe, Melancholy). The new ones add a short face description to the picture prompt; the original eight keep their wording (APP-120).
- **27 more genre chips and a Decades group of era chips on the World page.** Genres: two new groups, Artistic and experimental (Surrealism, Absurdist, Experimental, Avant-garde, Magical realism, Allegory, Existential drama, Abstract visual, Visual poetry, Art film) and Music and performance (Music video, Experimental music video, Dance film, Concert film, Performance film, Fashion film, Commercial and advertisement), and 10 more in the existing groups (Pastoral drama, Tragedy, Pulp fiction, Gothic, Spaghetti western, Colonial drama, Frontier drama, Social, Ethnographic and Science documentary). "Noir" was left out because "Noir crime" and "Neo-noir" exist. Eras: a Decades group (1920s to 2020s, Today, Timeless). 120 genre chips in 12 groups and 60 era chips in 7 groups now.

## [3.2.124] - 2026-11-28

### Added

- Script Generator group in the sidebar (Advanced and Pro modes) with a Library and Generator settings. The Library keeps niches, structures (with their beats and the card frame rules), visual styles with their variations, shot presets and extras in the app, with forms to add, edit, duplicate and delete them. Shot presets are shown read-only from the app's own lists. Generator settings imports the old generator folder (Niches, Structures, Visual_Styles, Extras) once, with a preview first; an item you edited in the app is left alone by a later import. Runs and Wizard items in the same group: a Runs list (new run, open, delete) and the Wizard with step 1, the brief. The brief form has the generator's 24 fields with its defaults, errors and warnings (including the YouTube shot-count rule), a live 1_Brief.md you can copy or download, and Fill empty fields with AI / Redo all with AI, which use the text model chosen in Settings and ask for JSON. Approving the brief fixes the run's niche, structure and look; a run keeps its own copy of what the Library held. Step 2, the research: sources with links and the facts that rest on them, in the generator's 2_Research.md tables. The model drafts them, but every source with a link starts unchecked and a fact may rest only on a source you opened and ticked; links that do not look real are dropped, and ids are given by the app. The step shows its checks, a live 2_Research.md to copy or download, and approve and reopen. Step 3, the production bible: world and direction, places, characters and props in the app's own sections, written as 3_Production_Bible.md in the generator's layout. The model drafts each part; reference codes come from the names, values that must come from a list are checked, the narrator is made from the brief with its voice word, and the checks are the generator's own checker run on the bible. Approve and reopen, copy and download. Step 4, first half, the script: a chapter plan from the structure (titles about the content, banner sentences), the scenes of each chapter with their sluglines, places, who is in frame, narrated shots and spoken lines, the shot budget with the title, banner and end cards, and 4_Script.txt with the spoken cards. The model drafts the plan and each chapter; sluglines are put into the generator's form, places and codes must be in the bible, and the bible's chapter table is filled from the script's scenes. Approve and reopen, copy and download. Step 4, second half, the shots: the shot list comes from the script (each scene's narrated shots, the title card, chapter banners and end card the structure asks for, spoken cards when the brief has `cardNarration: on`), and 5_Shots.md is written in the generator's layout with its 28 fields, the preset ids from the app's own lists, the sound lines, the sources of each narration and the voice fields. The model drafts each chapter's shots (prompt with the characters' locked looks, camera, lens, lighting, movement, music, sounds, transition); every id is checked against the app's lists, values are clamped, and answers for shots outside the chapter are left out. The checks are the generator's own checker run on the whole package. The bible's registry (first appearance of each code) and the thumbnail row are filled from the script and the shots. Step 4 is approved with the shots; reopening the script, bible, research or brief reopens them. The checker now follows the generator's spoken-card rules (the end card silent, a spoken card needs the narrator's voice, starts with the title, no "Chapter N"). Steps 5 and 6 are not part of this change.
- Check a project folder, on Generator settings: runs the generator's checks (brief, research, bible, shots, planned length, chapters, script, cards, structure and the YouTube extra) on a project folder and lists the errors and warnings. It is a TypeScript port of the generator's check_project.py, checked against that script on seven real projects and 819 deliberate breakages; the niche and structure rules come from the Library.

### Changed

- Nothing recorded yet.

### Fixed

- Nothing recorded yet.

### Removed

- Nothing recorded yet.

## [3.2.123] - 2026-11-27

Packaged and tagged v3.2.123. This build also holds 3.2.114 to 3.2.122, which were built and checked from source only (the version numbers 3.2.114 to 3.2.117 were kept free for this branch).

### Added

- **A scanned PDF is read with OCR on this computer.** A PDF whose pages are pictures (no text layer) was refused with a sentence. Now ScriptFlow's and the Voice page's Import offer to read it with Tesseract (through tesseract.js, in a worker process of the desktop app): free, nothing is sent out, English, Hindi and Gujarati read together. The first time it asks to install three language files (6.6 MB from github.com/tesseract-ocr/tessdata_fast, Apache-2.0, pinned to a commit and checked against SHA-256s) into the same models folder as the other offline models; nothing is downloaded until you say yes. The pages are drawn at 200 dpi, read one by one with the progress (and Stop) in the Activity list, and the lines are cut into paragraphs and chapters by the same rules as a PDF that has text, so a scanned book asks which chapters to load like any other. The imported text carries a note that it came from OCR, how sure the OCR was on average, and which pages were read with little certainty. At most 600 pages are read. The `script_import_file` tool takes `ocr: true` for a scan (the languages must already be installed: an agent cannot install them). Checked live from source in an isolated window: an image-only three-page PDF (an English, a Hindi and a Gujarati page) was imported with the Voice page's Import button; the app asked, installed the three files from GitHub in a few seconds, and read the pages in about 10 s into three chapters whose text matched exactly (the tool read the same file with `ocr: true`). A degraded copy (1.2 degrees of skew, speckle, faint grey ink, smaller type) read with tesseract.js gave error rates of 0.11 for English, 0.76 for Hindi (33% sure) and 0.22 for Gujarati: a poor scan is read poorly, and the note says how sure the OCR was. The picture is not cleaned before it is read.

### Changed

- A PDF with no text now says "its pages are pictures (a scan)" and that the desktop app can read it with OCR; in a browser, where there is no OCR, that is still the answer.
- **The packaging keeps the two speech libraries apart.** The first package of this branch shipped the transcription library's native files in place of the voices' (electron-builder lists packages by name, and both builds have a native package called `sherpa-onnx-win-x64`), which cut every Hindi voice line to a second of audio. A script (`scripts/prepare-whisper-lib.cjs`, run after an install and before a build) now moves the transcription library's native files into its own package folder and removes the nested copy, so the app has one package of that name. A speech worker also refuses to load both builds into one process (their DLLs share names).
- The packaged app unpacks `tesseract.js` and the packages it loads beside the archive (a worker thread and a WebAssembly file cannot be read from inside it).

## [3.2.122] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **A reference voice for each character, and a stop when a line drifts.** In Character voices, a character with a locked voice can keep a clip of themselves sounding the way they should ("Keep as the reference", at least 3 s of speech; "Remove the reference"). Only the fingerprint of the voice (512 numbers) is kept with the character, never the clip, and it goes into the voices file as numbers only. It survives a replaced voice (a new engine for the same character). Then: (1) **`voice_speak` with `character`** compares the new line with the reference on this computer (free, offline, needs the speaker tools); a line that sounds like a **different voice** (under 0.80) is added to the Media Bin but **not placed on the Timeline**, the result says `needsYou: true` with a message, and the page shows a notice, so an unattended run stops at that line instead of building a wrong voice into the cut; `ignoreReference: true` places it after a person listened. A line that is only "worth a listen" (0.80 to 0.90) is flagged in the result but does not stop the run, and a missing tool or a failed comparison is reported and does not stop it either. (2) **`voice_character_reference_set`** keeps or clears the reference from a Media Bin clip; `voice_characters_list` says that one exists (never the numbers). (3) **`voice_check_drift`** has a `character` option, and a group named like a character that has a reference is compared with it, so one clip is enough. (4) **On the Voice page**, lines spoken in a character's voice are compared with its reference as soon as they are made (clips are badged "different voice 0.69" and a notice says how many), and "Check voices" compares a speaker with the reference of the character of that name. Checked live from source with the real local voices and speaker models: the reference was kept from a 3.9 s clip (0.91 for another line of the same voice, 0.65 and 0.72 for two other voices), a new line in the same voice scored 0.96 and was placed, after the voice was changed the next line scored 0.65, was stopped with `needsYou` and a notice, and `ignoreReference` let it through; the dialog and the Voice page badge were driven in the isolated window.

### Changed

- The characters' voices file says that a reference voice is only the fingerprint of a voice, never a recording.

## [3.2.121] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **Whisper small and turbo for the offline transcription, and a language choice.** The Offline transcription box on the Voice page now lists three models: base (208 MB, the first one), small (639 MB) and turbo (564 MB). Each is its own install button (one download from the official sherpa-onnx release on github.com, checked against its pinned SHA-256 before it is unpacked, shown with its size and a sentence on what to expect), a radio button chooses the one to use, and a list chooses the language (detect it, English, Hindi, Gujarati, Marathi, Bengali, Tamil, Telugu, Urdu, Spanish, French, German, Portuguese, Arabic, Japanese, Chinese). The choice is kept, and a transcript is now kept by model and language, so one made with base is not reused for small. Measured on this PC with known sentences: **small reads English as well as base and Hindi in Devanagari with mistakes** (about one letter in six wrong on clean voices: "आज सुबह मोसम बहुत सुन्दर है और हम सब भाजार जाकर ताजे प्ल कहरी देंगे" for "आज सुबह मौसम बहुत सुंदर है, और हम सब बाज़ार जाकर ताज़े फल खरीदेंगे"), reading takes about as long as the recording and about 1 GB of memory. Gujarati comes out in Devanagari letters, not Gujarati ones. **Turbo reads English as well but repeated one syllable on every Hindi clip**, takes two to five times the recording's length and about 3 GB, so use small for Hindi. Base does not read Hindi (Urdu or Latin letters).
- `voice_diarize` says how many speakers it was asked for and how many it found.

### Fixed

- **Hindi was transcribed with about half its letters missing.** The library used for the voices (sherpa-onnx-node 1.12.40) drops the pieces of a letter that Whisper writes in several tokens, so every Devanagari sentence came out as a string of fragments ("सह मोसम हत सन्र है र हम स"), whatever the model size; it also cuts a sentence after the first words at its default limit of 6 tokens for each second of speech. The transcription now reads on sherpa-onnx-node 2.0.3, installed beside the other under its own name (`@whisper/sherpa-onnx-node`; 23 MB more on Windows; each runs in its own process) and with the limit raised to 30. The voices and the speaker models stay on 1.12.40, which they were checked with.
- **Asking for a number of speakers could return fewer.** On a real two-person recording the clustering returned one speaker when two were asked for. When fewer are found than asked for, the thresholds 0.5 down to 0.25 are tried in turn and the result with the most speakers that is not more than asked for is kept. The four real recordings tried (one with four speakers, three with two) were all counted right at the default without being told.

## [3.2.120] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **The local voices can be the backup when the free Edge voices are down.** On the Voice page, "If the free Edge voices fail" offers a new engine, "Local voices (free, offline; English and Hindi; slow)", next to Azure, Windows, Gemini, ElevenLabs and MiniMax. It costs nothing and sends nothing out. A Hindi batch is redone with a Hindi voice (hf_alpha), an English batch, or one whose voice has no known language, with an English voice (af_heart), or with the voice chosen for that language when it speaks it. A batch in a language the offline voices do not speak (Gujarati, for one) is not redone with a wrong voice: the page says why ("the offline voices speak English and Hindi only, and this voice speaks Gujarati"), and with the offline voice not installed it says that. The whole batch is redone, so one narration never mixes two voices, and with several speakers each keeps a different local voice (the storyboard narration follows the same rule). Checked live from source in an isolated window with the Edge voice service refused: English and Hindi lines were made with the local voice and the page said so, and Gujarati stopped with the sentence above. A real Edge outage has not been seen; this one was simulated by refusing the connection.

### Changed

- The backup list on the Voice page says the local voices are free (no "paid" warning is shown for them).

## [3.2.119] - 2026-11-27

Packaged and tagged v3.2.119.

### Changed

- **The sound check flags a clip only when its loudest point reaches 0 dB.** The level was -0.5 dB, and a normal clip from a video model peaks at -1 to 0 dB, so 16 of the 38 clips of one film were flagged with the same message. The new level is -0.1 dB (on the measured Agni clips, 5 would be flagged instead of 16). The export's "Limit peaks" is on by default and keeps a clip that is close to 0 dB from clipping.

### Fixed

- **The AI Tools button no longer covers the last buttons of a page.** The floating button at the bottom right sat over the last row of a project page (for example Assemble rough cut on Filming) with nothing to scroll it clear. Project pages now end with 5.5 rem of space. Checked live: at the end of the Filming page the last content is above the button (697 px against 714 px; before it was below its top edge).

## [3.2.118] - 2026-11-27

Packaged and tagged v3.2.118. (3.2.114 to 3.2.117 are used by another unmerged branch, so this build skips them.)

### Changed

- **The package import preview lists the extra assets** (the thumbnail or poster entries of a package), as "1 extra asset (thumbnails, posters; the pictures are made later)". They were imported but not shown.
- **The format document says that `drawn: video` leaves the typeface of title and chapter cards to the video model** (cards of one film came out in different typefaces) and that `drawn: app` gives one typeface.

### Fixed

- **A reference picture is saved once, not once per shot.** Every shot saved its own copy of each reference picture it was made with (`shot_01_context_1_name.jpg`, ...): a 38-shot project with 11 reference pictures held 252 copies, 201 MB. Pictures are now saved once under a name made from their content (`context_<hash>.jpg`) and every shot that used one points at it; a changed picture gets another name, so older shots keep the picture they were made with. On the real Agni data the new save writes 46 files, 38 MB. Projects saved earlier keep their per-shot copies as they are (nothing is moved or deleted) and open and save as before; checked live on the Agni project.
- **A package import is written to disk at once.** The header said "Saved" while an imported package of 38 shots was still only in memory, because the autosave waits at least 60 seconds after the previous save. The import now asks for a save right after it is applied. Checked live: the 38 shots were in `project.json` about a second after clicking Import.

### Removed

- Nothing recorded yet.

## [3.2.117] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **Import a book or a script from a Word, PDF or EPUB file, into ScriptFlow and the Voice page.** The Import button of both pages (now "Import file" in ScriptFlow) takes `.docx`, `.pdf` and `.epub` as well as the text formats it took before. A file with several chapters and more than 4,000 words asks which chapters to load (all are ticked; Cancel loads nothing), because a whole book would be thousands of lines; a shorter one loads straight away, and the page says how many words came in. ScriptFlow's "Scene headings" split then cuts a book at its "Chapter N" lines, and the Voice page's default "one clip per paragraph" fits a book.
- **Chapters are found** from the headings of a Word file or an EPUB, and from lines like "Chapter 3", "CHAPTER XII: The Harbour", "Part One", "Prologue" or "अध्याय 2" (a Roman numeral must be in capitals, so "Part did not matter" stays a sentence).
- **A PDF is read as prose, not as a screenplay:** lines are joined into paragraphs, a hyphen at the end of a line is closed up, page numbers and a header or footer that repeats on most pages are dropped, and a paragraph that runs over a page is one paragraph. (The older PDF reader tags screenplay elements for the AI; it is unchanged.)
- **EPUB without a library:** an EPUB is a ZIP of XHTML files, read in its reading order with the book's title and author; the navigation file and sections marked not linear are left out. The ZIP is read with the browser's own deflate, so nothing was added to the app (the popular EPUB libraries are AGPL). The older import in Auto Cut and the assistant reads EPUB too.
- **For agents: `script_import_file`** reads a `.docx`, `.pdf`, `.epub`, `.txt`, `.md` or `.fountain` file by its full path (desktop app, 40 MB at most, only those extensions) and returns the chapters and the text of the chapters asked for; a file of up to 8,000 words comes back whole, a longer one as the list of chapters.

### Fixed

- Nothing was fixed in older code; one bug of the new reader was found by its own test run (the `<?xml …?>` line at the top of every EPUB page was read as a word of text) and is fixed before release.

### Checked and not checked

- Checked: the type check and the full test suite (2353 tests, none failed; 18 of them new for this release). Live, in the app run from source in an isolated window, with files made for the test: an EPUB, a Word file and a PDF printed by Chromium with a running header and page numbers, all of the same 4,822-word book in 6 chapters. The three came out the same: 6 chapters of the same sizes and the same 26,570 characters of text, with the PDF's header and page numbers gone. On the Voice page and in ScriptFlow the chapter dialog opened, unticking chapters changed the count and the words (3,120 of 4,822), Load put the text in the box, Cancel loaded nothing, and a short Word script loaded straight away.
- Not checked: real books and real PDFs (the test files are generated and the PDF is simple one-column text), PDFs with two columns, footnotes or scanned pages (a scan with no text is refused with a sentence that says it needs OCR), Hindi documents, DOCX files with tables or lists, and the packaged app. Audiobook rendering (M4B, chapters in the audio, tone memory) stays out: it was only ever a candidate for a separate app.

## [3.2.116] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **Offline transcription: Whisper on this computer, free and with nothing sent out.** A new **Offline transcription** box on the Voice page installs Whisper base on your word (one download of 208 MB from the official sherpa-onnx release, checked against its pinned SHA-256; about 160 MB stay on disk, in the same folder as the other offline models). Tick *Use it for transcription*, or choose **Whisper on this computer (offline, free)** under Settings → Subtitle transcription, and every place that transcribes (word times on a clip, Dub a clip, `voice_dub_lines`, `voice_captions`, `voice_check_speech`, subtitles from a clip) runs it. It is free, so those places no longer ask the "this can use credits" question and the tools need no `confirm`.
- A recording is cut at its pauses into stretches of up to 28 seconds (Whisper reads 30 at a time), each stretch is read, and the words are placed on the speech in the sound. The Activity panel shows the progress, and it can be canceled between two stretches. A stretch that reads like the filler Whisper invents on noise is left out.
- With **Tell the speakers apart on this computer** (3.2.114) it is a fully offline dub: words from Whisper, who speaks from the speaker tools.

### Fixed

- A transcribed clip whose word times were only placed on the speech is now marked "sound" (not "transcript"), so captions say they are placed and trimming does not trust them as measured.

### Checked and not checked

- Checked: the type check and the full test suite (2333 tests, none failed; 15 of them new for this release; one unrelated network test failed once while the computer was busy and passed on its own and on a second full run). Live, in the app run from source in an isolated window: the real install (74 s, checksum matched, only the three int8 files kept), English dub lines read exactly ("The morning train leaves the station at 6 and nobody ever seems to be late."), an 85-second recording in three stretches, no credits question, the Voice page box and the Settings choice, and the speed: about 0.2 to 0.3 seconds of work for each second of speech on this PC.
- **Word times are placed, not measured.** Against a 19-second Edge clip whose real word times were known (60 words): the start of a word was within 0.1 s for 24, within 0.25 s for 51 and within 0.41 s for all 60 (mean error 0.15 s). A word can land further off where Whisper leaves a sentence out. Good for captions, not for editing to the frame.
- **Hindi is poor at this size.** Whisper base wrote a Hindi sentence in Latin letters with wrong words ("Subhah ki ghar, iksha hap bhajhe station se nikalti hai…"). English is the language it suits; the box says so. A larger model (small is 609 MB, turbo 537 MB) would do better and needs your OK to download.
- Not checked: real recordings of people (only synthetic voices and one Edge voice were used), noisy audio and music, languages other than English and Hindi, the packaged app and macOS.

## [3.2.115] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **Speaker tools (offline): "does this voice still sound like itself?" and "who speaks when?" on this computer.** A new **Speaker tools (offline)** box on the Voice page installs two small models on your word (two files, 36 MB in all, from the official sherpa-onnx releases, each checked against its pinned SHA-256; they go into the same folder as the voice model, and nothing is downloaded until you press Install). They need no key, no credits and no graphics card, and nothing leaves the computer.
- **Check voices** (a button above the clips): every finished line is turned into a fingerprint of its voice and compared with the others of the same speaker (or the same voice). Each clip gets a badge: *same voice* from a score of 0.90, *check* from 0.80, *different voice* under 0.80, *too short* when there is under 1.5 s of speech. The same check is the agent tool `voice_check_drift` (give it a reference clip, such as the original recording, or let it use the most typical clip of each speaker).
- **Tell the speakers apart on this computer** (in *Dub a clip*, and `voice_dub_lines` with `speakers: "local"` or `"auto"`): who speaks when is found from the sound alone and put on the transcript, for a transcription that does not say who speaks (Gemini) or to replace its guess. Say how many people speak when you know. `voice_diarize` gives the turns of a clip directly.
- A model install is now one shared piece (`electron/local-models.js`) used by the voice model and the speaker models: a pack of one or more files, each checked, put together and moved into place, with the marker written last.

### Fixed

- Pressing **Install** twice quickly could start two installs (the lock was taken after a wait). The lock is now taken first.

### Checked and not checked

- Checked: the type check and the full test suite (2316 tests, none failed; 32 of them new for this release). Live, in the app run from source in an isolated window: the real install of the speaker tools (16 seconds, both checksums matched), fingerprints of real clips through `voice_check_drift` (three lines of one voice scored 0.91; a different man scored 0.71 and another 0.80), and `voice_diarize` on recordings with known turns: the turn edges came out within about 0.1 s of the truth, and with the number of speakers given, a woman and a man and also two similar men were separated perfectly.
- Measured, not a flaw to hide: with the **count left to the tool**, the test voices (made by one model, so they sound alike) were merged into one speaker at the default setting; a lower threshold (0.2) found them without splitting one voice in two, but real people were not tried. So the tools say to give the count, and a recording where only one speaker is found says so.
- Not checked: diarization on a real recording of people speaking (only synthetic voices were available), the drift check on real cloned voices, the packaged app, and macOS. A score is a measurement, not a judgement: the middle band (0.80 to 0.90) is where two voices of the same kind (two men, two women) also fall, so it says "check", and a person listens.

## [3.2.114] - 2026-11-27

Built and checked from source; first packaged in 3.2.123.

### Added

- **Local voices (offline): a free voice engine that runs inside the editor, in English and Hindi.** A new "Local voices (offline)" tab on the Voice page. It uses the Kokoro model through sherpa-onnx, so once it is installed there is no internet, no key and no credits, and nothing leaves the computer. It has 28 English voices (American and British) and 4 Hindi voices. Pick one and play a sample like any other engine. The speed slider, the compare tray, speaker voices, ScriptFlow narration, character voices, the agent tools (`voice_speak` with `engine: "local"`) and the voice self-test all work with it, and a line made once is reused from the stored line instead of being made again.
- **The install is a button, on your word.** The tab says what will be downloaded (one file of 126 MB from the official sherpa-onnx release on GitHub), the licence (Apache-2.0), the models folder and the free space. The folder is suggested as a second drive when there is one (`D:\ai-video-voice-models`), because the system drive is often short of room; **Change…** picks another. Nothing is downloaded until you press **Install**. The file is checked against its published SHA-256 before it is unpacked; a wrong checksum, a wrong size, a redirect away from GitHub or too little room stops the install and leaves nothing behind. **Cancel** works during the download.
- **A worker process holds the model**, so a long clip does not freeze the window and a crash of the native library takes down only the worker. It starts when a clip is wanted and stops after two idle minutes (the model takes 300 to 450 MB of memory). A long text is read in parts of at most 400 characters, cut at sentence ends (the Hindi danda too) and joined with a short pause.
- A mood or a speed note in a script line changes the speed of a local voice (it has no pitch or volume control).

### Changed

- The app now ships the `sherpa-onnx-node` library, pinned to 1.12.40 and unpacked from the app archive. It is not the 2.x line: 2.x removed the phonemiser that Hindi needs.

### Checked and not checked

- Checked: the type check and the full test suite (2261 tests, none failed; 40 of them new for this release). Live, in the app run from source in an isolated window: the install into `D:\ai-video-voice-models` (95 seconds, checksum matched, unpacked, marker written), a real download canceled at 45% (nothing left behind), English and Hindi voices through the Voice page, `voice_speak` with the local engine (the second call reused the stored line), and the voice self-test in Hindi (working, no clipping). Speed on this PC (a GTX 1050 Ti that is not used): about 2 seconds of work for each second of speech, so a 10-second Hindi line takes about 25 seconds.
- Not checked: the packaged app (the worker file and the library have to be unpacked from the app archive; the settings are in `package.json`), a macOS build (a universal build has to keep the native files of the two chips apart), listening by someone who knows Hindi (the Hindi voices were only judged by ear on samples), a script with several speakers all in local voices, and the offline voice as the backup for the free Edge voices (it is not offered there yet).

## [3.2.113] - 2026-11-27

Packaged and tagged v3.2.113.

### Fixed

- **Creating a new project while another one is open no longer renames and overwrites the open project.** The new project was saved by the render in which the old project was still open, so the open project's file was written again under the new name, the new project got no folder and its folder stayed empty, and later the editor could load the old project under the new name. The new project is now saved after the old one has closed, with the render that holds the empty state. Reproduced and checked live (Project A open, Project B created in another folder): before, A's file was renamed to "Project B" and B's folder was empty; now A keeps its name and B is created with its own folder.
- **A Filming batch now says that it uses Gemini, and shows when a Gemini step fails.** With a Gemini key set, "Continuity & context memory" is on by default: the app ranks the references of each shot and reviews every finished clip with Gemini, also when another provider (for example VEO Studio) makes the clips. The batch dialog now says so ("This batch also uses Gemini ... whichever provider makes the clips") and how to turn it off. When the Gemini review or the reference ranking fails (for example the daily free limit is used up), one notice now says why and that the clips are still filmed without it; before, the failure was only in the log and 38 clips could be filmed without a word. One notice per kind every 30 minutes. Checked live with VEO Studio: the dialog text and, with Gemini's limit used up, the notice after the clip.

## [3.2.112] - 2026-11-27

Packaged and tagged v3.2.112.

### Added

- **A Guide page in the sidebar (Project group, all modes).** "Writing a package" shows the four format documents (Production Bible format, Shot template, Bible template, Script format rules) with their tables, a search box over all of them, the preset id tables for camera, lens, movement, shot type and lighting (built from the app's own lists, with a Copy table button), and "What is new" from these release notes with a "New since your last visit" badge. A document joins the Guide by starting with the line `<!-- guide: writers | title: ... | order: N | summary: ... -->`, so new documents appear in the next build without editing the page. A test fails when the importer reads a table column that no Guide document names. "Using the app" has two pages (How an import works, with a diagram; From package to film) and "Tutorials" has three (write and import a package; make a picture and fix a bad one; Check frames and the review). `npm run guide:bundle` writes one file for the public site; when `GUIDE_BUNDLE_URL` (src/config/guideSource.ts) is set, the Guide offers a newer published guide, after checking its hash and that it is not older. The address is empty for now, so no request is made.

### Fixed

- **Prop and product pictures no longer take a room, plants, a lamp or other objects from the film's look line.** The look line put on a prop picture said things like "steady lamp glow", "pre-modern domestic and botanical settings" and "clay, brass, cotton and palm-leaf textures", and the image model drew them: a room and flowers behind a brass lamp, a lit lamp next to a palm-leaf manuscript, a cloth and a palm-leaf plate beside a meal plate. For an object the look now keeps the style name and palette and leaves out clauses that name a place, a light source, plants or materials (the object's own description is not filtered, so a lamp prop is still a lamp). Checked live with VEO Studio on the Agni project: the lamp, the manuscript and the meal plate each came out as one object on a plain backdrop.
- **A voice-only narrator is no longer listed as "in frame" for the continuity review.** A shot that lists no character got its characters by matching names in its text, and a line such as "AUDIO: Narrator speaks the line" matched the Narrator reference, so the review marked the shot down for a missing narrator (shot S07-01 scored 65%). A character marked voice-only now never matches a shot's text. On the Agni project this removes the Narrator from 22 shots; the review itself was not re-run (the Gemini daily limit was used up).
- **The Filming batch dialog now says when self-refine is on.** Self-refine films a clip again when the Gemini review marks it as drifted, up to three films per shot, and it is on by default whenever a Gemini key is set, also when another provider makes the clips. In a live test two shots took 13 and 10 minutes instead of 3 with no warning. The dialog now says "up to 3 films per shot (up to N films for these M)" and that each extra film spends video credits, and the checkbox says "up to 2 extra films per shot".
- **Assemble rough cut works on a reopened project.** After a project was closed and opened again, Filming > Assemble rough cut said "No shot has a filmed clip or a recording yet" although every shot had its clip, because it found clips only through library items that a session creates while filming. It now makes the library item for a filmed clip that is missing from the library, as Review > Export to Timeline does. The hint on "Build soundtrack from cues" now says where to put the clips on the Timeline. Checked live on a copy of the Agni project with an empty library and Timeline: 38 clips placed, 298.3 s.
- **A clip no longer shows garbled caption text from the continuity sentence.** The motion prompt carried "Continuity anchors: preserve Shot 29, Manuscript Study — Day, Five Elements Studio — Day, ..." and the video model drew those words onto the clip (a chapter card showed "Shot 29 / Manuscipp Studiio – Day"). The sentence now names nothing ("Keep the same people, place and objects as in the reference images."), title and chapter cards get none, and an old sentence stored in a shot's motion prompt is removed before filming. Checked live on VEO Studio: the re-filmed chapter card shows only its title.

### Removed

- Nothing recorded yet.

## [3.2.111] - 2026-11-27

Packaged and tagged v3.2.111.

### Fixed

- **The Gemini Continuity Review now shows under Activity.** A review of a whole film was only a line in the loading bar, so leaving the page hid it. It is now a task in the Activity panel with "Shot n of m", a progress bar and a **Stop review** button; a failure (for example a quota error) is listed there too. Stopping keeps what was already reviewed.

### Checked and not checked

- Checked: the type check and the full test suite; live check in the packaged 3.2.111, see the git tag message.
- Not checked: a full review with real Gemini answers (the key still has no quota, APP-111).

## [3.2.110] - 2026-11-27

Packaged and tagged v3.2.110.

### Fixed

- **Expression pictures on a character sheet are framed the same, with the face filling the frame.** In the Look tab, the Neutral expression came out smaller than the other seven (a head and shoulders in a small part of the picture, with a lot of empty space). The prompt asked for "head and shoulders only", which the model read loosely. Every expression now asks for "the head fills the frame from forehead to chin, with only a sliver of the shoulders". Two wordings were tried against the old one on a person and a fox; the first ("the face fills most of the frame") framed tighter than before, and this stronger one is the shipped wording.

### Checked and not checked

- Checked: the type check and the full test suite; the prompt test now checks the new framing line and that the old words are gone.
- Checked in the 3.2.110 package against the 3.2.109 build: see the git tag message.
- Not checked: the other six expressions with the new wording (only Neutral and one other were compared).

## [3.2.109] - 2026-11-26

Packaged and tagged v3.2.109.

### Fixed

- **The "quota used up" message says what is used up and when it comes back.** It ended with the raw JSON from Google. Now, for the daily free-tier cap, it reads: "Gemini's daily free-tier limit for gemini-3-flash is used up (20 requests a day). It comes back in about 16 h 2 min. Turn on billing for the key's Google project, or try again later." The model, the daily limit and the wait are read from Google's answer; when the answer names none of them, the plain sentence stays.
  - Checked live against a key whose daily quota was really used up: the Gemini Continuity Review stopped after 12 seconds with the sentence above. Unit-tested: the real answer, a plain answer, the wait in both of Google's forms (4 new tests).
  - Not checked: a quota that is not a daily one, in a real run.
- **Check frames no longer calls the numerals of a clock face "text that should not be there".** On the Juno film it flagged the clock in shot 2: "xii, i, ii, iii, iv, v, vi, vii, viii, ix, x, xi". Three or more different clock numerals read together (Roman or Arabic, 1 to 12) are now taken as a clock face and ignored, for a frame that should have no text and for the extra words on a card. One or two numerals alone are still read as text, so a stray "II" is still flagged, and a sign next to a clock ("BAKERY") is still flagged without the numerals in the message.
  - Unit-tested (2 new tests, the real clock among them).
  - Not checked live: the key's daily Gemini quota was used up, so Check frames could not be run again; the flag saved on shot 2 stays until the check is run again.
- **Importing a package with "replace shots" no longer wipes the pictures and clips of the shots it lists.** The option is meant to drop the shots the package does not list. It started from an empty list, so a shot the package did list lost its generated picture and clips as well, and had to be made again. Now the listed shots are merged as in any re-import (they keep their pictures and clips) and only the unlisted ones are dropped. ScriptFlow's "Replace shots" is not touched: it still starts from a clean list.
  - Unit-tested through the whole import (a listed shot keeps its picture, an unlisted one is dropped, and without the option the extra shot stays).
  - Not checked live: the import screen does not offer the option; it is used by the agent import tool.
- **Importing a script package no longer warns about the generator's push report.** The generator writes `6_Push_Report.md` next to the package files; every import printed "was not recognised ... and was skipped" for it. That file is now left out quietly. Any other unknown file is still reported.
  - Unit-tested (the report gives no warning, an unknown file still does).
  - Not checked live: an import of a generator project in the app.

## [3.2.108] - 2026-11-26

Packaged and tagged v3.2.108.

### Fixed

- **A Gemini key that has run out of quota now stops with a message, instead of about 40 minutes of "Reviewing...".** In a check with a key whose quota was used up, Gemini Continuity Review retried the "You exceeded your current quota ... billing details" error five times for each of the 15 shots (waiting 2, 4, 8 and 16 seconds), showed no progress, and ended on an empty summary with no error. A quota that has run out is now recognised and stops at once with one plain sentence ("Gemini says this API key has run out of quota, so nothing more can be sent to it for now. Check the plan and billing for the key, or try again later."), and the review stops at the first shot instead of trying the others and falling back to the embedding review, which uses the same key. A short per-minute limit is still waited out, for as long as Gemini says (up to 90 seconds); a plain "resource exhausted" keeps the old backoff. This applies to every Gemini call that used the retry helper, not only the review.
- **The review shows its progress.** The loading line reads "Running Gemini Continuity Review... shot 3 of 15" while it works.

### Checked and not checked

- Checked: the type check and the full test suite; new tests for how a quota message is read (hard quota, daily limit, per-minute limit with a named wait, plain 429, other errors), for the retry rules (one call and no waiting on a hard quota; the named wait on a per-minute limit; the old backoff and give-up on a plain 429; overloaded, 400, 404 and permission errors as before) and for the plain message.
- Checked in the 3.2.108 package: see the git tag message.
- Not done: the review is not listed under Activity (the tracker keeps that as a separate item).
- Not checked: a real key whose quota is used up (a stand-in answering 429 was used instead).

## [3.2.107] - 2026-11-26

Packaged and tagged v3.2.107.

### Added

- **Saving now says when a picture is stored inside the project file.** A picture field the saver does not know about stays inline in `project.json` as about 1 MB of text each, and every save rewrites it; that is how the character sheet pictures made a 14 MB project file (fixed in 3.2.101) without anyone noticing. On every save the project record is now scanned for picture data (a data: url of about 75 KB or more) and, if any is found, the log gets a plain line: how many pictures, how many MB, and the first fields (for example `[project save] 1 picture is stored inside project.json (1.1 MB) instead of as files ... First: $.references[0].futureSketchUrl`). The save itself goes ahead as it always did, and the project still opens: the saver never rewrites a field it does not know, because the loader would not turn the path back into a picture. A test also checks that every picture field the saver knows (the main picture and its versions, angles, swimsuit base, outfits, the four Look tab fields, shot frames) is written as a file and leaves the guard quiet.

### Checked and not checked

- Checked: the type check and the full test suite; new tests for the scan (found anywhere, with path and size; tiny data urls and long text ignored; depth and count limits), for the warning on an unknown picture field (the project still saves and opens), and for the known fields staying quiet.
- Checked in the 3.2.107 package: see the git tag message.
- Not checked: the warning in a real project with an unknown picture field (none exists today; it is covered by the test).

## [3.2.106] - 2026-11-26

Packaged and tagged v3.2.106.

### Fixed

- **A batch can no longer be started twice at once.** On Storyboard, Regenerate > "All 2" (and every other batch start: Generate remaining, From the first, Selected, From a chosen item) asks for a confirmation first, and the check "is a batch already running?" was made before that dialog. Two starts in quick succession (a very fast double click, Enter pressed twice) both passed it, both showed a dialog, and confirming both launched two batches: in a test, shot 5 got two new versions and shot 6 got none. While one start is waiting for its confirmation, a second is now turned away, and the check is made again just before launching. A resumed batch is also held back while a start is waiting.

### Checked and not checked

- Checked: reproduced live in the installed 3.2.103 (two starts in one instant, both dialogs confirmed: shot 5 went from 2 to 4 versions, shot 6 stayed at 2); the type check and the full test suite; new tests for the start gate (two starts in the same instant launch one batch; the gate opens again after a finished, cancelled or failed start). Checked again in the 3.2.106 package: see the git tag message.
- Not checked: a long batch of about 75 frames (APP-082).

## [3.2.105] - 2026-11-26

Packaged and tagged v3.2.105.

### Fixed

- **Pigeons (and a family) in the bell room of the Juno film.** Three causes, found by reading what the app really sent and by looking at the pictures it made:
  - The film's own rules reached the image model as things to leave out: "No shot shows danger to the birds" went out as "Avoid: ... shot shows danger to the birds", which drew birds, and "beeping between words" went out too. An "Avoid" entry that is a rule about the film (it names a shot, says "shows" or "depicts", or is about sound or narration) is now left out, and "text in the picture except the title card" keeps only "text in the picture".
  - The look line "polished 3D family animation" made the model draw people. The word "family" is taken out of the art-style lead and trail of every picture prompt (the look stays: "3D animation").
  - A picture of a place (an environment reference) was made from the whole film look, with its "characters with large expressive eyes", and without any instruction to leave the place empty: the Clock Tower Bell Room came back with pigeons and three people who are not in the story, and every frame set in that room copied them. An environment picture now takes the look without the clauses about people, and asks for the place alone ("A wide establishing view of the place itself, nothing but the location in the frame") unless its text says the place is busy ("a crowded market square").
  - Checked live in a second editor with the real image service: the sent prompt ends "Avoid: dark shadows, violence, text in the picture."; the new Bell Room picture is an empty room; two frames made from it (shots 5 and 6) have no pigeons. Before, the frames had up to six pigeons, also when only the prompt was fixed.
  - Not checked: other projects and other image services. Pictures made before this change are not changed: a project needs its environment pictures, and the frames that copied them, made again.

## [3.2.104] - 2026-11-26

### Changed

- No separate release notes were written. The changes of this build are listed in the releases around it.

## [3.2.103] - 2026-11-26

Packaged and tagged v3.2.103.

### Fixed

- **Retro 80s Anime now shows film grain.** The picture came out clean and digital, and one render drew a large neon sign with readable lettering. The look now asks for "heavy visible film grain and dust specks across the whole frame" and avoids readable text and lettering on signs. Four new wordings were tried in real projects against the old prompt (one look per project, same market-square scene): this one gave clearly visible grain and kept the 80s anime character; a film-print wording lost it, and adding scratches added black bars at the sides. The tile on World > Look was made again.

### Checked and not checked

- Checked: the wording in real renders against the old frame (above); the type check and the full test suite; a test checks the grain wording and the avoid line.
- Not checked: the 3.2.103 package rendering a project with the look (the prompt was tried as a custom look in 3.2.102, which uses the same wording).

## [3.2.102] - 2026-11-26

Packaged and tagged v3.2.102.

### Fixed

- **Four looks that looked like a normal photo now show their style.** Found by a render test of the 47 looks added in 3.2.90 (all 47 rendered and differed from one another; 43 followed their description). **16mm Indie Grain** now asks for heavy visible film grain; **CRT Screen Glow** for a picture "photographed off a CRT television screen" with scanlines, phosphor dots and curved glass; **Holographic Interface** for glowing hologram panels and fine lines floating in a dark space; **Clean Studio Product** for the subject isolated on a pure white backdrop with no environment (and avoiding buildings, streets and outdoor backgrounds).
- **Four looks no longer draw readable text into the picture.** **Silent Film Era** put a painted title card ("A Busy Day in the Market Square") in the frame, **Found-Footage Horror** a REC label and a date stamp, **Whiteboard Sketch Explainer** labels such as "CLOCK TOWER", and **Photocopy Zine Collage** handwriting; in a project the text repeated in every shot. They now avoid it (Silent Film: title cards and intertitles; Found-Footage: timestamp and REC label; Whiteboard: labels and lettering; Zine: handwriting). Holographic Interface also avoids readable text.
- The tiles of those eight looks on World > Look were made again from the new prompts.

### Checked and not checked

- Checked: each new prompt was tried in a real project first (same market-square scene, one look per project, Veo Studio) and compared with the old frame: all eight improved and none got worse; the type check and the full test suite; a new test checks the avoid lists and the key words of the weak looks.
- Not checked: the 3.2.102 package in a project (the prompts were tried as custom looks in 3.2.101, which uses the same wording); Retro 80s Anime film grain is still faint.

## [3.2.101] - 2026-11-26

Packaged and tagged v3.2.101.

### Fixed

- **Character sheet pictures no longer bloat the project file.** The pictures on a character sheet's Look tab (turnaround views, expressions, material swatches, scale reference) were kept inline in `project.json`, about 1 MB each: 15 pictures made a 14.9 MB project file that had to be rewritten on every save. They are now saved as picture files under `media/images/references/sheet/`, like angles and outfits, and read back from there. Projects saved earlier, with the pictures inline, open unchanged and are converted the next time they are saved.

- **A turnaround view is one figure.** The prompt for a turnaround picture said "turnaround sheet", and for a cartoon fox the model drew front, side and back together in the Front slot. The turnaround and expression prompts now ask for exactly one figure (or one face) with no other views.

### Checked and not checked

- Checked: the type check and the full test suite (2,193 passed, 0 failed); a new test saves a character with turnaround, expression, swatch and scale pictures and checks that each is written as a file, that `project.json` holds only paths, and that they read back (including an older inline picture).
- Checked in the packaged app: see the git tag message for the real-project save and reload.

## [3.2.100] - 2026-11-26

Packaged and tagged v3.2.100.

### Added

- **Generate buttons on the character sheet's Look tab.** Turnarounds, expressions, material swatches and the scale reference could only be uploaded by hand, so they were always empty. Now: **Generate turnaround** makes the front, side and back pictures from the base picture (each slot also has Generate / Again); **Generate expressions** makes the ticked ones of Neutral, Happy, Sad, Angry, Surprised, Afraid, Thinking and Laughing; **Generate swatches** makes a flat close-up per material you type (or the materials found in the description and outfits), from text alone so no face or person appears; **Generate** on the scale reference makes a full-body picture next to a measuring marker, using the scale notes. Each picture is saved as soon as it finishes. Turnarounds, expressions and the scale picture use the Angle model setting.

### Changed

- **Empty character sheet tabs say why.** With no base picture, the Look, Wardrobe and Angles tabs now say the base picture has to be made first, and the Look buttons that need it are disabled. The Versions tab explains when versions appear.

### Checked and not checked

- Checked: the type check and the full test suite (2,191 passed, 0 failed); six new tests for the prompts (view named, identity anchor, no story events or co-stars, no person in swatches, materials found as whole words).
- Not checked: the buttons against a real image model, and the sheet in a project with a character.

## [3.2.99] - 2026-11-26

Not packaged or tagged yet.

### Fixed

- **Mecha Anime no longer puts a giant robot in every picture.** The look's prompt named a subject ("giant robots"), so any image made with it got a robot. It now describes only the style: retro mecha anime, hard-edged cel shading, mechanical panel lines and decals, dramatic skies, heroic scale.
- **Webtoon Vertical Comic gives one clean wide frame.** It asked for vertical-scroll panels, which produced narrow comic strips with speech bubbles and text in a widescreen picture. It now asks for one wide comic frame and avoids speech bubbles, readable text and multiple panels.
- **Retro 80s Anime looks more 80s.** The prompt now asks for visible film grain, a soft halation glow, airbrushed highlights, slightly faded cel colours, hand-painted backgrounds, neon accents and a VHS-era look. The result is warmer and more period; film grain is still not clearly visible.
- The tiles of Retro 80s Anime and Webtoon Vertical Comic on World > Look were made again from the new prompts.

### Checked and not checked

- Checked: a second render test of the other 35 looks of the 3.2.94 groups, each as the only shot in a project (all 35 followed their look), and the three changed looks rendered again with the new prompts (details in `future-improvements/26-look-render-test.md`); the full test suite (2,181 passed, 1 skipped, 0 failed) and the type check; a new test checks that Mecha names no subject, Webtoon avoids speech bubbles and Retro 80s asks for film grain.
- Not checked: the 47 older looks from 3.2.90 in a project; film grain on Retro 80s Anime.
- Note: rendering looks as consecutive shots of one project is not a fair test, because each frame is anchored by the previous one; the test notes describe a clean method.

## [3.2.98] - 2026-11-26

Tag `v3.2.98`.

Fixes from the retest of the Juno film's prop pictures (`qa-reports/4_GENERATOR_TEST_JUNO.md`).

### Changed

- **A picture of a prop or product is built like the character picture.** The prompt is now: the object (the card's prompt without style tails, people, text and "no ..." rules, and without the word "family" in "family animation look"), the look and palette, "plain neutral white or light gray background, nothing else in frame", "the whole object visible, centred, even lighting", "Only this one object is in the picture", the locks, and your own **Leave out** text as "Do not include: ...". Before, the object was about 15 words at the end of a prompt of about 120: a long style block first, with "Art style: ... every figure, face, hand, object and background is rendered ...", then the film's own "never show" list. The model answered with scenes: families, birds, a squirrel and made-up titles ("SUNRISE BELL") around a bell, a nest and a handbell.
- **The prompt of an object picture is sent in its own order.** The app reshapes a prompt for the image model, and in a capture of the real request it moved the object description to the end, behind the look and the rules. A prompt built for one object is now sent as written (Midjourney still gets its parameters), and the panel on the card shows the same text.
- **Pictures of a prop or product no longer get** the style lock sentences, the world's "never show" list ("no shot shows danger to the birds" became "Avoid: danger to the birds"), the Moodboard's lighting and composition notes, the genre line "Gentle family adventure", look-note lines that name text ("no text in the picture except the title card") or are written as "no ...". Pictures of characters keep their style, without the lighting and composition notes and the lines that name text.

### Added

- **Leave out** on prop and product cards (and a `leaveOut` column in the bible's §8 table): what the picture must not show.
- **The "Prompt for ..." panel on a prop or product card shows the exact text the picture is made from**, with Copy, in place of the card prompt alone.

### Fixed

- The "object only" rule of 3.2.91 switched itself off when a prop's own text had the word "family" (it read it as "meant to be shown with a person"), which was every prop of the Juno film. It is replaced by the structure above.

### Checked and not checked

- Checked: unit tests of the prompt (order, locks, leave-out, nothing about people, text or the film's rules), of the import of the `leaveOut` column and of the cleaning of style lines; the type check; the full suite.
- Live, in a second editor on the packaged-test build with the real image service, the sent text read from the app's own process: 3 props (the great bell, the nest, the handbell) twice each. All six pictures show one object alone on a plain light backdrop, no people, birds, animals, text or scene. The sent prompt starts with the object, ends with the "Only this one object" line, and has no "never show" list.
- Not checked: other styles and other image services; the Leave out field in a live picture (unit tests only); a real project with many props.

## [3.2.97] - 2026-11-25

Tag `v3.2.97`.

### Fixed

- **`voice_dialogue_place` said where the dialogue would have been, not where it is.** Found while running a whole dub in the packaged app: with the lines given a start of their own (a dub puts each line at the time the original was said) and audio already on the Timeline, the answer said the dialogue began at 5.4 s and ended at 10.4 s (the end of the audio already there, and the end of a layout nobody used) while the clips sat at 0.2 s and 3.0 s. `start` and `end` are now the earliest start and the latest end of the lines as they were placed, and the tool's text says so. The same cause had a second effect: a line without a start of its own that came after lines given one was put where the natural layout would have had it (near the beginning, before the lines given a start) instead of after the line before it, as the tool says; it now follows from where that line was put. A start that is not a number of seconds from 0 up is ignored, and the lines of the Voice page (which give no starts) are laid out exactly as before.

### Checked and not checked

- Checked with 4 new tests that run the real tool: the reported dub (an original clip on the Timeline, two lines given starts of 0.2 s and 3 s: the answer is 0.2 s to 5.2 s and agrees with the clips on the Timeline), a mix of lines with and without a start, the natural case (start 10, answer 10 to 16.5), and the layout itself (a start is exact, the lines after follow from it, bad starts are ignored, a silent line can be given one). The full suite (2,172 tests, 1 skipped) and the typecheck pass; `npm run fuzz:voice` now also gives lines random starts, bad ones among them: 7 seeds of 3,000 rounds and one of 12,000 found nothing.
- **Not checked.** The packaged app with this fix: it was found there, and the tool's own test runs the same handler, but nothing was rebuilt for it.
- **Not built.** Nothing else about dub placement was changed.

## [3.2.96] - 2026-11-25

Tag `v3.2.96`.

Fixes from the card test of 3.2.92 on "Juno and the Silent Bell" (`qa-reports/4_GENERATOR_TEST_JUNO.md`, findings 15 to 17).

### Changed

- **Export to Timeline replaces a shot's clip instead of adding it again.** After filming one shot again, Export to Timeline put all 15 clips on the Timeline a second time (30 clips). When the Timeline already has clips from an earlier export, the button now asks: **Replace those clips** (each exported shot takes the place of its clip; the clips after it move to close the gap; a text card over it follows; trims and effects on a replaced clip are not kept; everything else stays) or **Add after** (the old behaviour). A shot with no clip yet is added at the end. The media of a replaced clip leaves the Media Bin when nothing else uses it. A first export does not ask.

### Fixed

- **A card the app draws is no longer put over a picture that may already show the title.** "Place text cards" asked only for shots set the other way. The shot now records that its picture was made as an empty background plate (`cardPlate`, set when the picture is made); an app card on a picture or clip with no such record (made before, or made with the words in the prompt) asks "Title may already be in the picture" (Skip them / Draw all cards). Pictures made by an earlier version have no record, so the question appears once for them.
- **The export used the old clip of a shot that was filmed again.** A clip just filmed is read from its saved file (3.2.39), and the file was always taken to be `shot_NN_video.mp4`. Once a shot has been filmed again, its clips are saved as `shot_NN_video_v1.mp4`, `_v2.mp4` and so on, and the file without a number stays with the first clip, so the film kept showing the first clip (found when shot 3 was filmed again and the export still had the old title). Export to Timeline and Check sound now use the numbered file of the clip in use.
- **A card background plate has its writing taken out.** The image model often paints a title of its own on a plate it was told to leave empty (the test film got "SUNRISE SQUARE" over the town square, twice). After a card plate is made, the app now sends it back once with "Remove every word, letter, number, sign and logo from this picture ... change nothing else", and keeps the cleaned picture (the first one stays as an earlier version). If that second call fails, the first picture is kept. It costs one more image call per app card.

### Checked and not checked

- Checked: unit tests for the replace, the shift of later clips and of a covering card, the added shot, the plate flag; the type check; the full suite.
- Checked in the packaged 3.2.96 on the real Juno project (VEO Studio): the card plate of shot 3 first came back with "SUNRISE SQUARE" in the corner and the second pass took it out (the first stays as an earlier version); Export to Timeline asked "Replace those clips / Add after" and replaced 15 clips, leaving 15 clips and the card (16); Place text cards then said "Every text card is already on the Timeline" and did not ask about the title.
- Checked in the rebuilt 3.2.96 (numbered-file fix): after Replace and an export, the film at 17 to 24 s shows the new clip made from the cleaned plate with the app's title drawn once, and no title baked into the picture (before, the export still showed the first clip with its own bold title).
- Not checked: a shorter or longer clip moving the later ones in the real app (unit tests only), a first Export to Timeline that must not ask, and a plate whose lettering the second pass could not remove.

## [3.2.95] - 2026-11-25

Not packaged or tagged yet.

### Added

- **A notice for looks this version does not have.** If a project lists a look the editor cannot find (for example a project made in a newer version, or an id typed into the agent tool), World > Look now says so in **Selected looks**, names the looks, and offers **Remove**. Before, they were skipped without any sign and the images simply came out without the look. `project_update_world` also answers with `unknownLookIds` and a warning.
- A render test of the new looks (plan `future-improvements/26-look-render-test.md`): 21 storyboard shots with one neutral subject, rendered through a project with the look set. 20 clearly followed the look.

### Fixed

- **Tanjore Gold-Leaf Painting no longer removes people.** Its avoid list kept out "human figures", so a shot with a woman and a dog came out with only the dog. It now has no avoid list.
- **Nature Documentary Wide** no longer lists "people" in its avoid list, which clashed with any shot with people in it. It still keeps out text overlays and staged poses.
- **16-Bit Pixel Art** no longer invents garbled game interface text; it now avoids interface text and HUD.
- **A rendered frame could be reported as missing.** `project_generate_shot_images` checked for the new frame straight after the render, before its URL was swapped in, and sometimes answered "No new frame was produced" although the frame was saved (seen on a matte clay shot). It now waits up to 6 seconds before giving up.

### Checked and not checked

- Checked: the full test suite (2,159 passed, 1 skipped, 0 failed) and the type check; new tests cover the unknown-look helper, the agent tool warning, the wait for a new frame and the three avoid lists; the render test above.
- Not checked: how many of the other looks (about 130 not sampled) render well in a project; the packaged-app check of the new notice is recorded in the pull request.

## [3.2.94] - 2026-11-25

Not packaged or tagged yet.

### Added

- **50 more visual looks, 150 in all** (plan 25 in `future-improvements/`), in five new groups on World > Look: **Anime and manga** (15: Gentle Pastoral Anime, Spirit Forest Anime, Sunlit Summer Anime, Rainy Day Anime, Shonen Action, Shojo Romance, Mecha, Retro 80s, Magical Girl, Dark Fantasy Manga Ink, Seinen Crime, Chibi Cute, Sports Energy, Slice of Life, Webtoon), **Paper and craft** (11: Paper Cut-Out Layers, Shadow Puppet Silhouette, Cut-Out Collage Animation, Kirigami Pop-Up Book, Felt and Yarn, Quilled Paper, Embroidery Thread, Stained Glass, Mosaic Tiles, Chalkboard, Crayon Child's Drawing), **Print and graphic** (12: Ukiyo-e Woodblock, Art Nouveau Poster, Art Deco Glamour, Bauhaus, Risograph, Blueprint, Cross-Hatch Etching, Vintage Travel Poster, Mid-Century Modern, Constructivist Poster, Halftone Newsprint, Screenprint Gig Poster), **3D and game** (7: 16-Bit Pixel Art, Voxel Block World, Cel-Shaded 3D, Vinyl Toy Figure, Matte Clay 3D, Retro Console 3D, Hand-Painted Game Fantasy) and **Folk and traditional art** (5: Indian Miniature Painting, Madhubani, Tanjore Gold-Leaf, Kalamkari Textile, Temple Fresco Mural). The twelve group tabs scroll sideways.
- **Styles are described, not named.** Looks such as Gentle Pastoral Anime describe the feel (soft hand-painted skies, warm countryside, wind in the grass) instead of naming a studio or artist, and the search finds them by words like soft, pastoral or hand-painted. No label or prompt names a studio, artist, film or character.
- Each new look has its own picture, generated with the editor's `veo-studio-image` model (16:9, 1K) from an original scene and cut to a 480 by 300 tile of 72 KB at most. The prompts are in `future-improvements/25-more-looks.md` and `25-look-picture-prompts.md`.

### Changed

- **36 older look thumbnails were replaced with original pictures.** About 21 of the first 51 thumbnails were stills from well-known films, shows or games, or well-known artworks (for example Grand Budapest, Blade Runner 2049, Dune, Hereditary, Midsommar, Tron: Legacy, Sin City, the Matrix, Studio Ghibli, The Incredibles, The Wizard of Oz, Wallace and Gromit, Minecraft, Warhol, Hopper and Dali), and about 15 more had no known source. All 36 that were not made inside the app now use original pictures made from each look's own prompt. The 15 pictures made inside the app (Retro-Futurism to Comic Book) are kept. The 36 old image files are deleted, so the app is about 3 MB smaller even with 50 more looks.

### Checked and not checked

- Checked: the full test suite (2,155 passed, 1 skipped, 0 failed); all 36 replacement and all 50 new pictures looked through on contact sheets (original scenes, no recognisable characters, no readable text); and that the packaged 3.2.93 app, rebuilt properly, runs and shows the World and Look pages in Light and Dark theme and at 1024, 800 and 640 pixels wide without sideways overflow.
- Not checked yet in this release's own build: the packaged app of 3.2.94 itself (see the note below) and how each new look's prompt renders in an image model inside a project.
- **Packaging note.** The packages first built for 3.2.90 and 3.2.93 were broken: they were built in a fresh folder with a shortcut to `node_modules`, which left out about 5,000 packages, and the app stopped at startup with "Cannot find module isexe". The commits are fine; only those two packages should not be used. A proper build of 3.2.93 (12,540 files in `app.asar`) starts and passes the checks above.

## [3.2.93] - 2026-11-25

Not packaged or tagged yet.

### Added

- **Pictures for the 49 new visual looks.** The looks added in 3.2.90 showed a gradient tile; each now has its own picture on World > Look, in the Visual Style picker and in the Image Generation workspace. The pictures were generated with the editor's `veo-studio-image` model (16:9, 1K, one per look), cut to 480 by 300 tiles of 70 KB at most (1.3 MB in all) and saved as `src/assets/styles/looks/<id>.jpg`. The subjects are original scenes: no text, no logos, no recognisable people or characters. The prompts are in `future-improvements/24-look-picture-prompts.md`.

### Changed

- Nothing in the app's code: a look's tile has used `src/assets/styles/looks/<id>.jpg` since 3.2.90, so the files are picked up on their own. A new test checks that every new look has a JPEG of a sensible size.

### Checked and not checked

- Checked: all 49 pictures looked through on one contact sheet (no text, logos or franchise characters seen), the full test suite (2,154 passed, 1 skipped, 0 failed), and in the browser version of the editor all 49 tiles loading as real 480 by 300 pictures on World > Look (no gradient tile left).
- Not checked: the packaged desktop app, Dark theme and the compact window width, and how each new look's prompt renders in an image model (the pictures were made from the look prompts, but no look was used in a project).
- Still open: the 51 original look thumbnails were not reviewed for where they came from.

## [3.2.92] - 2026-11-25

Tag `v3.2.92`.

Fixes from the retest of 3.2.91 on "Juno and the Silent Bell" (`qa-reports/4_GENERATOR_TEST_JUNO.md`).

### Added

- **Start over from the text** (the ⋯ menu of a prop, product or place picture). **Generate again** hands the old picture to the model as a reference, so a prop picture that had people in it gave them back. Start over makes the picture from the prompt alone; the old picture stays as an earlier version.

### Fixed

- **Generated title and chapter cards work with "Place text cards".** The app found a card only when its prompt began with "banner", "title card", "card" or "title". A package writes the card on a line of its own (`CARD: title | "Words" | drawn: video`) and its prompt begins "the words ...", so the button showed 0 cards. Importing a package now reads the `drawn:` value: `drawn: video` (the picture has the words) is not drawn again by the app, and `drawn: app` is drawn by "Place text cards" even though the prompt has no banner word. The card toggle on the shot shows the card's words from either source.
- **A prop, product or character is no longer attached to a shot by words that only describe the look.** In 3.2.91 only characters were covered; a new handbell was still attached to a clock shot because its description ended "polished 3D family animation look". Props, products and characters now match by name or tags only. A place still matches by its description, without words such as "polished", "family", "animation", "soft" or "round".
- **A wrong match saved on a shot before a fix no longer stays for ever.** The shot kept every context entry it had saved, so the sparrow stayed on the clock shot. The app's own entries are now worked out again each time; entries you added by hand are kept. (Two further gaps were found by retesting on the real project: the saved entries were merged back in a second place, and a prop whose tags repeat the style line ("3d-family-animation", "warm-morning-light") still matched by those tags; both are fixed.)

### Checked and not checked

- Checked: unit tests for each fix (card line, `drawn:` value, the shot-by-shot match and the saved-context rule, the picture handed to the model), the type check and the full suite (one failure, the "49 new looks" test from the 3.2.90 looks release, which fails on `main` too).
- Checked in the packaged 3.2.92 (run from its build folder, in a separate profile): importing the Juno package with `drawn: app` on the title card gave "Place text cards (1)" (0 before); with `drawn: video` it gave 0; imported shot descriptions no longer contain "STATUS: Planned" (0 of 15; it was 15 of 15).
- Checked in the real QA project (VEO Studio, the packaged 3.2.92): regenerating shot 2 (the clock) gave a saved context of its own place only; before, it listed the sparrow and the test handbell. **Start over from the text** on The Great Bell made a picture without people (it filled the bell room with cartoon birds, which it did not before; the picture is built from the prompt and the style frame, so the model adds a scene). Not checked: the `drawn: app` card placed on a Timeline. Not changed: Bolt changing shape between shots (needs the Gemini review and a key) and extra animals in a picture.
- Shots already imported keep their old fields; a re-import adds the `drawn:` value.

## [3.2.91] - 2026-11-25

Tag `v3.2.91`.

Fixes from the generator test of "Juno and the Silent Bell" (`qa-reports/4_GENERATOR_TEST_JUNO.md`).

### Fixed

- **A prop picture no longer holds people.** The reference image of a handbell came with a girl, an old man and a child. A prop or product reference now asks for the object alone, with no people, hands or animals. A prop whose own text says it is worn or held by someone (a necklace on a model) is left as it was.
- **A shot with no characters no longer picks up a character by its looks.** Shot 2 of the test film, a clock face, was given the sparrow reference because its text said "soft", "round" and "still", words in the sparrow's description. A character is now matched by its name or tags only; places and props still match by their description.
- **The Export file name starts from the project's title** ("Juno and the Silent Bell"), not the folder's name ("qa-juno-bell"). A name you typed yourself is kept.
- **A shot's description no longer keeps "STATUS: Planned, unrendered."** when a package is imported. The app tracks the real status, so the line only went stale after the clip was filmed. Other STATUS lines are kept.

### Checked and not checked

- Checked: new unit tests for each of the four (the people rule for props, the character text match with the test film's sparrow and clock shot, the file name from the title, the status line), the type check, and the full suite.
- Not checked: the packaged app. A new handbell picture and a new shot-2 frame were not made again; that needs VEO Studio and a new run.
- Not fixed: Bolt changing shape between shots (needs the Gemini continuity review and a key), extra pigeons in the bell room, and a "1 failed" label in the header that could not be reproduced after the session restarted.

## [3.2.90] - 2026-11-25

Not packaged or tagged yet.

### Added

- **49 new visual looks, 100 in all** (plan 24 in `future-improvements/`), in 7 groups: Cinematic and film 20, Animation and illustration 25, Horror and dark 9, Sci-fi and neon 18, Retro and lo-fi 11, Dreamy and abstract 9 and Real-world and documentary 8. Examples: Golden Hour Romance, Ink Wash, Found-Footage Horror, Solarpunk Garden City, Super 8 Home Movie, Nature Documentary Wide and Archive Newsreel. Each has its own prompt, and some have an avoid list (for example Ink Wash keeps out photographic detail).
- **Group tabs and a search box on World > Look.** The library shows how many looks match. The 51 original looks were sorted into the same groups and are unchanged.
- **The new templates pick their looks from the new library.** The 31 templates added in 3.2.89 now use looks that fit them (for example Cold Harbor 1962 uses Cold War Spy Grain and Archive Newsreel).
- **Pictures can be dropped in later.** A look's tile uses `src/assets/styles/looks/<id>.jpg` (or .webp, .png) when the file exists. The prompts for making the 49 pictures are in `future-improvements/24-look-picture-prompts.md`.

### Known gaps

- **The 49 new looks show a coloured gradient tile instead of a picture.** The pictures have not been made yet. Choosing a look works the same, and the look's prompt is what reaches the image models.
- The new looks also appear in the project's Visual Style picker, the Image Generation workspace and the Project Hub, because they share one list; the group tabs are only on the World > Look page.
- The 51 existing thumbnails were not reviewed for where they came from.

### Checked and not checked

- Checked: the full test suite (2,134 passed, 1 skipped, 0 failed), the type check, and in the browser version of the editor: the 100 looks, the group tabs, the search, picking a new look (the 1/4 counter), and the gradient tiles. New data tests check the 49 looks (ids, labels, groups, colours, no clash with the original 51 or with looks baked in from the Library) and that every template look exists.
- Not checked: how a new look's prompt actually renders in any image model (no image was generated), the packaged desktop app, Dark theme and the compact window width, and the Visual Style picker and Image Generation workspace with the larger list.

## [3.2.89] - 2026-11-25

Not packaged or tagged yet.

### Added

- **31 new world templates, 42 in all** (plans 19 and 20 in `future-improvements/`), in 8 categories: Fantasy 8, Sci-fi 9, Horror and thriller 3, Crime, spy and heist 4, Historical and period 5, Drama 4, Real-world and documentary 6 and Comedy and family 3. Examples: Frostmere Throne, Red Dust Colony, Hollow Hill, Cold Harbor 1962, Nature Documentary, How-to Workshop and The Branch Office. The documentary ones have places and rules only, no map or factions.
- **Category tabs and a Blank world card** on "Start with a world", and the same category tabs in the Browse templates sheet. Each card still shows its region, faction and place counts.
- **Templates light up the chips.** Every new template writes its genre, tone, era and technology with the exact chip names from 3.2.88, so the right chips are highlighted after loading. The 11 original templates now write their technology as chips plus a short note.
- **More presets for the Add sheets** (plans 21 to 23): region presets 18 to 78 (including 10 modern and real-world ones), faction archetypes 15 to 62, place presets 18 to 68, and 4 new lore packs (naval, crime and heist slang, spy tradecraft, science and lab terms), 10 in all.
- **Group tabs and an "Added" mark in every preset sheet.** Regions filter by kind, factions by 9 groups, places by 6 groups, templates by category. A preset that is already in the world shows "Added" (it can still be added again). Search works together with the tab.
- **Archetype chips on the Faction page.** The Archetype field now has suggestion chips from the 62 faction archetypes, in the same 9 groups, with search and a "My archetypes" tab. A chip replaces the archetype; clicking it again clears it.

### Fixed

- **Looks in the original templates were never applied.** Seven templates listed looks with a `style-` prefix (for example `style-gothic`) that the look library does not have, so they were silently skipped. The ids now match the library. Worlds already saved from those templates keep the old ids.
- Tidewater's genre is now "Pirate adventure", a chip, instead of "Swashbuckling adventure".

### Checked and not checked

- Checked: the full test suite (2,130 passed, 1 skipped, 0 failed), the type check, and in the browser version of the editor: the template tabs and Blank card, loading a template and seeing its chips lit, the region, faction and place sheets with their tabs, search, the "Added" mark and adding a region to the map, and the archetype chips on the Faction page. New data tests check every id, count, field, region and faction link, map position, look id and chip name.
- Not checked: the packaged desktop app, Dark theme and the compact window width, what every one of the 31 templates looks like once loaded (the data and links are tested, the pictures and wording were not read through), the Lore sheet after the new packs, and saving and reopening a world made from a new template.
- Not built: "Save this world as a template", and the Visual look library (plan 24).

## [3.2.88] - 2026-11-25

Not packaged or tagged yet.

### Added

- **Deeper chips on World > Universe** (plans 15 to 18 in `future-improvements/`). Genre, Tone, Era, Technology and the Magic row now offer grouped suggestion chips: 93 genres in 10 groups, 61 tones in 5, 47 eras in 6, 40 technology levels in 5 and 45 magic styles in 6, each with a **Popular** tab holding the short lists that were there before. Every old chip is still in a group, and saved text is unchanged.
- **Search and a count.** Each row has a search box over all its chips and shows how many are picked; picked chips are listed first.
- **Your own chips.** A **My genres / tones / eras / technologies / magic styles** tab turns a typed word into a chip you can reuse in every project. Chips can be renamed or deleted, a name that matches a built-in chip is refused, and **Save typed** turns words typed in the field into chips in one step. They are kept for the whole app in the browser storage of the editor, not inside a project file.
- **Story blend row.** A new row under Genre with 20 chips (political intrigue, heist, found family and so on). It is saved with the world as `subGenre`, shows in the world summary, can be written by the agent tool `project_update_world`, and joins the image style line. Projects saved before have none and open unchanged.

### Changed

- **A long list of short chips no longer disappears from the image style line.** Genre, story blend, tone and era were left out of the style line whenever they ran past 60 characters, so picking several chips silently removed them. A list of short chips now keeps the leading chips that fit; a long sentence is still treated as a description and left out.
- The magic chips "No magic, only belief" is now "No magic (belief only)". The comma made it two words in the text, so it could not be switched off by clicking it again.

### Checked and not checked

- Checked: the full test suite (2,121 passed, 1 skipped, 0 failed), the type check, and the chip rows in the browser version of the editor (tabs, picking and un-picking, search, counts, adding, renaming and deleting a custom chip, a duplicate refused, Save typed, custom chips still there after a reload).
- Not checked: the packaged desktop app, Dark theme and the compact window width, writing the Story blend through the agent tool in a live session, and a long world saved to a project file and reopened.

## [3.2.87] - 2026-11-24

Tag `v3.2.87`.

### Added

- **Transcripts and translations are kept between sessions** (the research's D6, "re-dub only what changed": VoiceStudio keeps a hash for each dubbing segment, so only what changed is done again). 3.2.86 kept the sound the voices made, but the paid steps before the voice still started again after a restart: a clip heard again by Scribe or Gemini (the dub's transcription, **Check what was said**, captions from a transcription) and a script translated again by the text model. The words a transcription service heard are now kept under a SHA-256 of the clip's sound together with the provider, the model and the key terms, and the replies of the text model to a translation prompt are kept under the prompt and the provider and model chosen in Settings. Because the same words come back, the voice lines 3.2.86 kept for them are found too, so a dub that is run again asks for nothing it already has. A script is translated in batches of 25 lines, so one changed line asks the model only for its batch; a reply is kept only when it answered every line of its batch, and a kept reply that no longer does is not believed.
- **New wording.** A tick box next to **Translate** (and `fresh: true` on `voice_translate_script`) asks the model again and keeps the new reply in place of the old one; without it the same script gives the same words and costs nothing again. The message after a translation says how many answers were kept from before, and the tool's result gives `answersKept`.
- **One switch for all of it.** The row under Script tools now also counts the kept answers; **Keep spoken lines between sessions**, **Forget spoken lines** and the off switch (which forgets what was kept) apply to the answers too. They have 50 MB and 30 days of their own, and a record that is damaged or out of date is forgotten and asked again. The browser database is now version 2 (two new stores); the lines kept by 3.2.86 stay.

### Checked and not checked

- Checked in the real Voice page (stand-ins for ElevenLabs speech and Scribe, and for Gemini, that count every request): a two-line script translated into Hindi made 1 request and kept the answer; after a reload of the page the same translation made no request, gave the same words, and said "one answer of the model was kept from before"; with **New wording** ticked it made 1 request and the words changed, and unticked again it made none and gave the new words. A clip heard with **Check** made 1 Scribe request; after a reload the same line was spoken again with no speech request (3.2.86's kept line), and its check made no Scribe request ("Checked 1 clip: 1 as written"). The row said "1 line kept (62 KB), 2 answers of the transcription and translation services kept"; **Forget** emptied both; unticking emptied the answers, kept none while off and kept again when ticked. A version-1 database written by hand, with a kept line in it, became version 2 on the next start with the line still there.
- 26 new tests (the answer store and its limits, damaged and nonsense records, a database that cannot be opened or is full, the answer memory over a restart, another provider, model, audio or key terms as another question, a failing service leaving nothing behind, the transcript check, and translating again after a restart, with another language, with new wording and with one changed batch). The full suite (2,113 tests, 1 skipped) and the typecheck pass. `npm run fuzz:voice` now also runs about a hundred random sessions of keeping, asking, forgetting and restarting over a database that fails now and then; 13 seeds of 3,000 rounds and one of 12,000 found nothing after the fix below.
- **Found by the fuzz script:** a keeper whose read threw before it answered escaped `translateScript`; it is now treated as a keeper that kept nothing, and a test covers it.
- **Not checked.** The packaged desktop app with this version (nothing was packaged); a real Scribe, Gemini or other text-provider account; the **Dub a clip** box's own transcription and the Edit page's subtitles (the same function as **Check**, not run); Gemini as the transcription provider (a different key, the same code).
- **Not built.** Keeping the replies to **Shorten** (asking for a shorter line is asking for another wording); a choice of the 50 MB. A translation asked again after its lines were spoken is a new question, because the measured length of each line is in the prompt.

## [3.2.86] - 2026-11-22

Tag `v3.2.86`.

### Added

- **Spoken lines are kept between sessions** (the research's C7 and D6: remotion-voiceover and multi-speaker-tts keep a hash for each line on disk so that a re-run makes again only what changed, and VoiceStudio hashes each dubbing segment). The memory of what the voices had said ended when the editor closed, so opening a project the next day and pressing Speak asked a paid voice for every line again, and a crash in the middle of a long dub lost the lines already made. Each piece a voice says is now also kept in the browser's database on this computer (the app's own, not the project folder): its sound, name, length, word times and speech runs, under the key the session memory already uses (engine, voice, speed, pitch, volume, take, server, ElevenLabs model, mood and settings, and the text exactly as the voice receives it). Speak after a restart asks the voice only for the lines that are new or changed; the confirmation and its count of characters leave out the kept lines, and the message afterwards says how many were reused. A new take is another line, so it is still a fresh recording. It covers every engine whose clips the app can read back (Edge, Azure, Windows and the custom server, as data addresses; ElevenLabs, Gemini and MiniMax, as the blobs the page made), and ScriptFlow narration and the agent tools, which speak through the same function.
- **Keep spoken lines between sessions** (a row under the Voice page's Script tools, on by default): it says how many lines are kept and how much room they take, **Forget spoken lines** empties the kept lines and the session memory, and unticking forgets what was kept and keeps nothing more. At most 300 MB is kept, the lines used longest ago go first, and a line not used for 30 days goes too; a clip over 8 MB is not kept. A window with no database says so and works as before. What comes back from the database is checked field by field, and a damaged line is forgotten and asked of the voice again.

### Fixed

- `npm run fuzz:voice` knew nothing of the comment lines of 3.2.85 and flagged ScriptFlow's splitter for "text lost" whenever a random script had one. It now compares with the script without its comment lines, and also checks that a scene made of whole lines never starts with one.

### Checked and not checked

- Checked in the real Voice page (a stand-in for ElevenLabs that counts what it is asked): three lines made 3 requests and were kept (3 × 64 KB in the database); after a reload of the page (the memory empty) the same three lines made no request, no confirmation was asked, the message said "3 clips made (3 pieces already spoken earlier, reused)" and the clips played (1.45 s each); changing one line sent only that line; **Forget spoken lines** took the database from 4 lines to 0 and the next Speak asked for all three; unticking emptied it, stayed off after a reload and kept nothing while off; ticking it again kept the next line.
- **Found by the page and not by the tests:** ElevenLabs, Gemini and MiniMax clips are blob addresses, and the first version read only data addresses, so nothing from them was kept. It now reads the Blob the page registered (`utils/blobRegistry`), before the line's turn in the queue comes, and a test covers a sound that is read asynchronously and one that cannot be read.
- 32 new tests (the store, its eviction by age and size, damaged and nonsense records, a database that cannot be opened or is full, the speaker over a restart, a line cut into pieces, a mood and a pause, the off switch). The full suite (2,087 tests, 1 skipped) and the typecheck pass. `npm run fuzz:voice` now also runs about a hundred random sessions of keeping, bringing back, forgetting and restarting over a database that fails now and then; 13 seeds of 3,000 rounds and one of 12,000 found nothing after the stale comment check above was fixed.
- **Not checked.** The packaged desktop app (the same browser database, but it was not opened there); a real ElevenLabs account; Gemini and MiniMax clips (the same blob path, not run); two editor windows open at once; a disk that is really full (only a refused write in a test).
- **Not built.** Keeping the lines the session already holds when the keeping is switched on (only lines spoken from then on are kept); a choice of the 300 MB; clips over 8 MB; keeping a dub's translations and placements (only the voice lines).

## [3.2.85] - 2026-11-22

Tag `v3.2.85`.

### Added

- **Comment lines in ScriptFlow.** 3.2.80 made a line that starts with `//` a note for the writer on the Voice page, but ScriptFlow cut a script into scenes by itself and still turned such a line into a scene (and a picture prompt). The splitter that ScriptFlow's preview and `scriptflow_split` share now skips comment lines in every way of splitting (auto, scene headings, paragraphs, lines, clip-sized pieces, dialogue), so the same script can be pasted into both pages. A URL ("https://…") and text with // after other words are not comments.

### Checked and not checked

- Checked in the real ScriptFlow page: a script of three lines of the story with a comment between the first two and another between the paragraphs gave 2 scenes in the paragraphs mode and 3 in the lines mode, and the text of the notes appeared nowhere in the page. The full suite (2,055 tests, 1 skipped) and the typecheck pass; 1 new test covers every way of splitting, a dialogue with a commented speaker line, a script of only comments and a URL.
- **Not checked.** ScriptFlow's own other readers of a script (the assembly and the prompts are built from the scenes, so a comment never reaches them; a script saved with comments was not opened again).
- **Not built.** `#` comments and block comments.

## [3.2.84] - 2026-11-22

Tag `v3.2.84`.

### Added

- **Characters' voices for agents** (the research's H: `voice_character_set`). An agent could speak and place voices but could not see which voice a character has, bind one, or speak as a character, so a cast set up in Character voices was out of its reach. Three changes: **`voice_characters_list`** (read-only, free) lists the characters of the project and the voice each is locked to in words ("Edge · Madhur (speed +5%)", "cloned voice"; never a voice id or a key), whether it was cloned, the consent recorded and why a voice cannot be used (a clone waiting for verification); **`voice_character_voice_set`** locks an existing voice to a character (engine, voice, speed, pitch, volume, model) or unlocks it with `clear`; and **`voice_speak`** takes `character`, which speaks with the character's locked voice exactly as locked (its engine decides whether the call is paid and needs `confirm`). A character is found the way a speaker name in a script is: the name, or its first word when only one character starts with it, or its id; a place, a prop or a product is never one. Binding only attaches a voice that already exists: an agent never clones a voice, never designs one and never records consent (the research's rule: cloning is never started by an agent). A clone or a design made in Character voices keeps its record when the same voice is locked again and loses it when another voice is locked, so a record never follows a voice it does not belong to. The writes go through a new route for the project's characters from the tool context to the editor's state (`references` in `App.tsx`'s `setExtra`, with the editor's history, so a change can be undone). The default voices of the engines moved into a small file of their own (`voiceDefaults.ts`) so the tools can read them without the browser.

### Checked and not checked

- Checked with the tool harness (the same bridge and call path as the MCP server, against a fake editor): the list shows five characters and not the boat, three locked, the Edge voice in words, a clone with its consent and the one waiting for verification, and no voice id anywhere in the answer; a voice was locked by the first word of a name and by id, replaced, locked again unchanged (the clone and consent kept) and locked to another id (both dropped), cleared, and numbers beyond range kept to the Voice page's ranges; refusals (no such character, a place, no engine, an ElevenLabs voice without an id) changed nothing and the first named the characters there are; `voice_speak` with a character refused an unknown one, one with no voice, one whose clone waits for verification and a call with both `character` and `engine`, and for a character with an ElevenLabs voice asked for `confirm` as the paid engine. The full suite (2,054 tests, 1 skipped) and the typecheck pass; 4 new tests cover the three tools.
- **Not checked.** The route in `App.tsx` that carries the write to the editor's state, and the tools through the real MCP server: the bridge exists only in the desktop app, so the route is one new line next to the ones for the story bible and the avatars and was checked by the typecheck and by the harness's own `setExtra`, not in the running editor. Speaking with a character's voice for real (the engines were not called).
- **Not built.** Speaking a whole script with each speaker's locked voice in one call (an agent speaks line by line with `character`, then places them with `voice_dialogue_place`), starting a clone or a design from an agent, and a tool to accept a model's licence (a user-only step).

## [3.2.83] - 2026-11-22

Tag `v3.2.83`.

### Added

- **ElevenLabs voice settings for one voice.** The sliders of 3.2.78 were one set for every ElevenLabs voice the page speaks with, which flattened a cast of several voices: a setting that suits one voice does not suit another. The Voice settings box now asks which voices the sliders are for: **every ElevenLabs voice** (as before) or **this voice only**. A voice's own settings go over the shared ones, field by field, so "every voice: speed 0.9" and "this voice: stability 0.2" give that voice both, and another voice keeps its own stability. Each slider says whether it is set for this voice or for every voice, the summary shows both sets, "Clear this voice's settings" empties the voice's own set, and the choice is saved with the page's settings (at most 40 voices). A line gets what its own voice is given when it is spoken, so the voices of the speakers of a script ("Ravi", "Meera" with different ElevenLabs voices) each get theirs; another setting of a voice is another recording in the memory, and a setting of one voice never changes the recordings of another. Each clip says which settings it was made with.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that stores stability 0.4, similarity 0.9, style 0.1, speed 1.1 and boost off for one voice and 0.8, 0.6, 0, 1.0 and on for another, and records each request: with the slider for every voice moved to speed 0.9, the first voice was sent its own values with speed 0.9; with "this voice only" and stability 0.2, it was sent stability 0.2 and speed 0.9 and the summary said "every voice: speed 0.9 · this voice: stability 0.2"; after the voice ID was changed to the second voice, the sliders showed its own 0.8, 0.6 and 0 with the shared 0.9 speed and the request carried exactly that (stability 0.8, similarity 0.6, style 0, speed 0.9, boost on), untouched by the first voice's stability; changing back to the first voice brought its 0.2 back, and only `{ speed 0.9 }` and `{ voice-a: { stability 0.2 } }` were saved. The full suite (2,050 tests, 1 skipped) and the typecheck pass; 3 new tests cover the per-voice sets, the merge and the memory; `npm run fuzz:voice` now throws hostile maps at them (six seeds of 8,000 rounds are clean; it found nothing).
- **Not checked.** A script with speakers that have different ElevenLabs voices (each line's voice id is resolved by the same function, and the voice change above shows it, but the cast assignment was not driven in the page), real ElevenLabs and listening.
- **Not built.** A numeric directive in a line (`[stability: 0.3]`: `[style: …]` already means a mood), and settings that follow a character's locked voice (a locked voice carries its own profile).

## [3.2.82] - 2026-11-22

Tag `v3.2.82`.

### Added

- **Direct the line: notes in Hindi and Gujarati, and every line of a speaker.** The Direct the line box (3.2.79) read English only. A note in Hindi, in Gujarati or in Hindi typed with Latin letters is now turned into the English words the grammar already reads, so the same rules apply: "बहुत उदास" is "very sad", "ज़्यादा गुस्से में" is "more angry" (so "very angry" on a line that is angry), "थोड़ा धीरे" is a little slower, "ખૂબ ગુસ્સામાં" is "very angry", "ધીમેથી" is slower, "bahut udaas", "zyada gussa", "thoda dheere" and "tez" work, and "सामान्य", "સામાન્ય" and "saamanya" are neutral. Moods, speed, strength (very, a little), more and less are covered, with the little words of the languages (में, से, है, માં, છે, aur, hai…) ignored; the dot under a letter (ज़ or ज) is not told apart, and a word that is not in the lists is reported as not understood, never guessed. A new option, **every line of this speaker, not only this line**, directs every line of the speaker the cursor is in (their own lines and the unnamed lines that go on after them; blank and comment lines are nobody's), each read against what it says now. `voice_direct_line` takes `speaker` for the same, and its note may be in either language.

### Checked and not checked

- Checked in the real Voice page with a script of Ravi and Meera: the Hindi note "बहुत उदास" on Ravi's first line made it "Ravi: [mood: very sad] Get out."; "ज़्यादा गुस्से में" with every line of the speaker turned on went to all three of Ravi's lines (the two named and the unnamed one after them), the first read against "very sad" ("very sad, angry"), the other two against nothing ("angry"), and left Meera's alone; the Gujarati note "ધીમેથી" on Meera's line made it "[speed: 0.85]"; with the option on and a cursor in a text with no speaker the box said so and changed nothing. The full suite (2,047 tests, 1 skipped) and the typecheck pass; 7 new tests cover the Hindi, Gujarati and Latin-letter notes, the dot under a letter, unknown words, the speaker's lines and the tool. `npm run fuzz:voice` now throws mixed notes (with these words and a stray dot) and speaker texts at all of it (eight seeds of 8,000 rounds are clean; it found nothing).
- **Not checked.** The word lists are written for this editor from everyday words and have not been read by a native speaker: a missing word is reported, but a word that means something else in some context would be read as its listed meaning. Nothing was listened to.
- **Not built.** Negation (a note like "not so angry", in any language, reads "angry"; "less angry" is the way), the endings of Hindi and Gujarati words beyond those listed, Gujarati typed with Latin letters, and other languages.

## [3.2.81] - 2026-11-22

Tag `v3.2.81`.

### Added

- **Fit badges that judge a dub line the way placing it will** (the research's D3 and D5, joined). The Translate box said "Won't fit" for a spoken translation longer than its slot, whatever the dub box was set to do about it. Placing the dub could still use the quiet before the next original line, or speed the line up a little, so the badge was often worse than the placement. The badge of a line of a dub now uses the same rule as the placement: the fit mode chosen in the dub box (leave it, use the quiet after it, or use the quiet and then speed it up) and the quiet between its slot and the next original line (less a margin of 0.1 s; a last line may use a second). It says "Fits in the quiet after it: 2.4 s for 1.8 s and 0.6 s of quiet", "Tight: +9% (3.1 s for 2.9 s)" or "Sped up x1.09: 3.1 s in 2.9 s" instead of the old "Won't fit: +1.3 s". "Leave it as it is" keeps the old badge. A line that is not a line of a dub is judged against the length of the original as before. The rule moved out of `planDubPlacements` into one function, `fitDubLine`, that both use, so they cannot drift apart again; `dubQuietAfter` is its room.

### Checked and not checked

- Checked in the real Voice page with a complete dub made from stand-ins (nothing was sent anywhere): an "original" clip was spoken and put on the Timeline, a stand-in for ElevenLabs Scribe transcribed it into two lines (0.0 to 1.8 s and 3.0 to 5.0 s), a stand-in for Gemini translated them into French, and they were spoken. For a translation of 3.1 s in a slot of 1.8 s with 1.1 s of quiet after it, the badge said "Won't fit: +1.3 s (3.1 s for 1.8 s)" in Leave it, "Tight: +9% (3.1 s for 2.9 s)" in Use the quiet and "Sped up x1.09: 3.1 s in 2.9 s" in speed it up; a translation of 2.4 s said "Fits in the quiet after it: 2.4 s for 1.8 s and 0.6 s of quiet", and placing the dub said "1 uses the quiet after it", the same thing. Clips with a quiet start and end (0.35 s and 0.3 s), spoken and placed, gave "The quiet at the start of every line was cut, so each starts when its original line does" and badges measured on the speech ("Fits: 1.3 s for 1.8 s" for a clip of 1.8 s whose speech is 1.15 s), which also checks the dub placement of 3.2.77 in the page. The full suite (2,040 tests, 1 skipped) and the typecheck pass; 4 new tests cover each fit mode, "alone equals inside a placement" for every mode and a spread of lengths, the quiet after a slot and broken numbers. `npm run fuzz:voice` now throws hostile numbers at the new functions (six seeds of 8,000 rounds are clean; it found nothing).
- **Not checked.** Dub lines of a script that has speakers' names in the page (the lookup is by the line's text, as before, and was checked without names), and real engines. Nothing was listened to.
- **Not built.** Badges for the speed a line would get in the Timeline's own preview, and choosing the fit mode per line.

## [3.2.80] - 2026-11-22

Tag `v3.2.80`.

### Added

- **Comment lines in scripts.** A line that starts with `//` is a note for whoever writes the script ("// slower here, she is crying"). It is not spoken, not shown in captions, not a clip, not translated and not counted as words, and the lines round it are exactly as they were. Before, such a line became a clip, or in a script with speakers the next line of the speaker before it. It applies wherever a text is cut into lines: the clips of the Voice page (the whole text, one per paragraph, one per line), the speaker lines, the translation (a comment is kept as it is and never sent to the text provider), `voice_script_check` (which counts them in `comments`), the text of `voice_speak`, and the Direct the line box (a comment has no words to direct). Script tools says "2 comment lines". Only a whole line is a comment: "https://example.com" and "Ravi: hello // no" are text.

### Changed

- The cutting of a text into clips moved to its own file (`voiceClipSplit.ts`, re-exported by `voiceStudio.ts`), so it can be tested without the browser. Nothing else about it changed.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that records what it is sent: a script with a comment inside a paragraph and another between two paragraphs showed "Script tools: 2 comment lines", the button said "Speak 2 clips", and only "First line. Second line." and "Third paragraph." were sent (40 characters in the question, 6 words counted, none of them the notes). A script with speakers ("Ravi: Hello.", a comment, "Meera: Hi.", an indented comment, "And more.") made three clips ("Hello.", "Hi." and "And more." as Meera's), so no comment became a line of the speaker before it. The Direct the line box on a comment said there were no words to direct and left the text alone. The full suite (2,036 tests, 1 skipped) and the typecheck pass; 9 new tests cover the lines, the stripping, the parser, the speaker lines, the clip cutting, the translation and `voice_script_check`. `npm run fuzz:voice` now throws comment-rich text at the stripping, the three ways of cutting and the parser (eight seeds of 8,000 rounds are clean) and found one real inconsistency, fixed: a text with a comment came back with its spaces and tabs tidied while the same text without the comment did not.
- **Not checked.** A dub script with comment lines (the dub box maps its lines to the original's by their place in the text box, which counts a comment as a line like any other; it was not tried), and real engines.
- **Not built.** ScriptFlow's own splitting of a script into scenes (a `//` line there still becomes a scene), `#` comments (a Markdown or Fountain heading is a `#` line), comments after text on the same line, and block comments.

## [3.2.79] - 2026-11-22

Tag `v3.2.79`.

### Added

- **Direct the line** (the research's F5: voxwell turns a note like "angrier, faster" into a category and a fixed table turns it into engine settings). A **Direct the line** box under the text of the Voice page turns a note in plain words into the mood and speed of the line the cursor is on, or of the selected lines, written as the tags the page already understands (`[mood: very angry] [speed: 1.15]`, or the mood after the speaker's name: "Ravi (angry): …" becomes "Ravi (very angry): …"), so every engine follows it the way it follows any mood (3.2.61 to 3.2.74). The words are read by a small fixed grammar, with no model: moods (sad, angry, whispering…), strength (very, a bit, slightly), comparatives (angrier, calmer, softer, louder), "more" and "less", speed (faster, a bit slower, much faster, 20% faster, 1.2x, speed 1.3, normal speed) and neutral. A note is read against what the line says now, so "angrier" on an angry line is "very angry", "less angry" is "slightly angry", "calmer" takes the anger away, and a mood said by itself is what the line is now. A speed written in the line is kept when only the mood changes. Old `[mood:]`, `[speed:]` and bare mood tags are replaced, the rest of the line, its pauses and its line breaks are untouched, a line with no words is skipped, and Undo puts the text back. The box says what each line was and is now, and which words it did not understand. When no word is understood, an option the user turns on (off by default, remembered) asks the text provider chosen in Settings what the note means; only the note and the line's current mood and speed are sent, never the line, and the answer is kept to the moods and speeds the editor knows. A new free tool, `voice_direct_line`, does the same for agents on a script (read-only, with `lines` to limit it and `useProvider` to allow the provider question; Gemini needs `confirm: true`).

### Checked and not checked

- Checked in the real Voice page with a three-line script: with the cursor in "Ravi: Get out.", "angrier and a bit faster" made it "Ravi: [mood: angry] [speed: 1.08] Get out." and the box said "Line 1: angry, speed 1.08×"; "angrier" again made it "very angry" ("was angry, speed 1.08×"); selecting the other two lines and saying "sadder and slower" gave "Meera (calm, sad): [speed: 0.87] Please." and "[mood: sad] [speed: 0.87] Plain closing line."; Undo brought the two lines back; "xyzzy" changed nothing and said it was not understood. With the provider option on and no Gemini key the box said "Add a Gemini API key in Settings." With a stand-in for Gemini that answers "mood: very sad, mysterious; speed: 0.9", "like a mother mourning at a funeral" (no word of which the grammar knows) asked the provider once, the question held the note and "mood none; speed none" and not the text of the line, "mysterious" was dropped as no mood the editor knows, and the line became "[mood: very sad] [speed: 0.9] Plain closing line.". The full suite (2,027 tests, 1 skipped) and the typecheck pass; 23 new tests cover the grammar, the rewriting of every kind of speaker line, the selection, the provider's question and answer and the tool. `npm run fuzz:voice` now throws hostile notes, lines, selections and provider answers at all of it (eight seeds of 8,000 rounds are clean) and found four real faults, all fixed: a speed already in the line beyond the range a note can set was passed on unchecked, a line whose delivery did not change could come back rewritten in another form, a list of moods too long to stand after a speaker's name (the page reads 24 characters there) no longer read back, and a line that starts with a tag and then something that looks like "Name (mood):" became a speaker line once its tag was gone (such a line is now left alone and says why).
- **Not checked.** A real text provider: whether it answers in the asked form (a local model, a signed-in agent), and the provider call of the tool (tested with a stand-in asker). Whether the moods and speeds a note maps to sound as meant: they are the starting numbers of 3.2.61, which nothing has judged by ear.
- **Not built.** Notes in Hindi or Gujarati without the provider (the grammar reads English only), directing every line of a speaker at once, and a different mood table for a different engine.

## [3.2.78] - 2026-11-22

Tag `v3.2.78`.

### Added

- **ElevenLabs voice settings on the Voice page** (the research's C4, for the ElevenLabs voice). The only way to change an ElevenLabs voice's speed, stability, similarity or style from the page was a mood in a line, and the voice's own settings were out of reach. A **Voice settings** box under the voice ID now has sliders for speed (0.7 to 1.2), stability, similarity and style (0 to 1) and a speaker-boost checkbox. They start at the voice's own settings (read free from the account with `GET /v1/voices/{id}/settings`; ElevenLabs' defaults when they cannot be read). A slider you move replaces the voice's value for every line spoken with this engine; the ones you leave stay each voice's own, so a cast of several ElevenLabs voices keeps what makes them different. A mood or `[speed:]` in a line is added on top of what you set ("angry" on a stability of 0.3 asks for 0.1). Nothing moved means nothing sent: the request is exactly what it was. The choice is saved with the page's settings, another setting is another recording in the memory, every clip says which settings it was made with, and "Use the voice's own settings" puts everything back. A model that takes none of them is not sent them and the box says so (its sliders are greyed): Eleven v3 and later, which are directed with tags (3.2.74, 3.2.76), and any model the account lists as taking no style setting. `voice_speak` takes `elevenSettings` ({ speed, stability, similarity, style, speakerBoost }) and returns what it used.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs whose voice stores stability 0.4, similarity 0.9, style 0.1, speed 1.1 and speaker boost off, and which records each request: the sliders opened at exactly those values and "Voice settings: the voice's own"; a plain Speak sent no `voice_settings`; after moving stability to 0.3 and style to 0.4 the request carried `{ stability 0.3, similarity_boost 0.9, style 0.4, speed 1.1, use_speaker_boost false }` (only the two moved fields changed, the rest is the voice's own), the clip said "Voice settings set on the page: stability 0.3, style 0.4", and only those two fields were saved; `[mood: angry] Get out.` on top of them sent stability 0.1, style 0.7 and speed 1.19; with a model that lists no style setting (Eleven Flash v2.5) and with Eleven v3 the box said why, its sliders were greyed, no `voice_settings` were sent (v3 got "[angry] Get out." as before) and the clips said "not sent, this model takes none"; "Use the voice's own settings" cleared the saved choice and the sliders went back to the voice's values; a speed of 0.9 and speaker boost on survived a reload. The full suite (2,004 tests, 1 skipped) and the typecheck pass; 5 new tests cover the ranges, the replacement, the key, the mood on top of it, the memory and `voice_speak`'s schema; `npm run fuzz:voice` now throws hostile values at the tuning helpers (six seeds of 8,000 rounds are clean; it found nothing).
- **Not checked.** A real ElevenLabs account: whether the API takes all five fields for every model (the ranges are those of the earlier releases: 0 to 1, speed 0.7 to 1.2, from the API reference), and whether it can read the stored settings of every kind of voice (a library or premade voice). Whether the settings change the sound the way their names say: nothing was listened to. Locked character voices (they use their own profile, which has no page settings) and the managed proxy without a key (the stored settings cannot be read there, so a line is spoken as usual) were read from the code and not tried.
- **Not built.** A separate set of sliders for each voice (one set serves the page's engine), a numeric directive in a line (`[stability: 0.3]`), and the four-slider mapping for local engines such as Chatterbox or Qwen, because there is no local engine yet.

## [3.2.77] - 2026-11-22

Tag `v3.2.77`.

### Added

- **The quiet round each voice line is cut when it is placed** (the research's C5 and C8: multi-speaker-tts trims every line before it lays the turns out). An engine rarely starts speaking at 0 s and stops at the last sample: some leave a tenth of a second, some half a second. A dialogue (3.2.51) therefore left its 0.35 s turn gap on top of two silences, and a dub line (3.2.53, 3.2.69) started later than the original line it answers by its own lead. Now the Timeline clip of a line begins at its first sound and ends after its last, with 0.08 s of air each side (0.12 s when the speech was found by a transcription, whose times are looser). The audio itself is not changed: it is the clip's source in and out points, so the full recording is one drag away. The speech is found from the clip's own data, in this order: the stretches of sound it was analysed for (3.2.68, measured), the word times of an Edge voice, the word times of a transcription; a clip with none of them is placed whole, as is a clip where the cut would be under 0.08 s in all or that holds under 0.25 s of speech. Everything that measures a line now measures its speech: the turn gaps and interruptions of a dialogue, the start and the fit of a dub line (a line with half a second of silence is no longer called too long), the fit badges of the Translate box, the dub subtitles (SRT, WebVTT, ASS) and `voice_subtitles_at`. A new choice, **cut the quiet round each line**, sits with the dialogue options and in the dub box (on by default, remembered); the placement sentence says how much was cut ("…the quiet round all 2 lines cut (1.18 s in all)"). `voice_dialogue_place` takes `trim` (default true) and returns `trimmedLines`, `quietCutSeconds` and each trimmed line's `sourceIn` and `length`; `voice_subtitles_at` takes `trim` and a per-line `sourceIn`.

### Changed

- `voice_subtitles_at` now assumes the clips were placed with the quiet cut, which is what `voice_dialogue_place` does by default: for clips placed whole by other means (the timeline tools, or `trim: false`) pass `trim: false`, or the words come about a tenth of a second too soon.
- A narration of one speaker placed one clip after another is not trimmed (its pacing is the silences it has), nor is a clip placed on its own.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that returns clips with known silences (0.40 s of quiet, 1.0 s of speech, 0.50 s of quiet; and 0.25 s, 1.4 s, 0.35 s): All to Timeline said "2 lines placed on 2 tracks (Ravi, Meera), with gaps between turns, the quiet round all 2 lines cut (1.18 s in all)", which is exactly the 0.74 s and 0.44 s the silences add up to, so the speech map found both onsets and ends to the hundredth of a second. The Timeline then showed the first line from 0:00 to 1:04 and the second from 1:11 to 3:01 (about 1.2 s and 1.6 s); with the choice switched off, the same two lines placed again took 1:21 and 2:00 (1.9 s and 2.0 s, the whole clips), the sentence said nothing about quiet, and the choice was remembered as off. The full suite (1,999 tests, 1 skipped) and the typecheck pass; 11 new tests cover the cut (sound, Edge and transcription basis, whole clips, broken numbers, clamping), the placement's source in point, the captions and `voice_dialogue_place`; `npm run fuzz:voice` now throws hostile speech maps, word times and options at the cut and at the captions' source in (six seeds of 8,000 rounds are clean; it found nothing).
- **Not checked.** Placing a dub in the page: it uses the same cut (the entries carry the trimmed length and source in point, and the placement and the subtitles read them) and the dub box has the choice, but no dub was transcribed and placed here, so that path is covered by the unit tests and the tool test only. Playing a trimmed clip in the Timeline preview and exporting it: the Timeline already honours source in points, this release only sets them, but it was not played. Whether 0.08 s of air is enough for a soft first sound (an aspirated Hindi or Gujarati consonant starts below the speech map's threshold and could lose a few milliseconds); nothing was listened to.
- **Not built.** Trimming a narration placed one after another, cutting quiet inside a line, a fade at each cut, room tone for the gaps (F3), and changing the audio itself.

## [3.2.76] - 2026-11-22

Tag `v3.2.76`.

### Added

- **Sound cues inside a line, for Eleven v3** (the research's C3, the part 3.2.74 left unbuilt). ElevenLabs says Eleven v3 and the later models act on audio tags written in the text itself (`[laughs]`, `[sighs]`, `[clears throat]`, `[whispers]`, `[strong French accent]`) and that its list is not complete. A word or two in brackets, without a colon, that is no other directive is now a **sound cue**: for an ElevenLabs model whose id is `eleven_v` and a number of 3 or more it is sent to the voice where it stands ("Well [sighs] I suppose so. [laughs] Fine."), set apart from the word before it and kept against the punctuation after it. A cue is never shown in captions, never counted as a word (captions, "Check speech" and the word times keep the words alone), part of the recording's memory key (another cue is another recording), out of reach of the pronunciation list (a respelling of "sighs" never reaches inside "[sighs]"), and counted in the "About N characters are sent" of the paid-clips question. For every other voice nothing changes: the cue is skipped and flagged as an unknown tag, and the flag now says that only Eleven v3 and later models take one. A cue with no words next to it (`[laughs]` alone on a line) is flagged and not sent, and a piece of a long line that is only a cue is not sent alone. A tag with a colon (`[voice: x]`), a mood (`[whispering]`), a pause and text like `[1]` keep their meaning. The Voice page says "Script tools: 2 sound cues" for a voice that takes them, every clip says what its voice did ("Sound cues [sighs]: sent to Eleven v3 where they stand" or "left out, this voice does not act on them (Eleven v3 does)"), `voice_script_check` takes a `model` (for example `eleven_v3`) and lists `soundCues` for the script and each line, and `voice_speak` returns the cues it found.

### Fixed

- A clip made with the ElevenLabs default model took its mood note from the model chosen on the page now, not from the model it was made with, so after choosing Eleven v3 an older clip said its cues (and its mood) were sent as tags. A clip now uses the model its voice recorded. Found while checking this release in the page.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that lists a v2 and a v3 model and records what it is sent. On the default model the line "Well [sighs] I suppose so. [laughs] Fine." went out as "Well I suppose so. Fine." (model `eleven_multilingual_v2`), the page flagged both tags as unknown with the new sentence, and the clip said "left out". On Eleven v3 it went out as "Well [sighs] I suppose so. [laughs] Fine." (model `eleven_v3`, no voice settings), the page showed "Script tools: 2 sound cues" and no warning, the clip said "sent to Eleven v3 where they stand", and the clip's text stayed "Well I suppose so. Fine."; two paragraphs with cues made two requests with their cues and the question said "About 45 characters are sent" (21 without counting the cues); `[laughs]` alone was flagged "has no words next to it". The older clip's note was right once the model fallback above was fixed. The full suite (1,988 tests, 1 skipped) and the typecheck pass; 16 new tests cover the reading in both modes, the spacing, long lines, the speaker (the cue where it stands, the older model never seeing it, a respelling, the memory, a piece that is only a cue), the page's sentences and `voice_script_check`. `npm run fuzz:voice` now throws cue-rich text at the parser, the planner and the helpers (six seeds of 8,000 rounds are clean); it also showed that a cue next to a comma was written "[sighs] , fine", which is fixed.
- **Not checked.** The real Eleven v3. Whether it acts on each cue and how strongly, in Hindi or Gujarati (ElevenLabs' pages write every example in English, say results vary by voice, and warn that a serious voice may not follow a playful tag), and whether it ever reads a cue aloud (Check speech, 3.2.56, would show that as extra words heard). Whether ElevenLabs counts a cue as characters of the request: its pages do not say, so the page counts them. Nothing was listened to.
- **Not built.** Gemini: its newer speech guide (the Gemini 3.1 and 3.8 TTS models) writes inline tags in angle brackets (`<sigh>`, `<laugh>`), puts a sustained style apart from the text, and says the text is a verbatim transcript, so the "Say sadly:" instruction added in 3.2.70 for `gemini-2.5-flash-preview-tts` (the model this editor calls) may be read aloud by a newer model; nothing was changed, since the editor does not call those models, but it needs a check the day it does. A list of known cues in the page, cues with commas such as `[pause, then normally]` (still read as written), and a cue for the other engines.

## [3.2.75] - 2026-11-22

Tag `v3.2.75`.

### Added

- **ElevenLabs account check** (the research's "know what it costs before you send it"). ElevenLabs answers `GET /v1/user/subscription` for free (it uses no credits): the plan, the characters used and the limit of this period and when they reset, whether the plan may go past its limit and be billed for it, the voice slots used and allowed, and whether the plan includes making a voice from samples. The editor now reads it in four places, always as advice and never as a gate:
  - **Test the voices** (Voice page) has a **Check the account (free)** button on the ElevenLabs row: "starter plan, active: 8,420 of 10,000 characters left in this period (resets 2026-12-03); 2 of 10 voice slots used; making a voice from samples is included." A refused key, an ElevenLabs that cannot be reached, and a plan that is past due or disabled are said in words.
  - The **Speak** question (the one asked before several paid clips are made) adds one sentence for the ElevenLabs part of the batch, set against the characters it already counts (as spoken: pauses, moods and shown-only words left out, clips already made earlier not counted): "Your ElevenLabs plan has 8,420 characters left in this period.", "That is most of the 8,420 characters…" (above 80%), "That is more than the 400 characters your ElevenLabs plan has left in this period: ElevenLabs will probably refuse part of it.", or, when the plan may bill the rest, "…the plan may bill the rest as overage."
  - The **Character voices, Make the voice** question adds whether the plan includes making a voice from samples and whether a voice slot is free: "Your ElevenLabs plan has 8 of 10 voice slots free.", or "All 10 voice slots of your ElevenLabs plan are used: delete a voice in your ElevenLabs account first, or the request will be refused."
  - A new free tool, `voice_account` (nothing to confirm), returns the facts and a summary; with `characters` it says whether that many fit, with `clone: true` whether a voice from samples is likely to be refused.
  The account is read once a minute at most (remembered for a minute, a new key is a new account), the read gives up after 6 seconds, and with no key, no network or a refusal the questions are exactly as before: it can only add a sentence. The numbers are what the account reports now; ElevenLabs can count a character as more or less than one for some models, so every sentence says "characters" and none promises a price.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that answers the subscription call (it recorded the request: `GET https://api.elevenlabs.io/v1/user/subscription` with the key in `xi-api-key`): the Check the account button wrote the plan sentence above (and, for a past-due free plan, "…is not included. The subscription is past due: ElevenLabs may refuse requests until it is paid."); a 401 showed "ElevenLabs refused the key (401): Invalid API key" and an unreachable ElevenLabs "could not be reached: Failed to fetch", both in red. In the Speak question for three paragraphs (146 characters) it added "Your ElevenLabs plan has 400 characters left…" when 400 were left, the "probably refuse part of it" sentence when 10 were left, the overage sentence when the plan could extend, and nothing when the account was unreachable or the key refused (the question was then as before and could still be confirmed or cancelled; cancelling made no clip). A second Speak within the minute did not ask ElevenLabs again. The full suite (1,972 tests, 1,971 pass, 1 skipped) and the typecheck pass; 18 new tests cover the reading, the sentences, the errors, the timeout and the one-minute memory, and a tool test covers `voice_account`. `npm run fuzz:voice` now throws hostile subscription answers at the reader and found two real faults, both fixed: a reset time too large for a date made the description throw, and a slot count of -1e308 gave infinitely many free slots (four seeds of 8,000 rounds are clean after the second fix).
- **Not checked.** A real ElevenLabs account: the field names (`tier`, `character_count`, `character_limit`, `can_extend_character_limit`, `max_credit_limit_extension`, `voice_slots_used`, `voice_limit`, `can_use_instant_voice_cloning`, `status` and the rest) are those of ElevenLabs' API reference, but no live answer was seen, so a plan whose answer differs would show as "could not tell the account" or as zero slots. How many characters a given model counts for a line (a v3 or a Flash model can count differently). The Character voices question in the page (its wording is tested through the same helper and the typecheck, but the dialog was not driven with samples). `voice_account` through the editor's tool server in the packaged app (the harness test calls it with a stand-in).
- **Not built.** A block: the sentences never stop a request, since the account can change between the read and the request. The question of making a designed voice (its use of a voice slot is not documented in what was read, so it is left as it was). Gemini, Azure and MiniMax quotas (none of them offers a free call for it that was read). A price in money, and the account on the Settings page.

## [3.2.74] - 2026-11-22

Tag `v3.2.74`.

### Added

- **Moods for ElevenLabs Eleven v3** (the research's C3, the v3 part). Eleven v3 takes no stability or style setting, so since 3.2.65 a mood on a v3 line was left out and the clip said so. ElevenLabs directs v3 with bracketed **audio tags** ("[whispers] I have a secret", "[excited] …"): the moods of 3.2.61 (`[mood: sad]`, `[emotion: tired, worried]`, a bare `[whispering]`, `Meera (worried):`) and `[speed: 1.2]` now become one tag each in front of the line for Eleven v3 and the later models (`eleven_v3`, `eleven_v4`…): "[whispers] Hush now.", "[very angry] [quickly] Get out." Every mood has one plain word as its tag, "very" and "slightly" go in front where they fit ("very sad", not "very whispers"), a speed of x1.15 or more (x0.87 or less) is written as "quickly" ("slowly") like for Gemini, and a word that is not a mood is not a tag. The other ElevenLabs models keep the speed, stability and style change of 3.2.62. The tags are part of the request only: the clip's text and captions show the line as written, another mood is another recording in the memory, the clip's note says which tags were sent, and `voice_script_check` reports `elevenV3Tags` for each line.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that lists a v2 and a v3 model and records what it is sent: on Eleven v3 the three lines went out as "[whispers] Hush now.", "Plain line." and "[very angry] [quickly] Get out.", each with `model_id` `eleven_v3` and no voice settings; the clips showed the plain text and a note each ("Eleven v3 is sent the audio tags [whispers] in front of the line"); on the default model the angry line went out as "Get out now." with its voice settings changed (stability 0.3, style 0.3, speed 1.08) and no tags. The full suite and the typecheck pass.
- **Not checked.** The real Eleven v3: whether it follows these words, how strongly, in Hindi or Gujarati, and whether it ever reads a tag aloud instead of following it (Check speech, 3.2.56, would show that as extra words); ElevenLabs' pages give examples of tags and say v3 reads bracketed words as direction, but list no fixed set, so the words in the table are written for this editor. Nothing was listened to. A later model whose name does not start with `eleven_v` and a number is not recognised as one that takes tags.
- **Not built.** Sound tags inside a line ("[laughs]", "[sighs]", "[clears throat]": they are still not spoken and are flagged), a tag per mood chosen by the user, and tags for the voice changer.

## [3.2.73] - 2026-11-22

Tag `v3.2.73`.

### Added

- **Clean voice** (the research's item I, the voice clean-up chain of hildegard, as parameters and not code). A recording of a person often carries what a voice does not: rumble from wind, handling or a desk, and the steady tone of mains power at 50 or 60 Hz with its harmonics. Clean voice takes out what can be taken out safely: a 4th-order high-pass at 80 Hz for the rumble; a narrow notch for each mains line, found by looking **only in the quiet pauses**, where a voice cannot be mistaken for hum (a voice's own harmonics often fall on 100, 120 or 150 Hz); and a level change to a loudness (ITU-R BS.1770 integrated loudness, gated, -16 LUFS by default), never raised by more than 12 dB (a much quieter clip would raise its noise as much as its voice) and never past a -1 dBFS peak. It does **not** remove noise, gate, compress or de-click: those change a voice in ways that need listening to judge. It is in three places:
  - **Character voices:** "Clean the samples first (rumble, mains hum)", on by default, before the reference clips are tidied and joined into the clone sample (the level is left to the join); the question before the clip goes to ElevenLabs says what was done to each sample.
  - **The Voice page:** a **Clean voice** button on each clip makes a cleaned new take at -16 LUFS; the clip you had stays as the earlier take, and the words, their timing and where the speech is carry over. It is for a recording of a person; a voice an engine made has nothing to clean.
  - **The agent tool `voice_clean`:** adds the cleaned clip to the Media Bin and returns a report: the hum lines found and how far each stood out, the share of the sound that was rumble, loudness and peak before and after, the gain, and notes (for example that no pause was long enough to tell hum from the voice).
- `npm run measure:clean` (Windows): the measurement below, repeatable.
- The fuzz script (`npm run fuzz:voice`) also throws hostile samples, rates and options at the cleaner.

### Checked and not checked

- **Measured on real speech.** The two Windows desktop voices read three texts each; 50, 100 and 150 Hz hum (about -38, -40 and -44 dBFS), a 25 Hz rumble (-28 dBFS) and a little hiss were added; the clips were cleaned; and what changed was measured with a correlation written separately from the cleaner. Hum was found at 50, 100 and 150 Hz in all six clips and came down by 31 to 65 dB (48 dB on average), the rumble by 40 dB, and the voice's level stayed within 0.31 dB of the clean original (0.26 dB on average).
- **Three things the checking found.** The first version found no hum on those clips, because the rumble made the pauses too loud to count as quiet; quietness is now judged without the band below 40 Hz, and a test covers it. The loudness meter I first wrote read 0.26 dB low, because its K-weighting filter was derived from a formula and did not match the standard's own coefficients (the standard has +0.691 dB at 997 Hz, mine +0.43); it now uses the standard's 48 kHz coefficients (a clip at another rate is brought to 48 kHz for the measurement), and a 1 kHz sine at -23 dBFS reads -23.0 LUFS within 0.15 LU from 16 to 96 kHz. The fuzz script found that a clip with an unusable sample rate came back with its non-numbers in it; it now comes back clean.
- Checked in the real Voice page with a stand-in recording (voice-like bursts and pauses, 50 Hz hum and its harmonics, 25 Hz rumble): the button gave "Cleaned: rumble below 80 Hz removed, 50 Hz hum notched (3 lines), level -23 to -17.8 LUFS", the clip became "Take 2 of 2" with the same length and the speech map kept, and a correlation written in the page measured the hum down by 59, 46 and 18 dB at 50, 100 and 150 Hz (the last limited by the hiss under it), the rumble down by 34 dB and the voice up by the level change. The full suite and the typecheck pass.
- **Not checked.** Nothing was listened to. Recordings from real microphones and rooms: hum that drifts in frequency, buzz and other interference, music behind a voice. A recording with no pause of 0.4 s that is quiet enough is not searched for hum (and says so). A voice whose fundamental wanders through 100 or 150 Hz loses a little where a notch sits (up to about a dB in the test). The peak ceiling is a sample peak, not a true peak. Whether cleaning the samples makes a better ElevenLabs clone was not tried.
- **Not built.** Noise reduction, a gate, compression, de-clicking, a true-peak limiter, cleaning the sound of a clip before it is dubbed, and cleaning many clips at once.

## [3.2.72] - 2026-11-22

Tag `v3.2.72`.

### Fixed

- **The app can read back its own blob and data addresses.** 3.2.71 found that a clip an engine hands over as a Blob could not be read back, and fixed the producers it knew of. This release fixes the whole class in one place. The page's Content Security Policy (`connect-src` in `studio.html`) allows `fetch()` only to the page itself and to localhost, so `fetch(blobUrl)` and `fetch(dataUrl)` are refused with "Failed to fetch", although the bytes are already in the page, and the desktop request bridge sends only https addresses through the main process and hands every other address to the browser. More than one place in the app does `fetch(media.url)` (the editor, image generation, plugins, the sound runtime, the automatic cut), so any of them given a clip or image made as a Blob would have been refused. At start the app now installs `installInPageUrlFetch`, before the desktop request bridge: it remembers each Blob given to `URL.createObjectURL` (and forgets it when the address is revoked, so it keeps nothing the page was not keeping already), and answers `fetch()` of those addresses, and of any `data:` address, base64 or text, itself. Every other request goes on to the same fetch with the same arguments, so https still goes through the bridge, a write is never answered from memory, an address that was revoked or made before the install is refused as before, and the policy is not loosened.

### Added

- **The question before a paid Speak says how much is sent.** "3 clips will be made with Gemini voices. Each one uses provider credits. About 43 characters are sent." It counts the characters of the text as it is spoken (pauses, moods and shown-only words left out, pronunciation changes in), for the pieces that are not already remembered and that a paid engine speaks, because providers bill by it. It is a count, not a price: no price list was checked.

### Checked and not checked

- Checked in the real page, where the same policy applies: a blob made with a plain `URL.createObjectURL` was fetched (200, its type, its text and bytes), so was a data address and a blob made from a canvas, the app's own reader read the canvas blob, a request to the page itself still went through, and a revoked address was refused. With a stand-in for Gemini, the question for three lines (one with a mood and a pause) said "About 43 characters are sent", exactly the 43 characters spoken, and cancelling made no request. Seven unit tests cover the address handling, including that the app installs it before the desktop request bridge. The full suite and the typecheck pass.
- **Not checked.** The packaged desktop app: its page carries the same policy text, but it was not run, so the order of the two wrappers there is reasoned and guarded by a test, not seen. A very large video served through this path was not tried. `XMLHttpRequest` of a blob address is not covered. The 3.2.71 registration in the speech producers is kept: it is harmless and works without the install.

## [3.2.71] - 2026-11-22

Tag `v3.2.71`.

### Added

- **Test the voices** (the self-test the research's A4 and A6 ask for). Almost everything built for voices so far could only be checked with stand-ins, and whether an engine really works here is the first thing to know before trusting it. The Voice page has a new box, **Test the voices**, and there is a new agent tool, `voice_self_test`. Each engine that is set up (Edge, Azure, Windows, Gemini, ElevenLabs, MiniMax, a custom server) speaks one short line, the sample sentence of the language chosen (English, Hindi or Gujarati; Edge and Azure use a voice of that language, a Windows voice is always tried in English), and what comes back is measured: how long the engine took, how long the audio is, the sample rate written in the file, where the speech starts and stops, the peak and voice level, how much is clipped, and whether the voice gave word times. A verdict says **working**, **to check** (with the reason: silence before the speech, a speech very short or very long for its words, clipping, a very quiet voice, a low sample rate) or **failed** (silence, or the engine's own error, with Google's JSON error shown as its message). **Play each clip back to a transcription** also sends each clip to the transcription chosen in Settings and compares what it hears with the line (the check of 3.2.56). An engine that is not set up says why and is not called; ElevenLabs is tried with the voice chosen on the page; engines that use credits and the play-back ask first; **Copy report** puts every measurement in one text to paste. The tool asks for `confirm: true` under the same conditions and returns the same report.

### Fixed

- **A clip that Gemini or ElevenLabs returns as a Blob could not be read back by the app.** Found by the first run of the self-test: "Gemini voices: failed. The audio could not be read: Failed to fetch". The page's Content Security Policy (`connect-src` in `studio.html`) does not allow `fetch()` of a `blob:` address, and these engines hand their audio over as a Blob. The word times, the speech check, the voice changer, the analysis of where a clip speaks (3.2.68) and the transcription of a dub clip all read a clip through `getBase64FromUrl`, so by reading the code they would all have failed for such a clip, and a Gemini or ElevenLabs line with a `[pause]` could not be joined. Whoever makes such a Blob (Gemini and ElevenLabs speech, Replicate downloads, long audio from any engine) now registers it, and the reader takes it from memory: the same Blob, nothing copied, the latest 48 kept, and the policy is not loosened.

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge bridge (speech starting after 1.8 s of silence), a stand-in Gemini endpoint and a stand-in transcription: Edge came out "to check: the speech starts only after 1.8 s of silence"; Gemini first came out "failed: the audio could not be read: Failed to fetch", which is the policy defect above, and after the fix "working, 5.2 s of speech", at 24000 Hz read from the file; with the endpoint refusing the key the box showed "API key not valid. Please pass a valid API key. (403 PERMISSION_DENIED)"; ElevenLabs with a key but no chosen voice was "not tried" and never called; Azure, Windows, MiniMax and the custom server said why they are not set up; in Hindi Edge was called with `hi-IN-SwaraNeural` and the Hindi line, and with play-back on the stand-in transcription (which answers in English) it reported "heard 0%: does not match the line". The full suite and the typecheck pass.
- **Not checked.** Any real engine. The limits behind "to check" (0.12 to 1 s of speech per word, more than 1 s of silence before or 2 s after the speech, more than 0.5% clipped, a voice below -32 dB, a file below 16 kHz) are written from reading and from the English Windows voices of 3.2.68, and have not been tried on the cloud voices, so a "to check" is a prompt to listen, not a fault. **Copy report** could not be tried: the browser pane has no clipboard (it falls back to the old copy command, then says so). The fix for blob addresses was seen in the browser pane, where the same policy applies; the packaged app was not run. Other places that make a Blob URL (a video from Gemini, for one) were not touched and may need the same.
- **Not built.** A "fits my GPU" check and licence acceptance for local models (A4), testing a character's locked voice or a given ElevenLabs voice by name from the box, a test that runs by itself, and a measure of how much the voice sounds like itself over lines (B4).

## [3.2.70] - 2026-11-22

Tag `v3.2.70`.

### Added

- **Moods for Gemini voices** (the research's C3, the Gemini part). The moods of 3.2.61 (`[mood: sad]`, `[emotion: tired, worried]`, a bare `[whispering]`, `Meera (worried):`) and `[speed: 1.2]` changed Edge, Azure, Windows, MiniMax, custom-server and ElevenLabs voices but left Gemini voices as they were, because Gemini has no speed, pitch or volume to change. A Gemini voice is now told how to say a line in plain words in front of it, the way Gemini's speech guide does ("Say cheerfully: …"): "Say very sadly: Please stay.", "Say angrily and quickly: Get out." Each of the 15 moods has an adverbial phrase ("softly, in a whisper", "loudly, almost shouting", "fearfully, with a trembling voice"), "very" and "a bit" in the mood become "very" and "slightly" in front of it, several moods join with "and", and a speed of x1.15 or more (x0.87 or less) is written out as "quickly" ("slowly"), "very quickly" from x1.4 (x0.7): Gemini cannot be asked for a number, so a speed only a little off normal says nothing. A word that is not a mood tells it nothing, as before. The instruction is never in the clip's text or its captions, which show the line as written; it is part of what the memory of recordings goes by (another mood is another recording); and the clip's note says what Gemini was told. In the agent tools, `voice_script_check` reports `geminiStyle` for each line.

### Checked and not checked

- Checked in the real Voice page with a stand-in for the Gemini speech endpoint that records what it is sent, three lines with one clip per line: the requests were exactly "Say very sadly: Please stay.", "Plain line." and "Say angrily and quickly: Get out."; the clips show the plain text and a note each ("Gemini is told to say it very sadly…"); pressing Speak again sent nothing, the three recordings coming from the memory. With the default "One clip" the moods of all three lines are one instruction for the one clip, as for every other engine. The full suite and the typecheck pass.
- **Not checked.** The real Gemini: whether it follows these phrases, how strongly, and in Hindi or Gujarati (the instruction is in English in front of the text). The main risk is that a speech model reads an instruction aloud instead of following it; Check speech (3.2.56) would show that as extra words, and nothing was listened to. The phrases are written for this editor. The speech model is the one the editor already used (`gemini-2.5-flash-preview-tts`); Google's pages now list newer speech models and a form with a separate style field, which were not tried.
- **Not built.** A choice of Gemini speech model, that separate style field, one request with named speakers for a dialogue, a scene prompt, inline tags such as `[laughs]`, and the four sliders.

## [3.2.69] - 2026-11-22

Tag `v3.2.69`.

### Added

- **Dub lines that fit their time** (the research's D5 "smart fit", its audio part, with E7). A translated line is often longer than the original it replaces, and until now every line over its slot was only flagged. The Dub box has a new choice, **A line that is too long**:
  - **Leave it as it is**: what the placement did before.
  - **Use the quiet after it** (the new default): a voiced line longer than its slot may run on into the silence before the next original line starts (less 0.1 s; a last line may use up to a second; a line that starts inside another's slot has none). Nothing in the audio changes, and the badge judges the line against the room it has, so a line that fits in the quiet is no longer called long.
  - **Use the quiet, then speed it up a little**: a line still too long is played faster by as little as it takes, to the hundredth and never above x1.15 (VoiceStudio's smart fit stops at about x1.2, voxwell at 1.5, hildegard at 1.35). Up to x1.08 counts as fitting, above it the line is "tight" but still fits, and a line that is still too long at the top speed is flagged: it is better shortened (the Shorter button) than sped up further. The pitch is kept when the video is exported.
  The line goes on the Timeline as a clip with that speed and ends where it now ends (the original sound is lowered for exactly that time), the dub's subtitles (SRT, WebVTT, ASS) move with it (E7: its words come that much sooner after its start), and the sentence after placing says how many lines use the quiet and how many were sped up, and by how much at most.
- **Agent tools.** `voice_dub_fit` (new, read-only and free) plans the speed and the quiet of each line from its slot and its voiced length; `voice_dialogue_place` and `voice_subtitles_at` take a `speed` for each line, so an agent can place a dub the same way.

### Fixed

- **The Timeline preview plays a faster or slower audio clip at its speed.** The preview moved an audio clip to where it should be but never set its playback rate, so a clip with a speed other than 1 played at normal speed and was thrown back into place every few seconds. It now sets the rate, with the pitch kept. Audio clips only; video clips are left as they were.

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice (no word times) and a stand-in Scribe transcription of two speakers at 0 to 3 s and 5 to 8 s, dubbed with lines of 4.8 s and 4.4 s: with **Leave** both were reported well over their slot; with **Use the quiet** the first (4.8 s in 3 s plus 1.9 s of quiet) used the quiet and the second (the last line, 1 s of quiet) was "a little long"; with **speed** the second was placed at x1.1 and ended at 9.0 s instead of 9.4 s ("1 sped up (up to x1.10)"). The dub's SRT ended that line at 9.000 with the speed-up and 9.400 without. In the Edit page's preview at 7 s the sped clip's audio had rate 1.1 with its pitch kept, at 2.2 s into the clip, as it should. The full suite and the typecheck pass.
- **Not checked.** Nothing was listened to: whether x1.1 to x1.15 sounds natural for Hindi and Gujarati speech is for a listener, and the top speed is a judgement (below VoiceStudio's 1.2), not a measurement. No video was exported: the export's audio graph already applies a clip's speed with ffmpeg's `atempo` (read, and covered by its existing test), but it was not run.
- **Not built.** Sharing the stretch between the audio and the picture, or re-filming a shot at the voice's length (D5's later steps), pushing the next line later (voxwell), cutting what still overflows, a speed chosen line by line, and the Translate box's badges, which still compare a line with its slot and not with the quiet after it.

## [3.2.68] - 2026-11-22

Tag `v3.2.68`.

### Added

- **Captions placed on the speech of a clip** (the research's E4, the fallback timing that needs no transcription). A voice that gives no word times (ElevenLabs, Gemini, MiniMax, Azure, Windows, a custom server, and any line joined around a `[pause]`) had its captions spread evenly over the whole file, the silence before and after the words included, so every caption was early or late by about as much as that silence. Now the sound of such a clip is read once when the clip is made (free, nothing is sent anywhere): the stretches where someone speaks are found from the loudness of 10 ms windows, relative to the loud part of the clip so a quiet voice and a loud one are found alike (a quiet stretch of 120 ms or more is a pause; shorter dips and clicks are not), and saved with the clip as `speechRuns`. Captions then put the first word where the speech starts and the last where it stops, and each pause between two stretches falls between two words, after a comma or a sentence end where that fits the speaking rate (the words are dealt to the stretches by weighing the rate of each group against the punctuation). It works in every caption export (SRT, WebVTT, ASS karaoke, Remotion, word timings), in dub subtitles, in the agent tools, and for a line with a written pause. The file notice says "placed by the text on the stretches where the clip's sound is speech (not timed by the voice)" and the tools report the source as `sound`. Edge clips keep their own word times, a transcription still wins, a clip that cannot be read or has no speech is captioned as before, and a clip changed with the voice changer keeps its stretches when its length stays the same.
- `npm run measure:speech` (Windows): the Windows desktop voices read six texts and report where each word starts; the plain spread and the placement on the speech are compared with those starts. It is the measurement below, repeatable.
- The fuzz script (`npm run fuzz:voice`) also throws hostile sounds, rates and runs at the speech analysis and the placement.

### Checked and not checked

- **Measured on real speech.** The two Windows desktop voices (David and Zira) read six English texts each; the voices' own progress events, rescaled for the rate (the voices count positions as if the audio were 16 kHz, which is how the last word of a 22 kHz clip came to start after the clip had ended), are the rough truth. Mean error of a word's start: **0.257 s** for the plain spread, **0.060 s** placed on the speech; worst word 0.79 s against 0.25 s; better in all twelve clips. A first version that gave each pause to the nearest word boundary was worse than the plain spread on one clip (Zira lingers on "First," and "Second," and pauses after each); weighing the speaking rate against the punctuation fixed it, and that clip's stretches are a regression test.
- Checked in the real Voice page with a stand-in voice that returns audio with no word times (0.5 s of silence, a sentence, a 0.6 s pause, a sentence, 0.8 s of silence): the SRT came out with "Hello there." from 0.5 to 1.3 s and "How are you today?" from 1.9 to 3.5 s, exactly where the sound speaks, and the notice named the source. The full suite and the typecheck pass.
- **Not checked.** The audio of ElevenLabs, Gemini, MiniMax, Azure or a custom server: the limits were tried on synthetic tones and two English Windows voices only, and nothing was listened to. Hindi and Gujarati were not measured (words are still weighed by their letters, vowel signs counting nothing, as before). A voice with music or noise behind it: the loud part is then the music, so this is for clean voices. The rescaling of the Windows voices' positions is inferred from how they behave, not documented. No caption file was opened in a player.
- **Not built.** VoiceStudio's voiced-band gate (70 to 400 Hz) and speech separated from music (E5), snapping a transcription's word starts to the voice onset, moving subtitles after a dub line is sped up or moved (E7), speech maps for clips that did not come from the voice tools (imported audio), and showing the stretches on the clip.

## [3.2.67] - 2026-11-21

Tag `v3.2.67`.

### Added

- **A pronunciation for one voice or one language** (the research's F2, the scopes of VoiceStudio and voxwell). Every row of the Voice page's pronunciation list now has **Used for**: every voice, the voices of one language ("Gujarati voices"), one voice ("Only Dhwani"), or one voice in one language. For the same word the narrowest row wins (voice and language, then voice, then language, then every voice), so "Meera" can be read `मीरा` by Hindi voices, `મીરા` by Gujarati voices and left alone by the English one. The language of a piece comes from the voice's name (Edge and Azure voices carry it) or, for a voice that has none in its name (ElevenLabs, Gemini, MiniMax, a custom server) and for the Multilingual voices, from the letters of the text; Devanagari counts as Hindi unless the voice is named Marathi. A row that does not fit the voice chosen now is dimmed. Scopes work everywhere the list works: speaking (a changed word is another recording in the memory), Check speech (each clip is compared with what *its* voice was asked to read), the pronunciation export and import (a row whose language cannot be read is left out, never turned into a row for every voice), and the agent tools (`voice_pronunciations_get` and `voice_pronunciations_set` take `language` and `voice`; `voice_check_speech` takes the `voice` the clip was spoken with).
- **Key terms for transcription** (F2's "hotwords", from voxwell). A checkbox under the pronunciation list, **Give these words to transcription**, sends the names of the project's characters and the written words of the list with the transcriptions of Word times, Check speech and Dub a clip, so a name is spelled as the user spells it. ElevenLabs Scribe takes them as `keyterms`; Gemini gets one sentence in its instruction. It is **off by default**: ElevenLabs charges 20% more for a transcription that has key terms and at least 20 seconds when there are more than 100, so the page sends 100 at most (characters first), skips a word ElevenLabs would refuse (over 50 characters, over 5 words, or one of `< > { } [ ] \`) and says so, and each "this sends the sound" question on the page names how many terms go with it and what that costs. The agent tools use the list's words when the user turned it on (they do not add character names) and cannot turn it on themselves.

### Checked and not checked

- Checked in the real Voice page with a stand-in for the Edge voices and a stand-in for ElevenLabs Scribe that records what it receives: the scope list stored `language: "hi"` and `voice: "en-US-AriaNeural"` for two rows of the same word; "Meera is here" came out as `मीरा is here` with Swara and Madhur (Hindi), `Mee-ra is here` with Aria, and unchanged with Dhwani (Gujarati); the row for Aria was dimmed once a Hindi voice was chosen; with key terms off, Word times sent no `keyterms` and its question had no note; with them on, it sent `Meera` (once, although two rows have it) and `Ekadashi`, and the question said "2 key terms go with it… 20% more"; Check all sent the two terms with each of four requests and compared each clip with its own voice's reading (the two Hindi clips "Heard 100%", the Aria and Dhwani clips "Not as written"); Dub a clip's Transcribe sent them too. The full suite and the typecheck pass.
- **Not checked.** A real ElevenLabs Scribe: the documentation lists `keyterms` as a list of strings but shows no raw request, so each term is sent as its own form field (the usual way for a form list); if Scribe wants another form the transcription fails with its own message and nothing is retried. Whether key terms really make a Hindi or Gujarati transcript spell a name better was not measured, and the 20% was read from ElevenLabs' API reference, not from a bill. The Gemini sentence was not sent to the real Gemini. Nothing was listened to.
- **Not built.** Character first names as key terms ("Meera" for "Meera Sharma"), character names in the agent tools' key terms, ElevenLabs pronunciation dictionaries and Azure phonemes as an engine-side lexicon, suggesting missing words, a language per sentence in a text that mixes scripts, and telling Marathi from Hindi in Devanagari text for a voice with no language in its name.

## [3.2.66] - 2026-11-21

Tag `v3.2.66`.

### Fixed

- **A very long text with few full stops no longer makes the Voice page wait.** The splitter that finds where a sentence ends looked back over everything before each full stop, so the time it took grew with the square of the text; a long chapter pasted as one paragraph could keep the page busy for a long time before the first word was spoken. It now looks at the few characters before and after each full stop only. In the real Voice page a text of about 150,000 characters was cut and spoken in about 1.3 seconds. The rules for where a sentence ends are unchanged (initials such as "J. K.", abbreviations such as "Dr.", numbers in a list); tests pin them.
- **The sample a voice plays for its model.** Listening to a voice with the ElevenLabs engine played the recording kept from an earlier model when the model had been changed, because the memory of samples did not know the model. The model is now part of the key (other engines are not affected).
- **A clip whose length cannot be measured no longer puts NaN or Infinity in a file or on the Timeline.** A media item with a missing, NaN, Infinity or negative duration (a recording whose length could not be read) gave captions with `NaN` or `Infinity` in the SRT, VTT and ASS files, a dialogue layout with lines pushed out of the Timeline, and a dub placement with no end. Such a length now counts as zero: its captions are timed from the text, a dialogue line takes no room, a dub line is placed at its slot. The same for a caption start or Timeline origin that is not a number, a picture size that is not a number in an ASS file, a sample rate of zero when resampling, and an agent tool call with an infinite `start` (refused with a message, or ignored where the start is optional).

### Added

- **A fuzz script for the voice code**: `npm run fuzz:voice [seed] [rounds]` throws random hostile text (speaker lines, directives, brackets, Hindi, Gujarati, emoji, control characters) and random lengths and times (missing, NaN, Infinity, negative) at the parsers and builders of the Voice page, ScriptFlow's dialogue split, captions, dubbing, character-voice files and the ElevenLabs request helpers, and reports an exception, a call that takes longer than 150 ms, or a broken rule (a letter lost when a long text is cut, a time that is not a number, a line with no text, a sound level out of range). It exits with 1 on a finding and takes about 3 seconds for 3000 rounds. The scripts it was made from are what found the three fixes above.

### Checked and not checked

- Checked: the full suite (1861 tests, 1860 pass, 1 skipped on purpose) and the typecheck pass; the fuzz script finds nothing on seven seeds (12345, 2 and 31337 with 3000 rounds each; 7, 99, 2024 and 555 with 4000); with the fixes in `voiceScript.ts`, `voiceTiming.ts`, `voiceDub.ts` and `voiceDialogue.ts` taken out it reports 10 findings in 8 functions, so it does catch what it was made for; the long text was spoken in the real Voice page with a stand-in voice (no real engine).
- **Not checked.** Random input is a search, not a proof: the script tries the inputs that can really arrive (a length that could not be measured, a start that is not a number), not a clip or a Timeline window that already has NaN inside it, which would be a bug of whoever made it and is left alone on purpose. Nothing was listened to, and no real engine or account was used.
- **Not built.** A fuzz run as part of the normal test suite (it is run by hand for now; with a fixed seed it would be repeatable), and fuzzing of the engines' answers beyond the ElevenLabs ones.

## [3.2.65] - 2026-11-21

Tag `v3.2.65`.

### Added

- **A choice of ElevenLabs model, and a check that it lists the language of the text** (the research's D1, for ElevenLabs). The Voice page always spoke with one fixed model, `eleven_multilingual_v2`, and said nothing about which languages it covers, so a text in a language it does not list could spend credits on a voice that reads it wrongly. With the ElevenLabs engine chosen, the page now asks the account for its speaking models once (free, no credits) and shows them under **Model**, each with the number of languages it lists; the choice is remembered. When the text is written in a script whose language the chosen model does not list (Gujarati letters, for one; Devanagari counts as listed if Hindi or Marathi is), a note says so, names the models of the account that do list it, and when none does suggests speaking with an Edge or Azure voice and then using **Change voice**. Latin letters say nothing about the language, so they get no note.
- **The model stays with the voice.** A character's locked ElevenLabs voice keeps the model it was locked with, so its lines are spoken the same way on every page; the model is part of the memory of finished recordings (the same words in another model are another recording); the `voice_speak` agent tool takes a `model`.
- **A mood is not sent to a model that takes no style.** The change of speed, stability and style that a mood asks of an ElevenLabs voice (3.2.62) is left out when the account's model list says the chosen model takes no style setting, and the clip says so instead of showing a change that was not made.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that records what it receives and a model list where the default lists five languages (no Gujarati) and "Eleven v3" lists Gujarati and takes no style: the models were read once and shown ("Default (Eleven Multilingual v2 · 5 languages)", "Eleven v3 · 6 languages"); a Gujarati text got the note naming Eleven v3; a Hindi text got none; choosing Eleven v3 removed the note and was remembered; the Gujarati line was sent with `model_id` `eleven_v3`; "Meera (excited)" under Eleven v3 was sent with no voice settings and the clip said the model takes no change; with the default model the same kind of mood was sent with its full settings and `eleven_multilingual_v2`.
- **Not checked.** A real ElevenLabs account: which models it lists, which languages each lists, and whether a model that lists Gujarati speaks it well, with a cloned voice or any other. Only the list is used, as ElevenLabs gives it. Models that take stability but not style are treated as taking no change at all; the model list has no other flag to go by.
- **Not built.** A model for the voice changer, an automatic choice of the model from the text, a model per character other than the one locked with the voice, and the language check for Gemini, MiniMax and the custom server (they have no list to read).

## [3.2.64] - 2026-11-21

Tag `v3.2.64`.

### Added

- **Export and import character voices** (the research's B7), in **Character voices**, to carry a cast from one project to the next: a series keeps its characters across episodes, and every new project used to start with no voices locked. **Export voices** saves a `character-voices-<date>.json` with, for every character that has a locked voice, the name and the voice profile: engine, voice, speed, pitch, volume, when it was locked and, for a cloned or designed ElevenLabs voice, where it came from and the consent that was recorded. It holds no audio and no keys, and it does hold the name of anyone who agreed to a cloned voice (the message after saving says so).
- **Import voices…** reads such a file and shows what it would do before anything changes: each voice goes to the character of the project with the same name (letters, case and spaces ignored; never a character that only starts with the name), and can be sent to another character or skipped; a character that already has a voice is named, because the import replaces it; two voices for one character are marked and block the import until one is changed. A file that is not a character voices file, is too large or comes from a newer version is refused with a sentence; a voice in it that cannot be read is left out and listed.
- **What a file cannot promise** is said next to each voice: an ElevenLabs voice (cloned, designed or chosen) works only in the account that made it and is not found in another; a Windows voice must be installed on the computer; a custom-server voice needs the same server. An Edge, Azure, Gemini or MiniMax voice is just a name and works anywhere that engine does.

### Checked and not checked

- Checked in the real Voice page: four characters, three with voices (an Edge voice with speed and pitch, a cloned ElevenLabs voice with the person who agreed, a designed ElevenLabs voice) saved a file with those three, their clone and design details and consent, and the message about names; in a project with other characters (" RAVI ", "meera sharma" that already had an Edge voice, "Asha Rao"), a file that was not ours was refused, and the right file showed the voices with Ravi and Meera matched, a warning that Meera's voice would be replaced, the ElevenLabs note, and Asha without a match; sending Asha's voice to Meera showed the conflict and turned the button off; sending it to Asha Rao and importing asked about the replacement and then gave all three characters their voices.
- **Not checked.** Importing in another ElevenLabs account (the voice is then not found, which the note says), and a file made by hand or by another version.
- **Not built.** Creating a character from a voice with no match (add the character in the Project Hub first), a shared library of voices across projects without a file, matching by the first word of a name, an agent tool, and exporting the voice samples.

## [3.2.63] - 2026-11-21

Tag `v3.2.63`.

### Added

- **Design a voice from a description** (the research's B6, with ElevenLabs "Text to Voice"), in **Character voices**: for a character with no recording to copy. Describe the voice in words (20 to 1000 characters: who speaks, how old, how the voice sounds), and ElevenLabs makes a few voices to listen to. The box starts from the character's voice notes in the character bible when there are any. The previews can say a text you write (100 to 1000 characters, in the language you want to hear, so a Hindi or Gujarati paragraph shows how the voice handles it) or one ElevenLabs writes. **Use this voice** makes the chosen preview a voice in your ElevenLabs account, named after the character, and locks it as theirs like any other character voice: the Voice page, the storyboard and ScriptFlow use it for their lines. It is marked "designed voice", keeps the description it came from, and its consent is "AI-made voice": nobody's real voice is copied, so there is no one to ask.
- Nothing is made in the ElevenLabs account until a preview is chosen. Making previews and making the voice each ask first and say they use ElevenLabs credits, and the second says the voice stays in the account until it is deleted there and may use the plan's voice allowance. A description that is too short or too long is refused before anything is sent. Failures say what to do (a key refused, no credits or plan, no room for another voice, a preview that has expired).

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that records what it receives: Character voices opened with a character who has voice notes, and the description started from them; a 10-character description was refused with no request; with the real one, the confirmation was shown and `POST /v1/text-to-voice/design` went out with the key in the header and `auto_generate_text`; three previews were listed, each with a player; choosing the second one asked first, then `POST /v1/text-to-voice` went out with that preview's id and the character's name; the character then showed "ElevenLabs · designed voice", "designed from …" and "AI-made voice", and **Play test line** spoke with the new voice's id.
- **Not checked.** A real ElevenLabs account: how many previews come back, what they cost, how many voices a plan allows, and whether the previews sound like the description (the requests follow the published API reference). How a designed voice speaks Hindi or Gujarati, which is what the optional preview text is for. The voice model is ElevenLabs' default for designing; the choice of its other model is not offered.
- **Not built.** Remixing a designed voice, reference audio, the model choice, a seed for getting the same voice again, an agent tool (designing spends credits and keeps a voice in the account, so it stays a button), and a designed voice for engines other than ElevenLabs.

## [3.2.62] - 2026-11-21

Tag `v3.2.62`.

### Added

- **Moods and speed for ElevenLabs voices.** 3.2.61 left ElevenLabs out because it has no pitch or volume to change. It has other controls, and a mood or speed (`Meera (excited): …`, `[mood: calm]`, `[speed: 1.1]`) now changes those: its **speed**, its **stability** (lower gives the voice a broader emotional range, higher a steadier one) and its **style** (how much the voice's manner is exaggerated). Excited and angry lower the stability and raise the style, calm and serious do the reverse, and sad and worried go a little in between. A clip shows what its mood did, for example "excited: speed +15%, stability -0.25, style +0.35". Pitch and volume are not ElevenLabs controls, so a whisper there is steadier and a little slower and not quieter. Gemini still ignores moods.
- **A tuned or cloned voice keeps its character.** The change is added to the voice's own stored settings (read once from ElevenLabs with `GET /v1/voices/{id}/settings`) and a full set is sent with the line, because the API reference does not say whether a setting left out keeps its stored value or falls back to a default. A plain line is sent exactly as before, with no extra request. When the stored settings cannot be read, the reference's defaults are used and the line is still spoken. The speed is kept to 0.7–1.2 and the style to 0–1, ranges the reference does not give, so that a line is never refused for them.
- Another mood on the same words is another recording in the memory of finished lines, so pressing Speak again does not reuse a line spoken another way.

### Checked and not checked

- Checked in the real Voice page with a stand-in for ElevenLabs that records what it receives: the engine set to ElevenLabs and four lines. The stored settings were read once (stability 0.4, similarity 0.9, style 0.1, speed 1); "excited" was sent with stability 0.15, style 0.45, speed 1.15 and the rest kept; "calm" with stability 0.55, style 0.1, speed 0.9; the plain line with no voice settings at all; "[speed: 1.1]" with speed 1.1. The clips showed the matching change.
- **Not checked.** A real ElevenLabs account, and the sound. The numbers are a starting point, and how much stability and style change a voice depends on the model (the page speaks with ElevenLabs' multilingual v2 model; newer models treat these settings differently). The managed proxy has no route for reading a voice's settings, so there a line is spoken as usual.
- **Not built.** Moods for Gemini (a style prompt would be needed), a choice of ElevenLabs model on the Voice page, and the sliders for expressiveness and variety.

## [3.2.61] - 2026-11-21

Tag `v3.2.61`.

### Added

- **A mood or a speed changes how a line is said.** `Meera (whispering): …`, `[mood: worried]`, `[emotion: sad, tired]`, a bare `[whispering]` or `[very angry]`, and `[speed: 1.2]` now set the delivery of the whole line as a change of speed, pitch and volume, for the voices that have those controls: Edge, Azure and Windows (Windows has no pitch), speed only for MiniMax and a custom server, and nothing for Gemini and ElevenLabs, which keep the voice as it is (the mood is never read aloud on any engine). A mood is kept from the script's own words: `very` and `really` make the next mood stronger, `a bit` and `slightly` weaker, and several moods add up. The 15 moods are whispering, shouting, angry, sad, happy, excited, afraid, worried, calm, tender, tired, serious, urgent, slowly and quickly, with a few words each. This is what the mood written after a speaker's name in 3.2.57 was waiting for.
- **Where it works.** In the Voice page, in ScriptFlow's narration (a scene's mood), in the agent tools (`voice_speak` text with the tags; `voice_script_check` lists each line's mood and speed), in the memory of finished recordings (the same words with another mood are another recording) and in translation (the tags are kept as directives). Each clip shows what its mood did for its engine, for example "whispering: speed -10%, pitch -2 Hz, volume -40%", or that the voice has no speed, pitch or volume to change.
- **A mood the editor does not know changes nothing and says so**, like an unknown tag: in the Voice page's script warnings, including a mood written after a speaker's name.

### Checked and not checked

- Checked in the real Voice and ScriptFlow pages with a stand-in Edge voice that records what it is asked: "Meera (whispering)", "Ravi (very angry)", an unknown mood, a plain narrator line and a "[speed: 1.2]" line reached the voice with speed, pitch and volume of -10/-2/-40, +12/-3/+30, no change, no change and +20; the clips showed those changes; the unknown mood was flagged and was said as usual; in ScriptFlow, Assemble narrated "Meera (worried)" with +4/+3/-8 and "Ravi (angry)" with +8/-2/+20.
- **Not checked.** The sound. The numbers for each mood are a starting point written for this editor: whether "whispering" sounds like a whisper (it is only quieter and a little slower), or "angry" like anger, has not been listened to, and Edge and Azure may follow speed, pitch and volume differently. A mood is not an Azure speaking style, an ElevenLabs v3 audio tag or a Gemini style prompt; they are not used.
- **Not built.** Moods for Gemini and ElevenLabs (they have no controls to change, so a prompt or tag per engine would be needed), the `[voice: …]` tag, four sliders for expressiveness and variety, and moods in other languages than English (a Hindi or Gujarati mood word is not known yet).

## [3.2.60] - 2026-11-21

Tag `v3.2.60`.

### Added

- **Voice samples in the voice's own language.** The play button on a voice read the same English sentence for every voice, so a Hindi or Gujarati voice was judged on English. It now reads a short sentence in the voice's language: an Edge or Azure voice by its name, a Windows voice by its locale, and a voice of another engine (or a Multilingual voice) by the writing of the text in the text box (a Gemini voice with Gujarati text reads the Gujarati sentence). There is a sentence for each of the 24 languages of the Translate box, written without the speaker's gender where the language has one. They are not yet read through by a native speaker of each language.
- **Sample: the first line of my text**, a choice above the voice list (remembered). A voice then reads your own first line (without the speaker's name and the directives), so you hear it on the words it will speak.
- **Compare tray.** A **+** on every voice row (Edge, Azure, Windows, Gemini, ElevenLabs) puts the voice in a tray of up to four. **Hear all** makes the same line in each voice and plays them one after the other; the line is the sample of the first voice, or any line typed in the tray. Each voice has its own play button and a **Use for…** choice: the main voice or any speaker of the script. A paid engine asks once and counts only the voices not yet heard on that line. The tray empties when the engine changes.
- **Hearing the same thing twice is free.** A recording with the same engine, voice, speed, pitch, volume and words is made once for the session, samples and the tray included (each play on a Gemini or ElevenLabs voice used credits again before).

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice: the play button on a Hindi, a Gujarati and an English voice read each language's sentence; a second play made no request; "the first line of my text" read "Get out of my house right now." for a script starting "Ravi: …"; the tray took four voices and refused a fifth; **Hear all** made three requests (the fourth voice had just been heard on that line) and showed a play button and **Use for…** (the main voice, Ravi, Meera) on every row; choosing them set the main voice and Ravi's voice; changing the engine emptied the tray.
- **Not checked.** Anything by ear: the stand-in sends a tone, and the pane does not play sound, so the one-after-the-other playback and the sentences as spoken were not heard. The sentences were not read by native speakers. Only the Edge voice list was seen; the Azure, Windows, Gemini and ElevenLabs lists use the same buttons.
- **Not built.** Comparing voices of different engines in one tray, samples for the voices in the Character voices dialog, a voice from a text description (the research's B6).

## [3.2.59] - 2026-11-21

Tag `v3.2.59`.

### Added

- **Change voice** (voice conversion, the cloud route of the research's B9), with the ElevenLabs voice changer: a finished clip is sent to ElevenLabs once and comes back with the same words, timing and delivery in another voice. **Change voice** on a clip opens a panel to choose a character with a locked ElevenLabs voice, or to type an ElevenLabs voice id, with an option to let ElevenLabs remove background noise first. **Change to character voices** above the clips does it for every clip whose speaker is a project character with a locked ElevenLabs voice (clips already in that voice, and speakers without such a voice, are left alone and the button says how many it will change). One confirmation names who the clips become and says it uses ElevenLabs credits. The clip you had stays as an earlier take (use the arrows), the new one carries a "Voice changed into …" label, and the word times of the original are kept when the new clip is within 5% of its length.
- **One voice per character in any language the first voice speaks.** Speak a script with a free Edge voice (any language Edge has), turn off **Use character voices** so the lines are not spoken in the locked voice directly, and change the clips to the characters' voices. This is the idea of the research's "Gujarati route"; it is the reason for the feature, and it is untested (see below).
- The voice changer model is chosen from the models of the account that can do voice conversion (ElevenLabs' `/models`): one that lists the language of the clip (the Edge or Azure voice name gives it), else the one with the most languages, else ElevenLabs' default, which is English. When the chosen model does not list the language, or the list could not be read, the result says so.
- Agent tool `voice_convert`: the same for a Media Bin clip and an ElevenLabs voice id (needs `confirm: true`; returns a new Media Bin item and leaves the original).

### Fixed

- File names of voice clips lost the vowel signs of Hindi and Gujarati words (a clip of "राधा" was named "र_ध"); the signs are kept now.

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice and a stand-in for ElevenLabs' `/models` and `/voice-changer` that records what is sent: a line spoken by the Hindi voice Swara for the character Meera, then **Change to character voices (1)**. The confirmation named her; the page read the models once and posted the clip (a 67 KB WAV) to `/v1/voice-changer/eleven-meera-voice?output_format=mp3_44100_128` with the key in the header and the widest model, no noise flag; the clip showed "Voice changed into Meera Sharma" and "Take 2 of 2", the result warned that the model does not list "hi", and the button went off because nothing was left to change. On another clip the panel with a typed voice id and noise removal posted to that id with `remove_background_noise` true.
- **Not checked.** A real ElevenLabs account: the request follows their published API reference, and what a call costs is not shown. How well the voice changer keeps Hindi or Gujarati, and whether a changed line sounds like the same character as the character's other lines; that is for a listener. Word times after a change. Very long clips: the reference gives no size limit and the page sets none.
- **Not built.** Changing a voice without ElevenLabs (a local converter), a panel to record a line and change it (the tool does it for any Media Bin clip), voice settings and a seed, choosing the model by hand, a price estimate.

## [3.2.58] - 2026-11-21

Tag `v3.2.58`.

### Added

- **ASS karaoke subtitles**, a caption format next to SRT, WebVTT, Remotion captions and word timings, wherever captions are saved: **Captions…** on a clip, **All captions…** above the clips, **Subtitles…** of a dub, and the agent tools `voice_captions` and `voice_subtitles_at`. The cues are cut as for SRT (end of a sentence, a long pause, a change of speaker, balanced lengths) and every word carries a `\kf` highlight as long as the voice took to say it, running on to the next word so the highlight passes through pauses, and the last word to the end of the cue. With speaker names each speaker has a style with a colour of their own and the name in the line's Name field; the text is not changed. Times come from the voice (Edge), a transcription or an estimate, as for the other formats, and the file says which.
- **Picture shape** next to **All captions…**: Landscape 16:9, Vertical 9:16 or Square 1:1, remembered. An ASS file carries the size of the picture it is made for (a wrong shape moves and stretches the text), so the text size follows the shorter side, and for a vertical picture the cues are shorter (26 characters) and placed higher. The agent tools take `shape` and `karaoke: false` (plain subtitles in the ASS file).

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice that sends word times: two speakers saved with **All captions… → ASS** at 16:9 gave two styles in different colours, the names in the Name field and a 35 cs highlight for each word; at 9:16 the same lines became three shorter cues with a picture size of 1080 × 1920 and a bottom margin of 384; a single clip saved as ASS; the shape was remembered. Unit tests check that the highlights of a cue add up to the cue, with pauses and rounding.
- **Not checked.** The file was not opened in a player or editor (VLC, ffmpeg, DaVinci, Aegisub), so how it looks (colours, outline, place) and how the highlight keeps time are unseen. Arial has no Hindi or Gujarati letters, so those scripts depend on the player's font fallback; the builder takes a font name but the page does not offer one yet. The colours and sizes are a starting point.
- **Not built.** Burning the subtitles into the export, importing an ASS file into the editor's subtitle track, a position per speaker, a font choice in the page, the frame-exact timing manifest, and moving subtitles after a fit.

## [3.2.57] - 2026-11-21

Tag `v3.2.57`.

### Added

- **Dialogue in ScriptFlow.** A new split mode, **Dialogue (a scene for each speaker turn)**, and **Auto** now picks it when the script has no scene headings and two or more people speak. A name starts a turn and the lines under it with no new name belong to it (the Voice page's rule); a scene heading is kept as the heading of the scenes after it and ends the turn; lines before any name are narration; a long turn is cut at sentence ends into clip-sized scenes that keep the speaker and the mood. Every scene card shows who speaks (and the mood), and **Merge** is off between scenes of different speakers.
- **More ways to write a speaker line**, on the Voice page too: `[Ravi]: …`, `**Ravi:** …`, `- Ravi: …`, and a mood after the name, `Ravi (angry): …` or `Ravi [angry]: …`. The mood is never spoken (before, `Ravi (angry): Hello` was read aloud whole); it is kept for the picture prompt, and dub translation keeps it after the name. A directive such as `[emotion: sad]` is still a directive, and a number in the brackets (`Ravi (page 3):`) is not a mood.
- **Voices for the dialogue**, a panel above the scenes that says which voice each speaker gets, decided as the Voice page decides it for the same names: a project character with a locked voice (the same name, or the first word of a full name when only one character starts with it), else the voice chosen for that name on the Voice page, else the next free voice of the page's language, else the main voice. **Assemble** then speaks each scene in its speaker's voice. A character's locked voice may be on another engine than the page's (the confirmation counts it as paid when it is), and the backup rule gives each speaker a distinct backup voice on Azure, Gemini and Windows.
- **Scene prompts know who speaks.** The instruction to the text model says "This line is spoken by Meera, worried. Show Meera speaking it, and keep the same look for Meera in every scene", and the previous and next scene carry their names. A speaker called Narrator, Narration, Voice-over or V.O. is narration: nobody is shown speaking.
- **Send to Storyboard (with narration)** makes a dialogue scene a character shot that names the matching project character, so **Voice the storyboard** uses that character's locked voice; a Narrator stays a narrator shot. **Voice the narration** (and the **Voice** button of a scene) opens the Voice page with the script as speaker lines (`Meera (worried): …`); narration that follows a named scene is labelled "Narrator", because an unnamed line there would continue the last speaker.
- Agent tool `scriptflow_split`: mode `dialogue`, and the scenes come back with their speaker and mood.

### Checked and not checked

- Checked in the real ScriptFlow and Voice pages with a stand-in Edge voice and a stand-in text model: a script of narration, `Meera (worried):` with a continuation line, `Ravi:`, `**Narrator:**` and `[Meera]:` split into 5 scenes under **Auto**; the panel listed Meera's locked voice, Ravi and Narrator; **Assemble** made 5 narration lines with Meera's two in her locked voice, the unnamed opening line in the main voice, Ravi and Narrator in the next free voices, the same voices the Voice page showed for the same script; the storyboard shots named Meera and Ravi and kept the Narrator as narration; the prompts sent to the stand-in model carried "spoken by Meera, worried" and the neighbours' names.
- **Not checked.** Real ElevenLabs, Gemini or Azure voices as character voices from ScriptFlow; the backup voices per speaker during a real Edge outage in ScriptFlow (the code follows the Voice page's, and was not exercised); a real text model's pictures.
- **Not built.** The cast block at the top of a script (`Name: actor=ID`), speakers written as prose ("…, whispered Mara") or as a name alone in capitals, `#` and `//` comments, a mood that changes how the voice speaks (that needs the tag vocabulary per engine), choosing a scene's speaker in its card (a different name needs a new split), and voice lists for ElevenLabs and MiniMax in ScriptFlow (only voices saved on the Voice page and the main voice there).

## [3.2.56] - 2026-11-21

Tag `v3.2.56`.

### Added

- **Check what was said** (Voice page: a **Check** button on every clip, and **Check all** above the list). A clip is transcribed once with the transcription provider chosen in Settings (after you confirm: one request per clip, which can use credits) and what was heard is compared with what the line was meant to say, as the voice was given it (the pronunciation list applied; `[[shown|spoken]]` as spoken, directives left out). The comparison goes word by word in order, ignoring case and punctuation, and forgives small spelling differences, so a transcription that writes "colour" or a Hindi ending its own way does not count against the voice. Each clip gets a badge: **Heard 96%** (90% or more), **Check: heard 82%** (75% or more) or **Not as written: heard 40%**.
- **What was heard.** Clicking the badge shows what the transcription heard, the line with the words that were not heard underlined, and those words as buttons that add the word to the pronunciation list ready to be changed. The clip is only flagged, never changed, and a note says that a transcription can get a word wrong that the voice said right: listen before changing anything. The check belongs to the take it was made on; a new take is unchecked.
- A clip without word times gets them from the same transcription, so **Check** also does what "Word times" does (an Edge clip keeps its own).
- Agent tool `voice_check_speech`: the same check for a clip in the Media Bin (spends transcription credits, needs `confirm: true`), returning the share of words heard, the verdict, what was heard and the words not heard or extra, so an agent can find skipped or misread lines in a paid, self-hosted or translated voice-over.

### Checked and not checked

- Checked in the real Voice page with the stand-in voice and a stand-in ElevenLabs Scribe that answers three fixed transcripts: **Check all** asked once, made three requests, and gave "Heard 100%", "Not as written: heard 60%" and "Check: heard 86%"; the message read "Checked 3 clips: 1 as written, 1 to check, 1 not as written"; the details showed what was heard, the meant line with the three missing words underlined, and a missing word went into the pronunciation list.
- **Not checked.** A real transcription of real voices: how often Scribe or Gemini mishears a correct voice, particularly in Hindi and Gujarati (where spelling varies and a transcription may answer in another script, which would score low), and numbers (a voice reads "2024" as words and a transcription may write digits). The thresholds (90% and 75%) are a starting point, not measured.
- Not built: re-voicing flagged lines automatically, and a check that runs by itself after every Speak.

## [3.2.55] - 2026-11-21

Tag `v3.2.55`.

### Added

- **Keep each speaker's own voice in a dub** (Dub a clip box, after **Use these lines**: a new "Keep each speaker's own voice" section). For every named speaker it picks the clean lines to learn from: at least 1.5 s long, with nobody else talking over them (another speaker over a line by more than 0.15 s rules it out), the longest first, about a minute in all and at most ten clips; a line longer than 20 s is used for its first 20 s. It says how much each speaker has ("2 lines, 31 s of clean speech (1 talked over left out)", with a warning under 10 s), and **Make voices from the clip…** cuts those lines out of the original file (using the clip's start point and speed) and opens **Character voices** with them already added for each speaker. A character named after the speaker is made when the project has none.
- From there the steps are the ones character voices already have: say whose voice it is (asked for each speaker; "They have not agreed, or I am not sure" stops it), read the confirmation, and ElevenLabs makes the voice. The dub script's speaker names are the characters' names, so the lines are then spoken in those voices, and Translate, speaking and **Place the dub** work as before. Agents still cannot make a voice.
- **Play** on every sample clip in the Character voices dialog, so a line cut out of a clip can be heard before it is used: if the transcription put a line under the wrong speaker, only listening shows it.
- A speaker name can be given when the clip has one speaker (it used to be offered only with several).

### Checked and not checked

- Checked in the real Voice page with the stand-in voice, Scribe and ElevenLabs of the earlier dub releases: the two speakers of an 8.3 s clip were listed with their clean lines, **Make voices from the clip…** opened the dialog with one line cut out for each (Ravi 0:00.2, 2.6 s) and two new characters, the consent question and the confirmation were asked for each, the stand-in ElevenLabs received the key and one WAV per speaker, both characters showed "cloned voice", and Speak (after the paid-engine confirmation) used those two voices with no Edge request. Play makes no error.
- **Not checked.** Real ElevenLabs: voices made from film or interview audio carry whatever else is in the recording (music, room noise, a second voice), and the clip in this check was far shorter than the 30 to 90 seconds the dialog advises. A real transcript's speaker labels. Playback was not heard.
- Not built: taking the speech out of the original before cloning (the Sound page's Demucs step), local cloning, and a similarity check between the original and the new voice.

## [3.2.54] - 2026-11-21

Tag `v3.2.54`.

### Added

- **Original sound under the dub** (Dub a clip box → **Original sound**): **Lower it under the dub** (the default), **Mute it** or **Keep the original sound**. Lowering dips the original clip to 15% of its volume just before each dub line (a 0.15 s ramp down) and brings it back 0.35 s after the line; lines closer together than half a second share one dip so the sound does not rise and fall between them. It is set with volume keyframes on the original Timeline clip, which the preview and the export already follow, and keyframes the clip already had are never replaced (the message says when that left the clip as it was). A new choice applies at once to a dub that is already placed.
- **Subtitles of the dub** (Dub a clip box → **Subtitles…** → SRT or WebVTT): the text of each voiced line at the time the original was said (the times of the original clip, so the file fits the original video), with the words timed by the voice itself for Edge voices and estimated from the text and length for the others (the message says which). Long lines are cut into cues of at most 42 characters; speaker names are left out, like subtitles.
- Agent tools: `voice_duck_original` (lowers, mutes or restores the sound of an original clip on the Timeline under given dub lines) and `voice_subtitles_at` (one subtitle file from voice clips placed at given times: SRT, WebVTT, Remotion captions or word timings).

### Changed

- **Placing the dub again replaces the lines placed before**, on the same tracks. Before, every press added another set of lines on new "Ravi 2" and "Meera 2" tracks.

### Checked and not checked

- Checked in the real Voice page with the stand-in voice, Scribe and text model of 3.2.53: after placing the dub, the message says "The original sound drops to 15% under the dub"; the SRT starts its cues at 0.55 s and 3.65 s (the originals' times plus the voice's lead-in) with the long Hindi line cut into three cues; Mute and Keep change the original at once without placing again; placing three times in a row leaves only the Ravi and Meera tracks; the choice is remembered.
- **Not checked.** Listening to the dips in the preview or an export: the keyframe times and values are covered by tests and are the kind the player and the export already read, but a dipped video clip was not played or exported. The original voice is lowered together with the music and effects; taking the speech out and keeping the rest is the Sound page's Demucs step, which spends credits and was not built into the dub.

## [3.2.53] - 2026-11-21

Tag `v3.2.53`.

### Added

- **Dub a clip** (Voice page, a new box above Translate). Choose an audio or video clip from the Media Bin and press **Transcribe**: after you confirm, the clip is sent once to the transcription provider chosen in Settings and comes back as every word with its time and, with ElevenLabs Scribe, who speaks and which language it is. When the clip is on the Timeline only the part that plays is used (its start, end and speed are taken into account) and the times are Timeline times. The words are cut into lines: a change of speaker, a silence of 0.8 s or more, or the end of a sentence once the line is 3 s long ends one, so short sentences of one speaker are grouped, and no line is longer than 16 s. Every line can be edited; the speakers are called Speaker 1, Speaker 2… (no name at all when there is one speaker) and can be given names, for example a character's.
- **Use these lines** puts the dub script (one "Ravi: …" line per transcribed line) in the text box, where everything that is already there works: speaker voices and locked character voices, **Translate** (it says "From English" and gives each line the length of the original line, so "Match the time" has the real room), the pronunciation list, the length check after speaking, and **Shorter**.
- **Place the dub on the Timeline.** Each voiced line starts where the original was said, on a track named after its speaker (lines of one speaker that overlap go on "Name 2"), and the message says how many lines run over their slot. The original clip is not changed or muted. A line is matched to its slot by its place in the text box and to its clip by its text, so lines that have not been spoken are counted, not skipped silently.
- Agent tools: new `voice_dub_lines` (transcribes a clip and returns the lines with speakers, times, Timeline times and a ready script; spends transcription credits, needs `confirm: true`); `voice_dialogue_place` takes an optional `start` for each line; `voice_translate_script` takes `lineSeconds` (the length of each original line) and `from` (the language it is in).

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice, a stand-in ElevenLabs Scribe (a fixed two-speaker answer) and a stand-in text model: an 8.3 s English clip put on the Timeline was transcribed (one request, after the confirmation), cut into 2 lines with 2 speakers, named Ravi and Meera, put in the text box, translated to Hindi ("From English"; the request carried the originals' 2.4 s and 4.0 s), voiced with two Hindi voices, checked ("Fits: 2.4 s for 2.4 s" and "Won't fit: +3.3 s"), and placed on tracks Ravi and Meera starting where the originals started (0.3 s and 3.4 s, read from the Timeline).
- **Not checked.** A real Scribe or Gemini transcript: how well speakers are told apart, how the line cutting suits real speech, and that Gemini gives no speakers (so a clip is dubbed as one narrator). A video clip (only an audio clip was used; the app already sends video to Scribe for subtitles). Long clips. Trimmed or sped-up clips are covered by tests only.
- **Not built.** Taking the speech out of the original so the music and effects stay (the original sound keeps playing under the dub until you mute it), cloning each speaker's own voice, fitting a line by speeding it up or slowing the picture (a line that runs over is shortened instead), a second transcription to compare what was asked with what was heard, and exports of the dub as subtitles, stems or a multi-audio MP4.

## [3.2.52] - 2026-11-21

Tag `v3.2.52`.

### Added

- **Translate box** (Voice page, under Script tools). Pick a language (Hindi, Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Urdu, English, German, French, Spanish, Portuguese, Italian, Dutch, Turkish, Indonesian, Russian, Arabic, Japanese, Chinese or Korean) and press **Translate**: the script is translated by the text provider chosen in Settings (Gemini, a local model such as Ollama or LM Studio, or a signed-in Codex, Gemini CLI or Claude Code), 25 lines at a time, and comes back as a script again. Speaker names (so a character's locked voice still finds its lines), `[pause …]`, `[interrupt]` and `[[shown|spoken]]` are carried over untouched: the model only sees the words, with a marker where a directive sits inside a sentence, and a marker the model drops is put at the end of the line with a note. The model is told who speaks each line (for languages that mark gender in verbs), to write the language in its own script, and to treat names as names. A line it leaves out is asked for again once, and stays as it was if it is still missing.
- **Match the time** (the default) tells the model how long each line takes to say, measured when the line has already been spoken and estimated (2.5 words a second) otherwise, so the translation does not run long. **Same meaning** leaves that out.
- **Names and terms.** Speaker and character names are always kept as names (written in the target script, not translated). A text box takes more names, one per line, and `term = fixed translation` lines; a note appears under a line that did not use the fixed translation.
- **Read and edit before using.** Each translated line sits under its original in an editable list, and **Use this translation** puts the script in the text box. The original and each translation are kept as versions to switch between while the page is open; edits go to the text box when it shows that translation.
- **Fit check after speaking.** The measured length of each translated line is compared with its original: Fits (up to 5% longer), Tight (up to 20%), Won't fit (with the seconds over), or Much shorter. A **Shorter** button on a tight or long line asks the model for a shorter version, keeping the name and the directives, and speaking again asks the voice only for that line.
- **Language check.** A voice for another language than the text (an English voice reading Devanagari) gets a warning under the text box (Edge and Azure voices). After translating, a button offers the first voice of the new language with the same gender as the current one, and the other speakers are given voices of that language too.
- Agent tools: `voice_translate_script` (translates a script and returns it; with Gemini as the text provider it needs `confirm: true`) and `voice_fit_check` (compares the lengths of spoken translations with their originals).

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice (tones, with Hindi voices in the list) and a stand-in text model on this computer, through the real local-model provider path: a two-speaker English script with a pause was spoken, translated to Hindi in one request (names sent as fields, measured lengths of 3.0, 4.5 and 1.6 s in the request, the pause kept in its line), used, the language warning appeared with the English voice and went away after switching to the offered Hindi voice, the speakers were re-cast to Hindi voices, and the spoken lengths gave "Fits: 2.4 s for 3.0 s", "Won't fit: +3.1 s (7.7 s for 4.5 s)" and "Fits: 1.3 s for 1.6 s". **Shorter** replaced the long line, the text box followed, and speaking again made one request.
- **Not checked.** A real Gemini or local model: how good its Hindi, Gujarati or German is, whether it keeps the markers, and how close it gets to the times. The stand-in model answers from a small fixed dictionary. Voice quality in those languages was not heard. Nothing predicts the spoken length before voicing, because a table of speaking speeds per language would be a guess; the fit is measured after speaking.
- Not built here: several languages in one project with a switch, dubbing existing clips, pasting an outside translation, a glossary saved with the project, and a second pass in which the model reflects on its translation.

## [3.2.51] - 2026-11-21

Tag `v3.2.51`.

### Added

- **Dialogue on the Timeline.** For a script with two or more named speakers, **All to Timeline** on the Voice page now places a dialogue: each speaker gets an audio track named after them ("Ravi", "Meera"; a track with that name is reused when it is free, otherwise "Ravi 2"). Lines start with natural turn-taking gaps: about 0.35 s when the speaker changes and about 0.21 s when the same speaker goes on, each varying by up to 12% in a fixed way, so the same script always lays out the same. Next to a pause the script wrote there is no extra gap (the pause is the gap), and a line that is only a pause keeps its time but gets no clip. Because every speaker has a track, moving or overlapping one line leaves the others alone.
- **`[interrupt]`** at the start of a line: the line starts 0.3 s before the line it cuts into ends (never more than half of that line), on its own speaker's track so both are heard. The same speaker interrupting themselves only gets a 0.05 s gap. The tag is never spoken or shown; the Script tools box has a button for it.
- **Level the speakers.** The speech level of each speaker's clips is measured, and a speaker who is louder than the others is turned down to the quietest one: never made louder (the Timeline plays a clip at most at full volume), and by at most about 9 dB. The message says who was turned down and by how much. Three tick boxes in the Speakers box (a track per speaker, natural gaps between turns, level the speakers) are remembered.
- **Every voice is checked before anything is spoken.** If a voice a batch needs cannot run (a desktop-only engine in a browser, no Azure key, a custom server that is not set up), the message names the speaker and nothing is spoken or recorded. Before, a character's locked voice was not checked at all, so a run could fail on a later line after the earlier ones had been paid for. Record storyboard lines does the same check.
- Agent tools: new `voice_dialogue_place` places clips from the Media Bin as a dialogue with the same rules (make the lines first with `voice_speak` and `placeOnTimeline: false`); `voice_speak` and `voice_script_check` know `[interrupt]`.

### Changed

- **All to Timeline** for one voice, or paragraphs without speaker names, places the clips one after another exactly as before.

### Fixed

- **All to Timeline and All captions put the clips of one Speak in reverse order.** The clip list shows the newest batch on top and the code reversed the whole list, so a script's lines came out last line first. Clips are now placed and captioned in the order they were spoken: older batches first, each batch in script order.

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice, one speaker made 12 dB quieter: a four-line two-speaker script with an interruption and a pause, spoken and placed with **All to Timeline**. The message read "4 lines placed on 2 tracks (Ravi, Meera), with gaps between turns, 1 overlapping the line before. Ravi turned down 9.1 dB", and the Timeline showed tracks named Ravi and Meera with clips where the rules put them (the interrupting line starting 0.3 s before the one it cuts into ends, no extra gap after the pause). A voice that could not run stopped the batch before any request.
- **Not checked.** A character's locked voice failing the check before a batch is covered by tests only. The turned-down volume is set on the Timeline clips; playback and export were not listened to. Real voices were not used.

## [3.2.50] - 2026-11-21

Tag `v3.2.50`.

### Added

- **Script tools on the Voice page** (a new **Script tools** box under the text, with buttons that insert the directives at the cursor). Write `[pause 1s]`, `[pause 500ms]`, `[pause 2]`, `[pause]` (0.6 s), `[short pause]` (0.3 s), `[beat]` (0.4 s) or `[long pause]` (1.2 s) anywhere in a line and the clip gets real silence of that length: at most 10 seconds, a bare number is seconds, and a number over 10 is read as milliseconds. A line that is only a pause becomes a silent clip, so the gap is kept when the clips are placed one after another. Nothing is sent to a voice for a silence.
- **`[[shown|spoken]]`**: captions show the first part and the voice says the second (`[[NPX|N P X]]`, a number and the Hindi words for it, a respelled name). `[[(laughs)|]]` is shown but not spoken, and `[[|N P X]]` is spoken but not shown. The word times follow the shown words: "NPX" takes the time of "N P X", also after "Word times" has transcribed the clip.
- **Tags that are not known are not spoken.** Text in square brackets that looks like a tag (`[Applause]`, `[voice: Swara]`) is left out of the voice and the captions, and a warning with the line number appears under the text box. Text that does not look like a tag (`[1]`) is read as written.
- **Long lines are cut at sentence ends** (Script tools → **Longest piece**: Automatic, or 200 to 1,500 characters). Sentence ends are . ! ? … the Hindi danda । ॥ the Arabic ؟ ۔ and 。！？; nothing is cut after Mr., Dr., an initial (J. K.), U.S., a decimal point or a list number, or inside square brackets. A sentence that is still too long is cut after a comma, then at a space, and only last between letters, never between a letter and its vowel sign or a joiner. The pieces are spoken one after another and joined into one clip: a short gap after each (0.25 s after a sentence), the quiet ends of every piece trimmed, and a few milliseconds of fade at each join. Automatic means 800 characters for a custom server (or the server's own limit if lower), 15,000 for Edge, Azure and Windows, and no cutting for Gemini, ElevenLabs and MiniMax.
- **Spoken lines are remembered** until the editor is closed. Press Speak again after changing one line and only that line is asked of the voice (and only that one uses credits); the message after it says how many pieces were reused, and the confirmation for paid engines counts only what is new. **Forget spoken lines** clears the memory.
- **New take** on a clip made with Gemini, ElevenLabs, MiniMax or the custom server (their answers differ each time; Edge, Azure and Windows repeat exactly, so the button is not shown for them): speaks the line again with the same voice and keeps every take, with ‹ Take 2 of 3 › to step through them.
- Agent tools: `voice_speak` understands the directives (and its answer says the caption text, the pauses and any warnings); new read-only `voice_script_check` reports the directives, the warnings and how a line would be cut, without speaking anything.

### Changed

- ScriptFlow narration (Assemble) uses the same directives, and now also the Voice page's pronunciation list. Rough-cut subtitles show the text without directives.

### Fixed

- The middle column of the Voice page (text, speakers, pronunciation, speed, backup) now scrolls when its boxes are taller than the window; before, the lower ones were cut off and could not be reached.

### Checked and not checked

- Checked in the real Voice page with a stand-in Edge voice (tones with word times) and a stand-in custom server: pauses in the middle, at the start and the end, and alone; a silent clip; an unknown tag; `[[NPX|N P X]]` (the captions show NPX over the time of N, P and X, and the cue breaks at the pause); a long English line cut at sentence ends and joined (the Hindi danda cutting is checked by tests, not in the page); pressing Speak again (no new request, "3 pieces reused"); New take and the take arrows; the column scrolling.
- **Not run against a real voice.** The joins and the word times follow the stand-in voice's audio; real Edge, Gemini, ElevenLabs or custom-server audio may have different quiet ends. The pauses have no room tone, so on a very quiet recording a pause is a true silence. The memory is not saved to disk. Mapping a transcription ("Word times") onto `[[shown|spoken]]` words was checked only in code with made-up word times, not with a real Gemini or Scribe answer. The per-shot voiceover button in the Project page and video models that speak a line read the text as written: put directives in the Voice page, ScriptFlow narration or the storyboard lines recorded from the Voice page.

## [3.2.49] - 2026-11-21

### Added

- Voice: "Import script file" loads a .txt/.md script (`Name: line`) or a .fountain screenplay (dialogue only, cues become speaker names) into the text box.

### Changed

- ScriptFlow Assemble: when a clip is still too short for its narration at half speed, it now plays again (same speed, last copy cut short) until the scene is covered, instead of leaving the end without picture. The warning says how many times it plays.

### Fixed

- Nothing recorded yet.

### Removed

- Nothing recorded yet.

## [3.2.48] - 2026-11-21

Tag `v3.2.48`.

### Added

- **Character voices** (Voice page → **Character voices**; the button shows how many characters have one, for example 2/3): each character can have one locked voice, the engine, voice, speed, pitch and volume chosen on the Voice page, saved with the character in the project. **Lock** pins the Voice page's current voice, **Play test line** lets you hear it, and **Replace** and **Remove** change it. **Compare the voices** speaks one line in every locked voice, side by side (with more than one paid voice it asks first).
- **Locked voices are used.** In a script, a line that starts with a character's name (`Ravi: …`; a first name is enough when only one character has it) is spoken in that character's voice, whatever engine the page is set to, so one scene can mix Edge, Windows and ElevenLabs voices. The Speakers box shows "Character voice · …" for those speakers, and a "Use character voices" switch turns this off. Storyboard narration records a shot in the voice of the character it names (the shot's voice character); the other shots keep sharing the page's voice, and the confirmation says how many lines use character voices. A voice that is waiting for verification is skipped.
- **Make a voice from samples (ElevenLabs).** Add audio or video files, or clips from the Media Bin. Each clip is checked (1–60 seconds; silent, clipped, very quiet, noisy or mostly non-speech clips get advice, and unusable clips are marked in red and left out). The rest are tidied (offset removed, quiet ends trimmed, hot peaks lowered but never boosted), brought to the same loudness and joined into one 24 kHz file of at most 90 seconds. After you say whose voice it is, you confirm that file is sent to ElevenLabs. A voice is made in your ElevenLabs account and locked for the character, and the character's ElevenLabs voice id is set so the existing ElevenLabs voiceover buttons use it. The joined file stays in the Media Bin. If ElevenLabs asks for the voice to be verified, it is kept but not used until you verify it; if it reports a match with a protected library voice, you are told. Without an ElevenLabs key the section is greyed out with "Needs a voice model".
- **A consent question comes first.** Nothing is chosen at the start: "It is my own voice", "The person agreed to this" (their name is required), "It is an AI-made voice", or "They have not agreed, or I am not sure", which stops it. The answer, the person's name and the date are saved with the voice. Agents cannot lock or clone a voice.
- The agent tools that describe a character now say which voice it has in words ("Edge · Swara", who agreed), never a voice id.

### Changed

- A character's saved voice is checked when a project is opened, so a damaged or edited file cannot break the Voice page.
- Cloning over a character that already has a voice says so in the confirmation.

### Checked and not checked

- Checked in the real Voice page with stand-in voices and a stand-in ElevenLabs: locking, test lines, compare, the sample checks (with the browser's own decoder on WAV clips), the consent rules, the request that would go to ElevenLabs (one 24-second WAV, the key in the header), scripts and storyboard shots using three engines, a voice that needs verification, and saving and reopening a project.
- **Not yet run against the real ElevenLabs.** The request follows ElevenLabs' reference page as read on 21 November 2026, which lists no file limits and no way to delete a voice; delete a voice you no longer need in your ElevenLabs account. Reading MP3 and MP4 samples depends on the browser's decoder and was tested here only with WAV clips.

## [3.2.47] - 2026-11-21

Tag `v3.2.47`.

### Added

- **Custom voice server** (Voice page → **Custom server** tab): use VoiceStudio, voxwell, Mirli (Soundbox), LocalAI, a remote GPU computer or any server that speaks the OpenAI speech shape as a voice. Pick a preset or type the address, choose a voice (**Load voices** asks the server for its list), press **Test**, then Speak as with any engine; clips carry a "Server" tag. A **template** mode covers servers with their own route: you write the JSON body with `{{text}}`, `{{voice}}`, `{{language}}`, `{{speed}}`, `{{model}}` and `{{format}}` (empty values are left out) and say where the audio is in the answer (the answer itself, or base64 or a same-server link inside JSON). The Voice page's speed control, pronunciation list and captions work with it, and so do several-speaker scripts: with a custom server the Speakers box takes a typed voice name or id for each speaker (empty = the main voice), as it does for MiniMax.
- **Where the server is is shown and enforced.** The address is classed as on this computer, on your network, on Tailscale or outside your network. A server on your own side is free. An outside address is blocked until you tick "Allow this outside service", must use https, and is counted as paid (confirmation for several clips, and `confirm: true` for agents). The API key is stored with the address it was typed for: change the address and the key is not sent to the new server.
- **Requests go through the desktop app's main process**, with no Origin header (so servers that only allow certain web pages are not in the way; voxwell does, according to its source), no redirects followed so the key never goes elsewhere, a size limit and a time limit. Every failure says what to do: nothing listening at the address, wrong key, wrong route, unknown voice, text too long for the server, a server that answered without audio and what it said, and a server that is still loading or out of memory. In a plain browser the same calls use fetch and only reach servers that allow the page. Checked in a real Electron 41 process with the app's own preload and a stand-in server, and against the source code of VoiceStudio, voxwell and Mirli (their request and answer shapes, access rules and voice lists); **not yet run against the real servers**.
- **Voice models list** (below the server settings): 23 models with what each does (speak, clone, voice from a description, change a recording's voice, speech to text, translate, speaker labels), whether it handles Hindi, Gujarati and German, its licence with **Commercial use OK / Conditions apply / Personal use only**, and the hardware its project names. Filter by licence, task, language and "needs 4 GB or less". A **models folder** can be chosen (not used yet). **Nothing is downloaded or run, and none of the models has been tried here**; the licences are as the projects stated them on 21 November 2026, so read a model's own page before client work. The only open model on the list that clones Gujarati, OmniVoice, is marked personal use only.
- Agent tools: `voice_speak` takes engine `custom` (outside services need `confirm: true`); `voice_server_get` shows the configured server without its key; `voice_models_list` lists and filters the models. There is no tool that changes the server address: only you can say where your text is sent.

### Changed

- `voice_speak`'s speed also applies to the custom server and Azure.

## [3.2.46] - 2026-11-21

Tag `v3.2.46`.

### Added

- **Word timings for the free Edge voices.** Edge now sends the time of every spoken word with the audio, and the clip keeps them (a "word times" tag on the Voice page's clip). Checked against the live Edge service on 21 November 2026 in English, Hindi, Gujarati and German. Long text that goes to the service in several parts keeps its times in order; the offset between parts comes from the audio size (the bit rate is constant), which matched the real length of a 4½-minute test file within 0.05 s. Azure, Windows, Gemini, ElevenLabs and MiniMax do not send word times.
- **Captions from Voice clips** (Voice page: a **Captions** menu on each clip, and **All captions** above the list): save SRT, WebVTT, `@remotion/captions` JSON or the word timings as JSON. The captions show the script as written (punctuation, the Hindi danda, spellings), lined up with the voice's times, also where the voice read a word differently (a pronunciation fix, "2024"). Cues end at sentence ends, at a long silence and at a change of speaker, and long sentences are cut into similar-sized cues, after a comma where possible. With several speakers, SRT names the speaker at the start of each turn and every WebVTT cue carries a `<v Name>` tag. A clip without word times is estimated from its text and length, and the message after saving says so.
- **Word times for any clip** (the "Word times" button on a clip without them): transcribes the clip once with the transcription provider chosen in Settings (Gemini or ElevenLabs Scribe), asks first because it can use credits, and keeps the time of every word on the clip. This was only tested with fixtures, not yet with a real Gemini or Scribe transcription.
- Agent tool `voice_captions`: SRT, WebVTT, Remotion captions or word timings for a clip in the Media Bin, with the same rules (`transcribe: true` needs `confirm: true`; its word times are used for that reply only and are not saved on the clip). `voice_speak` now reports `wordTimings` when the clip has them.

### Changed

- **Assemble rough cut**: subtitles follow the narration's word times when the narration has them (an Edge voice, or a clip with word times), so each subtitle appears when its words are spoken. Narration without word times is timed by text length as before. The dry run's `subtitleTiming` says which was used.

## [3.2.45] - 2026-11-21

Tag `v3.2.45`.

### Added

- **Assemble rough cut** (ScriptFlow → 4 · Use the scenes, and the Storyboard's narrator bar): one button puts a first edit on the Timeline, after what is already there. Each scene lasts as long as its narration plus a short pause. Its clip is trimmed, or slowed down (never below half speed) when it is shorter, and a clip that still falls short is reported instead of hidden. Narration goes under each scene, subtitles are timed from the script text, an optional music bed loops quietly under the whole cut, and scenes can cross-fade. Options choose what to include. In ScriptFlow, missing or outdated narration is made first with the voice chosen on the Voice page, following its backup rule.
- Agent tool `scriptflow_assemble` (with `dryRun` to see the plan first).
- Voice page, **several speakers in one script**: lines that start with a name of 1–3 words and a colon (`Narrator: …`, `Ravi: …`, `राधा: …`) show a **Speakers** box where each speaker gets a voice from the current engine. The first speaker defaults to the main voice; the others get female and male voices of the same language in turn where the Edge list has them. Speak makes one clip per line in order, each in its speaker's voice, without reading the name aloud; a line without a name continues the previous speaker. "Read speaker names as text" (off) turns this off for scripts that just contain a colon. Voice choices are remembered per speaker name. When the free Edge voices fail, every speaker keeps a distinct voice in the backup: the same voices with Azure, different Gemini or Windows voices where available.
- Voice page, **pronunciation list**: a small "Write → Say as" table (for example "Ekadashi → Eka-dashi", "AI → A I"), applied as whole words, longest first, with optional "Match case", to what the voice reads with every engine. The text on the page and in the clip list stays as written. Kept on this computer, with JSON import and export.
- Agent tools: `voice_speak` takes `applyPronunciations` (default true); new `voice_pronunciations_get` and `voice_pronunciations_set` read and change the pronunciation list.

## [3.2.44] - 2026-11-21

Tag `v3.2.44`.

### Added

- **Bulk queue** page (Create → Bulk queue): paste or import many prompts (one per line, CSV with a `prompt` column and optional `aspect_ratio`, `duration`, `type`, `model` columns, or a ScriptFlow `.txt` / numbered / `.json` / `.csv` export) into a table. Each row has its own kind (video or image), model, aspect ratio and length, a status with the error, Retry, a result preview and "Media". Video rows go through the Custom video connection (VEO Studio or a self-hosted endpoint), Gemini Omni Flash or the Video page's fal/Higgsfield catalog models; image rows through VEO Studio images, Nano Banana 2 or Imagen 4. Runs 1–6 rows at a time with Pause, Resume and Stop, asks before a batch that can use credits, names results `001_<prompt start>.mp4`, adds them to Media and can place them on the Timeline in row order. The queue is kept when the app closes; a row that was running is queued again.
- ScriptFlow: **Send to Bulk queue** adds every written prompt as a video row with the page's clip length and aspect ratio.
- Agent tools `bulk_queue_get`, `bulk_queue_add`, `bulk_queue_update`, `bulk_queue_remove`, `bulk_queue_set`, `bulk_queue_run` (needs `confirm: true`) and `bulk_queue_control` (pause, resume, stop).
- Voice: **Azure neural voices**, the official paid API for the same Microsoft voices as the free Edge engine (same names, same sound). Needs an Azure Speech key and region, entered and tested on the Voice page and stored on this computer.
- Voice: **Windows voices**, the voices built into Windows. Free and offline, plainer; other languages need that language's Windows speech pack.
- Voice: **backup for the free Edge voices**. A status chip shows whether they work (checked once a day, every 30 minutes while they are down; click to check again). "If the free Edge voices fail" chooses Ask me (default), Use my backup automatically or Stop, and the backup engine (Azure, Windows, Gemini, ElevenLabs or MiniMax) with a backup voice per language. Azure redoes only the failed clips, because the voice is the same. Any other backup redoes the whole batch, so a narration never switches voice halfway. Storyboard recording follows the same rule, and every clip is labelled with the engine that made it.
- `STUDIO_EDGE_TTS_SIMULATE_OUTAGE=1` makes the desktop app act as if the Edge service were refusing requests, for testing the backup.

## [3.2.43] - 2026-11-21

Tag `v3.2.43`.

### Added

- **ScriptFlow** (Create → ScriptFlow): paste or import a script, split it into scenes (scene headings, paragraphs, lines or clip-sized pieces of whole sentences), and have the chosen text model write one video prompt per scene from a style template. Nine built-in templates (documentary, explainer, mystery, minimal 3D, anime, kids cartoon, mythology & devotional, history, product ad), your own templates, and import of VEO Studio's `prompt_templates.json`. "Vary wording" rewrites prompts with editable instructions. Each scene can be filmed through the VEO Studio connection (or another custom video endpoint), several at a time, then laid on the Timeline in order. Scenes can also be sent to the Storyboard with the script text as narration, handed to the Voice page, copied, or exported as .txt, numbered .txt, .csv or .json.
- **Voice** (Create → Voice): text to speech with free Microsoft Edge neural voices (318 voices in 140+ languages, including Hindi; desktop app only, no key), Gemini voices, ElevenLabs and MiniMax. Search, language and gender filters, favorites and sample playback; speed, pitch and volume for Edge voices; one clip per paragraph or line; play, download, add to Media, place every clip one after another on a voice track; record the narration of every storyboard shot in one voice and place it under the shots.
- Agent tools `scriptflow_split`, `scriptflow_templates`, `voice_list_edge_voices` and `voice_speak`.

## [3.2.42] - 2026-11-21

Tag `v3.2.42`.

### Fixed

- Script Doctor, Analyze Script and the other text steps stopped with "API Key is missing" when Gemini CLI or Claude Code was the chosen text provider and no Gemini key was set; only Codex was let through. Any chosen CLI agent is now accepted.

## [3.2.41] - 2026-11-21

Tag `v3.2.41`.

### Fixed

- A text provider that is not signed in (or not installed) was still retried five times with growing waits, so the error took about 45 seconds to appear. Errors that repeating cannot fix now stop at once.

## [3.2.40] - 2026-11-21

Tag `v3.2.40`.

### Added

- Claude Code can be chosen as the text provider (Settings, and per project) for script analysis, prompts, continuity checks and marketing text. It runs with every tool off, in an empty folder, and keeps no session.

### Fixed

- A text provider that is installed but not signed in now fails at once with the reason and how to sign in, instead of after two or three minutes. When an error appears and the page is scrolled down, the page scrolls up to show it.
- Autosave could leave a change unsaved for good: a save that came less than a minute after the last one gave up and never tried again, so an import, a batch or a set of transitions might never reach the project file. It now tries again when the minute is over.
- The Export page kept the range and file name of another project (a 25-second range from one film would cut the next one). Opening a different project resets the range, the output folder and the file name.
- Choosing "No voice" (or any voice) on the Filming page no longer leaves the "Who speaks the narration?" question to appear anyway.
- Marketing assets: Linked concepts now lists every cast member, place and prop (it stopped at the first eight), Linked shots lists every shot (it stopped at twelve), and an imported thumbnail gets the YouTube file's thumbnail prompt as its description.
- Character reference images are asked to show one character only, so bystanders no longer appear behind them and leak into shots.
- Package import no longer reports "Continuity context: Auto" as lost.

## [3.2.39] - 2026-11-21

Tag `v3.2.39`.

### Fixed

- Check sound and Export to Timeline failed on clips that had just been filmed ("could not be read" / "source file is missing or offline") until the project was reopened, because a new clip is held in memory as video data rather than as its saved file. Both now use the clip's saved file. Remove clip sound on such a clip now says to wait for the save and reopen.

## [3.2.38] - 2026-11-21

Tag `v3.2.38`.

### Fixed

- A planned transition the export cannot draw (Dip to White, Whip Pan and others) no longer stops the whole export with "Export preflight failed". It is exported as a Cross Fade of the same length, and the Export page lists it as a note instead of a failure.

## [3.2.37] - 2026-11-21

Tag `v3.2.37`.

### Changed

- Place text cards now asks before drawing a card on a shot whose picture or clip was made from the prompt as written, because the title may already be in the picture and would show twice. You can skip those shots or draw all cards.

## [3.2.36] - 2026-11-21

Tag `v3.2.36`.

### Added

- The finished (FFmpeg) export now draws text clips (titles and chapter cards) for the time they sit on the Timeline, and renders Cross Fade and Fade to Black transitions without changing the length of the film or moving the sound. Before, the export stopped with "text overlays / transitions are not supported".

### Changed

- The Export check no longer warns about text clips, Cross Fade or Fade to Black; other transition kinds are still named in the warning.

## [3.2.35] - 2026-11-21

Tag `v3.2.35`.

### Fixed

- After a project was saved and reopened, Apply planned transitions, Place text cards and Place voiceovers found no clips on the Timeline, because the Timeline keeps its clips under copied file names. Clips are now also matched by the name of their media item.
- Removing a clip's sound now clears its "sound" flags in the checks list.

## [3.2.34] - 2026-11-21

Tag `v3.2.34`.

### Added

- Script, Import, "Script package folder…": reads a folder of brief, research, bible, script and shots files (and the Extras YouTube sheet), shows what it will import, replace and skip, then imports it into the open project.
- Remove clip sound (all clips) on the Filming page, and a per-clip button in the Review grid. Build soundtrack and Record narrator now warn when clips still carry the video model's own speech, ambience or music, so a soundtrack or recorded voice does not double up with it.

### Fixed

- The Review grid header lists no longer stretch the full width.

## [3.2.33] - 2026-11-21

Tag `v3.2.33`.

### Fixed

- Gemini CLI no longer leaves the Assistant on "Starting…" for ever when it has no saved sign-in: after 20 seconds it says how to sign in. Stopping it now also stops the second process the CLI starts on Windows.

## [3.2.32] - 2026-11-20

Tag `v3.2.32`.

### Fixed

- The Review grid and the Price per item box now open (they used the wrong overlay layout and never showed).
- Settings no longer shows "adapter missing" on an agent that is not installed (seen on the Gemini CLI row).
- Chapter lines built for the description no longer repeat "Chapter 1:" in front of each title.
- The list of flagged shots scrolls instead of pushing the page down.

## [3.2.31] - 2026-11-20

Tag `v3.2.31`.

### Added

- Gemini CLI as a local agent in the Assistant and Settings, and as a text-only pipeline provider. It runs the official CLI (`gemini --acp`, or headless and read-only for text) and never reads its login.
- A "Narrator voice" choice in the New project dialog (ask when the first clip is made, record once and film silent, or the video model speaks), and a Record narrator panel on the Filming page: one provider and voice for every line, then voiceovers placed on the Timeline.
- Music cue, sound-effect and planned-transition fields on each shot, read from the shots file, with Build soundtrack and Apply planned transitions on the Filming page.
- Title and chapter cards drawn by the app: the image shows only the background and the exact words are placed as a text clip for the whole shot.
- Before a batch: the time, disk and (with a price set) cost it needs, a free-disk warning, and the computer kept awake while it runs.
- A review grid with a thumbnail per shot, batch progress and a frame-versus-clip compare; Check sound and Check frames flags on shots; Remove sound from a clip; a Limit peaks export option.
- Publish details on the Marketing page, imported from the YouTube metadata sheet, with chapter times rebuilt from the scenes.
- The Moodboard notes in a bible are imported as sticky notes, and its palette, lighting and composition notes feed the look.
- A "Concept or idea" lore type and documentary options for genre, tone, era and technology, plus a Real-World Documentary template.

### Changed

- A project is saved right after each reference, frame or video render instead of waiting for autosave.
- The universe rules, technology level and short genre, tone and era labels reach image prompts; a Seeker-style character with a base age now says its age in the image prompt.
- Every narrated clip carries one fixed voice profile for the narrator.
- The import reports fields it has no place for and shows what it will overwrite, before and after.

### Fixed

- Bible values written over several lines were cut to their first line on import.
- A false "The shots file says 1 shots" warning on import.
- Banner cards no longer get extra text of the model's own, and a prop named in a title card's text is no longer pulled into it.
- The Scene Wall note, the stale "rendering" list on a cancelled job and the `project_open` connection-reset message are corrected.

## [3.2.30] - 2026-11-20

Tag `v3.2.30`.

### Fixed

- A reference or shot prompt written as one comma list that ends in "no people, no text" (or "no label") was sent to the image model entirely as an "Avoid:" list, so the model drew the opposite of the description (a study came out as a jungle). Only the "no …" parts are now avoided; the rest is the description. Checked by unit tests (the herb-garden prompt from the Ayurveda script and a mid-sentence "no label"); the generated images were not re-run yet.

## [3.2.29] - 2026-11-20

Tag `v3.2.29`.

### Fixed

- A narrator spoken by the video model could come out as a man in one clip and a woman in the next, because the prompt never said who was speaking. A character now has a "Voice when the video model speaks" choice: man, woman, boy or girl. When it is not chosen it is read from the voice notes and the description, which matters most for a narrator with no image. Every clip's prompt names that voice in the same words and tells the model it is one fixed speaker, and the card says when nothing is set. Clips are still generated one at a time, so the voice can still differ slightly; a recorded voiceover is the way to get exactly the same voice.

## [3.2.28] - 2026-11-20

Tag `v3.2.28`.

### Added

- **Voice source.** The Filming page has a "Voice" choice for the project, and each shot can set its own under its voiceover text: Automatic (as before), Video model speaks, Recorded voiceover, or No voice. With "Recorded voiceover" and "No voice", a model that makes its own sound is told not to add speech.
- **More video models speak the shot's line.** Besides VEO Studio and Veo, the line is now sent to Kling v3 and O3 and LTX 2.3 Pro when their audio switch is on, to Seedance 2.0 and 2.5 (image and text), Grok Imagine, Gemini Omni, and catalogue models that have an audio switch. Models that take a recorded voiceover as input are unchanged.
- **Failed items are marked on their cards.** After a batch, each shot tile that failed shows a "Failed" chip with the reason, and each Concept reference that failed shows the reason on its card.
- **Run autonomous from New project.** The New project dialog has a "Run autonomous" box: tick it and the new project goes straight into the autonomous list, asks for its script folder, and runs. A project added while a run is going joins the end of the list.
- **Autonomous list.** Projects in an autonomous run appear in their own table above the projects table, with No., Status (Waiting, Running, Done, Needs you), Details, and Retry, Change script folder and Open. The projects table has its No. column back.
- **Brand kit clips in the player.** When the project's kit has an opening or closing clip, the player shows a button for each. Pressing one plays the clip over the frame, fitted the way the export fits it.

### Changed

- While an autonomous run is working, the Generate, Regenerate and Retry-failed buttons on the Concept, Storyboard and Filming pages are locked (with a note saying why), so a stray click cannot start a second paid batch. A paused or finished run gives them back.
- A failed item that now has a result, made by hand or by a later run, drops off the "N failed" list and "Retry N failed". A paused "Generate remaining" or "Retry failed" batch whose items all have a result closes itself with a notice, and the page shows "N of N done" instead of "Paused".
- The setup checklist says how many listed references still have no image, and starting a Storyboard batch while references have no image asks first and names them.

### Fixed

- Nothing recorded yet.

### Removed

- Nothing recorded yet.

Checked by unit tests (queue, lock, failed list and settled-batch logic) and a type check. The lock, the autonomous list and the self-closing paused banner were not watched in the running app.

## [3.2.27] - 2026-11-19

Tag `v3.2.27`.

### Added

- **Brand Kit.** A new Brand Kit page (left sidebar) holds one kit per channel: up to four logos, one per corner, each with its own size, margin and opacity. Kits are saved for the whole app and their files are copied into the app's data folder, so they keep working after the originals are moved.
- **Concept → Brand Kit.** A project chooses which kit it uses, or none. New projects start with no kit. The tab shows the logos on a frame from the project.
- **Logos in the player and in the export.** The editor's player shows the project's kit over the video. On export the logos are burned in at the same place; the Export page has a "Brand kit logos" switch to leave them off for one export. The margin is set for a 1080-pixel-high frame and scales with the export size.
- **Opening and closing clips.** A brand kit can hold an opening and a closing video. On export the opening clip is joined before the film and the closing clip after it, each with its own sound. A clip with a different shape is fitted inside the frame with black bars, and the corner logos do not show over these clips. The Export page switch now reads "Brand kit: logos, opening and closing clips".

### Changed

- Concept: the "Branding" tab is now "Products". It holds real products that appear inside the shots; the channel logos stamped over the finished video are in the new Brand Kit tab.

## [3.2.26] - 2026-11-19

Tag `v3.2.26`.

### Fixed

- **No error toast for a missing last project.** After an unclean exit the editor tries to reopen the last project. If that folder has been moved or deleted it now says so once and forgets it, instead of showing a raw "Project load failed … ENOENT" error on every start. The "Recovered … after an unclean shutdown" notice appears only when the project really reopened. Not tested in the desktop app.
- **Composite node graph and other recessed panels in the light theme.** They were a flat mid-grey (a translucent black fill over a light panel) and now use the theme's inset colour. Small labels on dark overlays (for example the Media Bin) keep white text. Checked on the Composite graph in a dev build; the other recessed panels were not all looked at.

## [3.2.25] - 2026-11-19

Tag `v3.2.25`.

### Fixed

- **Empty-state text on the Edit monitors in the light theme.** "No source loaded" and "Your sequence is empty" were dark grey on the black monitor screen and could not be read. Text and hover washes inside the always-dark viewers (Edit monitors, Color, Composite, Export, Trim and Upscale viewers, scopes and previews) now use light colours in the light theme. Checked on the Edit monitor in a dev build; the other viewers were not looked at.

## [3.2.24] - 2026-11-19

Tag `v3.2.24`.

### Added

- **Start in, when you create a project.** The New project dialog on the Projects page has a Start in choice: Project Space, Microdrama or Nodes. Microdrama also sets the project's production format to Microdrama.

### Changed

- **One colour scheme for dark and light.** Both themes now share one palette with a single indigo accent and a cool neutral light background. Components use theme colours instead of fixed greys, so switching theme no longer leaves dark panels in a light page or white text on a pale background. The Edit, Composite, Color, Sound, Import, Export, Photo, Upscale, Trim and Scene Map workspaces follow the theme too; their video viewers, scopes and thumbnails stay dark so footage is judged on black. Selected tabs and filled buttons use the same indigo fill with white text everywhere. About 100 old light-theme override rules were removed. Checked by measuring text contrast in every sidebar view in both themes and by looking at the main views; screens that need real project data (Storyboard, Filming and Review with generated shots, the Character Sheet) have not been checked.
- **Microdrama labels in plain English.** The screenplay tab and checklist no longer use the Chinese term 爆点; they say "Hook Formula" and "Peak-Moment Pacing Checklist".

### Fixed

- **Node Space minimap** follows the theme instead of showing a white box.

## [3.2.23] - 2026-11-19

Tag `v3.2.23`.

### Added

- **Run autonomous on the Projects page.** Every project row has a checkbox (and a select-all box). Select projects and click Run autonomous: each project, one after another, imports its script folder (the folder is asked for once and remembered), makes the reference images, storyboard frames and videos, and saves the results and a `run_report.md` in an `Output` folder next to the script folder. A project that still fails after two retries is marked Needs you with the reason (Retry and Change script folder links) and the next project starts. A credit or API-key error pauses the whole queue. Pause, Resume and Stop sit above the table. Checked in a dev build with no provider keys: the checkboxes, import, the Needs you path, the pause on a missing key, Resume and Stop. Generation and the Output folder have not been checked with real provider keys.

## [3.2.22] - 2026-11-19

Tag `v3.2.22`.

### Added

- **Batches say what failed and why.** A "3 failed" button beside the batch controls lists each failed item with the reason the provider gave. The notice shown when a batch pauses itself now names the items that failed and the last reason. Before, only the count was shown.

## [3.2.21] - 2026-11-19

Tag `v3.2.21`.

### Added

- **Concept: what goes where.** Characters, Environments, Props and Branding each have a line under the heading that says what the area is for. "What goes here?" opens what to add, how the editor uses it in the frames, and when to leave the area empty (for example, Branding is only for real products and logos).

## [3.2.20] - 2026-11-19

Tag `v3.2.20`.

### Added

- **Agents can switch the Scene Wall.** New tool `project_set_scene_wall` turns the wall on or off, the same as the switch in the Storyboard step. Turning it on keeps chapters that were already imported. `project_get_overview` now reports `sceneWall` (on or off, scene count, chapter count), and `project_import_package` says when chapters are being imported while the wall is off.
- A second editor started for testing can keep its own connection file (`STUDIO_CONNECT_FILE`), so it no longer replaces the file that open Claude or Codex sessions read.

## [3.2.19] - 2026-11-19

Tag `v3.2.19`.

### Changed

- Connecting Claude Code, Claude Desktop or Codex now registers the tool bridge with the Node installed on the computer when there is one. Updating or reinstalling the editor then no longer cuts off sessions that are open. Without Node the editor still runs the bridge itself. Press Disconnect and Connect once to rewrite an existing entry.
- The repository has a `.mcp.json`, so a Claude Code session opened in the source folder gets the editor's tools. `docs/agent-connect.md` has step-by-step setup and a table for what to do when a session loses the tools.

## [3.2.18] - 2026-11-19

Tag `v3.2.18`.

### Fixed

- Settings → Local agents: when the text provider is Codex and Codex is not signed in, the page now says so and that text steps will fail. Codex shows "not signed in" instead of "sign-in unknown".
- Settings → Local agents: the button read "Sign in in Terminal" even when a login was found. It now says "Sign in", or "Sign in again" when a login exists.

## [3.2.17] - 2026-11-19

Tag `v3.2.17`.

### Added

- **Batch controls on Concept, Storyboard and Filming.** The single "Generate All" / "Film All Remaining" button is now a row of controls. Start runs the remaining items, every item from the first, or from an item you pick. Pause finishes the item being made and then waits; Resume carries on. Stop ends the batch and keeps what is done. Regenerate redoes all items or the ones you tick, and the current result stays in the version list.
- **Batch progress.** While a batch runs the page shows how many are done, which item is being made, how many failed and the time left. "Retry failed" runs only the items that failed.
- **A batch pauses by itself after three failures in a row**, with the reason, so a provider that is down does not burn through the whole list.
- **Resume after restart.** If the editor is closed or crashes during a batch, the page offers to continue it when the project is reopened. Results that were not saved before the close are made again.

### Changed

- Filming a batch no longer covers the page with a "Production in progress" overlay, so the rest of the page stays usable while it runs. A batch of 20 or more items, or one that redoes finished items, asks for confirmation first and says how many items spend credits.

## [3.2.16] - 2026-11-19

Tag `v3.2.16`.

### Added

- **Analysis without a Gemini key.** Quick Scan and Audience Fit can run on a local model (Ollama, LM Studio) as well as Gemini. The page shows which provider and model each pass will use. Deep Analysis and the Audio Pass still need Gemini, because they send video or audio, and the page says so.
- **Analysis: partial results.** When a model leaves parts of the result out, the page shows what did come back and lists what is missing, instead of failing the whole scan.
- **Welcome screen: "Already on this computer".** The Connect step now looks for ComfyUI, Draw Things, Ollama, LM Studio, VEO Studio and signed-in Claude Code or Codex, and lists what is ready. If you add no key, the editor starts with what it found (for example a local text model and the Local AI image and video models). The last step links to the Claude & Codex setup in Settings.
- **Text questions inside the app.** Renaming a conversation, naming a saved Edit layout and choosing a solid colour now ask in the editor's own box instead of a system prompt.

### Changed

- All remaining system dialogs are replaced by in-app notices and questions (Avatar, AI Assistant, World, Microdrama, Inspector, Looks, Project Hub, Local AI, Fusion, Scene Wall, Moodboard, Grading, Pricing, Analysis). No page opens a system dialog any more, so agent tool calls no longer freeze on one.
- Analysis: a pass that cannot run is disabled with the reason shown, and nothing is uploaded or sent. Before, Deep Analysis uploaded the video first and failed afterwards. Errors appear on the page instead of in a dialog.
- Analysis: "Auto Upgrade to Deep" is skipped when Deep Analysis is not available, and a failed upgrade no longer replaces the Quick Scan result with an error.
- `analysis_get` returns `routes`: for each pass, whether it can run, the provider and model it will use, and the reason when it cannot. A local Quick Scan result lists anything the model left out in `missingFields`.
- Welcome screen: after setup with a working local setup and no key, Settings no longer opens by itself. The text says "this computer" instead of "this Mac", and Draw Things is only listed on a Mac.
- `getStudioAgentStatus`: a pending text question is marked `expectsText` in `pendingConfirmations`.

### Fixed

- When Codex is the text provider but is not signed in, Storyboard and other text steps now say "Sign in to Codex first" instead of showing the CLI's raw log with the request text in it. A network failure is named as one too.
- Videos filmed with VEO Studio or Veo had ambience and music but no voice, because the shot's voiceover line was never sent to the model. The line is now added to the prompt as an off-screen narrator (or as the named character's line), with the voice notes from the character sheet. A shot that already has a recorded voiceover is left as it was, and the saved motion prompt is not changed.
- With VEO Studio connected, choosing a local text model or adding a voice key made new projects default to Gemini for images and video again. VEO Studio now stays the default until an image or video provider key is added.

## [3.2.15] - 2026-11-19

Tag `v3.2.15`.

### Added

- Looks you add to your Library in the app become built-in looks in the next build. The app now also keeps the Library in a file (`look-library.json` in its data folder), and `npm run bake-looks` copies every look that is not built in yet, with its thumbnail and "never show" list, into the app's source. A baked look replaces its "Yours" tile, so it is shown once.
- **Notices and questions inside the app.** Messages that used to open a system dialog (save and load errors, "select a clip first", cost warnings, "replace the timeline?") now appear in the editor itself: notices in the bottom-right corner, questions in a small centred box. Enter confirms, Escape cancels. This covers the main window's own messages; other pages still use system dialogs for now.
- **A clear message after an unclean shutdown.** When the editor reopens a project after it did not close normally, a notice now names the project, its last save time and its folder, with **Keep this project** and **Open a different project**. It stays until answered.
- **Plugins: Add to Color.** Each .cube LUT in an installed pack has an **Add to Color** button, shows **In Color** once added, and can be removed again. Packs with more than 24 LUTs can now have the rest added one at a time.

### Changed

- Plugins: DCTL and OpenFX files are labelled as files for DaVinci Resolve or another host, with a note that this editor does not run them. The link reads "Save for DaVinci Resolve" instead of "Open".
- Agent tool calls keep answering while one of the new in-app questions is open. `getStudioAgentStatus` lists any question that is waiting for the user under `pendingConfirmations`.
- World → Look: the tick in the look editor now reads "Add to my Library: kept on this computer and available in every project".

### Fixed

- **The editor ran out of memory while generating storyboard frames** ("The editor stopped responding and had to recover. Reason: oom"). Every new frame stays in the app as embedded image data until the project is reloaded, and two things copied all of those frames again and again: the live-collaboration sync, which ran even with no collaboration server set up and rebuilt a text copy of every shot on each change, and the autosave, which decoded and re-sent every new frame on each save. Measured with 60 new frames of 0.8 MB each: the editor's script memory went from 16 MB to 1.5 GB, and to 2.7 GB after the next autosave; it now goes to 65 MB and the autosave adds nothing. The collaboration sync is now off unless a server is configured, and a save writes each new frame, reference angle, outfit image and context copy once.

## [3.2.14] - 2026-11-19

Tag `v3.2.14`.

### Added

- **Clean up missing projects** in the AI Assistant's chat list. One click finds the projects whose chats can no longer be opened (never saved to a folder, or the folder no longer holds a project), lists them with their chat counts, and deletes those chats after confirmation. A folder that cannot be checked is treated as still there. The open project is never included.
- **Cinematic Botanical Documentary** is a new built-in look and visual style (nature-documentary photography, warm golden light, greens, turmeric gold, clay and cream).
- AI Assistant: documents can be attached to a message, not only images. PDF, Word, Markdown, text, CSV, Excel, JSON and subtitle files are read as text and sent with the message to every provider (Claude Code, Codex, Gemini, local models). Up to five files per message; each shows as a chip that can be removed, and stays listed under the sent message. A very long file is cut to its first part, and the chat says so.
- Concept → Characters: **Generate All Characters**, **Generate All Outfits** and **Generate All Ages** buttons on the Base Ref, Outfits and Ages tabs, beside the existing Generate All Angles. Each one only fills what is missing (characters without a base image, characters without outfits, ages without an image) and shows that count; voice-only characters are skipped.

### Changed

- World → Look: looks you add to the Library now appear as tiles in the Library itself, marked "Yours", in every project on the device. Clicking one copies it into the project and selects it; the × on the tile removes it from the Library. The tick in the look editor is now called "Add to the Library on this device" (it was "Keep in My looks"), and the separate "My looks" side panel is gone.

### Fixed

- AI Assistant inside a project and in the light theme: your own message, the active Chat / Search / Deep Think chip and the Send button had dark text on the blue background and could not be read. They are white on blue again.
- Project pages in the light theme: active tabs such as Characters and Base Ref, and buttons such as Generate All Angles, had dark text on the blue background. Text on a solid accent fill is white again.

## [3.2.13] - 2026-11-18

Tag `v3.2.13`.

### Added

- World → Lore: each term can have a type, details, an on-screen look and an example line. A "What to add" guide lists what a complete entry answers for each of nine types, with a filled example that can be added and edited. A collapsed term shows what it is still missing.
- World → Lore: "Suggest from script" asks the selected text model for terms the script uses but the world does not explain, and shows them as a tick list. Nothing is added until confirmed. Not yet run against a live text model.
- World → Look: looks can be created in the project with a name, style text, a "never show" list and an optional thumbnail. They sit beside the library looks, count toward the same limit of four, and their text and avoid list are added to image prompts. "Keep in My looks" saves a look on the device for reuse in other projects.
- Settings → Claude & Codex: a copyable server entry for any MCP client (it holds no token), the bridge script and connection file paths with Copy and Show in folder, and a Test connection button that says whether the connection file, the server or the token is at fault.
- New projects can choose where to start: Project, Microdrama or Nodes.
- `project_update_world` accepts `category`, `details`, `visualCue` and `usage` on lore entries, and `customLooks`, which can be selected by label in `lookStyleIds`.

### Changed

- Microdrama labels are in English ("Hook Formula").
- Settings → Claude & Codex says "this computer" instead of "this Mac" and shows where each client's registration is stored.

### Fixed

- Connecting Claude Desktop on Windows or Linux wrote the server entry to the macOS config location, which Claude Desktop never reads there. The path now follows the platform, including the package folder used by the Windows Store install. A connection made with an earlier build shows as not connected until Connect is pressed again. Not yet confirmed with Claude Desktop itself.

## [3.2.12] - 2026-11-18

Tag `v3.2.12`.

### Fixed

- A Shots file line `cameraMovementPreset: none` is imported as the No Movement preset. Before, "none" was read as an empty field and the shot was left with no movement set; the editor showed the same thing, but the stored value did not match the file.

## [3.2.11] - 2026-11-18

Tag `v3.2.11`.

### Changed

- When an installed agent is too old for the chosen model, the assistant adds "pick another model in the Model dropdown" to the agent's own update instructions.

### Fixed

- A minimized editor did not answer tool calls from Claude Code, Codex or scripts: every call waited until the window was restored. The main process sent each call to "a visible window", a minimized editor is not visible, and the call then went to a hidden helper window that never answers. Calls now go to the window that registered the tools. Reproduced on the installed 3.2.10 build (20-second timeouts while minimized, about 100 ms when restored). The 8bef699 change that turned off background throttling did not fix this case.
- An agent error was shown twice in the assistant, once from the turn event and once from the failed request. It is shown once.

## [3.2.10] - 2026-11-18

Tag `v3.2.10`.

### Changed

- Removed the explicit Windows taskbar details added in 3.2.9 (app id, icon file beside the app). They did not fix the blank taskbar button; refreshing the Windows icon cache did.

### Fixed

- When **Delete files too** is refused, the reason is shown on its own, without "Error invoking remote method 'project:trashFolder': Error:" in front of it.

## [3.2.9] - 2026-11-18

Tag `v3.2.9`.

### Added

- **Delete files too** now refuses a project whose folder is a whole drive, or contains the editor itself, the editor's data folder or your user folder, and says to use **Remove from list** instead. A project can be given a broad folder by mistake, and deleting its files would have taken everything else in that folder with it.

### Fixed

- The Windows taskbar button showed a blank page instead of the app's logo. The cause was outside the app: Windows had a stale icon cached for the installed exe's path (the window's own icon was correct, and the same build run from another folder showed the logo). Refreshing the Windows icon cache with `ie4uinit.exe -show` and restarting the editor fixed it on the affected machine. This build also set explicit taskbar details for the window; that did not change the button and is removed again in the next build.

## [3.2.8] - 2026-11-18

Tag `v3.2.8`.

### Added

- Chats can be deleted. On the AI Assistant page each chat in the list has a delete button, and each project heading has one that deletes all of that project's chats; the row of actions above a conversation has **Delete** next to Archive. Deleting asks first and cannot be undone. Only chats are removed, never a project or its files.
- Deleting a project now asks what to remove: **Remove from list** takes it off the Projects list and Dashboard and leaves the folder on disk; **Delete files too** also moves the folder to the app's DeletedProjects recovery folder, as before.

### Changed

- The open project can be deleted from the Projects page. It is closed first, so nothing is saved back into a folder that is being removed. Before, its delete button was disabled.
- On Windows the window uses the multi-size `.ico` for its taskbar button instead of a 1024-pixel PNG.
- Claude Code and Codex are counted as providers on the Dashboard ("Providers connected" and the Provider health list) and in Settings ("N of M connected"). An agent counts when it is installed and its sign-in is found; one whose sign-in cannot be detected is listed but not counted.
- The assistant's Provider dropdown is grouped. **Local — on this computer** holds Claude Code, Codex and the Ollama / LM Studio model (previously labelled "Local model"); **Cloud API** holds Gemini. Claude Code and Codex now count as local providers.

### Fixed

- When Claude Code or Codex is not signed in, the assistant now says so and gives the command to run (for Codex, `codex login`), instead of "Error invoking remote method 'localAgents:prompt': Error: Authentication required".

## [3.2.7] - 2026-11-18

Tag `v3.2.7`.

### Fixed

- The assistant's Provider dropdown listed Gemini as available whenever any provider key was saved. It now needs a Gemini key (or the AI Studio host); without one Gemini shows as "not set up", and a new conversation starts on a provider that can run.

## [3.2.6] - 2026-11-18

Tag `v3.2.6`.

Checked in the installed build by driving the app: the chat move after choosing a folder, the folder shown under same-named projects, and the chat list width. Not checked: the message for a chat whose project folder is gone.

### Changed

- In the Assistant's chat list, projects that share a name show their folder underneath so they can be told apart.
- Clicking a chat whose project folder no longer exists now says so, instead of showing a raw load error.

### Fixed

- Chats started before a project has a folder now really move to the project when a folder is chosen or the project is saved while the assistant is open. In 3.2.5 the open assistant panel wrote its own older copy back and left the chats behind under the unsaved entry. Found by driving the installed 3.2.5 build.
- The chat list on the Assistant page keeps its width when a project has a long name; before, it grew and pushed the Provider and Model dropdowns onto two lines.

## [3.2.5] - 2026-11-18

Tag `v3.2.5`.

Checked in the installed build by driving the app: a message sent through Claude Code on a chosen model and answered; the Model list replaced by the models the Claude login offers; the provider list; the AI Chat entry in a project; switching to another project from the chat list. Not checked: Codex, Gemini and a local model as providers. One defect found in this build is fixed in 3.2.6 (chats left behind when a folder is chosen).

### Added

- The AI Assistant has a **Provider** dropdown and a **Model** dropdown in place of the row of agent buttons. Providers: Gemini, Local model (Ollama, LM Studio or an OpenAI-compatible server), Claude Code and Codex; ones that are not set up are listed as such and cannot be picked. Each conversation remembers its own provider and model, and a new conversation starts with the last choice made. Gemini offers Default, 3.1 Pro and 3.1 Flash. Claude Code and Codex start with a short built-in list and switch to the models your login actually offers once the agent has started; asking for a model the login lacks fails with the agent's list in the message.
- An optional **AI Chat** entry above "1 Script" in a project's step list. It opens that project's conversations in the main area in place of the current step; opening any step closes it, and Script stays step 1 of 7. While the assistant popup is open, the embedded chat steps aside.
- The AI Assistant page has a sidebar that lists conversations grouped by project, the open project first, with search across all projects and a New chat button. Clicking a chat from another project asks first, then saves the current project and opens that one with the chat selected. Chats of a project that was never saved are listed but cannot be opened.

### Changed

- On the AI Assistant page the conversation search box and dropdown moved into the new sidebar. The popup and the project's AI Chat keep them.
- Chats started before a project has a folder now move to the project as soon as a folder is chosen, not only on the first save.

### Fixed

- A conversation that has never had a provider picked now really starts on one that can run. The 3.2.4 change meant to do this had no effect, because every conversation was created already marked as Gemini.

## [3.2.4] - 2026-11-18

Tag `v3.2.4`.

### Changed

- A new AI Assistant conversation starts on a backend that can run: Gemini when it has a key, otherwise an installed local agent (Claude Code, Codex), signed-in ones first. Before, it always started on Gemini and the first message failed with "API Key is missing" when no key was set.
- After choosing a new project folder the header shows "Not saved yet" until the first save or auto-save writes `project.json`. Before, it showed "Saved" straight away.

### Fixed

- Chapters written as reels by a package import or `project_upsert_reels` are kept when the Scene Wall is switched on or the project is reopened. Before, a wall with reels but no scenes was replaced with default "Reel 1, SC001–020" blocks.
- A local agent's permission prompt is no longer lost when the AI Assistant is switched between the popup and the full view; the newly shown panel puts the waiting prompt back. The prompt also clears when its turn ends.

## [3.2.3] - 2026-11-18

Tag `v3.2.3`.

### Added

- `project_list_presets`, a tool for external agents that returns the id and display name of every camera, lens, camera-movement, shot-type and lighting preset. The same tables are now in [PRODUCTION_BIBLE_FORMAT.md](docs/PRODUCTION_BIBLE_FORMAT.md) §16.

### Changed

- `project_upsert_reference` now advertises the fields it already accepted: the character sheet fields, `consistencyLocks`, `propStatePrompt`, branding notes, `environmentTimeOfDay`, coverage zones and the ElevenLabs voice fields.
- `project_list_shots` now returns `cameraPitch` and `sceneShotNumber`, and `cameraYaw` even when it is 0.
- The format document no longer contradicts itself about remaining tool gaps, and its examples use real preset ids.

### Fixed

- Camera, lens and camera-movement presets written by their displayed name ("Dolly In", "ARRI Alexa 35", "24mm Wide") are now stored as the preset id, in both `project_upsert_shots` and the package import. Before, the name was stored as written and the editor showed "No Movement" or "Auto".
- A preset value that matches nothing is still kept, but is now reported: in the import preview's warnings and in the result of `project_upsert_shots`, with the shots that use it and the ids that would work.
- On Windows the Project menu now says "Show in File Explorer" and "Ctrl+S" instead of "Reveal in Finder" and "⌘S".

## [3.2.2] - 2026-11-18

Tag `v3.2.2`.

### Added

- External agents (Claude Code, Codex) can import a written project package — Brief, Research, Production Bible, Script and Shots files — with the new `project_import_package` tool, from a folder path, file paths or inline file contents. It previews by default and writes only with `apply: true`; existing references are matched by name and shots by number, so generated images survive a re-import. Reading from a path needs the desktop app. Covered by automated tests; the preview was run against the installed 3.2.2 build from a folder path and with inline files, and writing with `apply: true` was not. Format: [PRODUCTION_BIBLE_FORMAT.md](docs/PRODUCTION_BIBLE_FORMAT.md).

### Fixed

- The in-app AI Assistant can now choose the Explainer, Documentary treatment, Audiobook, Series pilot and Social short script types when it writes a script; its tool previously offered only the original seven.

## [3.2.1] - 2026-11-18

Tag `v3.2.1` (commit `d291647`). Everything between the 3.2.0 release of 2026-10-28 and this build. The entries were written while the work was done, up to 2026-11-12; entries marked *(from commit history)* were added afterwards from the commit log and were not re-tested for this changelog.

### Highlights

- Added a read-only P1-03 Light/Dark audit that captures identical default states for every workspace exposed to the current Pro-mode session, records unavailable pages explicitly, and avoids project/provider mutations.
- Migrated Microdrama's Light mode from a forced dark palette to shared semantic surfaces, text and borders while preserving its original Dark mode, workflow accents, tabs and actions.
- Updated the shared right-side AI Assistant drawer to follow Light and Dark semantic surfaces and reserved header space so Close no longer covers Clear Chat.
- Completed the paired Light/Dark design system across every artist workspace and the director-only Review page, preserving purposeful dark viewers while making surrounding chrome, controls, borders and status text readable in either mode.
- Added repeatable desktop, compact-window, 150%-zoom and Light/Dark feature-parity checks so theme changes cannot silently hide controls or reintroduce clipped and low-contrast UI.
- Completed the English-first Studio migration across all 28 live workspaces and Electron-originated messages, including hidden menus, dialogs, populated states and failure feedback. Light/Dark audits report zero likely German/French UI strings with unchanged feature parity; see the [P1-04 final evidence](future-improve/p1-04-english-studio-language.md).
- Completed responsive viewport, scrolling and panel fit across all 28 live workspaces. Desktop, minimum-window and 150%-effective Light/Dark audits now keep headers, controls, panels and actions reachable without removing features; see the [P1-05 final evidence](future-improve/p1-05-responsive-layout.md).
- Added AI Assistant as a full left-navigation workspace immediately before Review while retaining the right quick popup. Both views share conversation history, drafts, settings, tools and project context, with direct switching, readable compact layouts and accessible popup focus behavior; see the [P1-06 final evidence](future-improve/p1-06-assistant-surfaces.md).
- Added project-specific, persistent Assistant conversations with new, rename, search, archive and export controls. Each thread retains its own draft, provider/mode, attachment and scroll state; first save and Save As preserve the correct histories, legacy shared chat remains explicitly recoverable, and local-agent tools remain bound to their originating project/thread; see the [P1-07 final evidence](future-improve/p1-07-project-specific-assistant-conversations.md).
- Completed Studio Agent handoff and recovery in both Assistant views. Mode, approval scope, active step and origin stay visible; manual takeover, yield, resume, stop/cancel and retry are explicit; pending approvals survive restart without auto-approval, while interrupted work fails safely and recoverably. See the [P1-08 final evidence](future-improve/p1-08-studio-agent-handoff-and-recovery.md).
- Added a shared task-level model capability and availability record across Settings, direct generation pages, Project Hub, Auto routing, Nodes and Assistant tools. Existing IDs remain compatible, unverified provider output and setup requirements are visible, task-incompatible Auto choices are excluded, and the Video selector now exposes its full registered catalog. See the [P1-09 final evidence](future-improve/p1-09-shared-model-capability-record.md).
- Added a shared production text-provider system with explicit Gemini API, local/OpenAI-compatible and signed-in Codex CLI routes. Global defaults and project overrides show provider, model and connection type without changing image/video providers or silently switching billing routes. Director output and imported plans are schema-validated and previewed before applying, stable shot/media data is preserved, and existing clips can be attached without marking unrelated shots complete. See the [P1-10 final evidence](future-improve/p1-10-shared-text-provider.md).
- Added a truthful provider-output release gate across the advertised model catalog. Settings now distinguishes historical live-output evidence, fixture testing, integrated-but-unverified routes, missing provider/local setup, and unsupported routes; adding a key never upgrades verification. Unconfigured ElevenLabs, fal.ai 3D, and World Labs requests stop before billable submission without silently changing providers. See the [P1-11 evidence](future-improve/p1-11-provider-output-verification.md).
- Corrected Scene Wall synchronization so screenplay boundaries create stable scenes independently of storyboard shot count. Duplicate and Unicode headings, uneven scenes, custom/AI parked cards, user edits, links and reels now survive synchronization and save/reopen; native drag, explicit reel selection, keyboard ordering, filters and truthful conflict status pass in packaged Light/Dark desktop and compact layouts. See the [P1-12 evidence](future-improve/p1-12-scene-wall-sync-and-grouping.md).
- Corrected Storyboard PDF pagination with explicit A4-landscape overview, shot and labeled continuation pages. Selected-shot order, complete metadata/prompts, frame aspect ratios, Unicode and missing-frame states are preserved; every page is numbered and owned by one shot. The recorded 12-shot export is now 14 intentional pages instead of 26 sparse spill pages. See the [P1-13 evidence](future-improve/p1-13-storyboard-pdf-pagination.md).
- Completed the Video generation workspace across all 43 existing routes. A visible request summary now reports the submitted duration, format, resolution, frame rate, audio and references; source/provider-controlled routes no longer show ignored selectors; frame inputs appear only when sent; stop/retry states are explicit; and the action area no longer covers advanced controls while scrolling. See the [P1-14 evidence](future-improve/p1-14-video-page-layout-and-controls.md).
- Unified long-running work in the header Activity drawer without removing page-level progress. Filming and Storyboard batches, direct image/video/audio generation, exports, upscale, local model downloads, agents, analysis and provider polling now expose project/workspace origin, honest progress, success/failure/cancel/interrupted recovery, and safe source/retry/stop actions. See the [P1-15 evidence](future-improve/p1-15-unified-activity-visibility.md).
- Made Nodes execution controls truthful without removing existing graphs, templates, routes or results. Local-only, mixed and provider-allowed modes now enforce their stated boundaries; immediate, two-step review and locked policies have real semantics; staged approval is invalidated by graph/route edits and is never persisted. Compatibility sampler values are labelled model-controlled, provider setup is checked per route without silent fallback, and the shared capability/output record is visible. See the [P1-16 evidence](future-improve/p1-16-truthful-nodes-controls.md).
- Added durable project-scoped Nodes jobs with complete step traces, output links, safe interrupted restart recovery, graph-revision-aware retry and truthful cancel behavior. Added native cancellable multi-video finishing for 2–100 saved local clips with portrait/landscape normalization, source or 8-second timing, source-audio preservation or explicit silence, progress, cleanup and persistent project exports. See the [P1-17 evidence](future-improve/p1-17-durable-nodes-queue-and-native-finishing.md).
- Added an opt-in app-wide preferred provider with task-level capability and visible fallback mapping. Explicit job, saved project and workflow selections retain priority; existing defaults and active jobs are not rewritten; unsupported, unconfigured, unavailable and provider-blocked routes remain distinct; and Activity history records the effective provider/model identity. See the [P1-18 evidence](future-improve/p1-18-app-wide-preferred-provider.md).
- Completed measured large-project performance work without removing features or weakening recovery. Unchanged project assets are no longer rewritten, reducing median save by 56% and reopen by 64%; timeline media previews now mount near the viewport, reducing the 600-clip renderer working set by 67% and settled open time by 47% while retaining every clip control. See the [P2-20 evidence](future-improve/p2-20-performance-profiling-and-refactor.md).
- Replaced the Project Hub's combined quick-start percentage with separate Setup, Production and Delivery measures. Planned-shot and rendered-shot denominators now remain visible, empty/legacy and blocked states are explicit, final delivery is scoped to the current timeline on this device, and the same summary is available to Assistant and Studio Connect/MCP. A prepared 190-shot project with one rendered video now truthfully reports 1% Production instead of appearing finished. See the [P1-21 evidence](future-improve/p1-21-truthful-project-progress.md).
- Made NLE interchange claims and failure behavior explicit without removing any export format. FCPXML 1.10 is now identified for Final Cut Pro/Resolve—not Premiere Pro—and FCPXML/OTIO preflight blocks multi-track/overlap or clip-feature states the current serializers cannot preserve instead of silently dropping them. UI and Studio Connect/MCP expose targets, verification level and marker limitations; packaged Unicode-path exports and exact restart persistence pass. Target-app import remains unverified because no supported NLE is installed on the QA machine. See the [P1-22 evidence](future-improve/p1-22-real-nle-interchange.md).

### Added

- A controlled Electron request bridge for remote provider calls, with host and redirect validation, connection-time public DNS checks, streamed responses, upload handling, and no-store responses.
- A visible project recovery mode with paused autosave and explicit **Save recovered copy** or confirmed **Repair primary file** actions.
- Studio Agent actions now appear in the header Activity drawer as "Studio Agent · <action>" rows, with a **Stop** button while they run. Stop there does the same as **Stop run** in the Assistant: completed steps are kept and **Retry Run** continues from the first incomplete step. A provider call already in flight still finishes before the agent halts.
- Six production formats in **My Project → Format**: Explainer / Educational, Audiobook / Narrated Story, Animated Series, Podcast / Talk Show, Corporate / Training, and Game Trailer / Cinematic.
- Five script types in the Script step: Explainer, Documentary treatment, Audiobook, Series pilot and Social / Reels short.
- Tools for external agents to fill in creative DNA, research sources, extra (marketing) assets and Scene Wall reels, and to read the Scene Wall.
- Burst Frame in the Storyboard, with references and a references-only mode. *(from commit history)*
- AI provider defaults, a custom video adapter with a self-test, and the VEO Studio video API with secure downloads and 1080p defaults. *(from commit history)*
- A Dashboard page in the sidebar with a cross-project overview; the app now opens on it instead of the editor. *(from commit history)*
- A Projects page of its own with a filterable table in place of the card grid, a **New Project** button, and rename and delete actions. *(from commit history)*
- A "voice only" flag for narrators, so they are skipped for images and shot context; agents can set it and clear the saved context. *(from commit history)*
- Renderer diagnostics logging. *(from commit history)*
- Reference documents for the production bible and the script format rules. *(from commit history)*

### Changed

- The Studio and storyboard PDF windows now run with browser web security enabled; the PDF renderer is sandboxed and isolated.
- Studio Tailwind styles are compiled into the app, so the Studio no longer runs the Tailwind CDN script.
- The shared Studio shell now uses paired Light/Dark semantic roles for overlay and inset surfaces, separators, disabled text and focus rings; the existing two-theme selector and stored preference remain unchanged. Initial evidence is recorded in the P1-03 shared-shell audit (that note was never committed, so it has no link).
- The installed Windows app now retains the chosen Light/Dark appearance after a normal close and reopen; final P1-03 evidence is recorded in the workspace theme audit (that note was never committed, so it has no link).
- Integration test files that create local HTTP servers or FFmpeg processes now run serially on Windows. Final verification: 977 tests, 976 passed, zero failed, and one intentional native-host skip.
- The Production Bible and Scene templates and [PRODUCTION_BIBLE_FORMAT.md](docs/PRODUCTION_BIBLE_FORMAT.md) were rewritten to one exact, machine-readable format.
- Package metadata (author, repository, issues and homepage links) now points at this repository.
- Each packaged build now gets its own version number and a matching `vX.Y.Z` tag, so the version the app reports identifies the build.
- Opening a project from Projects lands on the project overview, and the navigation label was renamed. *(from commit history)*
- Painted and illustrated styles are locked so generated images stop drifting towards photoreal. *(from commit history)*
- `project.json` is parsed and written on a worker thread, so large projects no longer block the app while saving or loading. *(from commit history)*
- Per-shot image and video generation in batches has a hard timeout, and transient connection failures are retried once. *(from commit history)*

### Fixed

- External navigation and IPC now reject untrusted windows and frames, and the Studio blocks injected inline scripts and direct remote connections with a content policy.
- VEO-generated embedded image/video output and storyboard video-version history now persist as project files instead of renderer-only blob URLs. Save and full restart/reload passed in the installed Windows QA app.
- Damaged or missing `project.json` files now open a valid backup without silently rewriting either copy; repair preserves the only known-good backup and restored media references survive reopen.
- Project-file writes again import their recovery validation helpers correctly, preventing a development save-time `ReferenceError`.
- Compact and zoomed post-production pages now keep Cut controls, Color scope tabs, Export transport controls and the shared post-page bar fully visible without removing tools.
- Studio Connect project-phase navigation now waits for the requested page to become active, so a remembered project page cannot make automation report success while displaying a different phase.
- Storyboard PDF cards no longer flow into anonymous blank-heavy browser pages or repeat identical description/prompt text; long content moves to a clearly labeled continuation without truncation.
- A minimized editor now keeps answering tool calls from Claude Code and Codex; before, every call waited until the window was restored. *(from commit history)*
- A failed agent render no longer replaces the editor with "Renderer error". *(from commit history)*
- When the renderer process dies the app recovers by itself instead of leaving a dead black window; Windows window-occlusion tracking is disabled. *(from commit history)*
- VEO Studio session stability: slow saves, batch generation hangs, stale fetches and data loss in unsaved projects. *(from commit history)*
- Crash recovery no longer reopens a stale project, and the chat and guide panels no longer overlap. *(from commit history)*
- The New Project dialog and other modals no longer render nearly invisible. *(from commit history)*
- A blank screen when opening a project, caused by a stale library phase. *(from commit history)*
- Images given as `data:` URLs: conversion no longer fails silently, shot image versions no longer leak raw data into `project.json`, and saved images and context references get the right file extension. *(from commit history)*
- Base reference images now follow the project style, and props that are not flagged are no longer matched to shots. *(from commit history)*
- A dependency of the development tooling was updated to close a ReDoS advisory. *(from commit history)*

### Removed

- Nothing recorded.

## Earlier releases

The sections below were reconstructed on 2026-11-18 from the commit history and the version changes in `package.json`. They were not checked against the installers that shipped, and are a summary rather than a full record.

## [3.2.0] - 2026-10-28

Release commit `f8e60a1`. The git tag `v3.2.0` was created later, on 2026-11-18, and sits on commit `485d53a` (the first build of that day), not on this release commit.

### Added

- Sound workspace with Fairlight, Pro Tools and Studio views, a sound mix engine, and agent tools for sound generation, stems, mastering and the sound library.
- Set Design workspace in the style of Blender, fully controllable by agents.
- Shot Designer-style camera plan in the Scene Map; Scene Map and Set Design share the selection and undo/redo.
- GPU lens and film FX engine, a native OFX host, and a pro editing layout.
- Burst Frame workflow in video generation.
- 21:9 frame, and agent control over aspect ratio and character backdrop.
- Fusion AE view, with module extras saved in the project.
- Agent tools to create, review, use the AI panels, and list and select timeline clips; ready-made MCP prompts for Claude and Codex.
- Brand logo, start animation and start sound.

### Changed

- Agent tools that spend upscale credits are marked as paid.
- Timeline times given to agent tools as plain numbers are read as seconds.

## [3.1.0] - 2026-10-24

### Added

- Claude Code, Codex and Claude Desktop can drive the editor over MCP and REST: per-shot generation, model selection, world, project lifecycle, director and wardrobe, live activity, background jobs for long batches, and cancelling a job between shots.
- Local AI workspace: local LLMs, one-click model downloads, a ComfyUI runner and Draw Things; local models Z-Image Turbo, FLUX.2 Klein 4B, Wan 2.2 5B, LTX-2.3 and LTX-2.5. Onboarding finds Draw Things, ComfyUI, Ollama and LM Studio.
- Models: FLUX.3 (image, edit, Klein, video), Krea 3, Nano Banana 2.1 and Qwen Image 2.1 via fal; MachGen as a provider with MiniMax H3 Turbo.
- Visual continuity review in screen order, automatic reverse-angle references, and the establishing shot used as the scene's geography.
- Environment angles with any edit model, and Build 3D blockouts.
- A model choice for outfits and garment pieces.
- Storyboard shows and sends each shot's matching concept references.
- Tutorials and guides: the "First 10 minutes" video, a Node Space text-to-image guide, a BYOK provider setup guide and a beginner walkthrough.

### Changed

- Director: one scene splitter, coverage rules, typed cast, locations and props, per-shot wardrobe, and safe apply.
- Local agents moved to the maintained ACP adapters and a newer Codex.
- Concept and Marketing renders go to the selected fal models.
- Crash recovery reopens the last auto-save without a blocking confirmation.

### Fixed

- Dropped prompts, mixed-up Midjourney jobs and wrong outfit prompts.
- Continuity review no longer reads an empty model answer as a score of 0.
- Long error banner messages wrap, and the banner clears when switching projects.

## [3.0.0] - 2026-10-01

### Added

- Jeff, a Midjourney browser agent for Concept and Storyboard, with parallel jobs, style references, softened resubmission of moderated prompts, and cancel.
- Local agents over ACP.
- Team workspace as the collaboration layer next to the project.
- Auto model choice and format-driven aspect ratio in the generation workspaces.
- Higgsfield as a second model host, with a provider router.
- Models via fal: GPT Image 2.5, Wan 3.0 / Prime, Kling 3.0 Std/4K, MiniMax H3, Hailuo 2.3, PixVerse 6 and LTX 2.5 Pro.
- Activity queue showing Jeff jobs, local-agent turns and Deliver renders, with cancel for fal queue jobs.
- Prompt preview per model, model-specific prompt shaping, and character age variants.
- Sonilo video-to-music and video-to-SFX nodes in Node Space.
- Onboarding accepts the four essential provider keys in step 2.

### Changed

- The studio shell was rebuilt as a macOS-style workspace.
- Edit, World, Media, Fusion, Fairlight, the Inspector and Settings were rebuilt on a shared page layout; Trim, Color and Fusion follow the Edit sequence.
- Project Hub: production order follows the data flow, work goes scene by scene, and Director and Scene Wall became Storyboard tools.
- Storyboard and Filming use a tile grid with one sticky inspector; frames and tiles follow the chosen aspect ratio, which fixes the 9:16 layout.
- Gemini falls back to a model the key can use when the configured one returns 404.

## [2.5.0] - 2026-06-16

- The full application source code was published. Before this, from 2026-05-03, the repository was a download page only.

## Release entry rules

1. Add a short user-facing entry under **Unreleased** when a change is implemented and verified. Remove the “Nothing recorded yet” placeholder for that category. State the affected workflow and practical result; link a detailed audit when useful.
2. Record new features, behavior changes, fixes, removals, compatibility changes, and migrations. Never describe a proposed model or UI as shipped. For provider changes, name the provider/model and any important availability limits.
3. For a live UI change, link or identify its feature inventory and before/after captures. A moved control should say where users now find it. A removed feature needs an explicit product decision.
4. Before a release, verify the entries against the actual release commit and checks, then move them under `## [X.Y.Z] - YYYY-MM-DD`. Keep the package version, release tag, and release notes consistent. Leave **Unreleased** at the top for the next cycle.
5. Write public release notes from the versioned entry. Do not include secrets, private project names, private media, machine-specific paths, or unverified provider-output claims.

The current `package.json` version is **3.2.22**. Releases before 3.2.1 were reconstructed from Git history without checking the shipped artifacts; see **Earlier releases**. See [RELEASE_PROCESS.md](RELEASE_PROCESS.md) for the current build/tag flow and its documented public-mirror limitation.
