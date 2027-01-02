# Genre zip V2 against the app: what is covered and what is not

Read-only comparison, written 2026-12-01. App source: F:\ai-video-look-pictures at c1b0897 (equal to origin/main), package.json 3.2.145. Zip: AI Genre-Specific Cinematography Expansion V2. Nothing was run in a video model or in the running app for this report; every app claim below was read from source or the tracker, and the counts come from scripts over the zip data and the source files.

**Cartoon update (GEN-093).** The Cartoon entries below reflect the current app preset. The recipe counts and zip comparisons describe the original review.

## Source

Where the zip is: `C:\Users\Eternal\Downloads\AI_GENRE_SPECIFIC_CINEMATOGRAPHY_EXPANSION_V2.zip` exists, but the unzipped folder `C:\Users\Eternal\Downloads\AI_GENRE_SPECIFIC_CINEMATOGRAPHY_EXPANSION_V2` does not (only the .zip). The unzipped copy used here is `F:\AI video improvement\AI_GENRE_SPECIFIC_CINEMATOGRAPHY_EXPANSION_V2\AI_GENRE_CINEMATOGRAPHY_V2` (40 files, 1,745,777 bytes).

| Files | Size (bytes) | What it is |
|---|---|---|
| 00_README_INDEX.md | 4,616 | Index: 30 genres x 8 recipes; says the recipes are editorial inventions, not source records |
| GENRES/01..30 (30 files) | 20,804 to 21,639 each, 636,056 together | One file per genre: header with camera grammar, principle, avoid list; shared boilerplate "shot grammar"; 8 recipe cards (fields, path text, ready prompt, negative constraints, validation text, V1 links) |
| MASTER/AI_GENRE_CINEMATOGRAPHY_V2_COMPLETE_MASTER.md | 640,238 | The 30 genre files concatenated under a header |
| DATA/expanded_genre_recipes.json | 372,942 | 240 records (id, genre, title, shot_size, movement, angle, lens, focus, intent, end_frame, V1 links, duration 6/8/10, continuity checks, constraints) |
| DATA/genre_registry.csv | 2,907 | 30 rows: GEN-01..GEN-30, name, file, 8 recipes, EDITORIAL_EXPANSION |
| DATA/recipe_to_v1_crosswalk.csv | 74,269 | 602 rows linking recipes to V1 camera-library ids ("related lexical candidate; editorial verification required") |
| DATA/source_anchor_index.json | 1,372 | 11 search phrases with line numbers in the V1 chat export (chapter 23 "Cinematic camera language by genre" and others) |
| DATA/MANIFEST.json | 6,734 | Hashes and sizes of the files |
| TECHNICAL/INTEGRATION_AND_PROVENANCE.md | 4,719 | Database proposal, prompt compiler contract, continuity state, adapter checklist, review pipeline, QA scoring |
| TECHNICAL/MODEL_ADAPTER_TEMPLATE.json | 347 | Empty template (provider UNVERIFIED) |
| TECHNICAL/genre_recipe_schema.json | 1,577 | JSON schema of a recipe |

File count: 1 index + 30 genres + 1 master + 5 data + 3 technical = 40 (matches `find`). The zip has no niches or sub-genres of its own: its entries are 30 genres with exactly 8 recipes each (the registry, the JSON and the 30 genre files agree; 240 cards contain "Provenance | New editorial recipe"; all 240 prompts start "Create an 8-second").

## Summary numbers

| Measure | Number |
|---|---|
| Genres in the zip | 30 |
| Recipes in the zip | 240 (30 x 8) |
| Genres with a chip carrying their name or key word (C) | 26 |
| Genres covered only under another name (O): GEN-12 Educational, GEN-22 Sports | 2 |
| Genres not a chip by decision (D): GEN-21 Food, GEN-23 Automotive | 2 |
| Genres not covered with no reason recorded | 0 (starters are the only place with unexplained gaps, see below) |
| Total genres (C + O + D) | 30 |
| Genres with their own genre-to-camera starters (3 each, 27 starters) | 9 (GEN-01 to 07, 17, 29) |
| Genres that reach starters only through a shared chip group (08, 09, 26 nature; 28 animation) | 4 |
| Genres with no starters | 17 |
| Genre chips in the app now | 135 entries in 14 groups (script count of WORLD_GENRE_GROUPS); 15 of them added from this zip in 3.2.135 |
| Commercial subjects built from the zip (6 of 30 genres: 19, 20, 21, 22, 23, 25) | 6 rule lines |
| Recipe status ST: represented by a starter (closest match, adapted) | 26 (of 27 starters, 26 have a zip recipe; noir-surveillance has none) |
| Recipe status EX: every id exists in the app (shot type, movement, lens), no starter | 180 |
| Recipe status PL: partly expressible (lens or movement only near) | 8 |
| Recipe status NM: the movement has no app id | 6 |
| Recipe status DNA: on plan 41 "Do not add" | 20 |
| Total recipes (ST + EX + PL + NM + DNA) | 240 |
| Recipes whose EX status leans on a movement the app marks tested weak, not tested, or that plan 41 excludes | 7 |

Important: "EX" means the recipe could be built from the app's existing ids by hand; it is not a shipped preset. Only the 27 starters and 29 generic cinematic presets are shipped. The mapping of recipe phrases to app ids (appendix) is my keyword mapping, not a record in the app; closest matches between starters and recipes are my reading and are marked.

## All 30 genre entries

Legend: chip status C = a chip or chip group carries the genre name or key word; O = covered only under another name; D = not a chip by decision. Recipe counts: ST starter, EX expressible with existing ids, PL partial, NM no movement id, DNA plan 41 do-not-add. The zip has no niche entries; niche notes are the app's (script generator folder on D:).

