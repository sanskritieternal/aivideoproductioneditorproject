# Production Bible — Juno and the Silent Bell

# Part A — Project bible (fill once)

## 3. Project basics

```
title: Juno and the Silent Bell
logline: When the town bell of Pennywhistle goes silent, a girl and her clockwork hedgehog climb the tower and find a sparrow family inside. They leave the nest alone and wake the town by hand until the chicks fly.
directorPersona: None
directorPersonaPrompt:
selectedStyle: polished 3D family animation look, rounded appealing characters with large expressive eyes, soft subsurface skin, detailed fabric, warm cinematic lighting, shallow depth of field; 16:9, 1080p; butter-yellow, sky-blue and peach palette; soft morning light; nothing graphic or scary
productionFormat: animated-series
```

Moodboard (UI only):

```
Color Palette: Butter yellow, sky blue, peach, copper and brass accents
Lighting: Soft low morning sun through dusty tower windows, warm gold
Composition: Friendly eye-level framing, wide squares, close cosy details in the bell room
Environment: A small hillside toy-like town with a tall clock tower
Set Design: Wooden beams, a huge bronze bell, a rope, a bakery chimney in the distance
Architecture: Rounded cottages, a stone clock tower with a pointed blue roof
Character Design: A small girl with two braids and goggles; a round clockwork hedgehog with copper quills
Costume: Mustard coat, red ribbons, brass goggles
Hair & Makeup:
Sound Design: Soft beeps, a rope creaking, small chirps, a bright handbell, a deep bell at the end
Music: Light pizzicato strings and a glockenspiel, gentle and curious
VFX: Floating dust motes in sunbeams
Editing:
World Building: A town that wakes by one bell, and the quiet kindness of waiting
Uncategorized:
```

## 4. Universe

```
universeName: Pennywhistle
genre: Gentle adventure
tone: Gentle, curious, warm
era: A timeless storybook town with clockwork helpers and no phones or screens
coreConflict: The bell that wakes the town will not ring because a sparrow's nest blocks its clapper, and the only way to ring it is to harm the nest, which no one will do.
magicSystem: No magic. Juno's clockwork friend Bolt is a hand-built machine that beeps, rolls and chimes; he cannot fly or do anything a small robot could not.
technologyLevel: Storybook clockwork: gears, ropes, brass bells, wooden carts
rules: The great bell rings at seven every morning and wakes the whole town. The clapper cannot swing while the nest is against it. Nobody touches or moves the nest. Bolt cannot fly and cannot speak without beeping between words. Juno's handbell is small, so it only wakes the square, not the whole town.
history: The Pennywhistle bell has rung at seven every morning for as long as anyone remembers. Juno built Bolt last winter from a broken music box.
mapLegend:
lookStyleIds:
lookNotes: Polished 3D family animation; butter yellow, sky blue and peach; soft morning sun and dusty sunbeams; rounded shapes; bronze, brass and copper; nothing scary
```

Glossary:

| `term` | `meaning` |
|---|---|
| Pennywhistle | The small hillside town where the story happens. |
| Clapper | The part inside a bell that swings and hits it so it rings. |
| Handbell | A small bell rung by hand; Juno uses one to wake the square. |

## 5. Map & Factions

N/A — a small story in one town with no geography or politics to track.

```
factionsSummary: No factions — one girl, one clockwork friend and one sparrow family.
```

## 6. Places / Environments

World-level (lore):

| `name` | `containerType` | `linkedRegionId` | `biome` | `mood` | `purpose` | `description` | `hazards` | `resources` | `notes` (set design) |
|---|---|---|---|---|---|---|---|---|---|
| Pennywhistle Town Square | settlement | | Hillside town | Sleepy, then bright | Where the town waits for its bell and where the story opens and closes | A cobbled square with a bakery, a fountain and a tall stone clock tower. | None | None | ENV-SQUARE-DAWN, ENV-SQUARE-MORNING. Blue-roofed clock tower at the back, fountain at the centre. |
| Clock Tower Bell Room | settlement | | Inside a stone tower | Hushed, dusty, golden | Where the bell and the nest are | A square wooden room at the top of the tower with one huge bronze bell hanging from beams. | None | None | ENV-BELL-ROOM-DAY. Wooden beams, a bell rope, narrow sunlit windows. |

