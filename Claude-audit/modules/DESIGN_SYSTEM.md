# DESIGN_SYSTEM

## What it is for

Remembers and applies the chosen design style of the app.

The named visual styles, their colour tokens and the stylesheet built from them.

Show the app's colours and controls.

The app-wide stylesheet index.css: colour, type and spacing tokens, dark and light themes, shared buttons, inputs, menus, notices and dialogs, and the layout rules of many pages.

Tailwind setup and one-time theme codemods.

DESIGN.md describes tokens, buttons, layout and the project step pattern.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-DESIGN_SYSTEM-01 | Choose the design style | Fully implemented | KEEP | The choice is stored and applied at once. | src/services/designStyle.ts:7, src/services/designStyle.ts:29, src/workspaces/DesignSystemWorkspace.tsx |
| FT-DESIGN_SYSTEM-02 | Pick a visual style (Calm default, Vivid, Studio, Clean, Cinematic, Blocks, Playful, Classic) in dark or light | Fully implemented | KEEP | The choice is saved and the generated stylesheet is applied to the page. | src/config/designStyles.ts:45-317, src/services/designStyle.ts:8-37 |
| FT-DESIGN_SYSTEM-03 | Colour-coded kinds of work in the Vivid style | Fully implemented | KEEP | Page colour comes from the page id, else its sidebar group. | src/config/pageHues.ts:1-22, src/config/pageColour.ts:1-10 |
| FT-DESIGN_SYSTEM-04 | Try theme and style choices and sample controls | Fully implemented | KEEP | Read in full. | src/workspaces/DesignSystemWorkspace.tsx |
| FT-DESIGN_SYSTEM-05 | Switch between dark and light theme | Fully implemented | KEEP | The choice is applied to the page body and saved in local storage. | index.css:6, index.css:360, src/App.tsx:722-733, src/App.tsx:2959-2961, src/components/Header.tsx:459 |
| FT-DESIGN_SYSTEM-06 | Choose a design style (Calm, Vivid, Classic) | Unable to verify | KEEP | The switch sets body data-style; the style definitions and page were not in this reading list. | src/services/designStyle.ts:34-39, src/workspaces/DesignSystemWorkspace.tsx:5 |
| FT-DESIGN_SYSTEM-07 | Use consistent buttons, toggles, segmented choices, menus and fields | Fully implemented | IMPROVE | Shared classes exist and a test keeps them defined once; small sizes and a few colours need fixing. | index.css:754-780, index.css:5579-5600, src/config/designTokens.test.ts |
| FT-DESIGN_SYSTEM-08 | Read small notes and labels comfortably | Partially implemented | IMPROVE | The 13 px floor holds only on windows 1800 px wide or more. | index.css:11-12, index.css:5579-5581, index.css:8389 |
| FT-DESIGN_SYSTEM-09 | See notices and confirmation dialogs inside the app | Fully implemented | KEEP | Styles for the in-app notice and confirm host sit above other overlays (the host component was not read). | index.css:8249-8270 |
| FT-DESIGN_SYSTEM-10 | Work with the keyboard and with reduced motion | Fully implemented | KEEP | A global focus ring and a reduced-motion rule are present. | index.css:8100-8115 |
| FT-DESIGN_SYSTEM-11 | Use the app on narrower windows | Partially implemented | IMPROVE | Panels reflow or scroll, but the Asset Library inspector is simply hidden. | index.css:5822, index.css:8246-8248, electron/main.js:152 |
| FT-DESIGN_SYSTEM-12 | Map token colours into Tailwind | Fully implemented | KEEP | Scans only the editor page and src. | tailwind.config.cjs:1 |
| FT-DESIGN_SYSTEM-13 | Rewrite old colour classes and generate Pro light themes | Deprecated | REMOVE | One-time codemods that rewrite source files in place; keeping them invites an accidental rerun. | scripts/migrate-theme-classes.mjs:1, scripts/migrate-pro-css.py:1, scripts/migrate-wash.py:1, scripts/gen-pro-light-themes.py:1, scripts/prune-dead-theme-overrides.py:1 |
| FT-DESIGN_SYSTEM-14 | Follow one written set of design rules | Partially implemented | IMPROVE | Token limits are tested, but the step list is outdated. | DESIGN.md:204, src/config/designTokens.test.ts |

## How data moves

- One value in local storage, applied to the page root.
- Style id is read from and written to localStorage (ui_style_v1); tokens become CSS variables in a style element.
- Tokens to screen; theme choice goes to App.
- Theme and design style are read from local storage, set as data attributes on the page body, and select token values in index.css. Fonts come from src/styles/bundledFonts.css. Nothing else is saved.
- The codemods read CSS and TSX files and write them back.
- Document only; the app takes colours from tokens in code.

## Works well, keep

- Very small and in one place
- Screens and HTML samples use the same token values.
- Reads from the app
- Colours, type sizes and spacing are tokens with separate dark and light values.
- Tests check the text floor in declarations, shared button definitions, !important growth, DESIGN.md colour agreement and page scrolling; all 9 designTokens tests passed here.
- Visible keyboard focus and reduced-motion support.
- Fonts are bundled, so the look does not depend on the internet.
- Colours are defined through tokens
- Limits are enforced by a test that only goes down

## In use

- Ctrl plus, minus and 0 are swallowed and zoom is reset to 100%.
- Below 1100 px the root text size drops to 14 px and some panels hide.

## Missing

- A text size or interface scale setting; keyboard zoom is blocked.
- A test that computes real pixel sizes and finds undefined colour variables.
- A preview mode in the codemods

## Improvements, best first

- None found
- None needed from this read
- Make the 13 px floor absolute.
- Define or replace --app-surface-inset, --app-warn and --app-text-muted.
- Move fixed status colours to theme tokens.
- Over time, split the 9,000-line stylesheet by page so later overrides are easier to follow.
- Archive the finished codemods
- Update the step list to include Setup and Publishing

## Tests

- No own test file seen.
- designStyles and designTokens tests exist (names only checked).
- src/config has designTokens, cssSanity, designStyles, themeScope, singleSidebar, skipLink and workspaceNav tests (only designTokens was run). They do not cover computed font sizes, undefined variables or contrast of the fixed colours.
- designTokens.test.ts covers token use, not the prose.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0169 | P2 | Dashboard and Design system guides name the wrong default style | confirmed | docs/pages/PAGE_DESIGN_SYSTEM.md:24 |
| F-0170 | P2 | Small text is 12.2 px (11.4 px on narrow windows), although the rule is a 13 px minimum | confirmed | index.css:5579 |
| F-0525 | P3 | Green and red status text and the green Approve button are hard to read | one reader only | index.css:5480 |
| F-0712 | P4 | A colour token that does not exist leaves several boxes with no background | one reader only | index.css:9134 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
