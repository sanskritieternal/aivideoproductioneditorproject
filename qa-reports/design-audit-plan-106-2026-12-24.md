# Design audit (plan 106): what was fixed and what was checked

Date: 2026-12-24. Branch `claude/design-audit` (not pushed, not merged, not released).

## How it was checked

- Automated tests and the typecheck for the build; `npm run build`.
- The page audit (`scripts/audit-ui-pages.mjs`) on the sample project: all eight styles, dark and light, 1600 and 1024 wide; in the Clean style also 1920, 1366 and 1280 wide (a 1920 screen at 150% is 1280) with menus and drawers opened.
- Keyboard: Ctrl+K, Escape, Tab focus, AI Tools open and close, sidebar folding, recording a shortcut.
- Screenshots looked at by eye: the pages and Settings sections in the Clean style. The other seven styles were checked by the audit's measurements only, not by eye.
- Everything ran in a browser against the dev server, not in the packaged desktop app. No AI call was made and nothing was spent.

## Fixed and seen on screen

C2, C3, C4, C5, C6, C7, E1, E2, E4, E5, E6, G1, G2, G3, G4, G5, G6, G7, G8, G9, G10, G11, G12, J1, J2, J3, J4, J5, J6, J7, J8, J9, J10, J11, J12, J13, K1, K2, K3, K4, K5, K6, K7, K8, K9, S2, S3, S4, S6, S7, S8, T1, T2, T3, T4, T5, T6, T7, U1, U2, U4, U5, U6, U7, U8, W3, W4, W5, W6, W7, W8, W9, X1, X2, X3, X4, X5, X6, X7, Y1, Y2, Y3, Y4, Y5, Y6, Y7, Y8, Y9, Y10, Y11

- G8 and X7: folding and the find box were used; there is no pinning in the standard sidebar (the single sidebar has it).
- E3: the Program toolbar wraps at 1280 and is not cut.

## Changed and tested, but that state was not seen on screen

These need real content, a running job, a saved key, a dialog or the desktop app. Please treat them as unverified.

None left: see "Fourth check" below.

## Not fixed

- W2 (the Beats panel shown twice): not reproduced. The code draws one Beats panel per step. A run with beats was not opened on screen.

## Needed no change

- Already fixed before this work: C1, S1, S5, U3, W1.
- S9: the Lens icon and label were already there.

## Found while checking, and fixed

- An unavailable choice in a searchable dropdown faded its reason too (part of Y5).
- The Research page cut off its left column between 1280 and 1500 wide.
- A dropdown on Setup could sit under the panel beside it.

## Left as it is

- The low-contrast word "there" the audit reports on Export is the sample word of the subtitle style previews, in each style's own colours.
- The audit still reports the Video model list on Setup as covered at 1600x1000. It opens below the bottom of the window and is reached by scrolling.
- In the Edit page's Project panel, the "Markers" tab name is cut at 1280 wide. It was not part of the audit.

## Decisions made

The defaults in plan 106's table of small choices, plus: 13 px smallest text; a confirmation before an unlimited Autonomous run; the subtitle previews keep their colours.

## Before and after pictures

Setup, Wizard, Concept, Storyboard, Composite, Sound and Upscale, light and dark: `before-after-light-1.png` and `before-after-dark-1.png`, sent with the report (left column before, right column after). "Before" is main at 4.0.8.

## Second check, in the packaged test copy (2026-12-24)

A sample film in a scratch folder, an empty profile, no API keys, nothing generated.

Missed the first time, now fixed and seen (APP-1086):

- U2: every "off" switch was invisible in the light theme (white on white).
- S4: Setup listed 2.39:1 twice.
- G10: Mac key signs on Import, Images and some editor tooltips; "Strg+" on Photo.
- G11: Team still showed the old date format.
- J10: two back links on World.
- U1: the "no spending limit" question started on "Start without a limit", so Enter started the run. It now starts on Cancel.

The tooltips on the Fusion and mixer views were changed but not seen.

Then fixed and seen (APP-1087): the wide frames read 2.35:1 and 2.39:1 (seen on Images and Video; Nodes and Bulk queue use the same function, not seen), and K8: the four Reel Maker file pickers are now the app's own upload buttons (all four seen, the picker dialog opened on one).

