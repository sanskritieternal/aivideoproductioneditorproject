# AI Video Production Editor: design-system audit

Audit date: 23 Dec 2026 · App version 4.0.6

Live copy with pictures (private to the owner unless shared): https://claude.ai/artifact/CcmVASAp4akrbeDcLtKjC4

Each finding has an ID (for example C1 or X3). Use the ID in commits and progress notes.

## What to fix first

The app has a sound design system with its own page (account menu → Design System), and secondary text measures about 7:1. The problems come from three places: the smallest type sizes are too small, some states have unreadable colours, and several tool pages ignore the system’s own rules.

All 56 pages were tested in eight styles, light and dark theme, and the Simple, Standard and Pro modes. Most controls were also pressed one by one, about 5,200 presses in total, in an offline copy of the app with no project data or keys.

1. **Autonomous run stuck on a voice-only character.** Activity says it is waiting because Narrator’s picture could not be made, though Narrator is marked “Voice only”. Projects says “Running” and Dashboard says 0 active jobs.
2. **Spending safeguards on Setup.** Autonomous mode, “Pause for my OK: Never” and “Spending: unlimited” are all active together, while the text promises a spending limit.
3. **Light theme is broken on the editing tools.** Composite, Sound, Timeline, Color, Export, Trim and Upscale have text that is hard or impossible to read. The same pages are mostly fine in dark.
4. **Clipped menu on Concept.** Options, including a red destructive one, cannot be read before clicking.
5. **Text is too small.** 76% of the text pieces measured are under 13 px, and 35% are under 12 px. The type tokens need new sizes, and about 1,960 fixed sizes in the code need to use them.
6. **Selected, off and disabled states.** Selected 16:9 fails in every light style that was calculated, the off toggle is nearly invisible in all of them, and disabled buttons are about 2:1.
7. **Delete dialogs start on the Delete button.** Pressing Enter by habit deletes the item. Start on Cancel.
8. **Three pages miss the style colours.** Sound, Set Design and Scene Map are left out of the code that applies the chosen style’s accent.

## The areas you marked

Causes are inferred from the screenshots and need confirming in the code.

| Marked area | What is wrong | Likely cause | Fix |
| --- | --- | --- | --- |
| Concept: “···” menu | The left part is cut off. Only “with AI”, “ary…” and “ence” show. | The menu opens leftward inside a panel that hides overflow | Render the menu at the top level of the page, and flip or shift it to stay in the window |
| Wizard: upper box | One table row is visible; Summary and Banner text is cut mid-word | A fixed-height scroll area inside a scrolling page | One page scroll; let the table grow; use wrapping text areas |
| Wizard: lower box | The “184 s in 23 shots” card is cut at the top, and Beats repeats | Two split panes, each with its own copy of Beats | One main column and one sticky Beats panel |
| Storyboard: Director row | Small text on bare background; “Edit” does not look clickable | Not built from a shared component | A labelled row with icon, value and a proper button |
| Storyboard: Format 16:9 | The same value shows as a chip and again in Setup below | Summary stays visible when Setup is open | Show summary chips only when Setup is collapsed |
| Storyboard: selected 16:9 | Dark text on dark teal, and the frame icon disappears | Text and icon colours do not change on selection | White text and icon on teal: 5.47:1 |
| Setup: Storyboard toggle | The off state looks empty or disabled | Track is `#eef3f6` on `#f4f7f9` | A darker track, plus “Off” or “On” text |
| Setup: Filming toggle | It sits about 10 px from the labels on both sides, so its owner is unclear | Two controls placed inline with equal gaps | One toggle per row, with its label on the left |

## Measured contrast

WCAG AA asks for 4.5:1 on normal text and 3:1 on control boundaries. Colours were sampled from the screenshots, so treat them as close to the source values, not exact.

| Element | Text or shape | Background | Ratio | AA |
| --- | --- | --- | --- | --- |
| Off toggle track (Setup) | `#eef3f6` | `#f4f7f9` | 1.04 | Fail |
| “Use as default for all projects” | `#a8aeb6` | `#eef1f4` | 1.97 | Exempt if disabled |
| Pale teal buttons: Generate remaining, Run all the steps | `#ffffff` | `#93c1be` | 1.98 | Exempt if disabled |
| Pale grey buttons: Regenerate, Redo shot, Play animatic | `#aeb2b9` | `#f9f9fa` | 2.02 | Exempt if disabled |
| “VOICE ONLY” on black preview | `#4a5b69` | `#080a0c` | 2.82 | Fail |
| Selected 16:9 | `#14212b` | `#0f766e` | 2.99 | Fail |
| Selected “Auto” camera and lens | `#0f6f67` | `#98c3c1` | 3.13 | Fail |
| Green links and “linked” chips | `#0f6f67` | `#f4f7f9` | 5.59 | Pass |
| Amber warnings | `#845200` | `#f4f7f9` | 6.12 | Pass |
| Secondary text | `#4a5b69` | `#ffffff` | 7.02 | Pass |
| Field text | `#14212b` | `#eef3f6` | 14.65 | Pass |

WCAG exempts disabled controls, but these buttons carry key actions and give no reason for being off. They should still be readable.

## Findings by screen

P1 blocks a task or risks money, P2 slows or misleads people, and P3 is polish.

### Concept

