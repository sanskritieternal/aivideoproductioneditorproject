# How to add a niche

A niche is one notes file in this folder. Adding a niche means adding
one file; nothing else in the generator changes. The file name without
`.md` is the niche name used in a request (`Niche: Astrology`).

A niche file holds only what is special to that kind of content. The
app's format is never repeated in it.

## For you — by hand

1. Copy `_TEMPLATE.md` in this folder.
2. Rename the copy: English letters, numbers and underscores, no spaces
   (`Astrology.md`, `Kids_Science.md`).
3. Fill the eight parts below. Delete every `<...>` hint.
4. Save. The niche is available at once.
5. Test it with a short project:
   "New project. Topic: <topic>. Niche: <name>. 60 seconds."
6. Read the result. Where it broke a rule you care about, add or
   sharpen that rule in the niche file.
7. Add a line to `CHANGELOG.md`.

To change a niche, edit its file. To remove one, delete its file.
Projects already made are not affected.

## For you — by asking the agent

Paste this with your own answers. Only the name and topics are required.

```
Add a new niche.
Name:
Topics it covers:
Must always:
Must never:
Sources I trust most:
Disclaimer needed for:
Ask me first about:
Look and tone:
```

To reuse a niche from Content Pipeline V2, say "carry the rules over
from V2" and name the V2 folder.

## The eight parts

Keep the headings exactly as in `_TEMPLATE.md`. Aim for 40 to 80 lines.

| Part | What to write |
|---|---|
| Use this file when | One or two lines on which topics belong here |
| Must | Three to six rules the content always follows |
| Never | Three to six things the content never does or shows |
| Research | Source order, and what needs stricter sourcing |
| Bible | What §4 Universe, §7 Characters, §8 Props and §10 Creative DNA must contain |
| Script and shots | First line: the default structure, a file name from `Structures/`. Then tone, language, framing and camera rules |
| Disclaimers | When one is required, with the exact wording |
| Stop and ask the user first | Topics too sensitive to run without the user's decision |

End with `## Checklist before finishing`: every Must and Never as a
`- [ ]` line the agent can answer yes or no.

A good rule names something a shot or a sentence can obey or break,
says what to do as well as what to avoid, and does not repeat a rule
that is already in `CLAUDE.md`.

## Allowed values

Creative DNA defaults in the Bible part use only these:

| Field | Allowed values |
|---|---|
| directorMode | intimate, prestige, kinetic, dreamlike, documentary, comic, product_hero |
| emotionalVector | restrained, tender, charged, anxious, triumphant |
| pacingMode | slow_burn, measured, urgent, hyper_cut |
| characterEnergy | stoic, playful, authoritative, chaotic, vulnerable, magnetic |
| cameraBehavior | locked, gliding, handheld, aggressive |
| editRhythm | invisible, motivated, music_led, trailer |
| lightingIntent | natural, contrast, golden, neon, studio |

Camera moves, if the niche limits them, are written as the app's ids
(full table in `PRESET_IDS.md`): none, zoom-in, zoom-out, pan-left,
pan-right, pan-up, pan-down, tilt-up, tilt-down, dolly-in, dolly-out,
truck-left, truck-right, orbit, handheld, camera-shake.

Code prefixes are fixed: `CH-`, `DV-`, `ENV-`, `PROP-`. A niche file may
say which figures count as `DV-`; it cannot add a prefix.

## For the agent — when asked to add or change a niche

1. Check `Niches/` first. If a file for this niche exists, say so and
   ask whether to change it; do not create a second file.
2. Choose the file name: the user's name for the niche, in English
   letters, numbers and underscores, no spaces.
3. Start from `_TEMPLATE.md`. Keep all eight headings and the checklist.
4. Fill each part from what the user gave. Where the user gave nothing,
   propose a line and end it with "(suggested, please confirm)". Never
   present a proposed rule as the user's own.
5. If the user says to carry rules over from Content Pipeline V2, read
   that niche's `CLAUDE.md` in the V2 folder and take its integrity
   rule, source priority, disclaimer rule, autonomy scope and
   high-sensitivity list. Do not change anything in the V2 folder.
6. Use only the allowed values above. Do not repeat rules from
   `CLAUDE.md` or the workbook.
7. Show the whole file to the user and wait for a yes before saving.
   After a yes, remove the "(suggested, please confirm)" marks from the
   lines the user accepted.
8. Save it, add a line to `CHANGELOG.md`, and offer a 60-second test
   project in the new niche.

When changing an existing niche, show the lines that will change, wait
for a yes, save, and record it in `CHANGELOG.md`.

## Before first use

- [ ] File is in `Niches/`, name has no spaces
- [ ] All eight headings and the checklist are present
- [ ] No `<...>` hints left
- [ ] Every Must and Never is in the checklist
- [ ] Disclaimer wording written in full
- [ ] Creative DNA values are from the allowed list
- [ ] A short test project passed `node tools/check.mjs`

The checker tests the app format, not niche rules. Niche rules are
checked by the agent against the file's checklist and by you.
