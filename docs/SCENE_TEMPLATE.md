<!-- guide: writers | title: Shot (scene) template | order: 2 | summary: One shot written out: every field, where it shows in the app. -->

# Scene Template (fill once per scene/shot — repeat for every shot)

This is built from **the app's own schema** — the real fields on
`ShotPrompt` and `TimelineClip` in `src/types.ts` — not a generator's
custom field names. If you're bringing data from a script generator
that uses different field names (Title, Chapter, Voice Profile, etc.),
see the **equivalence table** at the end.

Full rules and examples for every field are in
`PRODUCTION_BIBLE_FORMAT.md` §9 (Storyboard), §10 (Filming), §12
(Timeline/TimelineClip), §15 (full MCP coverage map), and §16
(formatting guidelines).

**MCP column**: ✅ = settable via `project_upsert_shots`/
`project_list_shots`. UI = deliberately not scripted (see §15's
"Deliberately not scripted" — things like `motionControlMode` that are
niche per-provider settings, not core bible data). Verified against `src/services/projectAgentTools.ts`, not
assumed.

## ShotPrompt fields (fill per shot)

These are the fields you author directly — not runtime/generated state
(`imageUrl`, `isGenerating`, `continuityRefinedPrompt`, etc., which the
app fills in itself during generation and aren't listed here).

| Field | Type | Where (UI) | MCP | Notes |
|---|---|---|---|---|
| `shot` | number | Storyboard | ✅ | Sequential, 1-based, unique across the whole project |
| `sceneNumber` | number | Storyboard | ✅ | Which scene this shot belongs to |
| `sceneShotNumber` | number | Storyboard | ✅ | This shot's position within its scene |
| `shotLabel` | string | Storyboard | ✅ | `S{scene}-{shot}` zero-padded, e.g. `S01-01` |
| `sceneSlugline` | string | Storyboard | ✅ | Matches the script's scene heading exactly, e.g. `INT. ROOFTOP - DAWN` |
| `environment` | string (reference ID) | Storyboard, shot card | ✅ | Must match an environment ID from the Bible |
| `characters[]` | string[] (reference IDs) | Storyboard, shot card | ✅ | Full cast present in the scene |
| `products[]` | string[] (reference IDs) | Storyboard, shot card | ✅ | Props/products in frame |
| `prompt` | string | Storyboard → shot card → expand (pencil icon) → Image Prompt box | ✅ | Image-gen prompt: clause list, ≤40 words |
| `description` | string | Storyboard → shot card → expand → Action Description box | ✅ | Dense multi-line block (location, action, audio, status — see §8/§9 of the reference doc) |
| `cameraAngle` | string | Storyboard → shot card (free-text field, not a dropdown) | ✅ | Short cinematography term (`"wide establishing"`, `"ECU"`, `"OTS"`) |
| `shotTypePresetId` | string (preset id) | Storyboard | ✅ | Shot-type preset, e.g. wide/medium/close coverage |
| `lightingPresetId` | string (preset id) | Storyboard | ✅ | |
| `visualTriggers[]` | string[] | Storyboard | ✅ | Visual cues that must appear in the shot |
| `cameraPresetId` / `lensPresetId` | string (preset id) | Storyboard → shot card → Camera/Lens dropdowns (same fixed lists as the Bible's Persona Stacks — ARRI Alexa 35, RED V-Raptor 8K, etc. / 14mm Ultra Wide, 24mm Wide, etc.) | ✅ | Preset id (`arri-alexa35`, `24mm`) or its name in the editor; ids are listed in PRODUCTION_BIBLE_FORMAT.md §16 and by `project_list_presets` |
| `cameraYaw` / `cameraPitch` | number (degrees) | Storyboard | ✅ | `-180..180` / `-60..60` |
| `compositionPresetId` | string (preset id) | Storyboard → shot card | ✅ | How the frame is built (rule of thirds, leading lines, …); an id or word from `project_cinematic_vocabulary` (kind `composition`), e.g. `rule_of_thirds` |
| `weatherPresetId` | string (preset id) | Storyboard → shot card | ✅ | Weather or atmosphere in the shot; an id or word from `project_cinematic_vocabulary` (kind `weather`), e.g. `fog` |
| `focalLengthMm` | number (mm) | Storyboard → shot card | ✅ | Used in the picture prompt when no lens preset is chosen |
| `apertureStop` | number (f-stop, e.g. `1.8`) | Storyboard → shot card | ✅ | Adds a depth-of-field phrase to the picture prompt |
| `focusDistanceM` | number (metres, 0.1–1000) | Storyboard → shot card | ✅ | Distance to the point in focus; added to the picture prompt as words |
| `eyelinePresetId` | string (preset id) | Storyboard → shot card | ✅ | Where the subject looks; an id or word from `project_cinematic_vocabulary` (kind `eyeline`), e.g. `off_left` |
| `screenSideId` | string (preset id) | Storyboard → shot card | ✅ | Which side of the frame the subject is on; an id or word from `project_cinematic_vocabulary` (kind `screenSide`): `left`, `center` or `right` |
| `motionPrompt` | string | Filming → shot panel → Motion Prompt box | ✅ | Imperative, present tense, ≤2 sentences |
| `cameraMovementPreset` | string (preset id) | Filming → shot panel → Camera Movement Preset dropdown (default "No Movement"; open the dropdown in-app for the current full list) | ✅ | Preset id (`dolly-in`) or its name in the editor (`Dolly In`), or leave unset; ids are listed in PRODUCTION_BIBLE_FORMAT.md §16 |
| `voiceoverText` | string | Filming → shot panel → Voiceover (ElevenLabs) box | ✅ | Exact spoken words only, no stage directions |
| `voiceCharacterId` | string (reference ID) | Filming → shot panel → Voice Character dropdown | ✅ | Must match an existing character's id. In a script package the line is `voiceCharacterName` (the character's name); the import turns it into the id |
| `voiceChangerEnabled` | boolean | Storyboard → shot panel → "Use the character's voice" checkbox | ✅ | |
| `speakerType` | `'narrator' \| 'character'` | Filming → shot panel → Speaker Type dropdown | ✅ | Lowercase, no other values |
| `voiceoverDurationSeconds` | number | Filming → shot panel → Voiceover Duration box | ✅ | Planning value only — `TimelineClip.duration` takes over once timelined |
| `textCardMode` | `'app' \| 'model'` | Set from the `CARD:` line's `drawn:` value on import | ✅ | `app`: the app draws the card's words (Place text cards); `model`: the picture has them |
| `musicCue` / `sfxCue` / `plannedTransition` | string | Filming → counts and buttons (Build soundtrack from cues, Apply planned transitions) | ✅ | Notes, not tracks. In a package: `Sound — Music cue`, `Sound — SFX / ambience`, `transitionOut.type` and `.duration` |
| `keyMessage` | string | Storyboard → shot card → expand → Key Message box | ✅ | One sentence; a planning note, never rendered into a prompt |
| `directorPersonaOverride` | string | Shot panel's Director Persona override area | ✅ | Director persona id for this shot only |
| `cameraMovementPreset2` | string (preset id) | Filming → shot panel → second movement ("then ...") | ✅ | Only with a first movement other than `none` |
| `focusStyle` / `cameraStability` / `cameraPace` | string (ids from `src/data/cameraFeel.ts`) | Filming → shot panel → Focus, Camera stability, Camera pace | ✅ | Empty or `none` = Auto. Focus: `shallow \| deep \| soft \| rack-subject \| pull-between \| held`. Stability: `locked \| gimbal \| subtle-handheld \| strong-handheld \| found-footage`. Pace: `very-slow \| slow \| steady \| brisk \| fast \| very-fast` |
| `Continuity context` (package line; `usePreviousShotContext` in the app) | `Auto \| Force On \| Force Off` | Storyboard → shot card → Continuity Context | ✅ (`usePreviousShotContext`: true / false) | Written only for Force On / Force Off; Auto needs no line |
| `voiceSource` | `auto \| model \| provider \| none` | Storyboard → shot card → Voice Source | ✅ | Who speaks this shot's line; empty follows the project. Needs `voiceoverText` |
| `audioPolicy` | policy id (see `src/services/audioPolicy`) | Storyboard → shot card | UI | What sound this shot may have. Auto follows the scene, then the project. Not settable via MCP: `project_upsert_shots` accepts the call and ignores the field without a warning (checked 2026-12-06) |
| `videoResolution` | `480p`, `720p`, `1080p`, `1440p` or `2160p` | Filming → shot card; 5_Shots.md | UI, package | The size this shot is filmed at. It wins over the project's `videoResolution` (3_Production_Bible.md). Empty follows the project, then the engine's own. An engine that cannot make the size uses the nearest. |
| `leaveOut` | string | Storyboard → shot card | ✅ | What the picture of this shot must not show, written as things (`text, a logo`); added to the picture prompt as "Do not include: …" |
| `filmLookOverride` | `{ mode: 'off' \| 'strength' \| 'project', intensity? }` | Storyboard → shot card | ✅ | This shot leaves the project's film look or changes its strength; `null` or `mode: "project"` follows the project |
| `outfitSelections` (package line: `Meera = Festival wrap; Nora = Rooftop jacket`) | `{ characterId: outfitId }` | Storyboard → shot card → Wardrobe Override | ✅ (by id; a package writes names, the import turns them into ids) | Only outfits the character has (see the Outfits table in the bible template) |
| `creativeDNAOverride` | object | Reachable from the shot panel's Director Persona override area | ✅ | Merged (not replaced) into any existing override — only pass the sub-fields that differ from the Bible's project-wide Director DNA |
| `analysisNotes[]` | string[] | Mostly auto-populated by AI review features (Gemini Context, Continuity Review) | ✅ (appends, never replaces) | One short finding per entry, not a paragraph. Passing this via MCP adds to the array — it never overwrites the AI-generated notes already there |

## TimelineClip fields (fill only once the shot is placed on the Timeline)

**Where**: Project tab → **Edit**/Timeline workspace, after the shot's
video has been generated and dragged onto a track. **MCP**: none of
this is reachable via any MCP tool — deliberately: there's nothing
meaningful to script before footage exists to edit.

| Field | Type | Notes |
|---|---|---|
| `start` / `end` / `duration` | number (seconds) | Set by trimming the clip on the timeline |
| `transitionOut.type` | `TransitionType` enum | `CROSS_FADE \| FADE_TO_BLACK \| FADE_TO_WHITE \| DIP_TO_WHITE \| ZOOM_IN \| SWIPE_LEFT \| GLITCH_CUT \| WHIP_PAN \| WHIP_PAN_LEFT \| WHIP_PAN_RIGHT \| PUSH_UP \| PUSH_DOWN \| LIGHTNING_FLASH \| FILM_BURN` — picked from a transition picker between two clips |
| `transitionOut.duration` | number (seconds) | Set alongside the transition type |

## What's not on `ShotPrompt` at all

- **Chapter/batch grouping** → `SceneWallReel` (name, sceneRange) — set
  once per batch in the Bible via `project_upsert_reels`, not per shot.
  `sceneCode`/`vfxLabel` (per-scene, on `SceneWallSceneCard`) are still
  UI only, assigned in the Scene Wall tool.
- **Research/sourcing** → `ResearchSourceLink` (url, title, tags) — set
  once via `project_upsert_research_sources` in the Bible, referenced
  by title from `analysisNotes`/`description`. Running an Internal
  Research search itself is still UI only.
- **Background music mood, SFX/ambience** → the Sound tool's Music/SFX
  tabs — **UI only**, a generation-time prompt, not a stored
  `ShotPrompt` field.
- **Voice profile** (`elevenLabsVoiceId`/`ModelId`/`OutputFormat`) →
  set once on the character reference in the Bible via
  `project_upsert_reference`, not per shot.

## Fill-in block (copy this per shot)

```
### Shot [shotLabel] — Scene [sceneNumber]

sceneSlugline: 
environment: 
characters: 
products: 
prompt: 
description: 
cameraAngle: 
cameraPresetId / lensPresetId: 
cameraYaw / cameraPitch: 
motionPrompt: 
cameraMovementPreset: 
voiceoverText: 
voiceCharacterName: 
speakerType: 
voiceoverDurationSeconds: 
keyMessage: 
CARD: (title/chapter/end cards only, a line inside description: CARD: title | "The words" | drawn: video or app)
Sound — Music cue: 
Sound — SFX / ambience: 
transitionOut.type / .duration: 
cameraMovementPreset2 / focusStyle / cameraStability / cameraPace: (optional lines, written only when set)
Continuity context: (optional, Force On or Force Off)
voiceSource: (optional)
outfitSelections: (optional, Character = Outfit; ...)
creativeDNAOverride: 
analysisNotes: 
---
Sources: (url | title | tags — one per line, for anything cited in analysisNotes)
---
Once timelined:
start / end / duration: 
transitionOut.type: 
```

## Worked example

```
### Shot S01-01 — Scene 1

sceneSlugline: INT./EXT. VILLAGE ROOFTOP - DAWN
environment: ENV-ROOFTOP-DAWN
characters: CH-DADI, family (background)
products: 
prompt: "wide establishing shot, Indian village rooftop at dawn, families flying kites, golden morning light, warm saffron tones"
description: Wide shot of village rooftops at dawn, families flying kites, golden light. AUDIO: wind, distant kite-string hum, no dialogue overlap.
cameraAngle: wide establishing
cameraPresetId / lensPresetId: arri-alexa35 / 24mm
cameraYaw / cameraPitch: 0 / 0
motionPrompt: Camera slowly pushes in over the rooftops as kites rise into frame, gentle parallax, soft morning haze
cameraMovementPreset: dolly-in
voiceoverText: "Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain..."
voiceCharacterName: Dadi
speakerType: narrator
voiceoverDurationSeconds: 7.5
keyMessage: Uttarayan marks the sun's return and the start of auspicious rituals
creativeDNAOverride: { lightingIntent: golden }
analysisNotes: Establishing shot; kite-flying custom accuracy sourced below
---
Sources: https://www.tourism.rajasthan.gov.in/... | Rajasthan Tourism — Makar Sankranti | festival-accuracy, costume
---
Once timelined:
start / end / duration: 00:00 / 00:08 / 8s
transitionOut.type: CROSS_FADE
```

## Optional per-scene extras

Only fill these in when the scene actually needs them — most scenes
won't need all four. See `PRODUCTION_BIBLE_FORMAT.md` §12a–§12d for
what each tool does.

```
Scene Map (blocking): (floor plan / character & camera placement —
  only for scenes with multiple people or cameras to coordinate)
Set Design (3D previs): (only for a recurring physical set shot from
  many angles across scenes)
Sound — Music cue: (style, tempo, mood, instruments — if different
  from a reusable project-level cue). In a package, the shot lines
  `Sound — Music cue` and `Sound — SFX / ambience` are read into the
  shot's `musicCue` and `sfxCue` notes.
Avatar (on-camera presenter): (only if this scene uses an on-screen AI
  presenter rather than a voiced-only narrator)
```

Worked example (same shot as above):

```
Scene Map (blocking): Rooftop edge, two charpais (cots), a water pot
  prop. 3-4 family figures spread across the rooftop. Camera placed at
  rooftop-edge, keyed to push in over 8s (matches motionPrompt above)
Set Design (3D previs): Not used — plain outdoor rooftop, no previs needed
Sound — Music cue: Warm Indian folk strings and flute, slow tempo,
  joyful and reverent, sitar and bansuri, sunrise feeling
Avatar (on-camera presenter): Not used — Dadi is a voiced narrator, not
  an on-screen AI presenter
```

## Equivalence table — if migrating from a generator with different field names

Your original script-generator field set, if different from the above,
maps like this (this was the original framing of this doc; kept here
for reference, not as the primary structure):

| Generator field | `ShotPrompt`/`TimelineClip` equivalent |
|---|---|
| Title | Not a separate field — fold into `description` or `shotLabel` |
| Chapter | `SceneWallReel` (Bible-level, not per-shot) |
| Duration | `TimelineClip.duration`, once timelined |
| Start Time / End Time | `TimelineClip.start` / `TimelineClip.end`, once timelined |
| Location ID | `environment` |
| Time of Day | The environment's `environmentTimeOfDay` (Bible-level) |
| Characters | `characters[]` |
| On-Screen Character IDs | `characters[]` (the in-frame subset) |
| Speaker ID | `voiceCharacterName` (the import turns the name into `voiceCharacterId`) |
| Speaker Type | `speakerType` |
| Voice Profile | The character's `elevenLabsVoiceId` (Bible-level) |
| Voiceover | `voiceoverText` |
| Voiceover Duration | `voiceoverDurationSeconds` |
| Visual Description | `description` / `prompt` |
| Camera Direction | `motionPrompt` / `cameraMovementPreset` |
| Background Music Mood | Sound tool's Music prompt (not a `ShotPrompt` field) |
| Storyboard Notes (+ sourcing) | `analysisNotes[]` + `ResearchSourceLink` |
| Voice Direction | Inline note, or a one-off override of the character's `voiceNotes` |
| Animation Notes | `description` / `motionPrompt` |
| Key Message | `keyMessage` |
| Audio | Sound tool's SFX/Ambience tracks (not a `ShotPrompt` field) |
| Color Grade/Mood | `creativeDNAOverride.lightingIntent` / `.notes` |
| Transition to Next Scene | `TimelineClip.transitionOut.type`, once timelined |

## Appendix — generated reference (rebuilt by build_docs)

This appendix is rebuilt from the app source by the build script. Do not edit between the markers. Every field, option and tool the app reads is listed here; the sections above explain them.

### shot-fields

<!-- BEGIN GENERATED: shot-fields -->
#### `ShotPrompt`

| Field | Type | What it holds |
|---|---|---|
| `shot` | number |  |
| `shotId?` | string | A stable id given once; the shot number can change when shots are renumbered (Release 1b). |
| `mediaBaseline?` | { image?: { hash: string; media: string }; video?: { hash: string; media: string }; voice?: { hash: string; media: string } } | What the picture and the clip were made from when they appeared, to tell when they are out of date. `voice`: set by an import that changes the line of a recorded shot. |
| `filmLookOverride?` | import('./services/shotFilmLook').FilmLookOverride | This shot leaves the project's film look or changes its strength, with a reason (APP-150). |
| `sceneNumber?` | number |  |
| `sceneShotNumber?` | number |  |
| `shotLabel?` | string |  |
| `sceneSlugline?` | string |  |
| `prompt` | string |  |
| `description` | string |  |
| `characters` | string[] |  |
| `environment` | string \| null |  |
| `products?` | string[] |  |
| `characterIds?` | string[] | The reference each name above means, by id (empty where no reference has that name); kept by the editor, see services/referenceLinks. |
| `environmentId?` | string |  |
| `productIds?` | string[] |  |
| `shotTypePresetId?` | string |  |
| `lightingPresetId?` | string |  |
| `compositionPresetId?` | string | How the frame is built (rule of thirds, leading lines ...): an id of data/compositionData (Release 2). |
| `audioPolicy?` | import('./services/audioPolicy').AudioPolicy | What sound this shot may have (set per shot, scene or project); see services/audioPolicy. Auto follows the scene, then the project. |
| `musicSource?` | import('./services/musicSource').MusicSource | Where this shot's music and sound effects come from (set per shot, scene or film); see services/musicSource. Auto follows the scene, then the film. |
| `videoResolution?` | import('./config/videoResolutions').VideoResolution | The size this shot's clip is made at; it wins over the project's. Empty: follow the project, then the engine's default (plan 54). |
| `eyelinePresetId?` | string | Where the subject looks: an id of data/eyelineData (Release 3). |
| `screenSideId?` | string | Which side of the frame the subject is on: an id of data/eyelineData (Release 3). |
| `focusDistanceM?` | number | Distance to the point in focus, in metres (Release 3). Added to the picture prompt as words. |
| `weatherPresetId?` | string | Weather or atmosphere in the shot: an id of data/weatherData (Release 2). |
| `focalLengthMm?` | number | A focal length in mm written as a number; used in the picture prompt when no lens preset is chosen. |
| `apertureStop?` | number | An aperture as an f-stop number (for example 1.8); adds a depth-of-field phrase to the picture prompt. |
| `cameraAngle?` | string |  |
| `visualTriggers?` | string[] |  |
| `imageUrl?` | string |  |
| `imageVersions?` | string[] |  |
| `archivedImageVersions?` | string[] | Pictures archived off the Shot & Take Manager's take grid; not shown with imageVersions, never deleted (plan 101). |
| `relightSettings?` | RelightSettings |  |
| `relightModel?` | 'gemini' \| 'replicate' \| 'veo-studio' |  |
| `startFrameUrl?` | string |  |
| `endFrameUrl?` | string |  |
| `sketchUrl?` | string |  |
| `frameChain?` | import('./services/frameChain').ShotFrameChain | Auto-chain frames (plan 58): the shot's own choice; absent follows the chain. |
| `chainedFromShotId?` | string | Set when startFrameUrl is a frame taken from another shot's clip: which shot (its shotId), and which take of it. |
| `chainedFromTake?` | number |  |
| `aiFeedback?` | string |  |
| `cinematographyCritique?` | CinematographyCritique |  |
| `chainParts?` | { key: string; mediaIds: string[] } | The paid clips of a long shot that did not finish, kept in Media to be used again. |
| `videoUrl?` | string |  |
| `videoVersions?` | string[] |  |
| `archivedVideoVersions?` | string[] | Clips archived off the Shot & Take Manager's take grid; not shown with videoVersions, never deleted (plan 101). |
| `cameraPresetId?` | string |  |
| `lensPresetId?` | string |  |
| `cameraYaw?` | number |  |
| `cameraPitch?` | number |  |
| `angleKeepEverything?` | boolean |  |
| `contextReferences?` | ShotContextReference[] |  |
| `usePreviousShotContext?` | boolean |  |
| `motionPrompt?` | string |  |
| `motionPromptIsGenerating?` | boolean |  |
| `directorPersonaOverride?` | string |  |
| `outfitSelections?` | Record<string, string> |  |
| `motionReferenceUrl?` | string |  |
| `cameraMovementPreset2?` | string | The movement that follows cameraMovementPreset in the same shot ("then ..."); empty or unset when the shot has one movement (APP-190). |
| `cameraMovementPreset?` | string |  |
| `focusStyle?` | string | Camera-feel controls (APP-187, APP-190): option ids from src/data/cameraFeel.ts; empty or 'none' is Auto. |
| `cameraStability?` | string |  |
| `cameraPace?` | string |  |
| `motionControlMode?` | 'std' \| 'pro' |  |
| `motionControlOrientation?` | 'image' \| 'video' |  |
| `motionControlKeepSound?` | boolean |  |
| `multiFrameShotNumbers?` | Array<number \| null> |  |
| `openPoseSourceUrl?` | string |  |
| `openPoseReferenceUrl?` | string |  |
| `openPoseIsGenerating?` | boolean |  |
| `voiceoverText?` | string |  |
| `voiceCharacterId?` | string |  |
| `voiceChangerEnabled?` | boolean |  |
| `voiceSource?` | 'auto' \| 'model' \| 'provider' \| 'none' | This shot's own voice source; unset follows the project's. |
| `dialogueVoice?` | 'auto' \| 'recording' \| 'change' \| 'speaks' | This shot's own choice of how its on-screen character gets their voice; unset follows the film's (plan 57). |
| `aiChange?` | AiChangeRecord | Set once a take of this shot was changed by an AI model that alters a person (lip sync, character swap); every clip made from the shot carries it into the export. |
| `voiceoverUrl?` | string |  |
| `voiceoverVersions?` | string[] |  |
| `archivedVoiceoverVersions?` | string[] | Voiceover takes archived off the Shot & Take Manager's take grid; not shown with voiceoverVersions, never deleted (plan 102). |
| `shotManagerNote?` | string | Free-text note on this shot, for the Shot & Take Manager page (plan 102, inspired by shotbase). |
| `shotManagerCaption?` | string | Free-text caption shown with the in-use picture or clip on the Shot & Take Manager page (plan 102). |
| `voiceoverIsGenerating?` | boolean |  |
| `speakerType?` | 'narrator' \| 'character' | Who is speaking the voiceover: a narrator with no on-screen presence, or an on-screen character. |
| `voiceoverDurationSeconds?` | number | Planned voiceover length before the shot is placed on the Timeline (where clip duration becomes authoritative). |
| `clipSeconds?` | number | Seconds this one shot is filmed for (APP-933). Empty: the Filming step's Seconds setting. The model snaps it to a length it offers. |
| `keyMessage?` | string | The scene's pedagogical/thematic point — for planning only, not rendered into any generation prompt. |
| `qa?` | import('./services/shotChecks').ShotQa | Result of the last frame and clip checks: what needs a look, and why. |
| `textCardMode?` | 'app' \| 'model' | Title and chapter cards: 'app' (default) paints only the background and draws the words as a text clip; 'model' lets the image model write them. |
| `cardPlate?` | boolean | The picture was made as an empty background plate for an app card (nothing written on it). Unknown for older pictures. |
| `audioRemoved?` | boolean | The sound was removed from this shot's clip file (the original is kept next to it as .with-audio). |
| `filmedNoMusic?` | boolean | The clip was filmed with the prompt asking the video model for no music (plan 70), so it is not asked whether to keep the model's music. |
| `leaveOut?` | string | What the picture of this shot must not show, written as things (`text, a logo`); added to the picture prompt as "Do not include: ..." (APP-248). |
| `musicCue?` | string | Planned music for this shot (a note for the edit, not sent to any generator). |
| `sfxCue?` | string | Planned sound effects and ambience for this shot (a note for the edit). |
| `plannedTransition?` | string | Planned transition into the next shot, e.g. "cross fade, 1 s" (a note for the edit). |
| `creativeDNAOverride?` | CreativeDNAShotOverride |  |
| `continuityRefinedPrompt?` | string |  |
| `continuityRefinedFor?` | string | The settings the refined prompt was made with; another look and it is not used. |
| `continuityRefinementSummary?` | string |  |
| `continuityRefinementPasses?` | number |  |
| `filmingContinuityRefinedPrompt?` | string |  |
| `filmingContinuityRefinementSummary?` | string |  |
| `filmingContinuityRefinementPasses?` | number |  |
| `continuityReview?` | ShotContinuityReview |  |
| `videoReviews?` | ShotVideoReview[] | Video reviews, one per reviewed take (matched by videoUrl). |
| `videoTakeComparison?` | ShotVideoTakeComparison | Latest side-by-side comparison of the takes. |
| `analysisNotes?` | string[] |  |
| `burstFrame?` | { prompt: string; aspectRatio?: string; updatedAt?: string; source?: 'start-frame' \| 'references'; references?: Array<{ id: string; name: string; imageUrl: string; kind?: string; source: 'concept' \| 'upload' \| 'shot' }>; } | Reference images sent with the start frame (models that take several images); names are locked in the prompt. |

> 11 internal state fields are not listed here. See generated/PRODUCTION_BIBLE_MASTER.md, section 2.
<!-- END GENERATED: shot-fields -->

### timeline-fields

<!-- BEGIN GENERATED: timeline-fields -->
#### `TimelineClip`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `mediaId` | string |  |
| `trackId` | string |  |
| `start` | number |  |
| `end` | number |  |
| `duration` | number |  |
| `speed` | number |  |
| `speedRamp?` | { from: number; to: number; ease: 'linear' \| 'ease-in' \| 'ease-out' } | Speed ramp (video clips): the speed changes from `from` to `to` across the clip's source, shaped by `ease`. When set it replaces `speed` for the picture; the sound of a ramped clip is muted (audio cannot follow a changing speed). See electron/speed-ramp.js and src/utils/speedRamp.ts. |
| `sourceIn?` | number |  |
| `sourceOut?` | number |  |
| `volume?` | number |  |
| `blendMode?` | 'normal' \| 'screen' \| 'overlay' \| 'multiply' \| 'darken' \| 'lighten' \| 'color-dodge' \| 'soft-light' \| 'difference' |  |
| `effect` | EffectType \| null |  |
| `effects?` | ClipEffectLayer[] |  |
| `filters?` | ClipFilters |  |
| `fxStack?` | import('./fx/types').FxStack | GPU effect stack (Buckswood Post Plugins FX / OFX), rendered before transform and CSS looks. |
| `transitionOut?` | { type: TransitionType; duration: number; } |  |
| `textConfig?` | { content: string; font: string; size: number; color: string; position: 'center' \| 'top-left' \| 'top-center' \| 'top-right' \| 'bottom-left' \| 'bottom-center' \| 'bottom-right'; autoContrast?: boolean; motionPreset?: Exclude<TitleMotionPreset, 'clear'> \| null; background?: { enabled?: boolean; color: string; opacity: number; paddingX: number; paddingY: number; radius: number; style?: 'plate' \| 'lower-third-bar'; }; } |  |
| `subtitleSegment?` | { groupId: string; sourceClipId: string; segmentIndex: number; startOffset: number; endOffset: number; words: SubtitleWordTiming[]; transcriptionProvider?: string; transcriptionModelId?: string; languageCode?: string; } |  |
| `transform?` | { scale: number; opacity: number; position: { x: number; y: number }; rotation?: number; } | Degrees, clockwise, around the clip centre (preview + FX bake; optional for older projects). |
| `keyframes?` | Keyframe[] |  |
| `chromaKey?` | { color: string; tolerance: number; } |  |
| `kenBurns?` | KenBurnsConfig |  |
| `disabled?` | boolean | Clip disabled (Resolve "D"): stays on the timeline, skipped by playback and export. Missing = enabled. |
<!-- END GENERATED: timeline-fields -->

### presets

<!-- BEGIN GENERATED: presets -->
#### Camera (cameraPresetId) — `CAMERA_PRESET_OPTIONS`
> Not found in `src/data/shotPresetIds.ts`.

#### Lens (lensPresetId) — `LENS_PRESET_OPTIONS`
> Not found in `src/data/shotPresetIds.ts`.

#### Shot type (shotTypePresetId) — `SHOT_TYPE_PRESET_OPTIONS`
| id | label |
|---|---|
| closeup | Close Up |
| extreme_closeup | Macro / Extreme Close Up |
| medium | Medium Shot |
| full_body | Full Body |
| ots | Over The Shoulder |
| wide | Wide Shot |
| extreme_wide | Extreme Wide |
| low_angle | Low Angle |
| overhead | Overhead |
| b_roll | Detail / B-Roll |
| cowboy | Cowboy Shot |
| pov | Point of View |
| dutch | Dutch Angle |
| high_angle | High Angle |
| worms_eye | Worm's Eye View |
| rack_focus | Rack Focus |
| dolly_zoom | Dolly Zoom |
| tracking | Tracking Shot |
| panning | Panning Shot |
| tilt | Tilt Shot |
| establishing | Establishing Shot |
| medium_closeup | Medium Close-Up |
| big_closeup | Big Close-Up |
| medium_long | Medium Long Shot |
| two_shot | Two-Shot |
| group | Group Shot |
| profile | Profile Shot |
| insert | Insert Shot |
| reaction | Reaction Shot |
| environmental_portrait | Environmental Portrait |
| frame_within_frame | Frame Within Frame |
| dirty_single | Dirty Single |
| knee_level | Knee-Level Camera |
| waist_level | Waist-Level Camera |

Source: `src/data/shotPresetIds.ts`

#### Lighting (lightingPresetId) — `LIGHTING_PRESET_OPTIONS`
| id | label |
|---|---|
| golden | Golden Hour |
| studio | Studio |
| cinematic | Cinematic Warm |
| neon | Neon / Cyberpunk |
| dramatic | Dramatic / Low Key |
| fantasy | Fantasy / Ethereal |
| natural | Natural / Window |
| rembrandt | Rembrandt |
| split | Split Lighting |
| butterfly | Butterfly |
| rim | Rim Lighting |
| silhouette | Silhouette |
| practical | Practical |
| volumetric | Volumetric |
| biolum | Bioluminescence |
| candle | Candlelight |
| hard | Hard Light |
| blue_hour | Blue Hour |
| chiaroscuro | Chiaroscuro |
| soft_mist | Soft Mist |
| even_daylight | Even Daylight |
| overcast | Overcast Light |
| sunrise | Sunrise / Dawn |
| sunset | Sunset / Dusk |
| moonlight | Moonlight |
| tungsten | Tungsten Light |
| fluorescent | Fluorescent Light |
| spotlight | Spotlight |
| high_key | High-Key Lighting |
| firelight | Firelight |
| color_gel | Colored Gel Lighting |
| loop | Loop Lighting |
| top | Top Lighting |
| underlight | Underlighting |
| bounce | Bounce Lighting |
| diffused | Diffused Light |
| direct_flash | Direct Flash |
| strobe | Strobe Lighting |
| laser | Laser Lighting |

Source: `src/data/shotPresetIds.ts`

#### Camera movement (cameraMovementPreset) — `CAMERA_MOVEMENT_PRESETS`
| id | label | prompt | group | note | caveat |
|---|---|---|---|---|---|
| none | No Movement |  | Still |  |  |
| zoom-in | Zoom In | slow zoom in | Push and pull |  |  |
| zoom-out | Zoom Out | slow zoom out | Push and pull |  |  |
| dolly-in | Dolly In | slow dolly in | Push and pull |  |  |
| dolly-out | Dolly Out | slow dolly out | Push and pull |  |  |
| crash-zoom | Crash Zoom | crash zoom, very fast abrupt zoom in on the subject | Push and pull |  |  |
| snap-zoom | Snap Zoom | snap zoom, quick abrupt zoom toward the subject | Push and pull |  |  |
| whip-zoom | Whip Zoom | whip zoom, rapid energetic zoom change | Push and pull |  |  |
| pull-back-reveal | Pull Back Reveal | camera pulls back to reveal the surroundings outside the first frame | Push and pull |  |  |
| pan-left | Pan Left | smooth pan left | Pan and tilt |  |  |
| pan-right | Pan Right | smooth pan right | Pan and tilt |  |  |
| pan-up | Pan Up | smooth pan up | Pan and tilt |  |  |
| pan-down | Pan Down | smooth pan down | Pan and tilt |  |  |
| tilt-up | Tilt Up | gentle tilt up | Pan and tilt |  |  |
| tilt-down | Tilt Down | gentle tilt down | Pan and tilt |  |  |
| whip-pan | Whip Pan | whip pan, extremely fast pan with strong motion blur | Pan and tilt |  |  |
| pan-reveal | Pan Reveal | horizontal pan that uncovers the subject as the camera turns | Pan and tilt | Tested with VEO Studio: the camera turned only slightly, from a close-up and from a high wide frame. |  |
| tilt-reveal | Tilt Reveal | camera tilts vertically to reveal what lies above the starting frame | Pan and tilt |  |  |
| truck-left | Truck Left | camera truck left | Side, arc and orbit |  |  |
| truck-right | Truck Right | camera truck right | Side, arc and orbit |  |  |
| orbit | Orbit | slow orbital move around subject | Side, arc and orbit |  |  |
| arc-left | Arc Left | camera arcs left around the subject on a curved path | Side, arc and orbit |  |  |
| arc-right | Arc Right | camera arcs right around the subject on a curved path | Side, arc and orbit |  |  |
| orbit-reveal | Orbit Reveal | camera arcs around the subject, revealing hidden details and the scenery behind | Side, arc and orbit |  |  |
| orbit-clockwise | Orbit Clockwise | camera orbits clockwise around the subject in a smooth circular path, subject stays centered | Side, arc and orbit | Tested with VEO Studio: followed once, the camera circles the subject. Clockwise as seen from above (the direction on screen was not measured). The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| orbit-counter-clockwise | Orbit Counter-Clockwise | camera orbits counter-clockwise around the subject in a smooth circular path, subject stays centered | Side, arc and orbit | Tested with VEO Studio: followed once, the camera circles the subject the opposite way to Orbit Clockwise. Counter-clockwise as seen from above. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| orbit-quarter | Orbit Quarter Circle | camera orbits around the subject for about a quarter of a circle, ending at the subject's side | Side, arc and orbit | Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| orbit-half | Orbit Half Circle | camera orbits around the subject for about half a circle, ending on the opposite side | Side, arc and orbit | Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| spiral-up | Spiral Up | camera circles the subject while rising in a spiral, looking down more as it climbs | Side, arc and orbit | Tested with VEO Studio: followed once, the camera rises toward an overhead view, with some roll; it can end steeper than a gentle spiral. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| spiral-in | Spiral In | camera spirals inward, circling the subject and moving steadily closer | Side, arc and orbit | Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries. |  |
| parallax | Parallax | parallax camera move, foreground and background shift at different speeds for depth | Side, arc and orbit |  |  |
| crane-up | Crane Up | crane up, camera rises smoothly, revealing more of the scene | Vertical and aerial |  |  |
| crane-down | Crane Down | crane down, camera descends smoothly toward the subject | Vertical and aerial | Tested with VEO Studio: from a close-up portrait there was no clear descent, from a high wide frame it came down to street level. | needs a high or wide frame |
| jib-up | Jib Up | jib up, camera sweeps upward in a gentle arc | Vertical and aerial |  |  |
| jib-down | Jib Down | jib down, camera sweeps downward in a gentle arc | Vertical and aerial |  |  |
| pedestal-up | Pedestal Up | pedestal up, camera rises straight up, viewing direction unchanged | Vertical and aerial |  |  |
| pedestal-down | Pedestal Down | pedestal down, camera lowers straight down, viewing direction unchanged | Vertical and aerial |  |  |
| aerial-rise | Aerial Rise | aerial rise, drone climbs to reveal a wider view of the location | Vertical and aerial |  |  |
| aerial-descent | Aerial Descent | aerial descent, drone descends toward the subject | Vertical and aerial | Tested with VEO Studio: from a close-up portrait the frame barely changed, from a high wide frame it came down to street level behind the subject. | needs a high or wide frame |
| drone-top-down | Drone Top-Down Tracking | drone tracks the subject from directly above, camera pointing straight down, top-down view | Vertical and aerial | Tested with VEO Studio: followed once from a close eye-level frame, the camera rose and tilted to a straight-down view of the street; the subject ended at the bottom edge of the frame, not centred under the camera. |  |
| drone-flyover | Drone Flyover | drone flies forward low over the landscape, ground passing below, camera looking ahead | Vertical and aerial | Not tested with a video model yet. |  |
| low-angle-rise | Low-Angle Rise | camera starts at a low angle and rises, emphasising the height of the subject | Vertical and aerial |  |  |
| handheld | Handheld | handheld camera, subtle micro jitters | Handheld and shake |  |  |
| camera-shake | Camera Shake | noticeable camera shake, impact vibration | Handheld and shake |  |  |
| fpv-drone | FPV Drone | fast FPV drone flight through the location, agile swooping movement | Handheld and shake |  |  |
| fpv-dive | FPV Dive | FPV drone dives steeply toward the subject, fast descent, then levels out | Handheld and shake | Tested with VEO Studio: only partly followed in two tries; one drew a drone into the frame with blur, the other rose to a top-down view instead of diving. |  |
| fpv-gap-pass | FPV Gap Pass | FPV drone flies fast through a narrow gap between two objects, then opens out on the far side | Handheld and shake | Not tested with a video model yet. The model may not keep the path clear of the objects. |  |
| fpv-close-pass | FPV Close Pass | FPV drone sweeps past the subject at close range, fast, then flies on | Handheld and shake | Not tested with a video model yet. The model may not keep the path clear of the subject. |  |
| shoulder-follow | Shoulder Follow | shoulder-mounted camera follows the subject, natural slight sway | Handheld and shake | Tested with VEO Studio: the frame stayed almost still in two tries (a close-up and a view from behind the subject). |  |
| snorricam | Snorricam | snorricam, camera fixed to the actor and facing them, face steady while the background moves | Handheld and shake |  |  |
| side-tracking | Side Tracking | side tracking shot, camera travels parallel to the subject keeping a side view | Tracking and follow |  |  |
| backward-tracking | Backward Tracking | camera moves backward facing the subject, keeping pace as they walk toward it | Tracking and follow |  |  |
| forward-tracking | Forward Tracking | camera moves forward in the direction the subject is travelling | Tracking and follow | Tested with VEO Studio: the frame stayed the same from a close-up and drifted forward only slowly from behind the subject. |  |
| lead-shot | Lead Shot | camera travels in front of the moving subject, facing back toward them | Tracking and follow |  |  |
| follow-shot | Follow Shot | camera follows closely behind the moving subject | Tracking and follow |  |  |
| tracking-360 | 360 Tracking | 360 tracking, camera circles the moving subject while keeping them framed | Tracking and follow |  |  |
| slow-motion | Slow Motion | slow motion, the action appears slowed down | Speed and time | Tested with VEO Studio: no measurable change of pace in two tries (a close-up and a wide frame). |  |
| speed-ramp | Speed Ramp | speed ramp, playback shifts between normal speed and slow motion within the shot | Speed and time | Tested with VEO Studio: no measurable change of pace in two tries (a close-up and a wide frame). |  |
| time-lapse | Time-lapse | time-lapse, rapid playback of change over a long period | Speed and time |  |  |
| hyperlapse | Hyperlapse | hyperlapse, camera glides forward through the scene in fast time-lapse | Speed and time |  |  |
| bullet-time | Bullet Time | bullet time, action nearly frozen while the camera moves around the subject | Speed and time | Tested with VEO Studio: the camera orbits, but nothing freezes. |  |
| pov-hands | POV Hands in Frame | first-person view, the viewer's own hands visible at the bottom of the frame | POV and subjective | Tested with VEO Studio: followed once, the viewer hands stay in the bottom of the frame; the camera itself hardly moves. |  |
| pov-walking | POV Walking | first-person view walking forward, natural head bob, hands not visible | POV and subjective | Tested with VEO Studio: not followed, the shot stayed third-person with a slow creep toward the subject and no steps. |  |
| pov-driving | POV Driving | first-person view from the driver seat, hands on the wheel, road ahead through the windshield | POV and subjective | Not tested with a video model yet. |  |
| pov-visor | POV Through a Visor | first-person view through a helmet visor, curved glass edges and faint reflections at the frame border | POV and subjective | Not tested with a video model yet. |  |
| pov-swimming | POV Swimming | first-person swimming view, water line rising and falling across the frame, arms entering the water | POV and subjective | Not tested with a video model yet. |  |
| pov-handlebars | POV Over the Handlebars | first-person view over the handlebars of a bike, hands on the grips, road ahead | POV and subjective | Not tested with a video model yet. |  |
| pov-peephole | POV Peephole | view through a door peephole, circular fisheye frame with dark edges, distorted wide view | POV and subjective | Not tested with a video model yet. |  |
| pov-binoculars | POV Binoculars | view through binoculars, two overlapping round frames with dark edges, magnified slightly shaky image | POV and subjective | Not tested with a video model yet. |  |
| pov-night-vision | Night-Vision Look | night-vision look, green-tinted grainy image, bright light sources bloom, dark shadows | POV and subjective | Tested with VEO Studio: followed once, green grainy look with bright blooms. |  |
| pov-thermal | Thermal Look | thermal imaging look, false-colour heat image, warm bodies bright against a cool background | POV and subjective | Not tested with a video model yet. |  |
| pov-bodycam | Bodycam | chest-mounted body camera view, wide lens, rough sway as the wearer moves, low-fidelity video look | POV and subjective | Not tested with a video model yet. |  |
| pov-dashcam | Dashcam | fixed dashboard camera view through the windshield, road ahead, wide lens, steady and slightly compressed | POV and subjective | Not tested with a video model yet. |  |

Source: `src/data/shotPresetIds.ts`

#### Focus (focusStyle) — `FOCUS_OPTIONS`
| id | label | prompt | note |
|---|---|---|---|
| NONE | NONE | NONE | NONE |
| shallow | Shallow depth of field | shallow depth of field, the subject sharp and the background softly blurred |  |
| deep | Deep focus | deep focus, foreground and background both sharp |  |
| soft | Soft focus | soft focus, a gentle glow and low contrast |  |
| rack-subject | Rack focus to the subject | the focus shifts from the blurred foreground to the sharp subject | Many video models cannot change focus inside one clip. Test before relying on it. |
| pull-between | Focus pull between two subjects | the focus pulls from the first subject to the second | Many video models cannot change focus inside one clip. Test before relying on it. |
| held | Focus held on the subject | focus stays locked on the subject the whole time, no focus hunting or breathing |  |

Source: `src/data/cameraFeel.ts`

#### Camera stability (cameraStability) — `STABILITY_OPTIONS`
| id | label | prompt | note |
|---|---|---|---|
| NONE | NONE | NONE | NONE |
| locked | Locked-off tripod | locked-off camera on a tripod, completely steady frame |  |
| gimbal | Smooth gimbal | smooth gimbal motion, floating and free of jitter |  |
| subtle-handheld | Subtle handheld | subtle handheld, slight natural sway |  |
| strong-handheld | Strong handheld | strong handheld, energetic and shaky, the operator is moving |  |
| found-footage | Found-footage shake | raw found-footage handheld, rough and unsteady shake | Strong shake can blur faces and details in some models. |

Source: `src/data/cameraFeel.ts`

#### Camera pace (cameraPace) — `PACE_OPTIONS`
| id | label | prompt | note |
|---|---|---|---|
| NONE | NONE | NONE | NONE |
| very-slow | Very slow | the camera moves very slowly and smoothly | Too slow can come out as almost no movement. |
| slow | Slow | the camera moves slowly |  |
| steady | Steady | the camera moves at a steady, even speed |  |
| brisk | Brisk | the camera moves briskly |  |
| fast | Fast | the camera moves fast |  |
| very-fast | Very fast | the camera moves very fast, with urgency |  |

Source: `src/data/cameraFeel.ts`

#### Composition (compositionPresetId) — `COMPOSITION_PRESETS`
| id | label | aliases | prompt | group |
|---|---|---|---|---|
| rule_of_thirds | Rule of Thirds | thirds, third lines | composed on the rule of thirds, the subject placed on a third line | balance |
| centered | Centered | center, centre, centred, central | subject centered in the frame | balance |
| symmetrical | Symmetrical | symmetry, one-point symmetry | strictly symmetrical composition, mirrored left and right | balance |
| golden_ratio | Golden Ratio | golden spiral, fibonacci | composed on the golden ratio spiral | balance |
| leading_lines | Leading Lines | lines lead, converging lines | strong leading lines draw the eye to the subject | depth |
| layered_depth | Foreground / Midground / Background | layers, layered, depth layers, foreground interest | layered depth with a clear foreground, midground and background | depth |
| deep_focus | Deep Focus | deep space, everything sharp | deep focus, near and far both sharp | depth |
| frame_within_frame | Frame Within a Frame | natural frame, doorway frame, window frame | the subject seen through a frame within the frame (a doorway, a window or an arch) | framing |
| over_shoulder_foreground | Foreground Obstruction | foreground blur, peeking, obscured foreground | out-of-focus foreground element partly framing the subject | framing |
| negative_space | Negative Space | empty space, breathing room, minimalist | generous negative space around a small subject | space |
| headroom_tight | Tight Framing | tight, cropped, tight crop | tight framing that crops close around the subject | space |
| looking_room | Looking Room | lead room, nose room, eyeline space | extra space in front of the subject in the direction they look | space |
| low_horizon | Low Horizon | big sky, sky heavy | low horizon line with a large sky | space |
| high_horizon | High Horizon | ground heavy, land heavy | high horizon line with a large foreground | space |

Source: `src/data/compositionData.ts`

#### Weather (weatherPresetId) — `WEATHER_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| clear | Clear Sky | sunny, fair, blue sky | clear sky, dry air |
| overcast | Overcast | cloudy, grey sky, gray sky | overcast sky, flat soft daylight |
| light_rain | Light Rain | drizzle, rain, shower | light rain falling, wet surfaces catching reflections |
| heavy_rain | Heavy Rain | downpour, pouring rain, monsoon | heavy rain, dense streaks of water, soaked surfaces |
| storm | Storm | thunderstorm, stormy, lightning | storm weather, dark churning clouds, gusting wind |
| fog | Fog | foggy, mist, misty | thick fog softening the distance |
| haze | Haze | hazy, dust haze, smog | warm atmospheric haze, soft contrast in the distance |
| snow | Snowfall | snowing, snowy, falling snow | snow falling gently, cold muted air |
| blizzard | Blizzard | whiteout, snowstorm | blizzard, driving snow and low visibility |
| wind | Windy | gale, breezy, gusts | strong wind moving hair, cloth and foliage |
| dust | Dust / Sandstorm | sandstorm, dusty, desert wind | dust and sand blowing through the air |
| heat_shimmer | Heat Shimmer | heat haze, mirage, scorching | heat shimmer rising from the ground, harsh dry light |
| after_rain | After the Rain | petrichor, wet after rain, puddles | just after rain, puddles and dripping leaves, clearing clouds |
| smoke | Smoke / Smoky Air | smoky, smoke filled, burning | smoke drifting through the air, light shafts catching it |

Source: `src/data/weatherData.ts`

#### Eyeline (eyelinePresetId) — `EYELINE_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| direct | Direct to Camera | to camera, at camera, looking at the lens, breaking the fourth wall, fourth wall | looking straight into the lens |
| off_left | Off Camera Left | looking left, eyeline left, frame left eyeline | eyeline directed off camera to the left |
| off_right | Off Camera Right | looking right, eyeline right, frame right eyeline | eyeline directed off camera to the right |
| up | Looking Up | upward gaze, eyes up, gazing up | eyes raised, looking up and out of frame |
| down | Looking Down | downcast, eyes down, lowered gaze | eyes lowered, looking down |
| away | Looking Away | avoiding eye contact, turned away, gazing away | looking away from the camera, avoiding the lens |
| at_subject | At Another Character | at other character, at scene partner, looking at the other, exchange of looks | looking at another character just off camera |

Source: `src/data/eyelineData.ts`

#### Screen side (screenSideId) — `SCREEN_SIDE_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| left | Frame Left | screen left, left of frame, on the left | subject on the left side of the frame |
| center | Frame Center | screen center, centre, middle, center of frame | subject in the middle of the frame |
| right | Frame Right | screen right, right of frame, on the right | subject on the right side of the frame |

Source: `src/data/eyelineData.ts`

#### Audio policy (audioPolicy) — `AUDIO_POLICIES`
| id | label | hint |
|---|---|---|
| auto | Automatic (as the shot needs) | Keeps today's behaviour: the model makes sound where the model setting says so. With Recorded voiceover, it follows "Clip sound under the narration" on the Filming page. |
| narration-only | Narration only | Only the recorded narration is heard; the video model makes no sound, and a clip that has some anyway is cleared after filming (desktop app). |
| ambience-only | Ambience only (may still contain some music) | Room sound and effects from the video model, with no voice and no music. Video models have no "effects but no music" switch, so this rests on the prompt and a clip may still have some music. |
| dialogue-only | Dialogue only | Spoken lines and natural room sound; no music. |
| no-music | No music | Sound from the model is allowed but the prompt says no music or score. |
| silent | Silent | No sound from the model at all: a clip that has some anyway is cleared after filming (desktop app). |
| model-audio | Model sound on | The video model makes the sound it is able to. |

Source: `src/services/audioPolicy.ts`

#### Director personas (directorPersona) — `DIRECTOR_PERSONA_IDS`
`none`, `large-format-realist`, `kinetic-dialogue`, `symmetric-pastel`, `classic-suspense`, `warm-adventure`, `lucas`, `custom`

#### Production formats (productionFormat) — `PRODUCTION_FORMATS`
| id | label | tagline | description | aspectRatio | videoAspectRatio | shotDuration | lookSuffix | colorPresetId | preferredImageModels | preferredVideoModels | emphasisPhases | tips |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| feature | Feature / Series | Long-form narrative | Widescreen, scene-driven storytelling with a full script-to-storyboard-to-filming loop. | 235:100 | 21:9 | 6 | anamorphic 2.39:1 widescreen, cinematic film look, ARRI Alexa colour science, natural skin tones, shallow depth of field | warm-film | seedream-v5-pro-fal, gpt-image-2-fal, seedream | seedance-25-i2v-fal, kling-v3-pro-i2v-fal, veo | script, director, storyboard, filming, review | Lock the script and director treatment before generating shots., Use the Scene Wall for anything longer than 20 scenes. |
| short | Short film | Festival-ready 16:9 | Compact narrative with a handful of scenes and strong visual identity. | 16:9 | 16:9 | 5 | 16:9 cinematic, filmic contrast, 35mm lens, natural skin tones | punchy | seedream-v5-pro-fal, seedream, gpt-image-2-fal | seedance-25-i2v-fal, kling-v3-pro-i2v-fal, veo | script, concept, storyboard, filming | Keep to one look preset for the whole film. |
| microdrama | Microdrama | Vertical episodic, 9:16 | Mobile-first episodes of 60 to 120 seconds with hooks every few seconds, glossy casting and a clean, flattering skin-tone look. | 9:16 | 9:16 | 4 | vertical 9:16 framing for mobile, glossy microdrama look, ARRI Alexa skin tones, soft beauty lighting, high production value, crisp modern styling | warm-film | seedream-v5-pro-fal, nano-banana-2-fal, gpt-image-2-fal | seedance-25-i2v-fal, kling-v3-pro-i2v-fal, seedance-2-fal | script, concept, storyboard, filming, marketing | Open every episode with a hook in the first three seconds and end on a cliffhanger., Cast with the character suffix so leads stay consistent across episodes., Storyboard in 9:16; the Video page defaults to vertical for this format. |
| commercial | Commercial | Product-led, 15–60 s | Brand and product spots where the hero object, tagline and end card matter most. | 16:9 | 16:9 | 3 | polished commercial look, studio-grade product lighting, clean highlights, crisp detail | punchy | gpt-image-2-fal, seedream-v5-pro-fal, ideogram-v4-fal | veo, seedance-25-i2v-fal, kling-v3-pro-i2v-fal | concept, storyboard, filming, marketing | Generate the end card with Ideogram or GPT Image for clean typography. |
| music-video | Music video | Beat-driven visuals | Performance and concept footage cut to the track, with bold looks and fast rhythm. | 16:9 | 16:9 | 3 | stylised music video look, bold colour, dynamic camera, high contrast | teal-orange | krea-2-large-fal, seedream-v5-pro-fal | seedance-25-ref-fal, kling-o3-pro-fal | concept, storyboard, filming | Use Auto Cut with beat detection once the track is on the timeline. |
| documentary | Documentary | Observational, natural | Interview and b-roll driven pieces with a restrained, natural look. | 16:9 | 16:9 | 8 | documentary realism, available light, handheld feel, natural colour | lifted-matte | nano-banana-2-fal, seedream-v5-pro-fal | veo, wan-v27-i2v-fal | script, storyboard, filming, review | Silence removal in Auto Cut is tuned for interviews. |
| social | Social clip | Short vertical or square | Quick social-first clips and stills with punchy pacing. | 9:16 | 9:16 | 3 | social-first vertical framing, bright punchy look, crisp detail | punchy | nano-banana-2-fal, krea-2-turbo-fal | seedance-25-t2v-fal, happy-horse-i2v-fal | concept, filming, marketing | Export in 9:16 from Deliver; captions come from the Titles panel. |
| explainer | Explainer / Educational | Narration-led teaching | Clear, structured explainer or educational pieces — narration-driven visuals illustrating one idea per beat. | 16:9 | 16:9 | 6 | clean educational illustration style, bright even lighting, clear uncluttered composition, legible focal subject | punchy | nano-banana-2-fal, seedream-v5-pro-fal, gpt-image-2-fal | veo, seedance-25-i2v-fal | script, concept, storyboard, filming | One idea per shot keeps narration and visuals in sync., Use the Avatar tool if you want an on-camera presenter. |
| audiobook | Audiobook / Narrated Story | Narration-first, visuals illustrate | Long-form narration with minimal dialogue scenes; visuals illustrate the story rather than drive it. | 16:9 | 16:9 | 10 | illustrative storybook look, atmospheric lighting, painterly detail, moody evocative mood | lifted-matte | seedream-v5-pro-fal, krea-2-large-fal | veo, wan-v27-i2v-fal | script, concept, storyboard, filming | Longer shot durations suit narration pacing better than fast cuts., Use the Sound tool's Voice tab for the narrator track. |
| animated-series | Animated Series | Stylized episodic animation | Episodic animated storytelling with a consistent stylized look across episodes, distinct from live-action defaults. | 16:9 | 16:9 | 5 | stylized animated series look, consistent flat or cel-shaded rendering, clean bold linework, saturated color palette | punchy | seedream-v5-pro-fal, nano-banana-2-fal | seedance-25-i2v-fal, kling-v3-pro-i2v-fal | script, concept, storyboard, filming, review | Lock character turnarounds early so the style stays consistent across episodes., Pick one visual style preset and keep it for the whole series. |
| podcast | Podcast / Talk Show | Static or two-camera conversation | Conversational interview or talk format — static or two-camera setups, natural lighting, minimal scene changes. | 16:9 | 16:9 | 15 | natural studio talk-show look, soft even lighting, simple clean set background | lifted-matte | nano-banana-2-fal, seedream-v5-pro-fal | veo, wan-v27-i2v-fal | concept, filming, review | Fewer, longer shots suit a conversational format better than fast cuts. |
| corporate | Corporate / Training | Clean, professional, instructional | Internal training or corporate communication videos — clean, professional, instructional pacing. | 16:9 | 16:9 | 6 | clean corporate look, bright professional lighting, modern office or neutral studio setting | punchy | gpt-image-2-fal, nano-banana-2-fal | veo, seedance-25-i2v-fal | script, concept, filming | Keep pacing instructional and unambiguous — one point per shot. |
| game-trailer | Game Trailer / Cinematic | High-intensity cinematic action | High-energy game cinematic or trailer — dramatic lighting, dynamic camera, stylized action. | 21:9 | 16:9 | 3 | cinematic game-trailer look, dramatic high-contrast lighting, dynamic camera angles, stylized action rendering | teal-orange | krea-2-large-fal, seedream-v5-pro-fal | kling-o3-pro-fal, seedance-25-ref-fal | concept, storyboard, filming | Fast cuts and dramatic reveals suit this format; avoid long static shots. |
| arch-viz | Architecture walkthrough | Slow, clean, no people | Walkthroughs and fly-throughs of buildings, interiors and sites: slow camera, true verticals, no characters. | 16:9 | 16:9 | 8 | architectural visualisation, rectilinear wide lens, true verticals, golden hour light, clean uncluttered interiors, no people | lifted-matte | seedream-v5-pro-fal, gpt-image-2-fal | veo, seedance-25-i2v-fal | concept, storyboard, filming, review | Keep verticals straight and the camera slow; one slow dolly or glide per shot., Leave people out unless a figure is needed for scale. |
| travel | Travel | Places, people, journey | Destination films and travel diaries: establishing views, local detail and a clear route from arrival to farewell. | 16:9 | 16:9 | 5 | travel film look, vivid natural colour, golden hour and blue hour light, wide establishing views, authentic local detail | warm-film | nano-banana-2-fal, seedream-v5-pro-fal | veo, seedance-25-i2v-fal | script, storyboard, filming, review | Open each place with a wide establishing shot, then move to detail., Show the route so the viewer knows where they are. |
| devotional | Devotional / Wellness | Calm, reverent, unhurried | Bhajans, prayers, meditation and wellness pieces: soft light, slow pacing and respectful framing. | 16:9 | 16:9 | 8 | serene devotional look, soft warm light, gentle glow, calm slow composition, respectful and reverent framing | warm-film | seedream-v5-pro-fal, nano-banana-2-fal | veo, seedance-25-i2v-fal | script, storyboard, filming | Use long, slow shots and soft dissolves; let the music or chant set the pace., Show sacred figures, symbols and places with respect: no comic or distorted renderings. |

Source: `src/data/productionFormats.ts`

#### Cinematic presets — `CINEMATIC_PRESETS`
| value |
|---|
| p('Portrait and emotion', 'emotional-push-in', 'Emotional push-in', 'medium', 'dolly-in', '85mm', 'A slow push toward a face as the feeling builds.') |
| p('Portrait and emotion', 'micro-push-in', 'Quiet push-in', 'medium_closeup', 'dolly-in', '85mm', 'A small, gentle push for a private moment.') |
| p('Portrait and emotion', 'emotional-pullback', 'Emotional pull-back', 'closeup', 'dolly-out', '85mm', 'Starts on a face and slowly backs away, leaving the person alone in the space.') |
| p('Portrait and emotion', 'romantic-orbit', 'Romantic orbit', 'closeup', 'orbit', '85mm', 'A slow circle around a face in a close frame.') |
| p('Portrait and emotion', 'intimate-handheld', 'Intimate handheld', 'medium_closeup', 'handheld', '50mm', 'Close and slightly alive, like someone standing next to the character.') |
| p('Power and hero', 'power-reveal', 'Power reveal', 'low_angle', 'dolly-in', '24mm', 'Low camera pushing in on a figure who takes up the frame.') |
| p('Power and hero', 'low-angle-orbit', 'Low-angle orbit', 'low_angle', 'orbit', '35mm', 'Circles a figure from below to make them look monumental.') |
| p('Power and hero', 'hero-360', 'Hero 360', 'medium', 'tracking-360', '35mm', 'The camera circles a moving subject and keeps them framed.') |
| p('Power and hero', 'warrior-arc', 'Warrior arc', 'low_angle', 'arc-right', '28mm', 'A curved move in toward a ready, confident figure.') |
| p('Reveal and scale', 'epic-landscape-reveal', 'Epic landscape reveal', 'extreme_wide', 'crane-up', '24mm', 'Rises over the horizon to show how large the place is.') |
| p('Reveal and scale', 'pull-back-reveal', 'Pull-back reveal', 'wide', 'pull-back-reveal', '28mm', 'Backs away to show what surrounds the first frame.') |
| p('Reveal and scale', 'ground-to-sky', 'Ground to sky', 'low_angle', 'tilt-up', '20mm', 'Starts low and tilts up to a tall building, tree or sky.') |
| p('Reveal and scale', 'ground-to-rise', 'Ground to rise', 'wide', 'pedestal-up', '28mm', 'The camera lifts straight up from the ground to see over what blocked the view.') |
| p('Reveal and scale', 'symmetrical-push', 'Symmetrical push', 'wide', 'dolly-in', '24mm', 'A centred push through a hall, gate or corridor. Say "centred, symmetrical" in the motion text.') |
| p('Reveal and scale', 'corridor-retreat', 'Corridor retreat', 'wide', 'dolly-out', '24mm', 'Backs away down a corridor or street, centred.') |
| p('Follow and chase', 'suspense-follow', 'Suspense follow', 'medium', 'follow-shot', '35mm', 'Close behind a walking character, who stays slightly ahead of the camera.') |
| p('Follow and chase', 'action-chase', 'Action chase', 'full_body', 'follow-shot', '28mm', 'Follows a running figure from behind. Add "handheld" in the motion text for more roughness.') |
| p('Follow and chase', 'side-tracking-walk', 'Side-tracking walk', 'full_body', 'side-tracking', '40mm', 'Travels beside a walking character, keeping a side view.') |
| p('Follow and chase', 'lead-shot-approach', 'Lead shot', 'medium', 'lead-shot', '35mm', 'Moves in front of a walking character and faces back at them.') |
| p('Nature and aerial', 'aerial-rise-reveal', 'Aerial rise reveal', 'extreme_wide', 'aerial-rise', '24mm', 'A drone-style climb that opens up the whole location.') |
| p('Nature and aerial', 'aerial-orbit', 'Aerial orbit', 'extreme_wide', 'orbit', '24mm', 'Circles a landmark or landscape feature from above.') |
| p('Nature and aerial', 'drone-flythrough', 'Drone fly-through', 'extreme_wide', 'fpv-drone', '20mm', 'A fast swooping flight through a location. Not yet tested here, so it may need a retry.') |
| p('Nature and aerial', 'river-journey', 'River journey', 'wide', 'side-tracking', '28mm', 'A low sideways travel along water or a path.') |
| p('Macro and detail', 'botanical-slide', 'Botanical slide', 'extreme_closeup', 'truck-right', 'macro-100', 'A slow sideways slide past a flower, leaf or small object.') |
| p('Macro and detail', 'macro-slow-push', 'Macro slow push', 'extreme_closeup', 'dolly-in', 'macro-100', 'A tiny forward move into a detail.') |
| p('Macro and detail', 'detail-parallax', 'Detail parallax', 'b_roll', 'parallax', '50mm', 'Foreground and background shift at different speeds, giving a small object depth.') |
| p('Dialogue and calm', 'interview-hold', 'Interview hold', 'medium', 'none', '85mm', 'A steady frame for someone speaking to the camera.') |
| p('Dialogue and calm', 'dialogue-over-shoulder', 'Dialogue over the shoulder', 'ots', 'none', '50mm', 'A steady over-the-shoulder frame for a conversation.') |
| p('Dialogue and calm', 'locked-atmosphere', 'Locked atmosphere', 'wide', 'none', '35mm', 'A still wide frame that lets the place breathe.') |

Source: `src/data/cinematicPresets.ts`

#### Costume library — `COSTUME_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| trench_coat | Trench Coat | detective coat, raincoat, mac | a belted trench coat, collar turned up, worn over a plain shirt |
| business_suit | Business Suit | suit, office wear, corporate | a tailored dark business suit, crisp white shirt, no tie |
| work_overalls | Work Overalls | coveralls, mechanic, boiler suit, dungarees | faded work overalls with oil stains, rolled sleeves, heavy boots |
| evening_gown | Evening Gown | gown, formal dress, ball gown | a floor-length evening gown in dark satin, bare shoulders, simple jewellery |
| leather_jacket | Leather Jacket | biker jacket, bomber | a worn black leather jacket over a grey t-shirt, scuffed boots |
| hospital_scrubs | Hospital Scrubs | scrubs, medical, nurse | pale green hospital scrubs, a lanyard badge, soft-soled shoes |
| military_uniform | Military Uniform | uniform, soldier, army | a pressed military uniform with rank insignia and polished boots |
| period_victorian | Victorian Dress | victorian, 1880s, bustle dress | a high-collared Victorian dress with a fitted bodice and long skirt |
| period_1920s | 1920s Fashion | flapper, roaring twenties, art deco | a 1920s outfit: drop-waist beaded dress or a three-piece suit with a pocket watch |
| period_1970s | 1970s Fashion | seventies, disco, bell bottoms | a 1970s outfit: wide collars, bell-bottom trousers, earth tones |
| streetwear | Streetwear | hoodie, urban, sneakers | an oversized hoodie, loose trousers and clean sneakers |
| winter_layers | Winter Layers | heavy coat, parka, cold weather | layered winter clothing: a padded coat, scarf, gloves and a wool hat |
| summer_linen | Summer Linen | linen, beachwear, light clothes | light linen shirt and trousers in sand colours, sandals |
| robes_ceremonial | Ceremonial Robes | robes, priest, monk | long ceremonial robes with a simple rope belt and wide sleeves |
| armour_plate | Plate Armour | knight, armor, medieval armour | scratched steel plate armour over a padded gambeson |
| sci_fi_jumpsuit | Sci-Fi Jumpsuit | spacesuit, flight suit, futuristic | a fitted sci-fi jumpsuit with panel seams, patches and a utility belt |

Source: `src/data/productionLibraries.ts`

#### Prop library — `PROP_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| pocket_watch | Pocket Watch | watch, timepiece | a brass pocket watch on a chain, glass slightly cracked |
| old_letter | Old Letter | letter, envelope, note | a folded handwritten letter, paper yellowed at the edges |
| revolver | Revolver | pistol, gun, handgun | a worn six-shot revolver with a wooden grip |
| lantern | Lantern | oil lamp, storm lantern | a battered metal storm lantern with a warm flame |
| smartphone | Smartphone | phone, mobile | a smartphone with a cracked corner, screen glowing |
| briefcase | Briefcase | case, attache | a leather briefcase with brass clasps, scuffed corners |
| map_scroll | Map | treasure map, chart, scroll | a hand-drawn map on aged paper, creases and ink stains |
| teacup | Teacup | cup, tea, mug | a china teacup with a thin gold rim, steam rising |
| camera_vintage | Vintage Camera | film camera, photo camera | a vintage 35mm film camera with a leather strap |
| key_ring | Key | keys, old key, skeleton key | an old iron key on a loop of string |
| photograph | Photograph | photo, picture frame, portrait | a small framed photograph, glass reflecting the room |
| sword | Sword | blade, sabre, katana | a long sword with a plain hilt and a nicked edge |
| book_ledger | Ledger Book | book, diary, journal | a thick ledger book with a cloth spine and loose pages |
| radio | Radio | transistor, walkie talkie | a portable radio with a telescopic antenna and a glowing dial |

Source: `src/data/productionLibraries.ts`

#### Sound library — `SOUND_PRESETS`
| id | label | aliases | prompt |
|---|---|---|---|
| room_tone_quiet | Quiet Room Tone | silence, quiet room, hush | quiet room tone, a faint hum, distant muffled traffic |
| city_traffic | City Traffic | street, urban ambience, busy road | steady city traffic, horns, passing footsteps and distant voices |
| rain_window | Rain on a Window | rain, drizzle sound, storm | rain tapping on glass, a low rumble of thunder far away |
| forest_birds | Forest Birds | nature, woods, birdsong | birdsong and rustling leaves, a light breeze in the trees |
| crowd_murmur | Crowd Murmur | restaurant, party, walla | a low murmur of a crowd, clinking glasses, occasional laughter |
| heartbeat_tension | Heartbeat Tension | suspense, thriller pulse, tension drone | a slow heartbeat under a low rising drone, sparse high strings |
| footsteps_hall | Footsteps in a Hall | footsteps, echo steps, corridor | slow footsteps echoing in a long stone corridor |
| machinery_hum | Machinery Hum | factory, engine room, industrial | a steady industrial hum, rhythmic mechanical clanks |
| ocean_waves | Ocean Waves | sea, beach, surf | waves rolling onto a shore, seagulls far off |
| wind_open | Open Wind | wind, desert wind, plains | wind across an open space, a low whistle, fabric flapping |
| score_warm_piano | Warm Piano Score | piano, tender music, sentimental | a soft solo piano with a warm string pad, slow and tender |
| score_epic_orchestra | Epic Orchestral Score | epic, orchestra, heroic | a swelling orchestral score, brass and timpani building to a peak |
| score_minimal_synth | Minimal Synth Score | synth, electronic, ambient pulse | a minimal synth pulse with slow evolving pads |
| silence_sudden | Sudden Silence | cut to silence, dead air | all sound drops out at once, leaving only a faint ringing |

Source: `src/data/productionLibraries.ts`

#### Cut moves (transitions) — `CUT_MOVES`
| id | label | aliases | prompt | rule | transition |
|---|---|---|---|---|---|
| hard_cut | Hard Cut | cut, straight cut | a straight cut | The default. Cut on action or on a look, and change the size or the angle by enough that the cut is not noticed. |  |
| match_cut | Match Cut | graphic match, shape match | a match cut on shape, position or movement | Needs the two shots to share a shape, a position in the frame or a movement; without that it just looks like a jump. |  |
| jump_cut | Jump Cut | jumpcut | a jump cut in the same framing | Two shots of the same subject in nearly the same framing. Deliberate for time passing or unease; otherwise change the size or the angle. |  |
| j_cut | J-Cut | j cut, audio leads | the sound of the next shot starts before its picture | The next shot's sound comes in over the end of this one. Good for a calm hand-over; needs an audio overlap, so it is set in the edit. |  |
| l_cut | L-Cut | l cut, audio trails | the sound of this shot continues over the next picture | The speaker is still heard while the picture moves to the listener. Keeps a conversation flowing; set in the edit. |  |
| cutaway | Cutaway | insert, cut away | a cutaway to a related detail | A short shot of something related (an object, a reaction) that covers a problem or adds information. Return to the main action after. |  |
| cross_cut | Cross-Cut | parallel editing, intercut | cross-cutting between two places at the same time | Alternates two actions that happen at once. Needs at least two cuts each way to read, and a reason to be compared. |  |
| smash_cut | Smash Cut | smash | a sudden cut to a sharply different mood or volume | A shock: calm to loud, quiet to chaos. Use rarely; it loses force when repeated. |  |
| montage | Montage | sequence, time passing | a montage of short shots | Short shots over music to show time or progress. Keep each shot readable and the logic (time, place or theme) clear. |  |
| dissolve | Dissolve | cross fade, crossfade, mix | a slow dissolve | Suggests time passing or a thought. Slow dissolves in a fast scene feel out of place. | CROSS_FADE |
| fade_black | Fade to Black | fade out, dip to black | a fade to black | An ending: of a scene, a chapter or the film. Using it every scene turns every scene into an ending. | FADE_TO_BLACK |
| whip_pan | Whip Pan Transition | whip, swish pan | a whip pan hiding the cut | The fast pan hides the cut. Works for energy and for jumps in place; end the pan in the direction the next shot starts. | WHIP_PAN |

Source: `src/data/productionLibraries.ts`
<!-- END GENERATED: presets -->

### enums

<!-- BEGIN GENERATED: enums -->
| Type | Values | What it is |
|---|---|---|
| AiChangeKind | `lip-sync`, `character-swap`, `ad-presenter`, `moment-edit` | What an AI model changed about a person in a clip, and who agreed (plan 103, ADD-11). Saved with the clip and used by the AI label of the export. |
| BudgetCategory | `images`, `video`, `audio` | The groups a budget target can be set for (APP-823). Analysis, 3D and other work are not budgeted. |
| BudgetTargets | `Partial<Record<BudgetCategory, number>>` | US dollars per category, like the rates. A category with no value has no target. |
| CollaborativeStoryboardShot | `ShotPrompt & { shotId: string; updatedAt?: string; }` |  |
| CollaborativeTimelineClip | `TimelineClip & { updatedAt?: string; reviewNotes?: string; }` |  |
| CreativeDNACameraBehavior | `locked`, `gliding`, `handheld`, `aggressive` |  |
| CreativeDNACharacterEnergy | `stoic`, `playful`, `authoritative`, `chaotic`, `vulnerable`, `magnetic` |  |
| CreativeDNADirectorMode | `intimate`, `prestige`, `kinetic`, `dreamlike`, `documentary`, `comic`, `product_hero` |  |
| CreativeDNAEditRhythm | `invisible`, `motivated`, `music_led`, `trailer` |  |
| CreativeDNAEmotionalVector | `restrained`, `tender`, `charged`, `anxious`, `triumphant` |  |
| CreativeDNALightingIntent | `natural`, `contrast`, `golden`, `neon`, `studio` |  |
| CreativeDNAPacingMode | `slow_burn`, `measured`, `urgent`, `hyper_cut` |  |
| CreativeDNASceneOverride | `Partial<CreativeDNAProfile> & { sceneNumber?: number; sceneSlugline?: string; }` |  |
| CreativeDNAShotOverride | `Partial<CreativeDNAProfile> & { shotNumber?: number; }` |  |
| DesignCanvasPreset | `16:9`, `9:16`, `1:1`, `4:5` |  |
| DesignElementKind | `image`, `text`, `shape` |  |
| DesignShapeKind | `rect`, `ellipse` |  |
| EditPlanFindingSeverity | `info`, `warning`, `opportunity` |  |
| EditPlanOperation | `\| { id: string; type: 'trim_clip'; clipId: string; reason: string; confidence: number; start?: number; end?: number; } \| { id: string; type: 'move_clip'; clipId: string; reason: string; confidence: number; start: number; trackId?: string; } \| { id: string; type: 'delete_clip'; clipId: string; reason…` |  |
| EditPlanOperationPreviewStatus | `ready`, `rejected` |  |
| EditPlanTextPosition | `center`, `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right` |  |
| ExtraAssetCategory | `poster`, `thumbnail`, `social_media`, `promo`, `custom` | ============================================ |
| FilmLookOverrideMode | `off`, `strength` |  |
| FilmLutId | `none`, `kodak-2383`, `kodak-portra-400`, `fuji-400h`, `fuji-3513`, `cinestill-800t`, `ilford-hp5`, `bleach-bypass` |  |
| GarmentCategory | `top`, `bottom`, `shoes`, `outerwear`, `accessory`, `headwear` |  |
| LutId | `FilmLutId \| 'custom'` |  |
| NodeJobStatus | `queued`, `running`, `completed`, `failed`, `cancelled`, `interrupted` |  |
| ProjectCollaborationPresenceStatus | `active`, `idle`, `reviewing`, `rendering`, `syncing` |  |
| ProjectCollaborativeLockScope | `project`, `timeline`, `shot`, `storyboard_shot`, `shot_image`, `shot_video`, `concept`, `review`, `export`, `agent_task` |  |
| ProjectCollaboratorRole | `owner`, `admin`, `editor`, `viewer` |  |
| ProjectMeetingProvider | `zoom`, `google-meet`, `microsoft-teams` |  |
| ProjectRealtimeEventType | `state_patch`, `timeline_operation`, `shot_update`, `chat_message`, `asset_ready`, `review_update`, `lock_claim`, `lock_release`, `agent_activity`, `agent_task` |  |
| ProjectResearchMode | `creative_development`, `script_theme`, `brand_history`, `market_intelligence`, `technology_scan` |  |
| ProjectStorageProvider | `dropbox`, `google-drive`, `one-drive`, `other` |  |
| ProjectSyncProvider | `dropbox`, `google-drive` |  |
| ResearchProvider | `brave` |  |
| ReviewDecisionStatus | `approved`, `rejected`, `changes_requested` |  |
| ReviewSetStatus | `draft`, `review`, `approved`, `changes_requested` |  |
| ReviewTaskStatus | `open`, `in_progress`, `done` |  |
| ReviewVariantType | `first_frame`, `animation`, `audio` |  |
| SceneMapElementType | `character`, `prop`, `environment`, `camera`, `light`, `area` | ============================================ |
| ScriptLength | `teaser`, `trailer`, `short`, `feature`, `commercial`, `micro-drama`, `reelshort`, `explainer`, `documentary-treatment`, `audiobook`, `series-pilot`, `social-short` |  |
| SetDesignPrimitive | `box`, `sphere`, `plane`, `cylinder`, `cone`, `torus`, `wall`, `person` |  |
| SetDesignShading | `wireframe`, `solid`, `material`, `rendered` |  |
| ShortcutAction | `toggle_pricing`, `open_settings`, `open_design_system`, `open_about`, `workspace_project`, `workspace_edit`, `workspace_review`, `workspace_requests` |  |
| ShortcutMap | `Record<ShortcutAction, string>` |  |
| StudioAgentApprovalMode | `important_only`, `every_action` |  |
| StudioAgentCapabilityId | `write_project_script`, `improve_project_script`, `navigate_workspace`, `set_project_phase`, `select_timeline_clip`, `generate_edit_plan`, `apply_edit_plan`, `run_edit_review`, `run_director_pass`, `apply_director_treatment`, `generate_project_concepts`, `generate_environment_angles`, `build_environment_3d`, `generate_shot_image`, `generate_storyboard_images`, `generate_shot_video`, `generate_storyboard_videos`, `export_storyboard_pdf`, `export_timeline_video`, `research_web`, `analyze_image_asset`, `edit_image_asset`, `relight_image_asset` |  |
| StudioAgentCapabilityInputType | `string`, `number`, `boolean`, `workspace`, `string[]`, `json` |  |
| StudioAgentCapabilityRisk | `low`, `medium`, `high` |  |
| StudioAgentCapabilityScope | `global`, `project`, `edit`, `storyboard`, `review`, `export`, `research`, `look` |  |
| StudioAgentControlMode | `agent`, `manual` |  |
| StudioAgentPolicy | `safe_auto`, `approval_required`, `blocked` |  |
| StudioNodeCapability | `local_file_access`, `ffmpeg_export`, `playwright_automation`, `desktop_fallback`, `brave_search` |  |
| SubscriptionPlan | `free`, `pro` |  |
| Theme | `dark`, `light`, `fantasy`, `cyberpunk`, `studio`, `cinematic` |  |
| TitleMotionPreset | `slide-in`, `soft-fade`, `blur-settle`, `clear` |  |
| TurnaroundViewKey | `front`, `frontLeft`, `side`, `back`, `frontRight`, `sideRight` | The views of a character turnaround (Look tab). Order is the order shown on the sheet. |
| UsageKind | `image`, `video`, `audio`, `edit`, `analysis`, `3d-world`, `other` |  |
| UsageProvider | `gemini`, `replicate`, `fal`, `higgsfield`, `ltx`, `elevenlabs`, `worldlabs`, `xai`, `sarvam`, `sonauto`, `sonilo`, `local`, `runway`, `machgen`, `deepgram`, `custom`, `unknown` | "unknown" is only for a failed or cancelled attempt on an Auto choice whose engine could not be told: it is never priced. |
| UsageUnit | `image`, `second`, `minute`, `request`, `clip`, `stem`, `1k tokens` |  |
| Workspace | `\| 'DASHBOARD' \| 'PROJECTS' \| 'DISTRIBUTION' \| 'PROJECT' \| 'MICRODRAMA' \| 'SERIES' \| 'OUTFIT' \| 'ASSET_LIBRARY' \| 'IMPORT' \| 'DESIGN' \| 'EDIT' \| 'IMAGE_GEN' \| 'VIDEO_GEN' \| 'NODES' \| 'SET_DESIGN' \| 'SCENE_MAP' \| 'PREVIS' \| 'SCENE_WALL' \| 'WORLD_GEN' \| 'UPSCALE' \| 'PHOTO' \| 'SOUND' \| 'TRIM' \| 'POST' \|…` |  |
| WorldGenerationModel | `marble-1.1-plus`, `marble-1.1`, `marble-1.0`, `marble-1.0-draft`, `Marble 1.1 Plus`, `Marble 1.1`, `Marble 1.0`, `Marble 1.0 Draft`, `Marble 0.1-mini`, `Marble 0.1-plus` |  |
| WorldGenerationProvider | `worldlabs` |  |
| WorldbuildingGlossaryCategory | `title`, `place`, `object`, `power`, `technology`, `faith`, `creature`, `concept`, `slang`, `event` |  |
| WorldbuildingMapRegionKind | `continent`, `kingdom`, `city`, `wildlands`, `landmark`, `sea`, `route` |  |
<!-- END GENERATED: enums -->

### dna-sets

<!-- BEGIN GENERATED: dna-sets -->
| Set | Allowed values |
|---|---|
| DNA.directorMode | `intimate`, `prestige`, `kinetic`, `dreamlike`, `documentary`, `comic`, `product_hero` |
| DNA.emotionalVector | `restrained`, `tender`, `charged`, `anxious`, `triumphant` |
| DNA.pacingMode | `slow_burn`, `measured`, `urgent`, `hyper_cut` |
| DNA.characterEnergy | `stoic`, `playful`, `authoritative`, `chaotic`, `vulnerable`, `magnetic` |
| DNA.cameraBehavior | `locked`, `gliding`, `handheld`, `aggressive` |
| DNA.editRhythm | `invisible`, `motivated`, `music_led`, `trailer` |
| DNA.lightingIntent | `natural`, `contrast`, `golden`, `neon`, `studio` |
| FORMATS | `feature`, `short`, `microdrama`, `commercial`, `music-video`, `documentary`, `social`, `explainer`, `audiobook`, `animated-series`, `podcast`, `corporate`, `game-trailer`, `arch-viz`, `travel`, `devotional` |
| TRANSITIONS | `CROSS_FADE`, `FADE_TO_BLACK`, `FADE_TO_WHITE`, `DIP_TO_WHITE`, `ZOOM_IN`, `SWIPE_LEFT`, `GLITCH_CUT`, `WHIP_PAN`, `WHIP_PAN_LEFT`, `WHIP_PAN_RIGHT`, `PUSH_UP`, `PUSH_DOWN`, `LIGHTNING_FLASH`, `FILM_BURN` |
| KNOWN |  |
| both |  |
<!-- END GENERATED: dna-sets -->

### ui-only

<!-- BEGIN GENERATED: ui-only -->
| Area | Field | Kind | Where it is in the app | Options | Checked |
|---|---|---|---|---|---|
| Moodboard | Boards (15) | list | Left list of the Moodboard page | Color Palette, Lighting, Composition, Environment, Set Design, Architecture, Character Design, Costume, Hair & Makeup, Sound Design, Music, VFX, Editing, World Building, Uncategorized | on screen, 2026-12-08 |
| Moodboard | Board tools | toolbar | Top of the board canvas | Select, Pan, Note, Text, Connect, Image, Tidy; zoom 100%; buttons Upload images, Import research | on screen, 2026-12-08 |
| Brand Kit | Logo slots | image | Right panel | Top left, Top right, Bottom left, Bottom right (0 of 4 logos), each Choose image; aspect 16:9, 9:16, 1:1 | on screen, 2026-12-08 |
| Brand Kit | Opening clip / Closing clip | video | Below the logos | Choose video for each; the closing clip is joined after the film | on screen, 2026-12-08 |
| Library | Asset filter | list | Middle column | All assets, Images, Videos, Audio, References, Shots, Generated; sources Unsplash stock, Asset packs; sort Recent first; size S / M / L | on screen, 2026-12-08 |
| Research | Research Mode | select | Internal Research tab, left panel | Creative / Film, Script Theme, Brand History, Market & Ads, Technology Scan | on screen, 2026-12-08 |
| Research | Sources | checkboxes | Internal Research tab | Web, News, Images (all on by default); Sources Per Kind slider, default 8 | on screen, 2026-12-08 |
| Research | Brave Search API key | status | Internal Research tab | Shows 'Brave Search API key missing' until a key is saved in Settings | on screen, 2026-12-08 |
| Research | Research tabs | tabs | Top of the Research page | Internal Research, Knowledge Graph, NotebookLM MCP | on screen, 2026-12-08 |
| Team | Shared spaces | cards | Team page | Cartoon Test 2 Minutes, Untitled Project, Plant Identification and Auth..., MCP check, FX Export QA, Camera pictures (scratch), Movement sample (scratch) x2 | on screen, 2026-12-08 |
| Team | Cloud sync | select | Team page, lower left | Provider (Not configured by default), Sync Folder, Auto-sync in the background (on by default), Push, Pull | on screen, 2026-12-08 |
| Team | Collaborators | list | Team page | Name or email plus role: Editor (dropdown) | on screen, 2026-12-08 |
| Team | Chat links | links | Team page, Chat | Meeting links (Google Meet, Zoom, Microsoft Teams); Shared storage links (OneDrive, Dropbox, Google Drive); Project chat | on screen, 2026-12-08 |
| Plugins | Repository input | text | Plugins page | GitHub repo URL (owner/repo) with Inspect; manifest file studio-plugin.json | on screen, 2026-12-08 |
| Create | Create tools | list | Create page list | ScriptFlow, Bulk queue, Import, Design, Images, Video, Nodes, Set Design, Scene Map, World, Avatar, Voice, Sound, Reel Maker, Promo Templates, Explainer Videos | on screen, 2026-12-08 |
| Create / Scene Map | View and duration | select | Scene Map page, right panel | Views: Camera plan, 2D plan, 3D blockout; Duration (default 10 s); Aspect ratio 16:9; keyboard shortcuts listed | on screen, 2026-12-08 |
| Create / Scene Map | Set elements | list | Scene Map page, left palette | Wall, Door, Window, Table, Chair, Sofa, Bed, Desk, Counter, Cabinet, Shelf, Screen, Floor Lamp, Plant (more below) | on screen, 2026-12-08 |
| Create / Set Design | Format preset | select | Set Design page, right panel | 16:9 1920x1080 (default), Resolution X / Y; Outliner lists Camera and Sun; Reference Frame button | on screen, 2026-12-08 |
| Create / Avatar | Avatar Studio | form | Avatar page | Avatar (dropdown), Model (OmniHuman avatar + audio; 'Output not yet verified'), Upload audio (mp3/wav), Voiceover text, Voice model (Multilingual v2), Output format (MP3 44.1k 128kbps), Generate. Create Avatar button in the left list. | on screen, 2026-12-08 |
| Create / Sound | Sound tabs and mix | form | Sound page | Tabs Generate, Library, Mastering; sub-tabs Voice, Music, SFX, Stems; provider ElevenLabs; Place result at playhead (on); Mix check: Duck music under dialog -10 dB, Measure Mix; Output: Normalize to -23 LUFS (off), Include stems (on), Mixdown as WAV; Track groups Dialogue, Music, Effects, Ambience | on screen, 2026-12-08 |
| Edit | Edit tools | list | Edit page list | Timeline, Photo, Upscale, Composite, Trim, Color | on screen, 2026-12-08 |
| Review | Review tools | list | Review page list | Analysis, AI Assistant, Requests | on screen, 2026-12-08 |
| Deliver | Deliver tools | list | Deliver page list | Export | on screen, 2026-12-08 |
| Script Generator | Wizard steps | steps | Script Generator > Wizard | 1 Brief, 2 Research, 3 Bible, 4 Script + shots, 5 Check, 6 Extras, 7 Import | on screen, 2026-12-08 |
| Script Generator / Import | Import target | radio | Step 7 Import | Update the open project (default), or Create a new project from this package; button 'Import into <project name>' (not clicked: it writes to the project) | on screen, 2026-12-08 |
| Script Generator / Bible | Bible sections | list | Step 3 Bible, right panel | Basics, Moodboard, World, Look, Direction, Places, Characters, Props. Each shows a tick when complete (Completeness 8 of 8 on the test run). Approval state; Reopen it to change it | on screen, 2026-12-08 |
| Script Generator / Bible | Draft with AI | button | Each Bible tab | Draft world and direction with AI; Draft places with AI; Draft characters with AI; Draft props with AI; Add place / Add character / Add prop | on screen, 2026-12-08 |
| Script Generator / Bible | Direction (Creative DNA) | select | Step 3 Bible, Direction tab | Director mode, Emotional vector, Pacing, Character energy, Camera behaviour, Edit rhythm, Lighting intent (natural in the test run); each shows a short help line | on screen, 2026-12-08 |
| Script Generator / Bible | Places row | form | Step 3 Bible, Places tab | Name, Time of day, Description, Coverage zones (optional, separated by semicolons), Image prompt (the empty place), Remove | on screen, 2026-12-08 |
| Script Generator / Bible | Characters row | form | Step 3 Bible, Characters tab | Name (unique across the bible), Description, Reference prompt, Reset from the brief, Remove; note: the narrator is added by the app and has no screen | on screen, 2026-12-08 |
| Script Generator / Bible | Props row | form | Step 3 Bible, Props tab | Name (unique across the bible), Type (prop), Description, Image prompt, Remove | on screen, 2026-12-08 |
| Project work / Script | Story Bible top fields | form | Project work, step 1 Script, right panel | Project title, Logline, Director Persona (None; Persona import, stacks and custom prompt), Art style / Film look tabs, Visual style (with Presets) | on screen, 2026-12-08 |
| Project work / Stepper | Stages | steps | Project work, left column | AI Chat, 1 Script, 2 World, 3 Concept, 4 Storyboard, 5 Filming, 6 Review (and more below); Setup / Production / Delivery progress | on screen, 2026-12-08 |
| Project work / Filming | Principal Photography controls | form | Filming, step 5 of 8 | Director (None, Edit); Video model (dropdown); Voice (Automatic); Seconds (4s, 6s, 8s; default 8s); Regenerate; Film remaining; Sound policy; Review grid; Next: Review; Model options; Continuity & context memory (on) | on screen, 2026-12-08 |
| Project work / Filming | Video model | select | Filming, Video Model dropdown | Custom self-hosted video (default; 'Fixture verified' badge), Auto (best for the shot) (Auto / Studio), LTX-2.3 (Local ComfyUI), Gemini Omni Flash (Google), Veo 3.1 Fast (Replicate), Veo 3.1 (Replicate); more below in the list | on screen, 2026-12-08 |

| Area | Field | Custom option | What the custom mode holds | Checked |
|---|---|---|---|---|
| Project work / Filming | Video model | Custom self-hosted video | Uses the custom API mapping set in Settings > AI providers (shown under the dropdown as its description) | on screen, 2026-12-08 |
<!-- END GENERATED: ui-only -->