| ID | Priority | Finding | Fix |
| --- | --- | --- | --- |
| C1 | P1 | The “···” menu is clipped at the panel edge | Top-level menu with edge detection |
| C2 | P2 | The sticky “Concept & Casting” bar covers the top of the character cards | Offset the content by the bar’s height |
| C3 | P2 | The header says “7 of 7 done” while Narrator says “Needs a picture” | Voice-only characters show “Voice only” and count as done |
| C4 | P2 | “Generate remaining (0)” is the main button when nothing remains | Make “Next: Storyboard” the main button at zero |
| C5 | P2 | The checkbox is browser blue, centred above its label | Teal checkbox with the label beside it |
| C6 | P3 | The “Narrator” name field has almost no left padding | Standard 12 px field padding |
| C7 | P3 | The raw ID “ep-veo-studio-images-hosted/nano-ban…” is shown and cut off | Show “Nano Banana 3”; put the ID in details |

### Wizard

| ID | Priority | Finding | Fix |
| --- | --- | --- | --- |
| W1 | P1 | Two stacked scroll areas squeeze the main work | One scroll for the page |
| W2 | P2 | The Beats panel is duplicated | One sticky panel |
| W3 | P2 | Summary and Banner text is cut off in one-line fields | Wrapping text areas, or edit in a side panel |
| W4 | P2 | Every action is greyed out with no reason | Add a banner that says why and how to unlock |
| W5 | P2 | “Click to change this shot only” sits above greyed-out checkboxes | Hide the instruction when they are locked |
| W6 | P2 | “On the plan” appears above a beat marked “over !” | “6 of 7 beats on plan, 1 over”, with an amber icon |
| W7 | P3 | The Run all text is one dense paragraph across the full width | A 70-character line, short bullets, details behind a link |
| W8 | P3 | Raw code marks and file names show in the rules text | Render the formatting; use plain names |
| W9 | P3 | The date 12/23/2026 is in US order | Follow the system region, or write 23 Dec 2026 |

### Storyboard

| ID | Priority | Finding | Fix |
| --- | --- | --- | --- |
| S1 | P1 | Selected 16:9 is hard to read | White text and icon |
| S2 | P2 | The toolbar has about 11 controls over three rows, with “Next: Filming” alone on the last | One main action, three secondary, the rest under “More” |
| S3 | P2 | “Cost about $0.03” conflicts with “the app does not know its price” | One cost message, marked as an estimate or unknown |
| S4 | P2 | “2.39” and “239:100” are the same ratio, and “235:100” uses another notation | 2.35:1 and 2.39:1, once each |
| S5 | P2 | The camera and lens rows run past the card’s right edge | Keep them inside the card, or use a searchable picker |
| S6 | P2 | Format, camera and lens are each repeated up to three times | One summary when collapsed, one control when open |
| S7 | P3 | The scene strip relies on a heavy horizontal scrollbar | Slim scrollbar, edge fade and arrow buttons |
| S8 | P3 | “Review coverage” has an extra box; “Scene Wall” has a different style | One secondary button style |
| S9 | P3 | The Lens row has no label, though Camera does | Add icon and label |

### Setup

| ID | Priority | Finding | Fix |
| --- | --- | --- | --- |
| U1 | P1 | “It stays inside the spending limit above” shows while Spending is “unlimited” | Require a limit, or a confirmation, before Autonomous + Never |
| U2 | P1 | The off toggle is nearly invisible | Darker track and On/Off text |
| U3 | P2 | Two toggles share a row with unclear labels | One per row |
| U4 | P2 | The $0.63 estimate covers 21 pictures and 20 clips, but 20 items have no listed price | Say “$0.63 plus 20 items with unknown price” |
| U5 | P2 | The floating AI Tools button covers part of the main button | Dock it, or reserve space below the content |
| U6 | P2 | The two fade boxes show “0” and “0” with no labels | “Fade in (s)” and “Fade out (s)” |
| U7 | P3 | “3 character(s) have no voice” is not visibly a link to the fix | “3 characters have no voice” with an “Assign voices” button |
| U8 | P3 | Row labels align to the top in some rows and the middle in others | Align all to the first line |

### Across the app

| ID | Priority | Finding | Fix |
| --- | --- | --- | --- |
| G1 | P1 | One run shows different states: “waiting for you” in Activity, “pausing” and “Running” on Projects, 0 active jobs on Dashboard | One run status, read by every page. Skip pictures for voice-only characters |
| G2 | P1 | Type tokens go down to about 10.6 px | New sizes in Proposed tokens |
| G3 | P2 | Set Design, Scene Map and Sound use blue, purple and orange for selected and main buttons. Timeline, Trim and Export time codes are blue | Replace fixed colours with `--app-accent` and `--app-action-bg` |
| G4 | P2 | AI Tools covers the Export button on Upscale, part of Import, and fields on Avatar and Nodes. Its menu stayed open after Escape and a page change | Dock it in the top bar; close on Escape, outside click and page change |
| G5 | P2 | Toggles have two designs: large and faint on Setup, small and grey on Import and Export | One toggle component |
| G6 | P2 | The sidebar and page name differ: Trim opens “Cut”, Composite opens “Fusion”, Sound opens “Fairlight” in the bottom bar | One name for each tool |
| G7 | P2 | Text fields are white on some pages, tinted on Script Generator, and grey on Team, World and Images | One field style, as the Design System page shows |
| G8 | P3 | 56 pages sit in one long scrolling sidebar | Collapsible groups, favourites and a search box |
| G9 | P3 | Page names repeat in the breadcrumb, the page title and a card, at different sizes | One title per page |
| G10 | P3 | Mac wording on Windows: ⌘ on Moodboard, Import and the account menu, “Finder” on Upscale, “Movies” on Import | Ctrl, File Explorer and Videos |
| G11 | P3 | Dates appear as 12/23/2026, 23-12-2026 and 2026-12-22 | One format from the system region |
| G12 | P3 | Emoji icons on Moodboard, AI Assistant and Analysis; line icons elsewhere | Line icons throughout |

