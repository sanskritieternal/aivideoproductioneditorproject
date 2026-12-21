# Plan 101: taruma's AI-filmmaking tools — what we already have, and what is worth adding natively

Status: plan only, nothing built. Date: 2026-12-22.
Owner decisions are marked **Owner**. Each stage ends with a gate: the next stage starts only when its gate passes.
Tracker: APP-968. Source: owner request 2026-12-22, asking whether to add features from four repos by GitHub user `taruma` (ScriptFlow, SceneFlow, StageFlow, and the planned "ShotFlow").

## What was researched

- **ScriptFlow** (`taruma/ScriptFlow`, v1.5.1): browser-only script editor for an "Auteur Script" format (staging blocks + an [EXECUTION] section of moments), with Graph/Timeline/Source/Export/Eval views and optional Gemini co-writing.
- **SceneFlow** (`taruma/SceneFlow`, v2.6.0): syncs a screenplay/Auteur Script against a reference video (YouTube or local) with manual time-coded cues, to evaluate how well AI-generated footage followed the script. No automatic cue extraction.
- **StageFlow** (`taruma/stageflow`, v1.3.0): a 3D "choreography diorama" — YAML camera/blocking scores played on a Three.js stage with a camera rig, film-gate frustum and depth-of-field, synced to a reference video; a headless CLI records the viewport to MP4.
- **ShotFlow**: does not exist (404 on GitHub). Its described predecessor is not "ShotBuddy" but **`taruma/shotbase`** (forked from Albert Bozesan's ShotBuddy): a local Python/JS asset manager with shot-keyed versioned takes (`SH010_v001.png`), a drag-reorder grid, and image/video/audio assets.

All four are solo-maintainer, pre-1.0, "vibe-coded" (their own word) standalone React/Vite web apps (or, for shotbase, a local Python+JS app). None publish an npm package, expose an API, or offer an embeddable widget — there is nothing to install. Their only portable part is a pure-TypeScript `core/` layer (parsers, math, schemas) with zero UI. **Owner decided (2026-12-22): build natively, inspired by the ideas, rather than vendor their code.**

## What this app already has (read 2026-12-22, nothing run)

| Idea | Taruma's repo | What it adds there | What this app already has |
|---|---|---|---|
| Script → scenes → prompts | ScriptFlow | Auteur Script grammar (staging blocks + execution moments), Graph/Timeline/Export/Eval views | [PAGE_SCRIPTFLOW.md](../docs/pages/PAGE_SCRIPTFLOW.md): splits a script into scenes, writes/varies a video prompt per scene, templates, then film/voice/storyboard/export. No staging-block grammar and no graph/timeline pacing view. |
| Script-to-video sync & evaluation | SceneFlow | Manual time-coded cues linking script lines to a reference/YouTube video; scores how well AI video followed the script | [PAGE_REVIEW.md](../docs/pages/PAGE_REVIEW.md) (Director): scores concept/storyboard/video 1-10 with notes and change requests. [PAGE_PROJECT.md](../docs/pages/PAGE_PROJECT.md) "Review all takes": Gemini watches each filmed clip with sound and scores it (image, animation, camera, consistency, lip sync, audio), and picks the best take when there are several. **Gap:** no scrubbing cue timeline synced to an externally hosted or uploaded finished video, with the matching script line highlighted as it plays. |
| Camera-blocking previs | StageFlow | YAML "choreography as code", 3D diorama with camera rig, film-gate frustum and depth-of-field, synced to a reference video; headless CLI recorder | [PAGE_SCENE_MAP.md](../docs/pages/PAGE_SCENE_MAP.md): 2D/3D blockout, camera plan, blocking timeline, shot list, export to PDF/PNG/SVG/Excel/CSV/JSON. [PAGE_PREVIS.md](../docs/pages/PAGE_PREVIS.md): builds the storyboard into 3D scenes with a camera per shot, plays them as an animatic, records the animatic as a video. **Gap:** no plain-text/YAML authoring mode, no depth-of-field/film-gate frustum visualization, no reference-video overlay sync. |
| Shot/asset/take manager | shotbase (ShotFlow's unbuilt namesake) | Shot-keyed folders with versioned takes, drag-reorder grid, archiving, audio assets | [PAGE_ASSET_LIBRARY.md](../docs/pages/PAGE_ASSET_LIBRARY.md): browse/filter/search all media, references, shots and generated assets, by project. "Review all takes" (above) already versions and scores takes per shot on `ShotPrompt`. **Gap:** no drag-to-reorder "by shot" grid and no explicit version badge (v1, v2, …) exposed in the Library. |

**Bottom line: two of the three ideas (camera-blocking previs, shot/take management) are already substantially built here, under different names.** Building whole new sidebar pages for them would duplicate Scene Map, 3D Previs, the Library and "Review all takes" rather than add anything. The clearest real gap is the script-to-cue-timeline evaluation idea (ScriptFlow's Eval view / SceneFlow): nothing here lets a person scrub a cue-level timeline against a finished video and see which script line or scene it is on.

## Proposal

Given the overlap, this plan proposes gap-fill work on the existing pages, not three new duplicate sidebar pages. **Owner: confirm or override in the open questions below before Stage 1 starts.**

1. **Script Cue Timeline** (genuinely new) — a cue-timeline mode, most likely a new tab on the Director (Review) page, since that is already where scoring and notes live: load a reference or final-render video (local file or URL), place or import time-coded cues against script lines or scenes, and scrub the video with the matching line highlighted. Unlike SceneFlow, this can use the existing per-take Gemini score as an optional auto-fill for cues instead of being manual-only.
2. **Scene Map / 3D Previs gap-fill** (small additions, not a new page) — a plain-text/YAML authoring mode as an alternative to the visual editor, and a depth-of-field/film-gate visualization on the camera in 3D Previs and/or Scene Map's 3D blockout.
3. **Library take-manager gap-fill** (small additions, not a new page) — an optional "by shot" grid view in the Asset Library with drag-to-reorder and an explicit version badge per take.

## Open questions for the owner

1. Do you agree with the overlap finding, or do you still want three separate new sidebar pages even where Scene Map, 3D Previs and the Library already cover the ground?
2. For item 1 (cue timeline): should it live as a new tab on Director (Review), inside ScriptFlow, or as its own new sidebar page?
3. For item 2: is a YAML/text authoring mode worth having alongside the visual Scene Map/3D Previs editors, or is visual-only fine as it is?
4. For item 3: is the drag-reorder "by shot" grid worth adding to the Library, or does Storyboard/Filming's existing shot ordering and take review already cover it well enough?

## Stages (once the owner answers Stage 0)

### Stage 0: confirm scope

Owner answers the four questions above. Gate: written answers here before any code.

### Stage 1: Script Cue Timeline

- Data model: a cue (script line id or scene id, start time, end time, optional note) stored on the project. JSON import/export in the same spirit as SceneFlow's cue schema, but shaped to fit `ShotPrompt`/`StoryBible` rather than copied.
- UI: video loader (local file and URL, with the same CORS caveat SceneFlow has for a remote URL), cue list, a scrubbing playhead that highlights the matching line or scene.
- Wire the existing "Review all takes" Gemini scores in as an optional auto-fill for cues, instead of manual-only like SceneFlow.
- Any new `ShotPrompt`/`StoryBible` field gets a `src/scriptgen/fieldGuide.ts` entry and values in `cartoonFixture.ts`/`sampleFilms.ts`, per `CLAUDE.md`.
- Page guide: a new section in `docs/pages/PAGE_REVIEW.md`, or a new `docs/pages/PAGE_<ID>.md` if Stage 0 instead puts this on its own page.

Gate: unit tests for the cue data model and import/export; seen in the dev server, dark and light, 1600 and 1024 wide.

### Stage 2: Scene Map / 3D Previs gap-fill

- Text/YAML view of a Scene Map scene that round-trips with the existing visual editor's data.
- Depth-of-field/film-gate camera visualization in 3D Previs and/or Scene Map's 3D blockout.
- Page guide updates for `PAGE_SCENE_MAP.md` and `PAGE_PREVIS.md`.

Gate: unit tests for the YAML round-trip; seen in the dev server.

### Stage 3: Library take-manager gap-fill

- "By shot" grid view in the Asset Library: one row or card per shot, its takes as a strip, drag-to-reorder within a take set, a version badge.
- Page guide update for `PAGE_ASSET_LIBRARY.md`.

Gate: seen in the dev server, dark and light, 1600 and 1024 wide.

### Stage 4: live check and release

- Each stage's feature seen in the dev server (and the packaged app where it touches Electron-only paths), dark and light, 1600 and 1024 wide, per `CLAUDE.md`.
- Tracker row set to Completed with the version and whether it was checked live or only unit-tested.

## Out of scope

- Vendoring any of taruma's actual code (the owner chose a native rewrite).
- A dedicated headless-CLI viewport recorder (StageFlow's `scripts/record/`) — no clear use for it here beyond the existing Record animatic / Export pipeline.
- Rebuilding shotbase's Python/Flask local server; this app already has its own Electron-based media pipeline.

## Tracking upstream changes

These four repos are not dependencies (no package to pin or bump), so "keeping in sync" means periodically re-reading their changelogs and deciding whether a new idea is worth porting natively. See `tracker/OWNER_TODO.md` L-37.