| Entry | Chip | Starter | Other uses | Status | Reason or note | Recipes (of 8) |
|---|---|---|---|---|---|---|
| GEN-01 Horror and Psychological Thriller | group "Horror and thriller" (11): Psychological thriller, Supernatural horror, Gothic horror, Slasher, Survival horror... | own: horror-corridor, horror-behind-foreground, horror-realization | pace/stability family "horror" (slow, subtle handheld) | Covered as a chip; own starters | Starters are adapted from 01-R001, 01-R006, 01-R008. 01-R008 was a "snap-in"; the starter uses a plain dolly-in. Guard-rail line ("stillness before any shock; avoid excessive shake, unmotivated zoom") not stored anywhere. | ST 3 / EX 5 |
| GEN-02 Action, Combat and Adventure | group "Action and adventure" (8): Action thriller, Martial arts, Survival adventure, Expedition... | own: action-geography, action-hero-advance, action-alley-chase | pace/stability family "action" (brisk, strong handheld) | Covered as a chip; own starters | From 02-R001, 02-R002, 02-R005. 02-R007 "predictive tracking" has no app id. | ST 3 / EX 4 / NM 1 |
| GEN-03 Historical, Mythological and Epic | group "Historical and period" (12): Historical epic, Period drama, Ancient world, Medieval chronicle...; also Mythology retelling, Mythic antiquity | own: historical-city-dawn, historical-royal-entrance, historical-artifact | family "historical" (slow, gimbal); niche History_Archaeology (no camera notes) | Covered as a chip; own starters | historical-artifact is adapted from 03-R003, which ends on readable script; plan 41 says not to add recipes that end on readable text (conflict, see gaps). | ST 3 / EX 5 |
| GEN-04 Science Fiction, Space and Cosmic | group "Sci-fi" (11): Space opera, Hard sci-fi, Cyberpunk, First contact... | own: scifi-station-reveal, scifi-cockpit, scifi-cosmic-pullback | family "fantasy and sci-fi" (steady, gimbal) | Covered as a chip; own starters | 04-R007 is an "optical-independent dolly pull" (no app id); the starter uses plain dolly-out. 04-R005 ends on a readable display (plan 41 rule). | ST 3 / EX 4 / DNA 1 |
| GEN-05 Fantasy, Magical and Supernatural | group "Fantasy" (10): High fantasy, Dark fantasy, Fairy tale, Portal fantasy... | own: fantasy-grove-reveal, fantasy-transformation, fantasy-portal-approach | family "fantasy and sci-fi" | Covered as a chip; own starters | fantasy-transformation comes from 05-R003, which plan 41 lists under "Do not add: transformation shots (05R003)". The app shipped it anyway (conflict). | ST 3 / EX 5 |
| GEN-06 Anime, Cartoon and Stylized Animation | Anime-style, Cartoon comedy, Stop-motion fantasy (group "Animation and family", 8) | own: animation-hero-silhouette, animation-storybook-landscape, animation-quiet-ending | niche Cartoon (steady face close-ups and consistent designs); family "fantasy and sci-fi" matches "anime" | Covered as a chip; own starters | 06-R002 is a snap zoom, left out by decision (plan 41). | ST 3 / EX 4 / DNA 1 |
| GEN-07 Wildlife, Birds and Animal Behavior | Wildlife documentary, Bird and insect behaviour (group "Nature and scenic", new in 3.2.135); Nature documentary | own (group "nature"): nature-distance-follow (200 mm), nature-habitat-reveal, nature-patient-detail (200 mm) | niche Nature_Earth_Environment camera notes (long lenses, never approach the animal); family "nature" (slow, gimbal); 200 mm lens added (3.2.135) | Covered as a chip; own starters | Lenses 300 mm (07-R002), 400 mm (07-R007), 150 mm (07-R004) are not in the lens list: APP-192 decided "no 300 or 400 mm (prompt text reads like 135 mm)". 07-R003 "predictive pan follow" has no app id. | ST 3 / EX 2 / PL 2 / NM 1 |
| GEN-08 Travel, Landscapes and Exploration | Travel and culture, Landscape film, Scenic drone film, Expedition | via shared group "nature" (chips Landscape film, Scenic drone film) plus presets "Nature and aerial" (aerial-rise-reveal, aerial-orbit, drone-flythrough, river-journey, epic-landscape-reveal) | niche Travel_Geography (no camera notes); family "nature"/"documentary" | Covered as a chip; starters shared | All 8 recipes use ids the app has (see appendix). No genre-specific starter set. | EX 8 |
| GEN-09 Underwater and Marine | Underwater documentary (new in 3.2.135) | via shared group "nature" only; no underwater-specific starter (no buoyant drift, no surface-from-below) | niche: none (Nature_Earth_Environment is the nearest, a guess); 20 mm lens added; family "nature" | Covered as a chip; starters shared | 09-R005 asks for 16 mm (app has 14 mm and 20 mm only). 09-R001 "buoyant drift" and 09-R004 front backward glide have only near ids. Guard-rail "avoid air-like camera motion, implausible bubbles, animal contact" is not stored. | EX 6 / PL 2 |
| GEN-10 Documentary and Investigative | Documentary explainer, Observational documentary, Investigative documentary, True crime documentary, History documentary, Interview-led documentary, Social/Ethnographic documentary | none (no documentary starter group; the preset "Interview hold" and "Locked atmosphere" are generic) | family "documentary" (steady, gimbal); niche Security_Crime (camera notes) | Covered as a chip | 10-R003 (fake evidence document) and 10-R007 (label readable) are on plan 41 "Do not add". Guard-rail "separate verified footage from reenactment" has no home. | EX 6 / DNA 2 |
| GEN-11 Interviews, Podcasts and Conversations | Podcast and talk show (new in 3.2.135), Interview-led documentary | none as starters; presets "Interview hold" (medium, none, 85 mm) and "Dialogue over the shoulder" (ots, none, 50 mm) cover 11-R002 to 11-R005 loosely; format "podcast" exists in productionFormats | family "documentary" (keywords podcast, interview) | Covered as a chip | 11-R004 listening reaction matches the drama starter "Reaction hold" (reaction, none, 85 mm). | ST 1 / EX 7 |
| GEN-12 Educational and Explainer Videos | How-to and education, Documentary explainer, Science explainer, Science documentary, Kids' educational | none; format "explainer" exists | niche Education_Careers (no-on-screen-text line, GEN-041); family "documentary" | Covered under another name | No chip with the zip's name, but the idea is covered by 5 chips from earlier plans. 12-R006 ends on a readable board (plan 41 rule). | EX 7 / DNA 1 |
| GEN-13 Medical, Scientific and Microscopic | Medical explainer (new in 3.2.135), Science explainer, Science documentary | none | niches Health_Medicine and Science_Math_Space (no-on-screen-text line) | Covered as a chip | 13-R005 patient consultation is on plan 41 "Do not add"; 13-R002 and 13-R007 end on readable labels; 13-R004 "microscope optical" lens and simulated optical POV have no app id (the app has a "Probe Macro" 24 mm lens, not a microscope). | EX 4 / NM 1 / DNA 3 |
| GEN-14 Ayurveda, Yoga and Wellness | Ayurveda and traditional medicine, Wellness and yoga (group "Wellness and spirit", new in 3.2.135) | none | niche Ayurveda (stricter rules: disclaimers, ask first; wins over the zip); family "meditation" (very slow, locked); preset "Botanical slide" | Covered as a chip | 14-R003 remedy preparation, 14-R004 "safe" yoga pose and 14-R007 readable text are on plan 41 "Do not add". | EX 4 / PL 1 / DNA 3 |
| GEN-15 Meditation, Mindfulness and Relaxation | Meditation and relaxation (new in 3.2.135) | none; presets "Locked atmosphere", "Quiet push-in" fit | new niche Meditation (GEN-041): locked frame or one very slow move, no orbit or handheld; family "meditation" | Covered as a chip | 15-R007 and 14-R005 "micro drift" have no drift id (partial). | EX 7 / PL 1 |
| GEN-16 Music Videos, Dance and Performance | Music video, Experimental music video, Dance film, Concert film, Performance film (all from plan 30, 3.2.125) | none; format "music-video" exists | family "music and fashion" (brisk, gimbal); niche Arts_Culture (guess; no camera notes) | Covered as a chip | The genre rule "sync camera moves to a documented beat grid" has no counterpart: the app has no beat grid for camera moves (grep found none in cameraFeel.ts). | EX 8 |
| GEN-17 Romance, Drama and Emotional Storytelling | group "Drama and romance" (12): Romantic drama, Contemporary drama, Melodrama, Slice of life... | own: drama-quiet-closeup, drama-walk-and-talk, drama-reaction; presets in "Portrait and emotion" (5) also fit | family "drama" (steady, subtle handheld); 50-emotion camera table (emotionCamera.ts) | Covered as a chip; own starters | Starters are adapted from 17-R002, 17-R005 and (guess) 11-R004. 17-R006 asks for "100mm" non-macro (app has 100 mm Macro only). | ST 2 / EX 5 / PL 1 |
| GEN-18 Comedy, Sitcom and Entertainment Shows | group "Comedy and satire" (8): Sitcom-style, Romantic comedy, Buddy comedy, Mockumentary... | none (18-R004 deadpan reaction fits the drama starter "Reaction hold") | family "comedy" (steady, locked) | Covered as a chip | 18-R007 is a snap zoom (plan 41: do not add). 18-R001 to R006 and R008 are static or gentle moves with app ids. | EX 7 / DNA 1 |
| GEN-19 Product, Commercial and Advertising | Commercial and advertisement (plan 30, 3.2.125); format "commercial" | none | Commercial subject "Product" (one rule line, 3.2.138); family "music and fashion" matches "commercial"; presets "Macro and detail" | Covered as a chip | 19-R006 ends on a legible logo; the subject rule says "Never change the logo" instead. | EX 7 / DNA 1 |
| GEN-20 Fashion, Beauty and Luxury | Fashion film (plan 30, 3.2.125) | none | Commercial subject "Fashion and beauty" (one rule line) | Covered as a chip | No separate fashion format (decision, plan 41: formats copied in 7 places). | EX 8 |
| GEN-21 Food, Cooking and Culinary | none by decision (plan 41: "belong in the production formats ... or as a subject option under Commercial, not in the World genre chips") | none | Commercial subject "Food and drink" (one rule line); niche Food_Agriculture (no camera notes) | Not covered by decision | A cooking show that is not a Commercial has no genre chip and no camera line. | EX 7 / PL 1 |
| GEN-22 Sports, Fitness and High-Speed Motion | Sports drama (older chip, story only); sports films by decision not a chip | none | Commercial subject "Sports and fitness"; niche Sports_Games (no camera notes) | Covered under another name | 22-R005 predictive pan has no app id; "arbitrary time manipulation" avoid-rule matches the finding that speed words had no effect (APP-190). | EX 7 / NM 1 |
| GEN-23 Automotive, Vehicle and Racing | none by decision (same reason as Food); "Road movie" chip is the nearest | none | Commercial subject "Automotive"; niche Transport_Vehicles (no camera notes); movements POV Driving, Dashcam exist | Not covered by decision | 23-R003, R004, R005 (rig and car-mounted 70/100 mm) are on plan 41 "Do not add". | EX 5 / DNA 3 |
| GEN-24 Urban, Street and City | Urban street film (new in 3.2.135); Travel and culture | none | family "documentary"; no niche (plan 41: none) | Covered as a chip | All 8 recipes use app ids; guard-rail "avoid fabricated news context, unwanted branding" not stored. | EX 8 |
| GEN-25 Real Estate, Architecture and Interiors | Architecture film, Property showcase (new in 3.2.135) | none | Commercial subject "Real estate and interiors" (wide lenses 20 to 28 mm, straight verticals); 20 mm lens and 45 mm Tilt-Shift exist | Covered as a chip | 25-R001 asks "24 mm tilt-shift equivalent": the app lens is 45 mm Tilt-Shift, so only the 24 mm is used. No niche (plan 41). | EX 8 |
| GEN-26 Nature, Botanical and Environmental | Botanical macro (new in 3.2.135), Landscape film, Nature documentary | via shared group "nature"; presets "Botanical slide", "Macro slow push" | niche Nature_Earth_Environment (camera notes); family "meditation" matches "botanical" | Covered as a chip; starters shared | All 8 recipes use app ids; "invented taxonomy" guard-rail not stored. | EX 8 |
| GEN-27 Spiritual, Devotional and Sacred | Devotional film (new in 3.2.135) | none by decision (plan 41: no scripture reading, offering gestures, aerial views of sacred places) | niche Sanatan camera notes (slow dolly-in, locked frame; no orbit on a deity; Pradakshina clockwise orbit round the building allowed); family "meditation" | Covered as a chip | 27-R003, R006, R008 are on plan 41 "Do not add". 27-R001 (crane rise on a temple) is not on the list; arguably a high view (guess). | EX 5 / DNA 3 |
| GEN-28 Children's Stories and Family | Children's bedtime story, Kids' educational, Family adventure, Fable and parable, Fairy tale | via shared group "animation" (keywords kids, bedtime) | niche Cartoon (audience and tone from the brief); family "children" (slow, gimbal) | Covered as a chip; starters shared | 28-R006 "soft snap then settle" is a mild snap; The brief can set camera limits for the film. | EX 8 |
| GEN-29 Mystery, Crime and Detective | group "Crime and noir" (9): Noir crime, Neo-noir, Detective mystery, Heist, Police procedural; Mystery chip sits in the Horror group | own (group "noir"): noir-alley, noir-interrogation, noir-surveillance | niche Security_Crime camera notes (locked or slow glide, no found-footage); family "crime and thriller" | Covered as a chip; own starters | noir-alley and noir-interrogation are only close to 29-R005 and 29-R004 (my guess); noir-surveillance has no recipe. Project genre "Mystery" matches the horror starters, not noir. 29-R006 ends on a readable board (plan 41 rule). | ST 2 / EX 5 / DNA 1 |
| GEN-30 Experimental, Abstract and Surreal | group "Artistic and experimental" (10): Surrealism, Experimental, Abstract visual, Visual poetry, Art film... (plan 30, 3.2.125) | none | family "artistic" (slow, gimbal); niche: none | Covered as a chip | 30-R005 repeating locked framing and 30-R007 roll have no app id; no roll movement exists. | EX 6 / NM 2 |

