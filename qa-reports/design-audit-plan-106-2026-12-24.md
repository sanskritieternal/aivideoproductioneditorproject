# Design audit (plan 106): what was fixed and what was checked

Date: 2026-12-24. Branch `claude/design-audit` (not pushed, not merged, not released).

## How it was checked

- Automated tests and the typecheck for the build; `npm run build`.
- The page audit (`scripts/audit-ui-pages.mjs`) on the sample project: all eight styles, dark and light, 1600 and 1024 wide; in the Clean style also 1920, 1366 and 1280 wide (a 1920 screen at 150% is 1280) with menus and drawers opened.
- Keyboard: Ctrl+K, Escape, Tab focus, AI Tools open and close, sidebar folding, recording a shortcut.
- Screenshots looked at by eye: the pages and Settings sections in the Clean style. The other seven styles were checked by the audit's measurements only, not by eye.
- Everything ran in a browser against the dev server, not in the packaged desktop app. No AI call was made and nothing was spent.

## Fixed and seen on screen

C3, E1, E5, E6, G2, G3, G4, G6, G8, G9, G12, J1, J3, J11, J12, K2, K3, K5, K6, K7, K9, S2, T5, U7, X7, Y6, Y7, Y8, Y9

- G8 and X7: folding and the find box were used; there is no pinning in the standard sidebar (the single sidebar has it).
- E3: the Program toolbar wraps at 1280 and is not cut.

## Changed and tested, but that state was not seen on screen

These need real content, a running job, a saved key, a dialog or the desktop app. Please treat them as unverified.

C2, C4, C5, C6, C7, E2, E4, G1, G5, G7, G10, G11, J2, J4, J5, J6, J7, J8, J9, J10, J13, K1, K4, K8, S3, S4, S6, S7, S8, T1, T2, T3, T4, T6, T7, U1, U2, U4, U5, U6, U8, W3, W4, W5, W6, W7, W8, W9, X1, X2, X3, X4, X5, X6, Y1, Y2, Y3, Y4, Y5, Y10, Y11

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
