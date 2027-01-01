# 10 — UI/UX Transformation Audit

> Evaluates **functionality, interaction architecture, and workflow efficiency**—not superficial color/font tweaks. Grounded in `DESIGN.md`, `index.css` (421 KB), `designTokens.test.ts`, and live workspace code.

## 1. Current UX Strengths (Preserve)

- **Calm single-sidebar default (`plan 96`)** with selectable Vivid/Classic styles and **automated token guardrails** (`designTokens.test.ts`: max `317` hex colors in `.tsx`, max `86` `!important`, minimum 13px font floor, single button definitions).
- **Strong pro-grade anatomy in editing suites**: `Sound Pro` (Fairlight/Pro Tools/Studio layouts + pro keybindings), `Edit Pro` (viewer/timeline/inspector/proxies/render cache), `Set Pro` (Outliner/Viewport/Properties/Timeline), `Shot Designer` (photometric plan + live warnings), `Voice Studio` (casting, backups, waveform preview).
- **Mode filtering** (`Simple`, `Standard`, `Pro` in `uiModes.ts`) keeps beginners out of 60-page overwhelm without renaming pages across modes.
- **Built-in Live Guides & Design System pages** reduce drift from real code.

## 2. Structural UI/UX Problems Found

| Area | Verified Problem (Source Evidence) | User Impact |
|---|---|---|
| **Image Generation feels like a long vertical form** | `ImageGenerationWorkspace.tsx` (5,743L) stacks 5 tabs + LoRA trainer + ComfyUI config in a single scrolling form; no interactive mask/inpaint canvas, no cancel button, no take-comparison strip (`plan 86`), `handleReuse` silently duplicates style modifiers. | Operators guess results, lose edits, and bounce to Photo/Video constantly. |
| **Video Generation lacks history & clear controls** | `VideoGenerationWorkspace.tsx` (3,066L): zero persistent history (ephemeral 12 items), `Auto` hides storyboard/element/motion ref controls, `kling-motion` params hardcoded (unlike Avatar), audio forced on with no toggle, `Stop waiting` leaves jobs billing. | Repeat spend, hidden capabilities, poor directorial control. |
| **Sidebar fragmentation (64 pages!)** | 7 groups with overlapping concepts (`Project work` vs `ScriptFlow` vs `Script Generator` vs `Auteur` vs `Microdrama` vs `Series`; `Set Design` vs `Scene Map` vs `3D Previs` vs `Choreography` vs `World`). `LOCAL_AI` spoofs an active sidebar entry while actually opening Settings modal. | High cognitive load; users can't tell which page owns the source of truth. |
| **Navigation & Command Palette limited** | `commandPalette.ts` searches only pages + 2 actions (`Settings`, `Open project folder`); **collides with Edit `Ctrl+K` (split clip)**; cannot jump to a shot, character, asset, or preset. | Slow navigation in large 50–100 shot projects. |
| **Inconsistent Workspace Layouts & Dockability** | Only `Edit` and `Sound` support layout presets; `ImageGen`, `VideoGen`, `Nodes`, `Moodboard`, `ShotManager` lack dockable/resizable multi-panel panes, pop-out reference viewers, or fullscreen focus mode. | Poor utilization of wide 1600px+ / dual-monitor studio setups. |
| **Broken / Glitchy Interactions Verified** | `Moodboard`: double wheel zoom (`L711`+`L736`), broken sidebar drag-drop (`L949`), nested `<span role="button">` inside `<button>` (`L959`). `Microdrama`: opens onto a dead `'series'` redirect stub (`L193`). `Previs`: uncontrolled `defaultValue` camera-move `<select>` (`L396`). `Design`: rotation-blind resize, unconfirmed template overwrite, zero undo. `KnowledgeGraph`: non-deterministic 420-frame jitter, non-focusable SVG nodes. `Review`: missing `app-page-scroll`. | Frustrating, untrustworthy studio feel. |
| **Silent / Unclear Cost & Preflight Feedback** | `Auto` routes bypass pricing check; `TopicsWorkspace` auto-spends on mount; `BulkQueue` shows 4 false-ready routes & wrong `1000` limit text; `ImageGen`/`VideoGen` don't show a **pre-spend diff** (exact effective model, ordered refs, excluded refs, compiled prompt diff, cost range). | Trust erosion & surprise API bills. |
| **Accessibility Gaps** | Nested interactive element (`Moodboard:959`), `OutfitWorkspace:334` unlabeled `x` button, `KnowledgeGraphPanel` zero keyboard access, `ShotTakeManager` global `Ctrl+Shift+F` ignores active modal, `Moodboard` global `Ctrl+A`/`Delete` intercepts modals, `DesignSystemWorkspace` hand-written partial token list. | Blocks keyboard-first pros and WCAG AA compliance. |
| **Inconsistent Undo/Redo & Empty/Error States** | Undo exists in Set Pro/Scene Map/Sound/Edit/Motion — **missing** in `Moodboard`, `Design`, `Previs`, `Auteur` Library delete, `SceneWall` card delete. Partial load errors silently hidden in `AssetLibrary:250`. | Fear of destructive clicks. |

## 3. Redesigning Image & Video Generation into Pro Creative Workspaces

