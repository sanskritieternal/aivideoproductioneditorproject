# DESIGN.md

## 1. Visual Theme & Atmosphere

Since 2026-12-13 (plan 96, stage 10) the default look is **Calm single sidebar**: one grouped sidebar, a step panel inside the Project work pages, a neutral base with one indigo accent. **Vivid cards** and **Classic** stay selectable on the Design system page. From 2026-12-05 to 2026-12-13 the default was **Vivid cards**: colourful, card based, with an icon rail and coloured icons (see section 2). The notes below on a calm, quiet interface describe the Classic style and still guide wording and density.

This product should feel like a calm creative workspace rather than a technical control panel.

- Primary inspiration: Notion-style productivity UI
- Product adaptation: slightly more cinematic and studio-oriented than pure document software
- Emotional tone: clear, editorial, approachable, organized
- Interface density: medium
- Interaction tone: quiet, confident, low-noise

The UI should help users move through complex AI workflows without making the product feel like it is built only for engineers.

## 2. Color Palette & Roles

These are the tokens of the current look in `index.css`. `src/config/designTokens.test.ts` fails when this table and the CSS differ. The other proposed styles live in `src/config/designStyles.ts`.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--app-bg` | `#0f1115` | `#f6f7f9` | Page background |
| `--app-panel` | `#171a20` | `#ffffff` | Toolbar, sidebar, panels |
| `--app-card` | `#1d2128` | `#f1f3f6` | Cards |
| `--app-inset` | `#11141a` | `#eceff3` | Fields and wells |
| `--app-border` | `#2f3742` | `#dfe3e9` | Borders |
| `--app-border-strong` | `#3c4653` | `#c3cad4` | Stronger borders |
| `--app-text` | `#f3f4f6` | `#1a1f29` | Main text |
| `--app-muted` | `#b3bbc7` | `#586373` | Secondary text |
| `--app-accent` | `#8b95ff` | `#4f46e5` | Selection, links, icons |
| `--app-action-bg` | `#4f46e5` | `#4f46e5` | Primary button fill, with white text |
| `--app-action-hover` | `#4338ca` | `#4338ca` | Primary button hover |
| `--app-success` | `#57b894` | `#047857` | Done, connected |
| `--app-warm` | `#d8b46a` | `#8a5a00` | Warning, costs credits |
| `--app-danger` | `#f08a8a` | `#b42318` | Delete, failed |

### Calm single sidebar (the default look)

The app opens in this style (`calm` in `src/config/designStyles.ts`, plan 96). The table further up is the Classic style. The same test checks this one.

| Calm token | Dark | Light |
|---|---|---|
| `bg` | `#0f0f16` | `#f6f6f9` |
| `panel` | `#171722` | `#ffffff` |
| `card` | `#1c1c29` | `#ffffff` |
| `inset` | `#12121b` | `#f0f0f5` |
| `border` | `#2a2a3b` | `#e4e4ec` |
| `text` | `#ececf6` | `#16161f` |
| `muted` | `#a8a8bf` | `#555568` |
| `accent` | `#8b83ff` | `#4f46e5` |
| `action` | `#4f46e5` | `#4f46e5` |
| `success` | `#4cc79a` | `#0f6e4e` |
| `warm` | `#e9b85d` | `#8a5200` |
| `danger` | `#ff8a5c` | `#b23a0a` |

Font: the app's own (Instrument Sans). One grouped sidebar, 8/12/16 px corners, neutral base, one indigo accent; status colours only for status.

### Vivid cards (selectable)

Vivid was the default from 2026-12-05 to 2026-12-13 (`vivid` in `src/config/designStyles.ts`). Colours: dark bg `#0c0d11`, accent `#a995ff`, action `#5b3fd0`; light bg `#eef0f4`, accent `#5b3fd0`, action `#17181d`.

Font: Plus Jakarta Sans (bundled in the app from `@fontsource/plus-jakarta-sans`; no request to Google Fonts). Every other style's fonts (Inter, Source Sans 3, Fraunces, Space Grotesk, Nunito, Baloo 2) are bundled the same way in `src/styles/bundledFonts.css`; `designStyle.ts` loads no web font and `studio.html` allows no Google host (APP-912). Cards have 20px corners and a soft shadow.

### Page colour (Vivid style)

Each page takes the colour of its kind of work (the table in `src/config/pageHues.ts`; a page that is not in the table takes the colour of its sidebar group). The app sets it as `data-hue` on the body, and `index.css` ("Page colour") turns it into four tokens: `--page-hue` (the plain colour), `--page-ink` (for text: darker in light, lighter in dark), `--page-fill` and `--page-on` (the main button and the text on it). It is used on the page title in the header (with a small coloured square), on the section titles (`pk-card__title`, `fx-section__title` and the Settings headings) on the small capital section labels (an `h2`, `h3` or `h4` with the `uppercase` class), and on the main button (`app-primary`). Nothing else changes colour, so the pages stay calm. The button fills are the hue mixed darker where white text would be too faint (pink, blue, violet), and the lighter hues (teal, green, amber) keep their colour with dark text.

