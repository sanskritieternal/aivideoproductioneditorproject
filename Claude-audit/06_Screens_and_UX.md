# Screens and ease of use

Version 4.0.20 (commit 9dfbd074). How the app looks and feels to use, page by page and across pages.

## How to read this

- **Seen** means I opened a screenshot, or the check is listed as seen running (L1 to L14).
- **Read** means checked in code (file and line, or finding id).
- **My view** means my own judgement.
- **Proposal** is an idea for you to decide. Nothing here is built.

Limits of this look:

- The screenshots show **Pro mode only**. I did not see Simple or Standard on screen. What they contain comes from code.
- Most screenshots are of empty pages, or of a very small film.
- Nothing was checked with a real provider key.
- The repository's screen check counts a page that never opened as clean (scripts/audit-ui-pages.mjs:366). Some early screenshots only show "Opening page...". I used the repeated, loaded ones.

Related reports: [coverage](01_Coverage.md), [features and decisions](02_Features_and_decisions.md), [AI prompts and models](07_AI_prompts_and_models.md), [one file per page](modules/).

## The short answer

- The frame of the app is consistent and tidy. The automatic check found no page errors, no clipped, overlapping or low-contrast controls, and no side scrolling, on 320 captures.
- The trouble is not the look. It is **amount** (too many pages and controls at once) and **trust** (work that disappears, typed text that changes, jobs that stop when you leave a page).
- **The data-loss and money faults matter more than any layout change.** Fix those first.

## What already works well

| What | How I know |
|---|---|
| One header on every page: page name, one-line purpose, project, saved state, undo, mode, Activity | Seen |
| Project work shows "Step n of 10", with back and next links and a "Next step" card | Seen |
| Batch buttons say count, time, size and price before you press | Seen (Concept, Storyboard) |
| Ctrl K finds a page or tool | Read, src/config/commandPalette.ts |
| Questions marked as dangerous (such as delete) start on Cancel; Escape answers no | Read, src/components/AppDialogHost.tsx |
| A page that crashes shows a message with "Save project now" | Read, src/components/WorkspaceErrorBoundary.tsx |
| Activity list with Cancel, Retry and Open | Read, src/components/ActivityCenter.tsx |
| A keyboard "skip to content" link | Read, src/config/skipLink.test.ts |
| Fast with 500 shots: Storyboard opens in 1.35 s, typing stays at 16 to 24 ms a key | L12 |
| Scene Map, Composite and Series have helpful empty screens with a button | Seen |

## Navigation and sidebar

### Facts

- Pages listed per mode: **Simple 32, Standard 56, Pro 59** (src/config/uiModes.ts plus 7 tools in src/workspaces/studioToolsRegistry.ts). In Standard and Pro, one of "Director" or "Requests" is hidden by your role, so you see one page fewer. Simple has neither.
- Pro groups: Project 13, Script Generator 5, Scene Tools 4, Create 19, Edit 8, Review 4, Deliver 1, Help 5.
- At 1600 wide, the sidebar is cut off after the third Scene Tools item. Create, Edit, Review and Help need scrolling. At 1024 wide, only the Project group and the Script Generator heading show. (Seen)

### Confusing names (seen and read)

| Words | Where they are used |
|---|---|
| Library | Project group (media), and Script Generator group (niches, styles) |
| World | A step inside Project work, and a page under Create |
| Review | A sidebar group, a step inside Project work, and "Review grid". The group's approval page is called "Director", which is also a tool under Storyboard |
| Deliver / Export | Two entries for the same work. You decided to keep both, so this is not a proposal |
| Microdrama | The page mostly says "Series now has its own page" (seen) |

### Proposal

Keep your calm single sidebar, the pinned group, folding, Ctrl K and the separate Scene Tools group. Change the order, what is open by default, and the duplicate names.

