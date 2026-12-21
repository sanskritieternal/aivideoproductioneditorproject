# Checklists, one for each step

Tick every line before you call a step done. They are short on purpose: the step files in `workflow/` say how, the checker says what is wrong. Where a line names a file, that file is in this kit.

## Before step 1: the brief

- [ ] `niche` is the file name of a niche in `Niches/` (without `.md`), or `General`.
- [ ] Every required box has a value: topic, niche, promise, audience, lengthSeconds, secondsPerShot, productionFormat, aspectRatio, narrationLanguage, visualStyle, tone.
- [ ] A value you chose yourself is marked `(default)`.
- [ ] `lengthSeconds` and `secondsPerShot` give a sensible number of shots (length divided by shot length), and the structure of the niche fits that number (`Structures/`).
- [ ] The look (`visualStyle`) names one style from `Visual_Styles/STYLE_LIST.md`, or is your own short line.
- [ ] `extras` names only extras that exist in `Extras/`, or says `none`.
- [ ] The user approved it (unless `approvalMode: run-all`).

## Step 2: research

- [ ] One research question, made from the topic and the promise.
- [ ] Every source has a real link you opened, or is marked for the user to supply. No invented link.
- [ ] Every fact in `Verified facts` cites at least one source, and no fact rests on a source you could not open.
- [ ] `Do not claim` has at least one line.
- [ ] For an invented story: one source `S0` (the story itself), one fact `F1` that says so, and nothing else is needed.

## Step 3: the bible

- [ ] Every section of the bible has content (see `PRODUCTION_BIBLE_WORKBOOK.md`): the world, places, characters, props, director settings, the film look when the brief asks for one.
- [ ] One block for each character. The same person in different clothes or ages is ONE character with outfits, never two.
- [ ] Names are unique: the app links shots to characters, places and props by name.
- [ ] A character's `consistencyLocks` are short (they are repeated in every shot prompt).
- [ ] Section 14 lists only sources with a real link you opened.
- [ ] Everything the research says to show has a block.

## Step 4: script and shots

- [ ] The chapters follow the beats of the structure, in order, with the right share of the running time.
- [ ] Every scene has a slugline in capitals (`INT.`, `EXT.`, `INT./EXT.` or `I/E.`, a place, a time), a place from the bible and characters from the bible.
- [ ] Every speaker is `NARRATOR (V.O.)` or a character name from the bible in capitals, never a code such as `CH-BEE`.
- [ ] Every fact the script states is in the research.
- [ ] Every shot has all its fields (leave a field empty rather than leave the label out), a picture prompt of 40 words or fewer, and ids from `PRESET_IDS.md` (never an invented id).
- [ ] Shot numbers run 1, 2, 3 with no gaps, and the scene digits in the label match the scene.
- [ ] Cards (title, chapter banners, end card) are present where the structure asks for them.

## Step 5: check and package

- [ ] `node tools/check.mjs Projects/<project folder>` shows **0 errors**.
- [ ] Every warning left is understood and written in the push report with its reason.
- [ ] You read the script once as a viewer: it makes sense, nothing is repeated, no fact is stated that the research does not hold.
- [ ] The five files are all there: `1_Brief.md`, `2_Research.md`, `3_Production_Bible.md`, `4_Script.txt`, `5_Shots.md`.

## Step 6: extras (optional)

- [ ] Only the extras the brief asked for are written, each as its own file in `Extras/`.
- [ ] Each fits its platform's limits (see the limits table at the top of its extra), and nothing in `<...>` is left over.
- [ ] A link in an extra is one of the bible's sources.

## Before you hand the project to the app

- [ ] Nothing is pushed or imported until the user says so (`PUSH_RULES.md`).
- [ ] The folder is named `NN_Short_Title` and sits in `Projects/`.
