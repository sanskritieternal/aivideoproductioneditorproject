<!-- guide: writers | title: Bible template | order: 3 | summary: The empty bible to fill in: universe, characters, places, props. -->

# Production Bible Template (fill once per project)

This is built from **the app's own schema** — the real fields on
`StoryBible`, `WorldbuildingState`, `ReferenceItem`, `CreativeDNAProfile`,
`SceneWallReel` and `ExtraAsset` in `src/types.ts` /
`src/data/worldbuildingTypes.ts` — not generic paraphrased labels. Every
field below shows its exact name in backticks next to the human label.

Fill this out **once**, before scene work starts. For per-scene data,
use `SCENE_TEMPLATE.md` instead — don't repeat anything from this file
per scene.

**Every section now states, up front:**
- **Where**: the exact screen/panel/tab to fill it in by hand.
- **Fill via**: whether an AI agent can set it through the
  `ai-video-studio` MCP tools, and which one — or "UI only" if there is
  no MCP path at all right now. This is verified against
  `src/services/projectAgentTools.ts`, not assumed. See
  `PRODUCTION_BIBLE_FORMAT.md` §15 for the full MCP coverage map.

Formatting rules for every field (length, casing, punctuation) are in
`PRODUCTION_BIBLE_FORMAT.md` §16 — check it before filling in anything
you're unsure how to phrase.

Skip a whole section only if it genuinely doesn't apply to this
project (e.g. a non-fiction/explainer project usually skips §2 Map &
Factions). Leave the heading in with "N/A — [why]" rather than
deleting it, so a reviewer can see it was considered, not missed.

---

## Project basics (`StoryBible` top level)

**Where**: Project tab → **Script** phase → right-hand "Story Bible"
panel (top of the panel, above World/Concept/Style sections).

- **Script Generator package fields** (all in the one `Project basics` block of `3_Production_Bible.md`): `projectType` (the Script page's length setting: `teaser | trailer | short | feature | commercial | micro-drama | reelshort | explainer | documentary-treatment | audiobook | series-pilot | social-short`; the generator starts it from the production format), `commercialSubject` (only for a commercial: `product | fashion | food | sports | automotive | real-estate`), `videoResolution` (optional: the size every shot is filmed at, `480p | 720p | 1080p | 1440p | 2160p`; empty means each engine's own size), `audienceAnalysis` (a few lines), `plotBeats` (filled from the chapters of the script unless written), `projectGroup` (starts from the niche) and `projectSubgroup`. The target audience comes from the brief's `audience`.
- **Title** (`title`) — a plain text box. **Fill via**:
  `project_update_story.title`.
- **Logline** (`logline`) — a plain textarea. **Fill via**:
  `project_update_story.logline`.