```
[ Current project: Audit film ]
[ Find a page or tool   Ctrl K ]

PINNED
MAKE A FILM            (open)
  Dashboard
  Projects
  Project work
  Series
  Script Generator  >  (Runs, Topics, Wizard, Styles and formats, Settings)
  Library
CREATE                 (folded)
EDIT AND SOUND         (folded)
SCENE TOOLS            (folded)
CHECK AND PUBLISH      (folded)
MORE                   (folded)  Team, Plugins, Local AI, Brand Kit, Research,
                                 Moodboard, Guide, Changelog, MCP, Design system
----
Deliver   Folder   Settings
```

- Rename the second "Library" to "Styles and formats", and the "World" page to something like "3D world".
- Decide whether Microdrama stays as its own entry or moves into Series. Its four other tabs must keep a home.
- The sketch does not name every page. Distribution, Requests and Director would go under "Check and publish"; Microdrama waits on the choice above.
- A renamed page needs its guide updated (your repository rule).

## The three interface modes

### Facts

- The default mode is **Simple** (src/config/uiModes.ts).
- Simple has **no Script Generator** at all. It also lacks Library, Moodboard, Upscale, Trim, Photo, Color and Composite. It does show Team, MCP, Changelog, Plugins and Local AI (read).
- Some buttons open a page your mode hides. You are then thrown back to Project work, and the button looks dead (F-0469, confirmed).
- The mode switch sits in the top bar on every page (seen).

### My view

Simple is short in some places and long in others. A new user cannot find the script writer, but can find MCP.

### Proposal

| Mode | Contains | Rule |
|---|---|---|
| Simple | The path from idea to file: Dashboard, Projects, Project work, Script Generator, Series, Library, Images, Video, Voice, Timeline, Export | Every button either works or says "Turn on Standard to use this" |
| Standard | Simple plus editing and scene tools | same |
| Pro | Everything | same |

**Your decision:** is Script Generator part of Simple? Is Simple still the right default for you?

## Project work layout

### Seen

- At 1600 wide there are **two sidebars** side by side before the work starts.
- Concept and Storyboard show small cards on the left and a long, narrow detail panel on the right. The shot picture, the thing you judge, is small.
- At 1024 wide the step list becomes a slim column of numbers. This works well. A collapse button also exists at 1600.
- At 1024 wide, Storyboard shows about ten buttons, a row of setting chips, a setup line and the "Add Extra Shot" box before the first shot is fully visible.

### Proposal

Use the slim step column by default. Give the chosen shot a large viewer. Move rare actions into "More".

```
| App     | 1 | Step 5 of 10  Storyboard      [Generate remaining (3) · $0.42] [More v] [Next >] |
| sidebar | 2 |-------------------------------------------------------------------------------|
|         | 3 | Shots        |        LARGE PICTURE OR CLIP          | Shot 3 details       |
|         | 4 | [1] gate     |                                       | Action               |
|         |(5)| [2] gate     |   takes:  [v1] [v2*] [v3]  Compare    | Camera, lens, light  |
|         | 6 | [3] gate  *  |                                       | Spoken line          |
|         | 7 | + add shot   |  [Make again]  [Use this take]        | Advanced >           |
```

"Add Extra Shot" currently can overwrite pictures (F-0014, P0, seen as L3). Fix that before moving or promoting the button.

## Images, Video and other long forms

- **Seen:** Images and Video are long forms. Results sit in a narrow column at the right. There is no large viewer and no side-by-side view.
- **Decision to respect:** you kept the longer Images page on purpose. So this is an addition, not a redesign.
- **Seen:** Images and Video show prices in **credits** ("18 credits", "36 credits est."). Concept and Filming show **dollars** ("about $0.14 a picture").

**Proposals:** a large result viewer above the history; "make 2 to 4" with a compare view; keep the typed prompt when you leave the page; one money unit, or both together.

## Comparing takes

### What exists today

| Where | What you get | Source |
|---|---|---|
| Storyboard, "Compare Versions" | Two **pictures** side by side, with Set Current. No clips | read, src/workspaces/ProjectHubWorkspace.tsx:5861-5990 |
| Filming | Clips one at a time, with left and right arrows | read, src/workspaces/project-hub/FilmingPhase.tsx:2048-2078 |
| Filming, take review | The AI watches up to six takes and names the better one | read, src/workspaces/project-hub/ShotTakeReviewPanel.tsx |
| Review grid | The frame next to the start, middle and end of its clip | read, src/components/ShotReviewGrid.tsx |
| Shot & Take Manager | Small thumbnails; use and archive takes | read; saving breaks archived and reordered takes (FT-SHOT_MANAGER-01 and 02, see [module file](modules/SHOT_MANAGER.md)) |

