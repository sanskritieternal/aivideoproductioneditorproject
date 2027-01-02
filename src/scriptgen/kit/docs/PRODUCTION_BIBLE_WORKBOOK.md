# Production Bible — Workbook

The blank form. Copy this file per project and fill it in.

Rules, allowed values, UI locations and MCP tools for every field are in
`PRODUCTION_BIBLE_REFERENCE.md`. Section numbers match: §7 here is
explained in Reference §7.

- **Part A** — fill once per project.
- **Part B** — the script.
- **Part C** — copy the shot block once per shot.
- **Part D** — bookkeeping.

If a whole section does not apply, keep the heading and write
`N/A — why`, so a reviewer can see it was considered.

Inside a shot block, a field with nothing to say is left blank after
the colon. Never write `NONE`, `Not applicable` or `No narration`: those
strings reach the app as real values. In these files, shots refer to
characters, environments and props by their `CH-` / `ENV-` / `PROP-`
code; the push step converts codes to names.

Fields marked *(UI only)* cannot be set by an agent; note the intent
here and set it in the app.

---

# Part A — Project bible (fill once)

## 3. Project basics

```
title:
logline:
directorPersona:            (None | Large-Format Realist | Kinetic Dialogue | Symmetric Pastel |
                             Classic Suspense | Warm Adventure | George Lucas | Custom | a saved persona)
directorPersonaPrompt:      (only if Custom)
selectedStyle:
productionFormat:           (feature | short | microdrama | commercial | music-video | documentary |
                             social | explainer | audiobook | animated-series | podcast | corporate |
                             game-trailer)
projectType:                (optional; teaser | trailer | short | feature | commercial | micro-drama |
                             reelshort | explainer | documentary-treatment | audiobook | series-pilot |
                             social-short; starts from productionFormat, Reference §3)
commercialSubject:          (only for a commercial: product | fashion | food | sports | automotive | real-estate)
videoResolution:             (optional: 480p | 720p | 1080p | 1440p | 2160p; the size every shot is filmed at)
projectLanguage:             (optional: en | hi | bn | pa | gu | ta | te | kn | ml; starts from the narration language)
audienceAnalysis:           (optional; a few lines: who watches, what they know, what they want)
plotBeats:                  (optional; blank, or the chapters as "1. Title — summary / 2. ...")
projectGroup:               (starts from the niche)
projectSubgroup:            (optional)
```

Moodboard *(UI only)* — one line per reference, filed by board:

```
Color Palette:
Lighting:
Composition:
Environment:
Set Design:
Architecture:
Character Design:
Costume:
Hair & Makeup:
Sound Design:
Music:
VFX:
Editing:
World Building:
Uncategorized:
```

## 4. Universe

```
universeName:
genre:
subGenre:                   (optional; a few words, comma-separated: heist, slow-burn mystery)
tone:
era:
coreConflict:
magicSystem:
technologyLevel:
rules:
history:
mapLegend:
lookStyleIds:               (labels of your own Custom looks (world) from §9, up to 4; blank otherwise)
lookNotes:
```

Glossary:

| `term` | `meaning` |
|---|---|
| | |

Optional columns, written together and only when a term fills one of
them: `category` (title | place | object | power | technology | faith |
creature | concept | slang | event), `details`, `visualCue`, `usage`:

| `term` | `meaning` | `category` | `details` | `visualCue` | `usage` |
|---|---|---|---|---|---|
| | | | | | |

## 5. Map & Factions

Write the two tables below **only when the story turns on a world of its
own** (a map, groups with their own aims); otherwise leave them out and
keep the `N/A — why` line (Reference §5).

Regions:

| `name` | `kind` | `summary` (why it matters) | `climate` | `terrain` | `notes` |
|---|---|---|---|---|---|
| | | | | | |

`kind`: continent | kingdom | city | wildlands | landmark | sea | route.
"Controlled by" is set through the faction's `baseRegionId`, which holds
the **name** of a region row above.

```
factionsSummary:            (Factions tab → "Balance of power"; one paragraph)
```

Factions:

| `name` | `archetype` | `influence` | `leader` | `baseRegionId` | `agenda` | `beliefs` | `allies` | `rivals` | `notes` (visual identity) |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

## 6. Places / Environments

World-level (lore):

