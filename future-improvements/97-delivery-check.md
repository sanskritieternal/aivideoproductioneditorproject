# Plan 97: Check delivery, one local check of the finished video and its package

Status: stages 0 to 3 built on 2026-12-14 (committed locally on branch claude/plan97-98-delivery-cost, not pushed, not released; the guide line, tests and changelog entry are in); stage 4 moved to plan 98. Seen live in a test copy of the editor on 2026-12-14; not yet in a packaged build (O-254). Date: 2026-12-13. 2026-12-20 check: claude/plan97-98-delivery-cost is confirmed merged into main and origin/main (PR #527, commit c4fcce02, ancestor of HEAD); the "not pushed, not released" wording above is stale (merged, but not yet in a packaged build, O-254).
Tracker: APP-818. Source: `module-recommendations.md` (snapshot 67e7ca0, v3.2.254), checked against the repository at 3.2.259.
Each stage ends with a gate: the next stage starts only when its gate passes.

## Why this plan, and why only this part of the recommendations

The recommendations file proposes 15 modules. Checked against the code on 2026-12-13, most of it is either built already or too large to justify now.

| Recommendation | State in the repo (3.2.259) | Decision |
|---|---|---|
| Phase 1 "Stabilize" (timing, package replacement, caption rendering) | Done: APP-794 to APP-808 (frame-accurate editing at every rate, staged package write with swap, owned-file manifest, receipts bound to a revision, serialized caption checks, one video name). The file is a snapshot of 3.2.254 and 190 commits older than main. | Nothing to do. |
| 1. Quality Control Center | Partly: `src/workspaces/export-pro/preflight.ts` checks the render plan (missing media, unknown blend mode, bad LUT) before export; `shotChecks.ts` flags sound per clip. No check reads the finished file for frozen or black frames, silence, loudness or frame rate. `freezedetect`, `blackdetect` and `silencedetect` appear only in tests. | **This plan.** |
| 2. Cost and Budget Manager | Partly built: spending limits (`spendGuard.ts`), a saved usage ledger (`usageLedger`, 123 `recordUsage` calls) and a cost screen (`PricingScreen.tsx`). Missing: scene and shot on an entry, job id, attempt and outcome, estimate against confirmed, and a missing price was counted as 0. (This row first called `providerJobLedger.ts` a cost record; it only remembers unfinished provider jobs.) | **Plan 98**, not this plan. |
| 3. Continuity Supervisor | Mostly built: `continuityDefects.ts` (outfit, reference, location, light, prop) with confidence, attribution and an "Intended" override, plus the Gemini clip review. | Skip. |
| 4. Smart Asset Manager | Partly: Media Health (unused, missing, copies, relink) and `embeddedAssetLedger.ts`. | Skip for now. |
| 5. Model Benchmark Lab | `modelCapabilityRegistry.ts` and the 3.2.259 "model evidence" batch exist. | Skip for now. |
| 6 to 15 and the extras | Large new products, none asked for. | Leave as ideas. |

## Problem

Before a creator delivers a video, nothing reads the rendered file. The render plan is checked, and the package is written safely, but a video with a frozen stretch, a black frame, a silent track or the wrong frame rate still goes out with a green export.

## Stage 0: read before building (no code)

1. Open `electron/ffmpeg-handler.js` and find where the export finishes and where ffprobe is already called. Name the one place a check can run after a render.
2. Read `src/services/publishPackage.ts`, `publishPackageFiles.ts` and the delivery review panel from APP-797, and list what the package review already compares (revision, video name, caption length) so none of it is built twice.
3. Confirm `freezedetect`, `blackdetect`, `silencedetect` and `ebur128` exist in the bundled ffmpeg build.
4. Check how APP-808's frame-rate diagnostic reads the project rate, so the check reuses it.

Gate: a half-page note in this file listing the finish point, the existing package checks and the filter availability.

### Stage 0 result (read 2026-12-14, nothing run against a real export)

1. **The finish point already exists.** At the end of the render in `electron/ffmpeg-handler.js` (about line 1951) the finished file is read back with `exportGuard.verifyExport` (`electron/export-guard.js`, tracker E-011). Its warnings reach the screen as a progress event with `stage: 'check'`. It checks: the file exists and is not empty, it has a picture or sound as expected, and the length is within 2 % (or 0.5 s) of the expected one. It does **not** check frame rate, frozen or black frames, silence, loudness or channel layout. Stage 1 therefore **extends `export-guard.js`** (new pure parsers, tested like `verifyExport` is, with an injectable `probe`), not a new module.
2. **The probe is a text parse.** `probeFile` runs `ffmpeg -i` and reads the Duration and stream lines from stderr. The frame rate is on the Video stream line of the same output ("29.97 fps"), so reading it needs a few lines, not a new tool. The expected rate comes from the export options (`fps`), which the render already uses; the project rate model is `src/utils/frameRate.ts` (`nearestFrameRate`).
3. **The package review already covers the text side.** `src/services/publishRevision.ts` `deliveryReview()` reports: not exported, current, outdated (which of caption, title, comment, instructions or video changed) or failed; the final caption length against the platform limit; the file names the package will hold; facts the app could not read (video length, shape, description, time); and the history. It never opens the video. So Check delivery adds the file-reading half and **shows the package review beside it**; it does not repeat the caption, revision or filename checks.
4. **The filters exist.** The bundled `ffmpeg-static` (6.1.1, Windows) lists `freezedetect`, `blackdetect`, `silencedetect`, `ebur128`, `astats` and `volumedetect`. Other platforms use their own `ffmpeg-static` binary; Stage 1 must test the same filters there, or skip a check with a plain note when a filter is missing.

What this changes in the plan:
- Stage 1 is smaller than written: add the frame-rate read to `probeFile`, then three detector passes (`freezedetect`, `blackdetect`, `silencedetect`) and one loudness pass (`ebur128`), run after `verifyExport` and cancellable.
- Warnings today are plain strings. Stage 1 needs a result with a time range, a severity and evidence, so the string warnings stay as they are and the new findings use a typed list beside them.
- Not yet known: whether the Export page can show findings that arrive after the `check` event, and where an accepted mark is saved per file revision. Stage 2 starts by reading the Export page for both.

## Stage 1: deterministic checks on the finished file (no model, no cost)

Run after an export, in the main process, cancellable, never touching the original media.

- Video: frame rate against the project rate (exact, 23.976 and 29.97 included), resolution, frozen stretches, black stretches.
- Audio: silence, clipping, loudness against the project target, channel layout.
- Each result carries the time range, severity, the evidence (the ffmpeg line) and a way to open that spot. A creator can mark a silence or black stretch as intended, and the mark is kept for that file revision only.

Gate: a fixture video built by ffmpeg with a known 2 s frozen stretch, a known black stretch and a known silent stretch; the report names each one within a frame.

### Stage 1 result (built 2026-12-14)

In `electron/export-guard.js`: `probeFile` also reads the frame rate; `parseDetectorOutput`, `findDeliveryFindings` and `inspectFinishedFile` read the finished video with `freezedetect`, `blackdetect`, `silencedetect` and `ebur128`. A finding has a code, severity, time range, plain message, evidence and a stable key. A still picture inside a black stretch is reported once, as black. A pass that cannot run is named in `skipped`; it never fails the export. A loudness finding only exists when the project has a loudness target. `ffmpeg-handler.js` runs it after `verifyExport` and a cancel (the same sentinel file) ends only the check.
Gate passed: a real file with a 2 s frozen, a 2 s black and a 2 s silent stretch is read back within one frame (test in `electron/export-guard.test.js`). One existing test changed: the E-004 test used a still blue clip and now expects exactly one finding, `frozen-frames`, which also proves the wiring.

## Stage 2: the Check delivery action

A **Check delivery** button on the Export page, beside the existing delivery review. It runs Stage 1, then lists problems first, accepted items second. Package problems come from the existing review, not from new code.

Gate: the fixture project (30 fps, a frozen stretch, an overflowing Hindi caption, a renamed video) reports all three. A failed copy leaves the previous delivery intact (already covered by APP-795; re-run it here).

### Stage 2 result (built 2026-12-14)

- `project:exportVideo` now returns `findings` and `checkSkipped`; a new `project:checkDelivery` call (preload, `electron.d.ts`) re-reads a file exported earlier.
- `src/workspaces/export-pro/deliveryFindings.ts` is the pure model (sanitize, split open and accepted, marks, summary). Findings and marks live on the export job (`findings`, `findingsSkipped`, `acceptedFindings`, `checkedAt`), so an accepted mark stays with that one file; Reset clears them. The command is `export.queue.acceptFinding`.
- Each finished video job shows a **Check delivery** block: the summary, **Check delivery** or **Check again**, problems first with **Accept**, accepted ones second with **Undo**. It only warns.
- Decided not to build: a "Go to" button. Times inside the file do not match timeline times when the export range does not start at zero, so it would seek to the wrong place.
- Checked: unit tests (model, command, saving and loading, old saved jobs) and the real-ffmpeg tests; typecheck clean. **Seen live 2026-12-14** in a test copy of the editor run from the source, with its own profile (nothing of yours touched): a short export of a 3-second still picture. The Deliver layout showed the Check delivery block with both findings ("The picture does not move from 0:00.00 to 0:03.00.", "The whole sound track is silent."); **Accept** moved one to the accepted list, **Check again** re-read the file and kept the mark, **Undo** put it back. Two faults found and fixed in the same session: the summary broke mid-word in a narrow column, and the Premiere layout (compact job chips) showed nothing, so it now shows a one-line "Check: ..." under the chip. Follow-up 2026-12-14: the Premiere chip was seen at 1600 wide in the same kind of test copy ("Check: 2 to look at." under the finished chip). Black frames were already covered by the real-file test (the fixture has a black stretch); a new real-file test now makes a loud tone and checks that clipping is reported, that a loudness target flags it, and that a quiet file with no target gets neither. Still **not seen**: a packaged build, and the Check delivery run by a real export of your own (the file the live look used was a small still-picture export).
- Not yet done from this stage's gate: the Hindi caption and renamed-video parts come from the existing package review (APP-797); they have not been put side by side with this panel on the Export page. That belongs to the first look in the app.

## Stage 3: guide, tests, tracker

Update `docs/pages/PAGE_EXPORT.md`; add the unit tests with the fixture; add a CHANGELOG entry at the next version.

## Stage 4: cost by scene (moved to plan 98)

The read-only look was done on 2026-12-14. A row does not carry scene, shot, job id or outcome, and a missing price was counted as 0, so this is more than a view. It is written up as `future-improvements/98-cost-accuracy.md` (tracker APP-819) and is not part of this plan.

## What is not in this plan

Continuity, asset search, benchmarks, version control, localization and the rest. They are in the recommendations file; do not start one without its own plan.

## Owner decisions (2026-12-14)

- **Owner**: Check delivery only warns; it never blocks the export button.
- **Owner**: an accepted item (intended silence, intended black frames) stays with the file revision, not the whole project.
