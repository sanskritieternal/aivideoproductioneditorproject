# Plan 89: render cache for the Edit page

Status: planned 2026-12-10. 2026-12-13: stages 2 and 3 built as groundwork (`src/playback/renderSegments.ts`, `electron/playback-cache.js`, unit-tested, not wired to the monitor); stages 0, 1 and 4 to 7 not started. Tracker: APP-712. 2026-12-20 check: stages 1 and 4 to 7 were in fact built and merged into main on 2026-12-14/15 via claude/open-items-1 (PR #543) and claude/open-items-3 (PR #546), ancestors of HEAD (tracker APP-712, APP-892 to APP-896); the "not started" wording above is stale. Left: the packaged-app look (O-282).
Background and the choice between parts: [plan 88](88-upstream-edit-pipeline-compare.md). Upstream source: commit `c3555d9a`.

## Goal

Timelines with heavy effects play smoothly. A section that is too slow to draw live is rendered once to a video file, and the monitor plays that file until something in the section changes. A bar over the ruler shows which sections are heavy, light or already rendered.

Not a goal: any change to the export. Export keeps rendering from the original files and never reads the cache.

## How upstream does it

1. **Cut the timeline into sections** where the same layers are active, and give each a content key (a hash of everything that changes its picture). Any edit changes the key, so stale files are simply not found.
2. **Render a section offline** with the same drawing code as the monitor, frame by frame, and send each frame as a JPEG to ffmpeg, which writes an H.264 file.
3. **Play the file** in the monitor instead of drawing live. Sound is still played live.
4. **Show it**: a render bar, a playback menu (render in to out, render all, clear) and MCP tools.

## Main decision: build on our player, do not take theirs

Upstream's drawing code (`playback/compositor.ts`) was pulled out of **their** preview player. Ours has since gained work theirs does not have: LUT and chroma key preview that matches the export, Fade to White and directional transitions, and our own speed ramp. So we do the same extraction on **our** `PreviewPlayer.tsx` (1,304 lines) and take upstream's other pieces around it.

## Stages

Each stage is its own commit and can be stopped after.

| # | Stage | What is done | Proof before going on |
|---|---|---|---|
| 0 | **Is it needed?** | You play your heaviest timeline with the dropped-frame meter on | Frames are actually dropped. If not, stop here |
| 1 | Pull our drawing code out | New `src/playback/compositor.ts`; `PreviewPlayer.tsx` calls it. No behaviour change | The same frames, picture by picture, before and after, for a test timeline with each effect, transition, LUT, chroma key and speed ramp |
| 2 | Sections and keys | `renderSegments.ts` (pure) with upstream's tests, plus our fields | Unit tests: changing any one setting changes only the keys of the sections it touches |
| 3 | Cache files | `electron/playback-cache.js`, preload, types, **a size limit** (upstream has none) and Clear | Real-ffmpeg test: write, list, clear, oldest removed over the limit |
| 4 | Render and play | `renderCacheRunner.ts`; the monitor plays cached sections, sound stays live; cancel | In the desktop app: a rendered section looks the same as live and drops no frames |
| 5 | Screen | Render bar over the ruler, playback menu, separate pause resolution, 1/8. Our colour tokens, English | Dark and light, 1600 and 1024 wide |
| 6 | Agents | Upstream's playback MCP tools | Tool tests |
| 7 | Proxy controls (optional) | "Use proxies", "Make proxies", Optimized Media | Export still uses the originals |

Stages 1 and 2 carry no visible change. Stage 1 is the risky one.

## Risks

| Risk | What we do about it |
|---|---|
| The extraction changes how the preview looks | Stage 1 compares pictures before and after; nothing else goes into that commit |
| A stale picture plays because a setting is missing from the key | The key is built from the whole clip minus a short list of fields that cannot change the picture, so new fields are included by default; also check settings outside the clip (track mute and solo, sequence size and frame rate) |
| Cache fills the disk | Size limit with oldest-first removal, shown in the menu, plus Clear |
| Works only in the desktop app | Say so in the menu; stages 3 and 4 need your machine or a packaged test copy |
| Other work edits `PreviewPlayer.tsx` meanwhile | Do stage 1 when no other branch is changing the player, and merge it first |

## Size

Large. Roughly 2,000 lines of new code plus the extraction. Stage 1 alone is a substantial change.

## Open questions for the owner

1. Run stage 0 first? (Recommended: yes.)
2. Cache size limit: 10 GB by default?
3. Should it render by itself when the app is idle (upstream's background render), or only when you ask? (Recommended: only when you ask, at first.)
4. Do the small items of plan 88 first? (Recommended: yes. They are separate and low risk.)