## 2b. Shared rules

- Editing pages have their own variable sets; a style fills them from its tokens (`PRO_PAGES` in `designStyles.ts`). The Photo canvas and Sound's accent are left alone. A new editing page is added to that list.
- Vivid style (`vivid` in `designStyles.ts`): one colour per kind of work through the `h-*` classes (Pictures pink, Video blue, Sound teal, Export green, Script violet); coloured icon tiles `vtile`, cards `vcard`. Which page gets which colour is in `src/config/pageHues.ts`.
- Names written on top of a picture (a picture tile in a picker, `picker-tile__label`) stay light with a dark shadow in both themes, on a dark gradient over the picture; do not use `text-fg` there because it turns dark in the light theme (APP-813).
- Small notes under a control (the model evidence line, `model-evidence`) use `--fs-sm`, not `--fs-2xs`, and wrap long words with `overflow-wrap: anywhere` (APP-812).
- Colour: use a token or the matching Tailwind name (`bg-card`, `text-fg`, `border-line`). No new hex colours in components.
- Buttons: `app-button` plus one of `app-primary` (one main action per panel), `app-secondary`, `app-quiet`, `app-danger` (removes or overwrites; ask first). Each class is defined once in `index.css`.
- Scrolling: the app frame never scrolls. A document-like page is wrapped in `app-page-scroll` with `app-page` inside; a tool page gives each panel its own scroll box. A page that is only a root with cards and tables (the Script Generator pages, `sg-page`) scrolls on its own root: its root never hides vertical overflow, so a long table is never cut off. `src/config/designTokens.test.ts` fails when a page root does. A fixed multi-column layout switches on only where all its minimum widths fit beside the sidebar.
- Form controls: every input, select and icon button has a visible label or an `aria-label`.
- Both themes, at 1600 and 1024 wide: `node scripts/audit-ui-pages.mjs` against a running dev server measures every sidebar page.

## 3. Typography Rules

- Primary UI font: `Instrument Sans`, fallback to high-quality sans-serif stack
- Monospace font: `IBM Plex Mono`
- Typography should feel editorial, not dashboard-heavy
- Avoid overly tight uppercase labels everywhere
- Small helper text should remain readable and soft, not neon or high-contrast

### Type Hierarchy

Use the rem-based scale tokens in `index.css` (`--fs-2xs` … `--fs-2xl`, ratio ≈ 1.2) instead of ad-hoc pixel sizes.

- App Title: `--fs-2xl` / semibold / tight tracking
- Section Title: `--fs-xl` / semibold
- Card / panel title: `--fs-md` (0.9375rem) / semibold — the browser panels (Effects, Transitions, Titles…) all use this one size
- Body: `--fs-sm` / regular / line-height `--lh-body` (1.45)
- Meta / helper copy: `--fs-xs` / medium
- Micro labels: `--fs-2xs` (13px) / semibold / 0.08em tracking — **this is the floor; never go smaller**, in CSS too (`designTokens.test.ts`)
- The window's root size is 14 to 16px, so a rem size under 0.93rem is written `max(13px, …rem)`; `--fs-2xs`, `--fs-xs` and `--fs-sm` are written that way.
- Sizes: 13, 14, 15, 18, 20, 24px (`--fs-2xs` to `--fs-2xl`)
- A selected chip or row on a see-through accent fill is a light tint with accent or page text; a solid fill takes white text
- Timecodes and numbers: IBM Plex Mono with tabular figures

### Readability rules (apply everywhere)

- Line height 1.45 for any copy longer than a label; 1.2 for titles
- Lines of helper copy stay under ~70 characters — wrap the container, don't shrink the type
- Muted text uses `--app-muted`, never a lighter grey: contrast stays ≥ 4.5:1 in both themes
- Never colour text with fixed Tailwind greys (`text-gray-*`) in new code; use the tokens. Legacy panels are mapped to the tokens by the global overrides in `index.css` (search "Global type scale")

## 4. Component Stylings

### Header

- Sticky, translucent, paper-like surface
- Minimal chrome
- Brand area should read like a product workspace, not a developer console
- Status indicators should be quiet and compact

### Buttons

- Primary button: solid accent fill, subtle lift, no aggressive glow
- Secondary button: raised neutral surface with soft border
- Tertiary / ghost button: quiet text with hover surface only
- Avoid candy gradients except in very limited highlight areas

