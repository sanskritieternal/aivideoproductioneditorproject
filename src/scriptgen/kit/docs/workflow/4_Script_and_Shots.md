# Step 4 — Script and shots

Goal: the screenplay the app parses into scenes, then one shot block
per shot. Outputs: `4_Script.txt` and `5_Shots.md`.

## 4a. Plan the scenes first

Read the structure file named in the brief (`Structures/<structure>.md`)
and `Structures/README.md`. The structure gives the beats, in order,
and each beat's share of the running time. The README gives the frame
every film has: hook first, then the title card; a banner at the start
of each major chapter; takeaway, disclaimer, call to action and an end
card at the close.

1. List the beats. Each beat is one chapter in bible §13; the beat
   marked `1+` may be several chapters. Give each chapter a title about
   its content, not the beat's name.
2. Count the cards the structure asks for and add up their seconds.
   Each card is one shot long (`secondsPerShot`) unless the brief sets
   `titleCardSeconds`, `bannerSeconds` or `endCardSeconds`; then use
   those exactly.
3. Narrated shots = (`lengthSeconds` − card seconds) ÷ `secondsPerShot`.
   Share them among the beats by the structure's percentages.
   Plan shots at 8 seconds. Generated clips run about 7.85 seconds, so
   expect to lose about 0.15 s per shot (a 23-shot film plans at 3:04
   and exports near 3:00.5); do not pad the script to make up for it.
4. By default one scene is one narrated shot. A scene gets a second or
   third shot only when two people speak in it, one action needs two
   framings, or it opens with a card.

Films under 90 seconds have no cards and use only the first beat, the
`1+` beat and the last beat.

Hooks and twists use only facts from `2_Research.md`. Opening and
closing lines are written fresh for each film; nothing is copied from
another project.

## 4b. Write `4_Script.txt`

Plain text, written to Reference §2.

- One slugline per scene, on its own line: `INT.` / `EXT.` /
  `INT./EXT.` / `I/E.`, then `LOCATION - TIME`, 90 characters at most.
  Write a new slugline for every scene even when the place has not
  changed, so the app's scene numbers equal `sceneNumber`.
- Under it, one or two lines of action in the present tense.
- Then the speaker's name in CAPS on its own line (`NARRATOR (V.O.)`
  for an unseen narrator) and the spoken words on the next line.
- No markdown, no scene numbers, no camera directions.
- No line may start with `Scene`, `Szene`, `Chapter`, `Kapitel`, `Sequence`, `Bild` or `SC.` followed by a number: the app reads it as a new scene, and the checker stops the project.
- A card is not a scene and gets no slugline. Note it in the scene's
  action line (`Title card: "…"`).

## 4c. Write `5_Shots.md`

Start the file with the title and one line stating the shot count and
planned length. Then, for every shot, copy the **Part C shot block**
from the workbook inside its own code fence and fill it.

A card (title card, chapter banner, end card) is written as the rules
in `Structures/README.md` say: first shot of its scene, a `CARD:` line in
`description`, `none` and a "locked" motion prompt. The `CARD:` line is one of:

- `CARD: title | "text" | drawn: video` or `CARD: title | "text" | drawn: app`
- `CARD: chapter | "text" | drawn: video` or `CARD: chapter | "text" | drawn: app`
- `CARD: end` (no text and no `drawn:` value)

The `drawn:` value says who draws the words, and it is written once for
all cards of the same kind. `drawn: video`: the picture draws the words,
so the same quoted text goes in `prompt`, exactly as on the line.
`drawn: app`: the app draws the words, so `prompt` has no words at all,
only a plain background with clear space, and no words such as banner,
chapter or title card. Full rules: `Structures/README.md`, "How a card is
written" and "Who draws the text". With
`cardNarration: on` a title card and a chapter banner are spoken: the
title (no colon, no "Chapter N"), then one short preview sentence, in
the voice fields as for any narrated shot, with sources for the preview
or the line `No factual claim`. The end card, and every card when
`cardNarration` is off or missing, has no narration. In `4_Script.txt`
a spoken card is its own `NARRATOR (V.O.)` block before the scene's own
narration. Rules are in `Structures/README.md`, "Spoken cards".

Field rules that are most often broken:

