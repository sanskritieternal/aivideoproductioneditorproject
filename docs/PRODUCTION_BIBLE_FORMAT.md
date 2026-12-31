<!-- guide: writers | title: Production Bible format | order: 1 | summary: Every field the importer reads, section by section, with what each one does in the app. -->

# Production Bible — Full Reference

`SCRIPT_FORMAT_RULES.md` covers only the script text layer (sluglines,
scene boundaries). This doc covers *everything else* this app can hold for
a project: universe/world, factions, map, lore, characters, environments,
props, branding/look, camera & director style, storyboard, filming
(motion/camera prompts), and voice — so you can take a full "production
bible" from your own generator and know exactly where each piece of it
belongs in this app.

Everything below is a real field in the codebase (`src/types.ts`,
`src/data/worldbuildingTypes.ts`), not a proposal — this documents what
already works today, confirmed live in a running project via the app's
own UI, not just by reading source. Three gaps found in an earlier pass
have since been closed; one narrower gap (a general planned duration
before the shot is on the Timeline) is still open. §14 has both, and §15
lists what each MCP tool covers.

⚠️ There is also a **second, separate pipeline** — Microdrama Studio —
with its own structure and vocabulary. It's not part of the §1–§13
mapping below because it's a different content format. See §18 before
assuming your content should go through the main 7-step pipeline.

## 1. Universe / World (`storyBible.worldbuilding`)

Lives in the Worldbuilding panel. One object per project:

```
universeName, genre, tone, era, coreConflict, magicSystem,
technologyLevel, rules, history, mapLegend, factionsSummary,
lookStyleIds[], lookNotes, subGenre (story blend: heist, slow-burn
mystery), customLooks[] (label, prompt, avoid)
```

- **Lore** → `history`, `rules`, `coreConflict`, `magicSystem`,
  `technologyLevel`, plus the `glossary[]` (term/meaning pairs — your
  lore dictionary: deity names, concepts, in-universe terms).
- **Look** → `lookStyleIds` (links to style presets) + `lookNotes` (free
  text) — this is the project-wide visual DNA, separate from per-shot
  style.

## 2. Map & Factions

Still inside `worldbuilding`:

```
mapRegions: [{ id, name, kind, summary, climate, terrain, x, y, color,
               notes, factionIds[] }]
factions: [{ id, name, archetype, influence, leader, baseRegionId,
             color, agenda, beliefs, allies, rivals, notes }]
```

Confirmed live: the Factions panel also shows a **Visual identity**
field (uniforms, sigils, rituals) — this is the faction's `notes` field
relabeled in the UI, not a separate type field.

`kind` is one of: `continent | kingdom | city | wildlands | landmark |
sea | route`. Regions reference factions by `factionIds`; factions
reference a home region by `baseRegionId`. This is a real map (x/y
coordinates + color) rendered in the Worldbuilding panel, not just text.

## 3. Places / Environments (two layers — don't conflate them)

- **World-level environment** (`worldbuilding.environments[]`): narrative
  description of a place — `containerType` (`region|city|dungeon|
  settlement|frontier|sanctuary`), `linkedRegionId`, `biome`, `mood`,
  `purpose`, `description`, `hazards`, `resources`, `notes`. This is
  *lore* about a place.
- **Production-level environment** (`storyBible.references[]` with
  `type: 'environment'`): the actual visual asset used to generate shots
  — `name`, `description`, `prompt` (image-gen prompt), `imageUrl`,
  `environmentTimeOfDay`, `environmentCoverageZones[]`, plus optional 3D
  world-build fields (`worldProvider`, `worldPanoramaUrl`,
  `blockoutMeshUrl`, etc.) if you generate a navigable 3D set.

Link them by name/id in your notes; the app doesn't auto-link these two
layers today, so if your bible has one "place" that's both lore and a
shootable location, it becomes one entry in each layer.

## 4. Characters (`storyBible.references[]`, `type: 'character'`)

```
name, description, prompt, imageUrl, backstory, characterGoals,
characterArc, personalityNotes, voiceNotes, speechStyle, gestureNotes,
doDontRules, outfits[], baseAge, ageVariants[],
elevenLabsVoiceId, elevenLabsModelId, elevenLabsOutputFormat,
characterPerspective, characterBackground, consistencyLocks[],
relationships, lockStates, recognitionSignature, consistencyNotes, tags[]
```

This is the richest reference type — it covers exactly the
personality/voice/arc fields a deity/character bible usually has.
`elevenLabsVoiceId` is where a named **voice profile** per character
lives (not per-scene — see §9 for the per-scene override).

## 5. Props & Products (`storyBible.references[]`, `type: 'prop' | 'product'`)

```
name, description, prompt, imageUrl, propStatePrompt, leaveOut,
brandingColorNotes, brandingApplicationPrompt
```

`propStatePrompt` covers a prop's condition/state across the story;
`brandingColorNotes` / `brandingApplicationPrompt` cover **branding** —
logo/color/material rules for a product or branded prop.

`leaveOut` (optional) is what a picture of this prop or product must not show, written as things: `chains, a bird`. The app adds it to
the picture prompt as "Do not include: ...". A prop's `prompt` describes the object only (see §16, §5): the picture is built from the
object, the project's look, a plain background and "Only this one object is in the picture".

## 5a. Project basics (Script page, top of Story Bible panel)

Confirmed live in the app, visible on the Script page's right-hand Story
Bible panel — the project identity, separate from everything above:

```
title (Project Title)
logline
directorPersona (dropdown; "Persona import, stacks and custom prompt" —
  import a saved persona, stack several, or write a custom director prompt)
selectedStyle (Visual Style box + "Presets" picker)
categorizedMoodboard / moodboard (separate "Moodboard" panel — style
  references for preproduction, distinct from §1's lookStyleIds and
  §6's styleReferences: this one is a loose collection panel, not tied
  to the 4-slot World→Look picker)
```

Confirmed live: Moodboard is a full canvas-per-department system, not
one flat collection. It has a dedicated board per category —
**Color Palette, Lighting, Composition, Environment, Set Design,
Architecture, Character Design, Costume, Hair & Makeup, Sound Design,
Music, VFX, Editing, World Building, Uncategorized** — each an
infinite canvas (images, sticky notes, text, connector arrows). If your
generator's "Storyboard Notes" cite visual references by department
(e.g. a hair/makeup reference vs. a lighting reference), this is where
each one belongs, filed under its own board rather than dumped
together.

## 6. Project-wide branding/look (`storyBible` top level)

```
selectedStyle, styleReferences[] (moodboard/upload/library images used
  as Midjourney --sref style anchors), styleWeight, midjourneyParams,
productionFormat (aspect ratio + look + casting template)
```

This is separate from `worldbuilding.lookNotes` — this is the literal
image-generation style lock (reference images + weight + model params),
not narrative description of the look.

## 7. Director / camera style (`storyBible` top level — Creative DNA)

```
directorPersona, directorPersonaPrompt, directorPersonas[] (named presets),
directorPersonaPresets[] (bundles a persona with a camera/lens/lighting preset)
creativeDNA: {
  directorMode: intimate|prestige|kinetic|dreamlike|documentary|comic|product_hero
  emotionalVector: restrained|tender|charged|anxious|triumphant
  pacingMode: slow_burn|measured|urgent|hyper_cut
  characterEnergy: stoic|playful|authoritative|chaotic|vulnerable|magnetic
  cameraBehavior: locked|gliding|handheld|aggressive
  editRhythm: invisible|motivated|music_led|trailer
  lightingIntent: natural|contrast|golden|neon|studio
  notes?
}
creativeDNASceneOverrides[]  // override the profile for one scene
```

This is the project's default "filmmaking voice." Your per-scene
**Camera Direction** and **Color Grade/Mood** fields map onto
`creativeDNASceneOverrides` (per scene) or `ShotPrompt`-level
`creativeDNAOverride` (per shot, see §9) when a scene needs to deviate
from the project default.

## 8. Script (plain text) — see `SCRIPT_FORMAT_RULES.md`

Unchanged. `storyBible.script` is plain text parsed into scenes by
slugline. This is still the backbone that scenes/shots number against.

### In practice: one dense `description`, not many small fields

Confirmed live on a real production project: a shot's `description`
field in practice is written as one dense block covering location,
scene time budget, visual action, audio/dialogue cues, target
format, render status, continuity/consistency rules, and even
historical-source links — not split across many separate UI inputs.
Example (real shot from a running project):

```
001 / S01-01 | 00:00-00:08 | Edit 8s / VEO request 8s | EWS
SCENE 01 — THE LAND REMEMBERS
Location: Aravalli hills at dawn
Scene budget: 90 seconds
ACTION: Slow aerial across layered Aravalli ridges in pale dawn haze.
AUDIO: Wind and birds; no speech.
Target: 16:9 | 1080p. Final film target: 1500 seconds / 25:00.
STATUS: Planned/unrendered. ...continuity rules... Historical sources: ...
```

So when mapping your generator's fields into `description`, writing
one structured multi-line block (like the example above) is the
established pattern here — not a workaround.

## 9. Storyboard shots (`storyBible` shots, type `ShotPrompt`)

One object per shot — this is where most of your per-scene metadata
actually belongs:

```
shot, sceneNumber, sceneShotNumber, shotLabel, sceneSlugline,
prompt (image-gen prompt), description, characters[], environment,
products[], shotTypePresetId, lightingPresetId, cameraAngle,
imageUrl, videoUrl,
voiceoverText, voiceCharacterId, voiceChangerEnabled, voiceoverUrl,
textCardMode ('app' | 'model'), musicCue, sfxCue, plannedTransition,
leaveOut, creativeDNAOverride (per-shot override of §7's profile),
compositionPresetId, weatherPresetId, focalLengthMm, apertureStop,
focusDistanceM, eyelinePresetId, screenSideId, filmLookOverride,
audioPolicy (UI only; the shot tool ignores it)
```

In a script package the voice line is `voiceCharacterName` (the character's
name); the import turns it into `voiceCharacterId`. The composition, weather,
eyeline and screen-side ids are the words of `project_cinematic_vocabulary`
(for example `rule_of_thirds`, `fog`, `off_left`, `left`).