### Inputs

- Soft raised fields
- Clear focus ring
- Generous padding
- Placeholder copy should be instructional and plain-language

### Panels & Cards

- Rounded corners
- Soft separation through layered surfaces and subtle borders
- Prefer spacing over hard separators
- Cards should feel like organized sheets, not “control modules”

### Navigation

- Use pill- and sheet-like navigation instead of tab-strip energy
- Active items should feel selected, not “lit up”
- Keep visual hierarchy obvious between group navigation and sub-navigation

## 5. Layout Principles

### Page anatomy (post pages)

Every post page (Media, Cut, Edit, Fusion, Color, Fairlight, Deliver) follows the same left-to-right reading order, so users only learn it once:

1. **Browser / sources on the left** — what you can bring in (media, effects, tools, generators)
2. **Viewer in the centre, top** — the one fixed point on the page; it always shows the shared program
3. **Work area under the viewer** — the page's own surface (media pool, node comp, tool forms)
4. **Inspector / mixer on the right** — properties of what is selected
5. **Clip strip + shared timeline at the bottom** — the same timeline, playhead and selection on every page

Selection lives in exactly one place per page (the viewer / the timeline), and every panel reads from it. Never keep a second, private selection.

### Browsers (Effects, Transitions, Titles…)

### Panel kit (`pk-*` classes in `index.css`)

Every browser panel is assembled from the same few parts, so new panels look finished on day one:

- `fx-browser` shell: header (`fx-browser__title` + one `edit-seg`), `fx-search`, `fx-filters`, `fx-browser__scroll`, `fx-browser__footer` (or `--bar` when it carries the primary action)
- `pk-steps` / `pk-step` for guided flows (Music: read → refine → generate)
- `pk-card`, `pk-row`, `pk-list` for content; `pk-seg` for mutually exclusive choices; `pk-switch` for on/off
- `pk-details` for progressive disclosure — expert settings live behind a summary that states the current value
- `pk-chip`, `pk-score`, `pk-alert`, `pk-progress`, `pk-empty` for status. Empty states say what to do next, never just "nothing here"
- Tiles: `fx-tile` (button) or `fx-tile fx-tile--div` when the tile carries its own `fx-tile__actions`


- Header row: title on the left, one segmented control on the right
- One rounded search field directly beneath
- One row of pill filters; "All" groups results into sections with quiet uppercase headers
- Content as a thumbnail grid (16:9 tiles, name below, tooltip carries the description). Show the effect *on the actual frame* rather than describing it in prose
- Footer line with the single hint that matters right now (e.g. "Select a clip to apply effects")
- Disabled state = dimmed, never hidden; the user should see what exists before they can use it

- Prioritize whitespace and grouping over dense panel stacking
- Top-level screens should answer:
  - what this area does
  - what the next action is
  - what matters right now
- Prefer progressive disclosure for technical controls
- Avoid putting every expert option above the fold


### Calm page parts (`ck-*` classes, plan 96)

Shared parts of the new page anatomy, in one block at the end of `index.css` and as small components in `src/components/calm/CalmParts.tsx`. They add no colour tokens: everything reads `--app-*`, `--radius-*` and `--fs-*`, so every style follows. A test (`src/components/calm/ckParts.test.ts`) fails on a duplicate selector, a hex colour, `!important` or a ck- class defined outside the block.

- `ck-bar`: sticky action bar with title, hint and actions (`ck-bar__end`). One filled main button (`app-primary`) per bar; the rest are `app-secondary` or `app-quiet`
- `ck-setup`: setup chips (`ck-setup__chip`, `--on`) and a folded drawer (`ck-setup__drawer`, `ck-setup__body`) for the other settings
- `ck-split` + `ck-insp`: main area and a sticky inspector panel; stacks under 1100 px
- `ck-group` + `ck-tool`: a tool group with rows of name (`ck-tool__name`), one-line reason (`ck-tool__why`) and a button
- `ck-credits`: small pill inside a button that spends credits
- `ck-empty`: empty state that says what to do next
- `ck-confirm-bg` + `ck-confirm`: look of the confirm dialog

### Steps and tools (Project Hub)

The left navigation lists **steps** in production order: Script → World (optional) → Concept → Storyboard → Filming → Review → Marketing. Everything else is a **tool** that opens from a step and never gets a step number: Projects and Team from the header, Director and Scene Wall from the Storyboard bar. A tool page shows "Storyboard · tool" and one "‹ Back to Storyboard" control instead of prev/next. Checkmarks come from content (script written, references with images, frames, videos, review, promo assets), never from position.