| Field | Rule |
|---|---|
| Heading and `shotLabel` | `S{scene}-{shot}`. Two scene digits (`S01-01`) up to 99 scenes, three (`S001-01`) from 100. One width for the whole project. |
| `shot` | 1, 2, 3 … across the whole project, no gaps |
| `sceneSlugline` | Copied exactly from that scene's line in `4_Script.txt` |
| `environment` | Exactly one `ENV-` code |
| `characters`, `products` | Codes only, comma-separated; blank when nobody or nothing is in frame |
| `prompt` | A comma-separated clause list, 40 words at most: shot size, subject, place, light, style. Repeat the `consistencyLocks` of every character in frame; limits for an unseen presence and the hand rule are in Reference §11. |
| `description` | The block form from the workbook, always with `ACTION:` and `AUDIO:` lines |
| `cameraPresetId`, `lensPresetId` | Two separate fields, each one **id** from `PRESET_IDS.md` (`arri-alexa35`, `24mm`), never the label. Fill them from the id the niche file names; when it names none, leave them blank and list both in the push report. |
| `cameraYaw / cameraPitch` | Two numbers, e.g. `0 / -5` |
| `motionPrompt` | One or two imperative sentences |
| `cameraMovementPreset` | One of the sixteen **ids** in `PRESET_IDS.md` (`dolly-in`, `none` …), never the label, **never blank**: `none` for no movement. Speed and feel go in `motionPrompt`. |
| `filmLookOverride` | Optional, in the Filming group. Blank on every shot unless the brief or the user names a shot whose film look must differ from the project's (bible §9a); the two forms are below the table. |
| `voiceoverText` | Spoken words only. Blank on a silent shot, and then `voiceCharacterName`, `speakerType` and `voiceoverDurationSeconds` are blank too. |
| `voiceoverDurationSeconds` | A plain number, never longer than `secondsPerShot`. Count about 2.5 words per second for English and 2 for Hindi. |
| `voiceChangerEnabled` | `true` or `false` |
| `visualTriggers` | Blank on most shots; otherwise two to five short phrases, comma-separated, for what the picture must show |
| `directorPersonaOverride` | Blank on almost every shot (the project's persona applies); otherwise one persona id from `PRESET_IDS.md`, "Director persona ids", or a custom persona id of bible §10 |
| `creativeDNAOverride` | Blank on most shots; otherwise only the sub-fields that differ from bible §10, as `field: value` pairs, each value from the lists in §10 (a wrong value makes the importer skip the whole shot) |
| Optional lines after `cameraMovementPreset` | `cameraMovementPreset2`, `focusStyle`, `cameraStability`, `cameraPace`, `Continuity context`, `voiceSource`, `outfitSelections`, `leaveOut`, `compositionPresetId`, `weatherPresetId`, `eyelinePresetId`, `screenSideId`, `focalLengthMm`, `apertureStop`, `focusDistanceM`, `clipSeconds`: **left out of the block unless filled**; see below |
| `# 14. Sources cited by this shot` | One line per source the narration rests on: `url | title | tags` |
| `# 12. Timeline` | `start / end / duration` stay blank; they are set in the app once the clip is timelined. `transitionOut.type` (one of the `TransitionType` values in `PRESET_IDS.md`) and `transitionOut.duration` (a plain number of seconds such as `1` or `1.5`, no unit) hold the planned transition when the shot has one; the importer reads them into `plannedTransition`, and Filming offers "Apply planned transitions". Blank when there is none. |
| `# Sound` | `Sound — Music cue` once per scene, on its first shot; `Sound — SFX / ambience` on every shot. Both are read by the importer. Blank only when truly empty. |
| `# 16. Optional` | Fill only what this scene needs; leave the rest blank |

**The optional per-shot lines** (Reference §11, "Optional per-shot
choices"). **Most shots leave the camera-feel, persona, DNA and trigger
lines empty**, and a line that is not filled is not written. Use one only
when the script or the brief gives the shot a reason:

- `cameraMovementPreset2`: only when the shot really makes two moves, and
  only after a first movement that is not `none`. A movement id, never a
  label.
- `focusStyle`, `cameraStability`, `cameraPace`: only when the shot
  needs a particular feel (a held close-up, a steady handheld chase).
  Ids from `PRESET_IDS.md`; `rack-subject` and `pull-between` sparingly.
- `compositionPresetId`, `weatherPresetId`, `eyelinePresetId`, `screenSideId`: only when the frame, the weather or the subject's look needs it. Write the id from `PRESET_IDS.md` (Cinematic vocabulary), never a label.
- `focalLengthMm`, `apertureStop`, `focusDistanceM`: only when the brief gives a lens or depth-of-field detail that the presets do not give. Plain numbers.
- `videoResolution`: one of `480p`, `720p`, `1080p`, `1440p`, `2160p`, only when this one shot must be filmed at a different size from the project's (set in the bible). Almost always left out.
- `clipSeconds`: a number of seconds from 1 to 60, only when this one shot should clearly be longer or shorter than the rest of the film: a held dialogue beat, a quick insert, or a spoken line that needs more seconds than the shot's planned length (about 2.5 words a second). Otherwise leave it out. The app moves it to a length the chosen video model offers, and shows a note when that differs. A title card, a chapter banner and the end card always carry `clipSeconds`: the seconds the brief plans for them.
- `Continuity context`: `Force On` for a shot that continues the action
  of the one before it in the same place and light; `Force Off` for a
  hard cut to somewhere new. Never write `Auto`.
- `voiceSource`: only on a shot with `voiceoverText`, and only when this
  shot's voice differs from the project's.
- `leaveOut`: only when a shot's picture keeps going wrong in one way (a
  second person, lettering, a logo). Things, not rules: `text, a logo`.
  The app adds "Do not include: ..." to the picture prompt itself, so
  never write a "no ..." rule in the shot's `prompt`. Never on a card.
- `outfitSelections`: only on a shot where the script clearly puts a
  costume on a character in frame: `Meera = Festival wrap`. Character and
  outfit names exactly as the bible writes them; only characters in
  frame, only outfits that character has. For a character's base look
  write nothing. When the choice changes the look, the shot's `prompt`
  describes that outfit instead of the locked clothing and still repeats
  the character's other locks.

**`filmLookOverride`** is for the few shots the brief or the user names:
a flashback with no film look, a night scene with another strength. Two
forms, always with a reason after the bar:

- `off | flashback`: no film look for this shot.
- `strength 90 | night`: a different strength, 0 to 100.

Leave it blank on every other shot. Never put film look words into
`prompt`: the app adds the film look to every picture prompt itself.

## 4d. Close the loop with the bible

- Correct bible §13 so chapter ranges cover every scene once.
- Fill the registry in Part D with the scene each code first appears in.
- Add a thumbnail row to §15.
- If a shot needs a place, person or prop that is not in the bible, add
  it to the bible first; never invent a code inside a shot.
