# Step 3 — Production bible

Goal: the project's bible, written in the app's own sections, so that
every later shot can point to it by code.
Output: `Projects/<NN_Short_Title>/3_Production_Bible.md`.

## How to do it

1. Copy **Part A** and **Part D** of `PRODUCTION_BIBLE_WORKBOOK.md` into
   the new file. Keep the section headings and numbers exactly
   (`## 3. Project basics`, `## 4. Universe`, …). The checker finds
   sections by these headings.
2. Fill the sections in the order below. For each field, follow the
   matching section of `PRODUCTION_BIBLE_REFERENCE.md`.
3. If a whole section does not apply, keep the heading and write
   `N/A — <why>` under it.
4. Read the niche file again before §4, §7 and §10; most niche rules
   land in those three.

## Section by section

| § | Section | Where the content comes from | What good looks like |
|---|---|---|---|
| 3 | Project basics | Brief | `title`, a two-line `logline`, `selectedStyle` naming look + aspect ratio + palette + light, one `productionFormat`; the optional keys `projectType`, `commercialSubject`, `videoResolution`, `projectLanguage`, `audienceAnalysis`, `plotBeats`, `projectGroup`, `projectSubgroup` (see "Optional parts" below) |
| 4 | Universe | Research | The world's `rules` are things a shot can obey or break. `lookNotes` lists palette, light and what is never shown. Glossary from the research terms table. |
| 5 | Map & Factions | Research | Only if place or power matters to the story; otherwise `N/A — why` plus a one-line `factionsSummary`. The `Regions:` and `Factions:` tables only when the story turns on a world of its own |
| 6 | Places / Environments | Research "things to show" | One production row per place the shots use. `prompt` is a full image prompt for the empty place. One `environmentTimeOfDay` each; a place seen at dawn and at night is two rows. |
| 7 | Characters | Research "things to show" | One block per on-screen character, deity and voice. See the character rules below. |
| 8 | Props & Products | Research "things to show" | Only objects that recur or carry meaning. `propStatePrompt` when the object changes state. |
| 9 | Project-wide look | Brief | `styleWeight` and `midjourneyParams` only if the user gave them; else empty. Film look: the optional §9a, see below |
| 10 | Creative DNA | Brief tone + niche file | All seven values chosen from the allowed lists, plus `notes` with the one or two rules that matter most |
| 13 | Chapters | Step 4 plan | Written now as a plan, corrected after step 4 so the ranges cover every scene exactly once |
| 14 | Research sources | `2_Research.md` | Every source with a real URL, copied over with tags. Sources without a URL stay in the research file only. |
| 15 | Marketing | — | One thumbnail row at least, filled after step 4 |
| D | Reference ID registry | This file | Every code defined above, with the scene it first appears in (filled after step 4) |

## Film look (§9a, optional)

Write `### 9a. Film look (optional)` directly after the §9 block only
when the brief's `filmLook:` line names a look (or the user named one in
the request). With `filmLook: none`, an empty value or no such line,
leave out the whole heading and block.

1. Choose names only from `PRESET_IDS.md`, "Film looks", and copy the id
   or the name exactly. Never guess a name: if nothing in the list fits
   what the user wrote, leave the key blank and say so in the push
   report.
2. One primary look in `filmLook`, from the Complete looks. A second
   look (`filmLookSecondary` with `filmLookSecondaryShare`) only if the
   user asked for one; otherwise leave both blank.
3. Fill `filmLookLayers` only if the user asked for layers (a mist, a
   light leak, a tonal or palette note): at most one per group, up to
   three optical, five in all.
4. Fill `filmLookIntensity` only if the user gave a strength; otherwise
   leave it blank.
5. Write `filmLookLocked: no` and `filmLookSceneAdapt: no` unless the
   user asked for a lock or for scene adaptation.
6. Never put film look words into `selectedStyle` (§3) or any other
   field: the app adds the film look to every picture prompt itself. Do
   not name film stocks, brands or studios in text you write; only the
   keys of 9a carry a look name, copied from the list.

For example, "warm amber with a little mist, light leak, strength 60"
becomes `filmLook: Amber`, `filmLookLayers: Mist; Light Leak` and
`filmLookIntensity: 60`. A shot that must differ from the project look
is handled in step 4 (`filmLookOverride`).

## Optional parts (all blank or left out unless the story needs them)

None of these is expected by the checker; a project without them is
complete. Follow Reference §3 to §10 for the exact form.

- **§3 keys.** `projectType`: leave it as the production format suggests
  (Reference §3 lists the match) and change it only when the film is
  another kind. `commercialSubject`: only for `productionFormat:
  commercial`, otherwise blank. `audienceAnalysis`: two or three lines
  from the brief's `audience`, or blank if the brief says too little.
  `plotBeats`: blank, or the chapters once step 4 has made them.
  `projectGroup`: the brief's niche.
- **World lists** (`subGenre`, the glossary columns, `Regions:`,
  `Factions:`, world-level places in §6, `Custom looks (world):` in §9,
  `lookStyleIds` naming those looks): **only when the story turns on a
  world of its own** (a fantasy, historical or science-fiction setting
  with a map, groups or places that matter). An explainer, a documentary,
  a devotional film or a story in one ordinary place leaves every one of
  them out, keeps `N/A — why` in §5 and leaves `lookStyleIds` blank. At
  most 8 regions, 6 factions, 8 world places and 2 custom looks. A
  faction's `baseRegionId` and a world place's `linkedRegionId` must be
  the name of a region you wrote.
