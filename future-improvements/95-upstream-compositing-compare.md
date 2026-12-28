# 95. Upstream compositing (Fusion, Nuke view, ACES, OpenEXR): compare report

Status: option A built 2026-12-10 (the ACES Transform effect and the export fix) and released in 3.2.247 (merged to main). Items 2 to 4 not built (float nodes, 3D and depth, OpenEXR). Tracker: APP-713, APP-702, APP-721. 2026-12-20 check: item 2 (float nodes) was in fact built 2026-12-13 and is confirmed merged into main (PR #502, commit ea875a75, ancestor of HEAD); only 3D/depth (item 3) was still not built. 2026-12-27: OpenEXR (item 4) was built and merged to main (APP-702, 104c77e6; unit-tested only, live check is O-345). The owner chose to skip 3D/depth, so it stays unbuilt until they decide otherwise. The "items 2 to 4 not built" wording above is stale for item 2.
Compared: your `origin/main` (68620e5b) with `upstream/main` (d18345d9).

## Short answer

You already have the Fusion, After Effects and Nuke views, in English. Upstream added four things on
top (about 12,000 lines). One of them, ACES colour, can be added without any conflict.

## What is new

| # | New | What you get | Size | Trial merge | Needs |
|---|---|---|---|---|---|
| 1 | **ACES 1.3 transform** (9c3447ec) | A colour effect for film-style grading: Rec.709/sRGB in and out, work in ACEScct. Comes with a fix for exports that stay at 0%. | 960 lines | No conflicts | Nothing |
| 2 | **Float compositing nodes** (f41bfdfe) | 99 Nuke-style nodes, lens looks, viewer exposure/gamma/pixel readout, nine exercises. Higher colour precision than now. | 6,600 lines | 14 files alone, 4 after item 3 | German text to translate (several hundred lines) |
| 3 | **3D compositing and depth** (fcd4c88b) | Text in 3D, cards, a 3D camera, and a depth map made on your computer. | 2,000 lines | 7 files | A new package (`onnxruntime-web`, about 150 MB installed), a 99 MB model download, and a looser page security rule |
| 4 | **OpenEXR** (916a5903) | Open EXR pictures with their layers, and save EXR. | 2,600 lines | 5 files after 1 to 3 | Item 2 |

Added one after another in the order 3, 1, 2, 4, the conflicts are 16 files in total.

Agent tools that come with items 2 to 4: 8 (`fusion_*`, `nuke_exercise_*`).

## Effect of adding and of not adding

| # | Adding | Not adding |
|---|---|---|
| 1 | Film-style colour in the effect list. | Your grading tools stay as they are. |
| 2 | Real compositing power. Pictures are calculated on the processor, so large frames can be slow (not measured). | The Nuke view stays basic. |
| 3 | 3D titles and depth effects without paying a cloud service. | No 3D in the compositor. |
| 4 | Work with files from 3D programs and film pipelines. | EXR files cannot be opened. |

## Conflicts and how to resolve

- **Page security (item 3).** Your page allows scripts only from the app itself, which also blocks
  the WebAssembly that depth estimation needs. Upstream has no such rule. Adding item 3 means
  allowing WebAssembly (`'wasm-unsafe-eval'`) and the Hugging Face download addresses in your safe
  request route. This is your decision, not mine.
- **Licence.** The depth model is Depth Anything V2 Small, Apache-2.0, so commercial use is fine.
- **Fusion files (items 2 to 4).** Your English labels and your own changes meet upstream's German
  rewrite in `FusionView`, `NukeView`, `ParamEditor` and the shared comp files. Merge by hand.
- No script is run from text: the Expression node reads formulas itself, without `eval`.

## A problem in your app, found here (APP-721)

Your export of video clips with **Lens & Film FX** waits for a video frame signal that some browser
engines never send for a hidden video. Upstream saw the export stay at 0% for this reason and fixed
it. Your code (`src/fx/bake.ts`) still has the old version. I have **not** reproduced it on your
computer. Item 1 contains the fix.

## Options

- **A. ACES and the export fix** (item 1). Recommended: small, no conflicts, no new package.
- **B. A plus the float nodes and OpenEXR** (items 1, 2, 4). A big job with translation.
- **C. Everything**, with 3D and depth. Needs your yes on the security rule and the extra download.
- **D. Only the export fix.**