Totals of the last column: ST 26, EX 180, PL 8, NM 6, DNA 20 = 240.

### Niche notes (script generator folder, D:\AI Video Production Editor Script Generator Main Files\Niches, commit 7404b81, GEN-041)

| Niche file | What came from the zip | Zip genre |
|---|---|---|
| Meditation.md (new, 56 lines) | whole niche; locked frame or one very slow move, no orbit, handheld or shake; no on-screen text | 15 |
| Sanatan.md "Camera notes" | slow dolly-in to diya or sanctum, locked frame on hands; no orbit on a deity (stricter than the zip) | 27 |
| Cartoon.md "Camera notes" | Steady face close-ups and consistent character designs. The brief sets the audience, tone and any limits on fear or peril. | 06, 28 |
| Nature_Earth_Environment.md "Camera notes" | slow patient camera, long lenses, never approach animals; habitat wide, detail macro | 07, 09, 26 |
| Security_Crime.md "Camera notes" | locked or slow-gliding, no handheld chase or found footage | 29 |
| Health_Medicine, Science_Math_Space, Education_Careers | one line: no on-screen numbers, labels, charts or document text from the video model | 12, 13 |
| Ayurveda.md | not changed: its disclaimer and ask-first rules are stricter than the zip and win | 14 |
| Other 17 niche files (of 26) | no camera notes; Food_Agriculture, Sports_Games, Transport_Vehicles, Travel_Geography, History_Archaeology carry only Creative DNA defaults ("cameraBehavior: gliding") | 03, 08, 21, 22, 23 |

Niche files counted: 26 niches plus HOW_TO_ADD_A_NICHE.md and _TEMPLATE.md = 28 files. Camera notes sections: 4 files (Cartoon, Nature_Earth_Environment, Sanatan, Security_Crime) by grep for "### Camera notes"; Meditation has its camera line inside its script section.

## Non-genre content of the zip

| Content | Used? | Where or why not |
|---|---|---|
| Camera grammar line per genre (30) | Partly (6 of 30 as app rules, 5 more as niche notes) | Commercial subject rules in `src/data/commercialSubjects.ts` say in their header they come from the grammar, principle and avoid list of the genres product, fashion, food, sports, automotive, real estate. Niche notes cover meditation, devotional, cartoon, nature, crime. The other genres' lines are in no file of the app. |
| "Primary camera principle" and "Avoid" lines per genre (30) | Partly, same 6 plus 5 niches | Plan 41 calls these the part worth taking. Not stored for horror, action, historical, sci-fi, fantasy, wildlife, underwater, documentary, interviews, explainer, medical, music, romance, comedy, urban, children, mystery, experimental. |
| Shared "shot grammar and movement hierarchy" paragraph (identical in all 30 files) | No | Boilerplate. The app's own CAMERA_RULES (10 rules: 180-degree line, screen direction, at most two movements, one lens, reveal ends on subject, locked cards) came from the V1 camera library work (APP-186), not from V2. The ideas overlap (one dominant move). |
| Recipe field: shot size | Used as ids | 21 original plus 13 new shot types (3.2.135); recipes map to 34 ids (appendix). |
| Recipe field: movement (127 distinct phrases) | Mostly expressible | 73 movement presets; 6 recipes have no id (predictive pan or tracking x3, optical-independent pull is only adapted, microscope POV, repeating framing, roll). 23 new movements were added in 3.2.137 (APP-187) with the V1 library as source; the genre zip is also named in that row. |
| Recipe field: lens | Mostly | 20, 28, 40, 65, 70, 100 mm Macro, 200 mm added (APP-192), 14 mm, 8 mm fisheye exist. Missing: 16, 150, 300, 400 mm, "microscope optical", plain 100 mm (only 100 mm Macro). Decision recorded: no 300 or 400 mm. |
| Recipe field: focus plan | Not per recipe | Focus control (Shallow, Deep, Soft, Rack, Pull, Held) added in 3.2.137 on the Filming card; recipes' focus words ("deep-to-selective", "static rack focus") are not stored. |
| Recipe field: angle | Partly | Above Eye, Below Eye, Top-Down chips (3.2.135) plus Low Angle, High Angle, Overhead shot types; "three-quarter", "obstructed", "worm eye" etc. not separate ids. |
| Recipe field: story purpose, end frame | Own wording | Starters carry short notes written in our own words; end frames are not a field (the rule "a reveal ends on the revealed subject" is in CAMERA_RULES). |
| Recipe field: duration 6 to 10 s | No | Every prompt says "8-second" (240 of 240); the app's clip length comes from the model. |
| 240 ready prompts | No | Plan 41 "Do not add: the prompts and boilerplate"; the 240 reduce to about 32 skeletons, "a 85mm" appears 25 times in the genre files. |
| Negative constraints per recipe | No | Plan 40: the generic negative block contradicts rack focus, snap and whip entries. The app has no per-shot camera negative text. |
| Continuity checks per recipe (screen direction, axis, eyeline, identity, geometry, end frame) | Same ideas, not from V2 | Continuity review prompt names previous and next shot movement and lens (3.2.136); camera rules block; both from the V1 chapter rules (APP-186). |
| Lighting advice | None to use | Plan 41: no lighting, colour, sound, film look or pacing content in any recipe. Only "appetizing natural light" (food grammar) and the title 16-R006 "Stage lighting geography" mention light. The app writes its own lighting (39 lighting presets). |
| Pacing and intensity by genre | Not from V2 | Camera pace control and genre suggestions (`cameraFeel.ts`, 13 families) were built from the V1 library (plan 40 item 10, APP-190), not from this zip. |
| Movement advice (compound moves, optical vs physical movement) | No | A second movement field ("Then...") with a conflict table was built in 3.2.137 from V1 compound-move content. The zip only repeats "keep optical and physical movement distinct". |
| Model adapter template, adapter checklist | No | Template is empty (all UNVERIFIED). Plan 41: "not worth taking". The app ran its own VEO Studio tests of movements (APP-196) and writes the result into movement notes. |
| JSON schema, registry and database proposal, prompt compiler contract, review pipeline, QA scoring 0 to 5 | No | Plan 41: not worth taking; plan 40: do not adopt CMS, governance and numeric quality scores. The app has its own shot review and continuity verdict. |
| Safety and accuracy audit list (cultural accuracy for devotional and historical, medical claims, animal welfare, physical safety, real-event authenticity) | Partly | Reflected in niche rules (Sanatan, Ayurveda, Nature, Security_Crime, Meditation) and the plan 41 do-not-add list. No genre-level audit step in the app. |
| recipe_to_v1_crosswalk.csv (602 rows), source_anchor_index.json, MANIFEST.json, MASTER file | No | Lexical candidate links, not verified equivalences; the master duplicates the 30 files; plan 41 lists them as not worth taking. |