Production-level (shootable):

| `id` | `name` | `description` | `prompt` | `environmentTimeOfDay` |
|---|---|---|---|---|
| ENV-SQUARE-DAWN | Pennywhistle Town Square — Dawn | A cobbled hillside square before sunrise, shuttered cottages, a round stone fountain and a tall blue-roofed clock tower. | wide shot, empty cobbled town square at dawn, round stone fountain, shuttered peach cottages, tall stone clock tower with pointed blue roof, soft pink-gold light, polished 3D family animation look | sunrise |
| ENV-BELL-ROOM-DAY | Clock Tower Bell Room — Day | A square wooden room at the top of the tower, narrow windows with dusty sunbeams, a huge bronze bell hanging from thick beams. | interior of a stone clock tower bell room, huge bronze bell hanging from thick wooden beams, thick bell rope, dusty sunbeams through narrow windows, warm gold light, polished 3D family animation look | day |
| ENV-SQUARE-MORNING | Pennywhistle Town Square — Morning | The same square in full morning light, shutters open, bakery smoke curling, the clock tower bright against a clear sky. | wide shot, cobbled town square in bright morning, open shutters, bakery chimney smoke, round stone fountain, tall stone clock tower with pointed blue roof, clear blue sky, warm sunlight, polished 3D family animation look | day |

## 7. Characters