So **you cannot watch two clips side by side** in the places above (read). The compare window also has poor keyboard support (F-0586, one reader only).

### Proposal: one compare window, used everywhere

```
 Shot 3: compare takes                                    [x]
 [ take 2  v ]                      [ take 4  v ]
 +----------------------+           +----------------------+
 |       clip A         |           |       clip B         |
 +----------------------+           +----------------------+
 Space: play both together   < >: frame step   1 / 2: pick
 model, seconds, price               model, seconds, price
 AI note                             AI note
 [ Use this take ]                  [ Use this take ]
```

Open it from Storyboard, Filming, Review, Video and Shot & Take Manager. It can start from the existing picture window.

## Forms: typed text that changes by itself

My view: this is one of the most irritating patterns in the app. In most of these cases the box "cleans" or limits what you type while you are still typing. F-0079 has another cause: slow saving.

| Where | What happens | Id |
|---|---|---|
| Brand campaign boxes | Spaces vanish, words stick together | F-0017 (P1) |
| Script Generator, step 6 | No space, comma or new line in Tags, Hashtags, Covers | F-0070 (P1) |
| Series World book and Setup | Letters get lost, cursor jumps (slow save) | F-0079 (P1) |
| Publish details, Tags | Comma and space vanish | F-0264 |
| Focal length | Typing 50 gives 80 | F-0265 |
| Logo size and opacity | Typing gives another number | F-0138 |
| Composite number boxes | Cannot type some two-digit values | F-0162 (one reader only) |
| Review score | Clearing the box jumps to 1 | F-0313 (one reader only) |

**Proposal:** one shared text box and number box. They keep what you typed, and tidy it only when you press Enter or leave the box. A good example already exists: src/workspaces/script-generator/ui.tsx:15-35. Add a test that types letter by letter.

## Waiting and long jobs

My view of the common problem: **long jobs are not managed in one place for the whole app**. Some stop or vanish when you leave the page; others cannot be stopped at all.

| What happens | Id |
|---|---|
| Leaving Nodes during a run keeps spending, with no Stop button | F-0040 (P1) |
| Leaving Upscale drops waiting jobs and paid previews | F-0102 (P1) |
| Cancel on Upscale does not stop the provider, and the paid result is lost | F-0103 (P1) |
| Leaving Promo Templates cancels the video export | F-0299 |
| Changing Avatar tabs loses progress and allows a second paid run | F-0131 (one reader only) |
| A batch keeps running after you open another project, and can write into it | F-0011 (P0) |
| A composite video render cannot be cancelled | F-0158 |
| Gemini and local AI chats have no Stop and show no tool activity until the end | F-0113 |

**Proposal, one rule for every long job:**

1. It appears in Activity with its project name.
2. Leaving a page never stops it or hides it.
3. It has Stop. If the provider may still charge, Stop says so (you already accepted this for shot runs).
4. A paid result is saved the moment it arrives.
5. The same job cannot be started twice by accident.

## Errors and messages

| Problem | Id |
|---|---|
| A crash outside the page area leaves a blank window | F-0471 (one reader only) |
| A bulk run stopped by the spending limit reports success | F-0142 |
| Good news is shown in the red error bar | F-0585 (one reader only) |
| Write All Prompts hides failures | F-0584 (one reader only) |
| A free desktop app shows "License Required" and buy buttons that fail | F-0416 |
| Cost fields are locked for the default user, with no reason | F-0415 |
| German words on English screens | F-0520, F-0535, F-0568 (one reader only) |

**Proposal:** every error says what failed, whether you were charged (if known), and one button for the next step. Every greyed control says why. You already decided this for model options.

