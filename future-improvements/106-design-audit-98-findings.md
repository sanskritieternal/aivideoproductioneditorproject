# Plan 106: design audit, 98 findings

Status: Waiting for the owner to read it (O-331). Nothing is built. Ask for a go-ahead before starting.

Source: [the design audit](../docs/design-audit/DESIGN_AUDIT.md) of the installed 4.0.6, checked on 2026-12-23 against branch `claude/design-audit`. The verdicts come from reading the code and screenshots; only a few were confirmed by hand, so each one is confirmed again before it is changed.

## Decided by the owner (2026-12-23)

- All findings are done before the branch is merged and built.
- Smallest text is 13 px.
- Autonomous with Pause "Never" and no spending limit asks you to confirm.
- This plan is read first; work starts after that.

## Still to choose: who does the work

- **One agent, stage by stage (suggested):** fewer tokens, one branch, no clashing edits, slower.
- **Several agents, as in your AGENT_PROMPT.md:** stage 1 alone first, then stages 2 to 5 side by side, then a checker. Faster, uses much more of your plan.

## Rules while working

- Stay on `claude/design-audit`; bring `main` into it before stage 1 and renumber tracker rows that clash.
- No generating, uploading, publishing or Autonomous runs; no real keys; only test projects in an isolated editor.
- Behaviour stays the same unless a finding asks for a change.
- Each stage ends with `npm test`, the build typecheck, the page audit in dark and light, tracker rows and a commit.
- No push, merge or release without your word.

## Stage 1: the foundation (tokens and shared controls)

Done first, because every later page depends on it.

| ID | Pri | Now | Size | What to do |
| --- | --- | --- | --- | --- |
| G2 | P1 | Open | L | Smallest text 13 px (branch has 12 px). New --fs-* values; convert the 25 leftover lines of 0.65rem to 0.72rem and 10.5px; make the token test catch rem and px strings; wrap or add a More menu where a toolbar no longer fits |
| U2 | P1 | Open | S | Darker off track and On/Off text (SetupPhase.tsx, toggle) |
| Y1 | P1 | Open | S | Delete dialogs focus Cancel (AppDialogHost.tsx:81) |
| G3 | P2 | Open | M | Scene Map, Set Design and Sound take the style accent; time codes too (designStyles.ts:266-281) |
| G5 | P2 | Open | M | One toggle for Setup, Import and Export |
| G7 | P2 | Open | M | One field style (Team, Topics, World, Images) |
| X4 | P2 | Open | S | Chosen segment gets an accent fill or 2 px accent border |
| Y3 | P2 | Open | S | Auteur Script Studio panels use the shared dialog |
| C5 | P2 | Open | S | Accent checkboxes, label beside the box |
| T6 | P3 | Open | S | Accent colour on the Choreography slider |
| Y8 | P3 | Open | S | Accent colour on the splash volume slider |
| K8 | P3 | Open | S | Standard upload button instead of "Choose File" |
| T2 | P3 | Open | S | "Approved" becomes a status badge |
| T4 | P3 | Open | S | Standard select on Generator settings |
| Y10 | P3 | Open | M | Photo "New document" and Composite "Create node" use the shared dialog and menu |
| C1 | P1 | Already fixed | - | Menu stays inside the window; check live in stage 6 |

## Stage 2: the editing tools, light theme

Fixed colours in the tool stylesheets become tokens. Dark must not get worse. Every row of the audit's appendix is cleared here.

| ID | Pri | Now | Size | What to do |
| --- | --- | --- | --- | --- |
| X1 | P1 | Open | M | Composite lessons, values, channel buttons, menu headings (fusionPro.css, aeView.css) |
| X2 | P1 | Open | S | Selected colour channel chip is one colour on itself (colorPro.css:53 and :266) |
| X3 | P1 | Partly | S | Export "Error", classic timeline V1/A1 badges, key hints |
| E1 | P1 | Open | S | Upscale drop heading and "Render preview" |
| E2 | P2 | Open | S | Trim mode buttons become the standard segmented control |
| E3 | P2 | Check live | M | Timeline Program toolbar cut off at the right |
| E4 | P2 | Open | S | Export "Finished" badge and the cut last row |
| X5 | P2 | Open | S | Theme the Nodes zoom buttons |
| K3 | P2 | Open | M | Nodes: one toolbar row, one banner, smaller minimap |
| K6 | P2 | Partly | S | "Generate voice" uses theme colours |