## Gaps worth a decision

1. **Per-genre guard-rail lines are stored for only 6 genres (and 5 niches).** Plan 41 called the one "avoid" line per genre the most useful part. The original review found gaps for about 18 genres, including horror, action, historical, sci-fi and nature. For Cartoon, use the film brief and any rules the creator adds. For other genres, consider a short instruction for each family, keeping the Sanatan and Ayurveda rules stronger. Medium size, text only.
2. **Shipped starters conflict with plan 41 in two places.** fantasy-transformation (from 05-R003, listed under "Do not add: transformation shots") and historical-artifact (03-R003 ends on readable script; its note says "so its detail can be read"). Recommendation: drop or rename the transformation starter (a slow orbit on a changing character invites invented morphing) and reword the artifact note to "texture and shape", not readable text. Small. If you want to keep them, say so and plan 41 should be corrected.
3. **Preset overwrite versus "fill empty fields only".** Plan 41 promised starters only fill empty fields; the built picker overwrites shot type, movement and lens (APP-188 "Decision pending"). Recommendation: keep overwrite for an explicit choice (it is a click on a named preset) but show what changed or offer undo; otherwise implement fill-empty for starters only. Small.
4. **17 of 30 genres have no starters; the starter set was never checked with a video model.** Plan 41 "Done when" asks for a short video-model test on three genres; APP-188 says not checked. The zip has clean EX recipes for the missing genres: documentary and interviews (10, 11, 12), wellness and meditation (14, 15), urban (24), property (25), travel (08). Recommendation: add three starters each for documentary, wellness-meditation and urban-property (about 9 more), kept to ids with no "not tested" note, and run one VEO test on horror, nature and drama before more are added. Medium.
5. **Food, sports and automotive have no genre chip; only a subject line inside Commercial.** By decision (plan 41, APP-191). A cooking show, a sports documentary or a car film that is not a Commercial gets neither chip nor camera line. Recommendation: keep the decision unless you make such films; if you do, add three plain chips (Food and cooking film, Sports film, Automotive film) in an existing group, text only, and let the subject field also show for the Documentary format. Open question for you.
6. **Commercial subject is unknown to the script generator checker and writer.** APP-191 says the generator does not know the field. A generator-written commercial gets no subject line. Recommendation: add the field to the generator brief and checker (GEN row), or state in the Director that it is app-only. Small to medium.
7. **Lens gaps: 16 mm, 150, 300, 400 mm, microscope, plain 100 mm.** Decision recorded in APP-192 (no 300 or 400 mm, because the prompt text reads like 135 mm). 07-R002 and 07-R007 (wildlife) ask for 300 and 400 mm. Recommendation: leave as is; the 200 mm starters already cover wildlife. No action unless a model test shows a difference.
8. **Six recipes need movements the app cannot express.** 02-R007, 07-R003, 22-R005 (predictive pan or tracking), 13-R004 (simulated microscope view), 30-R005 (repeating framing), 30-R007 (roll). Recommendation: do nothing; the movement is a model-side behaviour and not a preset, and plan 40 says only ids that tested as followed.
9. **Project genre "Mystery" gets horror starters, not noir.** The chip "Mystery" sits in the Horror and thriller group, so `matchGenreIds` returns horror; "Detective mystery" returns noir. Recommendation: move the chip or add the word "mystery" to the noir keywords so both match. Tiny.
10. **No genre-level audit for sensitive genres.** The zip lists audits (cultural accuracy, medical claims, animal welfare, physical safety, real-event authenticity). The app has them only as niche rules in the script generator, not in the app's own Director prompts. Recommendation: reuse the guard-rail lines of gap 1 for these five genres first. Medium.

## Evidence

- Zip data: `DATA/expanded_genre_recipes.json` (240 records), `DATA/genre_registry.csv` (30 rows), genre file headers (camera grammar, principle, avoid), `find` of the folder (40 files, 1,745,777 bytes), grep counts for "Create an 8-second" (240), "a 85mm" (25) and "Provenance | New editorial recipe" (240).
- Chips: `src/data/worldChipLists.ts` lines 36 to 51 (WORLD_GENRE_GROUPS: 14 groups, 135 entries, including Nature and scenic (6), Wellness and spirit (5), and the documentary group with Podcast and talk show, Urban street film, Architecture film, Property showcase). CHANGELOG 3.2.135 lists the 15 new chips; tracker APP-191.
- Starters and presets: `src/data/cinematicPresets.ts` (29 presets via p(), 27 starters via s(), 9 GENRE_STARTER_GROUPS, `matchGenreIds`); `src/components/CinematicPresetPicker.tsx` (starters of the matched genre listed first); `src/services/cinematicPresetApply.ts` (sets shot type, movement, lens; replaces the movement line). CHANGELOG 3.2.136; tracker APP-188 (overwrite decision pending; not checked with a video model).
- Commercial subject: `src/data/commercialSubjects.ts` (6 subjects; header says the lines come from the genre files); used in `src/services/geminiService.ts` line 4423 and `src/services/projectAgentTools.ts` line 1853; tracker APP-191.
- Camera feel and genre suggestions: `src/data/cameraFeel.ts` (13 GENRE_FEEL_SUGGESTIONS families); camera rules: `src/data/cameraRules.ts` (10 rules); emotion table: `src/data/emotionCamera.ts`.
- Lenses, movements, shot types: `src/data/shotPresetIds.ts` (19 lens entries including Auto, 73 movements, 34 shot types by script count). Tracker APP-185, APP-187, APP-192.
- Plans: `future-improvements/41-genre-cinematography-expansion.md` (Proposals, "Do not add", Open questions), `30-genre-era-chips-from-reference-lists.md` (27 earlier chips, built as APP-119 in 3.2.125), `40-camera-library-where-to-add.md` (items 8 and 10, defaults and custom, niche camera packs, do not adopt).
- Niches: files under `D:\AI Video Production Editor Script Generator Main Files\Niches` (grep for "### Camera notes" and "on-screen"); generator git log 7404b81; tracker `SCRIPT_GENERATOR.md` GEN-041 and GEN-042.
- Not verified: any video-model result for the starters or lenses; the live Filming page for this report; the generator folder state on any branch other than the one on D:; the matching of recipes to app ids is my keyword mapping (script in the session scratchpad), not a source record.

