# Push rules — loading a finished project into the app

A push is done only when the user asks for it, and only for a project
whose checker run reports 0 errors. It needs a session in which the
app's `ai-video-studio` MCP server is connected.

## First choice: import the whole folder

The app now has `project_import_package`, which reads a project folder's
written files and merges them into the open project in one call. Use it
before anything else.

1. Open or create the target project in the app, and switch the
   **Scene Wall** on in the Storyboard step before importing. With the
   wall off, the chapters in bible §13 are counted but not saved.
2. Call `project_import_package` with `folderPath` set to the project
   folder and **no** `apply`. This is a preview; nothing changes.
3. Read the preview: which file was read as what, the counts to be
   created or updated, and every warning. The counts must match the
   checker's (shots, scenes, references, sources, chapters).
4. If there are warnings, do not apply. Report them to the user. Fix the
   project files only where the warning shows a real format mistake;
   never change files just to silence the importer.
5. When the preview is clean, call it again with `apply: true`.
6. Verify as in rule 6 below, and record it in `6_Push_Report.md`.

Tested on 2026-11-18 with `Projects/02_Ekadashi`, first with labels and
then again with preset ids (results in `TEST_RESULTS.md`):

- The importer recognises `1_Brief.md`, `2_Research.md`,
  `3_Production_Bible.md`, `4_Script.txt` and `5_Shots.md` by name.
- Counts matched the checker exactly, and `CH-`, `DV-`, `ENV-` and
  `PROP-` codes were all accepted and turned into linked references.
- The tool reads `.md`, `.markdown`, `.txt` and `.fountain` files in
  `folderPath`; it also accepts `paths` (single files) and `files`
  (`name` + `text` inline) when it cannot be given a path. The file name
  decides what a file is read as. `replaceShots: true` drops shots the
  package does not list (the listed ones keep their pictures and clips);
  not yet tested from here.
- Any other `.md` or `.txt` file in the folder is skipped with a
  warning. `6_Push_Report.md` is left out quietly by the app from 2026-11-26
  on (older builds warn about it, and that warning is expected). Any other
  warning is not expected.
- The importer is the only route that carries the character sheet,
  consistency locks, prop state and environment time of day. The live
  `project_upsert_reference` tool does not accept those fields.

Presets: the shot files hold the app's ids for camera movement, camera
and lens (`PRESET_IDS.md`), so these now arrive set. After an import,
open one shot in Storyboard and one in Filming and confirm the camera,
lens and movement shown are the ones in the file.

Film look: a project whose bible has a section 9a asks the app for a
film look, and the importer reads its keys. A look it cannot read (a
misspelled name, a layer of the wrong kind, a number out of range) is
reported as a warning and left out, so a project that asks for a film
look should preview clean; fix the names from `PRESET_IDS.md`, "Film
looks". After apply, check that the Film look panel (or
`project_get_film_look`) shows the primary look, layers and intensity
written in 9a. A project whose film look is already locked in the app
keeps its own; the importer says so, and that is not a mistake in the
files. A project with no 9a changes no film look.

Optional package parts (GEN-043): the importer also reads the parts
below. Each is written only when filled, so a project without them is
unchanged and previews as before. A value outside the app's lists is
**said** in the preview's warnings, not dropped silently, except where
the table says the importer is silent; in that case the checker is the
only guard, so run it first.