### Project pages and steps

| ID | Priority | Screen | Finding | Fix |
| --- | --- | --- | --- | --- |
| J1 | P2 | Dashboard | “Providers connected 5 / 8”, while Settings says “5 of 31” | Count the same list |
| J2 | P2 | Projects | “In the autonomous list below”, but that list is above | Correct the text, or link to the list |
| J3 | P3 | Dashboard, Projects | The main button is “New project” on one and “Open Project Folder” on the other | The same main action on both |
| J4 | P2 | Library | Cards stay blank while pictures load, for more than two seconds, with no loading sign | Skeleton while loading; an icon and reason if missing |
| J5 | P2 | Local AI | It opens Settings while the sidebar and breadcrumb still say Plugins | Highlight the item that was opened |
| J6 | P2 | Plugins | The installed Buckswood pack still offers “Get” | Show “Installed”, or “Update” |
| J7 | P3 | Team | “No sync folder selected” is green, the colour used for success | Neutral or amber |
| J8 | P3 | Moodboard | The note touches the canvas edge | Start with a margin, or fit to view |
| J9 | P3 | Script | “AI Writer” has its icon stacked above the label; “Editor” has none | The same layout for both tabs |
| J10 | P3 | World step | Four controls lead to a neighbouring step, two of them named Concept | Keep “Next: Concept” and one back link |
| J11 | P2 | Filming | “Film remaining (0)” although scene 1 is 0 of 1 filmed | Say “Make the storyboard frame first”, with a link |
| J12 | P2 | Review | “Ready for Review” with 0 clips, and two buttons for the same analysis | Show “Film shots first”; keep one button |
| J13 | P2 | Publishing | The step is ticked with 0 of 16 platforms chosen | Tick only when a platform is set |

### Script Generator and Scene Tools

| ID | Priority | Screen | Finding | Fix |
| --- | --- | --- | --- | --- |
| T1 | P2 | Wizard, all steps | The Run all card takes about 100 px on every step, even when finished | Collapse it when all steps are done |
| T2 | P3 | Wizard steps 1, 5, 6 | “Approved” and “Package approved” look like disabled buttons | A status badge with a tick |
| T3 | P3 | Runs | The filters touch the table, row buttons are uneven, and “0 err 3 w” is cryptic | 16 px gap, aligned buttons, “3 warnings” |
| T4 | P3 | Generator settings | The “Export a run” list has no field border and larger text | Standard select |
| T5 | P2 | Auteur Script Studio | A lighthouse story shows in the Pip and Beep project with no “sample” label | Label it as an example, or load the project script |
| T6 | P3 | Choreography Sketchbook | The playback slider is browser blue | Accent colour |
| T7 | P2 | Shot & Take Manager | Caption and Note placeholders are very faint, and each empty shot fills most of a screen | Darker placeholder; collapse empty sections |

### Create

| ID | Priority | Screen | Finding | Fix |
| --- | --- | --- | --- | --- |
| K1 | P2 | Avatar | A raw server error shows code, a request ID and the end of a key | “ElevenLabs key was rejected” with an “Open Settings” button |
| K2 | P2 | World | “Generate World” looks active while the key is missing | Disable it with the reason beside it |
| K3 | P2 | Nodes | A two-row toolbar, three rows of options and three banners leave little canvas; the minimap covers a node | One toolbar row, one banner, a smaller minimap |
| K4 | P2 | Explainer Videos | Saved items are cut to “A stick…”, so they cannot be told apart | Name on its own line |
| K5 | P2 | Voice | Nine voice sources wrap the main “Speak” button to a second row | A source list, with Speak fixed on the right |
| K6 | P2 | Sound | White text on orange tabs is about 2:1; the “Generate voice” button is teal | Theme colours |
| K7 | P3 | Images | “BYOK” and “refs ≤8” are unexplained | “Your own key” and “Up to 8 references” |
| K8 | P3 | Reel Maker | An unstyled browser “Choose File” button | Standard upload button |
| K9 | P3 | Promo Templates | Mixed card heights leave large gaps | Equal-height cards, or separate wide and tall groups |

### Edit, Review, Deliver and Help

| ID | Priority | Screen | Finding | Fix |
| --- | --- | --- | --- | --- |
| E1 | P1 | Upscale | The drop heading is dark on near-black, and “Render preview” is almost white on white | On-dark text token; readable disabled style |
| E2 | P2 | Trim | Mode buttons are dark grey on mid grey, unlike any other page | Standard segmented control |
| E3 | P2 | Timeline | The Program toolbar is cut off at the right edge | Move extra controls under “More” |
| E4 | P2 | Export | The “Finished” badge is pale green on pale green, and the last job’s badge is cut | Success text colour; full-width job rows |
| E5 | P3 | AI Assistant | “Agent mode” and the approval setting each appear twice, above a raw status line | One control each; hide the raw line |
| E6 | P2 | Guide | The import diagram is cut off at the bottom, and the search hint is cut | Let the diagram set its height; widen the field |