```
id: CH-NARRATOR
name: Narrator
description: An unseen woman who tells the story in a warm, gentle voice; never shown on screen.
prompt: voice-only narrator; not depicted on screen
backstory: Invented for this film as the storyteller's voice; not a real person.
characterGoals: Tell the story kindly and keep the little moments clear for young listeners.
characterArc: Moves from a calm opening to a quiet, happy close.
personalityNotes: Warm, patient, quietly amused.
voiceNotes: Woman, warm and gentle, unhurried, a smile in her voice, clear for children.
speechStyle: Gentle, storytelling, unhurried, English
gestureNotes: Not shown on screen.
doDontRules: Do keep every line kind and simple. Don't scare, mock or hurry the listener.
designNotes: No visual design — voice only.
consistencyNotes: Same warm voice in every narrated shot.
consistencyLocks:
baseReferenceMode: auto
baseAge:
ageVariants:
characterPerspective: auto
characterBackground: auto
tags: narrator
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: CH-JUNO
name: Juno
description: A cheerful eight-year-old girl with two brown braids tied with red ribbons, a mustard-yellow coat and round brass goggles pushed up on her forehead.
prompt: one eight-year-old girl standing alone, two brown braids with red ribbons, mustard-yellow coat, round brass goggles on her forehead, kind bright eyes, plain light background, full body, polished 3D family animation look
backstory: Invented for this film. Juno builds small machines and helps her neighbours; she built Bolt from a broken music box.
characterGoals: Get the morning bell ringing again without hurting anyone.
characterArc: From impatient to patient: she learns that some mornings are worth waiting for.
personalityNotes: Curious, kind, a little impatient, quick to help.
voiceNotes: Girl, bright and warm, quick when excited, soft when she is being careful.
speechStyle: Bright, quick, friendly, English
gestureNotes: Pushes her goggles up when thinking; speaks with her hands.
doDontRules: Do show her kind and careful around the birds. Don't show her shouting at Bolt, grabbing the nest or climbing anywhere dangerous.
designNotes: Mustard coat with brass buttons, red ribbons, brass goggles, brown boots; the same in every shot.
consistencyNotes: Same braids, ribbons, coat and goggles in every appearance.
consistencyLocks: brown braids, red ribbons, mustard coat, brass goggles
baseReferenceMode: auto
baseAge: 8
ageVariants:
characterPerspective: full_body
characterBackground: white
tags: hero, child
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: CH-BOLT
name: Bolt
description: A small round clockwork hedgehog the size of a football, with copper quills that chime softly, big round glass eyes and four tiny brass wheels for feet.
prompt: one small round clockwork hedgehog robot standing alone, copper quills, big round glass eyes, four tiny brass wheels, a small winding key on its back, plain light background, polished 3D family animation look
backstory: Invented for this film. Juno built him last winter from a broken music box.
characterGoals: Help Juno and keep her safe.
characterArc: From a worried helper to a proud, patient friend.
personalityNotes: Loyal, careful, a little anxious, loves to count things.
voiceNotes: Boy, small and quick, beeps between words, cheerful and a bit anxious.
speechStyle: Quick, beepy, polite, English
gestureNotes: Spins his key when worried; his quills chime when he rolls.
doDontRules: Do keep him kind and brave in small ways. Don't make him fly, hurt anyone or break the story's rules.
designNotes: Copper quills, glass eyes, brass wheels, a winding key; the same in every shot.
consistencyNotes: Same size and the same copper quills in every appearance.
consistencyLocks: copper quills, round glass eyes, brass wheels
baseReferenceMode: auto
baseAge:
ageVariants:
characterPerspective: full_body
characterBackground: white
tags: sidekick, clockwork
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: CH-SPARROW
name: Mother Sparrow
description: A small brown-and-grey house sparrow with a soft round body, bright black eyes and a tiny grey cap, who sits very still on her nest.
prompt: one small brown and grey house sparrow standing alone, soft round body, bright black eyes, grey cap, plain light background, polished 3D family animation look
backstory: Invented for this film; she is an ordinary sparrow who found the quietest corner in town.
characterGoals: Keep her four eggs warm and safe until they hatch and fly.
characterArc: From a worried mother to a proud one, with four chicks flying.
personalityNotes: Careful, steady, watchful.
voiceNotes: Non-speaking; soft chirps only.
speechStyle: Wordless, soft chirps
gestureNotes: Tilts her head; fluffs her feathers when she is warm.
doDontRules: Do show her safe and calm. Don't show her scared, hurt or alone in danger.
designNotes: Brown back, grey cap, pale chest; chicks are the same colours but smaller and fluffier.
consistencyNotes: Same markings in every appearance.
consistencyLocks: brown back, grey cap, pale chest, bright black eyes
baseReferenceMode: auto
baseAge:
ageVariants:
characterPerspective: full_body
characterBackground: white
tags: sparrow, animal
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

Outfits: none — each character wears one outfit.

## 8. Props & Products

| `id` | type | `name` | `description` | `prompt` | `propStatePrompt` | `brandingColorNotes` | `brandingApplicationPrompt` |
|---|---|---|---|---|---|---|---|
| PROP-BELL | prop | The Great Bell | A huge bronze bell hanging from thick beams in the tower, with a clapper inside. | huge bronze bell with a green patina at the rim and a round clapper | silent: hanging still with a small twig nest tucked against the clapper; ringing: swinging in a wide arc with soft golden sound rings in the air | | |
| PROP-NEST | prop | The Sparrow Nest | A small round twig-and-feather nest with four pale speckled eggs. | small round twig and feather nest with four pale speckled eggs, soft light | eggs: four pale eggs in the nest; chicks: four tiny fluffy chicks with open beaks, peeping | | |
| PROP-HANDBELL | prop | Juno's Handbell | A small bright brass handbell with a wooden handle. | small bright brass handbell with a wooden handle | still: held low; ringing: swinging with a bright arc of tiny sparkles | | |

## 9. Project-wide look

```
styleReferences:
styleWeight:
midjourneyParams:
```

## 10. Director / Creative DNA

```
directorMode: comic
emotionalVector: tender
pacingMode: measured
characterEnergy: playful
cameraBehavior: gliding
editRhythm: motivated
lightingIntent: golden
notes: Keep every moment gentle: nothing scary, no danger to the birds. Hold close shots on the nest a little longer than the rest, and let Bolt's beeps and the handbell carry the humour.
```

## 13. Chapters / Batches

| `name` | `sceneRange` | `sceneCode` prefix convention (UI only) |
|---|---|---|
| Chapter 1: A Quiet Morning | 1–1 | JUNO_001_0010 |
| Chapter 2: Juno and Bolt | 2–2 | JUNO_001_0020 |
| Chapter 3: Something in the Bell | 3–3 | JUNO_001_0030 |
| Chapter 4: The Rope, the Nest and the Wait | 4–6 | JUNO_001_0040 |
| Chapter 5: The Town's Own Bell | 7–7 | JUNO_001_0070 |
| Chapter 6: Two Weeks Later | 8–8 | JUNO_001_0080 |
| Chapter 7: Good Morning, Pennywhistle | 9–9 | JUNO_001_0090 |

## 14. Research sources

| `url` | `title` | `tags` |
|---|---|---|
| https://en.wikipedia.org/wiki/House_sparrow | House sparrow | sparrow, nest |
| https://en.wikipedia.org/wiki/Bell | Bell: general reference article | bell |

## 15. Marketing / extra deliverables

| `category` | `name` | `linkedConceptIds` | `linkedShotNumbers` | `linkedScriptExcerpt` | `aspectRatio` |
|---|---|---|---|---|---|
| thumbnail | Juno and the Silent Bell — thumbnail v1 | CH-JUNO, CH-BOLT, PROP-BELL | 8 | Beep boop! A nest! Four tiny eggs, and a mother sparrow, sitting very still. | 16:9 |

---

# Part D — Bookkeeping

## Reference ID registry

| ID | Type | Name | First appears (batch/scene) |
|---|---|---|---|
| CH-NARRATOR | character | Narrator | Chapter 1 / Scene 1 (voice) |
| CH-JUNO | character | Juno | Chapter 1 / Scene 1 |
| CH-BOLT | character | Bolt | Chapter 2 / Scene 2 |
| CH-SPARROW | character | Mother Sparrow | Chapter 4 / Scene 5 |
| ENV-SQUARE-DAWN | environment | Pennywhistle Town Square — Dawn | Chapter 1 / Scene 1 |
| ENV-BELL-ROOM-DAY | environment | Clock Tower Bell Room — Day | Chapter 3 / Scene 3 |
| ENV-SQUARE-MORNING | environment | Pennywhistle Town Square — Morning | Chapter 6 / Scene 8 |
| PROP-BELL | prop | The Great Bell | Chapter 3 / Scene 3 |
| PROP-NEST | prop | The Sparrow Nest | Chapter 4 / Scene 5 |
| PROP-HANDBELL | prop | Juno's Handbell | Chapter 5 / Scene 7 |

## Pre-push checklist

- [x] Every `environment`, `characters[]`, `products[]` and
      `voiceCharacterId` value exists in the registry above.
- [x] Every `sceneSlugline` matches a script heading exactly.
- [x] `shot` numbers are sequential and unique across the project.
- [x] No enum field holds free text.
- [x] No invented preset ids, voice ids or URLs.
- [x] `cameraMovementPreset` is never blank; cards are `none` and "locked".
- [x] Every speaking character's `voiceNotes` starts with Man, Woman, Boy or Girl.
- [x] Every card says which side draws its text (`drawn: video` or `drawn: app`).
- [x] Bible-level data is not repeated inside shot blocks.
- [x] Narration is in `voiceoverText` with `speakerType` set, not only
      inside `description`.
- [ ] The script is loaded in the app (the Director tool will not open
      without one).