| Part of the files | What the import does | What it reports |
|---|---|---|
| Bible §3 `projectType`, `commercialSubject` | Sets the Script page's length type and commercial subject | A value outside the lists: "`projectType "x"` is not one of ..., so it was not imported" |
| §3 `audienceAnalysis`, `plotBeats`, `projectGroup`, `projectSubgroup`; §4 `subGenre` | Set as written | Nothing |
| §4 glossary columns `category`, `details`, `visualCue`, `usage` | Added to the term | A `category` outside the ten: the term is kept without it |
| §4 `lookStyleIds` | Labels of custom looks (§9) become their ids | Nothing for a name that is not a custom look; the editor leaves it out of picture prompts |
| §5 `Regions:` and `Factions:` tables | Become the World page's regions and factions | A region `kind` outside the list ("the editor's default was used"); a faction `baseRegionId` that is not a region of the file ("not linked") |
| §6 world-level table (no `id` column) | Becomes the World page's places | A `containerType` outside the list; a `linkedRegionId` that is not a region of the file |
| §6 production table `coverageZones` | Sets the environment's named coverage areas (split at semicolons) | Nothing |
| §7 `outfits` | Creates the character's outfits (matched by name, so a re-import updates them) | An entry that does not fit "Name = what is worn \| when: note", or repeats a name: "was not imported"; the rest are kept. The 3-outfit limit is the generator's rule, not the importer's |
| §7 `ageVariants` | Creates the age variants (label and age; pictures are made in the app) | An entry that is not "Label = age" (1 to 110), or repeats a label or an age |
| §7 `baseReferenceMode`, `characterPerspective`, `characterBackground`, `useNotesInPrompts`, `scaleReferenceNote` | Set as written | A framing value outside its list, or `useNotesInPrompts` other than true or false: "was not imported" |
| §8 `leaveOut` column | Sets the prop's leave-out line | Nothing |
| §9 `Custom looks (world):` | Adds the looks (matched by label); a row without a `prompt` is skipped | Nothing |
| §10 `Custom personas:`, `Persona presets:` | Merged into the project's personas (by `id`) and presets (by label) | Nothing: the ids inside a preset are not checked |
| Shot `Continuity context` | `Force On` and `Force Off` set the shot's continuity switch; `Auto` is accepted and needs nothing | Any other word: "is not Auto, Force On or Force Off, so it was not imported" |
| Shot `leaveOut` | Stored as written on the shot; the app adds it to the shot's picture prompt as "Do not include: ..." (leading "no" or "without" dropped). The preview counts the shots that have one (since APP-248) | An older app: "leaveOut was not read" |
| Shot `voiceSource` | Sets who speaks the line | A value outside auto, model, provider, none |
| Shot `outfitSelections` | Names become ids once the characters and their outfits exist (the bible is read first) | A choice not in the form "Character = Outfit"; a character with no outfit of that name: "the choice was not imported" |
| Shot `cameraMovementPreset2`, `focusStyle`, `cameraStability`, `cameraPace`, `directorPersonaOverride` | Stored as written | A wrong id: "<field> \"<value>\" is not one of ..., so the editor will ignore it" (app 3.2.196 and later; the editor still ignores the value). A persona defined in the package's §10 is accepted. The checker still reports a wrong id as an error, so run it first |
| Shot `visualTriggers`, `creativeDNAOverride` | Set as written | A DNA field or value outside §10's lists (app 3.2.196 and later): the wrong pair is named in the preview ("creativeDNAOverride \"cameraBehavior: sleepy\" was left out") and left out; the shot and its other values still import. Before 3.2.196 the importer skipped the whole shot and said so only after apply |
| Shot `transitionOut.duration` | Joins the planned transition note ("cross fade, 1.5 s") | Nothing |

After apply, spot-check what the project used: open a character with
outfits (Concept → Characters → Outfits and Ages), a shot with
`outfitSelections` (Storyboard → Wardrobe Override) and a shot with
`focusStyle` or `cameraPace` (Filming). Not yet checked live from this
generator (see `TEST_CHECKLIST.md`, part G).

When section 7 holds **any table**, the importer prints "Section 7 has a table, which the import does not read. Outfits go in each character's block as one line: outfits: ..." (app 3.2.196 and later; before, it said "Outfits are not imported yet"). Since the outfits are a
line in the character block, a project written to the current rules has
no such table; if the warning appears, a table was left in section 7
(older workbooks had an Outfits table there) and it can be removed.

Three things the importer does **not** do yet:

1. **Chapters.** With the Scene Wall on, the importer saves the
   chapters as reels, but they are added after the wall's own "Reel 1…"
   groups of 20 scenes and the scenes stay assigned to those. Assign
   scenes to the chapter reels in the app, or leave the auto reels.
   The chapter name is not the cause: "Chapter N: Title" and
   "Batch NN — Scenes X-Y" were both imported. Keep "Chapter N: Title".
   Each re-import adds the chapter reels again, so import chapters once.
2. **Per-shot sources.** Only the project-wide source list is imported.
3. **Clearing a movement.** `cameraMovementPreset: none` is skipped. On
   a re-import, a shot that held another movement keeps it.

Never build or edit the app's `project.json` by hand. The importer, or
the per-tool order below, is the only way a project goes in. A project
that was hand-built earlier is refreshed by importing over it; the
import keeps images already generated.

If the tool is not present in the session, or the preview cannot place
the files, fall back to the per-tool order below.

