# Plan 102: full feature parity with taruma's four tools

Status: **all 4 stages built, tested and merged 2026-12-22.** See "Result: built 2026-12-22" at the end. Date: 2026-12-22.
Follows plan 101 (`future-improvements/101-taruma-tools-gap-analysis.md`), which built three thin first-draft pages (Script Cue Timeline, Choreography Sketchbook, Shot & Take Manager). After live-testing those against a real project, the owner judged them too thin compared to taruma's actual apps and asked for a **full clone of the real feature set** of all four repos, including the one plan 101 skipped (ScriptFlow itself).
Tracker: APP-970+. Owner decisions below are marked **Owner**.

## Owner decisions (2026-12-22)

1. **Add a 4th new page** for taruma's `ScriptFlow` (Auteur Script grammar, AI co-writing, Graph/Timeline/Source/Export/Eval views) — our existing "ScriptFlow Gen" page is unrelated and stays untouched.
2. **AI features use this app's existing multi-provider AI setup** (whatever model/key the user already configured elsewhere), not a hardcoded Gemini-only key like the originals.
3. **Build stageflow's headless video recorder now**, not later — a real render-to-MP4/WebM/GIF pipeline for Choreography Sketchbook, using this app's existing FFmpeg setup (`ffmpeg-static`, already a dependency).
4. **Build order, one area at a time, each released before the next starts:**
   1. Choreography Sketchbook (stageflow parity) — biggest gap.
   2. Script Cue Timeline (SceneFlow parity).
   3. Shot & Take Manager (shotbase parity).
   4. **Auteur Script Studio** (new 4th page, ScriptFlow parity) — largest, most AI-heavy, built last.
5. **New page name: "Auteur Script Studio."**
6. **Scope filter (not asked explicitly, applied by default):** clone everything with real production value (data model, interaction, import/export, AI tool-calling, search, multi-track views, rendering). Skip pure hobby-project web chrome with no Electron-desktop equivalent: PWA manifest/icons, Vercel Analytics/Web Vitals, Ko-fi/X footer links, "About the app" marketing copy. Accessibility features (e.g. a colour-safe mode) are kept if cheap.
7. Every taruma-inspired feature still lives **only** in its own new page's own new files (per plan 101's isolation rule, to avoid future `LudwigKienle` upstream-merge conflicts on Scene Map / 3D Previs / Library). The four shared registration files (`workspaceNav.ts`, `uiModes.ts`, `pageHues.ts`, `App.tsx` routing) still get only short additive edits.

## How this plan was built: full feature audits

Four web-fetch agents independently read each repo's README, docs folder, and (where linked) changelog, on 2026-12-22. Full reports below, kept verbatim-ish so nothing already researched is lost. Each stage's checklist is distilled from its matching section.

### stageflow (taruma/stageflow, v1.3.0) — feeds Stage 1 (Choreography)

- **YAML score schema**: `stage` (width/depth/grid/cameras), `entities` (character/prop/marker, shape, style, pivot, size, color), `shots`/`score` (per-shot `stage_camera`/`observer_camera`), `blocking` (actor timeline), `observer_shots`.
- **Camera cue fields**: `maneuver` (cut, dolly, arc, swoop, orbit, sweep, spiral, dive, recoil, spline — 10 total), `easing` (smooth/linear/ease-in/ease-out/cruise/accel/deccel/expo/pop), `distance`/`pitch`/`yaw`/`roll` with `_start`/`_end`/`_delta`, `lens` zoom (`lens_start`/`lens_end`, 12-200mm), `direction`/`revolutions`/`orbit_speed`, `waypoints` for spline.
- **Optics**: physically-modeled thin-lens DoF (CoC 0.03mm, hyperfocal, near/far limits), `aperture`/`f_stop` (0.7-64 or "f/2.8" strings), DoF presets (shallow/medium/deep), rack focus (`focus_start`/`focus_end`).
- **Rig visualization**: tripod (3-legged stand), track (twin rails + dolly cart), spline-track (rails on a Catmull-Rom curve), rendered from `rig.type`.
- **Dual cameras**: `stage_camera` (in-scene, physical) and `observer_camera` (external viewing camera), both independently scriptable.
- **Blocking**: per-entity position/rotation/pivot timeline, dashed floor trails across cuts, `cut: true` for instant snaps vs. slides.
- **3D stage UI**: POV switcher (Scripted / Free Orbit / Stage Cam), angle-snap presets (Top/Iso/Front/Side/Reset), telemetry panel (click-to-copy current camera as YAML), label modes (All/Cast/Cam/Off) with distance-based LOD, top-down minimap, Stage Cam framing guides (safe-action, thirds, center reticle) + bokeh preview, focus/target-offset tether beacons, trajectory path preview.
- **Playback**: scrub timeline, loop-shot, frame-step (1/30s), media-clock sync to a reference video (HTML5 file or YouTube, with drift-correction re-anchoring for YouTube).
- **Score library**: bundled Studies/Blueprints (read-only until forked), Custom scores (search, sort, rename, duplicate, export .yaml, delete), 3D model skins (.glb/.gltf) applied to stage/cast/props.
- **Export**: Export Active Score (.yaml); **Export Video** (.mp4, Stage-Cam-POV or Observer-diorama, 1080p/720p, 60/24fps, full/shot/custom range, palette, DoF on/off); storyboard contact-sheet export (PNG/WebP/JPG, multiple frame-sampling modes, annotated or clean).
- **Headless CLI recorder** (`npm run record <scene> [flags]`, Playwright + FFmpeg): camera mode, blur, view preset, theme, labels, floor style, hide-entity flags, guides/HUD, resolution (1080p/4k/720p/square/vertical), fps, format (mp4/webm/gif/sequence), shot/time range, audio mux, skins, worker count, output path. `record:batch` renders a whole library in both camera modes.