**Scene strip.** Storyboard and Filming carry the same chapter strip: All · Sc 1 · Sc 2 … with per-scene progress (frames or videos out of shots). Selecting a scene scopes the board, the Director, "Generate from Script" and "Film"; a new shot list for a scene merges into the existing list. When a scene is complete the strip offers "Next: Sc N+1". Scene Wall (Pro) is the wall view of the same scenes for long scripts; picking a scene there selects it in the strip.

### Prompt preview

Wherever a prompt is typed (Concept card, Storyboard and Filming inspectors, the Image and Video generators) a "Prompt for <model>" disclosure (PromptPreview) shows the text exactly as it reaches the selected model after the per-model shaping, with presets in place and a Copy button. Generate is one click: a Concept card without a written prompt gets one from the AI first, in the voice of the selected model; a shot without a motion prompt gets one when it is filmed and keeps it.

### Phase bars (Project Hub)

Every production phase opens with the same bar, in this order:

1. **Title row** — phase name + one sentence, primary action on the right (`app-button app-primary`), then "Next: …" as a quiet secondary. One primary per bar, never two.
2. **Tools row** — only the picks that change *what* gets generated (aspect ratio, model, length). Labels are small uppercase, groups have no boxes.
3. **`phase-settings` disclosures** — everything that tunes *how* (camera, lens, persona filter, LoRA, model-specific options, context memory). The summary always states the current value, so a closed disclosure still tells you what is set.

No `hover:scale-105`, no coloured hero buttons per phase (green/cyan/amber/blue): colour would have to mean something, and here it did not.


### Shot boards (Storyboard, Filming)

Shots are a grid of small 16:9 tiles — frame, shot number, scene slugline, one line of description, a status chip (Generating… / Video / Frame ready / No frame / score). One tile is selected; its full editing card renders **once**, in a sticky inspector beside the grid, with ‹ › to step through shots. The board shows *what exists*; the inspector shows *how to change it*. Never render the full card for every shot.

## 6. Depth & Elevation

- Use soft, diffuse shadows
- Limit strong glows and sharp gradients
- Prefer layered paper/surface depth over sci-fi glow depth

## 7. Principles that make the software feel effortless

Distilled from the NLE research (Resolve, FCP, Premiere) and the UI/typography feedback; check new work against these.

1. **Reduce to the essential.** A panel shows one primary action and hides expert options behind progressive disclosure (`<details>`, "Advanced", segmented sub-tools). If a screen needs a legend, it has too much on it.
2. **Visual hierarchy before decoration.** Size and weight carry hierarchy; colour is reserved for the one primary action and the accent on the selected item.
3. **Consistency is the feature.** Same header, same search, same filter pills, same tile, same inspector layout on every page. Reused patterns are what let people work "without thinking".
4. **Immediate feedback.** Every action answers within 100 ms: hover lifts a tile, a fader moves the meter, a generate button reads "Generating…" and the status line says where the result landed.
5. **Whitespace is structure.** Group with spacing first, borders second, boxes-in-boxes never.
6. **Typography is the interface.** One sans family for UI, one mono family for numbers, a fixed scale, a readability floor. Text that is hard to read is a bug.
7. **Accessible by default.** Keyboard reachable buttons, `aria-label` on icon-only controls, visible focus rings, contrast ≥ 4.5:1, no colour-only meaning.
8. **The timeline is the truth.** Whatever a page does, it reads from and writes to the shared sequence, so nothing the user does is ever "somewhere else".
9. **Make it a pleasure.** Small, fast, physical motion (a tile lifting, a meter bouncing) rewards use; long spinners and modal detours punish it.

## 7b. Do's and Don'ts

### Do

- Use calm neutral surfaces
- Write labels in user language
- Make complex flows feel guided
- Keep high-frequency actions visually obvious
- Reduce visible technical jargon in default views

### Don't

- Don’t make screens feel like engineering dashboards
- Don’t overuse uppercase labels or badge noise
- Don’t stack too many bordered boxes inside bordered boxes
- Don’t make providers, model IDs, or internal backend concepts the visual hero
- Don’t use purple-on-black neon UI language by default

## 8. Responsive Behavior

- Header actions should collapse cleanly without feeling cramped
- Workspace navigation should wrap into clear rows, not dense button clouds
- Maintain large tap targets
- Preserve the same visual hierarchy on smaller screens

## 9. Agent Prompt Guide

Use this style when designing or refactoring UI:

"Design this interface as a calm creative workspace inspired by Notion, adapted for AI media production. Use soft dark-neutral surfaces, editorial spacing, restrained accent color, clear hierarchy, and plain-language labels. Reduce technical dashboard energy. Prefer sheet-like panels, subtle borders, and readable typography over bright gradients, dense chrome, and control-heavy layouts."