## System-wide patterns

| Area | Evidence | Rule to adopt |
| --- | --- | --- |
| Type | Small capitals are about 8 px tall, which suggests 11–12 px text; other text steps are close together | Five sizes, with nothing under 13 px |
| Colour | Toggles use the success green `#04704f` and selected items the teal `#0f766e`. Checkboxes, radio buttons and one slider are browser blue | One accent colour, always through tokens |
| Selected state | At least four styles: solid teal, washed teal, pale teal with border, white pill | One for choices, one for navigation, one for segmented controls |
| Disabled state | Washed teal and near-white grey both mean “off” | One readable disabled style, always with a reason |
| Dropdowns | “Model” has a solid triangle; “Persona” has a browser-style arrow | One select component |
| Icons | The sidebar has icons, but Director, Lens and beat statuses do not. Script, Review and Publishing share very similar page icons | An icon plus text for each status and tool group; a distinct icon per step |
| Step status | A green tick and an amber dot appear together on Script and Concept, and no legend is visible | One state per step: Not started, In progress, Needs attention, Done |
| Progress | Publishing is ticked while 0 of 20 shots have frames | Tick a step only when its own output exists |
| Navigation | Two vertical menus sit side by side, and “Library” appears twice | Auto-collapse the main sidebar in a project; rename one to “Script library” |
| Truncation | Step descriptions end in “…” at full window width | Shorter descriptions, or two lines |
| Layers | The menu, sticky bar and AI Tools button all collide with content | A fixed layer order and reserved space |
| Wording | “Your own endpoint”, “CLI selected model”, “reshaped” | Plain words, with technical detail in Pro mode only |

## Every control, measured

About 9,500 controls were measured in light theme. The same control is counted again on each page and tab where it appears.

| Control | What was found | Rule to adopt |
| --- | --- | --- |
| Buttons | Heights from 19 to 52 px in common use, and 30 different corner shapes | Three heights (28, 36, 44 px) and the three radius tokens |
| Click areas | About 1,800 controls (19%) are under 24 px in width or height. Composite, Photo, Timeline and Sound have the most | 24 px minimum, 32 px where space allows |
| Text fields | 86 have no label a screen reader can use beyond the hint text. At least nine background colours | A label on every field; one field style |
| Toggles | Three separate components: one 48 × 28 px, two 38 × 22 px | One toggle |
| Checkboxes, radios, sliders | About half use the browser’s own colour, half the app’s | `accent-color` set once for the app |
| Disabled controls | 447 of 472 disabled labels are under 3:1; the middle value is 2.05:1 | The disabled tokens below, plus a reason |
| Keyboard focus | A visible ring at 1,639 of 1,643 stops. This works well | Fix the four gaps: one field each on Choreography, Avatar, Explainer Videos and Analysis |
| Small windows | No page scrolls sideways at 1366 or 1280 px wide. This works well | Keep it |

## Styles and themes

Main and secondary text pass 4.5:1 in all seven token-based styles, in both themes. The failures come from fixed colours and from states, so most repeat in every style.

“Unreadable text” counts enabled text below WCAG AA when each page first opens. Pressing through the tabs in Clean light-first finds more: 166 in light and 55 in dark. Upscale’s drop heading is extra, because the count skips text over patterned backgrounds.

| Style | Unreadable text, light | Unreadable text, dark | Selected 16:9, light | Off toggle, light |
| --- | --- | --- | --- | --- |
| Vivid cards | 26 | 8 | 1.02 | 1.09 |
| Calm single sidebar (default) | 21 | 19 | 2.86 | 1.14 |
| Studio dark | 26 | 13 | 3.17 | 1.27 |
| Clean light-first (yours) | 26 | 13 | 2.99 | 1.04 |
| Cinematic warm | 26 | 8 | 2.61 | 1.06 |
| Bold colour blocks | 26 | 8 | 2.56 | 1.06 |
| Playful | 26 | 8 | 2.64 | 1.05 |
| Classic | 30 | 20 | Not calculated | Not calculated |

The last two columns are calculated from each style’s tokens. The targets are 4.5 for the 16:9 text and 3 for the toggle.

| ID | Priority | Where | Finding | Fix |
| --- | --- | --- | --- | --- |
| X1 | P1 | Composite, light | Lesson text is near-white on near-white, 1.04:1, and values, channel buttons and menu headings also fail. 61 failures in all | Replace the fixed colours in the Composite stylesheet with tokens |
| X2 | P1 | Color page channel chips, both themes | The selected “Y” chip has text and background in the same colour, so the letter disappears | Text `var(--cp-panel)` on the selected chip |
| X3 | P1 | Timeline, Export, light | Track badges V1 and A1, key hints and the “Error” status are between 1.2:1 and 1.4:1 | On-colour tokens for badges and status |
| X4 | P2 | All segmented controls, dark | The chosen option, such as Pro or Custom, is only 1.34:1 against its neighbours | Accent fill or a 2 px accent border |
| X5 | P2 | Nodes, dark | The zoom buttons stay white | Theme the graph controls |
| X6 | P2 | Simple and Standard modes | Pages change name: Images is “Make Image”, Timeline is “Edit Video”, Import is “Upload”, and Standard shows “Vid Gen” | One name in all modes, with a simpler description |
| X7 | P3 | Calm style | It has page search, favourites and folding groups. Clean light-first does not | Bring these to every style |