## Appendix: all 240 recipes

Codes: ST starter (closest match), EX expressible with existing ids, PL partial, NM no movement id, DNA plan 41 do-not-add. App ids: shot type id and movement id from `shotPresetIds.ts`; "?" means no id found by the keyword mapping.

| Recipe | Title | Zip shot / movement / lens | App shot id | App movement id | Code | Note |
|---|---|---|---|---|---|---|
| 01-R001 | Unseen corridor presence | wide / slow dolly-in / 35mm | wide | dolly-in | ST | starter horror-corridor; move dolly-in |
| 01-R002 | Door opens behind witness | medium / static with controlled pan / 50mm | medium | pan-right | EX | move pan-right |
| 01-R003 | Mirror misdirection | close-up / lateral slide / 65mm | closeup | truck-right | EX | move truck-right |
| 01-R004 | Footsteps in empty hallway | extreme wide / slow rear track / 28mm | extreme_wide | follow-shot | EX | move follow-shot |
| 01-R005 | Unsettling portrait | tight close-up / micro push / 85mm | big_closeup | dolly-in | EX | move dolly-in |
| 01-R006 | Threat behind foreground | medium wide / peek arc / 50mm | medium_long | arc-left | ST | starter horror-behind-foreground; move arc-left |
| 01-R007 | Escape down stairs | medium full / rear handheld follow / 35mm | medium_long | follow-shot | EX | move follow-shot |
| 01-R008 | Sudden realization | close-up / short controlled snap-in / 70mm | closeup | snap-zoom | ST | starter horror-realization; move snap-zoom (closest; plan says no snap zooms) |
| 02-R001 | Establish battlefield geography | extreme wide / crane pullback / 24mm | extreme_wide | crane-up | ST | starter action-geography; move crane-up (closest) |
| 02-R002 | Hero advances | medium full / low front tracking / 35mm | medium_long | backward-tracking | ST | starter action-hero-advance; move backward-tracking |
| 02-R003 | Side-to-side combat | wide / parallel lateral track / 35mm | wide | side-tracking | EX | move side-tracking |
| 02-R004 | Impact reaction | medium close-up / micro push then stop / 65mm | medium_closeup | dolly-in | EX | move dolly-in |
| 02-R005 | Chase through alley | medium wide / rear gimbal follow / 28mm | medium_long | follow-shot | ST | starter action-alley-chase; move follow-shot |
| 02-R006 | Jump across gap | full shot / locked tracking pan / 50mm | full_body | pan-right | EX | move pan-right |
| 02-R007 | Object in motion | insert / predictive tracking / 85mm | insert | none found | NM | movement has no app id (no id) |
| 02-R008 | Victory reveal | wide / crane rise / 28mm | wide | crane-up | EX | move crane-up |
| 03-R001 | Ancient city dawn | extreme wide / aerial pullback / 24mm | extreme_wide | pull-back-reveal | ST | starter historical-city-dawn; move pull-back-reveal |
| 03-R002 | Royal entrance | full shot / symmetrical dolly-in / 40mm | full_body | dolly-in | ST | starter historical-royal-entrance; move dolly-in |
| 03-R003 | Manuscript discovery | insert macro / gentle push / 100mm macro | insert | dolly-in | ST | starter historical-artifact; CONFLICT: plan 41 says no recipes that end on readable text; the app ships historical-artifact (note says so its detail can be read); move dolly-in |
| 03-R004 | Palace gathering | wide master / slow lateral track / 35mm | wide | side-tracking | EX | move side-tracking |
| 03-R005 | Temple carving reveal | close-up to wide / arc-and-pull / 35mm | closeup | arc-left | EX | move arc-left |
| 03-R006 | War preparations | medium full / side tracking / 50mm | medium_long | side-tracking | EX | move side-tracking |
| 03-R007 | Legendary landscape | extreme wide / crane rise / 24mm | extreme_wide | crane-up | EX | move crane-up |
| 03-R008 | Narrator visual pause | medium portrait / locked-off / 65mm | medium | none | EX | move none |
| 04-R001 | Orbital station reveal | extreme wide / slow orbit and pullback / 24mm | extreme_wide | orbit-reveal | ST | starter scifi-station-reveal; move orbit-reveal |
| 04-R002 | Cockpit tension | medium close-up / micro push / 50mm | medium_closeup | dolly-in | ST | starter scifi-cockpit; move dolly-in |
| 04-R003 | Spaceship flyby | wide / lateral tracking / 50mm | wide | side-tracking | EX | move side-tracking |
| 04-R004 | Planet horizon | extreme wide / slow crane rise / 35mm | extreme_wide | crane-up | EX | move crane-up |
| 04-R005 | Control surface | insert / static rack focus / 85mm | insert | none | DNA | plan 41: ends on readable data (display clear); move none |
| 04-R006 | Weightless corridor | medium wide / stabilized floating follow / 28mm | medium_long | follow-shot | EX | move follow-shot |
| 04-R007 | Cosmic pullback | extreme wide / slow optical-independent dolly pull / 35mm | extreme_wide | none found | ST | starter scifi-cosmic-pullback; movement has no app id (no id) |
| 04-R008 | Unknown signal reaction | close-up / subtle push / 70mm | closeup | dolly-in | EX | move dolly-in |
| 05-R001 | Hidden grove reveal | wide / foreground reveal arc / 28mm | wide | arc-left | ST | starter fantasy-grove-reveal; move arc-left |
| 05-R002 | Artifact awakening | macro / slow push / 100mm macro | extreme_closeup | dolly-in | EX | move dolly-in |
| 05-R003 | Character transformation | medium full / 90-degree orbit / 50mm | medium_long | orbit-quarter | ST | starter fantasy-transformation; CONFLICT: plan 41 says do not add transformation shots (05R003); the app ships fantasy-transformation; move orbit-quarter (not tested) |
| 05-R004 | Portal approach | medium wide / slow forward track / 35mm | medium_long | forward-tracking | ST | starter fantasy-portal-approach; move forward-tracking (tested weak) |
| 05-R005 | Floating citadel | extreme wide / crane rise / 24mm | extreme_wide | crane-up | EX | move crane-up |
| 05-R006 | Spell gesture | medium / gentle side slide / 50mm | medium | truck-right | EX | move truck-right |
| 05-R007 | Mystical creature entrance | full shot / low-angle pullback / 35mm | full_body | dolly-out | EX | move dolly-out |
| 05-R008 | Magic settles | close-up / locked-off / 65mm | closeup | none | EX | move none |
| 06-R001 | Hero silhouette intro | full shot / low-angle push / 35mm equivalent | full_body | dolly-in | ST | starter animation-hero-silhouette; move dolly-in |
| 06-R002 | Comic reaction | close-up / snap zoom then settle / 50mm equivalent | closeup | snap-zoom | DNA | plan 41: snap zoom; move snap-zoom (exists, plan says do not add) |
| 06-R003 | Ensemble conversation | group wide / static with pan / 35mm equivalent | group | pan-right | EX | move pan-right |
| 06-R004 | Dynamic run | full shot / parallel tracking / 28mm equivalent | full_body | side-tracking | EX | move side-tracking |
| 06-R005 | Storybook landscape | extreme wide / gentle lateral glide / 24mm equivalent | extreme_wide | truck-right | ST | starter animation-storybook-landscape; move truck-right |
| 06-R006 | Expressive glance | medium close-up / micro push / 70mm equivalent | medium_closeup | dolly-in | EX | move dolly-in |
| 06-R007 | Action entrance | medium full / short arc-in / 35mm equivalent | medium_long | arc-left | EX | move arc-left |
| 06-R008 | Quiet ending | wide / locked-off / 40mm equivalent | wide | none | ST | starter animation-quiet-ending; move none |
| 07-R001 | Wildlife habitat introduction | extreme wide / slow aerial lateral / 35mm | extreme_wide | drone-flyover | ST | starter nature-habitat-reveal; move drone-flyover (not tested) |
| 07-R002 | Bird on branch | medium close-up / locked telephoto / 300mm | medium_closeup | none | ST | starter nature-patient-detail; move none; lens 300mm not in app list |
| 07-R003 | Bird in flight | wide / predictive pan follow / 200mm | wide | none found | NM | movement has no app id (no id) |
| 07-R004 | Foraging detail | close-up / micro lateral slide / 150mm | closeup | truck-right | PL | move truck-right; lens 150mm not in app list |
| 07-R005 | Animal herd transit | wide / parallel tracking / 100mm | wide | side-tracking | ST | starter nature-distance-follow; move side-tracking; lens 100mm not in app list |
| 07-R006 | Insect macro | macro / locked-off / 100mm macro | extreme_closeup | none | EX | move none |
| 07-R007 | Predator observation | medium / static concealed observer / 400mm | medium | none | PL | move none; lens 400mm not in app list |
| 07-R008 | Habitat change | wide / gentle pullback / 70mm | wide | dolly-out | EX | move dolly-out |
| 08-R001 | Destination establishing | extreme wide / slow aerial pullback / 24mm | extreme_wide | pull-back-reveal | EX | move pull-back-reveal |
| 08-R002 | Traveler approaches | full shot / rear tracking / 35mm | full_body | follow-shot | EX | move follow-shot |
| 08-R003 | Local market | medium wide / lateral observational track / 35mm | medium_long | side-tracking | EX | move side-tracking |
| 08-R004 | Mountain viewpoint | wide / slow pan / 28mm | wide | pan-right | EX | move pan-right |
| 08-R005 | Travel detail | insert / macro push / 85mm | insert | dolly-in | EX | move dolly-in |
| 08-R006 | Winding trail | wide / drone rise / 35mm | wide | aerial-rise | EX | move aerial-rise |
| 08-R007 | Arrival emotion | medium close-up / subtle push / 50mm | medium_closeup | dolly-in | EX | move dolly-in |
| 08-R008 | Departure | extreme wide / slow pullback / 35mm | extreme_wide | dolly-out | EX | move dolly-out |
| 09-R001 | Reef panorama | wide / slow buoyant drift / 20mm | wide | none-or-dolly | PL | move none-or-dolly (partial: no drift id) |
| 09-R002 | Fish school transit | wide / parallel tracking / 28mm | wide | side-tracking | EX | move side-tracking |
| 09-R003 | Coral macro | macro / slow slide / 100mm macro | extreme_closeup | truck-right | EX | move truck-right |
| 09-R004 | Diver approach | medium wide / front backward glide / 24mm | medium_long | backward-tracking | EX | move backward-tracking |
| 09-R005 | Surface from below | wide / slow tilt-up / 16mm | wide | tilt-up | PL | move tilt-up; lens 16mm not in app list |
| 09-R006 | Large marine animal | extreme wide / distant lateral track / 35mm | extreme_wide | side-tracking | EX | move side-tracking |
| 09-R007 | Seafloor discovery | medium / gentle push / 35mm | medium | dolly-in | EX | move dolly-in |
| 09-R008 | Return to sunlight | wide / slow rise / 24mm | wide | pedestal-up | EX | move pedestal-up |
| 10-R001 | Context location | wide establishing / locked-off / 35mm | establishing | none | EX | move none |
| 10-R002 | Primary interview | medium close-up / static / 70mm | medium_closeup | none | EX | move none |
| 10-R003 | Evidence document | insert / overhead slow push / 85mm | insert | dolly-in | DNA | plan 41: fake evidence, ends on readable text; move dolly-in |
| 10-R004 | Observational action | medium wide / subtle handheld follow / 35mm | medium_long | follow-shot | EX | move follow-shot |
| 10-R005 | On-site journey | full shot / rear gimbal follow / 35mm | full_body | follow-shot | EX | move follow-shot |
| 10-R006 | Contradictory claim | close-up / locked-off / 85mm | closeup | none | EX | move none |
| 10-R007 | Archive object | detail / slow lateral slide / 100mm macro | b_roll | truck-right | DNA | plan 41: fake evidence, ends on readable label; move truck-right |
| 10-R008 | Closing context | wide / slow pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 11-R001 | Two-person master | medium wide / locked-off / 40mm | medium_long | none | EX | move none |
| 11-R002 | Host single | medium close-up / locked-off / 70mm | medium_closeup | none | EX | move none |
| 11-R003 | Guest single | medium close-up / locked-off / 70mm | medium_closeup | none | EX | move none |
| 11-R004 | Listening reaction | close-up / static / 85mm | closeup | none | ST | starter drama-reaction (closest, my guess); move none |
| 11-R005 | Over-shoulder exchange | over-shoulder medium / subtle push / 50mm | ots | dolly-in | EX | move dolly-in |
| 11-R006 | Podcast object insert | insert / slow slide / 85mm | insert | truck-right | EX | move truck-right |
| 11-R007 | Group discussion | group wide / static gentle pan / 35mm | group | pan-right | EX | move pan-right |
| 11-R008 | Closing statement | medium close-up / micro push / 70mm | medium_closeup | dolly-in | EX | move dolly-in |
| 12-R001 | Instructor introduction | medium / locked-off / 50mm | medium | none | EX | move none |
| 12-R002 | Concept demonstration | medium wide / gentle lateral slide / 35mm | medium_long | truck-right | EX | move truck-right |
| 12-R003 | Critical detail | insert / slow push / 85mm | insert | dolly-in | EX | move dolly-in |
| 12-R004 | Step sequence | full shot / static / 40mm | full_body | none | EX | move none |
| 12-R005 | Compare two objects | two-shot / locked-off / 50mm | two_shot | none | EX | move none |
| 12-R006 | Whiteboard framing | medium wide / static / 35mm | medium_long | none | DNA | plan 41 rule (readable text): ends on a readable board; move none |
| 12-R007 | Student reaction | medium close-up / micro push / 70mm | medium_closeup | dolly-in | EX | move dolly-in |
| 12-R008 | Summary overview | wide / slow pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 13-R001 | Laboratory establishment | wide / locked-off / 35mm | wide | none | EX | move none |
| 13-R002 | Instrument close detail | macro / micro slide / 100mm macro | extreme_closeup | truck-right | DNA | plan 41: ends on readable label; move truck-right |
| 13-R003 | Researcher procedure | medium / controlled side tracking / 50mm | medium | side-tracking | EX | move side-tracking |
| 13-R004 | Microscope viewpoint | extreme macro / static simulated optical POV / microscope optical | extreme_closeup | none found | NM | movement has no app id (no id); lens microscope optical not in app list |
| 13-R005 | Patient consultation | two-shot / locked-off / 50mm | two_shot | none | DNA | plan 41: patient-consultation shot; move none |
| 13-R006 | Experimental setup | overhead wide / slow push / 35mm | overhead | dolly-in | EX | move dolly-in |
| 13-R007 | Data interpretation | insert / static / 85mm | insert | none | DNA | plan 41: ends on readable labels and data; move none |
| 13-R008 | Scientific conclusion | medium close-up / static / 70mm | medium_closeup | none | EX | move none |
| 14-R001 | Herbal garden | wide / gentle tracking / 35mm | wide | side-tracking | EX | move side-tracking |
| 14-R002 | Leaf identification | macro / slow lateral slide / 100mm macro | extreme_closeup | truck-right | EX | move truck-right |
| 14-R003 | Preparation technique | overhead medium / locked-off / 50mm | overhead | none | DNA | plan 41: remedy-preparation shot; move none |
| 14-R004 | Yoga posture | full shot / static side view / 50mm | full_body | none | DNA | plan 41: safe yoga pose claim; move none |
| 14-R005 | Breath practice | medium portrait / micro drift / 70mm | medium | none-or-dolly | PL | move none-or-dolly (partial: no drift id) |
| 14-R006 | Practitioner walk | full shot / slow rear follow / 35mm | full_body | follow-shot | EX | move follow-shot |
| 14-R007 | Traditional text | insert macro / gentle push / 100mm macro | insert | dolly-in | DNA | plan 41: ends on readable text; move dolly-in |
| 14-R008 | Wellness closing | wide / slow pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 15-R001 | Meditating figure | medium wide / locked-off / 50mm | medium_long | none | EX | move none |
| 15-R002 | Breathing portrait | medium close-up / micro push / 70mm | medium_closeup | dolly-in | EX | move dolly-in |
| 15-R003 | Lotus pond | wide / ultra-slow lateral slide / 50mm | wide | truck-right | EX | move truck-right |
| 15-R004 | Hands resting | close-up / locked-off / 85mm | closeup | none | EX | move none |
| 15-R005 | Forest canopy | wide / slow tilt-up / 24mm | wide | tilt-up | EX | move tilt-up |
| 15-R006 | Candle meditation | macro / locked-off / 100mm macro | extreme_closeup | none | EX | move none |
| 15-R007 | Morning mist | extreme wide / micro drift / 35mm | extreme_wide | none-or-dolly | PL | move none-or-dolly (partial: no drift id) |
| 15-R008 | Practice ending | wide / slow pullback / 50mm | wide | dolly-out | EX | move dolly-out |
| 16-R001 | Band establishing | wide master / gentle crane rise / 35mm | wide | crane-up | EX | move crane-up |
| 16-R002 | Singer intimate line | medium close-up / slow push / 70mm | medium_closeup | dolly-in | EX | move dolly-in |
| 16-R003 | Dance sequence | full shot / parallel tracking / 35mm | full_body | side-tracking | EX | move side-tracking |
| 16-R004 | Instrument detail | insert / controlled side slide / 85mm | insert | truck-right | EX | move truck-right |
| 16-R005 | Chorus reveal | wide / arc pullback / 28mm | wide | arc-left | EX | move arc-left |
| 16-R006 | Stage lighting geography | extreme wide / crane rise / 24mm | extreme_wide | crane-up | EX | move crane-up |
| 16-R007 | Rhythmic reaction | close-up / snap pan settle / 70mm | closeup | whip-pan | EX | move whip-pan (closest) |
| 16-R008 | Performance outro | wide / slow pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 17-R001 | First encounter | two-shot / slow lateral glide / 50mm | two_shot | truck-right | EX | move truck-right |
| 17-R002 | Private confession | medium close-up / subtle push / 85mm | medium_closeup | dolly-in | ST | starter drama-quiet-closeup; move dolly-in |
| 17-R003 | Separated figures | extreme wide / slow pullback / 50mm | extreme_wide | dolly-out | EX | move dolly-out |
| 17-R004 | Shared glance | over shoulder close-up / locked-off / 85mm | ots | none | EX | move none |
| 17-R005 | Reunion walk | medium full / front retreat track / 50mm | medium_long | backward-tracking | ST | starter drama-walk-and-talk; move backward-tracking |
| 17-R006 | Hand reaches | insert / micro push / 100mm | insert | dolly-in | PL | move dolly-in; lens 100mm not in app list |
| 17-R007 | Conflict silence | medium two-shot / locked-off / 50mm | two_shot | none | EX | move none |
| 17-R008 | Closure landscape | wide / gentle crane rise / 35mm | wide | crane-up | EX | move crane-up |
| 18-R001 | Sitcom room master | wide / locked-off / 35mm | wide | none | EX | move none |
| 18-R002 | Setup speaker | medium / static / 50mm | medium | none | EX | move none |
| 18-R003 | Unexpected prop | insert / quick pan settle / 70mm | insert | pan-right | EX | move pan-right |
| 18-R004 | Deadpan reaction | close-up / locked-off / 85mm | closeup | none | EX | move none |
| 18-R005 | Ensemble response | group medium / controlled pan / 35mm | group | pan-right | EX | move pan-right |
| 18-R006 | Physical gag | full shot / static / 40mm | full_body | none | EX | move none |
| 18-R007 | Comic realization | medium close-up / single snap zoom / 70mm | medium_closeup | snap-zoom | DNA | plan 41: snap zoom; move snap-zoom (exists, plan says do not add) |
| 18-R008 | Show finale | wide / gentle pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 19-R001 | Product hero entry | medium product shot / controlled 90-degree orbit / 85mm | medium | orbit-quarter | EX | move orbit-quarter (not tested) |
| 19-R002 | Material detail | macro / slow slide / 100mm macro | extreme_closeup | truck-right | EX | move truck-right |
| 19-R003 | Feature demonstration | medium / locked-off / 50mm | medium | none | EX | move none |
| 19-R004 | Packaging reveal | full product / slow pullback / 70mm | full_body | dolly-out | EX | move dolly-out |
| 19-R005 | Context lifestyle | medium wide / gentle tracking / 35mm | medium_long | side-tracking | EX | move side-tracking |
| 19-R006 | Premium rotation | close product / slow orbit / 100mm | closeup | orbit | DNA | plan 41 rule (readable text): ends on a legible logo; move orbit; lens 100mm not in app list |
| 19-R007 | Scale demonstration | wide product / static / 50mm | wide | none | EX | move none |
| 19-R008 | Final end-card imagery | medium product / micro push then hold / 85mm | medium | dolly-in | EX | move dolly-in |
| 20-R001 | Runway entrance | full shot / front retreat track / 70mm | full_body | backward-tracking | EX | move backward-tracking |
| 20-R002 | Fabric texture | macro / slow lateral glide / 100mm macro | extreme_closeup | truck-right | EX | move truck-right |
| 20-R003 | Beauty portrait | close-up / micro orbit / 85mm | closeup | orbit | EX | move orbit |
| 20-R004 | Accessory detail | insert / controlled push / 100mm macro | insert | dolly-in | EX | move dolly-in |
| 20-R005 | Luxury environment | wide / symmetry dolly / 35mm | wide | dolly-in | EX | move dolly-in |
| 20-R006 | Walking editorial | medium full / parallel track / 50mm | medium_long | side-tracking | EX | move side-tracking |
| 20-R007 | Silhouette reveal | full shot / slow pullback / 70mm | full_body | dolly-out | EX | move dolly-out |
| 20-R008 | Final fashion tableau | group wide / locked-off / 50mm | group | none | EX | move none |
| 21-R001 | Kitchen establishing | wide / slow lateral glide / 35mm | wide | truck-right | EX | move truck-right |
| 21-R002 | Ingredient macro | macro / slow push / 100mm macro | extreme_closeup | dolly-in | EX | move dolly-in |
| 21-R003 | Chopping step | overhead medium / locked-off / 50mm | overhead | none | EX | move none |
| 21-R004 | Steam rising | close-up / static / 85mm | closeup | none | EX | move none |
| 21-R005 | Pan action | medium close-up / side tracking / 50mm | medium_closeup | side-tracking | EX | move side-tracking |
| 21-R006 | Plating detail | insert / micro orbit / 85mm | insert | orbit | EX | move orbit |
| 21-R007 | Table reveal | medium wide / gentle pullback / 50mm | medium_long | dolly-out | EX | move dolly-out |
| 21-R008 | Hero food shot | close-up / slow push and settle / 100mm | closeup | dolly-in | PL | move dolly-in; lens 100mm not in app list |
| 22-R001 | Arena establishment | extreme wide / aerial sweep / 35mm | extreme_wide | drone-flyover | EX | move drone-flyover (not tested) |
| 22-R002 | Athlete preparation | medium close-up / micro push / 70mm | medium_closeup | dolly-in | EX | move dolly-in |
| 22-R003 | Sprint start | full shot / locked side view / 50mm | full_body | none | EX | move none |
| 22-R004 | Running follow | medium wide / parallel high-speed track / 70mm | medium_long | side-tracking | EX | move side-tracking |
| 22-R005 | Ball flight | wide / predictive pan / 135mm | wide | none found | NM | movement has no app id (no id) |
| 22-R006 | Exercise demonstration | full shot / locked-off / 50mm | full_body | none | EX | move none |
| 22-R007 | Victory reaction | medium / controlled push / 70mm | medium | dolly-in | EX | move dolly-in |
| 22-R008 | Post-game context | wide / slow crane rise / 35mm | wide | crane-up | EX | move crane-up |
| 23-R001 | Vehicle static hero | full vehicle / slow arc / 50mm | full_body | arc-left | EX | move arc-left |
| 23-R002 | Road establishing | extreme wide / drone pullback / 35mm | extreme_wide | pull-back-reveal | EX | move pull-back-reveal |
| 23-R003 | Parallel drive | medium wide / side tracking from simulated rig / 35mm | medium_long | side-tracking | DNA | plan 41: 70/100 mm rig and car-mounted recipes; move side-tracking |
| 23-R004 | Interior driver | medium close-up / locked rig perspective / 50mm | medium_closeup | none found | DNA | plan 41: rig and car-mounted recipe; movement has no app id (no id) |
| 23-R005 | Wheel detail | insert / locked tracking / 100mm | insert | side-tracking | DNA | plan 41: 100 mm rig/car-mounted recipe; move side-tracking; lens 100mm not in app list |
| 23-R006 | Approach turn | wide / static pan follow / 70mm | wide | pan-right | EX | move pan-right |
| 23-R007 | Vehicle overtake | wide / rear three-quarter follow / 50mm | wide | follow-shot | EX | move follow-shot |
| 23-R008 | Arrival hero | full vehicle / slow pullback / 70mm | full_body | dolly-out | EX | move dolly-out |
| 24-R001 | City introduction | extreme wide / slow aerial sweep / 24mm | extreme_wide | drone-flyover | EX | move drone-flyover (not tested) |
| 24-R002 | Pedestrian street | wide / forward gimbal walk / 35mm | wide | forward-tracking | EX | move forward-tracking (tested weak) |
| 24-R003 | Shopfront details | close-up / lateral slide / 70mm | closeup | truck-right | EX | move truck-right |
| 24-R004 | Urban commute | medium wide / parallel tracking / 50mm | medium_long | side-tracking | EX | move side-tracking |
| 24-R005 | Street portrait | medium close-up / locked-off / 85mm | medium_closeup | none | EX | move none |
| 24-R006 | Neon reflection | insert / low lateral tracking / 85mm | insert | side-tracking | EX | move side-tracking |
| 24-R007 | Rooftop perspective | wide / crane rise / 35mm | wide | crane-up | EX | move crane-up |
| 24-R008 | Night street ending | extreme wide / slow pullback / 35mm | extreme_wide | dolly-out | EX | move dolly-out |
| 25-R001 | Property exterior | wide / slow push / 24mm tilt-shift equivalent | wide | dolly-in | EX | move dolly-in |
| 25-R002 | Entry to foyer | wide / forward gimbal glide / 20mm | wide | forward-tracking | EX | move forward-tracking (tested weak) |
| 25-R003 | Living space | wide / gentle lateral slide / 24mm | wide | truck-right | EX | move truck-right |
| 25-R004 | Kitchen detail | medium / controlled push / 35mm | medium | dolly-in | EX | move dolly-in |
| 25-R005 | Stairwell continuity | wide / ascending track / 24mm | wide | pedestal-up | EX | move pedestal-up (closest) |
| 25-R006 | Architectural symmetry | wide / locked-off / 24mm | wide | none | EX | move none |
| 25-R007 | Outdoor relationship | wide / slow pullback through doorway / 24mm | wide | dolly-out | EX | move dolly-out |
| 25-R008 | Whole-property overview | extreme wide / drone pullback / 35mm | extreme_wide | pull-back-reveal | EX | move pull-back-reveal |
| 26-R001 | Forest ecosystem | extreme wide / slow aerial rise / 24mm | extreme_wide | aerial-rise | EX | move aerial-rise |
| 26-R002 | Leaf vein study | macro / slow lateral slide / 100mm macro | extreme_closeup | truck-right | EX | move truck-right |
| 26-R003 | Flower detail | macro / micro orbit / 100mm macro | extreme_closeup | orbit | EX | move orbit |
| 26-R004 | Stream path | wide / low parallel track / 35mm | wide | side-tracking | EX | move side-tracking |
| 26-R005 | Root and soil | detail / ground-level push / 100mm macro | b_roll | dolly-in | EX | move dolly-in |
| 26-R006 | Tree scale | wide / slow tilt up / 24mm | wide | tilt-up | EX | move tilt-up |
| 26-R007 | Weather transition | wide / locked-off / 35mm | wide | none | EX | move none |
| 26-R008 | Habitat context | wide / gentle pullback / 35mm | wide | dolly-out | EX | move dolly-out |
| 27-R001 | Sacred temple introduction | extreme wide / slow crane rise / 24mm | extreme_wide | crane-up | EX | move crane-up |
| 27-R002 | Diya and altar | macro / slow push / 100mm macro | extreme_closeup | dolly-in | EX | move dolly-in |
| 27-R003 | Scripture reading | insert / static rack focus / 85mm | insert | none | DNA | plan 41: scripture reading; move none |
| 27-R004 | Sanctum corridor | wide / slow forward glide / 35mm | wide | forward-tracking | EX | move forward-tracking (tested weak) |
| 27-R005 | Devotee prayer | medium / locked-off / 70mm | medium | none | EX | move none |
| 27-R006 | Offering detail | close-up / subtle lateral track / 85mm | closeup | side-tracking | DNA | plan 41: offering gestures; move side-tracking |
| 27-R007 | Temple sculpture | medium close-up / slow 45-degree arc / 70mm | medium_closeup | arc-left | EX | move arc-left |
| 27-R008 | Sacred landscape | extreme wide / gentle aerial pullback / 35mm | extreme_wide | pull-back-reveal | DNA | plan 41: aerial view of a sacred place; move pull-back-reveal |
| 28-R001 | Story world opening | wide / gentle lateral glide / 28mm equivalent | wide | truck-right | EX | move truck-right |
| 28-R002 | Character introduction | full shot / slow push / 40mm equivalent | full_body | dolly-in | EX | move dolly-in |
| 28-R003 | Friendship two-shot | medium wide / locked-off / 35mm equivalent | medium_long | none | EX | move none |
| 28-R004 | Curious discovery | close-up / micro push / 70mm equivalent | closeup | dolly-in | EX | move dolly-in |
| 28-R005 | Playful movement | full shot / parallel tracking / 35mm equivalent | full_body | side-tracking | EX | move side-tracking |
| 28-R006 | Funny reaction | medium close-up / soft snap then settle / 50mm equivalent | medium_closeup | snap-zoom | EX | move snap-zoom (closest; plan says no snap zooms) |
| 28-R007 | Magical object | insert / slow slide / 85mm equivalent | insert | truck-right | EX | move truck-right |
| 28-R008 | Bedtime ending | wide / slow pullback / 40mm equivalent | wide | dolly-out | EX | move dolly-out |
| 29-R001 | Crime location establishment | wide / locked-off / 35mm | wide | none | EX | move none |
| 29-R002 | Clue detail | macro insert / slow push / 100mm macro | insert | dolly-in | EX | move dolly-in |
| 29-R003 | Investigator observation | medium / subtle side track / 50mm | medium | side-tracking | EX | move side-tracking |
| 29-R004 | Witness conversation | over shoulder / locked-off / 70mm | ots | none | ST | starter noir-interrogation (closest, my guess); move none |
| 29-R005 | Hallway investigation | medium wide / slow forward tracking / 35mm | medium_long | forward-tracking | ST | starter noir-alley (closest, my guess); move forward-tracking (tested weak) |
| 29-R006 | Map or case board | wide insert / static / 50mm | insert | none | DNA | plan 41 rule (readable text): ends on a legible board; move none |
| 29-R007 | Partial suspect reveal | medium / foreground peek / 70mm | medium | arc-left | EX | move arc-left (closest) |
| 29-R008 | Case reflection | wide / slow pullback / 50mm | wide | dolly-out | EX | move dolly-out |
| 30-R001 | Geometric motif | wide / slow axial push / 35mm equivalent | wide | dolly-in | EX | move dolly-in |
| 30-R002 | Reflective labyrinth | medium wide / controlled lateral arc / 28mm equivalent | medium_long | arc-left | EX | move arc-left |
| 30-R003 | Color plane study | close-up / locked-off / 70mm equivalent | closeup | none | EX | move none |
| 30-R004 | Impossible perspective | wide / stylized orbital motion / 24mm equivalent | wide | orbit | EX | move orbit |
| 30-R005 | Temporal repetition | medium / repeating locked framing / 50mm equivalent | medium | none found | NM | movement has no app id (repeat not expressible) |
| 30-R006 | Abstract macro | extreme macro / micro track / 100mm macro equivalent | extreme_closeup | truck-right | EX | move truck-right (closest) |
| 30-R007 | Optical inversion | medium / roll with settled end / 50mm equivalent | medium | none found | NM | movement has no app id (no id (no roll)) |
| 30-R008 | Minimalist finale | extreme wide / slow pullback / 35mm equivalent | extreme_wide | dolly-out | EX | move dolly-out |

Appendix totals: ST 26, EX 180, PL 8, NM 6, DNA 20 = 240.
