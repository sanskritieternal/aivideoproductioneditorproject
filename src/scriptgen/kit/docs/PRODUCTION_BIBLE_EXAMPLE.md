# Production Bible — Example (filled workbook)

`PRODUCTION_BIBLE_WORKBOOK.md` filled in for a small project, to show
what a correct entry looks like in every section. One scene, one shot.

Project: **Makar Sankranti — The Sun's Northward Journey**, a devotional
explainer. Rules for each field are in `PRODUCTION_BIBLE_REFERENCE.md`
under the same section number.

Two things this example does on purpose:

- Shots point to characters, environments and props by their `ENV-` /
  `CH-` / `DV-` / `PROP-` **code**. The app links by name, so the push
  step converts each code to the name listed in the registry at the end.
- Values that must come from the app (ElevenLabs voice id, camera and
  lens preset ids, Look style ids) are left blank rather than invented.

---

# Part A — Project bible (fill once)

## 3. Project basics

```
title: Makar Sankranti: The Sun's Northward Journey
logline: As winter's grip loosens, Surya Dev begins his journey north —
  and across India, families fly kites to greet the returning light.
directorPersona: None
directorPersonaPrompt:
selectedStyle: Warm festival miniature painting; 9:16 vertical, 1080p;
  gentle, unhurried performances; gold, saffron and terracotta palette;
  soft volumetric sunrise light; no modern objects
productionFormat: explainer
```

Moodboard (UI only):

```
Color Palette: Saffron, marigold gold, terracotta, pale winter blue
Lighting: Low golden sunrise, long soft shadows
Composition:
Environment: North Indian village rooftops in January
Set Design:
Architecture: Flat terracotta rooftops, low parapet walls
Character Design:
Costume: Winter shawls, cotton saris, kurta-pyjama
Hair & Makeup:
Sound Design:
Music: Bansuri and sitar folk recordings
VFX:
Editing:
World Building:
Uncategorized:
```

## 4. Universe

```
universeName: Sanatan Cosmos — The Solar Cycle
genre: Devotional mythology
tone: Reverent, warm, wonder-filled
era: Vedic cyclical time, shown through a present-day January morning
coreConflict: Each year the sun turns from its southward half,
  Dakshinayana, to its northward half, Uttarayan. The film follows that
  turn as darkness yielding to light, with no villain and no battle.
magicSystem: Rta, the cosmic order: the sun's path governs the seasons,
  the timing of rituals and the blessings attached to them. It cannot
  be hurried or bargained with.
technologyLevel: Pre-industrial village life: kites, clay lamps, bullock carts
rules: Charity (daan) and ritual bathing (snan) carry most merit during
  the Uttarayan window. Kites are flown from rooftops, never indoors.
  Surya Dev is shown only in classical iconography, never as a cartoon.
history: Makar Sankranti marks the sun's entry into Makara (Capricorn)
  and has been observed across India for centuries under many regional
  names. This film stays with the North Indian kite-flying custom.
mapLegend:
lookStyleIds:
lookNotes: Gold and saffron palette; soft volumetric sunlight;
  Rajasthani and Pahari miniature influence; kites and ritual fire as
  recurring motifs; no neon, no lens flare
```

Glossary:

| `term` | `meaning` |
|---|---|
| Uttarayan | The sun's six-month northward course, held to be the auspicious half of the year. |
| Dakshinayana | The sun's six-month southward course, the inward and reflective half of the year. |
| Patang | A paper kite flown at Makar Sankranti to greet the returning sun. |
| Daan | Charitable giving, considered especially meritorious on this day. |

## 5. Map & Factions

N/A — devotional explainer with no in-universe geography or politics.

```
factionsSummary: No factions — festival explainer with no in-universe politics.
```

## 6. Places / Environments

World-level (lore):

| `name` | `containerType` | `linkedRegionId` | `biome` | `mood` | `purpose` | `description` | `hazards` | `resources` | `notes` (set design) |
|---|---|---|---|---|---|---|---|---|---|
| Village Rooftops at Dawn | settlement | | North Indian plains, winter | Festive, communal, golden | Where families gather to fly kites | Terracotta rooftops crowd with families as kites rise and the sun breaks the horizon. | None | None | ENV-ROOFTOP-DAWN. Low parapet walls, two charpais, a water pot; light from the east. |

Production-level (shootable):