## Stage 3: Project work and run status

Run status first, then the spending confirmation, then the step screens.

| ID | Pri | Now | Size | What to do |
| --- | --- | --- | --- | --- |
| G1 | P1 | Partly | M | One run status on Activity, Projects and Dashboard; a held run releases the Generate lock; test it |
| U1 | P1 | Open | S | Autonomous + Pause "Never" + no limit asks you to confirm; correct the sentence |
| C3 | P2 | Open | S | Voice-only character shows "Voice only", not "Needs a picture" |
| C2 | P2 | Open | S | Sticky Concept bar covers the cards |
| C4 | P2 | Open | S | At zero remaining, "Next: Storyboard" is the main button |
| C6 | P3 | Open | S | 12 px padding in the name field |
| C7 | P3 | Open | S | Model name instead of the raw id |
| S1 | P1 | Already fixed | - | Selected 16:9 |
| S2 | P2 | Open | M | Storyboard toolbar: one main, three secondary, "More" |
| S3 | P2 | Open | S | One cost message, marked estimate or unknown |
| S4 | P2 | Open | S | 2.35:1 and 2.39:1 once each; old saved values still load |
| S5 | P2 | Already fixed | - | Camera and lens rows wrap |
| S6 | P2 | Open | S | Summary chips only when Setup is closed |
| S7 | P3 | Open | M | Scene strip: edge fade and arrows |
| S8 | P3 | Open | S | One secondary button style |
| S9 | P3 | Not needed | - | The Lens icon and label already exist |
| U3 | P2 | Already fixed | S | Toggles separated; put one per row to match the audit |
| U4 | P2 | Partly | S | "$0.63 plus 20 items with unknown price" |
| U5 | P2 | Partly | M | AI Tools button must not cover controls (with G4) |
| U6 | P2 | Open | S | "Fade in (s)" and "Fade out (s)" |
| U7 | P3 | Open | S | "Assign voices" button |
| U8 | P3 | Check live | S | Row labels align to the first line |
| J9 | P3 | Open | S | Editor and AI Writer tabs look alike |
| J10 | P3 | Open | S | World step: one "Next" and one back link |
| J11 | P2 | Open | S | "Make the storyboard frame first", with a link |
| J12 | P2 | Open | S | Review says "Film shots first"; one button |
| J13 | P2 | Open | S | Publishing ticks only when a platform is chosen |

## Stage 4: project pages, Script Generator, Scene Tools, Create

| ID | Pri | Now | Size | What to do |
| --- | --- | --- | --- | --- |
| W1 | P1 | Already fixed | - | One page scroll |
| W2 | P2 | Open | M | One sticky Beats panel |
| W3 | P2 | Open | S | Summary and Banner wrap |
| W4 | P2 | Partly | S | One banner saying why actions are off |
| W5 | P2 | Open | S | Hide "click to change" when locked |
| W6 | P2 | Open | S | "6 of 7 beats on plan, 1 over" |
| W7 | P3 | Open | S | Short Run all text |
| W8 | P3 | Open | M | Render rule formatting, plain names |
| W9 | P3 | Check live | S | Date format (with G11) |
| J1 | P2 | Open | S | Dashboard counts the same providers as Settings |
| J2 | P2 | Open | S | "below" becomes "above" |
| J3 | P3 | Open | S | Same main button on Dashboard and Projects |
| J4 | P2 | Open | M | Library loading placeholders and missing-picture reason |
| J5 | P2 | Open | S | Local AI highlights what was opened |
| J6 | P2 | Open | S | Installed plugin stops offering "Get" |
| J7 | P3 | Open | S | "No sync folder" is not green |
| J8 | P3 | Check live | S | Moodboard starts with a margin |
| T1 | P2 | Open | S | Collapse the Run all card when done |
| T3 | P3 | Open | S | Runs: spacing, buttons, "3 warnings" |
| T5 | P2 | Open | S | Label the lighthouse script as an example |
| T7 | P2 | Open | S | Darker placeholders, collapse empty shots |
| K1 | P2 | Open | S | Plain message for a rejected ElevenLabs key |
| K2 | P2 | Open | S | "Generate World" disabled with the reason |
| K4 | P2 | Open | S | Saved explainer names on their own line |
| K5 | P2 | Open | M | Voice sources in a list, Speak fixed |
| K7 | P3 | Open | S | "Your own key", "Up to 8 references" |
| K9 | P3 | Open | S | Template cards without large gaps |