## Order (per-tool fallback)

Push in this order. Later steps link to earlier ones by name.

| # | Tool | Source |
|---|---|---|
| 1 | `project_update_story` | Bible §3 (title, logline, style, format, persona) and the whole of `4_Script.txt` as `script` |
| 2 | `project_update_world` | Bible §4 Universe, §5 Map & Factions, §6 world-level places, glossary |
| 3 | `project_upsert_reference` | Bible §6 production environments, §7 characters, §8 props — one call per reference |
| 4 | `project_upsert_outfits` | Bible §7 outfits, if any |
| 5 | `project_update_creative_dna` | Bible §10 |
| 6 | `project_upsert_research_sources` | Bible §14 |
| 7 | `project_upsert_reels` | Bible §13 chapters |
| 8 | `project_upsert_shots` | `5_Shots.md`, in shot order |
| 9 | `project_upsert_extra_assets` | Bible §15 |

## Rules

1. **Read the live field list first.** Before pushing, read the input
   schema of `project_upsert_shots` and `project_upsert_reference` in
   the connected session. The app build decides which fields the tools
   accept, and it has changed between builds.
2. **Write all, push what fits.** The project files always carry every
   field. For each field: if the live tool accepts it, send it as that
   field. If not, fold it into the shot's `description` as a labelled
   line — `VOICEOVER (<speakerType>, <speaker name>): …`, `MOTION: …`,
   `CAMERA MOVE: …`, `CAMERA / LENS: …`, `KEY MESSAGE: …`,
   `DNA OVERRIDE: …`, `NOTES: …`. For references, fold sheet and voice
   content into `description` / `consistencyNotes`. Never send one
   value in both places.
3. **Codes become names.** The app links a shot to its references by
   name. Convert every `ENV-` / `CH-` / `DV-` / `PROP-` code in
   `environment`, `characters` and `products` to that reference's `name`,
   using the registry in Part D of the bible. `voiceCharacterName` is already
   a name: it is checked against the registry and sent as written.
4. **Empty stays empty.** Omit an empty field or send an empty list.
   Never send `NONE`, `N/A` or `0` in its place.
5. **Script before shots.** The script must be in the app before any
   shot, with one slugline per scene, so the app's scene numbers equal
   `sceneNumber`.
6. **Verify after.** List the shots back from the app and confirm the
   count, and that the number of shots with narration matches
   `5_Shots.md`, whether as fields or as folded lines.
7. **Record it.** Add a "Pushed on" section to `6_Push_Report.md`:
   date, what was sent as fields, what was folded, what failed.

## What was observed on 2026-11-17

The app's own format document (copy received 2026-11-18) says these
tools now accept the full field set, including voiceover, camera and
lens presets, camera movement, Creative DNA override and the character
sheet fields. That has not been re-checked live from this generator, so
rule 1 still applies: read the live field list before pushing.


On the build checked that day, `project_upsert_shots` accepted only:
`shot`, `sceneNumber`, `sceneShotNumber`, `shotLabel`, `sceneSlugline`,
`environment`, `characters[]`, `products[]`, `prompt`, `description`,
`cameraAngle`, `cameraPitch`, `cameraYaw`, `visualTriggers[]`, image and
video paths, `resetContinuity`, `replace`.

`project_upsert_reference` accepted only: `id`, `name`, `type`,
`description`, `prompt`, `tags[]`, `consistencyNotes`,
`baseReferenceMode`, `perspective`, `background`, image paths.

A saved project from the same day nevertheless held `voiceoverText`,
`motionPrompt` and `keyMessage` on some shots, so another path writes
them. Treat the lists above as a starting expectation, not a fact.

## Always set by hand in the app

ElevenLabs voices (Fetch Voices), the pictures of age variants (the
labels and ages come in through the files), moodboard, built-in Look
style picks (the labels of the file's own custom looks do come in),
timeline and transitions, Scene Map, Set Design, Sound, Avatar. The
narrator's `voiceOnly` flag (a voice heard but never shown: the app then
skips its base picture and never attaches it to a shot). It is not a
package field (December 15 appendix, `ReferenceItem`), so set it on
CH-NARRATOR by hand, if the app shows the flag. The voice profile
(`voiceProfile`, the locked voice on the Voice page) and the reference
priority (`priority`, 1 to 5, default 3) are also set by hand in the app;
they are not package fields.
