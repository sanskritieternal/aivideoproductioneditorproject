# Step 5 — Check and package

Goal: prove the project is correct and hand it over ready to load.

## 5a. Run the checker

```
node tools/check.mjs Projects/<NN_Short_Title>
```

Fix every `ERROR` in the project files and run it again until it prints
`0 errors`. Read each `warning` and either fix it or explain it in the push
report. Never change the checker, the reference or the workbook to make
an error go away.

**Film look warnings.** A project with a bible §9a gets warnings that
start `3_Production_Bible.md §9a: ` when a film look cannot be read: a
look that is not a known Complete look (`filmLook`, `filmLookSecondary`),
a layer that is not a layer look, a share outside 10 to 50 or without a
secondary look, an intensity that is not a number from 0 to 100, a lock
or scene-adapt value that is not `yes` or `no`, or a shot's
`filmLookOverride` that is not `off` or `strength N` with a reason after
a bar. They are warnings, not errors, but the app's importer leaves
that part out. Fix them by copying the names from `PRESET_IDS.md`, "Film
looks", and run the checker again. A project with no 9a gets none.

If you cannot run commands, say so plainly and ask the user to
run `node tools/check.mjs Projects/<NN_Short_Title>` themselves (or drag the
project folder onto `tools\check.bat`) and paste you the result.

## 5b. Read it once as a viewer

The checker cannot judge sense. Read `4_Script.txt` top to bottom and
confirm:

- the beats come in the structure's order and each does what its
  structure file says it must;
- the hook is answered by the end;
- no fact appears that is not in `2_Research.md`;
- every disputed point is presented the way the research file says;
- the niche file's rules are met (run its checklist);
- a character looks and sounds the same in the first and last shot.

## 5c. Write `6_Push_Report.md`

```
# Push report — <project title>

Checked on: <date>   Result: <N> shots in <M> scenes, 0 errors, <K> warnings

## Warnings left in place, and why
- …

## To set in the app by hand (no agent path)
- ElevenLabs voice for each speaking character: <list>
- Look style ids, shot-type and lighting presets, moodboard: <list>
  (camera, lens and camera movement are ids in `5_Shots.md` and need no
  hand-setting)
- Timeline, transitions, music and sound cues

## Structure
<structure name>; beat → chapter(s) → scenes → seconds, one line each

## Cards to proof-read
<shot label — card kind — the exact text; one line each. After the
images are made, compare each card with this list. With cardNarration: on,
add the spoken line after the text, so the voice can be checked too.>

## Open items from research
- …

## Push order
See PUSH_RULES.md.
```

## 5d. Push only when asked

Loading the project into the app is a separate action. Do it only when
the user asks, and follow `PUSH_RULES.md`.