| `id` | `name` | `description` | `prompt` | `environmentTimeOfDay` |
|---|---|---|---|---|
| ENV-ROOFTOP-DAWN | Village Rooftop — Dawn | Terracotta rooftop with families flying kites against a pale winter sky. | wide shot, Indian village rooftop at dawn, families flying kites, golden morning light, warm saffron tones, traditional miniature painting style | sunrise |

## 7. Characters

```
id: DV-SURYA
name: Surya Dev
description: The Sun God, ageless, golden-skinned, crowned with rays,
  riding a seven-horse chariot.
prompt: Surya Dev, golden-skinned deity, seven-horse chariot, crown of
  solar rays, traditional Indian iconography, miniature painting style
backstory: The deity whose yearly northward turn the festival marks.
  Traditional figure; nothing about him is invented for this film.
characterGoals: Carry light and warmth back to the northern lands.
characterArc: Moves from a distant winter sun to a near and generous one.
personalityNotes: Radiant, benevolent, paternal
voiceNotes: Deep adult male voice; slow, resonant cadence; Sanskrit
  names pronounced fully
speechStyle: Formal, unhurried, Hindi
gestureNotes: Open raised palm in blessing; never points or hurries
doDontRules: Do show him serene and upright. Don't show anger, comedy
  or modern dress.
designNotes: Gold skin, red and saffron silk, gold crown with seven rays
consistencyNotes: Same crown, same seven white horses, same chariot in
  every appearance
consistencyLocks: seven-ray gold crown; seven white horses
baseReferenceMode: auto
baseAge: 40
ageVariants:
characterPerspective: full_body
characterBackground: natural
tags: deity, surya
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: CH-DADI
name: Dadi
description: Grandmother in her seventies, silver hair in a bun, cream
  shawl, warm lined face; voice-only narrator.
prompt: elderly Indian grandmother, silver hair in a bun, cream wool
  shawl, kind lined face, warm morning light, miniature painting style
backstory: A village grandmother who has explained this festival to
  three generations. Invented framing character.
characterGoals: Help her grandchildren understand why the kites fly today.
characterArc: Moves from answering a child's question to passing on a tradition.
personalityNotes: Patient, affectionate, quietly humorous
voiceNotes: Older female voice; soft and steady; natural North Indian
  Hindi pronunciation
speechStyle: Warm, storytelling, gentle pacing, Hindi
gestureNotes:
doDontRules: Do keep her gentle and unhurried. Don't make her preach.
designNotes: Cream shawl over a maroon cotton sari
consistencyNotes: Voice-only in this batch; if shown, same shawl and bun
consistencyLocks:
baseReferenceMode: auto
baseAge: 72
ageVariants:
characterPerspective: close_up
characterBackground: natural
tags: narrator, framing-character
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

Outfits: none — each character wears one outfit.

## 8. Props & Products

| `id` | type | `name` | `description` | `prompt` | `propStatePrompt` | `brandingColorNotes` | `brandingApplicationPrompt` |
|---|---|---|---|---|---|---|---|
| PROP-KITE | prop | Patang (Kite) | Diamond paper kite, a symbol of reaching toward the sun. | diamond paper kite, red and yellow, bamboo frame, cotton string, miniature painting style | new, vibrant kite, red and yellow paper, taut string, mid-flight against blue sky | | |

## 9. Project-wide look

```
styleReferences:
styleWeight: 650
midjourneyParams: --v 8.2 --style raw --stylize 250
```

### 9a. Film look (optional)

```
filmLook: Amber
filmLookSecondary:
filmLookSecondaryShare:
filmLookLayers: Mist
filmLookIntensity: 55
filmLookLocked: no
filmLookSceneAdapt: no
```

A project without a film look simply has no 9a.

## 10. Director / Creative DNA

```
directorMode: documentary
emotionalVector: tender
pacingMode: measured
characterEnergy: playful
cameraBehavior: gliding
editRhythm: motivated
lightingIntent: golden
notes: Treat deity shots with reverence — slow moves, no rapid cuts.
  Give kite shots light handheld energy.