## Settings, dialogs and panels

| ID | Priority | Where | Finding | Fix |
| --- | --- | --- | --- | --- |
| Y1 | P1 | Every delete dialog | The Delete button has focus when the dialog opens | Focus Cancel first |
| Y2 | P2 | AI Assistant quick popup | New chat, Rename, Archive, Delete and Export are squeezed until their words overlap | Move them into one “···” menu |
| Y3 | P2 | Auteur Script Studio: Library, Version History | Escape does not close them, focus stays behind them, and they sit against the top edge | Use the shared dialog, which gets all three right |
| Y4 | P2 | Settings: On this computer | Licence badges are 1.67:1 to 2.77:1, and they carry legal limits on use | Dark text on pale badge colours |
| Y5 | P2 | Settings: AI providers | Unavailable models are faded to about 2.5:1, including the reason they are unavailable | Fade the icon only; keep the reason readable |
| Y6 | P2 | Settings: Shortcuts | Keys show as code, such as “mod+shift+p” | “Ctrl + Shift + P”, with a press-to-record field |
| Y7 | P3 | Settings: Trend sources | Save and Test sit under each other in every card and look disabled | One row, right-aligned |
| Y8 | P3 | Settings: Startup | The volume slider is browser blue | Accent colour |
| Y9 | P3 | Settings menu | “Poly Haven, ambientCG, Sketchfab” is cut off | Two lines, or shorter text |
| Y10 | P3 | Photo “New document”, Composite “Create node” | Each has its own square dialog style | The shared dialog and menu |
| Y11 | P3 | World step | Long style descriptions are cut with no way to read the rest | Show the full text on hover or selection |

## Fixed values in the code

The Design System page says not to type fixed colours or pixel sizes into components. These counts come from the installed version.

| Where | Fixed colours | Fixed font sizes | Uses type tokens |
| --- | --- | --- | --- |
| 13 tool stylesheets: After Effects view, Composite, Timeline, Export, Effects panel, Color, Import, Photo, Scene Map, Set Design, Sound, Trim, Upscale | 653 | 302, of which 247 are under 12 px | Never |
| Main stylesheet | 558, including base style definitions | 12 in px | 241 of 777 sizes |
| Component code | 99 fixed palette colours | 1,660, almost all 10 or 11 px | — |

Corner radius has about 50 different values in the main stylesheet, against three tokens. Layer order goes up to 100,600.

**Order of work**

1. Change the token values and add the new state tokens.
2. Replace `text-[10px]` (1,057 uses) and `text-[11px]` (595 uses) with type tokens.
3. Convert the 13 tool stylesheets, starting with Composite, Sound and Timeline.
4. Add the lint rule so fixed values cannot come back.

## Proposed tokens and component rules

The names starting `--app-` and `--fs-` are the app’s own tokens, read from its Design System page. The others are new. Values are for the “Clean light-first” style; the app offers eight styles and a dark theme, and each needs the same check. Pixel sizes assume a 16 px base.

```css
:root {
  /* Type: change these existing tokens */
  --fs-2xs: 0.8125rem;  /* 13px, was 0.66rem (10.6px) */
  --fs-xs:  0.8125rem;  /* 13px, was 0.72rem (11.5px) */
  --fs-sm:  0.875rem;   /* 14px, was 0.8rem (12.8px) */
  --fs-md:  0.9375rem;  /* 15px, was 0.9rem (14.4px) */
  --fs-lg:  1.125rem;   /* 18px, was 1.05rem (16.8px) */
  /* --fs-xl 1.25rem and --fs-2xl 1.5rem stay as they are */

  /* Colour: add these states */
  --app-on-action: #ffffff;       /* 5.47:1 on --app-action-bg */
  --app-selected-bg: #d6e6e4;
  --app-on-selected: #0b4f4a;     /* 7.30:1 on selected-bg */
  --app-disabled-bg: #e6ebef;
  --app-on-disabled: #5f6b76;     /* 4.54:1 on disabled-bg */
  --app-toggle-off: #6b7c89;      /* 4.01:1 on --app-card */
  --app-on-dark-muted: #a9b8c2;   /* 9.75:1 on black previews */

  /* Layers */
  --z-sticky: 100; --z-float: 200; --z-menu: 300; --z-dialog: 400;
}

/* Class names below are examples */
.ratio-option[aria-checked="true"] { background: var(--app-action-bg); }
.ratio-option[aria-checked="true"],
.ratio-option[aria-checked="true"] * {
  color: var(--app-on-action);
  border-color: currentColor;
}
.toggle { background: var(--app-toggle-off); }
.toggle[aria-checked="true"] { background: var(--app-action-bg); }
.app-button:disabled {
  background: var(--app-disabled-bg);
  color: var(--app-on-disabled);
  opacity: 1;
}
input[type="checkbox"], input[type="radio"], input[type="range"] {
  accent-color: var(--app-action-bg);
}
:focus-visible { outline: 2px solid var(--app-accent); outline-offset: 2px; }
```

- **Menus:** render at the top level, stay at least 8 px inside the window, close on Escape, and return focus to the button.
- **Setting rows:** label and help text on the left, one control on the right, at least 44 px high.
- **Buttons:** one main button per screen, icon plus text for tools, and 36–40 px high.
- **Scrolling:** one vertical scroll per page. A side panel may be sticky, but never stacked.
- **Lint rule:** reject raw hex colours and raw font sizes outside the token file.

