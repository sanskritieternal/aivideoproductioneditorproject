# SYS_SCRIPTGEN_KIT

## What it is for

The rule documents, examples and command-line checker that the app writes to a folder or a Claude skill, so a chat tool or agent can write a film the app can import.

Writes the app's generator rules, niches, structures, styles and extras as a folder of files and as a Claude skill, so an outside AI can make packages the app accepts.

Two build helpers for the Script Generator kit.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SCRIPTGEN_KIT-01 | Write the kit folder and keep files I changed by hand | Fully implemented | KEEP | The kit is built from the Library and the documents, hand-edited files are kept, and a stale kit is noticed. | src/scriptgen/kit/scriptFormatKit.ts:93, 129, 152, src/workspaces/script-generator/KitTab.tsx:81 |
| FT-SYS_SCRIPTGEN_KIT-02 | Download the rules as one skill file or a Claude skill | Fully implemented | KEEP | Both downloads are made from the same documents. | src/scriptgen/kit/kit.ts:153, 196, src/workspaces/script-generator/KitTab.tsx:96-97 |
| FT-SYS_SCRIPTGEN_KIT-03 | Check a film folder from the command line | Partially implemented | IMPROVE | It runs and all three examples pass, but its checks on who speaks no longer find anything. | src/scriptgen/kit/checkCli.ts:31, src/scriptgen/kit/docs/tools/check.mjs:1839-1848 |
| FT-SYS_SCRIPTGEN_KIT-04 | Learn the format from three finished examples | Partially implemented | IMPROVE | They have no errors, but each gives 4 to 7 warnings and they disagree on whether the narrator is listed in a shot. | src/scriptgen/kit/docs/Examples/Cartoon_Robot_Seed_3D/5_Shots.md, src/scriptgen/kit/docs/Examples/README.md |
| FT-SYS_SCRIPTGEN_KIT-05 | Write the kit folder, and write it again by itself when the app or the Library changes | Fully implemented | KEEP | It compares checksums, writes only what changed and keeps files edited by hand. | src/scriptgen/kit/scriptFormatKit.ts:128, src/workspaces/script-generator/kitWriter.ts:46, src/workspaces/script-generator/KitAutoWriter.tsx:17 |
| FT-SYS_SCRIPTGEN_KIT-06 | Make the skill file and the zip with the Claude skill | Fully implemented | KEEP | The files are built from the same master documents, so the three forms agree. | src/scriptgen/kit/zip.ts:1, src/scriptgen/kit/scriptFormatKit.ts:1 |
| FT-SYS_SCRIPTGEN_KIT-07 | List the app's camera, lens, lighting and shot ids for the outside AI | Fully implemented | KEEP | The list is made from app code and cannot fall behind. | src/scriptgen/kit/presetIds.ts:1, src/scriptgen/kit/kit.ts:113 |
| FT-SYS_SCRIPTGEN_KIT-08 | Explain steps 1 to 6 to the outside AI | Partially implemented | IMPROVE | The steps are clear, but the lists of formats and extras are older than the app. | src/scriptgen/kit/docs/workflow/1_Brief.md:29, src/scriptgen/kit/docs/workflow/1_Brief.md:53, src/scriptgen/kit/docs/workflow/6_Extras.md:35 |
| FT-SYS_SCRIPTGEN_KIT-09 | Build the kit checker | Unable to verify | KEEP | Read, not run. | scripts/build-kit-checker.mjs |
| FT-SYS_SCRIPTGEN_KIT-10 | Build the seed data from the generator folder | Partially implemented | IMPROVE | Works with a folder argument; the default path is broken. | scripts/build-script-generator-seed.mjs:9 |

## How data moves

- In: documents in src/scriptgen/kit/docs, the Library, preset ids and the app version. Out: files in the chosen kit folder, a Markdown skill file or a zip. Films written with it come back through the package import or the 'Check a project folder' card.
- In: the master documents in src/scriptgen/kit/docs and the user's Library. Out: about 120 files in the kit folder chosen by the user. The checksums of the last write are kept in the generator settings.
- Reads source or a generator folder and writes generated files.

## Works well, keep

- The app, the kit and the skill are made from one source, and a test checks that the bundled checker is current.
- The checker needs only Node, with clear exit codes.
- The app is the only master; niches, structures and styles are written from the Library.
- A hand-edited kit file is kept and named in the message.
- A failed write is not tried again in a loop.

## In use

- In the probe a Library with 34 niches, 30 structures and 12 social extras gives 123 files.

## Overlaps

- **The preset id list**: Camera moves are typed by hand in two documents Suggestion: Point to the generated PRESET_IDS.md only. (src/scriptgen/kit/docs/PRODUCTION_BIBLE_WORKBOOK.md:349, src/scriptgen/kit/docs/Niches/HOW_TO_ADD_A_NICHE.md:81)

## Missing

- A test that the documents' statements about the importer still match the importer.
- A preview of what will change in the kit folder before it is written.

## Improvements, best first

- Correct the outdated statements listed in the findings.
- Make the three examples free of warnings and alike on the narrator rule.
- Generate the camera movement list from the app's preset table.
- Write the format list and the extras table from app code, as the preset ids already are.
- Remove the old 'instagram' extra from the brief form, or map it to 'instagram-reels'.
- Fix the default path.

## Tests

- Tests cover the layout, the bundle, that examples have no errors, and keeping hand edits. They do not fail on warnings in the examples or on wrong statements in the documents.
- kit.test.ts and scriptFormatKit.test.ts check that written fields are described and that edited files are kept. No test compares the format list or the extras ids in the documents with the app.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0463 | P2 | The checks on who speaks find nothing since shots use the character's name | partly right | src/scriptgen/checker/core.ts:424 |
| F-0682 | P3 | The three shipped examples give warnings and disagree with each other | one reader only | src/scriptgen/kit/docs/Examples/README.md:1 |
| F-0683 | P3 | The kit's documents tell agents things about the app that are no longer true | one reader only | src/scriptgen/kit/docs/PUSH_RULES.md:105 |
| F-0684 | P3 | The kit's guide for outside AI names an extra the app does not have and misses newer ones | one reader only | src/scriptgen/kit/docs/workflow/1_Brief.md:53 |
| F-0729 | P4 | The seed builder's default folder path is broken | one reader only | scripts/build-script-generator-seed.mjs:9 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