Transform both `IMAGE_GEN` and `VIDEO_GEN` from stacked forms into a **4-Zone Pro Studio Workbench** (preserving Simple mode as a streamlined single-column preset view):

```text
+------------------------------------------------------------------------------+
| [Model & Auto Route Pill]  [Pre-Spend Cost & Policy Badge]  [Job Queue] [Fit]|
+-------------------+-----------------------------------+----------------------+
| LEFT: Assets/Refs | CENTER: Live Viewer & Take Canvas | RIGHT: Inspector     |
| - @Characters     | - Fullscreen / Zoom / Safe Frames | - Prompt Modes:      |
| - Environments    | - Mask / Inpaint / Outpaint Brush |   Plain/Smart/Auteur |
| - Props/Moodboard | - Side-by-Side / Wipe Compare     | - Diff Preview       |
| - Start/End/Audio | - Multi-Keyframe Strip (Video)    |   (Raw -> Adapted)   |
| - Ordered Pin #1..| - Animate / Retake / Send to Shot | - Camera/Lens/Light  |
+-------------------+-----------------------------------+----------------------+
| BOTTOM: Filmstrip / Take History (IDB-persisted, seed/model/ref filter/pin)  |
+------------------------------------------------------------------------------+
```

**High-impact workflow upgrades:**
1. **Pre-Spend Flight Check Drawer**: Shows exact resolved engine (never `"Auto"`!), estimated cost range, ordered references attached vs *excluded* (with reason), and collapsible prompt diff before spending.
2. **Take Comparison & Lineage Strip**: Compare 2–4 takes by seed, engine, reference set, or prompt revision (swipe/grid/onion-skin). Pin hero take → one-click **Send to Shot #N** or **Animate (preserving prompt & auto-switching to I2V)**.
3. **Direct Manipulation**: Brush masks for inpaint/outpaint, drag-and-drop reference reordering (changing priority order), drag-onto-frame to set Start/End keyframe, Ctrl+Z undo on parameter/prompt changes.
4. **Live Progress + Real Cancel**: Inline ETA, queue position, and HTTP-aborting Cancel button wired directly to the Durable Job Queue.

## 4. Information Architecture: From 64 Flat Pages to 6 Calm Studio Modes

Keep **every capability reachable** (plus `Ctrl+K` omnibox) while organizing navigation by filmmaking *intent* rather than implementation history:

| Studio Stage (Top/Sidebar) | Primary Workspaces | Embedded / Contextual Sub-Tools |
|---|---|---|
| **1. Home** | Dashboard, Projects, Series, Distribution | Activity/Approval Inbox, Brand Kits |
| **2. Develop** | **Script Studio** *(Wizard / Quick / Auteur)*, **Research** *(Web / Graph / NotebookLM)*, **Visual Board** *(Unified Moodboard)* | Topics, Script Library, Story Bible & Lore |
| **3. Plan** | **Project Hub** *(Setup → Director → Storyboard → Filming)*, **Scene Studio** *(Set Pro / Camera Plan / Lighting / Previs / Choreography)*, **Shot & Take Manager** | Scene Wall (phase), Character & Identity Sheets |
| **4. Create** | **Image Workbench**, **Video Workbench**, **Workflow Nodes**, **Bulk Queue**, **Avatar & Performance**, **Voice Studio**, **Design Canvas**, **World Gen** | Short-Form Tools (*Reel, Promo, Explainer, Clipping, Music Video*) |
| **5. Post** | **Import**, **Cut (Trim)**, **Edit (Timeline)**, **Photo**, **Upscale**, **Composite (Fusion/AE/Nuke)**, **Color**, **Sound (DAW)** | B-roll Finder, Split into Layers, VR/360 Viewer |
| **6. Review & Ship** | **Analysis**, **Review (Director)**, **Requests (Artist)**, **Export & QC Gate** | AI Assistant Drawer (persistent side panel), Error Log, MCP, Plugins, Settings/Local AI, Guide/Changelog/Design System |

## 5. Interaction Standards to Enforce Studio-Wide

- **Keyboard-first**: Resolve `Ctrl+K` collision (e.g. `Ctrl+K` palette globally, `Ctrl+B` / `Cmd+B` blade in Edit — or configurable keymap table with conflict detector!). Scope all workspace shortcuts to focused container (never intercept `Ctrl+A`/`Delete` inside modals).
- **Dockable / Split / Fullscreen Engine**: Shared `<SplitPane>` / `<DockWorkspace>` primitive with layout persistence (`Simple` locked calm default; `Pro` resizable + dual-monitor pop-out preview).
- **Universal Drag-and-Drop**: Drag any asset from Library, Moodboard, Shot strip, or History straight onto Reference Tray, Start/End Frame, Timeline, Set Design, or Node Input port.
- **Accessible by Construction**: Add automated Playwright `axe-core` + keyboard-focus sweep to `scripts/audit-ui-pages.mjs` across dark/light at 1600px and 1024px (`F-125`).
- **Beginner ↔ Pro Progressive Disclosure**: Simple mode hides node graphs, OCIO, ComfyUI JSON, and photometric watts while keeping one-click **Director Run** and clear pre-spend cost confirmation; Pro mode reveals full raw controls, JSON inspectors, scopes, and keyframe curves.