## Coverage and what is still to audit

**In your app:** every page and project step in Clean light-first, the main pages in dark, Activity, the account menu and the Design System page. Your style, theme and mode were put back afterwards. Opening the Wizard showed a notice that the app wrote 17 script files to the project folder.

**In an offline copy of the same version:** all 56 pages in eight styles and both themes, the three modes, and windows 1920, 1366 and 1280 px wide. Every page, project step and Settings section was then pressed through in Clean light-first, light and dark, except Settings, which was pressed in light and viewed in dark. The copy had no project, keys or internet.

Contrast marked “about” was read from screenshots. The other new figures come from the running copy.

**Still open**

- [ ] MCP page: it did not load in the copy, so it has not been checked
- [ ] Settings → Agents when signed in, and Voice with real voice lists
- [ ] Dialogs that need real content, such as editing a finished shot or clip
- [ ] The last part of the World step, which has more than 200 controls

**Not tested**

- [ ] Screens during and after a paid generation
- [ ] Typing long or wrong values into text fields
- [ ] Dragging, such as clips on the Timeline
- [ ] A real screen reader

## Appendix: every failing text pair found in Clean light-first

Enabled text only, target 4.5:1 (3:1 for large text). Worst first, light theme then dark. The colours are the final mixed result on screen, so the value in the source may be a token, an opacity or a fixed colour. Class names come from the built version. The pages column lists where the checker met the element, which can include pages opened from that page.