While checking, the test script once connected to another session's test window (the installed app with its own scratch profile, same debugging port). Your own data was not touched; that session re-ran its checks.

Counts now: 52 seen on screen (including E3), 39 tested in code only, 6 needed no change, 1 not reproduced. Seen only in part: Y10 (the Photo dialog, not Composite), G7 (a few pages), T6 (the colour was measured), and the Reel Maker file pickers (only one was clicked).

## Third check, in the packaged test copy (2026-12-24)

Sample material only: a Script Generator run restored from the built-in test film, a many-scene copy of the sample film, a picture and a tone on the timeline. No key, no model call.

Seen now: G5, J8, K4, S7, S8, T1, T2, T3, T4, U5, U6, U8, W3, W4, W5, W6, W7, W8, W9, X1, X2, X3, X4, X5, X6, Y2, Y3, Y11.

Seen only in part: W3 (the Summary column; no Banner column in the sample), X3 (track badges and key hints; no failed export to show "Error"), Y2 (the "..." button, its menu not opened).

Faults found and fixed (APP-1088): German "Zeit" and "S-Kurve" (and two preset messages), the Fusion hint over the node, "9:16 Microdrama" in Simple mode only, emoji on three built-in Moodboard boards.

Still not seen, and why: C2 (only when scrolled; normal sticky bar), C7 (needs a model that is no longer listed), E4 (needs export jobs), G1 and J2 (need an Autonomous run), J4 (needs a missing picture), J6 (needs an installed plugin), K1 (needs a rejected key), T7 (the empty-shot state was not set up), U4 (needs an item with no price), Y5 (no unavailable choice appeared).

Counts now: 80 seen on screen (including E3), 11 tested in code only, 6 needed no change, 1 not reproduced.

## Fourth check: the states that had not been set up (2026-12-24)

Sample material only, in the packaged test copy. No paid call and nothing generated.

| Finding | How the state was made | Seen |
| --- | --- | --- |
| G1, J2 | An Autonomous run on a sample project, paused before each step, then stopped | Projects, Dashboard and Activity agree; Generate stays unlocked; "above" |
| K1 | A made-up ElevenLabs key | The plain message with Open Settings. A local stand-in for ElevenLabs was not used, so the made-up key probably reached ElevenLabs |
| E4, X3 | Two real local renders and one with its source moved away | "Finished" and "Error" badges readable |
| J4 | A card's picture pointed at a missing file | The reason shows |
| J6 | A plugin record for the featured pack | "Installed" |
| C7, U4 | A made-up picture endpoint | The model's name; "plus 18 items with unknown price" |
| T7 | A project with empty shots | Collapsed, "Nothing yet"; placeholders readable |
| Y5 | One model switched off in Settings | Its reason is not faded |
| Y2, W3 | The assistant popup; a run with spoken cards | "···" menu; Banner and Summary wrap |
| C2 | The Concept page | At the top the bar covers nothing; scrolled, it is an ordinary sticky bar |

Faults found and fixed (APP-1089): Projects still said "waiting for you" after Stop; a model on your own endpoint was priced from a listed model with the same name; "Prompt for ep-..." showed the raw ID; "Rendern" on the export queue; the library's missing-picture text was under the type label.

Found here and fixed afterwards (APP-1090): a damaged picture on the timeline made the FFmpeg render run without end, and Cancel did not stop it. It was there before this branch. A damaged picture now stops the export with its name, and Cancel works after leaving the Export page.

Counts now: 91 seen on screen (E3 included), 0 tested in code only, 6 needed no change, 1 not reproduced.

## Release 4.0.11 on this PC

Seen in the rebuilt test copy: the damaged-picture stop for a timeline picture, an image overlay and a brand logo; Cancel after leaving Export, from the DaVinci layout and from an assistant command.

Seen in the installed app (own scratch profile, copies of two real projects): both open; Project work, Images, Video, Edit and Export show without console errors; one storyboard picture from one copy exported to MP4. The two original project files are unchanged.

Not checked: the installed app with your own profile and saved keys; a real video clip from your projects in an export.