**Stage 1 checklist (Choreography Sketchbook → stageflow parity):**
- [ ] Replace the line-based DSL with the richer YAML-like schema above (keep it YAML-ish, not literal YAML, matching this app's existing text-score convention) — stage, entities (3 kinds), shots/blocking, dual cameras.
- [ ] All 10 maneuvers + 9 easing curves (currently: hard cuts only).
- [ ] Rig visualization for tripod/track/spline-track.
- [ ] Physical DoF/aperture model (replace the current feel-only approximation) + rack focus.
- [ ] POV switcher, angle-snap presets, telemetry/copy-YAML panel, label LOD, minimap.
- [ ] Reference-video sync (local file or YouTube; reuse Script Cue Timeline's video-loading code where it fits).
- [ ] A small score library for this page (save/load/duplicate/rename/export named scores, not just one score per project).
- [ ] Render-to-video: reuse this app's FFmpeg pipeline (no Playwright/headless-browser dependency — render the existing live `three` canvas frame-by-frame via an offscreen/export path, muxed with FFmpeg) to export the camera score as MP4/WebM/GIF, full score or a shot range.
- [ ] `.glb` model skin loading for stage/entities (optional, lower priority within this stage).

### SceneFlow (taruma/SceneFlow, v2.6.0) — feeds Stage 2 (Script Cue Timeline)

- **Cue model**: 8 typed categories (dialogue, action, camera, shot, audio, VFX, transition, environment), each a theme colour; cues store `startTime`/`endTime`/`selectedText`/`type` plus optional `startIndex`/`endIndex`/`id`/`speaker`.
- **Placement**: highlight script text to draft a cue; a Clock button stamps start/end from the current player time; ±0.5s/±0.1s nudge steppers; Play-Cue preview with Loop.
- **Script anchoring**: cues are anchored to character offsets in the script text (not just time), with a "Find Alternative" picker when a phrase repeats, and **Resync**: re-anchors cue offsets after the script text changes (proximity-aware match, falls back to a short prefix search).
- **Overlap handling**: an indicator when two cues share a moment; an Overlap Picker to choose which to edit; last-start-wins during playback.
- **Timing buffers**: a global before/after offset plus a per-category before/after offset (visibility window = cue time ± buffers).
- **Multi-track timeline**: one lane per category (sub-lane stacking for overlaps), zoom presets, Flex/Fixed track height, mute-by-category, an 8-slot active-category LED strip.
- **Views**: Timeline (multi-track), Cards (grouped by time gap), Compact (dense table); a view switcher, remembered per user.
- **Auto-scroll follow**: the cue list scrolls to track playback, with a Focus Mode (choose which categories drive it) and a configurable scroll anchor (top/center/bottom).
- **Video sources**: YouTube (paste URL/ID) or local file (MP4/WebM/MOV, session-only); collapsible video pane (audio/clock keep running hidden).
- **Import/export**: Cue JSON (bare array or `{cues:[...]}`) with live validation and Format-JSON; project JSON (video id, script text, cues, settings); a documented "Sync Prompt" + JSON schema meant for copy-pasting into an external AI tool to generate cues from a video (SceneFlow itself makes no AI calls).
- **Keyboard**: Space/K play-pause, ←/→ (J/L) ±5s, V collapse video, and several shortcuts for the various panels.

**Stage 2 checklist (Script Cue Timeline → SceneFlow parity):**
- [ ] 8 typed cue categories with colour coding (currently: untyped cues).
- [ ] Script-text anchoring (character offsets), not just timecodes — place a cue by highlighting script text, not only by scrubbing video.
- [ ] Resync: re-anchor cues after the script text changes.
- [ ] Overlap handling + picker.
- [ ] Per-category timing buffers.
- [ ] Multi-track timeline view (one lane per category) as an addition to the current single-row cue list; Cards/Compact view modes.
- [ ] Nudge steppers + loop-cue preview.
- [ ] Auto-scroll-follow during playback.
- [ ] Cue JSON import/export with the documented schema; **use this app's existing multi-provider AI** (per owner decision 2) to generate cues from the loaded video directly, instead of SceneFlow's manual copy-paste-into-an-external-tool workflow — this is a genuine improvement over the original, not just parity.

### shotbase (taruma/shotbase, v4.1.0, fork of ShotBuddy) — feeds Stage 3 (Shot & Take Manager)

- **Per-shot data**: display name, free-text notes (auto-resizing, auto-saved), per-asset prompt (documents the generation prompt, shown as a tooltip), per-asset caption.
- **Project metadata**: title, version, short description, notes, tags, created/updated timestamps.
- **Table-of-Contents side panel**: responsive, dockable/drawer, filters (active/archived), quick-jump, auto-refresh after reorders, a collapsible archived section.
- **Search** (Ctrl+Shift+F): client-side, across prompts/captions/notes/shot ids/display names; content-type filter pills (All/Prompts/Captions/Notes); archive filter; multi-token, highlighted snippets, click-to-scroll.
- **Visual Reorder modal**: a card-grid (separate from the main table) with thumbnail-type switching (video/alt-video/first-frame/last-frame), inline preview playback, inline display-name editing, arrow-key navigation.
- **Archiving**: one-click archive/unarchive, hidden from the main grid but assets retained, a dedicated archived list — this app already has this from plan 101; shotbase's version adds the TOC/search integration above.
- **Export**: a dialog to pick asset categories (images/videos/alt-videos/audio or any mix), builds an ordered export folder with sanitized filenames and optional display names, an optional markdown report (project metadata + a table of every shot); "Copy Shot Order" to the clipboard (for pasting shot codes into an NLE like Premiere, which only sees filenames).
- **Asset types**: image (+ first/last-frame variants), video (+ `alt_video` for a reference/upscale/alternate take), **audio** (mp3/wav/ogg/flac/aac/m4a) — a category this app doesn't currently have a take-manager concept for at all.

**Stage 3 checklist (Shot & Take Manager → shotbase parity):**
- [ ] Per-shot notes and captions (new, small `ShotPrompt` fields — fieldGuide.ts entry needed).
- [ ] Project-level metadata panel (title/tags/description) for this page, if the app doesn't already expose an equivalent elsewhere (check Project Setup page first — likely overlaps; reuse rather than duplicate if so).
- [ ] A filterable/searchable Table-of-Contents side panel.
- [ ] Full-text search (Ctrl+Shift+F) across prompts/captions/notes/shot labels.
- [ ] A Visual Reorder modal (separate from the inline drag-strip already built) with thumbnail-type switching and inline preview.
- [ ] Export dialog: pick asset categories, write an ordered export folder + optional markdown report; "Copy Shot Order" to clipboard.
- [ ] Audio takes as a third take category, alongside pictures and clips (new `audioVersions`/`archivedAudioVersions`/`selectedAudioIndex` `ShotPrompt` fields, matching the `takeManagerService.ts` pattern already built — and this time wiring the canonical `voiceoverUrl`-equivalent field too, learning from APP-969).

### ScriptFlow (taruma/ScriptFlow, v1.5.1) — feeds Stage 4 (Auteur Script Studio, new page)

- **Six views**: **Live** (split Staging/Execution editor on the Auteur Script grammar), **Graph** (read-only React-Flow diagram of macro-states, shot chambers, recall lanes), **Timeline** (read-only score simulator: Camera/Action/Blocking/VFX/Text visual tracks + Dialogue/Foley/Score audio tracks, a playhead, pacing metronome), **Source** (plain-text editor with find/replace, safe symbol rename, format), **Export** (a "Prompt Export Studio": per-type/per-shot/chronological recipes, rule-based or AI-rewritten output, history), **Eval** (post-generation video review: upload a clip, AI scores scene-match/adherence per a 5-lens rubric, flags "off-script"/"weak match", a track×moment execution matrix).
- **Auteur Script grammar**: Macro-Blocks (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, `[EXECUTION]`, `[CONTINUITY PROTOCOL]`, `[PROP]`, custom blocks), Macro-States/Sub-States (`->` waterfall), inline tags (`[CAM ##]`, dialogue with tone, `<sound>`, `(music cue)`, on-screen text, `@ref` tokens, timing ranges), a 5-rule live linter, a 5-lens "Script Supervisor" audit.
- **AI co-writing**: an assistant sidebar (Plan/Write/Audit tabs) with 7 function-calling tools (read script, inspect a lens slice, propose a patch, propose a full draft, report an audit review with per-issue Apply Fix, load a reusable "skill", ask a clarifying question) — AI never edits text directly, every change is a staged, reviewable card.
- **Version control**: automatic snapshots before/after AI edits, manual milestones, a lineage/branch map, Fork-to-Edit, Restore.
- **Script library**: folders, tags, pin, archive, search, bulk actions, examples.
- **Import/export**: canonical/tagless .txt, JSON envelope, library backup, an "agent context pack" .json for external coding-agent handoff.

**Stage 4 checklist (Auteur Script Studio, new page):**
- [ ] Adopt the Auteur Script grammar (Macro-Blocks, Macro/Sub-States, inline tags) as this page's own text format — a genuinely new authoring mode, separate from both "ScriptFlow Gen" (scene-splitting) and the Story Bible script field.
- [ ] Live view: split Staging/Execution editor.
- [ ] Graph view: read-only diagram of the script's structure.
- [ ] Timeline view: read-only pacing simulator.
- [ ] Source view: plain-text editor, find/replace, safe rename, format.
- [ ] 5-rule linter + 5-lens audit (this app's own rules, inspired by, not copied from, ScriptFlow's).
- [ ] AI co-writing sidebar, **built on this app's existing multi-provider AI setup** (per owner decision 2), with the same function-calling-tools pattern (propose a patch as a reviewable card, never a direct edit).
- [ ] Version history (snapshots, milestones, lineage map, Fork-to-Edit).
- [ ] Export view: recipe-based prompt export (reuse ideas from this app's existing Export/prompt-generation code where it overlaps, rather than duplicating).
- [ ] Eval view: AI review of a generated clip against the script, scored per-lens — likely the single largest build in this stage; may itself need splitting into sub-stages.
- [ ] A small script library for this page's own documents (folders/tags/search), separate from the main project's Story Bible.

## Out of scope (per owner's scope filter, decision 6)

- PWA manifest/icons, web analytics, social/tip links, marketing "About" copy — no Electron-desktop equivalent, no production value.
- Vendoring any of taruma's actual source code (still a native rewrite, per plan 101's decision, now reaffirmed for the full scope).
- Exact visual theme parity (taruma's apps' specific colour palettes/typography) — follow this app's own design tokens instead.

## Stages and gates

Each stage below gets its own sub-plan written at Stage 0 of that stage (a short "Stage N: <area> — detailed design" doc or section), since the checklists above are feature lists, not yet a file-by-file build plan. Each stage ends with: unit tests for new logic, `npx tsc --noEmit` clean, `node scripts/audit-ui-pages.mjs` clean for the page, a live check in the dev server **and** the packaged app against a real project with real data (the lesson from APP-969: a feature that only looks right in the UI without changing the saved project is not actually done), a tracker row, a CHANGELOG entry, and a packaged release before the next stage starts.

1. **Stage 1 — Choreography Sketchbook → stageflow parity.** Biggest gap; includes the new FFmpeg-based video recorder.
2. **Stage 2 — Script Cue Timeline → SceneFlow parity**, with the AI-cue-generation improvement over the manual original.
3. **Stage 3 — Shot & Take Manager → shotbase parity**, including the new audio-take category.
4. **Stage 4 — Auteur Script Studio (new page) → ScriptFlow parity.** Largest, most AI-heavy; built last.

## Tracking upstream changes

Unchanged from plan 101: these are not dependencies, so staying in sync means periodically re-reading their changelogs. See `tracker/OWNER_TODO.md` L-37.

## Result: built 2026-12-22

All 4 stages were built in one pass, at the owner's request to work through them autonomously without stopping to ask between stages, then merge. Branch `claude/plan102-full-parity` (worktree `F:\wt-plan102`). Each stage used 2 parallel agents (logic layer + UI layer, or in Stage 4's case 2 logic agents then a UI agent once their contract was locked), with the orchestrator handling every shared-file edit (new `ShotPrompt`/`types.ts` fields, `fieldGuide.ts`, nav/UI-mode/page-colour registration, `App.tsx` state/save/load/routing, `projectService.ts`'s save slice) sequentially, between and around the agent runs, so no two agents ever touched the same file.

**Stage 1 — Choreography Sketchbook (stageflow parity).** `src/choreography/{types,scoreParser,choreographyStage}.ts` extended (new maneuvers/easing/rig/observer-camera/entity-kind fields, all additive and backward-compatible with the plan-101 score format), `videoExporter.ts` and `scoreLibrary.ts` added, `ChoreographySketchbookWorkspace.tsx` extended with the new controls. 83 tests. The video exporter reuses this app's existing general-purpose `window.electron.playbackCache.render` IPC (already used by another page to turn drawn frames into an MP4 via the bundled ffmpeg) — no new native/IPC code was needed.

**Stage 2 — Script Cue Timeline (SceneFlow parity).** `src/cueTimeline/{types,cueTimelineService}.ts` extended, `aiCueGenerator.ts` added, `ScriptCueTimelineWorkspace.tsx` extended (adds a `scriptText` prop, sourced from the project's Story Bible script). 64 tests. The AI cue generator deliberately improves on SceneFlow's own manual-copy-paste-into-an-external-tool workflow by calling this app's configured text model directly (same pattern as Script Generator's "Find topics about ...").

**Stage 3 — Shot & Take Manager (shotbase parity).** `src/takeManager/takeManagerService.ts` gained a third `'audio'` take kind (new `ShotPrompt` fields `voiceoverVersions`/`archivedVoiceoverVersions`/`selectedVoiceoverIndex`, classified `skipped/media` in `fieldGuide.ts` like their image/video siblings), `shotManagerSearch.ts` and `shotManagerExport.ts` added, `ShotTakeManagerWorkspace.tsx` extended. 79 tests. The audio extension was built and tested to explicitly avoid APP-969's mistake (every select/archive/restore operation keeps `voiceoverUrl` in sync, not just the index).

**Stage 4 — Auteur Script Studio (new page, ScriptFlow parity).** The whole `src/auteurScript/` folder (10 modules: grammar/linter/audit, AI co-writer, version history, script library, export recipes, eval review) plus `AuteurScriptStudioWorkspace.tsx` (6 tab views: Live, Graph, Timeline, Source, Export, Eval). 277 tests. Both AI-powered pieces (co-writing and Eval's clip-vs-script scoring) call this app's existing `geminiService.ts`/`pipelineTextService.ts` integrations directly rather than a hardcoded key, per the owner's decision.

**Verification.** Full suite 6913 pass / 0 fail / 5 pre-existing skips (up from 6550 before this plan). `npx tsc -p tsconfig.build.json --noEmit` clean. `node scripts/audit-ui-pages.mjs` across all 4 pages found 2 real issues on the new Auteur Script Studio page (4 low-contrast inline-tag badges, 2 unnamed read-only textareas) — fixed, re-audited clean. `npm run docs:build`/`guide:bundle` regenerated. Live-checked in the dev server: all 4 pages opened without error in Pro mode; Choreography's shipped example played back and POV-switched cleanly; Script Cue Timeline's script-missing empty state and 4 cue views rendered; Shot & Take Manager's new contents/search/reorder/export controls all present with a correct empty state; Auteur Script Studio's shipped example script parsed with the expected 2 lint warnings and rendered correctly across all 6 views, with the AI buttons correctly showing "Add a Gemini API key in Settings." since none is configured in this dev profile.

**Not done / left for later** (see `tracker/OWNER_TODO.md`):
- Not checked in the packaged (Electron) app, only the dev server.
- Not checked against a real project with generated media (a real reference video for Eval, a real multi-take shot list, a real saved choreography score, an actual AI-key-backed run of any of the three AI features) — everything above was checked against the shipped/empty-state content only.
- stageflow's richer features not attempted: `.glb` model-skin loading, a dedicated score-library search/sort UI (Choreography's library is save/load/delete only), WebM/GIF export formats (Record Video is MP4-only, via the existing IPC), and the full headless-CLI batch-rendering workflow (out of scope per the owner's FFmpeg-not-Playwright decision).
- SceneFlow's resync is a nearest-occurrence text search, not SceneFlow's own proximity-aware regex implementation exactly; close in spirit, not byte-identical behaviour.
- ScriptFlow's own AI co-writing is a 7-tool function-calling agent with staged review cards and a lineage/branch map; this build's AI co-writer is simpler (3 direct operations: patch, draft, review-suggestions) and version history has snapshots/restore but no branch/lineage visualization.
- shotbase's export writes to a folder the user picks; this build's Export dialog downloads files individually through the browser (no generic "write many files to a chosen folder" IPC was found to reuse).