Mapping from your generator's fields:
- **Visual Description** → `description`
- **Storyboard Notes** → `description` / `analysisNotes[]`
- **On-Screen Character IDs** → `characters[]`
- **Location ID** → `environment`
- **Voiceover (Hindi)** → `voiceoverText`
- **Speaker ID / Voice Profile** → `voiceCharacterId` (links to a
  character reference's `elevenLabsVoiceId`)
- **Color Grade/Mood** → `creativeDNAOverride.lightingIntent` /
  `.notes`, or free text in `description`

## 10. Filming — motion & camera movement (`ShotPrompt`, filming fields)

```
motionPrompt, motionPromptIsGenerating, motionReferenceUrl,
cameraMovementPreset, motionControlMode (std|pro),
motionControlOrientation, motionControlKeepSound,
cameraPresetId, lensPresetId, cameraYaw, cameraPitch,
directorPersonaOverride, outfitSelections{}
```

Mapping:
- **Camera Direction** → `cameraMovementPreset` (if it matches a preset)
  else free text in `motionPrompt`
- **Transition to Next Scene** → `clip.transitionOut.type`, once the
  shot is placed on the Timeline (see §12) — before that, there's no
  slot at the Storyboard/Filming stage; carry it as a plan note in
  shot `description` until placed

## 11. Chapters / batches (`SceneWallReel`, Scene Wall)

```
SceneWallReel: { id, name, index, sceneRange: { start, end }, color }
SceneWallSceneCard: { id, sceneNumber, sceneCode, reelId, order, slugline,
                       vfxLabel, shotCards[], linkedShotNumbers[],
                       linkedReferenceIds[] }
```

A **reel** is the closest existing match for your **Chapter** /
**Batch Number** concept — it groups a contiguous scene range under one
label (e.g. "Batch 01, Scenes 1–25"). `sceneCode` gives each scene a
short code (your "Scene N of Batch M" numbering can live here). This is
separate from `storyBible.projectGroup`/`projectSubgroup`, which are
whole-project categories, not per-batch groupings.

## 12. Editing / Timeline layer (after a shot becomes a clip)

Once a generated shot is placed on the Timeline it becomes a
`TimelineClip` (`src/types.ts`), which is where **Duration**,
**Start/End Time**, and **Transition to Next Scene** actually live as
real, structured data — not at the Storyboard/`ShotPrompt` stage
(§9–10), which only implies duration via the generated clip length:

```
TimelineClip: { start, end, duration, sourceIn, sourceOut, speed, volume,
        transitionOut: { type: TransitionType, duration },
        effects[], fxStack, textConfig, subtitleSegment, kenBurns,
        chromaKey, blendMode }

TransitionType: CROSS_FADE | FADE_TO_BLACK | FADE_TO_WHITE | DIP_TO_WHITE
  | ZOOM_IN | SWIPE_LEFT | GLITCH_CUT | WHIP_PAN | WHIP_PAN_LEFT
  | WHIP_PAN_RIGHT | PUSH_UP | PUSH_DOWN | LIGHTNING_FLASH | FILM_BURN
```

So: **Transition to Next Scene** → `TimelineClip.transitionOut.type`
(pick the closest `TransitionType`, or leave free text for the editor
to apply manually). **Duration / Start / End Time** →
`TimelineClip.start/end/duration`
once the shot is on the timeline — if you need these values *before*
that (at script-generation time, as a target/plan), there's still no
slot for a planned duration at the Storyboard stage; carry it in
`description`/`analysisNotes[]` until it's placed.

## 12a. Scene Map — floor plan, blocking, camera plan (`SceneMapState`)

Found live under the **Scene Map** tool (separate from the 7-step
pipeline, in the left CREATE sidebar) — a 2D floor-plan editor, not to
be confused with Worldbuilding's geographic Map (§2):

- Drag in set elements (wall, door, window, table, chair, sofa, bed,
  desk, counter, shelf, cabinet, screen, floor lamp, plant, …) to build
  a scene's floor plan.
- Place **Character** and **Camera** tools directly on the floor plan.
- A **Blocking-Timeline** lets you key character and camera positions
  over the scene's duration (drag, Save Position = keyframe).
- The same set auto-generates a **Shot List**, and a **3D blockout**
  toggle promotes the flat plan into a rough 3D blockout.
- Per-scene settings: Duration (seconds), aspect ratio.

This is where "Camera Direction" as blocking/staging (not just a
motion-prompt string) actually gets planned — it's the step before
Storyboard, not a duplicate of it.

## 12b. Set Design — full 3D previsualization

A separate **Set Design** tool: a full 3D scene editor (Layout /
Camera / Lighting / Assets tabs, object outliner, camera + light
objects) for building and lighting an actual 3D previs of a set before
generating shots. This is the deepest layer for "look" — real 3D
camera placement and lighting rigs, not just a text prompt. Optional;
most projects skip straight from Concept environments to Storyboard.

## 12c. Sound — voice, music, SFX, mix (separate from Filming)

A dedicated **Sound** tool (Fairlight/Pro Tools-style) with its own
timeline, separate from the per-shot `voiceoverText` in Storyboard:

```
Tabs: Voice | Music | SFX | Stems
Voice: provider (ElevenLabs), "what should the voice say" text,
  voice settings
Music: model (e.g. Google Lyria 2), a single free-text prompt —
  literally "Style, Tempo, Mood, Instruments" — plus Duration (s).
  This IS where "Background Music Mood" lives, confirmed live — but
  as a one-shot generation prompt, not a structured per-scene field.
SFX / Stems: effects and stem export
Tracks: Dialogue, Music, Effects, Ambience (volume faders per track)
Mix check: loudness (LUFS), stem assignment, duck-music-under-dialog
Output: normalize, include stems, mixdown to WAV
```

## 12d. Avatar — presenter/narrator generation

A separate **Avatar** tool (Characters and presenters): pick or
upload an avatar image, a model (e.g. OmniHuman avatar+audio), type or
upload voiceover audio, generate a talking presenter clip. This is the
right place for an on-camera narrator/host figure, distinct from a
`character` reference's `elevenLabsVoiceId` (which only drives
voice, not an on-screen talking figure).

## 12e. Review phase — QA only, not bible input

Confirmed live: the **Review** page (step 6 of 7) is pure analysis —
Gemini Continuity Review (compares rendered shots against start
frames/prior shots/concept anchors/moodboard), AI Producer analysis
(continuity, pacing, visual consistency, shot-by-shot feedback), and
export to XML for Premiere/Resolve or to Timeline. It reads and
critiques what's already in the bible/storyboard; it has no fields of
its own to fill in. Don't look here for missing bible data — it's a
consumer of everything built in §1–12d, not a source.

## 12f. Research & sourcing (`storyBible.researchReports` / `researchSources`)

Confirmed live under a separate **Research** tool — this is exactly
where your "Storyboard Notes with sourcing" field belongs:

```
Internal Research: topic/brand/theme, mode (e.g. Creative/Film),
  web/news/images toggles, sources-per-kind — runs a search and builds
  a dossier (→ ProjectResearchReport)
ResearchSourceLink: { url, title, tags[] } — added manually or found
  automatically; feeds a Knowledge Graph (reports, found sources, your
  sources, topics, as linked nodes)
NotebookLM MCP: a separate integration tab (not covered here)
```

If your bible cites sources (e.g. `"Historical sources: https://
www.tourism.rajasthan.gov.in/..."` as seen in a real shot description),
those links belong as `ResearchSourceLink` entries, not buried in
`description` — `description` can still reference them by title.

## 13. Marketing / extra deliverables (`storyBible.extraAssets`)

```
ExtraAsset: { id, category: poster|thumbnail|social_media|promo|custom,
              name, description, imageUrl, linkedConceptIds[],
              linkedShotNumbers[], linkedScriptExcerpt, aspectRatio }
```

If your bible includes poster art, thumbnails, or social/promo images,
they belong here — linked back to reference IDs and shot numbers.
Confirmed live: the **Marketing** page (step 7 of 7) has exactly these
five tabs — Movie Poster, Thumbnail, Social Media, Promo Material,
Custom — a 1:1 match with `ExtraAssetCategory`.

Script package only, no MCP tool (fill them in the editor):
- `publishDetails` (`PublishDetails`): title options, the chosen title and
  why, description, tags, thumbnail text and prompt, and the shot the
  thumbnail is based on. The generator writes them to
  `Extras/YouTube_Metadata.md`.
- `extraDocuments[]` (`ExtraDocument`): other written extras, such as an
  Instagram caption, each with an `id`, `name` and `fileName` in `Extras/`.
  A later import of the same file replaces it.

## 14. Fields that were gaps — now closed

These three had no dedicated slot as of the earlier audit. They've now
been added as real fields on `ShotPrompt` (`src/types.ts`), exposed
through `project_upsert_shots`/`project_list_shots` (the
`ai-video-studio` MCP tools), and given UI controls in the Storyboard
and Filming shot editors:

- **Speaker Type** (narrator vs. character) → `ShotPrompt.speakerType`
  (`'narrator' | 'character'`). UI: a dropdown next to Voice Character
  in the Filming panel.
