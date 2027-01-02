# Production Bible — Reference

The rules file. It says, for every field the app can hold: what it is
called in the schema, where it lives in the UI, which `ai-video-studio`
MCP tool sets it, and how to write it.

Its partner, `PRODUCTION_BIBLE_WORKBOOK.md`, is the blank form. Section
numbers match across both files: Workbook §7 is filled using Reference §7.

In this folder the generator's rules are in `CLAUDE.md`, the five steps
are in `workflow/`, and loading a project into the app is in
`PUSH_RULES.md`. The script format rules are §2 of this file.

**Markers used below**

- ✅ MCP — settable by an agent through the named tool.
- **UI only** — no MCP path; set by hand in the app.
- ⚠ — the source docs disagreed or the value could not be confirmed
  without the source code. Every ⚠ is listed once more in §21.
- 👁 — seen in the running app on 2026-11-17 (project "Shiva the
  Destroyer — Lord of Transformation"). §21 lists exactly which screens
  were walked and which were not.

Field names are the real schema names (`src/types.ts`,
`src/data/worldbuildingTypes.ts`); MCP coverage is as documented against
`src/services/projectAgentTools.ts`. Nothing is validated by the app
except sluglines (§2) — everything else here is convention.

---

## 0. Order of work

| Step | What | Fill | Sections |
|---|---|---|---|
| 1 | Project bible | once per project | §3–§10, §13–§15 |
| 2 | Script | once per project, plain text | §2 |
| 3 | Shots | once per shot | §11 |
| 4 | Timeline | once per clip, after video exists | §12 |
| 5 | Optional tools | only when a scene needs them | §16 |

Never repeat bible-level data per shot. A shot refers to bible entries
by ID.

## 1. App map

**Project pipeline** (Project work → left panel), 7 steps 👁:
Script → World → Concept → Storyboard → Filming → Review → Marketing.

**Sidebar** 👁 — PROJECT: Dashboard, Projects, Project work, Microdrama,
Library, Moodboard, Research, Team, Plugins, Local AI. CREATE: Import,
Design, Images, Video, Nodes, Set Design, Scene Map, World, Avatar,
Sound. EDIT: Timeline, Photo, Upscale, Composite, Trim, Color. REVIEW:
Analysis, AI Assistant, Requests. DELIVER: Export. Then Settings.

| Data | Screen |
|---|---|
| Title, logline, director persona, visual style | Script → right-hand Story Bible panel |
| Production format | Project panel → **Format** dropdown 👁 |
| Script text | Script → Editor mode |
| Universe, Lore, Map, Factions, Places, Look | World → sub-tabs |
| Characters, Environments, Props, Branding | Concept → Concept Areas tabs 👁 |
| Style references, weight, model flags | **+ Style** button in the Concept and Storyboard headers 👁 |
| Shot image prompt, description, camera/lens | Storyboard → shot card / shot panel |
| Motion prompt, camera movement, frame guides | Filming → shot panel 👁 |
| Voiceover, voice character, speaker type | Storyboard → shot editor 👁 |
| Director DNA | Storyboard → Director tool |
| Chapters / batches | Storyboard → Scene Wall |
| Clip timing, transitions | Edit / Timeline workspace |
| Citations | Research tool |
| Posters, thumbnails | Marketing |

Storyboard header 👁: aspect-ratio buttons (16:9, 9:16, 4:3, 3:4, 1:1,
21:9, 2.39, 235:100, 239:100), image model picker, a per-scene strip
(`Sc 1`, `Sc 2`, …), and a collapsed "Camera, lens & context" row whose
default reads `Auto (No Camera Hint) · Auto (No Lens Hint)`.

Microdrama Studio is a separate pipeline — see §20.

---

## 2. Script format rules (`storyBible.script`)

**Where**: Script → Editor mode (next to "AI Writer"). Type, paste, or
use the **Import** menu 👁: Script file (PDF, DOCX, TXT, … — also
XLSX/XLS, CSV, MD, JSON), PDF → Scene Wall (1 click), Images → Script,
PDF → Moodboard. The toolbar also has a text-model picker ("Text:
Global") and **Analyze Script**. **MCP**: ✅
`project_update_story.script`.

Several tools refuse to open until a script exists — the Storyboard
**Director** button answers "Please write or generate a script first."
👁 Put the script in before shot work, even if shots were pushed by MCP.

The script is plain text. Scenes are detected by regex on the scene
headings (mainly `src/utils/directorScenes.ts`); scene counting, the
Scene Wall, Director breakdowns and shot-to-scene linking all depend on
it.

1. **Every scene starts with a slugline on its own line.** Accepted
   (case-insensitive, conventionally CAPS):

   ```
   INT. LOCATION - TIME
   EXT. LOCATION - TIME
   INT./EXT. LOCATION - TIME   (or EXT./INT.)
   I/E. LOCATION - TIME
   EST. LOCATION - TIME
   ```

   The app accepts an optional scene-number prefix (`12 EXT. ROOF - NIGHT`,
   `12A. INT. ROOM`) and German `INNEN.` / `AUSSEN.` (`AUẞEN.`). This
   generator writes none of them: `4_Script.txt` uses the four forms in
   `workflow/4_Script_and_Shots.md`, with no scene numbers.

   The app also starts a new scene at a line that begins with `Scene`, `Szene`,
   `Chapter`, `Kapitel`, `Sequence`, `Bild` or `SC.` followed by a number. The
   checker reports such a line as an error. A chapter card is an action line
   (`Chapter banner: "…"`), which is not a marker.

   The Script-phase word/scene counter recognises only `INT.`, `EXT.`,
   `INT/EXT.`, `EXT/INT.`, `I/E.` — not `EST.` or headings like
   `SCENE 3`. Those still split scenes for Director and Scene Wall but
   are missing from the counter. Use the five counted forms if you want
   the numbers to agree.
2. **≤90 characters, non-blank.** Longer lines are rejected as headings.
3. **The slugline is the whole line**, matched from the start of the
   line. `✅ INT. KITCHEN - DAY` `❌ She walks in. INT. KITCHEN - DAY.`
4. **Character names in ALL CAPS on their own line above the dialogue.**
   Not enforced by the parser, but expected by every AI feature that
   reads the script.
5. **No sluglines → the whole script is one scene** (`SCENE 1`).
6. **Don't start an action line with "Intro", "Extra" or
   "Established".** Word boundaries protect against a false match, but
   check unusual phrasing.
7. **PDF imports need real screenplay formatting**: the period in
   `INT.`/`EXT.` and left-margin alignment matching action lines
   (`src/services/pdfParsingService.ts`). A Final Draft / Fade In export
   satisfies this; a scan may not.

Example — parses into exactly 2 scenes, numbered in script order:

```
INT. APARTMENT - KITCHEN - MORNING

SARAH (28, paramedic, exhausted) pours coffee with shaking
hands. A phone buzzes on the counter. She ignores it.

SARAH
(to herself)
Not today.

EXT. APARTMENT BUILDING - STREET - MORNING

Sarah steps outside, keys jingling. A CAR HORN blares.

JASON
You're not answering your phone.
```

Implementation: `src/utils/directorScenes.ts` (`isSceneHeading`,
`splitScriptIntoScenes`, `splitScenesForDirector`),
`src/services/pdfParsingService.ts`, `src/data/sceneWallTypes.ts`
(`parseSluglinesFromScript`, `buildSceneWallFromProjectContext`),
`src/services/autoCutService.ts`.

---

## 3. Project basics (`StoryBible` top level)

**Where**: Script → right-hand Story Bible panel 👁, in this order:
Project Title, Logline, Director Persona, "Persona import, stacks and
custom prompt", Visual Style (+ Presets); a collapsed Moodboard section
sits below. **MCP**: ✅ `project_update_story`.

| Field | Control | Rule |
|---|---|---|
| `title` | text box | 3–10 words. First word and proper nouns capitalised, no ALL CAPS. Colon or em dash for a subtitle. `✅ "Maharana Pratap: Unbowed — Pipeline QA"` |
| `logline` | textarea | 1–2 sentences, present tense, names the protagonist/force and the central tension. No "In a world where…". |
| `directorPersona` | dropdown: `None`, `Large-Format Realist`, `Kinetic Dialogue`, `Symmetric Pastel`, `Classic Suspense`, `Warm Adventure`, `George Lucas`, `Custom` 👁, plus saved personas | A selection, never free text. `None` means style is carried by `selectedStyle` + `lookNotes`. |
| `directorPersonaPrompt` | "Custom Persona Prompt" box, shown when `Custom` is picked | Clause list. `✅ "minimalist framing, clinical lighting, slow push-ins, restrained color"` |
| `selectedStyle` | "Visual Style" box + Presets link | One sentence to one short paragraph of semicolon-separated clauses: medium/era; aspect + resolution; performance style; palette; lighting. |
| `productionFormat` | Format dropdown 👁 | One of: `feature`, `short`, `microdrama`, `commercial`, `music-video`, `documentary`, `social`, `explainer`, `audiobook`, `animated-series`, `podcast`, `corporate`, `game-trailer`. UI labels 👁: Feature / Series, Short film, Microdrama, Commercial, Music video, Documentary, Social clip, Explainer / Educational, Audiobook / Narrated Story, Animated Series, Podcast / Talk Show, Corporate / Training, Game Trailer / Cinematic. ⚠ label-to-id mapping not confirmed in source. |
| `categorizedMoodboard` | Moodboard tool (sidebar) | **UI only.** One board per department: Color Palette, Lighting, Composition, Environment, Set Design, Architecture, Character Design, Costume, Hair & Makeup, Sound Design, Music, VFX, Editing, World Building, Uncategorized. Upload, drag-drop, paste, or "Import research". Optional label of 2–4 words per entry. |

Also covered by `project_update_story`: `productionGuidelines`,
`targetAudience` (the brief's `audience`).

**Script Generator package keys.** Six more keys live in the same
fenced `3. Project basics` block, after `productionFormat`. All are
optional; leave a key blank after the colon when it has nothing to say.

| Field | Control | Rule |
|---|---|---|
| `projectType` | Script page → length type | One of `teaser`, `trailer`, `short`, `feature`, `commercial`, `micro-drama`, `reelshort`, `explainer`, `documentary-treatment`, `audiobook`, `series-pilot`, `social-short` (ids in `PRESET_IDS.md`, "Script length types"). Starts from the production format: explainer and corporate → `explainer`, documentary → `documentary-treatment`, commercial → `commercial`, microdrama → `micro-drama`, social → `social-short`, audiobook → `audiobook`, feature → `feature`, short and music-video → `short`, animated-series → `series-pilot`, game-trailer → `trailer`; podcast has no match, so leave it blank. Change it only when the film is another kind. A value outside the list is reported by the importer and not imported. |
| `commercialSubject` | Script page → Commercial subject | **Only for a commercial** (`productionFormat: commercial`): one of `product`, `fashion`, `food`, `sports`, `automotive`, `real-estate`. It adds one camera guide line to the Director. Blank for every other film. A value outside the list is reported and not imported. |
| `videoResolution` | Script page → Video size | Optional. The size every shot is filmed at unless a shot names its own: one of `480p`, `720p`, `1080p`, `1440p`, `2160p`. Empty: each video model uses its own size. A model that cannot make the size uses the nearest. |
| `projectLanguage` | Project Setup → Language of the film | Optional. The language of the film as a short code: `en`, `hi`, `bn`, `pa`, `gu`, `ta`, `te`, `kn` or `ml`. It starts from the narration language of the brief. The narrator voice suggestion starts from it. Empty: the app reads the language from the narrated lines. |
| `audienceAnalysis` | Script page → Audience analysis | Optional. Two or three lines: who watches, what they already know, what they want. Write it only when the brief says enough; never invent a demographic. |
| `plotBeats` | Script page → Plot beats | Optional. Leave it blank, or after step 4 write the chapters of the script as `1. Title — summary / 2. Title — summary` (the app's own Script Generator does exactly this when the key is blank). Never invent beats the script does not have. |
| `projectGroup` | Project group box (same expander as Persona Stacks) | Where the project is filed in the app. Starts from the brief's `niche`. |
| `projectSubgroup` | Project subgroup box | Optional, a short name. |

**Persona Stacks** (UI only) 👁 bundle name + persona + camera + lens +
lighting into a saved combo ("Use Current", Save Stack; then Apply to
All Shots / Load / Delete). The persona and prompt inside a stack are
still settable by MCP. The same expander holds a **Project group and
subgroup** box (`projectGroup` / `projectSubgroup`, whole-project
categories).

The three lists below are the **labels** read from the stack dropdowns
👁. The project file stores an **id** for each camera and lens, and the
shot files must hold that id — see `PRESET_IDS.md` for the full
label-to-id tables (all read from the app on 2026-11-18).

- Camera list: `Auto (No Camera Hint)`, `ARRI Alexa 35`, `RED V-Raptor
  8K`, `Sony Venice 2`, `Blackmagic 6K`, `35mm Film`, `16mm Film`,
  `IMAX 70mm`, `iPhone 15 Pro`.
- Lens list: `Auto (No Lens Hint)`, `14mm Ultra Wide`, `24mm Wide`,
  `35mm`, `50mm`, `85mm Portrait`, `135mm Telephoto`, `40mm Anamorphic
  2x`, `45mm Tilt-Shift`, `24mm Probe Macro`, `58mm Vintage`.
- Lighting list includes: `Golden Hour`, `Studio`, `Cinematic Warm`,
  `Neon/Cyberpunk`, `Dramatic/Low Key`, `Fantasy/Ethereal`,
  `Natural/Window`, `Rembrandt`, `Split Lighting`, `Butterfly`, `Rim
  Lighting`, `Silhouette`, `Practical`, `Volumetric`, `Bioluminescence`,
  `Candlelight`, `Hard Light`, `Blue Hour`, `Chiaroscuro`, and 20 more (see `PRESET_IDS.md`).

## 4. Universe (`storyBible.worldbuilding`)

**Where**: World, whose sub-tabs are Universe, Map, Factions, Places,
Lore, Look 👁. Fields are on Universe unless noted. **MCP**: ✅
`project_update_world` for every field here.

The Universe tab also shows a Readiness checklist, an At-a-glance count,
and a **Template** box (Browse templates / **Clear world**). Clear world
wipes the section — don't use it on a filled project.

| Field | Control | Rule |
|---|---|---|
| `universeName` | text | 2–6 words, Title Case, em dash for a subtitle. `✅ "Sanatan Cosmos — The Solar Cycle"` |
| `genre` | chips or text (Dark fantasy, High fantasy, Space opera, Cyberpunk, …) | 2–5 words. `✅ "Historical drama"` |
| `subGenre` | "Story blend" box, next to Genre | Optional. A few words separated by commas for how the story is built (`heist, slow-burn mystery`). Same rule as `genre`: never "family" or "kids". Blank when the film has no blend. |
| `tone` | chips or text (Melancholic, Epic, Hopeful, …) | 2–6 comma-separated adjectives, no sentences. |
| `era` | chips or text | Period name plus a concrete date range. `✅ "Sixteenth-century Mewar, 1572–1590s"` |
| `coreConflict` | textarea | One paragraph, 2–4 sentences: opposing forces and stakes. No scene detail. |
| `magicSystem` | "Magic or power logic", under "World rules, magic and history" | One short paragraph: costs, limits, taboos, in that order. For non-magic projects state the governing principle; omit only if nothing plays that role. |
| `technologyLevel` | "Technology" 👁, chips or text | One noun phrase, may list 2–3 items. `✅ "Pre-industrial: horses, bows, steel weapons, stone"` |
| `rules` | "Rules of the world" | Concrete, checkable social rules, taboos, travel limits. |
| `history` | "History snapshot" | 1–2 paragraphs, chronological. No character backstory (§7). |
| `mapLegend` | Map sub-tab, "Map legend and travel rules" | One short paragraph on travel/connectivity plus disclaimers. |
| `factionsSummary` | **Factions** tab → "Balance of power" 👁 (the source docs placed it on Universe) | One paragraph on who is winning and who is about to lose. For a project with no factions, say so in one line. |
| `lookStyleIds[]` | Look sub-tab → "Visual look", pick up to 4 👁 | Selection only; pass preset ids. The full library 👁 (50): Historical Drama, Hand-Painted Animation, Urban Loneliness, Classic Suspense, Black and White, Painterly, Cyberpunk, Watercolor, Symmetric Pastel, Neon Brutalist, Green Cyber Noir, Desert Epic, Psychological Horror, Daylight Horror, Neon Grid World, Graphic Noir, Steampunk, Vaporwave, Gothic, Minimalist, Surrealist, Documentary, Vintage 70s, 90s Anime, 3D Animation, Polaroid, VHS, Technicolor, Grindhouse, Ethereal, Claymation, Papercraft, Infrared, Pop Art, Glitch Art, Retro-Futurism, Dark Academia, Cyber-Goth, Biopunk, Synthwave, Origami World, Neon Noir, Pencil Sketch, 8-Bit Retro, Macro Miniature, Pastel Dreamscape, Friendly 3D Character, Classic Cel Animation, Stop Motion, Comic Book. ⚠ ids not confirmed — pick in the UI or read them back with a list call. **In a package** the key holds the **labels of the project's own custom looks** (the `Custom looks (world):` table in §9), separated by commas, at most 4; the import turns each label into the look's id. Leave it empty when the film has no custom look. A name that is neither a custom look of the file nor a built-in id is kept as written and the editor leaves it out of the picture prompts. |
| `lookNotes` | "Art direction notes" | Same clause style as `selectedStyle`: palette, light quality, period/material details, exclusions. |
| `glossary[]` | Lore sub-tab → "Lore terms", Add term 👁; Starter packs (Ranks and titles, Magic terms, Tech jargon, Faith and rites, Travel and trade, Creatures) add 4–5 terms each | `term`: 1–3 words, capitalised, no article (`"Maharana"`). `meaning`: one sentence, ≤25 words. Optional extra columns, for a term that matters to the story: `category` (one of `title`, `place`, `object`, `power`, `technology`, `faith`, `creature`, `concept`, `slang`, `event`), `details` (origin, who uses it), `visualCue` (how it looks on screen, written so it can go into an image prompt) and `usage` (an example line). **In a package** the four columns are written together, and only when at least one term fills one of them; otherwise the table keeps `term` and `meaning` only. A `category` outside the list is reported by the importer and left out; the term stays. |

`lookNotes` is the narrative look. The literal image-generation style
lock is separate (§9).

## 5. Map & Factions

Skip for projects with no in-universe geography or politics (most
explainer/devotional content). **MCP**: ✅ `project_update_world`.

**Write the lists only when the story turns on a world of its own** (a
map, groups with their own aims, places of the world: fantasy, history,
science fiction). For an explainer, a documentary, a devotional film or
any story set in one ordinary place, keep the `N/A — why` line and the
one-line `factionsSummary`, and write no `Regions:` or `Factions:` table.

**In a package** the two lists are tables placed after the
`factionsSummary` block, each under its own heading line:

```
Regions:

| `name` | `kind` | `summary` | `climate` | `terrain` | `notes` |
|---|---|---|---|---|---|
| Pennywhistle Hill | landmark | Where the town and its tower stand | Mild, misty mornings | Green hillside | Seen from the square |

Factions:

| `name` | `archetype` | `influence` | `leader` | `baseRegionId` | `agenda` | `beliefs` | `allies` | `rivals` | `notes` |
|---|---|---|---|---|---|---|---|---|---|
```

A table is written only when it has rows. The importer finds the
regions table by its `kind` and `climate` headers and the factions table
by `archetype`, reads each row's `name` and the other cells by header,
and reports (does not drop) these: a region `kind` outside the list
("the editor's default was used"), and a faction whose `baseRegionId`
is not the name of a region in the same file ("not linked"). Write at
most 8 regions and 6 factions, one name each, unique within its list.

### Regions (`worldbuilding.mapRegions[]`)

**Where**: World → Map 👁. Add a region with "+", by double-clicking
the map, or from **Browse presets**; drag the marker to place it; fill
the detail panel on the right. "Map legend and travel rules" is a
collapsed box under the map.

| Field | Rule |
|---|---|
| `name` | 1–3 words, proper noun. `✅ "Mewar"` |
| `kind` | `continent`, `kingdom`, `city`, `wildlands`, `landmark`, `sea`, `route`. ⚠ the dropdown shows these capitalised; write lowercase (the importer lowercases it and reports a value outside the list). |
| `climate`, `terrain` | Short noun phrases. `✅ "Semi-arid; seasonal water"` |
| `summary` ("Why it matters") | One sentence on narrative stakes. |
| `notes` | Free text. |
| `factionIds` ("Controlled by") | **UI only** from this side. Via MCP, set the faction's `baseRegionId` instead. In prose use an exact faction name, `Contested` or `Unclaimed`. |
| `x`, `y`, `color` | **UI only** — pin position and colour. MCP-added regions are auto-placed in a grid. |

### Factions (`worldbuilding.factions[]`)

**Where**: World → Factions 👁. Add with "+", **Browse presets**, or
**Browse archetypes** (empire, guild, cult, …).

| Field | Rule |
|---|---|
| `name` | 2–4 words. `✅ "Mewar resistance"` |
| `archetype`, `influence` | Noun phrases, 3–8 words each. |
| `leader` | A name only; match a character reference's name exactly if one exists. |
| `baseRegionId` | An existing region's exact name or id (resolved for you), or `None`. In a package: the **name** of a row of the `Regions:` table, or blank. |
| `agenda` | One sentence, present tense: what they want right now. |
| `beliefs`, `allies`, `rivals` | Comma-separated phrases; name other factions by exact `name`. |
| `notes` ("Visual identity") | Colours, materials, insignia. `✅ "Saffron, indigo, practical mail; no invented modern insignia."` |

## 6. Places / Environments — two layers

The app does not link the two. A place that is both lore and a shootable
location gets one entry in each; tie them by name in your notes.

**The world-level table is written only when the story turns on a world
of its own** (see §5): its rows are places of that world as lore (at most
8), not the sets the shots use. For any other film the table keeps its
header and has no rows. The importer tells it apart from the production
table by its `containerType` header and the missing `id` column.

### World-level (`worldbuilding.environments[]`) — lore

**Where**: World → Places 👁. UI labels, in order: Type, Region
(default "Not on the map"), Biome, Mood, Used for, What it feels like,
Hazards, Resources, Set design notes. **MCP**: ✅
`project_update_world`.

| Field | Rule |
|---|---|
| `name` | 2–5 words, specific. `✅ "Gogunda stone hall"` |
| `containerType` | `region`, `city`, `dungeon`, `settlement`, `frontier`, `sanctuary`. The Type dropdown lists exactly these six, capitalised 👁. The importer lowercases it and reports a value outside the list ("the editor's default was used"). |
| `linkedRegionId` | An existing region's exact name or id. In a package: the **name** of a row of the `Regions:` table (§5), or blank; a name that is not in the file is reported and the place is not linked. |
| `biome`, `mood`, `purpose` ("Used for") | Noun phrases, 2–6 words. |
| `description` ("What it feels like") | One sensory sentence, present tense. |
| `hazards`, `resources` | Comma-separated items, or `None` with a qualifier. Don't leave blank. |
| `notes` ("Set design notes") | Continuity constraints: period, materials, light direction, entrances. |

### Production-level (`storyBible.references[]`, `type: 'environment'`) — the shootable asset

**Where**: Concept → Environments 👁 (sub-tabs Base Ref, Angles, Time of
Day). **MCP**: ✅ `project_upsert_reference`.

| Field | Rule |
|---|---|
| `id` | `ENV-…`, capitals and hyphens. |
| `name` | 2–5 words. |
| `description` | One sentence. |
| `prompt` | Image prompt, clause list (same rules as a shot `prompt`, §11). |
| `environmentTimeOfDay` | `auto`, `day`, `night`, `sunset`, `sunrise`. Dropdown on each Base Ref card and on the Time of Day sub-tab ("Regenerate Time of Day") 👁. |
| `environmentCoverageZones[]` | Optional. The Angles sub-tab plans coverage per location type; manual zones become required detail shots; left, right and reverse angles feed Build 3D 👁. In a package: a `coverageZones` column of the production table, named areas separated by semicolons (`the fountain; the bakery door; the clock tower foot`); write it only for a place the shots see from several sides, three to six short names (the app's own generator keeps at most 8, each up to 40 characters). The column is written only when a place has zones; a table without it reads as before. |
| 3D world fields (`worldProvider`, `worldPanoramaUrl`, `blockoutMeshUrl`, …) | **UI only** — World model and 3D pickers, Generate World / Build 3D buttons 👁; these trigger a render. |

## 7. Characters (`storyBible.references[]`, `type: 'character'`)

**Where**: Concept → Characters, sub-tabs Base Ref, Angles, Outfits,
Ages 👁. **MCP**: ✅ `project_upsert_reference` for every field below;
`ageVariants` need a picture per age, so the pictures are made in the
app, but a package can write the labels and ages and the import creates
the variants. One entry per character, deity or narrator. The age labels
the app offers are Child, Teen, Young adult, Adult, Middle-aged and Senior
(Middle-aged is 55 in the app's list; the other ages are chosen per character).

Each character has two editing surfaces 👁, both showing the same data:

- **The Base Ref card**: name, description, a **Base wardrobe** switch
  (Auto / Neutral / Outfit), Generate / Upload, the image prompt, and a
  collapsed inline **Character Sheet** (Background, Perspective, Auto
  Profile, Generate Outfits, personality, voice, the ElevenLabs voice
  list with Fetch Voices, backstory, goals, arc, design notes).
- **The full sheet**: card menu "…" → **Open sheet** ("Detailed
  character reference"). The same menu has Write prompt with AI, Pick
  from library… and **Remove reference** (not tried). Tabs:
  - **BIO** — personality, voice, "Speech style (formal, casual, pace,
    tone)", "Gesture / motion notes", "Do / Don't rules", backstory,
    goals, arc.
  - **LOOK** — description, design notes, Background, Perspective,
    **Consistency Locks** (add one at a time, e.g. face, hair, outfit),
    consistency notes, and Turnarounds (Front, Side, Back).
  - **WARDROBE** — Outfit Variations: model, outfit count, Generate
    Outfits, and the optional swimsuit base.
  - **ANGLES**, **VERSIONS** (saved versions), and Generate Angles.

`speechStyle`, `gestureNotes`, `doDontRules`, `consistencyNotes` and
`consistencyLocks` are only on the full sheet, not the card. ⚠ No
control was seen anywhere for `tags`.

ID prefixes: `CH-` character, `DV-` deity/mythic. Adjust if neither fits.

| Field | Rule |
|---|---|
| `id` | `CH-…` / `DV-…`. |
| `name` | As spoken in-story; no redundant honorific. |
| `description` | One sentence: role + age + 1–2 physical traits. Every age word in it ("young", "middle-aged", "elderly", a number) must agree with `baseAge`; never write "ambiguous" or "of no particular age". |
| `prompt` | Image prompt for the reference image, clause list. **One character only**: no second person, creature or bystander in the prompt, and a plain background. The app now asks the image model for one character per reference. |
| `backstory` | 1–2 sentences; flag invented vs. historical. |
| `characterGoals` | One sentence, present tense, concrete. |
| `characterArc` | One sentence, "from X to Y". |
| `personalityNotes` | 2–5 comma-separated traits. |
| `voiceNotes` | For anyone who speaks, the **first word** is the gender word: `Man`, `Woman`, `Boy` or `Girl` ("Man, warm low register, unhurried, …"). The video model speaks the lines itself, and this word fixes the voice across clips. Then register + accent/cadence + one pronunciation note. An unseen narrator has no picture, so the word is also in `description`. The checker warns when it is missing. A character who never speaks (a pet, a silent figure) is the exception: start `voiceNotes` with `Does not speak` (or `Non-speaking`, `Silent`, `Wordless`, `No speech`, `No voice`) and give no gender word; the checker accepts those openers and does not warn that nobody voices the character. |
| `speechStyle` | Open sheet → BIO 👁. 2–4 descriptors: pace, formality, language. |
| `gestureNotes` | Open sheet → BIO 👁. Short imperative bullets or one comma-separated line. |
| `doDontRules` | Open sheet → BIO 👁. Always do/don't pairs. |
| `designNotes` | Costume colours and materials that define the look. |
| `consistencyNotes` | Open sheet → LOOK 👁. What must stay identical in every shot. |
| `relationships` | Open sheet → BIO → Relationships 👁. Optional. Who this character is to the others, written as `Name: kind (optional note)` separated by semicolons, for example `Bolt: best friend (rides on her shoulder); Ana: student`. The names must be characters of this bible (the checker warns about any other name). The kind is free text; the editor suggests Father, Mother, Sibling, Family, Friend, Best friend, Mentor, Guru, Teacher, Student, Partner, Spouse, Child, Rival, Enemy, Ally, Follower, Community. The editor reads it when two related characters share a shot: it goes to the continuity review and the motion prompt. Write one only when the bond shows on screen. |
| `consistencyLocks[]` | Open sheet → LOOK → Consistency Locks 👁. Specific locked details. Three or four of them, about 12 words in total at most: every shot repeats them inside a picture prompt of 40 words. `✅ "emerald ring on gold chain"` Write them **separated by semicolons** (`seven-ray gold crown; seven white horses`): the app makes one lock for each semicolon, so a comma list becomes ONE long lock and `lockStates` cannot name a single detail of it. (The checker warns about a line that has commas and no semicolon.) These are also the **locked description** repeated in every shot that shows the character (see `prompt` in §11). |
| `lockStates` | Open sheet → LOOK → Consistency Locks 👁 (the state menu beside each lock). Optional. How strict each lock is, written `lock = state` separated by semicolons, for example `red scarf = scene-dependent; seven white horses = flexible`. State is one of `locked` (the default; a lock with no entry is locked), `flexible`, `scene-dependent`, `not applicable`. The lock must be one of `consistencyLocks`. In the editor, Locked locks go into picture prompts as "must keep consistent", Scene-dependent ones as "keep the same within one scene", and Flexible and Not applicable ones are left out; the checker does not expect a Flexible or Not applicable lock to be repeated in a shot prompt. |
| `recognitionSignature` | Open sheet → LOOK → Recognition signature 👁. Optional. One short line: what makes the character recognisable at a glance (`a red scarf and a silver bun`). The editor puts it first among the identity details of every picture prompt of this character. |
| `baseReferenceMode` | Base wardrobe switch 👁: `auto`, `neutral`, `outfit`. It is a real choice, not a constant: `neutral` for a person who changes costumes (the base picture is a plain base layer and the outfits dress it), `outfit` for a creature, a uniform or armour (the base picture is the look as described), `auto` otherwise. A value outside the three is reported by the importer and not imported. |
| `baseAge` | Integer. Ages sub-tab → "Base age" box 👁. It drives the image, so the description's age words must match it (see `description`). A QA test with `baseAge` 35 and "ambiguous middle age" in the text produced a woman of 55 to 60. |
| `ageVariants[]` | Ages sub-tab (renders an image per age, and needs the base reference generated first, so the **pictures are made in the app**). Presets 👁: Child · 8, Teen · 15, Young adult · 24, Adult · 40, Middle-aged · 55, Senior · 72, or a custom age. Cartoon age variants follow the base wardrobe. Other projects request everyday clothing for under-18 variants. **In a package** write the labels and ages on one line, `Child = 8; Elder = 72`, entries separated by semicolons, **only when the film shows the character at another age** (the base age is not repeated). Each label and each age once; an age is 1 to 110. The importer creates the variants; an entry that does not fit is reported and skipped, and the rest are kept. Leave blank for every other character. |
| `scaleReferenceNote` | Optional. How big the character is: height, proportions or a comparison object (`a head taller than the door frame`). Write it only when size matters to a shot. |
| `useNotesInPrompts` | Optional switch, `true` or `false`. Blank keeps the editor's default (off). `true` puts the rules, gestures, personality and design notes into every picture and video prompt of this character. Write it only when a person asked for it. Any other value is reported and not imported. |
| `characterPerspective` | Sent as `perspective`: `auto`, `close_up`, `full_body`, `side`, `profile_full`, `back`. The dropdown ends with "Profile Full Body" and "Back Shot" 👁. A real choice: `auto` unless the character needs one view (a deity always shown full length: `full_body`). A value outside the list is reported and not imported. |
| `characterBackground` | Sent as `background`: `auto`, `white`, `black`, `green`, `natural`. Dropdown labels 👁: Auto, White Studio, Black Studio, Green Screen, Natural Environment. A real choice: `auto` unless the look needs a studio colour or a place. A value outside the list is reported and not imported. |
| `tags[]` | Lowercase keywords, no spaces (`protagonist`, `deity`, `narrator`). |
| `elevenLabsVoiceId`, `elevenLabsModelId`, `elevenLabsOutputFormat` | Exact provider ids from "Fetch Voices". Never invent one; leave blank until fetched. This is where a per-character **voice profile** lives. |

**Angles** sub-tab 👁 (UI only, renders): a standard set from the base
reference — left side, right side, back view, face close-up — in
portrait 3:4.

**Outfits** (`outfits[]`) — only if a character wears more than one
distinct costume across the film (a festival day, a disguise, work
clothes), **at most 3**. A character who wears one look gets no outfit
and the line stays blank. Concept → Characters → Outfits 👁: one base
swimsuit reference per character; each outfit renders as a white-studio
T-pose reference. **MCP**: ✅ `project_upsert_outfits` (`referenceName`
or `referenceId`, then `outfits[]`).

| Field | Rule |
|---|---|
| `name` | 2–5 words naming the outfit. `✅ "Pratap's Practical Rajput Armor"` |
| `description` | One sentence. |
| `prompt` | Clothes, hair, accessories only. |

**In a package** the outfits are one line in the character block, not a
table (a table in §7 makes the importer say that the table is not read and that outfits go in the character block): `Name = what is worn | when: note`, entries separated by
semicolons, `when:` being the `description`:

```
outfits: Festival wrap = saffron cotton wrap, brass bracelets | when: the kite scene; Rooftop jacket = a blue quilted jacket
```

The part before `=` is the outfit's name (unique for the character), the
part after is the clothes only. An entry with no name or no clothes is
reported and skipped, and the rest are kept. Below the characters, the
file says `Outfits: written in the outfits field of each character
above.` when any character has outfits, and `Outfits: none — each
character wears one outfit.` when none does. A shot then names who wears
what with `outfitSelections` (§11). When an outfit changes the look, the
shot's `prompt` describes that outfit instead of the locked clothing
(Reference §11, `prompt`).

## 8. Props & Products (`type: 'prop' | 'product'`)

**Where** 👁: Concept → Props ("Props, Weapons & Insignia"; sub-tabs
Base Ref, Angles, State; "Add Prop/Emblem"), or Concept → Branding
("Product & Brand Assets"; sub-tabs Base Ref, Variations) for products.
Branding → Base Ref starts with an "Add Product/Logo" tile. **MCP**: ✅
`project_upsert_reference`.

| Field | Rule |
|---|---|
| `id` | `PROP-…`. |
| `name` | 2–5 words, specific. `✅ "Chetak's bridle"` |
| `description` | One sentence: what the object is and where it is used in the story. |
| `prompt` | **The object only**, 12 to 30 words: what it is, material, colour, size or shape, and one or two details that identify it. `✅ "small bright brass handbell, wooden handle, slightly worn"` Leave out: the project's style line ("polished 3D family animation look": the app adds the look); words about people ("family", "kids", "held", "worn by", "hands"); places and scenes ("in the tower", "on a table", "town square"); text words ("title", "reads", "logo"); "no ..." rules; what happens to it in the story. An app test (3.2.97) showed the image model drawing families, birds, bears and made-up titles around a bell, a nest and a handbell when the prompt ended with the style line, named a place or carried "no ..." rules. The app builds the final prompt itself: the object, the look, "plain neutral white or light gray background", "the whole object visible, centred", "Only this one object is in the picture". |
| `leaveOut` | Optional. What the picture must not show; the app adds it as "Do not include: ...". Write the things themselves ("chains, a bird"), not "no chains". |
| `propStatePrompt` | State sub-tab → "State prompt", then Generate State Variant 👁. Condition across the story (new, damaged, dirty, burnt, wet, glowing): wear, colour, position. `✅ "New, vibrant kite, red and yellow paper, taut string, mid-flight against blue sky."` |
| `brandingColorNotes` | Branding → Variations (colourway) 👁; a product/logo must exist in Base Ref first. Exact colour names/hexes and where they apply. |
| `brandingApplicationPrompt` | Branding → Variations (usage context: on packaging, on uniforms, on props) 👁. Clause list: how the mark sits on the object. |

**In a package** the props table has an optional last column `leaveOut`,
written only when at least one prop has a value (the table reads as
before otherwise). Fill it only for an object the image model tends to
get wrong, as a short phrase of the things themselves (`a bird, any
text`); leave the cell empty on the other rows.

## 9. Project-wide look (`StoryBible` top level)

**Where** 👁: the **+ Style** button beside the aspect-ratio buttons in
the Concept and Storyboard headers opens a "Style references" dialog
(the source docs called this "Concept → Style area"; there is no such
tab). **MCP**: ✅ `project_update_story`.

| Field | Rule |
|---|---|
| `styleReferences[]` | Image URLs used as the style lock; each is stored as an uploaded-source reference. In the dialog, pick from Moodboard, Library or Uploads. Up to five are sent, in order (Midjourney uses them as `--sref`). With none selected, the project's first moodboard image is the fallback. |
| `styleWeight` | Integer 0–1000. "Style weight" slider. |
| `midjourneyParams` | "Midjourney defaults" box. A literal flag string, no prose. `✅ "--v 8.2 --style raw --stylize 250"` |

**Custom looks (world).** Optional. A look of the film's own, defined
here and picked by its label in `lookStyleIds` (§4). Write the table
under the section 9 block (before 9a) only when the story turns on a
world of its own and needs a look the editor does not have; at most 2
rows, otherwise leave it out:

```
Custom looks (world):

| `label` | `prompt` | `avoid` |
|---|---|---|
| Brass Storybook | warm storybook illustration, brass and copper accents, soft morning light | harsh shadows, neon |
```

| Column | Rule |
|---|---|
| `label` | The look's name, unique among the looks. This is what `lookStyleIds` names. |
| `prompt` | Required: the look in words an image model follows (medium, palette, light, materials). A row without it is skipped. |
| `avoid` | Optional, comma-separated things that must never appear with this look. |

The importer finds the table by its `label` and `prompt` headers.

### 9a. Film look (optional)

The film look says how a picture is rendered: colour, tone, texture,
atmosphere and optics. It is separate from the style lock above and from
`selectedStyle` (§3). The app adds the film look to every picture
prompt itself.

Write this part **only** when the brief asks for a film look (its
`filmLook:` line) or the user names one. When none is asked for, leave
out the whole `### 9a.` heading and block: an absent 9a is correct and is
never a checker finding. It has no field number of its own; the app's
importer reads these keys from the fenced blocks of section 9. (The
app's own format document numbers this same part §6, "6a". Here the
project-wide look is section 9, so it is 9a and no section number
shifts.)

Place it directly after the section 9 block and before `## 10.`, under
the heading `### 9a. Film look (optional)`:

```
filmLook: Amber
filmLookSecondary:
filmLookSecondaryShare:
filmLookLayers: Mist; Light Leak
filmLookIntensity: 60
filmLookLocked: no
filmLookSceneAdapt: no
```

| Key | Rule |
|---|---|
| `filmLook` | The primary look: one **Complete** look from `PRESET_IDS.md`, "Film looks" (30 of them), written as its id or the name shown in the editor, any case (`amber`, `Amber`). Never guess a name; copy it. A name the app does not know is reported by the importer and left out. |
| `filmLookSecondary` | Optional second Complete look, lighter than the first. Needs `filmLook`. |
| `filmLookSecondaryShare` | 10 to 50: the percent of the blend the secondary look takes. Needs a secondary look. |
| `filmLookLayers` | Looks from the groups Palettes, Atmosphere, Film and medium, Tonal and Optical, separated by `;` (`Mist; Light Leak`). One per group, except Optical (up to three); five layers at most in all. A Complete look is not a layer. |
| `filmLookIntensity` | A number 0 to 100. Bands the app shows: 0 is off, 1–20 subtle, 21–40 light, 41–60 balanced (default 50), 61–80 strong, 81–100 extreme. Blank means the app's default, 50. Write one only when the user gave a strength. |

A shot's film look override can also be set by hand in the app as `{ mode: 'off' | 'strength' | 'project', intensity? }`. The package writes the text form (`filmLookOverride: off | reason`, or `strength 90 | reason`). Both mean the same thing.
| `filmLookLocked` | `yes` or `no`. `yes` keeps the look exactly as written even if the app's built-in table changes later. Write `no` unless the user asked for a lock. |
| `filmLookSceneAdapt` | `yes` or `no`. `yes` adds one sentence to each shot's prompt for its kind of scene (day or night, inside or outside), read from the scene heading, the lighting preset or the prompt words. Write `no` unless the user asked. |

A key that is not used stays in the block with nothing after the colon.
A blank value, or one of `none`, `n/a`, `nil`, `null` or `-`, counts as
absent.

**Per shot: `filmLookOverride`.** One optional line in the shot block,
in the Filming group next to `cameraMovementPreset` (§11). Write it only
for a shot the brief or the user names; leave it blank on every other
shot. The forms:

- blank: the shot follows the project film look;
- `off | flashback`: no film look for this shot, with a reason after
  the bar;
- `strength 90 | night`: a different strength, 0 to 100, for this shot,
  with a reason after the bar.

**What the film look is not.** It says how a picture is rendered, so it
never goes into the picture `prompt` of a shot, and its words are never
mixed into `selectedStyle` (§3) or the brief's `visualStyle`. Do not name
film stocks, brands or studios in any text you write; the look names
copied from `PRESET_IDS.md` into the keys above are the only place such a
name appears.

**Findings.** The checker (`tools/check.mjs`) and the app's
importer read the same keys. A value they cannot read is a WARNING,
never an error, and the importer leaves that part out; the checker's
warnings start `3_Production_Bible.md §9a: `. A project whose
film look is already locked in the app keeps its own on import
(`PUSH_RULES.md`).

## 10. Director / Creative DNA (`storyBible.creativeDNA`)

**Where**: ⚠ not found on screen. The Storyboard → **Director** button
opens "AI Director Mode" 👁 — Auto-Direct Scenes, Import plan,
Storyboard Scope (All / Range / List), Missing Shots, saved director
storyboards, Director Voice & Transcript — and shows none of the seven
dropdowns below. Until the source says where the panel is, set these by
MCP. **MCP**: ✅
`project_update_creative_dna`. The project default; every shot inherits
it unless overridden (§11 `creativeDNAOverride`).

| Field | Allowed values |
|---|---|
| `directorMode` | `intimate`, `prestige`, `kinetic`, `dreamlike`, `documentary`, `comic`, `product_hero` |
| `emotionalVector` | `restrained`, `tender`, `charged`, `anxious`, `triumphant` |
| `pacingMode` | `slow_burn`, `measured`, `urgent`, `hyper_cut` |
| `characterEnergy` | `stoic`, `playful`, `authoritative`, `chaotic`, `vulnerable`, `magnetic` |
| `cameraBehavior` | `locked`, `gliding`, `handheld`, `aggressive` |
| `editRhythm` | `invisible`, `motivated`, `music_led`, `trailer` |
| `lightingIntent` | `natural`, `contrast`, `golden`, `neon`, `studio` |
| `notes` | 1–3 short imperative sentences: exceptions to the default. `✅ "Treat deity shots with reverence — slow push-ins, no rapid cuts."` |

Never free text in the seven enum fields; pick the closest and put the
nuance in `notes`.

`creativeDNASceneOverrides[]` (per-scene override) exists in the schema.
⚠ No MCP tool is documented for it; use the per-shot
`creativeDNAOverride` instead when scripting.

**Custom personas and persona presets (optional).** Two tables placed
after the section 10 block, each under its own heading line. Write them
only when the brief asks for a director style that is not one of the
editor's (at most 2 personas and 2 presets); usually there are none, and
the tables are left out.

```
Custom personas:

| `id` | `label` | `summary` | `prompt` |
|---|---|---|---|
| tender-storybook | Tender Storybook | Soft, patient, close | slow push-ins, warm side light, rounded framing |

Persona presets:

| `label` | `directorPersonaId` | `cameraPresetId` | `lensPresetId` | `lightingPresetId` |
|---|---|---|---|---|
| Morning calm | warm-adventure | arri-alexa35 | 35mm | golden |
```

- A custom persona: `id` in lowercase with hyphens (unique; it is what a
  shot's `directorPersonaOverride` or a preset's `directorPersonaId`
  names), `label`, a one-line `summary`, and a `prompt` that says how this
  director shoots in words a model follows. A row without `id` or
  `prompt` is skipped. Personas are merged by `id` into the ones the
  project already has.
- A persona preset (what the app calls a Stack): a saved set of choices
  the Director can apply at once. `directorPersonaId` is one of the
  editor's persona ids (`PRESET_IDS.md`, "Director persona ids") or the
  `id` of one of your custom personas; `cameraPresetId`, `lensPresetId`
  and `lightingPresetId` are ids from `PRESET_IDS.md` or blank. Presets
  are merged by `label`. The importer does not check these ids and prints
  no warning for them, so copy them exactly.

---

## 11. Shots (`ShotPrompt`) — Storyboard and Filming

One object per shot. **MCP**: ✅ `project_upsert_shots` /
`project_list_shots` for every field below unless marked.

Runtime state (`imageUrl`, `videoUrl`, `voiceoverUrl`, `isGenerating`,
`continuityRefinedPrompt`, …) is filled by the app and is not authored.
`imageUrl`/`imagePath`, `videoUrl`/`videoPath` and `resetContinuity`
are accepted by the tool if you need them.

### How to write empty values and references

- **Empty means empty.** Write every field label on every shot; when a
  field has nothing to say, leave it blank after the colon. Never write
  `NONE`, `Not applicable`, `No narration` or `0 seconds` — those
  strings are pushed into the app as real values.
- **Codes in the files, names in the app.** In the bible and in
  `5_Shots.md`, `environment`, `characters[]`, `products[]` and
  `voiceCharacterName` holds the character's name, and the others hold your `ENV-` / `CH-` / `DV-` / `PROP-` codes.
  The app links by the reference's **name**, so the push step converts
  each code to its name using the registry.

### Identity and links

| Field | Type | Rule |
|---|---|---|
| `shot` | number | Sequential, 1-based, unique across the project. |
| `sceneNumber` | number | The scene this shot belongs to. |
| `sceneShotNumber` | number | Position within its scene. |
| `shotLabel` | string | A free string; the app shows whatever is stored. Three forms exist 👁: the app's own shots are labelled `1.1`, `2.3` (`{scene}.{shot}`); the source docs prescribe `S01-01`; the MCP-pushed Shiva project uses `S001-01`. Pick one zero-padded form per project, wide enough for the scene count (`S001-01` for 100+ scenes), and never mix. |
| `sceneSlugline` | string | Exactly the script's scene heading. |
| `environment` | reference id | One `ENV-…` id, never a free-text place name. UI: Context References → "+ Environment / World" 👁. |
| `characters[]` | reference ids | UI: Context References → "+ Character" 👁. Ids only. Unnamed background figures have no id — describe them in `description`. ⚠ The source docs describe this both as "full cast in the scene" and "the in-frame subset"; a voice-only narrator belongs in `voiceCharacterName`, not here. |
| `products[]` | reference ids | `PROP-…` ids in frame. UI: Context References → "+ Prop / Product" 👁. |

### Storyboard

**Where**: Storyboard → pick a scene in the `Sc N` strip → shot card →
pencil icon beside "Action Description". The editor then shows, top to
bottom 👁: Director Persona, description, image prompt, Key Message
(planning note, not rendered), Camera and Lens dropdowns, Angle Edit and
Camera Angle (yaw/pitch), Continuity Context, Voiceover (ElevenLabs),
Voice Character, Voice Changer, Speaker Type, Voiceover Duration (s),
Generate Voiceover, Context References, OpenPose Composition.

The voice fields are therefore edited here, in Storyboard (see the
Filming note below).

The page has no free scroll over text boxes — drag the page scrollbar
if the wheel stops.

| Field | Control | Rule |
|---|---|---|
| `prompt` | Image Prompt box | Clause list, ≤40 words. Order: shot type → subject → setting → lighting/style. For every character in frame, include that character's `consistencyLocks` verbatim as their **locked description**, in every shot that shows them (the app does not carry a look from one clip to the next; a gem on a forehead appeared in later clips when it was not repeated). Use the lock phrases only, never a fresh description of the look; they count in the 40 words. **Unseen presence** (a figure in a reflection, footprints, a shadow): write what it must not look like ("no coat, no boots, no face visible"); a QA film got a man in a coat and boot prints from "pale figure" and "bare footprints". **Hands**: name whose hand appears ("the Seeker's right hand") or write "no hands visible"; never let an action imply an unnamed hand. **Outfits**: when the shot has an `outfitSelections` choice for a character, describe that outfit (from the character's `outfits`) in place of the locked clothing, and repeat the other locks (face, hair, marks) as usual; the locked clothing would otherwise contradict the costume. |
| `description` | Action Description box | The dense multi-line block — see below. |
| `keyMessage` | Key Message box | One sentence for a human planning the edit. Never sent to a model. |
| `cameraAngle` | "Angle" chip on the shot frame | A short term: `"wide establishing"`, `"ECU"`, `"OTS"`. ⚠ The source docs describe a free-text field; none was seen in the editor, only the yaw/pitch control below. |
| `shotTypePresetId` | preset | Optional. A shot type id from `PRESET_IDS.md` (wide, medium, close up ...). Empty means no hint. |
| `lightingPresetId` | preset | Optional. A lighting id from `PRESET_IDS.md` (golden, natural, rim ...). Empty means no hint. A **Relight** button sits on the frame toolbar. |
| `cameraPresetId` | Camera dropdown 👁 | Preset id from `PRESET_IDS.md`; labels as the Camera list in §3. Fill it when the niche file names a default; otherwise leave it blank and list it in the push report. |
| `lensPresetId` | Lens dropdown 👁 | Preset id from `PRESET_IDS.md`; labels as the Lens list in §3. Same rule as `cameraPresetId`. |
| `cameraYaw`, `cameraPitch` | "Camera Angle" sliders with a cube preview 👁 | Degrees: yaw −180…180, pitch −60…60. Quick presets: Front, 3/4 Right, Right, Back, Left. "Regenerate with Angle (FAL)" re-renders and needs a FAL API key and a base frame; "Angle only, keep everything" limits the change. |
| `visualTriggers[]` | list | Visual cues that must appear in the shot. ⚠ no control seen in the shot editor. Optional: two to five short phrases separated by commas (`the silent bell tower, Juno's goggles`); blank on most shots. |
| `directorPersonaOverride` | "Director Persona" dropdown in the shot panel, default `Project Default` 👁 | A persona id for this shot only: `large-format-realist`, `kinetic-dialogue`, `symmetric-pastel`, `classic-suspense`, `warm-adventure`, `lucas`, `custom`, or the `id` of one of the project's custom personas (§10). Blank follows the project's persona, which is right for almost every shot. |
| `creativeDNAOverride` | reached from the same area | Object; **merged**, not replaced. Pass only the sub-fields that differ from §10, as `field: value` pairs separated by commas (`pacingMode: slow_burn, lightingIntent: contrast`), each value from the lists in §10. Blank on most shots. A value outside those lists makes the importer skip the **whole shot** (it says so only after apply, in the report's skipped list), so the checker treats it as an error. |
| `analysisNotes[]` | mostly written by AI review | One short finding per entry. Via MCP this **appends** and never erases the AI's notes. |

**The `description` block.** One structured multi-line block is the
established pattern, not a workaround:

```
001 / S01-01 | 00:00-00:08 | Edit 8s / VEO request 8s | EWS
SCENE 01 — THE LAND REMEMBERS
Location: Aravalli hills at dawn
Scene budget: 90 seconds
ACTION: Slow aerial across layered Aravalli ridges in pale dawn haze.
AUDIO: Wind and birds; no speech.
Target: 16:9 | 1080p. Final film target: 1500 seconds / 25:00.
STATUS: Planned, unrendered. ...continuity rules... Historical sources: ...
```

It carries what has no field of its own: a shot title, a planned
duration other than voiceover, audio/SFX intent, the planned transition
before the shot is timelined, and source titles (the links themselves go
in §14).

**Storyboard controls with no bible field** 👁 (UI only):

- **Camera, lens & context** row above the shots: a Persona filter,
  Camera and Lens chips with **Apply to All**, and Gemini Context Memory
  switches (auto-rank multimodal refs, self-refine continuity, re-match
  references with AI; needs a Gemini API key in Settings).
- **Continuity Context** per shot: Auto / Force On / Force Off. ⚠ Its
  relation to the tool's `resetContinuity` flag is not confirmed. It is
  the optional shot line `Continuity context:` (below, "Optional per-shot
  choices"): the importer reads `Force On` and `Force Off` into the
  shot's `usePreviousShotContext` (true / false), takes `Auto` as the
  default and reports any other value.
- **Angle Edit (FAL)**: Front, Side, Back, Top.
- **OpenPose Composition**: a pose source image and a pose map, with
  presets Hero Stand, Walk Cycle, Seated — locks character position.
- Frame toolbar: Generate Shot, Upload Frame, Library, Inpaint Shot,
  Relight.
- Header: Generate scene N, Director, Burst Frame, Scene Wall, Export
  PDF.

### Filming

**Where**: Filming → pick a scene → shot panel 👁. The header has the
video model picker, seconds, Model options, Continuity & context memory
and "Film scene N". The shot panel shows, top to bottom: Director
Persona, description, Prompt, Motion Prompt, Camera Movement Preset,
Frame Guides, a "Missing required inputs" list, Attach existing clip,
and the Film Shot area.

On an unframed shot the Filming panel showed **no voiceover controls**
👁 — the source docs place them here, but they were found in the
Storyboard shot editor. Edit voice fields there.

| Field | Control | Rule |
|---|---|---|
| `motionPrompt` | Motion Prompt box, with Generate 👁 | Imperative, present tense, one camera move per sentence, ≤2 sentences. If left empty the app writes one automatically when the shot is filmed. |
| `cameraMovementPreset` | Camera Movement Preset dropdown 👁 | Write the **id**, not the label (`PRESET_IDS.md`): `none` (No Movement, default), `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`, `tilt-up`, `tilt-down`, `dolly-in`, `dolly-out`, `truck-left`, `truck-right`, `orbit`, `handheld`, `camera-shake`, and 34 more movements (crane, jib, tracking, reveal, speed and others; the full list is in `PRESET_IDS.md`). A label such as "Dolly In" is stored as written and the app shows No Movement. **Never blank:** write `none` when the shot has no movement, because a blank is ambiguous to the importer. A pan, drift or track with no stated direction is `none` with the motion described in `motionPrompt`. A still shot written as `none` is skipped by the importer (on a new project the result is the same, No Movement; on a re-import a shot that held another movement keeps it; see `CONTENT_SIDE_CHANGES.md`). There is no "slow push-in" preset — use Dolly In and put the speed in `motionPrompt`. Title cards, chapter banners and end cards are always `none` with a motion prompt that says `locked` (Structures/README.md). |
| `filmLookOverride` | line in the shot block, Filming group | Optional, and only for a shot the brief or the user names; blank means the shot follows the project film look (§9a). Two forms: `off` (no film look for this shot) or `strength 90` (a different strength, 0 to 100), each followed by a bar and a reason; the exact forms are in §9a. The importer reports any other value and leaves it out. Never put film look words in `prompt`. Read by the importer; not confirmed for `project_upsert_shots`. |
| `voiceoverText` | Voiceover (ElevenLabs) box | Exact spoken words only. No stage directions. Note the language (`[HI]`, `[EN]`) outside the field if multilingual. |
| `voiceCharacterName` | Voice Character dropdown, default "Auto (match shot)" 👁 | The name of an existing character, exactly as the bible writes it (§7 `name`). The import turns it into the character's id. |
| `speakerType` | Speaker Type dropdown: Unset, Narrator, Character 👁 | `narrator` or `character`, lowercase; leave unset for a silent shot. Off-screen speaker = `narrator`, even if they are a named character. |
| `voiceoverDurationSeconds` | Voiceover Duration box | Plain seconds (`7.5`). A planning value; `TimelineClip.duration` takes over once timelined. |
| `voiceChangerEnabled` | Voice Changer checkbox | `true` / `false`. |
| `motionControlMode`, `motionControlOrientation`, `motionControlKeepSound` | shot panel | **UI only** — Kling-specific. |
| Frame Guides | Start Frame / End Frame upload 👁 | **UI only.** The start frame is used as the base image; the end frame is stored for review and applied when the model supports it. No schema name confirmed. |
| Attach existing clip | link under Frame Guides 👁 | **UI only.** Copies a clip into the project with no generation or approval change. |

Put narration in `voiceoverText`, not only inside `description`: text
written as "VOICEOVER (narrator): …" in the description leaves the
Voiceover box, Speaker Type and duration empty, so Generate Voiceover
has nothing to read 👁.

**Sound.** The importer reads two lines per shot, written under `# 16. Optional` in the shot block (workbook Part C):

| Line | Rule |
|---|---|
| `Sound — Music cue` | One per scene: written on the scene's first shot and blank on its other shots. Comma-separated style, tempo, mood, instruments, then the duration in seconds. |
| `Sound — SFX / ambience` | Per shot: a clause list naming each sound and when it happens. |

Both are expected fields. Leave one blank after the colon only when the shot truly has none (a card with no music). The app only stores the cue; making real music and effects needs the Replicate / Lyria keys in Settings.

**Optional per-shot choices.** Eight more lines can follow
`cameraMovementPreset` (and `filmLookOverride`) in the Filming group of
the shot block. **Write a line only when it is filled**: unlike the
fields above, an empty one is left out of the file, not written with
nothing after the colon, and the checker does not expect any of them.
**Most shots leave all of them out.** Fill one only when the shot
clearly needs it and the script or the brief supports it. Cards (title,
chapter, end) never carry any of them.

**Cards (`CARD:` line).** A title, chapter or end card is a shot with a
`CARD:` line in its `description`: `CARD: title | "text" | drawn: video`,
`CARD: chapter | "text" | drawn: app` or `CARD: end`. `drawn:` says who draws
the words. `drawn: video` puts the same quoted text in `prompt` (the picture
has the words). `drawn: app` leaves every word out of `prompt`; the app draws
the words over an empty plate. The end card has no text and no `drawn:`
value. The checker errors when a `drawn: app` card's prompt has the words.
Full rules: `Structures/README.md`, "How a card is written".

| Line | Control | Rule |
|---|---|---|
| `cameraMovementPreset2` | Filming → second movement ("then ...") | A movement id from `PRESET_IDS.md` that follows the first movement in the same shot. Needs a first movement other than `none` (the checker reports one without it). `none` is not a second movement. Write the **id**: the importer does not turn a label into an id here or check it, so the checker is the only guard. |
| `focusStyle` | Filming → Focus | One of `shallow`, `deep`, `soft`, `rack-subject`, `pull-between`, `held`. Blank is Auto. `rack-subject` and `pull-between` are changes of focus inside one clip, which many video models cannot do: use them sparingly. |
| `cameraStability` | Filming → Camera stability | One of `locked`, `gimbal`, `subtle-handheld`, `strong-handheld`, `found-footage`. Blank is Auto. Strong shake can blur faces and details. |
| `cameraPace` | Filming → Camera pace | One of `very-slow`, `slow`, `steady`, `brisk`, `fast`, `very-fast`. How fast the **camera** moves, not slow motion. Blank is Auto. |
| `compositionPresetId` | Storyboard → shot card → Composition | How the frame is built. An id from `PRESET_IDS.md` (Cinematic vocabulary, composition), e.g. `rule_of_thirds`. Blank is none. |
| `weatherPresetId` | Storyboard → shot card → Weather | Weather or air in the shot. An id from `PRESET_IDS.md` (weather), e.g. `fog`. Blank is none. |
| `eyelinePresetId` | Storyboard → shot card → Eyeline | Where the subject looks. An id from `PRESET_IDS.md` (eyeline), e.g. `off_left`. Blank is none. |
| `audioPolicy` | Storyboard → shot card | UI only. Not written in a package: the shot tool accepts the field over MCP and ignores it (checked 2026-12-06). |
| `screenSideId` | Storyboard → shot card → Screen side | Which side of the frame the subject is on: `left`, `center` or `right`. Blank is none. |
| `focalLengthMm` | Storyboard → shot card | Lens length in mm, used in the picture prompt only when no lens preset is chosen. Plain number. |
| `apertureStop` | Storyboard → shot card | f-stop, e.g. `1.8`; adds a depth-of-field phrase to the picture prompt. Plain number. |
| `focusDistanceM` | Storyboard → shot card | Distance in metres to the point in focus, 0.1 to 1000; added to the picture prompt as words. Plain number. |
| `clipSeconds` | Filming → shot panel (Length) | Seconds this one shot is filmed for, 1 to 60. Left out unless this shot should clearly be longer or shorter than the rest (a held dialogue beat, a quick insert, or a spoken line that does not fit the planned seconds). The app moves it to a length the chosen video model offers. Plain number. |
| `videoResolution` | Filming → shot panel (Size) | Optional. The size this one shot is filmed at, one of `480p`, `720p`, `1080p`, `1440p`, `2160p`. Left out unless this shot must differ from the project's size; it wins over the project's. |
| `Continuity context` | Storyboard → shot card → Continuity Context | `Force On` (this shot continues the action of the one before it, in the same place and light) or `Force Off` (a hard cut to somewhere new). **Never write `Auto`**: it is the default and needs no line. Any other word is an error. |
| `voiceSource` | Storyboard → shot card → Voice Source | Who speaks this shot's line: `auto`, `model`, `provider` or `none`. Only on a shot that has `voiceoverText` (the checker reports one without it). Blank follows the project, which is right for almost every shot. |
| `outfitSelections` | Storyboard → shot card → Wardrobe Override | Who wears which outfit in this shot: `Meera = Festival wrap; Nora = Rooftop jacket`, entries separated by semicolons. Character names and outfit names as the bible writes them (§7 `outfits`); only characters in frame in the shot, and only outfits that character has. The import turns names into ids and reports a choice with the wrong form or an outfit the character does not have, and does not import it. Write it only for a shot where the script puts that costume on the character; leave it blank for the base look. |

| `leaveOut` | Storyboard → shot card → Leave out | What this shot's picture must not show, as things, not rules: `text, a logo, a second person` (a leading "no" or "without" is dropped). The app adds it to the picture prompt as "Do not include: ...". Never write the "no ..." rule in `prompt`. Not on cards. Written only when filled (read by the app since APP-248; an older app warns that the line was not read). |

The importer reads `cameraMovementPreset2`, `focusStyle`,
`cameraStability` and `cameraPace` as written, and the editor ignores a
value it does not know. Since app 3.2.196 the import names a wrong id in
its warnings (with the allowed ids); the checker reports it as an error
as well, so run the checker first.

**Planned transition.** The importer reads the shot lines `transitionOut.type` and `transitionOut.duration` (or a "Planned transition out" line in `description`) into the shot's `plannedTransition`; Filming counts them and offers "Apply planned transitions". `type` is one of the `TransitionType` values in §12; the duration is any plain number of seconds (`1`, `1.5`, `0.8`), with no unit or text after it (`1 s` is an error). The app's own Script Generator writes `1` when a transition is set and no length was chosen, and its drafting keeps lengths between 0.2 and 5. Write them under `# 12. Timeline` in the shot block. `start / end / duration` there stay blank: the app sets them once the clip is on the Timeline.

**Voice direction** (a performance note) has no field: write 2–4
descriptors next to the voiceover in your working notes, or override the
character's `voiceNotes`.

## 12. Timeline (`TimelineClip`)

**Where**: sidebar → EDIT → Timeline 👁, after the shot's video is
generated and placed on a track. **UI only** by design — nothing to
script before footage exists.

The workspace 👁: Import / Edit / Export at the top; layouts Edit,
Color, Effects, Audio, Classic; Source and Program monitors (Insert,
Overwrite); a Project panel with the Media Bin (All, Best B-roll, Unused
Takes, Generated Shots) plus Effects, Markers, History and Info tabs;
tracks V1/A1 and a V2 coverage track that flags "Need B-roll"; page
buttons Media, Cut, Edit, Fusion, Color, Fairlight, Photo, Deliver.
With a clip selected, Properties → **Inspector** has sections Clip
(name, type, on-timeline length, in/out, speed, blend), Transform,
Motion (Ken Burns), Keyframes, Effects (effect stack, chroma key), Lens
& Film FX, Color and **Transition**.

To set `transitionOut` 👁: select the clip, open the Effects browser →
**Video transitions** (10 entries: Cross Fade, Fade to Black, Fade to
White, Dip to White, Zoom In, Swipe Left, Glitch Cut, Whip Pan,
Lightning Flash, Film Burn) and pick one — it is added at the end of
the selected clip and then shows under Inspector → Transition.

| Field | Rule |
|---|---|
| `start`, `end`, `duration` | Numeric seconds, set by trimming. |
| `transitionOut.type` | `CROSS_FADE`, `FADE_TO_BLACK`, `FADE_TO_WHITE`, `DIP_TO_WHITE`, `ZOOM_IN`, `SWIPE_LEFT`, `GLITCH_CUT`, `WHIP_PAN`, `LIGHTNING_FLASH`, `FILM_BURN` (the ten the Effects browser showed on 2026-11-17), and `WHIP_PAN_LEFT`, `WHIP_PAN_RIGHT`, `PUSH_UP`, `PUSH_DOWN`, which the app's own Script Generator writes and its checker accepts (read from the app's source on 2026-12-03; not seen in the editor's picker from here, so ⚠). Don't invent others. |
| `transitionOut.duration` | Numeric seconds, a plain number: `1`, `1.5`. Not `1 s`. Blank when there is no transition. |

Other clip properties (`sourceIn`, `sourceOut`, `speed`, `volume`,
`effects[]`, `fxStack`, `textConfig`, `subtitleSegment`, `kenBurns`,
`chromaKey`, `blendMode`) are editing state, not bible data.

## 13. Chapters / Batches (`SceneWallReel`)

**Where**: Storyboard → **Scene Wall** button 👁. It opens "Scene Wall
(Pro)" — reels, scene cards, parking and drag ordering for long scripts
— and has to be switched on per project with **Activate Scene Wall
Pro** before reels and cards appear. The scene strip in Storyboard and
Filming then follows the scene picked there. ⚠ The reel editor itself
was not opened (activating changes the project). **MCP**: ✅ `project_upsert_reels` /
`project_list_reels` (`name`, `sceneStart`, `sceneEnd`; matched by name).

| Field | Rule |
|---|---|
| `name` | One pattern per project: `"Chapter N: Title"` or `"Batch NN — Scenes X-Y"`. |
| `sceneRange` | `{ start, end }`, contiguous. |
| `sceneCode` (on `SceneWallSceneCard`) | **UI only.** `PREFIX_SCENE_SHOT`, e.g. `CAF_101_0010`, same width project-wide. |
| `vfxLabel` (on `SceneWallSceneCard`) | **UI only.** A short tag only when needed (`"VFX: compositing"`). |

`storyBible.projectGroup` / `projectSubgroup` are whole-project
categories, not batches.

## 14. Research & sourcing (`ResearchSourceLink`)

**Where**: sidebar → Research 👁, tabs Internal Research, Knowledge
Graph, NotebookLM MCP. Internal Research has Research Mode (e.g.
Creative / Film), Topic / Brand / Theme, Web / News / Images switches
and Sources Per Kind; it needs a Brave Search API key in Settings.
A source is added by hand on the **Knowledge Graph** tab → "Add a
source" (URL, Title (optional), Tags comma-separated, Add to graph);
the graph can show Reports, Found Sources, Your Sources and Topics.
**MCP**: ✅ `project_upsert_research_sources` /
`project_list_research_sources` (matched by `url`). Running an Internal
Research search is UI only.

| Field | Rule |
|---|---|
| `url` | A real, resolvable URL. No placeholders or guessed domains. |
| `title` | 3–10 words; the source's own title, not the URL. |
| `tags[]` | Lowercase keywords for what the source supports (`history`, `costume`, `festival-accuracy`). |

Links live here; `description` and `analysisNotes` cite them by title.

## 15. Marketing / extra deliverables (`storyBible.extraAssets`)

**Where**: Marketing 👁 — an image-model row and Output Size, then
tabs Movie Poster / Thumbnail / Social Media / Promo Material / Custom,
each with an "Add …" tile. **MCP**: ✅ `project_upsert_extra_assets` /
`project_list_extra_assets` for metadata (matched by category + name).
Generating the image is a UI action. Usually filled after scenes exist.

| Field | Rule |
|---|---|
| `category` | `poster`, `thumbnail`, `social_media`, `promo`, `custom`. |
| `name` | 3–8 words for the specific deliverable. `✅ "Makar Sankranti — thumbnail v1"` |
| `linkedConceptIds[]` | Exact reference ids. |
| `linkedShotNumbers[]` | Exact shot numbers. |
| `linkedScriptExcerpt` | A verbatim quote from the script. |
| `aspectRatio` | `"9:16"`, `"16:9"`. |

---

## 16. Optional tools — all UI only

Use only when a scene needs one. All seen on screen 👁 unless noted.

- **Scene Map** (sidebar; `SceneMapState`). Scene tabs (Scene 1, + New
  Scene) and three views: camera plan, 2D plan, 3D blockout. Tools:
  Select, Hand, Wall, Object, Character, Camera, plus Template, From
  Overview and Background. A set-element palette (Wall, Door, Window,
  Table, Chair, Sofa, Bed, Desk, Counter, Shelf, Cabinet, Screen, Floor
  Lamp, Plant, …). Per scene: Duration (seconds, default 10) and aspect
  ratio. Below: a Blocking-Timeline (Save Position adds a key) and a
  Shot List that fills in automatically; the same set appears in 3D Set
  Design. Some labels are in German. Use for scenes with several people
  or cameras. Not the geographic Map of §5.
- **Set Design** (sidebar). A 3D editor: Layout / Camera / Lighting /
  Assets / Classic, Object Mode, add objects with Shift+A. Use for a
  recurring physical set shot from many angles.
- **Sound** (sidebar). The per-shot cue lines are written in the shot block and read by the importer (Reference §11, Sound); the Sound tool is where the audio is made. Layouts Sound, Fairlight, Pro Tools, Studio;
  Generate / Library / Mastering; tabs Voice / Music / SFX / Stems;
  track groups Dialogue, Music, Effects, Ambience. Voice: provider (ElevenLabs), "What should the voice say?",
  Generate voice, with an option to place the result at the playhead.
  - Music tab: model (e.g. Google Lyria 2 · short cue), one prompt box
    whose placeholder reads style, tempo, mood, instruments, Duration
    (default 20 s), Generate music. Write the prompt comma-separated in
    that order. `✅ "Warm Indian folk strings and flute, slow tempo,
    joyful and reverent, sitar and bansuri, sunrise feeling"`. This is
    where "background music mood" is used — a generation prompt, not a
    stored shot field.
  - SFX tab: one prompt box, Duration (default 6 s), Generate SFX.
    Write a clause list naming each sound and when it happens.
  - Stems tab: splits an audio file or URL into vocals, drums, bass and
    other.
  - Right side: loudness meter with a target (e.g. −23 LUFS Broadcast),
    Mix Check (Assign Stems, Duck Music Under Dialog, Measure Mix), and
    Output (normalise, include stems, mixdown to WAV).
- **Avatar** (sidebar). Avatar Library (name, reference image, Create
  Avatar) and AI Avatar Studio: Avatar, Model (e.g. OmniHuman avatar +
  audio), Upload audio or Voiceover Text + Generate Voiceover, Voice
  Model, Output Format. Output lands in the Media Bin. A voiced-only
  narrator does not need it.
- **Moodboard** (sidebar). The 15 boards of §3, each a canvas with
  Select, Pan, Note and Text tools, Upload images, and a Research
  import drawer.
- **Review** (step 6). Analysis only: Gemini Continuity Review, Re-Film
  Drift Queue, Analyze Project (continuity, pacing, visual consistency,
  shot-by-shot feedback), Export to Timeline, XML for Premiere, XML for
  Resolve. No data to author. An agent can trigger a check with
  `project_review_continuity`.

## 17. MCP coverage at a glance

**Coverage depends on the app build.** The table below is the fullest
tool surface the app's documentation describes. A live check of the
running tools on 2026-11-17 (recorded in `PUSH_RULES.md`) found a
narrower one:

- `project_upsert_shots` accepted only `shot`, `sceneNumber`,
  `sceneShotNumber`, `shotLabel`, `sceneSlugline`, `environment`,
  `characters[]`, `products[]`, `prompt`, `description`, `cameraAngle`,
  `cameraPitch`, `cameraYaw`, `visualTriggers[]`, image/video paths,
  `resetContinuity`, `replace`. No voiceover, motion, key-message,
  preset, persona or DNA-override fields.
- `project_upsert_reference` accepted only `id`, `name`, `type`,
  `description`, `prompt`, `tags[]`, `consistencyNotes`,
  `baseReferenceMode`, `perspective`, `background`, image paths. No
  bio, voice, age, prop-state, branding or time-of-day fields.
- `lookStyleIds`, `styleReferences`, `styleWeight` and
  `midjourneyParams` were not accepted.

Yet a saved project from the same day holds `voiceoverText`,
`motionPrompt`, `keyMessage` and the other shot fields on shots 157–188,
so at least one path writes them. Those 32 shots carry a different set
of stored keys from shots 1–156 (no `cameraYaw`, `cameraPitch` or
`visualTriggers`), which points to two different writers; no project log
records which. Treat the tool's field list as something to read at push
time, not a fixed fact. The rule that follows from this:

**Write every field in the bible and in `5_Shots.md`. At push
time, read the tool's live field list, send each field it accepts, and
fold the rest into `description` (shots) or `description` /
`consistencyNotes` (references).** Nothing is lost on any build, and a
later build picks the fields up without changing the source files.
`PUSH_RULES.md` holds the push procedure.

| Tool | Covers |
|---|---|
| `project_update_story` | `title`, `logline`, `script`, `plotBeats`, `productionGuidelines`, `selectedStyle`, `targetAudience`, `productionFormat`, `projectType`, `directorPersona`, `directorPersonaPrompt`, `styleReferences[]`, `styleWeight`, `midjourneyParams` |
| `project_update_world` | all Universe fields, `lookStyleIds[]`, `mapRegions[]` (`name`, `kind`, `climate`, `terrain`, `summary`, `notes`), `factions[]` (all, incl. `baseRegionId`), `environments[]` (all, incl. `linkedRegionId`), `glossary[]` |
| `project_upsert_reference` | `id`, `type`, `name`, `description`, `prompt`, `tags[]`, `consistencyNotes`, `consistencyLocks[]`, `relationships`, `lockStates`, `recognitionSignature`, `baseReferenceMode`, `perspective`, `background`, `backstory`, `characterGoals`, `characterArc`, `personalityNotes`, `voiceNotes`, `speechStyle`, `gestureNotes`, `doDontRules`, `designNotes`, `baseAge`, `elevenLabs*`, `propStatePrompt`, `brandingColorNotes`, `brandingApplicationPrompt`, `environmentTimeOfDay`, `environmentCoverageZones[]`, `imageUrl`, `imagePath` |
| `project_upsert_outfits` | `name`, `description`, `prompt` |
| `project_upsert_shots` / `project_list_shots` | every §11 field not marked UI only |
| `project_update_creative_dna` | all eight §10 fields |
| `project_upsert_reels` / `project_list_reels` | `name`, `sceneStart`, `sceneEnd` |
| `project_upsert_research_sources` / `project_list_research_sources` | `url`, `title`, `tags[]` |
| `project_upsert_extra_assets` / `project_list_extra_assets` | §15 metadata |
| `project_import_package` | Reads a folder of written files (brief, research, production bible, script, shots) and merges them into the open project in one call. Give `folderPath`, `paths` or inline `files`. Without `apply` it only previews and returns counts and warnings; `apply: true` writes. References are matched by name, and shots by `sceneSlugline` with `voiceoverText` or `prompt` (by `shot` number only for a package without scene headings), so generated images survive a re-import even when scenes are added, removed or moved. Shots the package no longer has are kept after the film; `replaceShots: true` drops them. Parsing is exact: anything it cannot place is reported in `warnings`. |

**Carried by the package import (GEN-043).** `project_import_package`
also reads these optional parts of the files, listed in the sections
named: the six project basics keys (§3), `subGenre`, the glossary
columns, `Regions:` and `Factions:` and the world-level places (§4 to
§6), `coverageZones` (§6), the character keys `outfits`, `ageVariants`,
`scaleReferenceNote`, `useNotesInPrompts` and the framing choices (§7),
the props `leaveOut` column (§8), `Custom looks (world):` (§9), `Custom
personas:` and `Persona presets:` (§10), and per shot the lines
`cameraMovementPreset2`, `focusStyle`, `cameraStability`, `cameraPace`,
`Continuity context`, `voiceSource`, `outfitSelections`, `leaveOut`, `compositionPresetId`, `weatherPresetId`, `eyelinePresetId`, `screenSideId`, `focalLengthMm`, `apertureStop`, `focusDistanceM` and `clipSeconds` (§11). Each
is written only when filled, so a project without them is unchanged.
`PUSH_RULES.md` lists what the import reports about each.

**UI only, on purpose**: Timeline; the **pictures** of `ageVariants[]`
and 3D world generation (they trigger renders; the labels and ages come
in through a package); Moodboard; the saving of Persona Stacks by hand (a
package can carry them); region pin position/colour; `sceneCode` /
`vfxLabel`; `motionControl*`; Scene Map, Set Design, Sound, Avatar.

## 18. Mapping from a script generator's field names

| Generator field | Goes to |
|---|---|
| Title | Start of `description`; no separate field |
| Chapter / Batch | `SceneWallReel` (§13) |
| Duration, Start Time, End Time | `TimelineClip` once timelined; before that, in `description` |
| Location ID | `environment` |
| Time of Day | the environment's `environmentTimeOfDay` |
| Characters / On-Screen Character IDs | `characters[]` |
| Speaker ID | `voiceCharacterName` |
| Speaker Type | `speakerType` |
| Voice Profile | the character's `elevenLabsVoiceId` |
| Voiceover | `voiceoverText` |
| Voiceover Duration | `voiceoverDurationSeconds` |
| Visual Description | `description` and `prompt` |
| Camera Direction | `cameraMovementPreset` if it matches a preset, else `motionPrompt` |
| Background Music Mood | `Sound — Music cue` (per scene) |
| Audio | `Sound — SFX / ambience` (per shot); intent also noted in `description` |
| Storyboard Notes (+ sourcing) | `analysisNotes[]` + `ResearchSourceLink` |
| Voice Direction | working note, or override the character's `voiceNotes` |
| Animation Notes | `description` / `motionPrompt` |
| Key Message | `keyMessage` |
| Color Grade / Mood | `creativeDNAOverride.lightingIntent` / `.notes` |
| Transition to Next Scene | Planned: the shot's `transitionOut.type` / `.duration` lines (read into `plannedTransition`) and a "Planned transition out" line in `description`. Final: `TimelineClip.transitionOut.type` once timelined |

## 19. Worked example — one scene through every layer

Makar Sankranti, devotional/explainer. Map & Factions skipped, which is
normal for this kind of project.

```
# §3 Project basics
title: Makar Sankranti — The Sun's Northward Journey (Batch 01)
logline: As winter's grip loosens, Surya Dev begins his journey north —
  and across India, families fly kites to greet the returning light.
directorPersona: None
selectedStyle: Warm festival miniature; 9:16 vertical; gold and saffron
  palette; soft volumetric sunlight
productionFormat: explainer

# §4 Universe
universeName: Sanatan Cosmos — The Solar Cycle
genre: Devotional / educational mythology
tone: Reverent, warm, wonder-filled
era: Vedic — cyclical cosmic time, not a fixed historical date
coreConflict: The yearly turn from Dakshinayana to Uttarayan — darkness
  yielding to light.
magicSystem: Rta (cosmic order) — the sun's path governs dharma,
  rituals and seasonal blessings.
rules: Rituals, charity (daan) and bathing (snan) are most potent
  during the Uttarayan transition window.
lookNotes: Warm gold/saffron palette, soft volumetric sunlight,
  Rajasthani/Pahari miniature influence, kites and ritual fire as motifs

# §6 Environments
worldbuilding.environments[]:
  name: Village Rooftops at Dawn
  containerType: settlement
  biome: North Indian plains, winter
  mood: Festive, communal, golden
  purpose: Where families gather to fly kites marking Uttarayan
  description: Terracotta rooftops crowd with families as kites rise
    and the sun breaks the horizon.
references[] (environment):
  id: ENV-ROOFTOP-DAWN
  name: Village Rooftop — Dawn
  prompt: "wide shot, Indian village rooftop at dawn, families flying
    kites, golden morning light, warm saffron tones, traditional
    miniature painting style"
  environmentTimeOfDay: sunrise

# §7 Characters
id: DV-SURYA
name: Surya Dev
description: The Sun God, personification of the sun's northward journey.
personalityNotes: Radiant, benevolent, paternal
voiceNotes: Deep, resonant, warm
prompt: "Surya Dev, golden-skinned deity, seven-horse chariot, crown of
  solar rays, traditional Indian iconography"

id: CH-DADI
name: Dadi
description: Elderly grandmother who explains the festival to her
  grandchildren; voice-only narrator.
speechStyle: Warm, storytelling, gentle pacing, Hindi
tags: narrator
elevenLabsVoiceId: (blank until fetched)

# §8 Props
id: PROP-KITE
name: Patang (Kite)
propStatePrompt: "new, vibrant kite, red and yellow paper, taut string,
  mid-flight against blue sky"

# §9 Look
styleWeight: 650
midjourneyParams: "--v 8.2 --style raw --stylize 250"

# §10 Creative DNA
directorMode: documentary
emotionalVector: tender
pacingMode: measured
cameraBehavior: gliding
editRhythm: motivated
lightingIntent: golden
notes: Treat deity shots with reverence — slow push-ins, no rapid cuts.
  Treat kite shots with light handheld energy.

# §13 Batch
name: Batch 01 — Scenes 1-25
sceneRange: { start: 1, end: 25 }

# §2 Script
INT./EXT. VILLAGE ROOFTOP - DAWN

Families gather on terracotta rooftops. Kites rise one by one
against a pale winter sky as the sun breaks the horizon.

DADI (V.O.)
(warm, storytelling)
Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain...

# §11 Shot
shot: 1
sceneNumber: 1
sceneShotNumber: 1
shotLabel: S01-01
sceneSlugline: INT./EXT. VILLAGE ROOFTOP - DAWN
environment: ENV-ROOFTOP-DAWN
characters: []               (Dadi is voice-only; the family are unnamed
                              background, described below)
products: [PROP-KITE]
prompt: "wide establishing shot, Indian village rooftop at dawn,
  families flying kites, golden morning light, warm saffron tones"
description: |
  001 / S01-01 | planned 8s | EWS
  SCENE 01 — THE SUN TURNS NORTH
  Location: Village rooftop at dawn
  ACTION: Families on terracotta rooftops; kites rise as the sun breaks
    the horizon. Background family, 3-4 figures.
  AUDIO: Wind, distant kite-string hum, no dialogue overlap.
  Planned transition out: cross fade.
  STATUS: Planned, unrendered. Source: Rajasthan Tourism — Makar Sankranti.
cameraAngle: wide establishing
cameraPresetId: arri-alexa35
lensPresetId: 24mm
cameraYaw / cameraPitch: 0 / 0
motionPrompt: Camera slowly pushes in over the rooftops as kites rise
  into frame.
cameraMovementPreset: dolly-in
voiceoverText: "Jab Surya Dev apni yatra uttar ki disha mein shuru
  karte hain..."
voiceCharacterName: Dadi
speakerType: narrator
voiceoverDurationSeconds: 7.5
keyMessage: Uttarayan marks the sun's return and the start of
  auspicious rituals.
creativeDNAOverride: { lightingIntent: golden }
analysisNotes: ["Establishing shot; kite-flying custom checked against
  Rajasthan Tourism source"]

# §14 Source
url: (the real page URL) | title: Rajasthan Tourism — Makar Sankranti |
  tags: festival-accuracy, costume

# §12 Once timelined
start / end / duration: 0 / 8 / 8
transitionOut.type: CROSS_FADE
transitionOut.duration: 1

# §16 Optional
Scene Map: not needed (simple wide shot)
Set Design: not used
Sound — Music cue: "Warm Indian folk strings and flute, slow tempo, joyful
  and reverent, sitar and bansuri, sunrise feeling", 20s
Avatar: not used — Dadi is a voiced narrator

# §15 Extra asset
category: thumbnail
name: Makar Sankranti — thumbnail v1
linkedConceptIds: [DV-SURYA, ENV-ROOFTOP-DAWN]
linkedShotNumbers: [1]
aspectRatio: "9:16"
```

## 20. Appendix — Microdrama Studio (separate pipeline)

A separate sidebar tool 👁 for mobile-first 9:16 short drama, with its
own vocabulary and three tabs (Screenplay, Video Prompt Formula, Mobile
EQ & Audio). "Save Screenplay to Project Bible" writes its draft into
the project. Not part of §3–§15.

- **Screenplay**: a fixed 90-second beat structure — The Hook (0–15s),
  The Escalation (15–60s, with a reversal near 40s), The Freeze
  (60–90s), ending on one of five cliffhanger types: DECISION FREEZE,
  IDENTITY FREEZE, THREAT FREEZE, BREAK FREEZE, POWER SHIFT. Genre
  presets and a pacing checklist.
- **Video Prompt Formula**: an engine-specific 9:16 prompt builder —
  subgenre preset, target engine, character archetype and age,
  environment preset, a portrait-lens crop, shot action, style spec.
- **Mobile EQ & Audio**: mastering for phone speakers — high-pass
  filter, dialogue boosts, target loudness, cliffhanger chord picker.

The timing discipline and the portrait-lens / mobile-EQ techniques carry
over to any vertical project. The genre presets and forced cliffhangers
do not suit devotional or explainer content; stay on the main pipeline
for that.

## 21. What was checked, and what is still open

### Walked on screen, 2026-11-17 (read-only)

Two projects were used: "Shiva the Destroyer" (pushed by MCP, no script,
nothing rendered) and "Sprocket & the Lantern Grove" (completed, 29/29
filmed) for the screens that need a script or footage.

- Script: toolbar, Import menu, Story Bible panel, Director Persona
  list, Persona Stacks (camera, lens, lighting lists).
- Project panel: the 13 Format options.
- World: Universe, Map, Factions, Places, Lore, Look.
- Concept: Characters (Base Ref incl. inline Character Sheet and the
  full Open-sheet dialog, Angles, Outfits, Ages), Environments (Base
  Ref, Angles, Time of Day), Props (Base Ref, State), Branding (Base
  Ref, Variations), the Style references dialog.
- Storyboard: header, Camera/lens/context row, the full shot editor,
  Speaker Type options, the Director tool, the Scene Wall entry screen.
- Filming: header and the whole shot panel, including the Camera
  Movement Preset list.
- Review, Marketing.
- Sidebar: Moodboard, Research (Internal Research, Knowledge Graph),
  Microdrama, Scene Map, Set Design, Sound (Voice, Music, SFX, Stems),
  Avatar, Timeline (empty and with clips, Inspector, transitions).

The app was walked twice end to end. The second pass confirmed the
first and reversed one of its notes (the Look library, below).

### Not opened

- Scene Wall after activation (reels, scene cards, `sceneCode`,
  `vfxLabel`) — activating changes the project.
- The lower part of the Filming shot panel on a rendered shot.
- Outfit rows, a region's and a faction's detail panels (none exist in
  the projects viewed).
- Library, Nodes, Design, Images, Video, Photo, Upscale, Composite,
  Trim, Color, Analysis, AI Assistant, Requests, Export, Settings —
  not bible data.

Statements about those are carried over from the source docs.

### Corrections made to the source docs

1. `factionsSummary` is on the Factions tab ("Balance of power"), not
   Universe.
2. Style references, weight and model flags open from the **+ Style**
   button; there is no "Concept → Style" tab. Up to five references.
3. `baseReferenceMode` (Base wardrobe: Auto / Neutral / Outfit) was
   missing from the templates.
4. Age presets include **Middle-aged · 55**.
5. `propStatePrompt` lives on Props → State; branding fields on
   Branding → Variations.
6. Voice fields are in the Storyboard shot editor, not the Filming
   panel; Speaker Type has an **Unset** option.
7. The Camera Movement Preset list is now recorded (16 options).
   `slow-push-in` from the old example does not exist.
8. The Director button opens AI Director Mode, not a Creative DNA
   panel.
9. Scene Wall has to be activated per project.
10. `shotLabel` is not fixed to `S01-01`; the app's own shots use `1.1`.
11. The Import menu has a fourth entry, PDF → Moodboard.
12. Undocumented shot controls added: Continuity Context, Angle Edit,
    OpenPose Composition, Frame Guides, Attach existing clip, Gemini
    Context Memory.
13. `productionFormat`: `vertical-short` is not an option; removed.
14. The sidebar has EDIT, REVIEW and DELIVER groups the docs did not
    list.
15. Each character has a full sheet (card menu → Open sheet) with BIO,
    LOOK, WARDROBE, ANGLES, VERSIONS tabs. That is where speech style,
    gestures, do/don't rules and consistency locks are edited.
16. Research sources are added on the Knowledge Graph tab.
17. Transitions are picked from Effects → Video transitions and attach
    to the end of the selected clip.

The Look library holds 50 styles and includes every name the source
docs listed; nothing to correct there.

### Settled from a saved project file

Read from the Shiva project's `AppProject/project.json` (2026-11-17):

- `productionFormat` is stored as the lowercase id (`short` for Short
  film); `directorPersona` as `none`.
- `containerType` and `baseReferenceMode` are stored lowercase
  (`sanctuary`, `auto`).
- References get an app id of the form `ref-agent-<timestamp>-<hex>`.
  Shots in that project name their `environment`, `characters[]`,
  `products[]` by the reference's **name**, and `voiceCharacterName` as the character's name, and
  the app resolves them. Your own `ENV-` / `CH-` / `PROP-` codes are a
  bookkeeping convention, not something the app stores as the id.
- Shots carry no reference to a "none" value: use an empty list, never
  the string `NONE`.
- A reel also stores `index` and `color`; Scene Wall scene codes look
  like `SC001`, with a project `vfxPrefix` (`SCN`).
- Character angle presets are stored as `anglePresetIds`
  (`left`, `right`, `back`, `face-closeup`).
- `cameraMovementPreset` accepted the strings `static-hold`,
  `slow-push-in`, `slow-pull-out` from MCP, none of which is a dropdown
  option — the tool does not validate this field.
- Preset ids read on 2026-11-18 (build 3.2.0) by choosing each preset
  in a scratch project and reading the saved file: all 16 camera
  movements, all 9 cameras and all 11 lenses. They are in
  `PRESET_IDS.md`. Movement ids are the label in lower case with
  hyphens, except No Movement, which is `none`. Camera and lens ids
  follow no single pattern (`film-35mm`, `anamorphic-40`, `probe-24`).

### Still needs the source code

The repo (`sanskritieternal/ai-video-production-editor`) was not
readable from this session. Check in `src/types.ts`,
`src/data/worldbuildingTypes.ts`, `src/services/projectAgentTools.ts`:

1. ~~`productionFormat` ids~~ — resolved: the format ids are in
   the app's checker and match the field reference.
2. **Stored casing** of region `kind` (no region exists to check).
3. ~~Preset ids for `lightingPresetId` and `shotTypePresetId`~~ — resolved:
   in `PRESET_IDS.md`. `lookStyleIds` is still open: only labels are known,
   so the projects leave it empty.
4. **Where the Creative DNA panel is**, if it has a UI at all.
5. **Where these surface in the UI**, if anywhere: `shotTypePresetId`,
   `lightingPresetId`, `visualTriggers`, free-text `cameraAngle`,
   character `tags`.
6. **`characters[]` meaning** — full cast or in-frame subset.
7. **`creativeDNASceneOverrides[]`** — whether any MCP tool sets it.
8. **Continuity Context** and **Frame Guides** — their schema names and
   whether `project_upsert_shots` reaches them.

### Settled from the app's source, 2026-12-03 (GEN-043)

The optional package parts added in GEN-043 (§3 to §11) were written from
the app's own package documents (`docs/BIBLE_TEMPLATE.md`,
`docs/SCENE_TEMPLATE.md`) and code (`src/scriptgen/bible.ts`,
`shots.ts`, `bibleFields.ts`, `checker/core.ts`,
`src/services/projectPackage.ts`, `characterWardrobe.ts`) at app version
3.2.193. They were **not** walked on screen from this folder. Open from
that reading: the importer's wording of its warnings was copied from the
code, not seen in a live preview; the four extra transitions in §12 and
the persona ids in `PRESET_IDS.md` come from code, not from the editor's
pickers.