- **Director persona** (`directorPersona`) — **Fill via**:
  `project_update_story.directorPersona` (and `directorPersonaPrompt`
  for a custom prompt). A dropdown with fixed built-in options — `None`, `Large-Format
  Realist`, `Kinetic Dialogue`, `Symmetric Pastel`, `Classic Suspense`,
  `Warm Adventure`, `George Lucas`, `Custom` — plus any custom personas
  you've saved in this project. Selecting `Custom` reveals:
  - **Custom Persona Prompt** — a free-text box (placeholder example:
    *"minimalist framing, clinical lighting, slow push-ins, restrained
    color"*) for writing your own director-style prompt from scratch.
  - **Import Personas (JSON)** — upload a JSON file of personas instead
    of typing one.
  - **Persona Stacks** — click "› Persona import, stacks and custom
    prompt" to expand. A stack bundles a name + persona + camera preset
    + lens preset + lighting preset into one reusable saved combo:
    - Stack name (free text)
    - Persona dropdown (same list as above)
    - Camera dropdown — fixed list: `Auto (No Camera Hint)`, `ARRI
      Alexa 35`, `RED V-Raptor 8K`, `Sony Venice 2`, `Blackmagic 6K`,
      `35mm Film`, `16mm Film`, `IMAX 70mm`, `iPhone 15 Pro`.
    - Lens dropdown — fixed list: `Auto (No Lens Hint)`, `14mm Ultra
      Wide`, `24mm Wide`, `35mm`, `50mm`, `85mm Portrait`, `135mm
      Telephoto`, `40mm Anamorphic 2x`, `45mm Tilt-Shift`, `24mm Probe
      Macro`, `58mm Vintage`, and more below those.
    - Lighting dropdown — a long fixed list including `Golden Hour`,
      `Studio`, `Cinematic Warm`, `Neon/Cyberpunk`, `Dramatic/Low Key`,
      `Fantasy/Ethereal`, `Natural/Window`, `Rembrandt`, `Split
      Lighting`, `Butterfly`, `Rim Lighting`, `Silhouette`, `Practical`,
      `Volumetric`, `Bioluminescence`, `Candlelight`, `Hard Light`,
      `Blue Hour`, `Chiaroscuro`, and more — open the dropdown in-app
      to see the current full list.
    - "Save Stack" button saves it; a saved stack shows as a card
      (e.g. *"QA Dawn Cinema — Director: None · Camera: Auto (No Camera
      Hint) · Lens: Auto (No Lens Hint) · Light: Golden Hour"*) with
      **Apply to All Shots**, **Load**, and **Delete** actions.
  A saved Stack itself (the bundle + its Save/Load/Apply buttons) is a
  UI convenience with no MCP path — but the persona and prompt it
  bundles can be set directly via `directorPersona`/`directorPersonaPrompt`.
- **Selected style** (`selectedStyle`) — a free-text box labeled
  "Visual Style" with a "Presets" link (opens a library of dozens of
  named visual-style thumbnails you can pick to prefill the text, e.g.
  Documentary, Vintage 70s, 3D Animation, Grindhouse, Claymation,
  Synthwave — or just type your own). **Fill via**:
  `project_update_story.selectedStyle`.
- **Target audience** (`targetAudience`) — a plain text box (who the film is for). In a script package it comes from the brief's `audience`. **Fill via**: `project_update_story.targetAudience`.
- **Film look** (`filmLook`, `FilmLookSettings`) — the project-wide look, set next to the art style. **Where**: the editor's film look controls, beside the art style. **Fill via**: `project_update_film_look`, which changes only the fields you pass:
  - `primary`: the main complete look, by id or name (`"none"` clears it and the secondary).
  - `secondary`: an optional lighter second look; needs a primary. `secondaryShare` sets its share, 10 to 50 percent.
  - `layers`: other looks by id or name, one per type (up to three optical looks). `[]` clears them.
  - `intensity`: 0 to 100. 0 is off, 1–20 subtle, 21–40 light, 41–60 balanced (default 50), 61–80 strong, 81–100 extreme.
  - `locked`: keeps the look for the whole production; a locked look refuses changes until unlocked. The art style is not affected.
  - `sceneAdapt`: adds one sentence per shot for its kind of scene (night, dusk or day; inside or outside). Off by default.
  - `clear`: removes the primary, secondary and layers.
  A single shot can leave or change the project look with its own `filmLookOverride` (see `SCENE_TEMPLATE.md`). In a script package the generator writes the project look into `3_Production_Bible.md`.
- **Moodboard** (`categorizedMoodboard`) — **UI only, no MCP path**.
  Go to the **Moodboard** tool (left sidebar, separate from Script).
  Pick a board from the left list, then either click **Upload images**,
  drag-and-drop, paste from clipboard, or click **Import research**
  to pull from the Research tool's results. Double-click the canvas to
  add a text note instead of an image. File each reference under its
  own department board, don't lump them together:
  - Color Palette:
  - Lighting:
  - Composition:
  - Environment:
  - Set Design:
  - Architecture:
  - Character Design:
  - Costume:
  - Hair & Makeup:
  - Sound Design:
  - Music:
  - VFX:
  - Editing:
  - World Building:
  - Uncategorized: (only if it genuinely doesn't fit a board above)

## §1 — Universe (`storyBible.worldbuilding`, type `WorldbuildingState`)

**Writing tip: the look notes, genre, tone and rules can reach every picture.** The app adds the look notes and short genre, tone and era
labels to the picture prompts, and reads "no ..." sentences as things to keep out. So keep text rules ("no text except the title card") out of
`lookNotes`, and avoid the word "family" in `genre` and `lookNotes` (the model draws families; "gentle adventure" works). `rules` say how
the world works; a rule about what shots show ("No shot shows danger to the birds") does not belong there and is dropped from picture prompts.

**Where**: Project tab → **World** phase → **Universe** sub-tab.
**Fill via**: `project_update_world` (see field notes below for what
it does and doesn't cover).

- **Universe name** (`universeName`) — text box. MCP: ✅
- **Genre** (`genre`) — text box with clickable preset chips (Dark
  fantasy, High fantasy, Space opera, Cyberpunk, Post-apocalyptic,
  Solarpunk, Steampunk, Mythic antiquity, +10 more) that fill the box;
  typing your own is also fine. MCP: ✅
- **Sub-genre** (`subGenre`) — story blend chips (for example heist or slow-burn mystery); optional. MCP: ✅ (`project_update_world.subGenre`)
- **Tone** (`tone`) — same chip-or-type pattern (Melancholic, Epic,
  Dangerous, Hopeful, Playful, Grim, Mysterious, Romantic, +8 more).
  MCP: ✅
- **Era** (`era`) — chip-or-type (Bronze age, Late medieval, Age of
  sail, Pre-industrial, Industrial revolution, Interwar years, Near
  future, +6 more). MCP: ✅
- **Core conflict** (`coreConflict`) — textarea. MCP: ✅
- **Magic system / governing principle** (`magicSystem`) — under a
  collapsed "› World rules, magic and history" section; labeled "Magic
  or power logic" with chips (No magic only belief, Costly blood magic,
  Elemental binding, Ancestor spirits, Divine covenants, +5 more).
  MCP: ✅ (field name `magicSystem`)
- **Technology level** (`technologyLevel`) — chip-or-type (Pre-
  industrial, Clockwork and steam, Arcane machinery, Early electricity,
  Cybernetics and neural links, +4 more). MCP: ✅
- **Rules** (`rules`) — in the same collapsed section, labeled "Rules
  of the world". MCP: ✅
- **History** (`history`) — same section, labeled "History snapshot".
  MCP: ✅
- **Map legend** (`mapLegend`) — on the **Map** sub-tab, labeled "Map
  legend and travel rules". MCP: ✅
- **Factions summary** (`factionsSummary`) — back on Universe tab.
  MCP: ✅
- **Look style refs** (`lookStyleIds`) — on the **Look** sub-tab: pick
  up to 4 from a large library of named style thumbnails (Surrealist,
  Documentary, Vintage 70s, 90s Anime, 3D Animation, Polaroid, VHS,
  Technicolor, Grindhouse, Ethereal, Claymation, Papercraft, Infrared,
  Pop Art, Glitch Art, Retro-Futurism, Dark Academia, Cyber-Goth,
  Biopunk, Synthwave, Origami World, Neon Noir, Pencil Sketch, 8-Bit
  Retro, and more). MCP: ✅ (pass the preset ids as `lookStyleIds[]`).
- **Look notes** (`lookNotes`) — free-text box next to the Look
  picker, labeled "Art direction notes". MCP: ✅ (field name `lookNotes`)
- **Custom looks** (`customLooks[]`, `WorldbuildingCustomLook`) — looks
  defined in this project (`label`, `prompt`, `avoid`); a look you select
  is listed in `lookStyleIds` by its id. In a script package they are in
  section 9 of `3_Production_Bible.md`. (The package's section numbers,
  here and in §7, refer to that file, not to this template.)

### Lore glossary (`glossary[]`)

**Where**: World → **Lore** sub-tab. **Fill via**:
`project_update_world.glossary[]` (`term`, `meaning`). The UI also
offers one-click "Starter packs" (Ranks and titles, Magic terms, Tech
jargon, Faith and rites, Travel and trade, Creatures) that add 4–5
terms each — faster than typing from scratch if any pack fits.

| `term` | `meaning` | `category` | `details` | `visualCue` | `usage` |
|---|---|---|---|---|---|
| | | | | | |

`category` is one of `title | place | object | power | technology | faith | creature | concept | slang | event`; `details` (origin, who uses it), `visualCue` (how it looks on screen, for an image prompt) and `usage` (an example line) are optional. In a script package the last four columns are written only when one of them is filled.

## §2 — Map & Factions (`worldbuilding.mapRegions[]` / `worldbuilding.factions[]`)

*(N/A if this project has no in-universe geography or political
factions — common for explainer/documentary content.)*

### Regions (`WorldbuildingMapRegion`)

**Where**: World → **Map** sub-tab. Click "+" to add a region marker,
drag it to position on the map canvas, then fill its detail panel on
the right. **Fill via**: `project_update_world.mapRegions[]` — covers
`name`, `kind`, `climate`, `terrain`, `summary`, `notes`.

| `name` | `kind` | `climate` | `terrain` | `summary` ("Why it matters") | `factionIds` ("Controlled by", UI only) | `notes` |
|---|---|---|---|---|---|---|
| | | | | | | |

`kind` is a dropdown (the app shows capitalised names; in a script package write the lowercase value): `kingdom | continent | city | wildlands |
landmark | sea | route`. `factionIds` ("Controlled by") is set by
picking an existing faction from a dropdown in the app — via MCP it's
set from the other direction instead: pass this region's name as a
faction's `baseRegionId` in `project_update_world.factions[]`. (`x`,
`y`, `color` are the map pin's position and color — UI only, set
visually by dragging the pin; the app auto-places new regions in a
grid when added via MCP.)

### Factions (`WorldbuildingFaction`)

**Where**: World → **Factions** sub-tab. Click "+" to add one.
**Fill via**: `project_update_world.factions[]` — covers everything
below, including `baseRegionId` (pass the region's exact name or id;
it's resolved against the Regions table above, in this or an earlier
call).

| `name` | `archetype` | `influence` | `leader` | `baseRegionId` ("Base region") | `agenda` | `beliefs` | `allies` | `rivals` | `notes` ("Visual identity") |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

## §3 — Places / Environments (two separate types)

### World-level (`worldbuilding.environments[]`, type `WorldbuildingEnvironment`)

**Where**: World → **Places** sub-tab. Click "+" to add one. **Fill
via**: `project_update_world.environments[]` — covers everything below,
including `linkedRegionId` (pass the region's exact name or id).

| `name` | `containerType` | `linkedRegionId` | `biome` | `mood` | `purpose` ("Used for") | `description` ("What it feels like") | `hazards` | `resources` | `notes` ("Set design notes") |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

`containerType` is a dropdown (the app shows capitalised names; in a script package write the lowercase value): `city | region | dungeon | settlement |
frontier | sanctuary`. In a script package these rows are the table headed `World-level (lore):` in section 6 (the one without an `id` column); regions and factions are the tables headed `Regions:` and `Factions:` in section 5, and `linkedRegionId` / `baseRegionId` hold a region's name.

### Production-level (`storyBible.references[]`, `type: 'environment'`, the shootable visual asset — one row per environment your scenes actually use)

**Where**: Project tab → **Concept** phase → **Environments** area.
**Fill via**: `project_upsert_reference` (`type: 'environment'`) —
covers `id`, `name`, `description`, `prompt`, `environmentTimeOfDay`
(`auto | day | night | sunset | sunrise`; shown as a dropdown under the
Angles/Time of Day sub-tab). `environmentCoverageZones` (optional list of
the zones the camera covers in this place) is also a field of this type.

| `id` (`ENV-...`) | `name` | `description` | `prompt` | `environmentTimeOfDay` |
|---|---|---|---|---|
| | | | | |

## §4 — Characters (`storyBible.references[]`, `type: 'character'`, type `ReferenceItem`)

**Where**: Project tab → **Concept** phase → **Characters** area →
**Base Ref** sub-tab for most fields below; **Angles**/**Outfits**/
**Ages** sub-tabs for the fields noted as such.

**Fill via**: `project_upsert_reference` (`type: 'character'`) — covers
every field below. `ageVariants` need a picture per age, so the pictures
are made in the app, but a script package can write the labels and ages
(`Child = 8; Elder = 72`) and the import creates the variants.

One block per character/deity/narrator that appears anywhere in the
project (too many fields for a table — copy this block per character).
`id` prefix: `CH-` generic character, `DV-` deity/mythic character —
adjust prefixes to fit your own project if neither fits.

```
id:
name:
description:
prompt: (image-gen prompt for the reference image)
backstory:
characterGoals:
characterArc:
personalityNotes:
voiceNotes:
speechStyle:
gestureNotes:
doDontRules:
designNotes: (costume/materials that define the look)
consistencyNotes: (traits that must stay identical across every shot)
consistencyLocks: (specific visual details locked across shots, e.g. "emerald ring on gold chain"; separate locks with semicolons, not commas)
lockStates: (optional — MCP field name for the lock strictness, as `lock = state` separated by semicolons; states: locked (the default), flexible, scene-dependent, not applicable; each lock must be in consistencyLocks; settable via `project_upsert_reference`, checked 2026-12-06)
recognitionSignature: (what makes the character recognisable at a glance; put first among the identity details of every prompt; settable via `project_upsert_reference`)
relationships: (optional — who this character is to the others, as `Name: kind (optional note)` separated by semicolons, e.g. `Bolt: best friend (rides on her shoulder); Ana: student`; settable via `project_upsert_reference`, checked 2026-12-06)
baseAge:
ageVariants: (Ages sub-tab; "Label = age" separated by semicolons, e.g. Child = 8; Elder = 72 — the pictures are made in the app; only if the character appears at more than one age)
outfits: (Outfits sub-tab; "Name = what is worn | when: note" separated by semicolons, at most 3, only the clothes — see the Outfits table below)
baseReferenceMode: (auto / neutral / outfit — neutral for a person who changes costumes, outfit for a creature, uniform or armour)
scaleReferenceNote: (optional — height, proportions or a comparison object)
useNotesInPrompts: (optional — true or false; empty keeps the default of the editor, off)
characterPerspective: (sent as `perspective` — auto / close_up / full_body / side / profile_full / back)
characterBackground: (sent as `background` — auto / white / black / green / natural)
tags:
elevenLabsVoiceId: ("Fetch Voices" in the UI pulls your real ElevenLabs voice list; never invent an ID even though this field is scriptable)
elevenLabsModelId:
elevenLabsOutputFormat:
```

**Outfits** (`outfits[]`, type `CharacterOutfit` — only if a character
wears more than one outfit across the project). **Where**: Concept →
Characters → **Outfits** sub-tab. **Fill via**: `project_upsert_outfits`
(`referenceName` or `referenceId`, then `outfits[]`) — fully covered,
nothing UI-only here.

| `name` | `description` | `prompt` (clothes/hair/accessories only) |
|---|---|---|
| | | |

In a script package the outfits are one line in the character block: `outfits: Festival wrap = saffron cotton wrap, brass bracelets | when: the kite scene; Rooftop jacket = a blue quilted jacket` (`when:` is the description). A shot then names who wears what with `outfitSelections: Meera = Festival wrap`.

## §5 — Props & Products (`storyBible.references[]`, `type: 'prop' \| 'product'`)

**Where**: Project tab → **Concept** phase → **Props** or **Branding**
area (products live under Branding, props under Props).
**Fill via**: `project_upsert_reference` (`type: 'prop'` or
`'product'`) — covers every field below.

| `id` (`PR-...`) | `name` | `description` | `prompt` (the object only, 12–30 words) | `propStatePrompt` | `leaveOut` (optional) | `brandingColorNotes` | `brandingApplicationPrompt` |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

A prop's `prompt` describes the object only: what it is, material, colour, a detail or two. No style line (the app adds the look), no
people, no place, no words about text and no "no ..." rules; those made the image model draw families, birds and made-up titles around
the object. `leaveOut` lists things the picture must not show (`chains, a bird`); the app adds it as "Do not include: ...".

## §6 — Project-wide branding/look (`storyBible` top level)

**Where**: mostly the Script phase's Story Bible panel (Visual Style
box = `selectedStyle`, already covered in Project basics) plus
**Concept** phase → **Style** area for the rest. **Fill via**:
`project_update_story` — covers all four fields below.

- **Style references** (`styleReferences[]`): image URLs used as the
  generation style lock; pass URLs and the app stores each as an
  uploaded-source style reference.
- **Style weight** (`styleWeight`): a slider/number, 0–1000.
- **Model params string** (`midjourneyParams`): a text box (e.g.
  Midjourney flags).
- **Production format** (`productionFormat`): a dropdown — `feature |
  short | commercial | microdrama | music-video | documentary | social
  | explainer | audiobook | animated-series | podcast | corporate |
  game-trailer | arch-viz | travel | devotional`.

## §7 — Director / Creative DNA (`storyBible.creativeDNA`, type `CreativeDNAProfile`, default for the whole project)

**Where**: Project tab → **Storyboard** phase → **Director** tool, or
a dedicated Creative DNA panel reachable from there — sliders/dropdowns
for each of the 7 enum fields below. **Fill via**:
`project_update_creative_dna`.

- **Director mode** (`directorMode`): dropdown — `intimate | prestige |
  kinetic | dreamlike | documentary | comic | product_hero`
- **Emotional vector** (`emotionalVector`): dropdown — `restrained |
  tender | charged | anxious | triumphant`
- **Pacing mode** (`pacingMode`): dropdown — `slow_burn | measured |
  urgent | hyper_cut`
- **Character energy** (`characterEnergy`): dropdown — `stoic |
  playful | authoritative | chaotic | vulnerable | magnetic`
- **Camera behavior** (`cameraBehavior`): dropdown — `locked | gliding
  | handheld | aggressive`
- **Edit rhythm** (`editRhythm`): dropdown — `invisible | motivated |
  music_led | trailer`
- **Lighting intent** (`lightingIntent`): dropdown — `natural |
  contrast | golden | neon | studio`
- **Notes** (`notes`): free text (exceptions to the default — e.g.
  "treat X-type scenes differently")

In a script package the project's own director personas and persona presets are two tables under section 10, headed `Custom personas:` (`id`, `label`, `summary`, `prompt`) and `Persona presets:` (`label`, `directorPersonaId`, `cameraPresetId`, `lensPresetId`, `lightingPresetId`); the import merges them with the ones the project has (personas by id, presets by name).

## §8 — Script (`storyBible.script`)

**Where**: Project tab → **Script** phase → Editor mode (plain text).
**Fill via**: `project_update_story.script`. See
`SCRIPT_FORMAT_RULES.md` for slugline formatting. Not duplicated here.

**§9 (Storyboard) and §10 (Filming) are per-scene, not bible-level** —
fill those in `SCENE_TEMPLATE.md` instead, once per shot.

## §11 — Chapters / Batches (`SceneWallReel` for the batch itself; `sceneCode`/`vfxLabel` are per-scene fields on `SceneWallSceneCard`, not on the reel — listed here for convenience since they're set once per batch convention)

**Where**: Project tab → **Storyboard** phase → **Scene Wall** tool.
**Fill via**: `project_upsert_reels` — covers `name` and `sceneRange`
(as `sceneStart`/`sceneEnd`). `sceneCode`/`vfxLabel` are per-scene
fields on `SceneWallSceneCard`, not the reel — still UI only, assigned
when a scene is placed in a reel.

| `name` ("Batch NN — Scenes X-Y") | `sceneRange` | Scene-code prefix convention (applied to each scene's own `sceneCode`, UI only) |
|---|---|---|
| | | |

## §12e — Review

No bible data to fill in — this phase only analyzes what's already
built (continuity, pacing, visual consistency) once shots exist.
Nothing to prepare here ahead of time. (Reachable via
`project_review_continuity` for an agent to *trigger* a check — but
there's no data to author.)

## §12f — Research & sourcing (`ResearchSourceLink`)

**Where**: Project tab → **Research** tool → add a source URL/title/
tags manually, or run Internal Research to find them automatically.
**Fill via**: `project_upsert_research_sources` (matched by `url`).
Running an Internal Research search itself is still UI only — this
tool is for recording citations an agent already knows.

| `url` | `title` | `tags[]` |
|---|---|---|
| | | |

## §13 — Marketing / extra deliverables (`storyBible.extraAssets`, type `ExtraAsset`)

**Where**: Project tab → **Marketing** phase → pick a tab (Movie
Poster, Thumbnail, Social Media, Promo Material, Custom) and generate/
upload there. **Fill via**: `project_upsert_extra_assets` — covers the
metadata (`category`, `name`, `linkedConceptIds[]`,
`linkedShotNumbers[]`, `linkedScriptExcerpt`, `aspectRatio`), matched by
category + name. Generating the actual poster/thumbnail image is still
a UI action, same as how creating a reference doesn't render its
portrait on its own.

*(Usually filled in later, once scenes exist — leave blank for now or
note planned deliverables.)*

| `category` (poster/thumbnail/social_media/promo/custom) | `name` | `linkedConceptIds[]` | `linkedShotNumbers[]` | `linkedScriptExcerpt` | `aspectRatio` |
|---|---|---|---|---|---|
| | | | | | |

### Publish details and extra documents (script package only)

These are written by the script generator into the package's `Extras/`
folder. The app keeps them with the project, but no MCP tool sets them, so
fill them in the editor. Nothing in the bible table above depends on them.

- **Publish details** (`publishDetails`, `PublishDetails`): the title
  options (`titles`), the chosen title (`chosenTitle`) and why (`titleReason`),
  the description, `tags`, the thumbnail text and prompt (`thumbnailText`,
  `thumbnailPrompt`), and the shot the thumbnail is based on
  (`thumbnailBasedOnShot`). The generator writes them to
  `Extras/YouTube_Metadata.md`. **Fill via**: UI only.
- **Extra documents** (`extraDocuments[]`, `ExtraDocument`): other written
  extras (for example an Instagram caption). Each has an `id` (the file name
  without the folder and ending, in lower case, such as `instagram_caption`),
  a `name` (from the heading) and a `fileName` (such as
  `Extras/Instagram_caption.md`). A later import of the same file replaces
  it. **Fill via**: UI only.

## Reference ID registry

Keep this updated as you add entries across §3–§5 and across batches —
this is how you avoid ID collisions or duplicate entities with
different IDs later. (This table is your own bookkeeping, not an app
field — nowhere in the app to "fill" this, just keep it current here.)

| ID | Type | Name | First appears (batch/scene) |
|---|---|---|---|
| | | | |

## Optional/advanced layers — fill only if you use them

- **Scene Map (blocking)** (`SceneMapState`) — **Where**: left sidebar
  → Scene Map tool. Floor plan, character/camera placement, shot list,
  per scene with staging. **Fill via**: UI only. Not bible-level;
  per-scene use.
- **Set Design (3D previs)** — **Where**: left sidebar → Set Design
  tool (a Blender-style 3D editor: Layout/Camera/Lighting/Assets tabs).
  **Fill via**: UI only. Project-level if a set recurs across scenes.
- **Sound (voice/music/SFX/mix)** — **Where**: left sidebar → Sound
  tool (Voice/Music/SFX/Stems tabs, own timeline). **Fill via**: UI
  only, per music-cue and per-shot; see `SCENE_TEMPLATE.md`'s optional
  extras. Nothing project-level to fill in here beyond deciding your
  music/voice providers.
- **Avatar (presenter)** — **Where**: left sidebar → Avatar tool.
  **Fill via**: UI only. If the project uses an on-camera AI presenter/
  narrator rather than a voiced-only narrator.
- **Microdrama Studio** — a separate pipeline entirely; only relevant
  if producing commercial vertical short-drama. See
  `PRODUCTION_BIBLE_FORMAT.md` §18.

## Appendix — generated reference (rebuilt by build_docs)

This appendix is rebuilt from the app source by the build script. Do not edit between the markers. Every field, option and tool the app reads is listed here; the sections above explain them.

### bible-fields

<!-- BEGIN GENERATED: bible-fields -->
#### `BASICS_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| title | Title | text | yes |  | Three to ten words. |
| logline | Logline | long | yes |  | Two lines: what the film is and what happens. |
| directorPersona | Director persona | text |  |  | None unless you want one. |
| directorPersonaPrompt | Director persona prompt | long |  |  | Only when a persona is set. |
| selectedStyle | Selected style | long | yes |  | The look, the aspect ratio, the palette and the light. Starts from the brief. |
| productionFormat | Production format | text | yes |  | One of the app's sixteen formats. Starts from the brief. |
| projectType | Script length type | select |  | teaser, trailer, short, feature, commercial, micro-drama, reelshort, explainer, documentary-treatment, audiobook, series-pilot, social-short | The Script page's length setting. Starts from the production format; change it when the film is another kind. |
| commercialSubject | Commercial subject | select |  | product, fashion, food, sports, automotive, real-estate | Only for a commercial: adds one camera guide line to the Director. Empty for any other film. |
| videoResolution | Video resolution | select |  | (all of VIDEO_RESOLUTION_LADDER) | Optional. The size every shot is filmed at (480p to 2160p) unless a shot names its own. Empty: the engines own size. An engine that cannot make it uses the nearest. |
| projectLanguage | Project language | select |  | (all of SCRIPT_LANGUAGES.map((language) => language.code)) | The language of the film as a short code (en, hi, bn, pa, gu, ta, te, kn, ml). Starts from the narration language of the brief. The narrator voice suggestion starts from it. Empty: the app reads it from the narrated lines. |
| audienceAnalysis | Audience analysis | long |  |  | Optional. Who watches, what they already know, what they want, in a few lines. |
| plotBeats | Plot beats | long |  |  | Optional. Filled from the chapters of the script unless you write it here. |
| projectGroup | Project group | text |  |  | Where the project is filed in the app. Starts from the niche. |
| projectSubgroup | Project subgroup | text |  |  | Optional. |

#### `UNIVERSE_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| universeName | Universe name | text |  |  | The world's name. |
| genre | Genre | text |  |  | A word for how the film feels. Not "family" or "kids". |
| subGenre | Story blend | text |  |  | Optional. How the story is built, as a few words separated by commas (heist, slow-burn mystery). |
| tone | Tone | text |  |  | Three words at most. |
| era | Era | text |  |  | When and where. |
| coreConflict | Core conflict | long |  |  | What the story turns on. |
| magicSystem | Magic system | long |  |  | What is impossible and what is not. |
| technologyLevel | Technology level | text |  |  | What tools exist. |
| rules | Rules | long |  |  | How the world works: things a shot can obey or break. Not rules about what shots show. |
| history | History | long |  |  | The background a shot may lean on. |
| mapLegend | Map legend | text |  |  | Only if there is a map. |
| lookStyleIds | Look style ids | text |  |  | Leave empty unless you know the app's ids. |
| lookNotes | Look notes | long |  |  | Palette, light and what is never shown. Say how the film looks; keep text rules out. |

#### `REGION_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| name | Region name | text | yes |  | Unique among the regions. |
| kind | Kind | select | yes | continent, kingdom, city, wildlands, landmark, sea, route |  |
| summary | Why it matters | long |  |  |  |
| climate | Climate | text |  |  |  |
| terrain | Terrain | text |  |  |  |
| notes | Notes | long |  |  |  |

#### `FACTION_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| name | Faction name | text | yes |  | Unique among the factions. |
| archetype | Archetype | text |  |  | For example order, guild, rebels, court. |
| influence | Influence | text |  |  |  |
| leader | Leader | text |  |  |  |
| baseRegionId | Base region | text |  |  | The name of a region above, or empty. |
| agenda | Agenda | long |  |  |  |
| beliefs | Beliefs | long |  |  |  |
| allies | Allies | text |  |  |  |
| rivals | Rivals | text |  |  |  |
| notes | Visual identity | long |  |  | Colours, emblems, dress. |

#### `SPOT_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| name | Place name | text | yes |  | A place of the world (lore), not a shootable set: those are in Places. |
| containerType | Type | select | yes | region, city, dungeon, settlement, frontier, sanctuary |  |
| linkedRegionId | Region | text |  |  | The name of a region above, or empty. |
| biome | Biome | text |  |  |  |
| mood | Mood | text |  |  |  |
| purpose | Used for | text |  |  |  |
| description | What it feels like | long |  |  |  |
| hazards | Hazards | long |  |  |  |
| resources | Resources | long |  |  |  |
| notes | Set design notes | long |  |  |  |

#### `WORLD_LOOK_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| label | Look name | text | yes |  | Unique among the looks. |
| prompt | Style text | long | yes |  | The look in words an image model follows: palette, light, materials. |
| avoid | Never show | text |  |  | Comma-separated things that must never appear with this look. |

#### `GLOSSARY_EXTRA_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| category | Type | select |  | title, place, object, power, technology, faith, creature, concept, slang, event |  |
| details | Details | long |  |  | Origin, who uses it, what it means for the story. |
| visualCue | On-screen look | long |  |  | How it looks on screen, written so it can go into an image prompt. |
| usage | Example line | text |  |  | A line of dialogue or narration that uses the term. |

#### `PERSONA_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| id | Persona id | text | yes |  | Lowercase with hyphens. A project persona, picked by id in the Director Persona lists. |
| label | Name | text | yes |  |  |
| summary | Summary | text |  |  | One line. |
| prompt | Persona prompt | long | yes |  | How this director shoots, in words a model follows. |

#### `STACK_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| label | Stack name | text | yes |  | A saved set of choices the Director can apply at once. |
| directorPersonaId | Director persona id | text |  |  | An id of the editor, or one of your personas above. |
| cameraPresetId | Camera | text |  |  | A camera preset id, or empty. |
| lensPresetId | Lens | text |  |  | A lens preset id, or empty. |
| lightingPresetId | Lighting | text |  |  | A lighting preset id, or empty. |

#### `LOOK_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| styleReferences | Style references | text |  |  | Only if you gave them. |
| styleWeight | Style weight | text |  |  | Only if you gave it. |
| midjourneyParams | Midjourney parameters | text |  |  | Only if you gave them. |

#### `FILM_LOOK_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| filmLook | Film look | text |  |  | One complete look, such as Amber. Leave every film look key empty when the brief asks for none. |
| filmLookSecondary | Second look | text |  |  | Optional, lighter. Needs a film look. |
| filmLookSecondaryShare | Second look share | text |  |  | 10 to 50 (percent of the blend). Needs a second look. |
| filmLookLayers | Layers | text |  |  | Palettes, atmosphere, film, tonal or optical looks, separated by semicolons: Mist; Light Leak. |
| filmLookIntensity | Strength | text |  |  | 0 to 100; 50 is balanced. Only if you gave a strength. |
| filmLookLocked | Locked | text |  |  | yes or no. no unless you asked for a lock. |
| filmLookSceneAdapt | Adapt to the scene | text |  |  | yes or no. no unless you asked for it. |

#### `DNA_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| directorMode | Director mode | select | yes | intimate, prestige, kinetic, dreamlike, documentary, comic, product_hero | The overall style of direction. |
| emotionalVector | Emotional vector | select | yes | restrained, tender, charged, anxious, triumphant | Where the feeling goes. |
| pacingMode | Pacing | select | yes | slow_burn, measured, urgent, hyper_cut | How fast it moves. |
| characterEnergy | Character energy | select | yes | stoic, playful, authoritative, chaotic, vulnerable, magnetic | How the characters carry themselves. |
| cameraBehavior | Camera behaviour | select | yes | locked, gliding, handheld, aggressive | How the camera moves. |
| editRhythm | Edit rhythm | select | yes | invisible, motivated, music_led, trailer | How the cuts feel. |
| lightingIntent | Lighting intent | select | yes | natural, contrast, golden, neon, studio | The light. |
| notes | Notes | long |  |  | The one or two rules that matter most. Rules about what shots show go here. |

#### `CHARACTER_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| id | Code | text | yes |  | CH-NAME for a person or creature, DV-NAME for a deity. Given by the app. |
| name | Name | text | yes |  | Unique across the bible. |
| description | Description | long | yes |  | Who they are and how they look. |
| prompt | Reference prompt | long | yes |  | One character alone on a plain background, no bystanders or creatures behind. |
| backstory | Backstory | long |  |  | Say whether the figure is traditional, historical or invented for this film. |
| characterGoals | Goals | long |  |  | What they want. |
| characterArc | Arc | long |  |  | How they change. |
| personalityNotes | Personality | long |  |  |  |
| voiceNotes | Voice notes | long |  |  | Start with Man, Woman, Boy or Girl, then the voice. |
| speechStyle | Speech style | text |  |  | Two to four short descriptors separated by commas. |
| gestureNotes | Gestures | long |  |  |  |
| doDontRules | Do and don't rules | long |  |  | What they say or never say; what a felt-but-unseen presence must not look like. |
| designNotes | Design notes | long |  |  | Costume and look details. |
| consistencyNotes | Consistency notes | long |  |  |  |
| relationships | Relationships | long |  |  | Who they are to the other characters, as "Name: kind (optional note)" separated by semicolons, for example "Bolt: best friend (rides on her shoulder); Ana: student". Use names of characters in this bible; leave empty when there is nothing to say. |
| consistencyLocks | Consistency locks | long |  |  | Short, literal details that must not change, separated by semicolons. Step 4 repeats them in every shot. |
| lockStates | Lock states | long |  |  | Optional. How strict each lock is, as "lock = state" separated by semicolons; state is locked (the default), flexible, scene-dependent or not applicable, for example "red scarf = scene-dependent". Flexible and not applicable locks need not be repeated in shot prompts. |
| recognitionSignature | Recognition signature | text |  |  | Optional. One short line: what makes the character recognisable at a glance. It goes first among the identity details of every picture prompt. |
| baseReferenceMode | Base reference mode | select |  | auto, neutral, outfit | What the base picture wears: neutral (a plain base layer, for a person who changes costumes), outfit (the look as described, for creatures, uniforms and armour), or auto. |
| baseAge | Base age | text |  |  | A number. Every age word in the description must agree with it. |
| outfits | Outfits | long |  |  | Optional. The costumes the film needs, as "Name = what is worn \| when: optional note" separated by semicolons, for example "Festival wrap = saffron cotton wrap, brass bracelets \| when: the kite scene". Only the clothes; one per distinct costume in the script, at most 3. Empty when the character wears one look. |
| ageVariants | Age variants | text |  |  | Optional. The same character at other ages, as "Label = age" separated by semicolons, for example "Child = 8; Elder = 72". Only when the film shows the character at another age; the base age is not repeated. |
| characterPerspective | Perspective | select |  | auto, close_up, full_body, side, profile_full, back | How the reference picture is framed. auto unless the character needs a particular view. |
| characterBackground | Background | select |  | auto, white, black, green, natural | The background of the reference picture. auto unless the look needs a studio colour. |
| scaleReferenceNote | Scale note | long |  |  | Optional. How big the character is: height, proportions, or a comparison object ("a head taller than the door frame"). Used when a shot must show size. |
| useNotesInPrompts | Use notes in prompts | select |  | true, false | Leave empty for the default of the editor (off). true puts the rules, gestures, personality and design notes into every picture and video prompt of this character. |
| tags | Tags | text |  |  | Lowercase, hyphens, separated by commas. |
| elevenLabsVoiceId | ElevenLabs voice id | text |  |  | Leave empty; it is fetched in the app. |
| elevenLabsModelId | ElevenLabs model id | text |  |  | Leave empty. |
| elevenLabsOutputFormat | ElevenLabs output format | text |  |  | Leave empty. |

#### `PROP_FIELDS`
| Key | Label | Kind | Required | Options | What it holds |
|---|---|---|---|---|---|
| name | Name | text | yes |  | Unique across the bible. |
| type | Type | select | yes | prop, product |  |
| description | Description | long | yes |  |  |
| prompt | Image prompt | long | yes |  | The object only: what it is, material, colour, details, 12 to 30 words. No people, place, style, text or "no ..." rules. |
| propStatePrompt | State prompt | long |  |  | When the object changes state: "silent: ...; ringing: ...". |
| brandingColorNotes | Branding colour notes | long |  |  | Only for a product. |
| brandingApplicationPrompt | Branding application | long |  |  | Only for a product. |
| leaveOut | Leave out | long |  |  | Optional. What the picture of the object must not contain, as a short phrase ("any text, any hands"). The editor adds it to the prompt as "Do not include: ...". |
<!-- END GENERATED: bible-fields -->

### story-fields

<!-- BEGIN GENERATED: story-fields -->
#### `StoryBible`

| Field | Type | What it holds |
|---|---|---|
| `customCamera?` | { movements: Array<{ id: string; label: string; prompt: string }>; lenses: Array<{ id: string; label: string; prompt: string }> } | The saved "My movements" and "My lenses" this project's shots use, so the project opens the same on another computer (APP-195). |
| `title?` | string |  |
| `logline` | string |  |
| `characters` | Array<{ name: string; description: string }> |  |
| `plotBeats` | string |  |
| `script` | string |  |
| `scriptRevisions?` | ScriptRevision[] |  |
| `microdrama?` | import('./workspaces/microdramaScript').MicrodramaParts | The three parts written on the Microdrama page. They are kept apart from `script`, which only changes when the user says so there. |
| `seriesEpisode?` | import('./series/types').SeriesEpisodeLink | Set when this project was made from an episode of a series: which one, draft or final, and the fixed words of its cast (plan 103, ADD-05). |
| `productionGuidelines` | string |  |
| `filmLook?` | import('./services/filmLook').FilmLookSettings | The film look (colour, tone, texture, air and lens) added to every picture and video prompt, next to the art style. |
| `videoResolution?` | import('./config/videoResolutions').VideoResolution | The video size every shot is made at unless it names its own (plan 54). Empty: each engine's own default. |
| `brandKitId?` | string | The brand kit (logos stamped on the finished video) this project uses. Kits live in the app, not in the project. |
| `voiceSource?` | 'auto' \| 'model' \| 'provider' \| 'none' | Who speaks the shots' lines when filming: 'auto' (default), 'model', 'provider' or 'none'. A shot can override it. |
| `dialogueVoice?` | 'auto' \| 'recording' \| 'change' \| 'speaks' | How a character who speaks on screen gets their voice (plan 57): 'auto' (default), 'recording', 'change' or 'speaks'. A shot can override it. |
| `publishDetails?` | import('./services/publishDetails').PublishDetails | Title, description, tags, thumbnail, pinned comment and upload settings for the finished film. |
| `publishPlan?` | import('./services/publishPlan').PublishPlan | The publishing plan: which platforms the film goes to, when, with which video, and what has gone out (plan 51). |
| `extraDocuments?` | import('./services/extraDocuments').ExtraDocument[] | The finished extras of the Script Generator's builder (Instagram caption and the like), kept for the Publishing tab. |
| `voiceChoicePending?` | boolean | A new project asked to be asked who speaks the narration when the first clip is made. Cleared once answered. |
| `narratorVoice?` | import('./services/narratorVoice').NarratorVoice | The one voice used to record every narrated line, so the film has a single narrator. |
| `projectLanguage?` | string | The language of the film, a short code such as "en" or "hi" (Project Setup). The narrator voice suggestion starts from it instead of guessing from the text. Empty = read it from the narrated lines. |
| `chainLongShots?` | boolean | A shot wanted longer than the video model's longest clip is filmed as chained clips and joined into one (Project Setup). Off: it films at the model's longest. |
| `wordRulesMode?` | import('./services/wordRules').WordRulesMode | When the word lists of the film's models apply (Project Setup, plan 105): absent is Off. |
| `musicMix?` | { volume?: number; duck?: boolean; fadeInSeconds?: number; fadeOutSeconds?: number } | How the rough cut mixes music under the narration (Project Setup): level 0 to 1, dip under each line, and fades in seconds. Empty values use the old defaults. |
| `narrationClipSound?` | import('./services/narrationClipSound').NarrationClipSound | What the video model may still make when the narrator is recorded once and the clips are filmed under it (Ambience only, Silent or Leave as it is); empty = Ambience only. It applies only where no Sound policy is set for the shot, scene or film. |
| `frameMode?` | import('./services/frameChain').FrameMode | Filming start frames (plan 58): absent is Manual. |
| `directorPersona?` | string |  |
| `directorPersonaPrompt?` | string |  |
| `directorStoryboardSnapshots?` | DirectorStoryboardSnapshot[] |  |
| `directorPersonaPresets?` | Array<{ id: string; label: string; directorPersonaId: string; cameraPresetId: string; lensPresetId: string; lightingPresetId: string; }> |  |
| `creativeDNA?` | CreativeDNAProfile |  |
| `creativeDNASceneOverrides?` | CreativeDNASceneOverride[] |  |
| `posterUrl?` | string |  |
| `projectType?` | ScriptLength |  |
| `targetAudience?` | string |  |
| `audienceAnalysis?` | string |  |
| `moodboard?` | { id: string; url: string; label?: string }[] |  |
| `categorizedMoodboard?` | import('./data/moodboardTypes').CategorizedMoodboard | Legacy flat moodboard |
| `projectGroup?` | string |  |
| `projectSubgroup?` | string |  |
| `directorPersonas?` | Array<{ id: string; label: string; summary: string; prompt: string }> |  |
| `worldbuilding?` | WorldbuildingState |  |
| `sceneMap?` | SceneMapState |  |
| `extraAssets?` | ExtraAssetsState |  |
| `researchReports?` | ProjectResearchReport[] |  |
| `researchSources?` | ResearchSourceLink[] |  |
| `productionFormat?` | import('./data/productionFormats').ProductionFormatId | Project template that sets aspect ratio, look and casting defaults everywhere. |
| `commercialSubject?` | import('./data/commercialSubjects').CommercialSubjectId | Optional subject of a Commercial film (product, fashion, food, sports, automotive, real estate): adds one camera guide line to the Director's rules (APP-191). |
| `styleReferences?` | StyleReference[] | Images that define the look for image generation (Midjourney --sref and friends). |
| `styleWeight?` | number | Midjourney style weight (--sw, 0-1000). Undefined = model default. |
| `midjourneyParams?` | string | Midjourney defaults appended to every prompt, e.g. "--v 8.2 --style raw". |
| `pipelineTextOverride?` | import('./services/pipelineTextService').PipelineTextProjectOverride | Optional project-only text route. Credentials remain in Settings, never here. |

> 1 internal state field is not listed here. See generated/PRODUCTION_BIBLE_MASTER.md, section 2.
<!-- END GENERATED: story-fields -->

### world-fields

<!-- BEGIN GENERATED: world-fields -->
#### `WorldbuildingState`

| Field | Type | What it holds |
|---|---|---|
| `universeName` | string |  |
| `genre` | string |  |
| `subGenre?` | string | Story blend chips (how the story is built, for example heist or slow-burn mystery). Older projects have none. |
| `tone` | string |  |
| `era` | string |  |
| `coreConflict` | string |  |
| `magicSystem` | string |  |
| `technologyLevel` | string |  |
| `rules` | string |  |
| `history` | string |  |
| `mapLegend` | string |  |
| `factionsSummary` | string |  |
| `mapRegions` | WorldbuildingMapRegion[] |  |
| `factions` | WorldbuildingFaction[] |  |
| `environments` | WorldbuildingEnvironment[] |  |
| `glossary` | WorldbuildingGlossaryEntry[] |  |
| `lookStyleIds?` | string[] | Visual style references (ids from the style library) that define the world's look. |
| `customLooks?` | WorldbuildingCustomLook[] | Looks defined in this project; selected ones are listed in lookStyleIds by id. |
| `lookNotes?` | string | Free-form art direction notes for the world's look. |
| `templateId?` | string | Id of the template the world was seeded from, if any. |

#### `WorldbuildingMapRegion`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `kind` | WorldbuildingMapRegionKind |  |
| `summary` | string |  |
| `climate` | string |  |
| `terrain` | string |  |
| `x` | number |  |
| `y` | number |  |
| `color` | string |  |
| `notes` | string |  |
| `factionIds` | string[] |  |

#### `WorldbuildingFaction`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `archetype` | string |  |
| `influence` | string |  |
| `leader` | string |  |
| `baseRegionId?` | string |  |
| `color` | string |  |
| `agenda` | string |  |
| `beliefs` | string |  |
| `allies` | string |  |
| `rivals` | string |  |
| `notes` | string |  |

#### `WorldbuildingEnvironment`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `containerType` | 'region' \| 'city' \| 'dungeon' \| 'settlement' \| 'frontier' \| 'sanctuary' |  |
| `linkedRegionId?` | string |  |
| `biome` | string |  |
| `mood` | string |  |
| `purpose` | string |  |
| `description` | string |  |
| `hazards` | string |  |
| `resources` | string |  |
| `notes` | string |  |

#### `WorldbuildingCustomLook`

A look the user defined themselves; its id starts with "custom:" and can sit in lookStyleIds.

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `label` | string |  |
| `prompt` | string |  |
| `avoid?` | string | Comma-separated things that must never appear when this look is active. |
| `imageUrl?` | string | Small thumbnail (data URL) shown on the tile. |
<!-- END GENERATED: world-fields -->

### reference-fields

<!-- BEGIN GENERATED: reference-fields -->
#### `ReferenceItem`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `approval?` | import('./services/referenceApproval').ApprovalState | Sign-off of the reference picture: draft, approved or locked (a locked one is not regenerated). See services/referenceApproval. |
| `priority?` | number | How early the reference is used when a shot has more matches than fit: 1 to 5, 3 by default. |
| `type` | 'character' \| 'environment' \| 'product' \| 'prop' |  |
| `name` | string |  |
| `description` | string |  |
| `prompt` | string |  |
| `imageUrl` | string \| null |  |
| `imageVersions?` | string[] |  |
| `imageVersionNotes?` | string[] |  |
| `analysisNotes?` | string[] |  |
| `multiAngleUrls?` | string[] |  |
| `multiAngleMeta?` | AngleMetadata[] |  |
| `anglePresetIds?` | string[] |  |
| `customAnglePresets?` | AnglePresetSelection[] |  |
| `cameraYaw?` | number |  |
| `cameraPitch?` | number |  |
| `tags?` | string[] |  |
| `consistencyLocks?` | string[] |  |
| `consistencyNotes?` | string |  |
| `consistencyLockStates?` | Record<string, 'locked' \| 'flexible' \| 'scene' \| 'na'> | How strict each lock is (Locked is the default and has no entry): flexible, scene-dependent or not applicable. Keyed by the lock's text. |
| `recognitionSignature?` | string | What makes the character recognisable at a glance; put first among the identity details of every prompt. |
| `changeHistory?` | import('./services/characterHistory').CharacterChange[] | What changed on the sheet, why and from which scene; some entries are written by the editor itself. Oldest first, capped. |
| `characterBackground?` | 'auto' \| 'white' \| 'black' \| 'green' \| 'natural' |  |
| `baseReferenceMode?` | 'auto' \| 'neutral' \| 'outfit' | What the base reference wears: neutral base layer for costume-driven humans, the first outfit for creatures, uniforms, armour. |
| `characterPerspective?` | 'auto' \| 'close_up' \| 'full_body' \| 'side' \| 'profile_full' \| 'back' |  |
| `environmentTimeOfDay?` | 'auto' \| 'day' \| 'night' \| 'sunset' \| 'sunrise' |  |
| `environmentCoverageZones?` | string[] |  |
| `worldProvider?` | WorldGenerationProvider |  |
| `worldModelId?` | WorldGenerationModel |  |
| `worldId?` | string |  |
| `worldViewUrl?` | string |  |
| `worldMeshUrl?` | string |  |
| `worldPanoramaUrl?` | string |  |
| `worldThumbnailUrl?` | string |  |
| `blockoutMeshUrl?` | string |  |
| `blockoutEngine?` | string |  |
| `propStatePrompt?` | string |  |
| `leaveOut?` | string | Props and products: what the picture must not contain (added to its prompt as "Do not include: ..."). |
| `brandingColorNotes?` | string |  |
| `brandingApplicationPrompt?` | string |  |
| `personalityNotes?` | string |  |
| `useNotesInPrompts?` | boolean | Characters: when on, the rules, gestures, personality and design notes go into the picture and video prompts (APP-205). Off until the user turns it on. |
| `voiceNotes?` | string |  |
| `voiceType?` | 'man' \| 'woman' \| 'boy' \| 'girl' | Who the character's voice belongs to. Unset is read from the voice notes and the description; if they do not say, the video model chooses anew for every clip. |
| `speechStyle?` | string |  |
| `gestureNotes?` | string |  |
| `doDontRules?` | string |  |
| `elevenLabsVoiceId?` | string |  |
| `elevenLabsModelId?` | string |  |
| `elevenLabsOutputFormat?` | string |  |
| `voiceProfile?` | import('./services/characterVoice').CharacterVoiceProfile | The voice locked for this character on the Voice page: engine, voice and settings, and where a cloned voice came from. |
| `voiceOnly?` | boolean | A narrator or other character heard but never shown: skips base-ref image generation entirely and is never attached as visual context to a shot, even one that mentions them by name or has no other characters set. |
| `backstory?` | string |  |
| `characterGoals?` | string |  |
| `characterArc?` | string |  |
| `relationships?` | import('./services/characterRelationships').CharacterRelationship[] | Who this character is to the other characters: the kind of relationship and a short note. Read when two related characters share a shot. |
| `designNotes?` | string |  |
| `turnaroundUrls?` | Partial<Record<TurnaroundViewKey, string>> | Look tab turnaround pictures by view. `side` is the left-facing profile (the original single side view). |
| `characterSheetUrl?` | string | One picture with a front (face hidden), back and close-up view; storyboard frames use it as this character's reference. |
| `characterSheetVersions?` | string[] |  |
| `creature?` | CreatureWorkshop | Creature workshop: clay, face, materials and the combined photo. |
| `creatureBusyStep?` | string \| null | Running creature step; not kept. |
| `expressionSet?` | Array<{ id: string; label: string; url: string }> |  |
| `poseSet?` | Array<{ id: string; label: string; url: string }> | Whole-body poses made from the base picture (neutral standing, sitting, walking, ...). |
| `materialSwatches?` | Array<{ id: string; label: string; url: string }> |  |
| `scaleReferenceUrl?` | string |  |
| `scaleReferenceNote?` | string |  |
| `swimsuitBaseUrl?` | string |  |
| `outfits?` | CharacterOutfit[] |  |
| `baseAge?` | number | Age the base reference depicts; age variants are derived from it. |
| `ageVariants?` | CharacterAgeVariant[] | The same character at other ages, generated from the base reference. |

> 11 internal state fields are not listed here. See generated/PRODUCTION_BIBLE_MASTER.md, section 2.

#### `CharacterOutfit`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `description?` | string |  |
| `prompt` | string |  |
| `imageUrl?` | string |  |
| `clothingReferenceUrls?` | string[] |  |
| `garmentPieces?` | OutfitGarmentPiece[] |  |
| `multiAngleUrls?` | string[] |  |
| `multiAngleMeta?` | AngleMetadata[] |  |
| `cameraYaw?` | number |  |
| `cameraPitch?` | number |  |

> 2 internal state fields are not listed here. See generated/PRODUCTION_BIBLE_MASTER.md, section 2.
<!-- END GENERATED: reference-fields -->

### dna-fields

<!-- BEGIN GENERATED: dna-fields -->
#### `CreativeDNAProfile`

| Field | Type | What it holds |
|---|---|---|
| `directorMode` | CreativeDNADirectorMode |  |
| `emotionalVector` | CreativeDNAEmotionalVector |  |
| `pacingMode` | CreativeDNAPacingMode |  |
| `characterEnergy` | CreativeDNACharacterEnergy |  |
| `cameraBehavior` | CreativeDNACameraBehavior |  |
| `editRhythm` | CreativeDNAEditRhythm |  |
| `lightingIntent` | CreativeDNALightingIntent |  |
| `notes?` | string |  |
<!-- END GENERATED: dna-fields -->

### film-look-fields

<!-- BEGIN GENERATED: film-look-fields -->
#### `FilmLookSettings`

| Field | Type | What it holds |
|---|---|---|
| `primaryId?` | string | The complete look that sets the identity. |
| `secondaryId?` | string | An optional second complete look, blended in lightly. |
| `secondaryShare?` | number | How much of the blend the secondary look takes, 10 to 50 percent (APP-150). Not set: a lighter touch, as before. Needs a secondary. |
| `layerIds?` | string[] | Layers of the other types: one per type, except optical effects (up to three, APP-206). |
| `intensity?` | number | 0 (off) to 100. Defaults to 50 (balanced). |
| `locked?` | boolean | When on, the film look cannot be edited until it is unlocked. Applies to the film look only, not the art style. |
| `lockedPrompt?` | string | The finished film look text, stored when the look is locked so that a later change of the library cannot alter a locked project (APP-206). |
| `sceneAdapt?` | boolean | Each shot's film look text gets one extra sentence for its kind of scene (night, day, inside, outside). Off unless switched on (APP-150). Not frozen by the lock. |

#### `FilmLookOverride`

| Field | Type | What it holds |
|---|---|---|
| `mode` | FilmLookOverrideMode | 'off': this shot has no film look. 'strength': this shot uses the project look at another strength. |
| `intensity?` | number | 1 to 100, only with mode 'strength'. |
| `reason?` | string | Why the shot differs, for the person reading the shot list (for example "flashback: no look"). |
<!-- END GENERATED: film-look-fields -->

### marketing-fields

<!-- BEGIN GENERATED: marketing-fields -->
#### `ExtraAsset`

| Field | Type | What it holds |
|---|---|---|
| `id` | string |  |
| `category` | ExtraAssetCategory |  |
| `name` | string |  |
| `description?` | string |  |
| `imageUrl?` | string |  |
| `imageVersions?` | string[] |  |
| `linkedConceptIds?` | string[] |  |
| `linkedShotNumbers?` | number[] | ReferenceItem IDs |
| `linkedScriptExcerpt?` | string |  |
| `aspectRatio?` | string |  |

> 4 internal state fields are not listed here. See generated/PRODUCTION_BIBLE_MASTER.md, section 2.

#### `ExtraAssetsState`

| Field | Type | What it holds |
|---|---|---|
| `assets` | ExtraAsset[] |  |
<!-- END GENERATED: marketing-fields -->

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

### package

<!-- BEGIN GENERATED: package -->
| File | Mentions in source | Found in |
|---|---|---|
| `1_Brief.md` | 7 | `src/scriptgen/checker/core.ts`, `src/scriptgen/folderImport.ts`, `src/scriptgen/kit/checkCli.ts`, `src/scriptgen/kit/kit.ts` |
| `2_Research.md` | 7 | `src/scriptgen/checker/core.ts`, `src/scriptgen/folderImport.ts`, `src/scriptgen/kit/checkCli.ts`, `src/scriptgen/kit/kit.ts` |
| `3_Production_Bible.md` | 81 | `src/scriptgen/bible.ts`, `src/scriptgen/checker/core.ts`, `src/scriptgen/checker/filmLookCases.ts`, `src/scriptgen/fieldGuide.ts` |
| `5_Shots.md` | 59 | `src/analysisTools/VideoBreakdownTool.tsx`, `src/scriptgen/checker/core.ts`, `src/scriptgen/checker/filmLookCases.ts`, `src/scriptgen/fieldGuide.ts` |
| `Extras/Instagram_caption.md` | 4 | `src/scriptgen/extraIds.ts`, `src/scriptgen/kit/kit.ts`, `src/services/extraDocuments.ts` |
| `Extras/YouTube_Metadata.md` | 7 | `src/scriptgen/checker/youtube.ts`, `src/scriptgen/extras.ts`, `src/scriptgen/fieldGuide.ts`, `src/scriptgen/folderImport.ts` |
<!-- END GENERATED: package -->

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