Undo is part of trust too. One slider drag can fill the whole undo history (F-0049, F-0366). Some one-click replacements and deletes have no question and no undo of their own (F-0021, F-0453). For Previs sketches there is no question either; the global Undo works only for sketches drawn in the current session (F-0050, partly right).

## Empty screens

| Page (seen) | What it shows | Proposal |
|---|---|---|
| Shot & Take Manager | "No shots yet" and advice, no button | Add "Open Storyboard" |
| Script Generator Wizard | Almost blank, "Go to Runs" in the corner | Put "New run" in the middle |
| Color | "No clip selected", many empty panels; a small "Edit page" button at the top | Say "add clips on the Timeline" in the middle, with a button |
| Export | "The timeline is empty" and a line telling you to add clips on the Edit page; Export is greyed. The bottom page bar leads to Edit | Put an "Open Timeline" button in the message itself |
| 3D Previs | Mostly black space; "Build from storyboard" | If there are no shots, say so and link to Storyboard |
| Video, Images | A long form with empty result, history and library boxes | Show an example result or a ready-made example prompt to start from |

Distribution and Brand Kit show no controls without a project or the desktop app (measured). They should say which of the two is missing.

## Keyboard and accessibility

| Problem | Id | Weight |
|---|---|---|
| Smallest text is about 12.2 px, and 11.4 px on narrow windows; the rule is 13 px | F-0170 | confirmed |
| Ctrl plus, minus and 0 do nothing, so you cannot enlarge text | F-0427 | confirmed |
| Ctrl+S is shown in the menu but does nothing | F-0441 | confirmed |
| Space and Enter do not press focused buttons on Import and Photo | F-0219, F-0250 | one reader only |
| Style, shot type, light and model lists cannot be used by keyboard | F-0538, F-0577 | one reader only |
| Several windows ignore Escape or are not announced as windows | F-0571, F-0628, F-0586 | one reader only |
| Shortcuts stay active behind an open question | F-0690 | one reader only |
| Trim tool keys shown on buttons do nothing | F-0479 | confirmed |

The automatic check also counted small click targets (Topics 98, Photo 2, Storyboard 1) and unnamed controls (Storyboard 3, Filming 3).

**Proposals:** raise the smallest text to a true 13 px and allow zoom (cheapest, biggest comfort gain). Use one shared window part for every pop-up. Make pickers real buttons.

## Page by page (only what is worth saying)

| Page | Seen on screen | Suggestion |
|---|---|---|
| Dashboard | Clear. Shows "Providers connected 0 / 28" | Say "none set up" and link to Settings |
| Projects | Clear filters and search | Keeps only eight films (F-0064, P1). Fix first |
| Project work | See above | Larger viewer, slim step list |
| Script Generator Topics | Long stack of boxes before the list; 405 controls | Put the list first; fold "Add a topic" and "Channel" |
| AI Assistant | Good chat layout; several rows of agent switches on top | Fold the agent settings into one line |
| Images, Video | Long forms, small results | Large viewer, compare |
| Sound | Full workspace. At 1600 the loudness box is cut at the right edge | Let the right column shrink |
| Timeline, Color, Set Design, Nodes, Export, Scene Map | Full workspaces | Keep the layouts |
| Composite, Previs, Explainer Videos | Mostly empty space before you start | A short "start here" block |
| Microdrama | Mostly a pointer to Series | Decide its future |
| Shot & Take Manager | Simple and clear when empty | Fix saving before relying on it |

Details for each page are in [modules/](modules/).

## Suggested order

1. Data loss and money: F-0001 to F-0014 and the P1 items above.
2. The shared text and number boxes.
3. One rule for long jobs.
4. Text size and zoom.
5. Buttons that lead to hidden pages (F-0469), then what Simple mode contains.
6. One compare window for takes.
7. Project work layout.
8. Sidebar order and names.

This order is my view.

## Questions for you

1. Should Script Generator be in Simple mode?
2. Should Microdrama move into Series?
3. May the sidebar groups start folded, with "Make a film" open?
4. One money unit (dollars or credits), or both side by side?
5. Do you want the large shot viewer on Storyboard and Filming?
