# 29 · Final coverage and validation

Recovered from this audit’s closing report, test logs and saved tables. The other agent’s replacement report is excluded.

## Snapshot and scope

Version 4.0.18 at ca9fc3d3506e88f5f0e6335ac6a495bac0f3567d. The initial worktree contained concurrent changes in Series, Fusion and tracking files. A temporary Fusion test disappeared first, then both autonomousWait files. The closing source scan saw a clean tracked tree. The audit did not edit or reset application files.

| Measure | Result |
|---|---:|
| Closing project paths | 5,497 |
| JS and TypeScript trees | 3,199 |
| Other text | 1,782 |
| Metadata only | 516 |
| Workspace IDs | 61 |
| Product decisions | 140 |
| Lifecycle questions | 170 |
| Surface anchors | 31,520 |
| Browser observations | 320 |

The [manifest](verified/repository-coverage.json) accounts for tracked paths. Dependencies, temporary data, generated builds and audit outputs were excluded. Binary media, fonts, lookup data, dependency locks, connector settings and vendor headers received metadata treatment. The 3,199 parsed files included 982 test sources and had no syntax diagnostics. The [dependency table](verified/module-dependencies.json) includes type imports and textual references.

The [product decisions](verified/product-decisions.csv) preserve 120 rows with an implementation or neighboring source location and 20 proposal or unconfirmed rows without one. The [lifecycle table](verified/lifecycle.csv) maps requested capabilities to related evidence. The [surface index](verified/surface-decisions.csv) includes 8,508 UI entries, 586 MCP name occurrences, exported routines, settings, options and IPC. It includes repetition and legacy paths. There are 24,298 anchors classified as unable to verify. These are often declarations with no independent behavioral proof. Full path accounting cannot establish complete runtime coverage.

## Priority findings

- [Q01](QUEUE-PROBE.md) reproduced loss after failed migration and simulated restart, plus stale queue reads and late callbacks across project switches. Verify readback before clearing the old source and bind all completions to their origin.
- [E02](EDIT-PROBE.md) reproduced an extra fade at four seconds after Edit split an eight-second clip. Trim retained only the intended transition at eight seconds. Compare actual rendered frames and sound before declaring parity.
- S01 needs a real send guard test. src/series/seasonRun.ts:5 and :67 schedule send before script. src/series/SeasonRunStep.tsx:84 sends the episode. src/series/sendEpisode.ts:93 rejects empty scripts. Test unsent blank episodes and concept-only budget limits.
- C01 should demonstrate zero remote attachment bytes in local-only chat. No actual upload was attempted.
- D01 should inject failure at electron/brand-kits.js:147 during slot replacement. Loss is a code risk here, not an observed project incident.
- src/services/secretStorage.ts:25 and src/index.tsx:96 intercept selected desktop storage keys. A localStorage call alone cannot establish plaintext desktop persistence.
- src/services/subscriptionService.ts:42 and src/services/byokProxyClient.ts:116 are actual API callers. Deployed authorization and accounting were not tested.

## Test record

Node 24.15.0 ran the [full suite](evidence/tests.log) on the earlier working copy. The first partition passed 5,072 tests and skipped four. The second passed 2,826 and skipped one. Combined, 7,898 passed, five skipped and none failed. Skips involved native OpenFX, owner-only file access, an FFmpeg filter case, a frozen Python checker comparison and external Python OTIO round-trip.

The closing tree passed build typechecking, tracker consistency checks and [156 focused tests](evidence/now.log) across [17 files](evidence/targets.txt). The full run had discovered 983 files before the tree changed. It was not repeated on the closing snapshot.

The [browser measurements](verified/browser.csv) cover 58 sidebar destinations, ten project steps and twelve series views across dark and light at 1600 × 1000 and 1024 × 700. The isolated Pro profile used synthetic data and only allowed local GET requests. OUTFIT, SCENE_WALL and REVIEW were absent as standalone destinations in that fixture. No navigation record failed. The [console](evidence/live.log) recorded autosave errors because the fixture omitted saveProject. Desktop persistence cannot be inferred.

Eight observations flagged unnamed controls in Storyboard and Filming, including shot and look selectors, an icon button, a prompt textarea and a movement selector. Eighteen flagged small targets. Verify keyboard and screen-reader behavior. Images put the prompt below setup instructions. Video showed a readiness warning but left much of the empty results area inactive. Preserve warnings and show the shot, source frame, destination and comparison candidate in that area.

## Benchmark references and limits

Reference reuse and iterative revision were compared with [Runway](https://help.runwayml.com/hc/en-us/articles/40042718905875-Creating-with-Gen-4-Image-References). Setup grouping and script-linked planning were compared with [StudioBinder](https://www.studiobinder.com/shot-list-storyboard/). Saved graph metadata was compared with [ComfyUI](https://docs.comfy.org/basic-concepts/workflow). Visual timeline differences were compared with [DaVinci Resolve](https://www.blackmagicdesign.com/products/davinciresolve/collaboration). Review versions and deliverables were compared with [Autodesk Flow](https://help.autodesk.com/view/SGDEV/ENU/?guid=SGD_qa_workflow_qa_version_publishedfile_difference_html). Desktop review considered [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security/).

No paid generation, real cloud operation, signed packaging, customer project, live billing or native render was exercised. See [work orders](verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md) for tests and acceptance gates.
