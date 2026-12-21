# Plan 101: three new pages inspired by taruma's AI-filmmaking tools

Status: Stages 0-4 built 2026-12-22, all three pages wired and working, full test suite green (6550 pass, 0 fail, 5 skipped), UI audit clean in dark/light at 1600/1024 for all three. Unreleased, not yet packaged. Date: 2026-12-22. Owner answered all four open questions 2026-12-22 (see "Result" at the bottom); build result is in the new "Result 2: built 2026-12-22" section below.
Owner decisions are marked **Owner**. Each stage ends with a gate: the next stage starts only when its gate passes.
Tracker: APP-968. Source: owner request 2026-12-22, asking whether to add features from four repos by GitHub user `taruma` (ScriptFlow, SceneFlow, StageFlow, and the planned "ShotFlow").

**Name collision fixed 2026-12-22:** this app already had a sidebar page named "ScriptFlow" (our own script-to-scenes-and-prompts page, page id `SCRIPTFLOW`), which the owner pointed out would be confusing next to taruma's actual `ScriptFlow` repo and the new pages below. The existing page is renamed to **"ScriptFlow Gen"** (page id unchanged, so nothing that reads the id breaks); see `CHANGELOG.md` [Unreleased]. Nothing in this plan is named "ScriptFlow".

## What was researched

- **ScriptFlow** (`taruma/ScriptFlow`, v1.5.1): browser-only script editor for an "Auteur Script" format (staging blocks + an [EXECUTION] section of moments), with Graph/Timeline/Source/Export/Eval views and optional Gemini co-writing.
- **SceneFlow** (`taruma/SceneFlow`, v2.6.0): syncs a screenplay/Auteur Script against a reference video (YouTube or local) with manual time-coded cues, to evaluate how well AI-generated footage followed the script. No automatic cue extraction.
- **StageFlow** (`taruma/stageflow`, v1.3.0): a 3D "choreography diorama" — YAML camera/blocking scores played on a Three.js stage with a camera rig, film-gate frustum and depth-of-field, synced to a reference video; a headless CLI records the viewport to MP4.
- **ShotFlow**: does not exist (404 on GitHub). Its described predecessor is not "ShotBuddy" but **`taruma/shotbase`** (forked from Albert Bozesan's ShotBuddy): a local Python/JS asset manager with shot-keyed versioned takes (`SH010_v001.png`), a drag-reorder grid, and image/video/audio assets.

All four are solo-maintainer, pre-1.0, "vibe-coded" (their own word) standalone React/Vite web apps (or, for shotbase, a local Python+JS app). None publish an npm package, expose an API, or offer an embeddable widget — there is nothing to install. Their only portable part is a pure-TypeScript `core/` layer (parsers, math, schemas) with zero UI. **Owner decided (2026-12-22): build natively, inspired by the ideas, rather than vendor their code.**

## Why three new pages, not gap-fill on existing ones

This app's own history (`tracker/APP.md`, plans 82–95, `OWNER_TODO.md` L-13, L-20, L-22) is built on top of upstream `github.com/LudwigKienle/ai-video-production-editor`, and periodically ports upstream commits ("Upstream ___" plans). Two of the three taruma-inspired ideas have a natural home in files that upstream already touches and will keep touching: camera-blocking previs overlaps Scene Map and 3D Previs, and shot/take management overlaps the Library. Building taruma-inspired features *into* those files would put our own code and a future upstream merge on the same lines, which is exactly the kind of conflict this project has repeatedly had to resolve by hand (see plan 85's cherry-pick conflicts).

**Owner decision (2026-12-22): keep every taruma-inspired feature in its own new page and its own new files, so a future upstream merge to Scene Map, 3D Previs or the Library never touches taruma-inspired code.** The only shared files a new page must still touch are the small, low-conflict registration points — `src/config/workspaceNav.ts` (sidebar entry), `src/config/uiModes.ts` (which modes show it), `src/config/pageHues.ts` (colour) and the `App.tsx` routing switch — each a short, additive line per page, the same four files every existing page already registers in.

## What this app already has (for context, read 2026-12-22, nothing run)