- **Glossary details** (`category`, `details`, `visualCue`, `usage`):
  only for a term that matters to the story. `category` is one of the ten
  in `PRESET_IDS.md`.
- **Coverage zones** (§6 `coverageZones`): only for a place the shots see
  from several sides; three to six short names.
- **Custom personas and persona presets** (§10): only when the brief asks
  for a director style that is not one of the editor's. Usually none.
- **Props** `leaveOut` column: only for an object the picture tends to
  get wrong.

## Character rules (§7)

- Every person, deity or creature seen in more than one shot gets a
  full block, including the nine sheet fields: `backstory`,
  `characterGoals`, `characterArc`, `personalityNotes`, `voiceNotes`,
  `speechStyle`, `gestureNotes`, `doDontRules`, `designNotes`.
- A narrator who is never seen is still a character (`CH-NARRATOR`):
  fill `name`, `description`, `prompt`, `voiceNotes`, `speechStyle`.
- **Say who is speaking: man, woman, boy or girl.** The app reads a
  speaker's `voiceNotes` first and then `description` to decide the
  voice, and it keeps that voice the same in every clip. A narrator who
  is never seen has no picture, so these words are all it has.
  - The word is the **first word** of `voiceNotes` (`Man`, `Woman`,
    `Boy` or `Girl`). The checker warns when it is missing.
  - For `CH-NARRATOR`, use the brief's `narratorVoice`. Write the word
    in both fields: `description: An unseen man who narrates …` and
    `voiceNotes: Man, warm adult voice, unhurried …`.
  - Use exactly one of the four words. "He" or "she" alone does not
    count, and naming two ("a man or a woman") counts as not set.
  - Do not use any of the other three words in those two fields, even
    about someone else ("tells a boy's story"); put that elsewhere.
  - For every other speaking character, start `voiceNotes` with the
    word too ("Woman, elderly, low and slow", "Boy, small, quick").
- Anyone who speaks needs `voiceNotes` and `speechStyle`.
- One character per reference `prompt`, on a plain background, with no
  bystanders or creatures behind. Set `baseAge` and make every age word
  in `description` agree with it (Reference §7); never "ambiguous".
- Write `consistencyLocks` as the locked description of the character:
  step 4 repeats them in every shot that shows the character, so keep
  each lock short and literal and include any mark that must not drift
  (a gem, a scar, a ring).
- `speechStyle` is 2–4 short descriptors separated by commas (pace,
  formality, language). Rules about what the character says or never
  says go in `doDontRules`.
- `consistencyLocks` are short, literal details that must not change, three or four of them and about 12 words in total at most (every shot repeats them inside a picture prompt of 40 words, so two characters with long locks leave no room for the scene):
  "seven-ray gold crown", not "looks regal". Separate the locks with
  semicolons ("seven-ray gold crown; seven white horses"), not commas:
  the app makes one lock for each semicolon, so a comma list becomes one
  long lock and a lock state cannot name a single detail of it. A comma
  inside one lock is fine ("conch, discus, mace, lotus" as one lock).
- In `backstory`, say whether the figure is traditional, historical or
  invented for this film.
- Leave `elevenLabsVoiceId` empty. It is fetched in the app.
- A presence that is felt but never shown (a ghost, a watcher) gets
  a `doDontRules` line saying what it must not look like ("no coat, no
  boots, no face visible"); step 4 repeats it in the shots.
- Background people who appear once need no block; describe them in
  that shot's `description`.
- **One character per person.** When the research or the story shows the
  same person in different clothes or at different ages, write ONE
  character and give them `outfits:` (and `ageVariants:`); never two
  characters for one person (a real draft once wrote "Meera at dawn" and
  "Meera in her festival dress" as two characters).
- **Outfits** (`outfits:`): **only for a character the script dresses in
  more than one distinct costume** (a festival day, a disguise, work
  clothes), at most 3, written as `Name = what is worn | when: note;
  Name = what is worn`. The clothes only (colours, fabric, details), no
  face, hair colour or age. A character who wears one look has the line
  blank. Then write the line under the characters: `Outfits: written in
  the outfits field of each character above.`; with no outfits at all,
  `Outfits: none — each character wears one outfit.` Never write outfits
  as a table. Step 4 names who wears what per shot (`outfitSelections`).
- **`baseReferenceMode`**: `neutral` for a person who changes costumes
  (the base picture is a plain base layer), `outfit` for a creature, a
  uniform or armour, otherwise `auto`. **`characterPerspective`** and
  **`characterBackground`**: `auto` unless the character needs one view
  or a studio colour (lists in `PRESET_IDS.md`).
- **`ageVariants`**: only when the film shows the character at another
  age: `Child = 8; Elder = 72` (each label and age once). Labels the app
  offers: Child, Teen, Young adult, Adult, Middle-aged, Senior. The pictures
  are made in the app. Otherwise blank.
- **`scaleReferenceNote`**: only when size matters to a shot. Leave
  **`useNotesInPrompts`** blank unless the user asked for it.

## Before you move on

- Every code is unique, upper-case, and uses the right prefix.
- No two references share a name.
- Every optional part above is either filled for a reason the story
  gives, or left out. A table with no rows is not written.
- Nothing in the bible states a fact that is not in `2_Research.md`.