| `name` | `containerType` | `linkedRegionId` | `biome` | `mood` | `purpose` | `description` | `hazards` | `resources` | `notes` (set design) |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

`containerType`: region | city | dungeon | settlement | frontier | sanctuary.
Rows only when the story turns on a world of its own (§5); `linkedRegionId`
holds a region name from §5.

Production-level (one row per environment the shots use):

| `id` (ENV-…) | `name` | `description` | `prompt` | `environmentTimeOfDay` |
|---|---|---|---|---|
| | | | | |

`environmentTimeOfDay`: auto | day | night | sunset | sunrise.

Optional last column `coverageZones` (named areas separated by semicolons:
`the fountain; the bakery door; the clock tower foot`), written only when a
place has zones: add a `coverageZones` header cell and one cell to every row.

## 7. Characters

Copy this block per character, deity or narrator. For anyone who speaks,
`voiceNotes` starts with Man, Woman, Boy or Girl; an unseen narrator's
`description` says it too. One character per `prompt`. `baseAge` must
match every age word in `description` (Reference §7).

```
id:                         (CH-… | DV-…)
name:
description:
prompt:
backstory:
characterGoals:
characterArc:
personalityNotes:
voiceNotes:                 (first word: Man | Woman | Boy | Girl)
speechStyle:                (2–4 descriptors, comma-separated: pace, formality, language)
gestureNotes:
doDontRules:
designNotes:
consistencyNotes:
relationships:             (optional; "Name: kind (note)" separated by semicolons, names of other characters of this bible)
consistencyLocks:          (separated by semicolons: "seven-ray gold crown; seven white horses")
lockStates:                 (optional; "lock = state" separated by semicolons: locked | flexible | scene-dependent | not applicable; a lock with no entry is locked)
recognitionSignature:       (optional; one short line: what makes the character recognisable at a glance)
outfits:                    (optional; only a character with more than one distinct costume, at most 3:
                             "Name = what is worn | when: note; Name = what is worn")
baseReferenceMode:          (auto | neutral | outfit — neutral for a plain shirt and trousers,
                             auto or outfit for the first outfit or signature look)
baseAge:
ageVariants:                (optional; only a character shown at another age: "Child = 8; Elder = 72";
                             labels Child | Teen | Young adult | Adult | Middle-aged | Senior; the pictures are made in the app)
scaleReferenceNote:         (optional; height, proportions or a comparison object)
useNotesInPrompts:          (optional; true | false; blank keeps the editor's default, off)
characterPerspective:       (auto | close_up | full_body | side | profile_full | back)
characterBackground:        (auto | white | black | green | natural)
tags:
elevenLabsVoiceId:          (from Fetch Voices — never invented)
elevenLabsModelId:
elevenLabsOutputFormat:
```

Below the characters write one line: `Outfits: written in the outfits field of
each character above.` when any character has outfits, otherwise
`Outfits: none — each character wears one outfit.` (Outfits are never a
table in the file.)

## 8. Props & Products

| `id` (PROP-…) | type (prop/product) | `name` | `description` | `prompt` (the object only, 12–30 words) | `propStatePrompt` | `brandingColorNotes` | `brandingApplicationPrompt` | `leaveOut` (optional column) |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

The `leaveOut` column (what the picture must not show: `a bird, any text`)
is written only when at least one prop has a value.

## 9. Project-wide look

```
styleReferences:            (image URLs; up to 5 are used, in order)
styleWeight:                (0–1000)
midjourneyParams:
```

Custom looks of the film (optional; at most 2, only when the story turns on a
world of its own and needs a look the editor does not have; picked by label in
§4 `lookStyleIds`):

| `label` | `prompt` | `avoid` |
|---|---|---|
| | | |

### 9a. Film look (optional)

Write this block only when the brief asks for a film look; delete it otherwise (Reference §9a).

```
filmLook:                   (one Complete look from PRESET_IDS.md "Film looks": id or name)
filmLookSecondary:          (optional, a lighter Complete look; needs filmLook)
filmLookSecondaryShare:     (10–50; needs a secondary look)
filmLookLayers:             (looks of the other five groups, separated by semicolons: Mist; Light Leak)
filmLookIntensity:          (0–100; blank = 50)
filmLookLocked:             (yes | no; no unless the user asked)
filmLookSceneAdapt:         (yes | no; no unless the user asked)
```

