# Production Bible — Makar Sankranti: the day the Sun turns

# Part A — Project bible

## 3. Project basics

```
title: Makar Sankranti: the day the Sun turns
logline: Every January the sky fills with kites. A one-minute answer to why: the Sun enters Makara, and tradition welcomes its northward course.
directorPersona: None
directorPersonaPrompt:
selectedStyle: Painterly Indian miniature illustration, 9:16 vertical, saffron and deep indigo palette, soft golden rim light, fine gold linework
productionFormat: short
```

Moodboard *(UI only)*:

```
Color Palette: saffron, marigold, deep indigo, touches of vermilion
Lighting: low golden sun, long soft shadows
Composition: tall vertical frames, sky taking the upper two thirds
Environment:
Set Design:
Architecture: flat-roofed old-city houses with carved parapets
Character Design:
Costume:
Hair & Makeup:
Sound Design:
Music: bansuri and soft tanpura drone
VFX:
Editing:
World Building:
Uncategorized:
```

## 4. Universe

```
universeName: The Sun's Year
genre: devotional explainer
tone: warm, reverent, curious
era: present-day India, with one scene from the Mahabharata
coreConflict: A custom everyone follows, and a reason few can state
magicSystem:
technologyLevel:
rules: The Sun is always shown as a golden disc, never as a face or a cartoon. Epic figures follow classical iconography. No modern objects appear in the Mahabharata scene. No battle injury is shown.
history:
mapLegend:
lookStyleIds:
lookNotes: Miniature-painting look throughout. Palette of saffron, marigold and indigo. Never shown: blood, glass-coated kite string, crowds in distress, text overlays inside the image.
```

Glossary:

| `term` | `meaning` |
|---|---|
| मकर संक्रांति (Makara Sankranti) | The Sun's passage into Makara rashi |
| मकर (Makara) | The rashi corresponding to Capricorn |
| धनु (Dhanu) | The rashi corresponding to Sagittarius |
| उत्तरायण (Uttarayana) | The Sun's northward course |
| अर्घ्य (arghya) | Offering of water to the Sun |
| तिल-गुड़ (til-gud) | Sesame and jaggery |

## 5. Map & Factions

N/A — a one-minute explainer; place and power play no part in it.

```
factionsSummary:
```

## 6. Places / Environments

World-level (lore):

N/A — the five production environments below are all the film needs.

Production-level (one row per environment the shots use):

| `id` (ENV-…) | `name` | `description` | `prompt` | `environmentTimeOfDay` |
|---|---|---|---|---|
| ENV-ROOFTOP-DAWN | Old City Rooftop at Dawn | Flat rooftops of an old Indian city at first light, carved stone parapets, a few early kites in a pale saffron sky | old Indian city flat rooftops at dawn, carved stone parapets, pale saffron sky, a few distant paper kites, miniature painting style, soft golden light, vertical frame | sunrise |
| ENV-ROOFTOP-DAY | Old City Rooftop in Daylight | The same rooftops in bright daylight, families on every roof, the sky crowded with kites of many colours | old Indian city rooftops in bright daylight, families gathered on roofs, sky filled with hundreds of colourful paper kites, miniature painting style, warm light, vertical frame | day |
| ENV-ZODIAC-SKY | Zodiac Sky | A deep indigo night sky with the twelve rashis drawn as fine gold line figures along a curved band, the Sun a plain golden disc moving along it | deep indigo night sky, band of twelve zodiac constellations as fine gold line drawings, plain golden sun disc on the band, miniature painting style, vertical frame | night |
| ENV-KURUKSHETRA | Kurukshetra Field at Sunset | A wide, silent plain after battle, empty of people, banners at rest, a low red-gold Sun on the horizon | wide silent plain at sunset, distant resting banners, low red-gold sun on the horizon, no people, miniature painting style, soft haze, vertical frame | sunset |
| ENV-RIVER-GHAT | River Ghat at Sunrise | Stone steps leading into a broad calm river, mist on the water, the Sun rising directly ahead | broad calm river with stone ghat steps at sunrise, light mist on water, sun rising ahead, marigold garlands on the steps, miniature painting style, vertical frame | sunrise |

## 7. Characters

