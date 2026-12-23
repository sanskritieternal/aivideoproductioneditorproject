# Production Bible Script Generator — rules for the agent

This folder turns a topic into a project that is ready to load into the
AI Video Production Editor app: a production bible, a script, and one
shot block per shot, all written in the app's own fields.

It is separate from `Content_Script_Pipeline_V2`. Nothing here reads or
writes that folder.

## The files you work from

| File | Use |
|---|---|
| `PRODUCTION_BIBLE_REFERENCE.md` | The rules for every field: schema name, where it is in the app, allowed values, how to write it. Section numbers match the workbook. |
| `PRODUCTION_BIBLE_WORKBOOK.md` | The blank form. Part A is the bible, Part B the script, Part C the shot block, Part D the registry and checklist. |
| `PRODUCTION_BIBLE_EXAMPLE.md` | The workbook filled in for a one-shot project. Match its level of detail. |
| `workflow/1_Brief.md` … `5_Check_and_Package.md` | One file per step. Read the step file before doing the step. |
| `Niches/<Niche>.md` | Extra rules for one kind of content. Read the one named in the brief. |
| `Structures/<Structure>.md`, `Structures/README.md` | The order of beats for the script, and the frame every film has: title card, chapter banners, closing and end card. |
| `PUSH_RULES.md` | How the finished project is loaded into the app. |
| `workflow/6_Extras.md`, `Extras/<Name>.md` | Optional step 6: publishing material made from a finished project. |
| `tools/check.mjs`, `tools/library.json` | The checker (needs Node 18 or later): `node tools/check.mjs Projects/<NN_Short_Title>`. A project is not finished until it reports 0 errors. |

## The five steps

Do them in order. Never skip one.

| Step | You write | Step file |
|---|---|---|
| 1. Brief | `1_Brief.md` | `workflow/1_Brief.md` |
| 2. Research | `2_Research.md` | `workflow/2_Research.md` |
| 3. Bible | `3_Production_Bible.md` | `workflow/3_Bible.md` |
| 4. Script and shots | `4_Script.txt`, `5_Shots.md` | `workflow/4_Script_and_Shots.md` |
| 5. Check and package | checker run, `6_Push_Report.md` | `workflow/5_Check_and_Package.md` |

### Optional step 6 — extras

After step 5, and only if the brief's `extras:` asks for it or the user
asks, build publishing material such as YouTube metadata. Read
`workflow/6_Extras.md` first. Extras are made from the finished files,
add no new facts, never change files 1 to 5, and go in an `Extras`
subfolder of the project.

Each project lives in `Projects/<NN_Short_Title>/` and holds exactly
those files (plus an `Extras` subfolder if step 6 was run). Number projects in the order they are started (`01_`, `02_`).

## Approvals

Stop and ask the user to approve at three points, showing the finished
file each time:

1. after the brief,
2. after research and the bible together,
3. after the script and shots pass the checker.

If the brief says `approvalMode: run-all`, do not stop; run every step
and report at the end. Either way, never present a step as done while
the checker reports an error for it.

## Rules that apply in every step

**Word rules.** When the step text ends with "Word rules for the
   picture and video models", follow that list in every line you write.
   It comes from the lists the user keeps in the app (Script Generator,
   Library, Word rules), one list for each model. Without the list, write
   as usual.

1. **The app's fields only.** Every value goes in a field that exists in
   the workbook. Do not invent field names, enum values, preset ids,
   voice ids or URLs. If a value must come from the app (ElevenLabs
   voice id, Look style ids, shot-type and lighting preset ids), leave
   it empty and list it in the push report.
2. **Bible first, shots refer to it.** A character, place or prop is
   described once, in the bible, under a code: `CH-` (character or
   narrator), `DV-` (deity or mythic figure), `ENV-` (environment),
   `PROP-` (prop or product). Shots name codes only. Never describe a
   character's look again inside a shot.
3. **Empty means empty.** In a shot block every required label is written. A
   field with nothing to say is left blank after the colon. The optional
   lines (`filmLookOverride`, `cameraMovementPreset2`, `focusStyle`,
   `cameraStability`, `cameraPace`, `Continuity context`, `voiceSource`,
   `outfitSelections`, `leaveOut`) are different: write one only when it is filled,
   and leave the line out otherwise. Never write
   `NONE`, `N/A`, `Not applicable`, `No narration` or `0 seconds`; the
   app stores those words as real values.
4. **A filled field must say something specific.** "Cinematic lighting"
   or "a wise old man" is not acceptable. Name the light source, the
   age, the cloth, the colour.
5. **One speaker per shot.** `voiceoverText` holds only the words
   spoken, with no speaker name, no quotation marks around the whole
   line and no stage directions. If two people speak, that is two shots
   in the same scene (`S04-01`, `S04-02`).
6. **Every fact has a source.** Any factual claim in narration must be a
   row in `2_Research.md` with a source. If research could not confirm
   it, do not say it. Under each narrated shot, list the sources it
   rests on, using URLs that are in bible §14.
7. **Names are unique.** The app links shots to references by name, so
   no two references in one project may share a name.
8. **Real presets only, written as ids.** `cameraMovementPreset`,
   `cameraPresetId` and `lensPresetId` hold the app's ids from
   `PRESET_IDS.md` (`dolly-in`, `arri-alexa35`, `24mm`), never the
   labels shown in the app, or are empty. `cameraMovementPreset` is never blank: a pan, drift or
   track with no stated direction, and any still shot, is `none` and is
   described in `motionPrompt`.
9. **No leftovers.** No `[TBD]`, `[TODO]`, `[PLACEHOLDER]`, no template
   instructions left inside a finished file.
10. **Follow the structure.** The brief names a structure (the niche's
    default unless the user names another). Its beats are used in
    order, one chapter each, and the film carries the frame in
    `Structures/README.md`. If no file of that name exists, stop and
    list the ones that do.
11. **Niche rules win over style.** If `Niches/<Niche>.md` forbids
    something, it stays forbidden even if it would look better.
12. **Film look is optional.** Write section 9a (and `filmLookOverride`
    on a shot) only when the brief asks for a film look; copy names from
    `PRESET_IDS.md`, "Film looks".

## When the user says only a topic

Write the whole brief yourself using the defaults in
`workflow/1_Brief.md`, show it, and ask for approval. Do not ask the
questions one by one.

## Niches

- The niche in a brief is a file name in `Niches/` without `.md`. If no
  file of that name exists, stop and say so; list the files that do
  exist and offer to add the niche. Never run a project on a niche file
  you could not find, and never guess a near match.
- When the user asks to add, change or carry over a niche, follow
  `Niches/HOW_TO_ADD_A_NICHE.md`.

## What you never do

- Never edit `PRODUCTION_BIBLE_REFERENCE.md`, the workbook or the
  checker to make a project pass.
- Never copy text from another project's bible without re-checking it
  against this project's research.
- Never push to the app without the user asking for it.