## 10. Director / Creative DNA

```
directorMode:               (intimate | prestige | kinetic | dreamlike | documentary | comic | product_hero)
emotionalVector:            (restrained | tender | charged | anxious | triumphant)
pacingMode:                 (slow_burn | measured | urgent | hyper_cut)
characterEnergy:            (stoic | playful | authoritative | chaotic | vulnerable | magnetic)
cameraBehavior:             (locked | gliding | handheld | aggressive)
editRhythm:                 (invisible | motivated | music_led | trailer)
lightingIntent:             (natural | contrast | golden | neon | studio)
notes:
```

Custom personas (optional; only when the brief asks for a director style that is
not one of the editor's; at most 2):

| `id` (lowercase, hyphens) | `label` | `summary` | `prompt` |
|---|---|---|---|
| | | | |

Persona presets (optional; at most 2):

| `label` | `directorPersonaId` | `cameraPresetId` | `lensPresetId` | `lightingPresetId` |
|---|---|---|---|---|
| | | | | |

## 13. Chapters / Batches

| `name` ("Chapter N: Title" or "Batch NN — Scenes X-Y") | `sceneRange` start–end | `sceneCode` prefix convention *(UI only)* |
|---|---|---|
| | | |

## 14. Research sources

| `url` | `title` | `tags` |
|---|---|---|
| | | |

## 15. Marketing / extra deliverables

Usually filled after scenes exist.

| `category` | `name` | `linkedConceptIds` | `linkedShotNumbers` | `linkedScriptExcerpt` | `aspectRatio` |
|---|---|---|---|---|---|
| | | | | | |

`category`: poster | thumbnail | social_media | promo | custom.

---

# Part B — Script

## 2. Script

Plain text. Every scene starts with a slugline on its own line, ≤90
characters: `INT.` / `EXT.` / `INT./EXT.` / `I/E.` + `LOCATION - TIME`.
Character names in CAPS on their own line above dialogue.

```
(paste or write the script here)
```

---

# Part C — Shots (copy once per shot)

## 11. Shot block

```
### Shot [shotLabel] — Scene [sceneNumber]

shot:
sceneNumber:
sceneShotNumber:
shotLabel:                  (one form per project, e.g. S001-01)
sceneSlugline:
environment:                (one ENV- code)
characters:                 (CH-/DV- codes; blank if no one in frame)
products:                   (PROP- codes; blank if none)

# Storyboard
prompt:                     (clause list, ≤40 words; each character's consistencyLocks repeated; for an
                             unseen presence say what it must not look like; name whose hand or "no hands visible")
description: |
  NNN / label | planned duration | shot size
  SCENE NN — TITLE
  Location:
  ACTION:
  AUDIO:
  Planned transition out:
  STATUS: Planned, unrendered.
keyMessage:
cameraAngle:
shotTypePresetId:
lightingPresetId:
cameraPresetId:             (id from PRESET_IDS.md, e.g. arri-alexa35; from the niche default, else blank)
lensPresetId:               (id from PRESET_IDS.md, e.g. 24mm; from the niche default, else blank)
cameraYaw / cameraPitch:    (-180..180 / -60..60)
visualTriggers:             (usually blank; 2–5 short phrases, comma-separated)
directorPersonaOverride:    (usually blank; a persona id: large-format-realist | kinetic-dialogue | symmetric-pastel |
                             classic-suspense | warm-adventure | lucas | custom | a custom persona id from §10)
creativeDNAOverride:        (usually blank; only the sub-fields that differ, "field: value, field: value")
analysisNotes:              (one short finding per entry)

# Filming
motionPrompt:               (≤2 sentences, imperative)
cameraMovementPreset:       (id, not label, never blank: none | zoom-in | zoom-out | pan-left | pan-right |
                             pan-up | pan-down | tilt-up | tilt-down | dolly-in | dolly-out | truck-left |
                             truck-right | orbit | handheld | camera-shake)
filmLookOverride:           (optional; blank follows the project film look; off | reason, or strength 90 | reason)
# Optional lines: write one ONLY when it is filled and delete it otherwise (most shots have none).
# cameraMovementPreset2:    a movement id after a first movement other than none
# focusStyle:               shallow | deep | soft | rack-subject | pull-between | held
# cameraStability:          locked | gimbal | subtle-handheld | strong-handheld | found-footage
# cameraPace:               very-slow | slow | steady | brisk | fast | very-fast
# compositionPresetId:     rule_of_thirds | centered | symmetrical | golden_ratio | leading_lines | layered_depth | deep_focus | frame_within_frame | over_shoulder_foreground | negative_space | headroom_tight | looking_room | low_horizon | high_horizon
# weatherPresetId:         clear | overcast | light_rain | heavy_rain | storm | fog | haze | snow | blizzard | wind | dust | heat_shimmer | after_rain | smoke
# eyelinePresetId:         direct | off_left | off_right | up | down | away | at_subject
# screenSideId:            left | center | right
# focalLengthMm:           lens length in mm, e.g. 35 (only when no lens preset is chosen)
# apertureStop:            f-stop, e.g. 1.8
# focusDistanceM:          metres, 0.1 to 1000
# clipSeconds:             seconds for this one shot, 1 to 60 (only when it must differ from the rest)
# videoResolution:        this shot's size when it differs from the project's: 480p | 720p | 1080p | 1440p | 2160p
# Continuity context:       Force On | Force Off (never Auto)
# voiceSource:              auto | model | provider | none (only with voiceoverText)
# outfitSelections:         Meera = Festival wrap; Nora = Rooftop jacket (only outfits the character has, only in frame)
# leaveOut:                 text, a logo (things the picture must not show; things, not rules; never on a card)
voiceoverText:              (spoken words only)
voiceCharacterName:         (the speaker's name exactly as the bible's character name, e.g. Narrator, Meera)
speakerType:                (narrator | character; leave unset for a silent shot)
voiceoverDurationSeconds:
voiceChangerEnabled:        (true | false)

# 14. Sources cited by this shot  (url | title | tags — one per line)

# 12. Timeline
start / end / duration:     (UI only, set in the app once the clip is on the Timeline; leave blank)
transitionOut.type:         (the planned transition; the importer reads it into plannedTransition.
                             CROSS_FADE | FADE_TO_BLACK | FADE_TO_WHITE | DIP_TO_WHITE | ZOOM_IN |
                             SWIPE_LEFT | GLITCH_CUT | WHIP_PAN | WHIP_PAN_LEFT | WHIP_PAN_RIGHT | PUSH_UP |
                             PUSH_DOWN | LIGHTNING_FLASH | FILM_BURN)
transitionOut.duration:     (a plain number of seconds, e.g. 1 or 1.5; no unit)

# Sound (read by the importer)
Sound — Music cue:          (once per scene, on its first shot; style, tempo, mood, instruments; duration s)
Sound — SFX / ambience:     (per shot; each sound and when it happens)

# 16. Optional — fill only if this scene needs it (all UI only)
Scene Map (blocking):
Set Design (3D previs):
Avatar (on-camera presenter):
Frame guides:               (start frame / end frame image)
OpenPose composition:       (pose source or preset: Hero Stand | Walk Cycle | Seated)
```

---

# Part D — Bookkeeping

## Reference ID registry

Your own record; not an app field. Keep it current across batches to
avoid ID collisions and duplicate entities.

| ID | Type | Name | First appears (batch/scene) |
|---|---|---|---|
| | | | |

## Pre-push checklist

- [ ] Every `environment`, `characters[]`, `products[]` and
      `voiceCharacterName` is a character name in the registry above.
- [ ] Every `sceneSlugline` matches a script heading exactly.
- [ ] `shot` numbers are sequential and unique across the project.
- [ ] No enum field holds free text.
- [ ] No invented preset ids, voice ids or URLs.
- [ ] `cameraMovementPreset` is never blank; cards are `none` and "locked".
- [ ] Every speaking character's `voiceNotes` starts with Man, Woman, Boy or Girl.
- [ ] Every card says which side draws its text (`drawn: video` or `drawn: app`).
- [ ] With `cardNarration: on`, every title card and chapter banner has a spoken line (title, then a short preview); the end card is silent.
- [ ] Bible-level data is not repeated inside shot blocks.
- [ ] Narration is in `voiceoverText` with `speakerType` set, not only
      inside `description`.
- [ ] The script is loaded in the app (the Director tool will not open
      without one).