```
id: CH-NARRATOR
name: Narrator
description: Unseen narrator. A warm adult voice that explains without preaching.
prompt: no visual; voice only
backstory: Invented for this film; never appears on screen.
characterGoals: To answer one question clearly in one minute.
characterArc: From a question to its answer.
personalityNotes: Calm, curious, respectful.
voiceNotes: Warm mid-range adult voice, unhurried, clear Hindi diction, Sanskrit names spoken in full.
speechStyle: Short plain sentences, respectful, unhurried, Hindi
gestureNotes:
doDontRules: Do name the source text for any scriptural point. Do ask one question at the start and answer it. Do use the respectful plural for Surya and Bhishma. Do not joke. Do not state disputed points as fact.
designNotes:
consistencyNotes: Same voice in every shot.
consistencyLocks:
baseReferenceMode: auto
baseAge:
ageVariants:
characterPerspective: auto
characterBackground: auto
tags: narrator, voice
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: CH-MEERA
name: Meera
description: A girl of about nine flying a kite on her family's rooftop. Bright eyes, two short plaits, a mustard kurta with a red dupatta tied at the waist.
prompt: nine-year-old Indian girl, two short plaits with red ribbons, mustard yellow kurta, red dupatta tied at the waist, barefoot, joyful upward gaze, miniature painting style
backstory: Invented for this film as the viewer's stand-in. She represents no real or traditional person.
characterGoals: To get her kite higher than anyone's.
characterArc: From simply flying a kite to looking up at the Sun it rises toward.
personalityNotes: Eager, absorbed, quietly delighted.
voiceNotes: She does not speak in this film.
speechStyle: Silent
gestureNotes: Both arms raised to work the string; head tilted back; rises on her toes when the kite climbs.
doDontRules: Do keep her joyful and safe. Do not show her near the roof edge, and do not show cut fingers or sharp string.
designNotes: Small, clear silhouette: two plaits, raised arms, kite string leading up and out of frame.
consistencyNotes: Same clothes and hair in all three shots.
consistencyLocks: two short plaits with red ribbons; mustard kurta; red dupatta at the waist; barefoot
baseReferenceMode: outfit
baseAge: 9
ageVariants:
characterPerspective: full_body
characterBackground: natural
tags: child, guide
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

```
id: DV-BHISHMA
name: Bhishma Pitamah
description: The grandsire of the Kurus, an aged warrior of great dignity with long white hair and beard, lying at rest on a bed of arrows, face serene, gaze on the Sun.
prompt: aged noble warrior with long white hair and full white beard, white and gold garments, lying serenely on a bed of upright arrows, calm face turned to the low sun, no wounds shown, classical Indian miniature painting style
backstory: Traditional figure of the Mahabharata; nothing about him is invented for this film. The epic says he waited on the bed of arrows for Uttarayana (Bhishma Parva; Anushasana Parva).
characterGoals: To leave the body at the time he has chosen.
characterArc: None within this film; he is shown in one moment of stillness.
personalityNotes: Steadfast, composed, at peace.
voiceNotes: He does not speak in this film.
speechStyle: Silent
gestureNotes: Hands folded at the chest; eyes open and steady toward the Sun.
doDontRules: Do show him with dignity and calm. Do not show blood, pain or wounds. Do not shoot from above looking down on him, and do not tilt the horizon. Do not add modern objects.
designNotes: Classical epic iconography: white hair and beard, white garments with gold border, simple gold armlets, a bow laid beside him. The arrows form a level bed beneath him.
consistencyNotes: Appears in one shot only.
consistencyLocks: long white hair and beard; white garments with gold border; level bed of arrows; hands folded at the chest
baseReferenceMode: outfit
baseAge: 
ageVariants:
characterPerspective: full_body
characterBackground: natural
tags: mahabharata, epic-figure
elevenLabsVoiceId:
elevenLabsModelId:
elevenLabsOutputFormat:
```

Outfits: none beyond the base look.

## 8. Props & Products

| `id` (PROP-…) | type (prop/product) | `name` | `description` | `prompt` | `propStatePrompt` | `brandingColorNotes` | `brandingApplicationPrompt` |
|---|---|---|---|---|---|---|---|
| PROP-KITE | prop | Meera's Kite | A diamond-shaped paper kite, red upper half and saffron lower half, with a short white tail | diamond paper kite, red top half, saffron bottom half, short white paper tail, thin cotton string, miniature painting style | Shot 1: low and climbing. Shot 8: high, small, alone against the Sun | | |
| PROP-TIL-LADDU | prop | Plate of Til Laddus | A brass plate of small round sesame and jaggery laddus | brass plate holding small round sesame and jaggery laddus, marigold petals beside it, miniature painting style | | | |

## 9. Project-wide look

```
styleReferences:
styleWeight:
midjourneyParams:
```

## 10. Director / Creative DNA

```
directorMode: prestige
emotionalVector: tender
pacingMode: measured
characterEnergy: playful
cameraBehavior: gliding
editRhythm: motivated
lightingIntent: golden
notes: Reverent and unhurried. The Sun is the visual constant of every shot. The Bhishma shot is still and restrained.
```

## 13. Chapters / Batches

| `name` ("Chapter N: Title" or "Batch NN — Scenes X-Y") | `sceneRange` start–end | `sceneCode` prefix convention *(UI only)* |
|---|---|---|
| Chapter 1: The Question | 1–1 | |
| Chapter 2: The Sun Enters Makara | 2–4 | |
| Chapter 3: Bhishma's Wait | 5–5 | |
| Chapter 4: How the Day Is Kept | 6–7 | |
| Chapter 5: The Answer | 8–8 | |

## 14. Research sources

| `url` | `title` | `tags` |
|---|---|---|
| https://www.drikpanchang.com/sankranti/info/makar-sankranti.html?year=-3029 | Makar Sankranti — Drik Panchang | calendar, definition |
| https://www.theweek.in/webworld/features/society/makar-sankranti.html | Makar Sankranti — The Week | definition, kites |
| https://storytrails.in/?p=13166 | Storytrails — kite flying and Makar Sankranti | kites, uttarayana |
| https://vedapath.app/en/mahabharata/bhishma-parva/122/97 | Mahabharata, Bhishma Parva 122.97 | bhishma, uttarayana |
| https://mahabharataonline.com/translation/mahabharata_13b132.php | Mahabharata, Anushasana Parva, Section CLXVII — K. M. Ganguli translation | bhishma |
| https://www.drikpanchang.com/festivals/bhishma-ashtami/info/bhishma-pitamah-death-time.html | Bhishma Pitamah's death time — Drik Panchang | bhishma, dispute |
| https://anantamias.com/?p=17722 | Makar Sankranti 2026: date, significance and regional celebrations | customs, date |
| https://www.freepressjournal.in/lifestyle/uttarayan-2026-date-time-why-it-is-so-significant | Uttarayan 2026 — The Free Press Journal | customs, gujarat |
| https://www.outlookindia.com/brand-studio/makar-sankranti-faqs-meaning-science-history-and-traditions-explained | Makar Sankranti FAQs — Outlook (brand studio) | kites |

## 15. Marketing / extra deliverables

| `category` | `name` | `linkedConceptIds` | `linkedShotNumbers` | `linkedScriptExcerpt` | `aspectRatio` |
|---|---|---|---|---|---|
| thumbnail | Kite against the Sun | | 8 | यह सूर्य के स्वागत का पर्व है। | 9:16 |

# Part D — Bookkeeping

## Reference ID registry

| ID | Type | Name | First appears (batch/scene) |
|---|---|---|---|
| ENV-ROOFTOP-DAWN | environment | Old City Rooftop at Dawn | Scene 1 |
| ENV-ZODIAC-SKY | environment | Zodiac Sky | Scene 2 |
| ENV-KURUKSHETRA | environment | Kurukshetra Field at Sunset | Scene 5 |
| ENV-RIVER-GHAT | environment | River Ghat at Sunrise | Scene 6 |
| ENV-ROOFTOP-DAY | environment | Old City Rooftop in Daylight | Scene 7 |
| CH-NARRATOR | character (voice) | Narrator | Scene 1 |
| CH-MEERA | character | Meera | Scene 1 |
| DV-BHISHMA | character (epic figure) | Bhishma Pitamah | Scene 5 |
| PROP-KITE | prop | Meera's Kite | Scene 1 |
| PROP-TIL-LADDU | prop | Plate of Til Laddus | Scene 6 |