| Theme | Element | Example text | Text | Background | Ratio | Pages |
| --- | --- | --- | --- | --- | --- | --- |
| light | `button.cp-chip.cp-chip--on` | Y | `#14212b` | `#14212b` | 1 | Composite, Sound |
| light | `h4.nk-learn__title` | 1 · Premultiplied: copy alph | `#f2f2f2` | `#f4f7f9` | 1.04 | Composite |
| light | `p.nk-learn__goal` | The orange colour plate shou | `#e8e8e8` | `#f4f7f9` | 1.14 | Composite |
| light | `button.tl-track__badge.tl-track__badge--audio.tl-track__badge--targeted` | A1 | `#ffffff` | `#e1efe7` | 1.18 | Timeline |
| light | `kbd.edit-kbd` | Esc | `#14212b` | `#07090b` | 1.22 | Timeline |
| light | `span.text-fg-subtle.mx-1` | / | `#5d6d7b` | `#7a7c7d` | 1.26 | Timeline |
| light | `div.text-xs.text-fg-subtle` | 0 | `#5d6d7b` | `#7a7c7d` | 1.26 | Timeline |
| light | `span.nk-field__val` | 0.0 | `#dddddd` | `#f4f7f9` | 1.26 | Composite |
| light | `li` | Select FG_Color, press Tab a | `#dcdcdc` | `#f4f7f9` | 1.27 | Composite |
| light | `button.tl-track__badge.tl-track__badge--video.tl-track__badge--targeted` | V1 | `#ffffff` | `#d5e4e0` | 1.31 | Timeline |
| light | `span.xp-status` | Error | `#ffb3ab` | `#fbe1df` | 1.38 | Export |
| light | `span.sdx-camframe__label` | Camera · 35 mm | `#14212b` | `#393939` | 1.42 | Set Design |
| light | `span.text-accent` | 00:00:00 | `#0f6f67` | `#7a7c7d` | 1.43 | Timeline |
| light | `span.g` | G: | `#8be08b` | `#f6f7f9` | 1.49 | Composite |
| light | `button.nk-btn.nk-btn--ch.nk-btn--g` | G | `#7ee07e` | `#f4f7f9` | 1.52 | Composite |
| light | `button` | ‹ | `#f0c24b` | `#f4f7f9` | 1.56 | Composite |
| light | `span.xp-message` | Save the project in a folder | `#ffb3ab` | `#f4f7f9` | 1.59 | Export |
| light | `span.text-fg-muted` | 00:00:00 | `#4a5b69` | `#7a7c7d` | 1.66 | Timeline |
| light | `a.status-chip.local-ai-license.local-ai-license--limited` | Commercial use limited | `#fbbf24` | `#ffffff` | 1.67 | Local AI, Settings: On this computer |
| light | `span.edit-timecode__sep` | / | `#c0c6cb` | `#ffffff` | 1.73 | Color, Export, Import, Photo and 2 more |
| light | `span.absolute.inset-x-0.bottom-0` | 169_Design_4:5_1798020475776 | `#14212b` | `#494a4b` | 1.85 | Design |
| light | `span.cp-scrub` | 0.00 | `#86b6ff` | `#eef3f6` | 1.85 | Composite, Sound |
| light | `span.b` | B: | `#8ab8ff` | `#f6f7f9` | 1.89 | Composite |
| light | `summary` | Why? | `#4a5b69` | `#2f2f33` | 1.9 | Composite |
| light | `span.aev-fx-glyph` | fx | `#9fb7d8` | `#f6f7f9` | 1.91 | Composite |
| light | `span.r` | R: | `#ff8a8a` | `#f6f7f9` | 2.12 | Composite |
| light | `button.nk-btn.nk-btn--ch.nk-btn--b` | B | `#84a8ff` | `#f4f7f9` | 2.16 | Composite |
| light | `button.edit-seg__item.edit-seg__item--active` | Generate | `#ffffff` | `#e0a35a` | 2.2 | Color, Composite, Export, Import and 5 more |
| light | `button.fl-gen__tool.fl-gen__tool--active` | Voice | `#ffffff` | `#e0a35a` | 2.2 | Color, Composite, Export, Import and 5 more |
| light | `span.edit-timecode__sep` | / | `#a5adb4` | `#ffffff` | 2.28 | Composite, Sound |
| light | `a.status-chip.local-ai-license.local-ai-license--yes` | Commercial use OK | `#22c55e` | `#ffffff` | 2.28 | Local AI, Settings: On this computer |
| light | `div.nk-menu__group` | Image | `#c9a03a` | `#f4f7f9` | 2.28 | Composite |
| light | `button.nk-btn.nk-btn--ch.nk-btn--r` | R | `#ff7a7a` | `#f4f7f9` | 2.35 | Composite |
| light | `span.tl-tick__label` | 0:00 | `#4a5b69` | `#8c98a1` | 2.37 | Color, Composite, Export, Import and 4 more |
| light | `label.w-full.rounded-lg.bg-inset` | Prop from a picture (Trellis | `#979fa5` | `#eef3f6` | 2.4 | 3D Previs |
| light | `span.aev-viewer-tc` | 0:00:00:00 | `#4aa3ff` | `#f6f7f9` | 2.46 | Composite |
| light | `span` | Provider configuration requi | `#98a2aa` | `#f8f8f9` | 2.46 | Settings: AI providers |
| light | `summary.model-evidence__summary` | No checks recorded | `#98a2aa` | `#f8f8f9` | 2.46 | Settings: AI providers |
| light | `span.model-capability-status` | Blocked: provider configurat | `#c08f6a` | `#f8f0db` | 2.5 | Settings: AI providers |
| light | `button.absolute.right-1.5.top-1.5` | Clear | `#14212b` | `#5f6162` | 2.64 | Set Design |
| light | `button.app-button.app-secondary.text-xs` | 480p | `#89919a` | `#e6ebed` | 2.65 | Video |
| light | `button.cutp-dt__head.cutp-dt__head--audio.cutp-dt__head--locked` | A1 | `#8e99a3` | `#f4f7f9` | 2.69 | Sound |
| light | `span.text-[10.5px].leading-tight.text-fg-muted` | Stories and facts | `#8e99a3` | `#f4f7f9` | 2.69 | Voice |
| light | `span.app-muted.text-xs` | Drop elements into the 2D ma | `#4a5b69` | `#0d1016` | 2.71 | Scene Map |
| light | `span.aev-tick-label` | 0s | `#586373` | `#aaaeb7` | 2.74 | Composite |
| light | `a.status-chip.local-ai-license.local-ai-license--no` | Non-commercial only | `#f87171` | `#ffffff` | 2.77 | Local AI, Settings: On this computer |
| light | `button.btn-primary` | Replace | `#93c1be` | `#0f766e` | 2.77 | Settings: AI providers |
| light | `div.cv-empty` | Select a node and press 1 | `#4a5b69` | `#0b0b0c` | 2.8 | Composite |
| light | `div.cutp-surface.cutp-surface--empty` | No Clip | `#4a5b69` | `#08080a` | 2.85 | Trim |
| light | `span.text-fg-subtle.text-[10px].text-opacity-70` | ▼ | `#8d99a2` | `#fefefe` | 2.9 | Project step 4, Project step 5, Project step 6 |
| light | `span.text-[10px].font-semibold.text-fg` | 16:9 | `#14212b` | `#0f766e` | 2.99 | Project step 4, Project step 5 |
| light | `button.app-button.app-primary.text-xs` | 480p | `#9fc8c5` | `#0f766e` | 3.01 | Video |
| light | `span.text-[10px].leading-tight.text-danger` | Urdu and Arabic: not advised | `#c97571` | `#f4f7f9` | 3.1 | Voice |
| light | `span` | Auto (No Camera Hint) | `#0f6f67` | `#98c3c1` | 3.14 | Project step 5 |
| light | `div.text-[10px].uppercase.tracking-[0.18em]` | read | `#569994` | `#fafcfd` | 3.19 | Composite |
| light | `div.text-[10px].uppercase.tracking-[0.18em]` | keyer | `#4e9a83` | `#fafcfd` | 3.25 | Composite |
| light | `span.text-[11px].font-bold.text-accent` | Custom | `#0f6f67` | `#9fc8c5` | 3.31 | Project step 1 |
| light | `span.opacity-70` | 18 | `#7c838e` | `#edeff1` | 3.32 | Promo Templates |
| light | `div.text-[10px].uppercase.tracking-[0.18em]` | grade | `#a8854c` | `#fafcfd` | 3.33 | Composite |
| light | `span.ng-node__label` | MediaIn1 | `#5d5d5d` | `#b9b9b9` | 3.38 | Composite |
| light | `small` | 0 | `#808c96` | `#ffffff` | 3.43 | Sound |
| light | `span.edit-timecode__total` | 00:00:00:00 | `#808c96` | `#ffffff` | 3.43 | Color, Export, Import, Photo and 2 more |
| light | `kbd.edit-seg__key` | R | `#717a81` | `#e3e7eb` | 3.51 | Color |
| light | `button.edit-text-btn.edit-text-btn--primary` | Insert | `#b7d6d4` | `#0f766e` | 3.54 | Composite, Sound |
| light | `span.opacity-70` | 1 | `#b7d6d4` | `#0f766e` | 3.54 | Promo Templates |
| light | `small` | (over) | `#20272f` | `#5d7fa8` | 3.64 | Composite |
| light | `span` | Show in pickers | `#7a8288` | `#f8f8f9` | 3.69 | Settings: AI providers |
| light | `strong` | Blockout · Hunyuan3D v3 (fro | `#7a8288` | `#f8f8f9` | 3.69 | Settings: AI providers |
| light | `span.ck-credits` | credits | `#ffffff` | `#3f918b` | 3.71 | Images |
| light | `span.tl-clip__name` | 169_Design_4:5_1798020476390 | `#ffffff` | `#9d73bf` | 3.72 | Composite, Sound |
| light | `button.btn-secondary` | Newer version… | `#7e858a` | `#ffffff` | 3.75 | Settings: AI providers |
| light | `button.action-btn.delete` | Delete | `#ffffff` | `#ef4444` | 3.76 | Project step 8 |
| light | `small` | Costs, limits, taboos | `#77848e` | `#fefefe` | 3.81 | Project step 3 |
| light | `small` | How the story is built | `#77848e` | `#fefeff` | 3.82 | Project step 2, Project step 3, Project step 4, Project work |
| light | `label.text-[10px].bg-accent/30.text-accent` | Upload | `#0f6f67` | `#b7d4d1` | 3.82 | Nodes |
| light | `span.text-[10px].leading-snug.text-fg-muted` | Prompt adherence and complex | `#4a5b69` | `#9fc8c5` | 3.86 | Project step 1 |
| light | `span.text-[10px].uppercase.text-fg-subtle` | shape | `#5d6d7b` | `#dae9e8` | 4.25 | Design |
| light | `span.text-xs` | No shots match this filter. | `#6e777d` | `#f4f7f9` | 4.27 | Shot & Take Manager |
| light | `span.text-[11px].font-semibold.text-fg` | Typed | `#6e777d` | `#f4f7f9` | 4.27 | Voice |
| light | `small` | 8 | `#6e7c87` | `#fefeff` | 4.28 | Project step 3 |
| light | `span.pk-chip.pk-chip--ok` | done | `#047857` | `#d9e7e6` | 4.31 | Design system |
| light | `span` | there | `#d6336c` | `#fff8ec` | 4.37 | Voice |
| light | `span.sdx-note` | 35 | `#4a5b69` | `#bfcee4` | 4.39 | Set Design |
| light | `button.ppx-chip` | M | `#63727e` | `#eef3f6` | 4.45 | Timeline |
| light | `div.ppx-strip__clip` | no clip | `#63727e` | `#eef3f6` | 4.45 | Timeline |
| light | `span.block.line-clamp-2` | Configure VEO Studio and its | `#5d6d7b` | `#e6ecef` | 4.46 | Nodes |
| light | `span.shrink-0` | failed | `#5d6d7b` | `#e6ecef` | 4.46 | Nodes |
| dark | `button.cp-chip.cp-chip--on` | Y | `#eef3f8` | `#eef3f8` | 1 | Composite |
| dark | `span.aev-tick-label` | 0s | `#8a8a90` | `#5c5c5d` | 1.95 | Composite |
| dark | `span.tl-tick__label` | 0:00 | `#b6c2d0` | `#767f8a` | 2.24 | Color, Composite, Export, Photo and 3 more |
| dark | `span.edit-timecode__sep` | / | `#515862` | `#1a1f26` | 2.3 | Color, Export, Import, Photo and 3 more |
| dark | `span.text-fg-subtle.text-[10px].text-opacity-70` | ▼ | `#717c8a` | `#2d343f` | 2.96 | Project step 4, Project step 5, Project step 6 |
| dark | `span.edit-timecode__sep` | / | `#68717b` | `#1a1f26` | 3.32 | Composite |
| dark | `label.w-full.rounded-lg.bg-inset` | Prop from a picture (Trellis | `#6c7177` | `#161b21` | 3.54 | 3D Previs |
| dark | `button.cutp-dt__head.cutp-dt__head--audio.cutp-dt__head--locked` | A1 | `#7a8491` | `#212832` | 3.93 | Sound |
| dark | `span.text-[10px].uppercase.text-fg-subtle` | shape | `#8e9bab` | `#23383b` | 4.35 | Design |
| dark | `span.text-fg-subtle.text-[10px].shrink-0` | ▼ | `#8e9bab` | `#2d343f` | 4.42 | Dashboard, Project step 1, Project step 2, Project work and 1 more |
| dark | `span.text-fg-subtle.text-xs` | ▼ | `#8e9bab` | `#2d343f` | 4.42 | Images |
| dark | `span.aev-col-nr.aev-colhead` | # | `#8a8a90` | `#252526` | 4.46 | Composite |
| dark | `span.aev-col-name.aev-colhead` | Source Name | `#8a8a90` | `#252526` | 4.46 | Composite |
| dark | `span.aev-col-switch.aev-colhead` | fx | `#8a8a90` | `#252526` | 4.46 | Composite |
| dark | `span.aev-col-mode.aev-colhead` | Mode | `#8a8a90` | `#252526` | 4.46 | Composite |