- **Key Message** (the scene's pedagogical/thematic point) →
  `ShotPrompt.keyMessage` (free text). UI: a field in the Storyboard
  "Action Description" editor, clearly marked as a planning note never
  rendered into a generation prompt.
- **Planned voiceover duration** (before the shot is on the Timeline)
  → `ShotPrompt.voiceoverDurationSeconds` (number). UI: a field next to
  Speaker Type in the Filming panel. Once the shot is placed on the
  Timeline, `TimelineClip.duration` (§12) becomes the authoritative
  value — this field is only for the planning stage before that.

The one remaining gap from the earlier list — **planned duration at
script-generation time** in general (not specific to voiceover) —
still has no field at the Storyboard stage; only the voiceover-specific
case above was added, since that's what your generator's field set
actually needed. A general planned-duration field is still a candidate
for a future extension if it turns out to matter beyond voiceover.

## 15. How to actually get data in — and the real MCP coverage map

Two paths:

1. **Manual** — through the app's own UI, phase by phase (§1–§13).
2. **Programmatic, while the app is open** — the `ai-video-studio` MCP
   server. An earlier pass found this coverage was much narrower than
   the full schema; those gaps have since been closed by extending the
   existing tools and adding 5 new ones (`project_update_creative_dna`,
   `project_upsert_research_sources`/`project_list_research_sources`,
   `project_upsert_extra_assets`/`project_list_extra_assets`,
   `project_upsert_reels`/`project_list_reels`). The table below is
   exhaustive — verified directly against
   `src/services/projectAgentTools.ts`, not inferred. The remaining "UI
   only" items are intentionally excluded (see "Deliberately not
   scripted" below), not overlooked.

### `project_update_story` — project basics (§5a)

Covers: `title`, `logline`, `script`, `plotBeats`, `productionGuidelines`,
`selectedStyle`, `targetAudience`, `productionFormat`, `projectType`,
`directorPersona`, `directorPersonaPrompt`, `styleReferences[]`,
`styleWeight`, `midjourneyParams`.

**UI only**: `directorPersonas[]`/`directorPersonaPresets[]` (saved
Persona Stacks are a UI bundling convenience, not raw data — set
`directorPersona`/`directorPersonaPrompt` directly instead), and
`categorizedMoodboard`/`moodboard` (an image pinboard, not structured
data — upload references through the Moodboard tool).

### `project_update_world` — Universe, Map & Factions (§1/§2)

Covers: `universeName`, `genre`, `tone`, `era`, `coreConflict`,
`magicSystem`, `technologyLevel`, `rules`, `history`, `factionsSummary`,
`lookNotes`, `mapLegend`, `lookStyleIds[]`, `mapRegions[]` (`name, kind,
climate, terrain, summary, notes` — position/color are visual-only, set
in the app), `factions[]` (everything, **including** `baseRegionId` —
resolved by matching an existing region's id or name), `environments[]`
(everything, **including** `linkedRegionId` — resolved the same way),
`glossary[]` (`term, meaning`).

This closes what was previously the single biggest gap: the entire
Map/Regions feature is now scriptable, and factions/environments can
link to a region by name without knowing its generated id.

### `project_upsert_reference` — Characters/Environments/Props/Products (§4/§5)

Covers: `id`, `type`, `name`, `description`, `prompt`, `tags[]`,
`consistencyNotes`, `consistencyLocks[]`, `relationships`, `lockStates`, `recognitionSignature`, `baseReferenceMode`,
`perspective`, `background`, `backstory`, `characterGoals`,
`characterArc`, `personalityNotes`, `voiceNotes`, `speechStyle`,
`gestureNotes`, `doDontRules`, `designNotes`, `baseAge`,
`elevenLabsVoiceId`, `elevenLabsModelId`, `elevenLabsOutputFormat`,
`propStatePrompt`, `brandingColorNotes`, `brandingApplicationPrompt`,
`environmentTimeOfDay`, `environmentCoverageZones[]`, `imageUrl`,
`imagePath`.

**UI only**: `ageVariants[]` and the 3D world-gen fields
(`worldProvider`, `worldPanoramaUrl`, `blockoutMeshUrl`, etc.) —
deliberately, since generating these always triggers an image/3D
render, not just a data write (see "Deliberately not scripted").

### `project_upsert_outfits` — Outfits

Covers: `name`, `description`, `prompt` — fully covered.

### `project_upsert_shots` / `project_list_shots` — Storyboard & Filming (§9/§10)

Covers: `shot`, `sceneNumber`, `sceneShotNumber`, `shotLabel`,
`sceneSlugline`, `prompt`, `description`, `characters[]`, `environment`,
`products[]`, `cameraAngle`, `shotTypePresetId`, `lightingPresetId`,
`cameraPresetId`, `lensPresetId`, `cameraYaw`, `cameraPitch`,
`motionPrompt`, `cameraMovementPreset`, `voiceoverText`,
`voiceCharacterId`, `voiceChangerEnabled`, `speakerType`,
`voiceoverDurationSeconds`, `keyMessage`, `directorPersonaOverride`,
`leaveOut`, `filmLookOverride`, `compositionPresetId`, `weatherPresetId`,
`focalLengthMm`, `apertureStop`, `focusDistanceM`, `eyelinePresetId`,
`screenSideId`, `creativeDNAOverride` (merged, not replaced), `analysisNotes[]`
(**appended**, not replaced — so an agent's notes never erase the
AI-generated continuity notes already in that array), `visualTriggers[]`,
`imageUrl`/`imagePath`, `videoUrl`/`videoPath`, `resetContinuity`.

This closes what was previously the second-biggest gap: voiceover,
every camera-movement/lens/preset field, and the per-shot Director DNA
override are now all scriptable.

**UI only**: `motionControlMode`/`Orientation`/`KeepSound` (advanced
Kling-specific motion-control settings) and `audioPolicy` (what sound the
shot may have; the shot tool accepts the call and ignores the field,
checked 2026-12-06). `outfitSelections` is settable by id as
`{ characterId: outfitId }`, and the import turns the names of a script
package into those ids.

### `project_update_creative_dna` — Director DNA (§7)

New tool. Covers: `directorMode`, `emotionalVector`, `pacingMode`,
`characterEnergy`, `cameraBehavior`, `editRhythm`, `lightingIntent`,
`notes` — the project-wide default every shot inherits unless
overridden via `project_upsert_shots.creativeDNAOverride`.

### `project_upsert_research_sources` / `project_list_research_sources` — Research & sourcing (§12f)

New tool. Covers: `url`, `title`, `tags[]`, matched by `url`. Does not
run Internal Research searches (still UI only) — just lets an agent
record known citations directly.

### `project_upsert_extra_assets` / `project_list_extra_assets` — Marketing (§13)

New tool. Covers the metadata: `category`, `name`, `linkedConceptIds[]`,
`linkedShotNumbers[]`, `linkedScriptExcerpt`, `aspectRatio`, matched by
category + name. Does **not** generate the poster/thumbnail image
itself — that still goes through the Marketing phase UI, same as
`project_upsert_reference` doesn't render a character's portrait on its
own.

### `project_list_presets` — the preset ids

New tool. Returns the id and display name of every camera, lens,
camera-movement, shot-type and lighting preset (the tables in §16), so a generator can write ids without opening the app.

### `project_import_package` — import the written files in one call

New tool. Reads a package of written files (Brief, Research, Production
Bible, Script, Shots) in the format of this document and merges it into
the open project, instead of filling each section through its own tool.

- Give it `folderPath` (reads the `.md`, `.markdown`, `.txt` and
  `.fountain` files directly in that folder), `paths` (individual
  files), or `files` (`name` + `text` inline, for agents that cannot
  hand the editor a path). The file name decides what a file is read as.
- Without `apply` it only previews: which file was read as what, counts
  of what would be created or updated, and warnings. Nothing changes.
  Call it again with `apply: true` to write.
- Existing references are matched by name and shots by number, so
  generated images survive a re-import. `replaceShots: true` drops the
  shots the package does not list; the shots it does list are merged as
  in any re-import, so they keep their pictures and clips. Chapters in
  the package update by name on a re-import and are not added again.
- A file named `6_Push_Report.md` (the generator's own report of its
  checks) is left out of an import without a warning. Any other file
  that is not a brief, research, bible, script or shots file is
  reported in `warnings` as skipped.
- Parsing is exact, not AI: anything it cannot place is reported in
  `warnings`, never guessed.

### `project_upsert_reels` / `project_list_reels` — Chapters/Batches (§11)

New tool. Covers: `name`, `sceneStart`/`sceneEnd` (written as
`SceneWallReel.sceneRange`), matched by name. Does not touch individual
`SceneWallSceneCard`s (per-scene `sceneCode`/`vfxLabel`) — those are
still assigned to a reel through the Scene Wall UI.

### Deliberately not scripted

A few things stay UI-only on purpose, not because they were missed:

- **Timeline/`TimelineClip`** (§12) — tied to actual rendered/edited
  media; there's nothing meaningful to script before footage exists.
- **`ageVariants[]` and 3D world-gen fields** — generating these always
  triggers a render, not a plain data write; scripting them belongs
  with the existing `project_generate_*` tools' pattern, not a plain
  upsert.
- **Moodboard canvas, Persona Stacks,
  `motionControlMode`/`Orientation`/`KeepSound`** — niche UI
  conveniences or advanced per-provider settings, not core bible data.

### What this means in practice

The MCP-reachable surface now covers nearly everything a generator like
yours would actually produce: project basics (including director
persona and style), the full Universe/Map/Factions/Environments/
Glossary, the bulk of a character's depth, outfits, the full storyboard
and filming field set (including voiceover and camera movement),
project-wide Director DNA, research citations, marketing metadata, and
chapters/batches. What remains UI-only is either a UI-only convenience
(Moodboard, Persona Stacks) or something that inherently requires
triggering a render (age variants, 3D world-gen, Timeline editing).

This doc is the field-by-field target. Once you share your actual bible
files, the next step is a concrete mapping table from your exact field
names to these, plus a decision on whether to automate the push via the
MCP tools or build a one-time import script.

## 16. Field formatting guidelines

Every field in this doc is free text in the app — nothing is enforced
except sluglines (`SCRIPT_FORMAT_RULES.md`). These are *conventions*,
not validation rules, drawn from how fields are actually written in a
real running project plus the app's own field placeholders. This
section goes field-by-field through every section above — §1–§13 plus
§5a and the lettered §12 sub-sections (§12, §12a, §12c, §12f) — so your
generator's output is fully specified, the same way a slugline is, not
just the handful of flagship fields.

### §5a — Project basics

- **title** — 3–10 words. First word and proper nouns capitalized; no
  ALL CAPS. Colon or em dash separates a subtitle, not a hyphen.
  `✅ "Maharana Pratap: Unbowed — Pipeline QA"` `❌ "MAHARANA PRATAP UNBOWED"`
- **logline** — 1–2 sentences, present tense, names the protagonist/
  force and the central tension directly. No "In a world where..."
  `✅ "As winter's grip loosens, Surya Dev begins his journey north —
  and across India, families fly kites to greet the returning light."`
- **directorPersona** — either `None` (style carried by `selectedStyle`
  + `lookNotes` instead) or the exact label of a saved/imported persona
  — never free text here, it's a selection.
- **selectedStyle** — 1 short sentence to 1 short paragraph, semicolon-
  separated clauses: medium/era, aspect+resolution, performance style,
  palette, lighting. `✅ "English historical epic; photorealistic 16:9
  cinema; 1080p; restrained performances; warm sandstone, indigo and
  forest green; natural light; sixteenth-century Mewar; no modern..."`
- **moodboard entries** — label is optional 2–4 words identifying the
  reference's purpose (`"Costume reference"`, not left blank).

### §1 — Universe

- **universeName** — 2–6 words, Title Case, em dash for a subtitle.
  `✅ "Sanatan Cosmos — The Solar Cycle"`
- **genre** — 2–5 words, matching the app's chip style; free text
  beyond presets is fine. `✅ "Historical drama"` `❌ "kind of an epic I guess"`
- **tone** — 2–6 comma-separated adjectives, no sentences.
  `✅ "Epic, restrained, humane, resilient"`
- **era** — a period name plus a concrete date/century range in
  parentheses or after a comma. `✅ "Sixteenth-century Mewar, 1572–1590s"`
- **technologyLevel** — 1 short noun phrase naming the tech tier, may
  list 2–3 representative items. `✅ "Pre-industrial: horses, bows,
  steel weapons, stone"`
- **coreConflict** — one paragraph, 2–4 sentences, states the opposing
  forces and the stakes; no scene-level detail or dialogue.
- **magicSystem** — 1 short paragraph: costs, limits, taboos, in that
  order. For non-magic projects, state the governing non-magical
  principle instead (e.g. cosmic/ritual order) — don't leave blank if
  something plays that role; omit entirely only if nothing does.
- **rules** — bullet-style sentences or a short paragraph on social
  rules, taboos, travel limits — concrete and checkable, not vibes.
- **history** — 1–2 paragraphs: key wars, cataclysms, dynasties/eras in
  chronological order. No character-level backstory here (that's §4).
- **mapLegend** — 1 short paragraph: how travel/connectivity on the
  map works, plus any disclaimers (schematic vs. geographic accuracy).
- **factionsSummary** — 1 sentence per faction max, or omit if only one
  faction (the faction's own fields in §2 already carry the detail).
- **lookStyleIds** — selection only (pick from the 4-slot style-
  reference grid), not free text.
- **lookNotes** — same clause style as `selectedStyle` above: palette,
  light quality, period/material details, explicit exclusions.
- **glossary term** — `term`: 1–3 words, Capitalized, no definite
  article (`"Maharana"`, not `"The Maharana"`). `meaning`: one sentence,
  ≤25 words, states what it is and why it matters in-world.

### §2 — Map & Factions

- **region name** — 1–3 words, proper noun. `✅ "Mewar"`
- **region kind** — must be one of the fixed enum values: `continent |
  kingdom | city | wildlands | landmark | sea | route`.
- **region climate / terrain** — short noun phrases, not sentences.
  `✅ "Semi-arid; seasonal water"` `❌ "The region has a semi-arid
  climate with seasonal water."`
- **region "why it matters"** — 1 sentence on narrative stakes, not
  physical description (that's terrain).
- **region "controlled by"** — must reference an existing faction name
  exactly, or `Contested` / `Unclaimed` if none.
- **faction name** — 2–4 words, usually `[Adjective/Place] + [Noun]`.
  `✅ "Mewar resistance"` `❌ "The People Who Resist Mewar's Enemies"`
- **faction archetype / influence** — short noun phrases, 3–8 words
  each.
- **faction leader** — a name only, matching a character reference's
  name exactly if that character exists.
- **faction base region** — must reference an existing region name
  exactly, or `None` if the faction has no fixed home region.
- **faction agenda** — 1 sentence, present tense, states what they want
  *right now* (not their whole history).
- **faction beliefs / allies / rivals** — comma-separated short phrases
  or one short sentence each; name other factions/groups by their
  exact `name`, not a paraphrase.
- **faction visual identity** (stored as `notes`) — comma-separated:
  colors, materials, no invented modern insignia unless the project
  calls for it. `✅ "Saffron, indigo, practical mail; no invented
  modern insignia."`

### §3 — Places / Environments

- **worldbuilding.environments.name** — 2–5 words, specific not
  generic. `✅ "Gogunda stone hall"` `❌ "A palace"`
- **containerType** — one of the fixed enum: `region | city | dungeon |
  settlement | frontier | sanctuary`.
- **biome / mood / purpose ("used for")** — short noun phrases, 2–6
  words each, not sentences. `✅ mood: "Austere, intimate, ceremonial"`
- **"what it feels like" (description)** — 1 sentence, sensory, present
  tense. `✅ "Daylight enters open doors; quiet footfalls, cloth and stone."`
- **hazards / resources** — comma-separated short items, or `"None"` /
  a one-line qualifier (`"Political uncertainty; no fantasy hazards"`)
  rather than leaving blank.
- **set design notes** — comma-separated continuity constraints: period,
  materials to preserve, lighting direction, entrances.
- **reference environment name/description/prompt** — same rules as
  §9's `prompt` field below (clause list, not sentences).
- **environmentTimeOfDay** — one of: `auto | day | night | sunset |
  sunrise`.

### §4 — Characters

- **name** — the name as spoken/known in-story; no repeated honorific
  if role already implies it.
- **description** — one sentence: role + age + 1–2 defining physical
  traits. `✅ "Central character: weathered Rajput ruler in his
  thirties, medium-brown skin, strong brows, dark eyes, swept moustache."`
- **backstory** — 1–2 sentences on who they are/were and why the story
  dramatizes them; flag invented vs. historical if relevant.
- **characterGoals** — 1 sentence, present tense, concrete and
  actionable, not a theme. `✅ "Protect people and preserve Mewar
  autonomy without making civilians bear avoidable harm."`
- **characterArc** — 1 sentence, `from X to Y` shape.
  `✅ "Moves from the burden of kingship through loss toward practical
  reconstruction."`
- **personalityNotes** — 2–5 comma-separated traits, no sentences.
  `✅ "Restrained, responsible, compassionate under pressure."`
- **voiceNotes** — register + accent/cadence + 1 pronunciation note if
  relevant. `✅ "Natural adult male English voice; measured cadence;
  respectful pronunciation of Mewar names."`
- **speechStyle** — 2–4 comma-separated descriptors (pace, formality,
  language). `✅ "Warm, storytelling, gentle pacing, Hindi."`
- **gestureNotes / doDontRules** — short imperative bullets or a single
  comma-separated line; `doDontRules` always phrased as do/don't pairs.
- **designNotes / consistencyNotes** — comma-separated: costume colors,
  materials, what must stay identical across shots.
  `✅ "Muted saffron turban, indigo cloth, practical steel and mail.
  Maintain face and silhouette."`
- **outfits[].name** — 2–5 words naming the outfit, not a description
  (`"Pratap's Practical Rajput Armor"`); the prompt field carries detail.
- **baseAge / ageVariants** — integers only; one base age, variants as
  age labels matching the app's own presets (Child, Teen, Young adult,
  Adult, Senior) unless a custom age is needed.
- **elevenLabsVoiceId / ModelId / OutputFormat** — exact IDs from the
  provider, never invented placeholders — leave blank until fetched via
  "Fetch Voices" rather than guessing a string.
- **characterPerspective / characterBackground** — selection from the
  fixed enum values only (§4 code block), not free text.
- **tags[]** — short lowercase keywords, no spaces (`protagonist`,
  `deity`, `narrator`), for filtering, not description.

### §5 — Props & Products

- **name** — 2–5 words, specific. `✅ "Chetak's bridle"` `❌ "A horse thing"`
- **description / prompt** — same clause-list style as §9's prompt.
- **propStatePrompt** — comma-separated condition descriptors: age/
  wear, color, position/action. `✅ "New, vibrant kite, red and yellow
  paper, taut string, mid-flight against blue sky."`
- **brandingColorNotes** — exact color names/hexes + where they apply.
- **brandingApplicationPrompt** — clause list, same style as any other
  image prompt, describing how the brand mark sits on the object.
- **prompt** (a prop or product) — the object only, 12 to 30 words: what
  it is, material, colour, size or shape, and one or two details that
  identify it. `✅ "small bright brass handbell, wooden handle, slightly
  worn"`. Leave out the project's style line (the app adds the look),
  words about people ("family", "held", "worn by"), places and scenes
  ("in the tower"), words about text ("title", "reads", "logo"), "no ..."
  rules and what happens to the object in the story. An app test drew
  families, birds and made-up titles around a bell, a nest and a handbell
  when the prompt ended with the style line or named a place.
- **leaveOut** — optional. Things, not rules: `chains, a bird`, never
  `no chains`.

### §6 — Project-wide branding/look

- **styleWeight** — integer 0–1000 only.
- **Film look (optional, read by the app; the generator writes it when the brief asks for one).**
  Keys of the project-wide look, no new numbered section. They may sit in the
  same fenced block as `styleWeight`, or in their own block right after it: the
  generator writes `### 9a. Film look (optional)` (its own numbering calls the
  project-wide look section 9; this document's §6 is the same part, so "6a") with
  a fenced block of the seven keys, and only when the brief asks for a film look.
  The importer reads every fenced block of the section; a filled key of the later
  block wins, a blank one keeps the earlier value. Keys: `filmLook` (the primary complete
  look, an id like `amber` or the name shown in the editor), `filmLookSecondary`,
  `filmLookSecondaryShare` (10–50, the percent the secondary takes of the
  blend; needs a secondary), `filmLookLayers` (palettes, atmospheres, film,
  tonal and optical looks, separated by `;`), `filmLookIntensity` (0–100,
  50 is balanced), `filmLookLocked` (`yes`/`no`) and `filmLookSceneAdapt`
  (`yes`/`no`: one extra sentence for each shot's kind of scene, read from its
  scene heading, lighting preset or prompt words). A name the app does not
  know is reported and left out, never guessed. A film look the project
  already has locked is not replaced by a file. The generator's checker (and the
  app's copy of it) reports the same findings as warnings before the import, worded as
  the importer words them. On a shot the optional key `filmLookOverride`
  (`off | flashback` or `strength 90 | night`; blank follows the project) is read the same way.
  `✅ filmLook: Amber` `✅ filmLookLayers: Mist; Light Leak`
- **midjourneyParams** — a literal flag string, space-separated, no
  prose. `✅ "--v 8.2 --style raw --stylize 250"`
- **productionFormat** — must match an existing template id/name
  exactly, not a description of one.

### §7 — Director / Creative DNA

- **directorMode / emotionalVector / pacingMode / characterEnergy /
  cameraBehavior / editRhythm / lightingIntent** — each must be one of
  the fixed enum values in §7's code block. Never free text in these
  seven fields — if nothing fits, pick the closest and put the nuance
  in `notes`.
- **notes** — 1–3 short imperative sentences, scene-type-specific
  exceptions to the default profile. `✅ "Treat deity shots with
  reverence — slow push-ins, no rapid cuts."`
- **creativeDNASceneOverrides** — only include the fields that actually
  change for that scene; omit the rest rather than repeating the
  project default.

### §9 — Storyboard shots

- **Title** (the per-scene/shot title your generator produces) — not a
  separate app field; fold it into the start of `description` or use it
  as the `shotLabel`'s human-readable companion. Same capitalization
  rule as a Project Title (§5a) but shorter: 2–6 words.
- **shotLabel** — `S{scene}-{shot}` zero-padded, e.g. `S01-01`.
- **prompt** (image-gen) — comma-separated clause list, not full
  sentences. Order: shot type → subject → setting → lighting/style
  tags. ≤40 words. `✅ "wide establishing shot, Indian village rooftop
  at dawn, families flying kites, golden morning light, warm saffron
  tones"`
- **description** — the dense multi-line block pattern (see the
  example after §8): location, scene budget, ACTION line, AUDIO line,
  target format, STATUS, continuity notes — not a one-line caption.
- **A card line** in `description` for a title, chapter or end card:
  `CARD: title | "The words" | drawn: video`. The kind is `title`,
  `chapter` or `end`; the words are in quotes. `drawn: video` means the
  picture has the words (keep them in the prompt); `drawn: app` means
  the app draws them over a plain picture (**Place text cards**) and the
  prompt must not contain them. The importer reads `drawn:` into
  `textCardMode` (`app` or `model`).
  With `drawn: video` the video model draws the lettering, and cards of the
  same film can come out in different typefaces (a serif on one chapter
  card, a plain sans on the next; seen in a 38-shot test). When one
  typeface matters across all the cards, write `drawn: app`.
- **leaveOut** — optional (APP-248). What the picture of this shot must not
  show, written as things, not rules: `text, a logo, a second person` (a
  leading "no" or "without" is dropped). The app adds it to the end of the
  shot's picture prompt as `Do not include: text, a logo, a second
  person.`, the same way as a prop's `leaveOut` (§5). Never write a
  "no ..." rule inside `prompt`: the image model draws what it is told about,
  even in a rule. A package line `leaveOut:` in the shot block fills it;
  title, chapter and end cards do not carry one.
- **musicCue / sfxCue / plannedTransition** — notes, not tracks. In a
  package, the shot lines `Sound — Music cue` and `Sound — SFX / ambience`
  fill `musicCue` and `sfxCue`; `transitionOut.type` (for example
  `CROSS_FADE`) with `transitionOut.duration`, or a "Planned transition
  out" line, fills `plannedTransition`. The Filming page counts them and
  offers "Build soundtrack from cues" and "Apply planned transitions".
- **STATUS** — a line `STATUS: Planned, unrendered.` in a shot's
  description is dropped on import (the app tracks the real status);
  other `STATUS:` lines are kept.
- **characters[] / products[]** — reference IDs only (§4/§5's
  `PREFIX-NAME` convention), never character/prop names spelled out.
- **environment** — a single reference ID, never a free-text location
  name.
- **cameraAngle** — a short cinematography term (`"wide establishing"`,
  `"ECU"`, `"OTS"`), not a sentence.
- **voiceoverText** — exact spoken words only; no stage directions
  inline (those go in `description`). Mark language if multilingual,
  e.g. a `[HI]`/`[EN]` note since the field itself carries no tag.
- **voiceCharacterId** — must match an existing character reference's
  id exactly.
- **speakerType** — exactly `narrator` or `character`, lowercase, no
  other values. If the speaker isn't on screen, it's `narrator`
  regardless of whether they're a named character elsewhere.
- **voiceoverDurationSeconds** — a plain number of seconds (e.g. `7.5`),
  not a timecode string. This is a *planned* value; once the shot is on
  the Timeline, `TimelineClip.duration` (§12) is authoritative and this
  field stops being read.
- **keyMessage** — one sentence, states the scene's point for a human
  reader planning the edit — never written as a prompt instruction and
  never sent to any generation model.
- **analysisNotes[]** — one short finding per entry, not a paragraph.
- **Voice Direction** (a performance note alongside Voiceover) — 2–4
  comma-separated descriptors, same style as a character's
  `speechStyle` (§4) — write it inline next to the voiceover text or as
  a one-off override of the character's `voiceNotes`, not as a separate
  app field.

### §10 — Filming (motion & camera)

- **motionPrompt** — imperative, present tense, one camera move per
  sentence, ≤2 sentences. `✅ "Camera slowly pushes in over the
  rooftops as kites rise into frame."` `❌ "there should be some kind
  of movement maybe zooming"`
- **cameraMovementPreset** — a preset from the table below, written as
  its id (`dolly-in`) or as the name shown in the editor (`Dolly In`);
  the app stores the id. Leave it unset to rely on `motionPrompt`
  alone — don't invent a preset.
- **cameraPresetId / lensPresetId** — a preset from the tables below, as
  its id (`arri-alexa35`, `24mm`) or its name (`ARRI Alexa 35`,
  `24mm Wide`), not descriptive text (`"a wide lens"`).
- A value that matches no preset is kept as written, but the editor
  then shows its default (Auto / No Movement). The import preview and
  `project_upsert_shots` report every such value under `warnings`.
  `project_list_presets` returns these tables to an agent.

Camera movement (`cameraMovementPreset`):

| id | Name in the editor |
|---|---|
| `none` | No Movement |
| `zoom-in` | Zoom In |
| `zoom-out` | Zoom Out |
| `pan-left` | Pan Left |
| `pan-right` | Pan Right |
| `pan-up` | Pan Up |
| `pan-down` | Pan Down |
| `tilt-up` | Tilt Up |
| `tilt-down` | Tilt Down |
| `dolly-in` | Dolly In |
| `dolly-out` | Dolly Out |
| `truck-left` | Truck Left |
| `truck-right` | Truck Right |
| `orbit` | Orbit |
| `handheld` | Handheld |
| `camera-shake` | Camera Shake |
| `crash-zoom` | Crash Zoom |
| `snap-zoom` | Snap Zoom |
| `whip-zoom` | Whip Zoom |
| `pull-back-reveal` | Pull Back Reveal |
| `whip-pan` | Whip Pan |
| `pan-reveal` | Pan Reveal |
| `tilt-reveal` | Tilt Reveal |
| `arc-left` | Arc Left |
| `arc-right` | Arc Right |
| `orbit-reveal` | Orbit Reveal |
| `orbit-clockwise` | Orbit Clockwise |
| `orbit-counter-clockwise` | Orbit Counter-Clockwise |
| `orbit-quarter` | Orbit Quarter Circle |
| `orbit-half` | Orbit Half Circle |
| `spiral-up` | Spiral Up |
| `spiral-in` | Spiral In |
| `parallax` | Parallax |
| `crane-up` | Crane Up |
| `crane-down` | Crane Down |
| `jib-up` | Jib Up |
| `jib-down` | Jib Down |
| `pedestal-up` | Pedestal Up |
| `pedestal-down` | Pedestal Down |
| `aerial-rise` | Aerial Rise |
| `aerial-descent` | Aerial Descent |
| `drone-top-down` | Drone Top-Down Tracking |
| `drone-flyover` | Drone Flyover |
| `low-angle-rise` | Low-Angle Rise |
| `fpv-drone` | FPV Drone |
| `fpv-dive` | FPV Dive |
| `fpv-gap-pass` | FPV Gap Pass |
| `fpv-close-pass` | FPV Close Pass |
| `shoulder-follow` | Shoulder Follow |
| `snorricam` | Snorricam |
| `side-tracking` | Side Tracking |
| `backward-tracking` | Backward Tracking |
| `forward-tracking` | Forward Tracking |
| `lead-shot` | Lead Shot |
| `follow-shot` | Follow Shot |
| `tracking-360` | 360 Tracking |
| `slow-motion` | Slow Motion |
| `speed-ramp` | Speed Ramp |
| `time-lapse` | Time-lapse |
| `hyperlapse` | Hyperlapse |
| `bullet-time` | Bullet Time |
| `pov-hands` | POV Hands in Frame |
| `pov-walking` | POV Walking |
| `pov-driving` | POV Driving |
| `pov-visor` | POV Through a Visor |
| `pov-swimming` | POV Swimming |
| `pov-handlebars` | POV Over the Handlebars |
| `pov-peephole` | POV Peephole |
| `pov-binoculars` | POV Binoculars |
| `pov-night-vision` | Night-Vision Look |
| `pov-thermal` | Thermal Look |
| `pov-bodycam` | Bodycam |
| `pov-dashcam` | Dashcam |

Camera (`cameraPresetId`):

| id | Name in the editor |
|---|---|
| `auto` | Auto (No Camera Hint) |
| `arri-alexa35` | ARRI Alexa 35 |
| `red-vraptor` | RED V-Raptor 8K |
| `sony-venice2` | Sony Venice 2 |
| `blackmagic-6k` | Blackmagic 6K |
| `film-35mm` | 35mm Film |
| `film-16mm` | 16mm Film |
| `imax-70mm` | IMAX 70mm |
| `iphone-15` | iPhone 15 Pro |

Lens (`lensPresetId`):

| id | Name in the editor |
|---|---|
| `auto` | Auto (No Lens Hint) |
| `14mm` | 14mm Ultra Wide |
| `20mm` | 20mm Wide |
| `24mm` | 24mm Wide |
| `28mm` | 28mm Wide |
| `35mm` | 35mm |
| `40mm` | 40mm |
| `50mm` | 50mm |
| `65mm` | 65mm |
| `70mm` | 70mm |
| `85mm` | 85mm Portrait |
| `macro-100` | 100mm Macro |
| `135mm` | 135mm Telephoto |
| `200mm` | 200mm Telephoto |
| `anamorphic-40` | 40mm Anamorphic 2x |
| `tilt-shift-45` | 45mm Tilt-Shift |
| `probe-24` | 24mm Probe Macro |
| `vintage-58` | 58mm Vintage |
| `fisheye-8` | 8mm Fisheye |

Shot type (`shotTypePresetId`, id only):

| id | Name in the editor |
|---|---|
| `closeup` | Close Up |
| `extreme_closeup` | Macro / Extreme Close Up |
| `medium` | Medium Shot |
| `full_body` | Full Body |
| `ots` | Over The Shoulder |
| `wide` | Wide Shot |
| `extreme_wide` | Extreme Wide |
| `low_angle` | Low Angle |
| `overhead` | Overhead |
| `b_roll` | Detail / B-Roll |
| `cowboy` | Cowboy Shot |
| `pov` | Point of View |
| `dutch` | Dutch Angle |
| `high_angle` | High Angle |
| `worms_eye` | Worm's Eye View |
| `rack_focus` | Rack Focus |
| `dolly_zoom` | Dolly Zoom |
| `tracking` | Tracking Shot |
| `panning` | Panning Shot |
| `tilt` | Tilt Shot |
| `establishing` | Establishing Shot |
| `medium_closeup` | Medium Close-Up |
| `big_closeup` | Big Close-Up |
| `medium_long` | Medium Long Shot |
| `two_shot` | Two-Shot |
| `group` | Group Shot |
| `profile` | Profile Shot |
| `insert` | Insert Shot |
| `reaction` | Reaction Shot |
| `environmental_portrait` | Environmental Portrait |
| `frame_within_frame` | Frame Within Frame |
| `dirty_single` | Dirty Single |
| `knee_level` | Knee-Level Camera |
| `waist_level` | Waist-Level Camera |

Lighting (`lightingPresetId`, id only):

| id | Name in the editor |
|---|---|
| `golden` | Golden Hour |
| `studio` | Studio |
| `cinematic` | Cinematic Warm |
| `neon` | Neon / Cyberpunk |
| `dramatic` | Dramatic / Low Key |
| `fantasy` | Fantasy / Ethereal |
| `natural` | Natural / Window |
| `rembrandt` | Rembrandt |
| `split` | Split Lighting |
| `butterfly` | Butterfly |
| `rim` | Rim Lighting |
| `silhouette` | Silhouette |
| `practical` | Practical |
| `volumetric` | Volumetric |
| `biolum` | Bioluminescence |
| `candle` | Candlelight |
| `hard` | Hard Light |
| `blue_hour` | Blue Hour |
| `chiaroscuro` | Chiaroscuro |
| `soft_mist` | Soft Mist |
| `even_daylight` | Even Daylight |
| `overcast` | Overcast Light |
| `sunrise` | Sunrise / Dawn |
| `sunset` | Sunset / Dusk |
| `moonlight` | Moonlight |
| `tungsten` | Tungsten Light |
| `fluorescent` | Fluorescent Light |
| `spotlight` | Spotlight |
| `high_key` | High-Key Lighting |
| `firelight` | Firelight |
| `color_gel` | Colored Gel Lighting |
| `loop` | Loop Lighting |
| `top` | Top Lighting |
| `underlight` | Underlighting |
| `bounce` | Bounce Lighting |
| `diffused` | Diffused Light |
| `direct_flash` | Direct Flash |
| `strobe` | Strobe Lighting |
| `laser` | Laser Lighting |

- **cameraYaw / cameraPitch** — numeric degrees only.

### §11 — Chapters / batches

- **reel name** — fixed pattern: `"Batch NN — Scenes X-Y"`.
- **sceneCode** — `PREFIX_SCENE_SHOT`, e.g. `CAF_101_0010` (project
  prefix, scene 101, shot 0010) — zero-padded, consistent width across
  the whole project.
- **vfxLabel** — a short tag only when the scene needs one (`"VFX:
  compositing"`), omitted otherwise — don't fill it with unrelated notes.

### §12 — Timeline / TimelineClip

- **transitionOut.type** — must be one of the fixed `TransitionType`
  enum values (§12's code block); don't invent new transition names.
- **transitionOut.duration / start / end / duration** — numeric seconds
  only.

### §12a — Scene Map (blocking)

- **set element labels** — use the app's own element names (Wall,
  Door, Table, …) rather than inventing new categories unless using a
  custom object.
- **scene duration** — numeric seconds matching the shot's planned
  length.

### §12c — Sound

- **music mood prompt** — comma-separated, in this exact order: style,
  tempo, mood, instruments — matching the field's own placeholder.
  `✅ "Warm Indian folk strings and flute, slow tempo, joyful and
  reverent, sitar and bansuri, sunrise feeling"`
- **voice "what should the voice say"** — exact spoken text, same rule
  as §9's `voiceoverText`.
- **duration** (music cue) — numeric seconds only.
- **Audio** (SFX/ambience) — a comma-separated clause list naming each
  sound element and when it happens, same style as a `prompt` field —
  not a sentence. `✅ "Wind, distant kite-string hum, no dialogue
  overlap"` `❌ "there's some wind and stuff in the background"`

### §12f — Research & sourcing

- **url** — a real, resolvable URL, not a placeholder or a guessed
  domain.
- **title** — 3–10 words, the source's own title or a short description
  of it, not the URL repeated.
- **tags[]** — short lowercase keywords (`history`, `costume`,
  `festival-accuracy`), for filtering by what the source supports, not
  a description of the source itself.

### §13 — Marketing / extra assets

- **category** — must be one of the fixed enum: `poster | thumbnail |
  social_media | promo | custom`.
- **name** — 3–8 words describing the specific deliverable, not the
  project title repeated. `✅ "Makar Sankranti — thumbnail v1"`
- **linkedConceptIds / linkedShotNumbers** — exact reference IDs / shot
  numbers only, never names or descriptions.
- **linkedScriptExcerpt** — a verbatim quote from the script, not a
  paraphrase.
- **aspectRatio** — a ratio string matching the project's format
  (`"9:16"`, `"16:9"`), not a description.

## 17. Worked example — one full scene, every layer filled in

Same domain as your script sample (Makar Sankranti), so this is a
direct template rather than an abstract one. Not every layer applies to
every project — devotional/educational content usually skips Map &
Factions entirely, which is normal, not a gap.

**Project basics** (Script page, Story Bible panel)
```
title: Makar Sankranti — The Sun's Northward Journey (Batch 01)
logline: As winter's grip loosens, Surya Dev begins his journey north —
  and across India, families fly kites to greet the returning light.
directorPersona: None (style carried by Visual Style + lookNotes instead)
selectedStyle: Warm Festival Miniature
```

**World / Universe** (`storyBible.worldbuilding`)
```
universeName: Sanatan Cosmos — The Solar Cycle
genre: Devotional / Educational Mythology
tone: Reverent, warm, wonder-filled
era: Vedic — timeless, cyclical cosmic time, not a fixed historical date
coreConflict: The yearly turn from Dakshinayana (sun's southward,
  introspective half) to Uttarayan (sun's northward, auspicious half) —
  darkness yielding to light
magicSystem: Rta (cosmic order) — the sun's path governs dharma,
  rituals, and seasonal blessings
rules: Rituals, charity (daan), and bathing (snan) are most potent
  during the Uttarayan transition window
history: [1-2 paragraphs on Makar Sankranti's origin — from your bible]
lookStyleIds: [traditional-indian-miniature, warm-golden-hour]
lookNotes: Warm gold/saffron palette, soft volumetric sunlight,
  Rajasthani/Pahari miniature painting influence, kites and ritual
  fire as recurring motifs
```

**Map & Factions** — skipped for this project (no in-universe geography
or political factions; purely devotional/explainer content).

**Places / Environments** (two layers, §3)
```
worldbuilding.environments[]:
  name: Village Rooftops at Dawn
  containerType: settlement
  biome: North Indian plains, winter
  mood: festive, communal, golden
  purpose: Where families gather to fly kites marking Uttarayan
  description: Terracotta rooftops crowded with families, kites
    rising as the sun breaks the horizon

references[] (type: environment):
  id: ENV-ROOFTOP-DAWN
  name: Village Rooftop — Dawn
  description: Terracotta rooftop, families flying colorful kites
    against a pale winter sky
  prompt: "wide shot, Indian village rooftop at dawn, families flying
    kites, golden morning light, warm saffron tones, traditional
    miniature painting style"
  environmentTimeOfDay: sunrise
```

**Characters** (`references[]`, `type: character`)
```
id: DV-SURYA
name: Surya Dev
description: The Sun God, personification of the sun's northward journey
backstory: [from your deity bible]
personalityNotes: radiant, benevolent, paternal
voiceNotes: deep, resonant, warm
prompt: "Surya Dev, golden-skinned deity, seven-horse chariot, crown
  of solar rays, traditional Indian iconography"

id: CH-DADI
name: Dadi (Grandmother) — narrator figure
description: Elderly woman explaining the festival's meaning to her
  grandchildren
speechStyle: warm, storytelling, gentle pacing, Hindi
elevenLabsVoiceId: [voice profile ID — this is where your "Voice
  Profile" field lives]
```

**Props** (`references[]`, `type: prop`)
```
id: PROP-KITE
name: Patang (Kite)
description: Colorful diamond kite, symbol of reaching toward the sun
propStatePrompt: "new, vibrant kite, red and yellow paper, taut
  string, mid-flight against blue sky"
```

**Branding / project-wide look** (`storyBible` top level)
```
selectedStyle: Warm Festival Miniature
styleReferences: [moodboard refs — Rajasthani miniature art, golden
  hour photography]
styleWeight: 650
midjourneyParams: "--v 8.2 --style raw --stylize 250"
productionFormat: vertical-short (9:16 explainer template)
```

**Director / camera style** (`creativeDNA`)
```
directorMode: documentary
emotionalVector: tender
pacingMode: measured
cameraBehavior: gliding
editRhythm: motivated
lightingIntent: golden
notes: Treat deity shots with reverence — slow push-ins, no rapid
  cuts. Treat kite/festival shots with light handheld energy.
```

**Chapter / batch** (`SceneWallReel`)
```
name: Batch 01 — Scenes 1-25
sceneRange: { start: 1, end: 25 }
sceneCode (per scene): CAF_101_0010
```

**Script** — plain text, slugline-based (unchanged, see
`SCRIPT_FORMAT_RULES.md`):
```
INT./EXT. VILLAGE ROOFTOP - DAWN

Families gather on terracotta rooftops. Kites rise one by one
against a pale winter sky as the sun breaks the horizon.

DADI (V.O.)
(warm, storytelling)
Jab Surya Dev apni yatra uttar ki disha mein shuru karte hain...
```

**Storyboard shot** (`ShotPrompt`) for that scene
```
shot: 1
sceneNumber: 1
description: Wide shot of village rooftops at dawn, families flying
  kites, golden light
environment: ENV-ROOFTOP-DAWN
characters: []
prompt: "wide establishing shot, Indian village rooftop at dawn,
  families flying kites, golden morning light, warm saffron tones"
cameraAngle: wide establishing
voiceoverText: "Jab Surya Dev apni yatra uttar ki disha mein shuru
  karte hain..."
voiceCharacterId: CH-DADI
speakerType: narrator
voiceoverDurationSeconds: 7.5
keyMessage: Uttarayan marks the sun's return and the start of
  auspicious rituals
creativeDNAOverride: { lightingIntent: golden }
filmLookOverride: off | flashback: no film look for this shot
```

**Filming / motion** (same `ShotPrompt`)
```
motionPrompt: Camera slowly pushes in over the rooftops as kites rise
  into frame, gentle parallax, soft morning haze
cameraMovementPreset: dolly-in
cameraPresetId / lensPresetId: arri-alexa35 / 24mm
```

**Scene Map — blocking** (optional; skip for simple wide establishing
shots like this one, use it for shots with multiple people/cameras to
coordinate)
```
Floor plan: rooftop edge, two charpais (cots), a water pot prop
Characters placed: 3-4 family figures, spread across the rooftop
Camera: placed at rooftop-edge, keyed to push in over 8s (matches
  motionPrompt above)
```

**Set Design** — skipped for this scene (plain outdoor rooftop; no
3D previs needed. Would be used for a recurring interior set, e.g. a
palace hall shot from many angles across scenes).

**Sound — Music** (Sound tool, Music tab)
```
prompt (Style, Tempo, Mood, Instruments): "Warm Indian folk strings
  and flute, slow tempo, joyful and reverent, sitar and bansuri,
  sunrise feeling"
duration: 20s
```
This is where "Background Music Mood" from your script actually gets
used — as the generation prompt for this cue, not stored on the shot.

**Avatar** — not used for this scene (Dadi is a voiced narrator via
`voiceCharacterId`, not an on-screen AI presenter. Would apply if you
wanted an on-camera host introducing the festival directly to camera).

**Review** — no bible data here; once Shot 1 is rendered, Continuity
Review checks it against the ENV-ROOFTOP-DAWN concept art and
moodboard automatically.

**Extra asset** (`ExtraAsset`, optional)
```
category: thumbnail
name: Makar Sankranti — The Sun's Northward Journey
linkedConceptIds: [DV-SURYA, ENV-ROOFTOP-DAWN]
linkedShotNumbers: [1]
```

That's one scene end-to-end, across every layer. Scale this pattern
across your 25 scenes per batch and it's a complete, structured bible —
ready either to type into the app's panels directly, or to push in
programmatically via the `ai-video-studio` MCP tools (§15) once you
confirm the field mapping against your real files.

## 18. Appendix — Microdrama Studio (a separate pipeline)

Found live in the left sidebar as its own tool, **not** part of the
7-step Project pipeline above. It's a complete alternate production
system for mobile-first 9:16 short-form drama (the Chinese "爆点" /
explosive-beat short-drama format), with its own vocabulary:

```
Screenplay (爆点): a fixed 90-second beat structure —
  Phase 1 "The Hook" (0-15s): immediate high crisis/betrayal
  Phase 2 "The Escalation" (15-60s): mini-conflicts + a 40s climax reversal
  Phase 3 "The Freeze" (60-90s): abrupt cliffhanger — one of 5 fixed
    types: DECISION FREEZE, IDENTITY FREEZE, THREAT FREEZE,
    BREAK FREEZE, POWER SHIFT (no resolution allowed)
  Genre presets: e.g. "Billionaire Drama", "Intense Enemies"
  A pacing checklist enforces: Peak-Conflict Hook, 40s Dopamine
    Jolt/Reversal, Cliffhanger Freeze (no closure)

Video Prompt Formula: engine-specific prompt builder for 9:16 —
  subgenre/visual-aesthetic preset (e.g. "Billionaire Romance"),
  target engine (Kling 2.6 for emotion/close-ups, Veo 3 for camera
  moves/landscapes, SeaDance for intimacy/skin), character archetype
  presets with built-in emotional triggers, character age, cinematic
  environment presets, "iPhone Pro Portrait Lens Crop" (48mm 2.0x —
  flattering mobile-sensor framing), lead character name/subject,
  shot action/narrative description, visual style spec (palette +
  lighting)

Mobile EQ & Audio: a full mastering console tuned for phone speakers —
  80Hz high-pass filter, dialogue/vocal-intimacy/high-shelf boosts
  (dB), target loudness (LUFS), and a "Cliffhanger Audio Design"
  chord-type picker (e.g. unresolved suspended chords) for freeze beats
```

**Does this apply to your content?** Your generator's 8-second-scene
granularity is structurally similar to this pipeline's beat-driven
style, but the genre presets (billionaire/werewolf romance, forced
cliffhangers) are built for commercial short-drama, not devotional/
educational content like Makar Sankranti. The **Hook/Escalation/
Freeze timing discipline** and the **portrait-lens/mobile-EQ
techniques** are reusable for any 9:16 vertical project regardless of
genre; the **genre archetype presets and forced-cliffhanger structure**
are not a fit for explainer/devotional content and should be skipped.
If you ever produce commercial vertical drama separately, this is the
pipeline for it — but for your current script format, stay on the main
7-step pipeline (§1–§13).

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

### agent-tools

<!-- BEGIN GENERATED: agent-tools -->
| Tool | What it does | Parameters |
|---|---|---|
| `project_get_overview` | Overview of the open project: title, logline, style, format, script length, cast/locations/props, storyboard shots with their frames and videos, and which phase the editor shows. Call this first. |  |
| `project_get_story` | Full story bible: title, logline, script, plot beats, production guidelines, style, audience and characters. |  |
| `project_update_story` | Write story bible fields. Only the fields you pass change. Use for the script, title, logline, plot beats, production guidelines, visual style, target audience, director persona or Midjourney-style params. | `title`: Project title.<br>`logline`: One-sentence logline.<br>`script`: The full script (replaces the current one; the previous version is kept as a revision).<br>`plotBeats`: Plot beats / outline.<br>`productionGuidelines`: Production guidelines and constraints.<br>`selectedStyle`: Visual style description used for every generation.<br>`targetAudience`: Target audience.<br>`productionFormat`: Production format: feature, short, commercial, microdrama (vertical 9:16 episodes), music-video, documentary, social, explainer, audiobook, animated-series, podcast, corporate, game-trailer, arch-viz (architecture walkthrough), travel or devotional. Sets the storyboard frame and look.<br>`projectType`: Script type: teaser, trailer, short, feature, commercial, micro-drama, reelshort, explainer, documentary-treatment, audiobook, series-pilot or social-short.<br>`directorPersona`: Name of a built-in or saved director persona (e.g. "None", "George Lucas", or a custom persona's saved name), or "Custom" to use directorPersonaPrompt below.<br>`directorPersonaPrompt`: Custom director-style prompt text, used when directorPersona is "Custom".<br>`styleReferences`: Image URLs to use as Midjourney-style (--sref) anchors for every generation.<br>`styleWeight`: Midjourney style weight (--sw), 0-1000.<br>`midjourneyParams`: Default Midjourney flags appended to every prompt, e.g. "--v 8.2 --style raw". |
| `project_update_world` | Write the World phase (worldbuilding): universe name, genre, tone, era, core conflict, rules, history, technology, look notes, map legend, look style ids, plus map regions, factions (power groups), environments (places) and glossary terms — matched by name, only passed fields change. For a contemporary drama, factions are families, companies or circles; rules are the social and legal stakes. | `universeName`: Name of the world / series universe.<br>`genre`: Genre.<br>`subGenre`: Story blend: how the story is built, for example heist or slow-burn mystery.<br>`tone`: Tone.<br>`era`: Era / time period.<br>`coreConflict`: The central conflict of the world.<br>`magicSystem`: Supernatural rules (leave empty for realistic worlds).<br>`technologyLevel`: Technology level.<br>`rules`: Rules of the world: power, money, law, social codes.<br>`history`: Backstory of the world.<br>`factionsSummary`: How the factions relate.<br>`lookNotes`: Art direction for the whole world.<br>`mapLegend`: How travel/connectivity works on the map; schematic-vs-geographic disclaimers.<br>`lookStyleIds`: Ids of selected looks, up to 4: built-in Look style preset ids, custom looks (their "custom:…" id or their label) and/or looks of the Script Generator Library (a style by look id sg-vs-12, Library id VS-12 or name; a variation by its id sg-vs-12--dawn-pastel; project_list_looks lists them). A Library look is copied into the project as a custom look. Replaces the selection. |
| `project_update_creative_dna` | Write the project-wide Director/Creative DNA default (used by every shot unless overridden). Only the fields you pass change. | `directorMode`: intimate, prestige, kinetic, dreamlike, documentary, comic or product_hero.<br>`emotionalVector`: restrained, tender, charged, anxious or triumphant.<br>`pacingMode`: slow_burn, measured, urgent or hyper_cut.<br>`characterEnergy`: stoic, playful, authoritative, chaotic, vulnerable or magnetic.<br>`cameraBehavior`: locked, gliding, handheld or aggressive.<br>`editRhythm`: invisible, motivated, music_led or trailer.<br>`lightingIntent`: natural, contrast, golden, neon or studio.<br>`notes`: Exceptions to the default, e.g. "treat flashback scenes differently". |
| `project_get_film_look` | Read the project film look (how pictures are rendered: colour, tone, texture, air, lens), the prompt text it adds to every picture and video prompt, any advice-only warnings, and the library of looks by type with their ids. |  |
| `project_update_film_look` | Set the project film look, next to the art style. Only the fields you pass change. A complete look is the primary (and at most one lighter secondary); palettes, atmospheres, film and medium looks, tonal and optical looks are layers, one per type (up to three optical looks). A locked film look keeps the text it had when it was locked and refuses changes until you pass locked: false. | `primary`: The primary complete look: its id or name (e.g. "amber", "Divine Gold"). "none" clears it and the secondary.<br>`secondary`: An optional lighter second complete look, id or name. "none" clears it. Needs a primary.<br>`secondaryShare`: How much of the blend the secondary look takes, 10 to 50 percent (the primary takes the rest); 0 goes back to a lighter touch. Needs a secondary.<br>`intensity`: Strength 0 to 100: 0 off, 1-20 subtle, 21-40 light, 41-60 balanced (default 50), 61-80 strong, 81-100 extreme. |
| `project_upsert_research_sources` | Add or edit research source citations (matched by url) — the links a shot's notes or script cite as evidence. |  |
| `project_list_research_sources` | List saved research source citations. |  |
| `project_upsert_extra_assets` | Add or edit a Marketing deliverable's metadata (poster, thumbnail, social, promo or custom) — matched by name + category. Does not generate the image itself; use the Marketing phase UI for that. |  |
| `project_list_extra_assets` | List Marketing deliverables (posters, thumbnails, social, promo, custom) and their metadata. |  |
| `project_import_package` | Read a written project package (Brief, Research, Production Bible, Script, Shots — markdown or text in the format of docs/PRODUCTION_BIBLE_FORMAT.md) and merge it into the open project. Without apply it only previews: what was recognised, what would be created or updated, and warnings — nothing changes. Call it once to preview, then again with apply: true. Parsing is exact (no AI); existing references are matched by name and shots by number, so generated images survive a re-import. | `folderPath`: Absolute path of a folder holding the package files; its .md, .markdown, .txt and .fountain files are read (not subfolders).<br>`paths`: Absolute paths of individual package files, instead of or in addition to folderPath. |
| `project_upsert_reels` | Add or edit Scene Wall reels (chapters/batches), matched by name — a reel groups a contiguous scene range under one label. |  |
| `project_list_reels` | List Scene Wall reels (chapters/batches). |  |
| `project_set_scene_wall` | Switch the Scene Wall on or off (the "Activate Scene Wall" switch in the Storyboard step). Turning it on builds the wall from the script's scene headings and keeps chapters (reels) that were already imported. Turning it off keeps the wall's data. project_get_overview reports the current state under sceneWall. |  |
| `project_list_references` | Cast, locations, products and props (the Concept phase) with descriptions, prompts and image URLs. |  |
| `project_upsert_reference` | Create or update a character, environment (location), product or prop. Matched by id, else by type + name. Pass imageUrl or imagePath to attach a reference image as a new selected version. | `id`: Reference id to update.<br>`type`: character, environment, product or prop (required for new ones).<br>`name`: Name (required for new ones).<br>`description`: Who or what it is: look, wardrobe, personality, materials.<br>`prompt`: Image prompt for generating its reference image.<br>`tags`: Tags.<br>`consistencyNotes`: Visual traits that are ALWAYS true (e.g. "emerald ring on a gold chain"). They are appended to every image prompt of this reference, so no episode lists or alternative outfits.<br>`baseReferenceMode`: Characters only: "outfit" renders the signature look as described (best for series leads), "neutral" a neutral base layer in T-pose for wardrobe work, "auto" lets the editor decide.<br>`perspective`: Characters only: framing of the reference image — auto, close_up, full_body, side, profile_full or back.<br>`background`: Characters only: backdrop of the reference image — auto (as the prompt says), white, black, green (screen) or natural (their environment, for cinematic portraits).<br>`consistencyLocks`: Short traits that must never change (e.g. "red scarf", "scar over left eyebrow").<br>`lockStates`: Characters only: how strict each lock is, as "lock = state" separated by semicolons, state one of locked (the default), flexible, scene-dependent, not applicable, e.g. "red scarf = scene-dependent; face = flexible". Locks must be in consistencyLocks. Replaces all states; an empty string makes every lock Locked. Flexible and not applicable locks are left out of picture prompts.<br>`changeNote`: Characters only: adds one entry to the change history, written "what \| why \| scope \| scene" (only the what is needed), scope one of permanent, arc, episode, scene, temporary, e.g. "Cut her hair \| after the fire \| arc \| Scene 4". Changes to consistencyLocks and lockStates are written to the history automatically.<br>`recognitionSignature`: Characters only: one short line, what makes the character recognisable at a glance (e.g. "a red scarf and a silver bun"). Put first among the identity details of every picture prompt.<br>`relationships`: Characters only: who this character is to the others, as "Name: kind (optional note)" separated by semicolons, e.g. "Bolt: best friend (rides on her shoulder); Ana: student". Replaces the whole list; an empty string clears it. A list of { withName, kind, note } also works. Read when related characters share a shot.<br>`baseAge`: Characters only: age in years of the base look.<br>`backstory`: Characters: backstory.<br>`characterGoals`: Characters: what they want.<br>`characterArc`: Characters: how they change.<br>`personalityNotes`: Characters: personality.<br>`voiceNotes`: Characters: how the voice sounds.<br>`voiceType`: Characters: "man", "woman", "boy" or "girl". Fixes who speaks when the video model voices the line. Unset is read from voiceNotes and the description; if neither says, the model chooses anew for every clip. For a voice-only narrator, also say it in the description.<br>`speechStyle`: Characters: how they speak.<br>`gestureNotes`: Characters: habitual gestures and posture.<br>`doDontRules`: Rules for depicting this reference: always / never.<br>`designNotes`: Design notes (shape language, materials, palette).<br>`propStatePrompt`: Props and products: the state it is in (e.g. "worn, one corner torn").<br>`brandingColorNotes`: Products: brand colours.<br>`brandingApplicationPrompt`: Products: how branding is applied (logo placement, label).<br>`environmentTimeOfDay`: <br>`environmentCoverageZones`: Environments only: named areas of the location that shots can use.<br>`elevenLabsVoiceId`: Characters: ElevenLabs voice id for their lines. It speaks only while the character has no voice locked by the user (Character Sheet or Voice page); a locked voice always wins, and agents cannot change it.<br>`elevenLabsModelId`: Characters: ElevenLabs model id.<br>`elevenLabsOutputFormat`: Characters: ElevenLabs output format.<br>`imageUrl`: Reference image: https URL or data URL.<br>`imagePath`: Reference image: local file path. |
| `project_delete_reference` | Remove a character, location, product or prop by id or name (undo is available in the editor). |  |
| `project_list_presets` | The ids and display names of the per-shot presets: camera, lens, camera movement, shot type and lighting. Use these ids in project_upsert_shots and in a Shots file. |  |
| `project_list_looks` | The looks you can put in lookStyleIds of project_update_world: the built-in looks (id, name, group) and the styles of the Script Generator Library (look id such as sg-vs-12, Library id VS-12, name, group, summary, how many variations). Filter with query and group. Pass style (a look id, Library id or name from the list) to also get that style's variations (ids such as sg-vs-12--dawn-pastel). A Script Generator style or variation chosen in lookStyleIds is copied into the project as a look of its own, with its look line and its "keep out of the picture" line. |  |
| `project_cinematic_vocabulary` | The cinematic library the shot tools understand, by kind: shotType, lighting, camera, lens, movement, composition, weather, eyeline, screenSide, costume, prop, sound, cut. Each entry has a stable id, a label and the other words that also work (aliases). Use these ids in project_upsert_shots; an unknown word is reported, not guessed. Optional kind and query narrow the list. Read-only. |  |
| `project_check_shot_knowledge` | Checks choices against each other for conflicts before spending anything: pass shotType, lighting, lens, movement, composition, weather, eyeline, screenSide (ids or the words people use) and get back the pairs that work against each other (for example a fisheye lens on a close-up face), with a severity (avoid or check) and the reason. Or pass shot (a shot number) to check the shot as it is now. Read-only. |  |
| `project_stale_shots` | Shots whose picture or clip no longer matches what the shot now says (the prompt, camera, lens, cast, place or motion changed after the picture or clip was made). Read-only. These are the only shots worth making again after a script or storyboard edit; do not regenerate the rest. Each entry has the shot number, its stable shotId and whether the picture, the clip or both are out of date. |  |
| `project_list_shots` | Storyboard shots in full detail (prompts, cast, location, camera, motion, voiceover, Director DNA overrides, frame and video URLs). Optionally a range. |  |
| `project_upsert_shots` | Add or edit storyboard and filming fields for shots: composition, camera/lens/lighting presets, motion prompt and camera-movement preset, voiceover text and voice character, speaker type, planned voiceover duration, key message, and a per-shot Director DNA override. Existing shot numbers are merged (only passed fields change), new numbers are added. Set replace=true to replace the whole shot list (e.g. a fresh breakdown of the script). Frames and videos you made elsewhere can be attached per shot. |  |
| `project_delete_shots` | Remove storyboard shots by number (undo is available in the editor). |  |
| `project_view_image` | Look at a storyboard frame or reference image (returned as an image, downscaled to 1024 px). Pass a shot number or a reference id/name. |  |
| `project_check_film_look_drift` | A hint, not a block: measures the colour cast and colour strength of the shot pictures and says which shots stand out from the middle of the others (for example one black-and-white picture among colour ones, or one much warmer). It compares the shots of the project with each other, so it needs at least 4 pictures; pictures of very different scenes can differ for honest reasons. Pass shots to limit it. |  |
| `project_open_phase` |  |  |
| `project_save` | Save the open project to disk. A project that has never been saved needs folderPath (a new, empty folder) and gets the name you pass; after that every change autosaves. A project that already has a folder always saves there — use project_save_as to copy it elsewhere. |  |
| `project_save_as` | Copy the open project into a new, empty folder and continue working there (the old folder keeps its last saved state). |  |
| `project_open` | Open another saved project folder in the editor (the open project is saved first). |  |
| `project_new` | Start a new, empty project: the open project is saved and closed first. Use this before writing a new script, world or storyboard unless the user asked you to work in the open project. Pass folderPath to save the new project right away. |  |
| `project_list_outfit_models` | Models that can dress a character from its base reference image (edit models such as Nano Banana 2.1, Seedream 5 Pro Edit, FLUX.3 Edit, GPT Image 2), the selected one, and what "same" resolves to. |  |
| `project_set_outfit_model` | Select the outfit model in the editor (id from project_list_outfit_models). |  |
| `project_upsert_outfits` | Write a character's wardrobe (the Concept → Wardrobe tab): outfits by name with a description (when/why it is worn) and an image prompt describing only the clothes, hair and accessories. Existing outfits with the same name are updated; replace=true drops the others. | `referenceName`: Character name.<br>`referenceId`: Character id (instead of the name). |
| `project_generate_outfits` | Render outfit images for a character from its base reference image (the identity anchor) with the outfit model, one after another. Pass outfit names, or leave them out to render every outfit without an image (all: true re-renders all). Spends provider credits. | `referenceName`: Character name.<br>`referenceId`: Character id.<br>`outfits`: Outfit names to render.<br>`model`: Optional outfit model id to switch to first. |
| `project_plan_outfits` | Let the editor plan a character's outfits from the script (its own wardrobe planner) and render them from the base reference. Use project_upsert_outfits instead to design them yourself. Spends provider credits. |  |
| `project_director_guide` | How to direct this project's storyboard like the editor's Director: coverage rules, the production format's extra rules (e.g. microdrama hook/jolts/freeze), allowed shot types, lighting and camera moves, and the exact cast/location/prop names to use. Read this before project_director_write_scene. |  |
| `project_director_scenes` | The script split into scenes exactly as the editor's Director splits it: scene number, slugline, target shot count, dialogue yes/no, cast, location and props detected in the scene, and how many shots/frames it already has. Pass sceneNumber to also get that scene's full text. |  |
| `project_director_write_scene` | Write the shot list of ONE scene (in screen order). Replaces only that scene's shots; other scenes keep their shots, frames and videos. Shots are numbered "scene.shot", get the scene's slugline, and names are snapped to the concept references. Refuses to replace shots that already have frames or videos unless replaceFrames is true. Returns warnings and a coverage review of the scene. | `sceneNumber` (required): Scene number from project_director_scenes. |
| `project_director_review` | Check the storyboard against the script scene by scene: missing scenes, shot count vs. target, establishing/close-up/over-the-shoulder coverage, the format's rules (microdrama hook and freeze), script characters missing from the shots, names not in the concept lists, shots without location, and shots that belong to no scene. |  |
| `project_continuity_check` | Looks for specific continuity defects between the shots of the project, without any model and without cost: a character wearing another outfit in the next shot of the same scene, a reference with no picture (or a draft), a character not in the cast list, a location or the light changing inside a scene, a prop that disappears between two shots. Each defect has a kind, a confidence (high, medium, low), the shots and the reference involved and a sentence. Defects the person marked as intended in the editor are left out unless includeIntended is true. Read-only. |  |
| `project_video_prompt_guide` | Before writing video prompts: returns the shot video-prompt method (block order, ACTING TASK ladder, Seedance rules, fight rules, checklist) plus, per requested shot (max 12), its context: the shot text, characters with their acting notes, dialogue, location, camera move, the whole scene and the neighbouring shots. Read the whole scene before writing any acting task. Then save prompts with project_set_video_prompts. Read-only. (From the upstream project, UP-007.) |  |
| `project_set_video_prompts` | Save video prompts on shots (motionPrompt) and check each against the guide's checklist. Returns the issues found per shot; fix the high and medium ones and save again. A prompt written in the guide's blocks is filmed as written: the editor adds no framing sentence to it. |  |
| `project_list_models` | Image and video models the editor can use (id, label, provider, what each is good for) and which ones are selected for concepts/storyboard and filming. |  |
| `project_set_models` | Select the image model (concepts, storyboard frames), the video model (filming) and/or the frame (aspect ratio) of concept and storyboard renders in the editor. Ids come from project_list_models. The user sees the change in the pickers. |  |
| `project_generate_shot_images` | Render storyboard frames for specific shots, one after another, with the selected image model (or the one you pass). Uses each shot's prompt, cast and location references, sketch/pose and continuity. Returns each shot's new frame. Spends provider credits. | `model`: Optional image model id to switch to first. |
| `project_review_continuity` | Visual continuity review of rendered frames: a vision model compares each frame with the frames before and after it ON SCREEN and with the cast, outfit and location references — identity, wardrobe colours, props, location, lighting, 180° screen direction, eyelines, staging, text, framing. Returns a score, issues, a concrete promptFix and, when the shot needs the other side of the room, reverseAngle {yaw}. The review is stored on the shot card. Spends provider credits. |  |
| `project_review_videos` | Video review of filmed shots: Gemini WATCHES each take with its sound (not stills) and scores it 0–10 overall plus image quality, animation (how the characters move), camera move, background life (flags frozen, mannequin-like extras), character consistency against the concept references, lip sync against the dialogue line, and audio; lists artifacts (morphing, extra limbs, garbled text) with timestamps and a concrete promptFix for the video prompt. With compareVersions it reviews every take of the shot, compares them side by side and names the best one with reasons. Reviews are stored on the shot (per take) and shown in Filming. Spends Gemini credits. |  |
| `project_generate_reference_angle` | Render one new view of a location (or character/prop) from a camera yaw and store it with the reference's angles — e.g. yaw 180 for the reverse side of a room for a reverse shot. Shots with that cameraYaw then render against this view. Spends provider credits. |  |
| `project_generate_character_sheet` | Render a three-view reference sheet for a cast member: full-body front with the face hidden, full-body back, and a front close-up, on seamless grey. Uses the base image as identity when there is one. Storyboard frames then use the sheet as this character's reference. Spends provider credits. |  |
| `project_creature_workshop` | Build a creature the way a creature shop does: (1) sculpt it in grey clay (shape only), (2) photograph a real face to borrow (an animal or person), (3) shoot a macro swatch of a real material for each body part, (4) combine clay + face + swatches in Seedream 5.0 Pro as a plain flash makeup-test photo. Fields you pass are saved on the character first; then the steps run in order. Each step is a paid picture. Spends provider credits. | `referenceName`: Character name.<br>`referenceId`: Character id.<br>`concept`: One line, e.g. "demon king, half bear half wolf, boar tusks, topknot, draped in trophies".<br>`shapeDetails`: Sculpted features to lock by name, e.g. "heavy brow, boar tusks, braided beard, prayer beads".<br>`faceSource`: Real face to borrow, e.g. "an American black bear" or "a weathered old fisherman".<br>`bodyCovering`: Body covering in words, e.g. "grey-brown grizzly fur".<br>`extraParts`: Pieces that were never sculpted (armour, props), described. |
| `project_cancel_job` | Stop a background job (or all running jobs without jobId) after the shot it is working on; frames already made stay. |  |
| `project_job_status` | Progress of background generation jobs (frames done / rendering for shot jobs, final results when finished). Batches of more than two items run in the background automatically; pass background: true or wait: true to choose. |  |
| `project_renumber_shots` | Renumber all storyboard shots 1…n in screen order (scene, then shot within the scene), e.g. after scene-by-scene directing appended new numbers. Refuses while any shot is rendering or filming. |  |
| `project_generate_shot_videos` | Film specific shots from their storyboard frames with the selected video model (or the one you pass). The motion prompt is written automatically if a shot has none. Spends provider credits; video can take minutes per shot. | `model`: Optional video model id to switch to first. |
| `project_record_narration` | Record every spoken line that has no recording yet with the narrator voice of the project (the Narrator panel button "Record narrator", without the question). With check: true it only reports how many lines are waiting and spends nothing. Returns { pending, detail, problem }: a problem (no key, a provider error, the spending limit) means the lines recorded so far are kept and the rest is still waiting. Spends the voice provider credits. |  |
| `project_build_soundtrack` | Build the music and sound effects of the shots whose Music is "Build from my cues" (the Filming page button "Build soundtrack from cues"), putting the filmed clips on the Timeline first when they are not there. With check: true it only reports how many shots are waiting. Returns { pending, detail, problem }. Spends the music provider credits, and only runs once the soundtrack was approved to build by itself. |  |
| `project_assemble_rough_cut` | Assemble the rough cut on the Timeline: the filmed shots in shot order, their recordings and subtitles, cross-faded, with music under the narration when the Media Bin has a music file (the Narrator panel button "Assemble rough cut"). With check: true it only reports whether the filmed shots are already on the Timeline. Returns { pending, detail, problem }. |  |
| `project_render_final_video` | Render the Timeline to the final video file with the Export page settings (the Media destination): adds a job to the Export queue, opens the Export page, which renders it, and waits until the job is done. With check: true it only reports whether this timeline was already rendered. Returns { pending, detail, problem }; a failed or cancelled render is a problem. |  |
| `project_generate_reference_image` | Render (or re-render) the image of one character, location, product or prop with the selected image model (or the one you pass). An existing image is used as the base, so instruction can describe a change ("same face, add a leather jacket"). Spends provider credits. | `referenceId`: Reference id.<br>`referenceName`: Reference name (if no id).<br>`instruction`: Optional extra direction appended to the reference prompt.<br>`model`: Optional image model id to switch to first. |
| `project_generate` | Run one of the editor's own generation steps with the models chosen in the app (spends the user's provider credits): concepts (reference images for cast/locations), environment_angles, director_pass (shot list from the script), apply_director_treatment, storyboard_images, storyboard_videos, write_script (from a brief), improve_script. | `task` (required): concepts, environment_angles, director_pass, apply_director_treatment, storyboard_images, storyboard_videos, write_script or improve_script.<br>`limit`: Maximum items to generate (concepts, storyboard images/videos).<br>`environmentName`: Location for environment_angles.<br>`prompt`: Brief for write_script.<br>`instruction`: Direction for improve_script.<br>`length`: Script format for write_script: teaser, trailer, short, feature, commercial, micro-drama, reelshort. |
<!-- END GENERATED: agent-tools -->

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