| Idea | Taruma's repo | What it adds there | What this app already has |
|---|---|---|---|
| Script → scenes → prompts | ScriptFlow | Auteur Script grammar (staging blocks + execution moments), Graph/Timeline/Export/Eval views | [PAGE_SCRIPTFLOW.md](../docs/pages/PAGE_SCRIPTFLOW.md): splits a script into scenes, writes/varies a video prompt per scene, templates, then film/voice/storyboard/export. No staging-block grammar and no graph/timeline pacing view. |
| Script-to-video sync & evaluation | SceneFlow | Manual time-coded cues linking script lines to a reference/YouTube video; scores how well AI video followed the script | [PAGE_REVIEW.md](../docs/pages/PAGE_REVIEW.md) (Director): scores concept/storyboard/video 1-10 with notes and change requests. [PAGE_PROJECT.md](../docs/pages/PAGE_PROJECT.md) "Review all takes": Gemini watches each filmed clip with sound and scores it, and picks the best take when there are several. **Gap this plan fills:** no scrubbing cue timeline synced to a finished video, with the matching script line highlighted as it plays. |
| Camera-blocking previs | StageFlow | YAML "choreography as code", 3D diorama with camera rig, film-gate frustum and depth-of-field, synced to a reference video; headless CLI recorder | [PAGE_SCENE_MAP.md](../docs/pages/PAGE_SCENE_MAP.md): 2D/3D blockout, camera plan, blocking timeline, shot list, export. [PAGE_PREVIS.md](../docs/pages/PAGE_PREVIS.md): storyboard to 3D scenes, animatic. These stay as they are (upstream-merged territory); the new page below is a separate, text-first sketchbook, not a replacement. |
| Shot/asset/take manager | shotbase (ShotFlow's unbuilt namesake) | Shot-keyed folders with versioned takes, drag-reorder grid, archiving, audio assets | [PAGE_ASSET_LIBRARY.md](../docs/pages/PAGE_ASSET_LIBRARY.md): browse/filter/search all media. "Review all takes" already versions and scores takes per shot on `ShotPrompt`. These stay as they are too; the new page below is a dedicated by-shot take browser, not a replacement. |

## The three new pages

### 1. Script Cue Timeline (new sidebar page)

Script-to-video sync and evaluation, inspired by SceneFlow. Load a reference or final-render video (local file or URL, same CORS caveat SceneFlow has for a remote URL), place or import time-coded cues against script lines or scenes, scrub the video with the matching line highlighted. Unlike SceneFlow, it can use the existing "Review all takes" Gemini score as an optional auto-fill for cues instead of being manual-only.

- Page id/guide: `docs/pages/PAGE_CUE_TIMELINE.md`.
- Data: a new `cues` array on the project (script line id or scene id, start time, end time, optional note); JSON import/export in the same spirit as SceneFlow's cue schema, shaped to fit `ShotPrompt`/`StoryBible` rather than copied.
- Any new `ShotPrompt`/`StoryBible` field gets a `src/scriptgen/fieldGuide.ts` entry and values in `cartoonFixture.ts`/`sampleFilms.ts`, per `CLAUDE.md`.

### 2. Choreography Sketchbook (new sidebar page)

Camera-blocking previs, inspired by StageFlow. A text-first, "choreography as code" sketchbook: type a YAML-like score for entities, shots, camera lens and rig, see it played on a simple 3D stage with a camera rig, film-gate frustum and depth-of-field, optionally synced to a reference video. This is a sketchbook for studying blocking quickly in text, separate from Scene Map's visual floor-plan editor and 3D Previs's storyboard-driven animatic — it does not replace either, and it does not edit their files.

- Page id/guide: `docs/pages/PAGE_CHOREOGRAPHY.md`.
- It may *read* Scene Map/3D Previs/storyboard data to start a sketch from (a one-way import), but never writes back into their files or data shapes, to keep the isolation this plan is for.
- Data: its own score format and its own saved-project section, not a `ShotPrompt`/`StoryBible` field, since it is a sketchbook rather than production data — confirm this with the owner at Stage 0 of its stage below if that changes.

### 3. Shot & Take Manager (new sidebar page)

Shot/asset/take management, inspired by shotbase. A dedicated by-shot grid: one row or card per shot, its takes as a strip with drag-to-reorder and a version badge (v1, v2, …), archiving. A focused view on top of the take data "Review all takes" already creates on `ShotPrompt`, not a new data model.

- Page id/guide: `docs/pages/PAGE_SHOT_MANAGER.md`.
- Reads and writes the existing per-shot take/version fields; no new `ShotPrompt` fields expected, but check at Stage 0 of its stage below and add a `fieldGuide.ts` entry if one turns out to be needed.

## Open questions — answered 2026-12-22

1. ~~Do you agree with the overlap finding, or do you still want three separate new sidebar pages~~ — **Owner: build three new, isolated pages**, specifically to avoid future conflicts with upstream LudwigKienle merges to Scene Map, 3D Previs and the Library.
2. ~~Where should the cue timeline live~~ — **Owner: its own new sidebar page** (Script Cue Timeline).
3. ~~Is a YAML/text authoring mode worth adding~~ — **Owner: yes, inside the new standalone Choreography Sketchbook page**, not bolted onto Scene Map/3D Previs.
4. ~~Is the drag-reorder "by shot" grid worth adding~~ — **Owner: yes, inside the new standalone Shot & Take Manager page**, not added to the Library.

## Stages

### Stage 0: name and scope check

- Confirm the three page ids/names above with the owner before building (working names; final copy can change).
- For each page, re-read the current `src/config/workspaceNav.ts`, `uiModes.ts`, `pageHues.ts` and the `App.tsx` routing switch to confirm the four registration points are still additive-only (no logic change) as assumed above.

Gate: the three names confirmed, the registration points re-checked.

### Stage 1: Script Cue Timeline

- Data model and cue list UI, video loader, scrubbing playhead, optional auto-fill from "Review all takes" scores.
- `fieldGuide.ts` entry + fixture values for the new `cues` field.
- `docs/pages/PAGE_CUE_TIMELINE.md`.

Gate: unit tests for the cue data model and import/export; seen in the dev server, dark and light, 1600 and 1024 wide.

### Stage 2: Choreography Sketchbook

- Text/YAML score parser and a simple 3D stage (camera rig, film-gate frustum, depth-of-field), optional reference-video sync.
- One-way import from Scene Map/3D Previs/storyboard to start a sketch (read-only; never writes back).
- `docs/pages/PAGE_CHOREOGRAPHY.md`.

Gate: unit tests for the score parser; seen in the dev server, dark and light, 1600 and 1024 wide.

### Stage 3: Shot & Take Manager

- By-shot grid, drag-to-reorder, version badges, archiving, reading/writing the existing take/version fields on `ShotPrompt`.
- `docs/pages/PAGE_SHOT_MANAGER.md`.

Gate: seen in the dev server, dark and light, 1600 and 1024 wide.

### Stage 4: live check and release

- Each page seen in the dev server (and the packaged app where it touches Electron-only paths), dark and light, 1600 and 1024 wide, per `CLAUDE.md`.
- Tracker row set to Completed with the version and whether it was checked live or only unit-tested.

## Out of scope

- Vendoring any of taruma's actual code (the owner chose a native rewrite).
- A dedicated headless-CLI viewport recorder (StageFlow's `scripts/record/`) — no clear use for it here beyond the existing Record animatic / Export pipeline.
- Rebuilding shotbase's Python/Flask local server; this app already has its own Electron-based media pipeline.
- Any change to Scene Map, 3D Previs or the Library themselves — that is exactly what this plan avoids.

## Tracking upstream changes

These four repos are not dependencies (no package to pin or bump), so "keeping in sync" means periodically re-reading their changelogs and deciding whether a new idea is worth porting natively. See `tracker/OWNER_TODO.md` L-37.

## Result (2026-12-22)

Owner answered all four open questions in one pass:

- **Q1 — overlap/conflict risk.** Raised a concrete concern this plan's first draft had missed: this app periodically merges upstream commits from `LudwigKienle/ai-video-production-editor` into Scene Map, 3D Previs and the Library. Taruma-inspired code living in those same files would collide with that merge path. **Decision: three new, isolated pages**, not gap-fill.
- **Q2 — cue timeline placement.** Its own new sidebar page (Script Cue Timeline).
- **Q3 — YAML/text mode.** Build it, inside the new Choreography Sketchbook page.
- **Q4 — by-shot grid.** Build it, inside the new Shot & Take Manager page.

Stage 0 (name/scope confirmation with the owner) is next.

## Result 2: built 2026-12-22

All of Stages 0-4 were built in one pass, using three parallel agents (one per page), each confined to its own new files only, plus the orchestrator's own sequential pass over the shared registration files. This kept the isolation guarantee intact even during the build: no two agents touched the same file, and the shared files (`src/types.ts`, `src/scriptgen/fieldGuide.ts`, `src/services/projectService.ts`, `src/config/workspaceNav.ts`, `src/config/uiModes.ts`, `src/config/pageHues.ts`, `src/App.tsx`) were edited only by the orchestrator, once, after settling the exact prop contracts the agents would build against.

**Stage 0.** Final names: Script Cue Timeline (`SCRIPT_CUE_TIMELINE`, Review group), Choreography Sketchbook (`CHOREOGRAPHY`, Create group, next to 3D Previs), Shot & Take Manager (`SHOT_MANAGER`, Project group, next to Library). Confirmed the four registration points (nav, UI modes, hues, App.tsx routing) are additive-only.

**New ShotPrompt fields:** `archivedImageVersions?: string[]` and `archivedVideoVersions?: string[]` (Shot & Take Manager's archive feature, siblings of the existing `imageVersions`/`videoVersions`). Added to `src/types.ts`, classified `S('media')` (skipped, editor-made media) in `fieldGuide.ts` — not a generator-written field, so no `cartoonFixture.ts`/`sampleFilms.ts` change was needed. `npx tsc -p tsconfig.build.json --noEmit` and the generator field-guide tests (`fieldRoundtrip.test.ts`, `kit.test.ts`, `fieldFiles.test.ts`) all pass. Script Cue Timeline and Choreography Sketchbook introduced no new `ShotPrompt`/`StoryBible` fields at all — their own state (`cueTimeline`, `choreography`) is a top-level project-save slice, the same pattern `previs`/`sceneMap`/`worldGen` already use, wired into `projectService.ts`'s three project interfaces and the save/load/reset paths in `App.tsx`.

**Stage 1 — Script Cue Timeline.** `src/cueTimeline/{types,cueTimelineService}.ts` (+18 unit tests, all pass) and `src/workspaces/ScriptCueTimelineWorkspace.tsx`. Live-checked: loaded a real test video by URL, scrubbed it, added a cue, saw the active-cue indicator update immediately; "Auto-fill from Review all takes" handled an empty project gracefully ("No shots with take reviews were found").

**Stage 2 — Choreography Sketchbook.** `src/choreography/{types,scoreParser,choreographyStage}.ts` (+9 unit tests, all pass) and `src/workspaces/ChoreographySketchbookWorkspace.tsx`. Its own line-based score DSL (not real YAML, documented in the page guide and in-code), a plain-`three` renderer (camera frustum via `CameraHelper`, two translucent depth-of-field planes from a documented feel-only approximation, hand-rolled orbit/zoom to avoid any `OrbitControls` import-resolution risk), hard-cut camera timing per shot (smooth interpolation left for later, the pure `lerpPoint` helper is already exported). Live-checked: the shipped example score (2 entities, 2 shots) rendered a real 3D scene with a visible frustum and DoF planes, Play advanced the clock correctly, "Import from Storyboard" showed its confirm-before-replace dialog and handled an empty project without erroring.

**Stage 3 — Shot & Take Manager.** `src/takeManager/takeManagerService.ts` (+20 unit tests, all pass, including explicit non-mutation checks) and `src/workspaces/ShotTakeManagerWorkspace.tsx`. The hard part — keeping `selectedVersionIndex`/`selectedVideoIndex` pointed at the same take through a drag-reorder or an archive, in every direction and edge case (selected item moved, non-selected item crossing the selected one, archiving the selected item, archiving the last item) — is covered by dedicated tests, not just exercised by hand. Live-checked: renders its filter bar and a correct "No shots yet" empty state with no project open.

**Stage 4 — integration.** `npm run guide:bundle` regenerated (the app itself flagged the generated guide pages as out of sync on first load after adding the 3 new `docs/pages/*.md` files — expected, not a bug). `node scripts/audit-ui-pages.mjs` run scoped to the 3 new pages (`AUDIT_ONLY=script_cue_timeline,choreography,shot_manager`): 12/12 combinations (3 pages × 2 themes × 2 widths) clean — zero unreachable controls, clipping, low contrast, small touch targets, unnamed controls or sideways scroll. Full `npm test`: 6550 pass, 0 fail, 5 skipped (the pre-existing key-gated skips, unrelated to this work). `npx tsc -p tsconfig.build.json --noEmit`: clean.

**Not done / left for later:**
- Not seen in the packaged (Electron) app, only the dev server — these pages touch no Electron-only API, so this is a lower-risk gap than usual, but still unverified.
- Not seen with a real project that has shots with multiple takes/reviews (checked only against an empty project, which exercises every empty-state path but not the populated by-shot grid, drag-reorder, auto-fill-from-reviews, or Import-from-Storyboard's actual output). See `tracker/OWNER_TODO.md` for a follow-up row.
- Choreography Sketchbook's camera interpolation is a hard cut per shot, not smoothed — documented as the v1 choice.
- No smooth drag-and-drop was exercised live in the browser pane (HTML5 drag events are awkward to script there); the reorder logic itself is thoroughly unit-tested instead.