```

## 13. Chapters / Batches

| `name` | `sceneRange` | `sceneCode` prefix convention (UI only) |
|---|---|---|
| Batch 01 — Scenes 1-25 | 1–25 | MKS_001_0010 |

## 14. Research sources

| `url` | `title` | `tags` |
|---|---|---|
| (paste the real page URL here) | Rajasthan Tourism — Makar Sankranti | festival-accuracy, costume |

## 15. Marketing / extra deliverables

| `category` | `name` | `linkedConceptIds` | `linkedShotNumbers` | `linkedScriptExcerpt` | `aspectRatio` |
|---|---|---|---|---|---|
| thumbnail | Makar Sankranti — thumbnail v1 | DV-SURYA, ENV-ROOFTOP-DAWN | 1 | Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain... | 9:16 |

---

# Part B — Script

## 2. Script

```
INT./EXT. VILLAGE ROOFTOP - DAWN

Families gather on terracotta rooftops. Kites rise one by one
against a pale winter sky as the sun breaks the horizon.

DADI (V.O.)
(warm, storytelling)
Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain...
```

---

# Part C — Shots

## 11. Shot block

```
### Shot S01-01 — Scene 1

shot: 1
sceneNumber: 1
sceneShotNumber: 1
shotLabel: S01-01
sceneSlugline: INT./EXT. VILLAGE ROOFTOP - DAWN
environment: ENV-ROOFTOP-DAWN
characters:
products: PROP-KITE

# Storyboard
prompt: wide establishing shot, Indian village rooftop at dawn,
  families flying kites, golden morning light, warm saffron tones
description: |
  001 / S01-01 | planned 8s | EWS
  SCENE 01 — THE SUN TURNS NORTH
  Location: Village rooftop at dawn
  ACTION: Families stand on terracotta rooftops; kites rise as the sun
    breaks the horizon. Background family of three or four, unnamed.
  AUDIO: Wind, distant kite-string hum, no dialogue overlap.
  Planned transition out: cross fade.
  STATUS: Planned, unrendered.
keyMessage: Uttarayan marks the sun's return and the start of auspicious rituals.
cameraAngle: wide establishing
shotTypePresetId:
lightingPresetId:
cameraPresetId:
lensPresetId:
cameraYaw / cameraPitch: 0 / 0
visualTriggers: Kites visible in every third of the frame
directorPersonaOverride:
creativeDNAOverride: { lightingIntent: golden }
analysisNotes: Establishing shot; kite custom checked against Rajasthan Tourism source

# Filming
motionPrompt: Camera slowly pushes in over the rooftops as kites rise into frame.
cameraMovementPreset: dolly-in
voiceoverText: Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain...
voiceCharacterName: Dadi
speakerType: narrator
voiceoverDurationSeconds: 7.5
voiceChangerEnabled: false

# 14. Sources cited by this shot
(real page URL) | Rajasthan Tourism — Makar Sankranti | festival-accuracy, costume

# 12. Timeline
start / end / duration:
transitionOut.type: CROSS_FADE
transitionOut.duration: 1

# 16. Optional (all UI only)
Scene Map (blocking): Not needed — simple wide shot
Set Design (3D previs): Not used
Sound — Music cue: Warm Indian folk strings and flute, slow tempo,
  joyful and reverent, sitar and bansuri, sunrise feeling; 20 s
Sound — SFX / ambience: Light wind throughout, kite-string hum from 2 s,
  distant temple bell at 6 s
Avatar (on-camera presenter): Not used — Dadi is a voiced narrator
Frame guides:
OpenPose composition:
Continuity context: Auto
```

---

# Part D — Bookkeeping

## Reference ID registry

| ID | Type | Name | First appears (batch/scene) |
|---|---|---|---|
| DV-SURYA | character | Surya Dev | Batch 01 / not yet on screen |
| CH-DADI | character | Dadi | Batch 01 / Scene 1 (voice) |
| ENV-ROOFTOP-DAWN | environment | Village Rooftop — Dawn | Batch 01 / Scene 1 |
| PROP-KITE | prop | Patang (Kite) | Batch 01 / Scene 1 |

## Pre-push checklist

- [x] Every `environment`, `characters[]`, `products[]` and
      `voiceCharacterName` is a character name in the registry above.
- [x] Every `sceneSlugline` matches a script heading exactly.
- [x] `shot` numbers are sequential and unique across the project.
- [x] No enum field holds free text.
- [x] No invented preset ids, voice ids or URLs.
- [x] Bible-level data is not repeated inside shot blocks.
- [x] Narration is in `voiceoverText` with `speakerType` set, not only
      inside `description`.
- [ ] The script is loaded in the app.