## Stage 5: app frame, Settings, Assistant and wording

| ID | Pri | Now | Size | What to do |
| --- | --- | --- | --- | --- |
| G4 | P2 | Open | M | Dock AI Tools; close on Escape, outside click, page change |
| G6 | P2 | Open | S | One name per tool |
| G8 | P3 | Partly | M | Folding groups and page search in every style (with X7) |
| G9 | P3 | Open | M | One title per page |
| G10 | P3 | Open | M | Windows wording: Ctrl, File Explorer, Videos |
| G11 | P3 | Open | M | One date format |
| G12 | P3 | Open | M | Line icons instead of emoji |
| X6 | P2 | Open | S | Same page names in Simple, Standard and Pro |
| X7 | P3 | Open | L | Search, favourites and folding in every style |
| E5 | P3 | Open | S | One Agent mode control; hide the raw status line |
| E6 | P2 | Open | S | Guide diagram height and search hint |
| Y2 | P2 | Open | S | Assistant popup actions into one menu |
| Y4 | P2 | Open | S | Licence badges readable |
| Y5 | P2 | Open | S | Unavailable model reason not faded |
| Y6 | P2 | Open | M | "Ctrl + Shift + P" with press-to-record |
| Y7 | P3 | Open | S | Save and Test in one row |
| Y9 | P3 | Open | S | Settings menu hint not cut |
| Y11 | P3 | Open | S | Full style description on hover |

## Stage 6: check everything

- Every ID seen working in the running app.
- Contrast and text size on every page **including inner tabs, open menus and dialogs** (the earlier checker saw only each page as it first opens), in eight styles and both themes.
- Widths 1920, 1366 and 1280; Windows scaling 125% and 150%; keyboard only.
- The audit's "Still open" items with sample data: MCP page, Agents when signed in, Voice with real lists, dialogs that need finished shots, the end of the World step.
- Screenshots before and after of Concept, Wizard, Storyboard, Setup, Composite, Sound and Upscale.
- Not covered without keys: screens during and after a paid generation. A real screen reader is not tried.

## Small choices

Change any line; silence means the right-hand column.

| For | Question | What I will do unless you say otherwise |
| --- | --- | --- |
| U5, G4 | Where does AI Tools live? | Dock it in the top bar |
| G6, X6 | Which tool names? | The Pro sidebar names everywhere |
| G8, X7 | Sidebar search and folding in every style? | Yes |
| G9 | Which title stays? | The page title; drop the repeated card title |
| G11, W9 | Date format? | 23 Dec 2026 |
| G3, K6 | Keep Sound's orange and blue per view? | No, use the style accent |
| G12 | Moodboard board icons you choose yourself? | Keep your chosen ones, change only the built-in ones |
| J3 | Main button on Dashboard and Projects? | "New project" |
| J13 | What ticks Publishing? | At least one platform chosen |
| T5 | Lighthouse script? | Keep it, labelled "Example" |
| K1 | Show the end of a rejected key? | No |
| K5 | Voice sources? | A dropdown list |
| K9 | Template cards? | Separate wide and tall groups |
| C7 | A model that is no longer listed? | "Unknown model", full id on hover |
| S2 | Which Storyboard buttons stay visible? | Generate; Review grid, Play animatic, Director; the rest under "More" |
| X4 | Chosen segment? | Accent fill |

## Done means

All 98 are Fixed or Not needed with a reason; no enabled text below the contrast target; nothing under 13 px except places listed for you; no fixed interface colours in the 13 tool stylesheets; tests and build pass; nothing scrolls sideways at 1280.
