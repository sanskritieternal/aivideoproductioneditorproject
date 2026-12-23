# Plan 103: full audit repairs and new features

Status: Completed 2026-12-23. All stages are merged (PRs 631 to 638) and v4.0.5 is installed. ADD-15 was left out by the owner. Features that need paid keys are built but not checked live: see [the live checklist](../qa-reports/plan-103-live-checklist.md).

Source: [the full app audit](../qa-reports/full-app-audit-2026-12-22.md). Its FIX, IMP and ADD numbers are used here, and its "Done when" lines are the acceptance tests.
Mockups: [103-new-screens.html](mockups/103-new-screens.html).

## Owner decisions (2026-12-23)

1. **Scope:** FIX-01 to 15, IMP-01 to 06, ADD-01 to 25. ADD-15 (interactive stories) is left out until there is a customer.
2. **Paid tests:** build with fake providers. Mark each feature "not checked live" and collect the live checks in one list (stage 11). No fal, Replicate, ElevenLabs or direct Gemini spending.
3. **VEO Studio:** use freely for pictures, Veo 3.1 Lite clips and voiceovers.
4. **Merging:** after each stage passes its gate, push, open a pull request and merge to `main` without asking again.
5. **Builds:** one after stage 2 and one after stage 10. Ask before closing a running editor.
6. **Designs:** the five large screens are approved together with this plan.
7. **Helpers:** at most three agents at once, on tasks that share no files.
8. **AI label:** on by default for lip sync and character swap exports; the user can turn it off. Provenance data is always saved.
9. **Publishing:** YouTube only, private upload, a confirmation before every post, tested with a fake server.
10. **Bugs found on the way:** fix them, with a tracker row. One that is large and unrelated gets a row and waits.

## What was checked before planning

| Claim | Result on `f076e5e6` |
| --- | --- |
| FIX-01 repeated paid jobs | True in the code: the loops catch every error and send the next input shape. To be reproduced by a failing test first. |
| FIX-02 60 checks | True: only names that look like video get 600 checks |
| FIX-03, 04 old models | The names are in the code. Provider stop dates are still to be read on the provider pages. |
| FIX-06 script replaced | True: cut at 300 and 1,000 characters, and Save writes the parts back over the script |
| FIX-07 Live Director Mode | True: the key is read from an emptied object, after the microphone opens. The model named there also needs checking. |
| FIX-08 to 11, 13 | True |
| FIX-12 | True for `mammoth`. **Also found:** a critical warning for `vite`, and high ones under `electron-builder`. |
| ADD-03 "most parts exist" | Partly. **No face tracker exists in the app**, so one must be added. |
| ADD-05 no series record | True: none found |

Not checked: provider prices and input fields. Each is read on the provider's page on the day it is built.

## Limits of testing

- VEO Studio has no lip sync, character swap, sound effects, music or upscaling. Omni 10 is not allowed on the current plan.
- The VEO Studio plan ends on **5 January 2027**. Make and keep the reusable test clips in stage 1 (a talking face, two people, a product, a walking shot), so later stages do not depend on it.
- The direct Gemini key has no credit (O-318), so video review features (ADD-18, ADD-25) are tested with saved sample answers.
- Text features can be tested with real Claude through the app's Claude Code route.

## How each stage runs

1. Work in one worktree, `F:/wt-plan103`, on a branch per stage cut from the newest `origin/main`. Another session is editing Script Generator files, so those are left alone unless a task needs them.
2. For each task: search the tracker, add or update its row, write a failing test, build, run the affected tests, update the page guide.
3. Paid calls go through one path: cost shown first, one job per click, job id saved, Stop works.
4. New saved fields of Project work also get their entry in `src/scriptgen/fieldGuide.ts` and the kit documents.
5. New AI results are always new takes. Originals are never overwritten.
6. **Stage gate:** all tests, the type check, the build, `npm run tasks:check`, a click-through of changed pages in an isolated editor, and screenshots in dark and light at 1600 and 1024 wide.
7. Then merge, confirm `main` passes, and start the next stage without asking.

**I stop only for:** a key, account or payment; closing your running editor; deleting your data; a licence question; or a finding that makes an approved decision wrong. Other work continues while a question waits.

## Stages

### Stage 1. Money, data loss and broken defaults
| Task | Work | Main files |
| --- | --- | --- |
| FIX-01 | One helper that tries the next input shape only after an input-validation error. Move all 20 functions to it. | `replicateService.ts` |
| FIX-02 | Waiting time per model; save the prediction id and resume after a restart | `replicateService.ts`, `providerJobLedger.ts`, `taskCenter.ts` |
| FIX-05 | Model lifecycle table, built before the renames so that they use it. Cost line on every paid button. | new `src/data/modelLifecycle.ts`, pickers, Settings |
| FIX-03, 04 | Replace retired models after reading each provider page. fal's Aurora (3 January) and Wan (4 January) dates come first. Re-index saved embeddings. | `geminiService.ts`, `falAiService.ts`, `falAudioHelpers.ts`, `geminiEmbeddingService.ts` |
| FIX-06 | Micro drama text in its own fields; compare, ask and save a version before replacing a script | `MicrodramaWorkspace.tsx`, `types.ts` |
| FIX-07 | Saved key, current Live model, microphone off after every error | `LiveConversation.tsx` |

### Stage 2. Safety and polish, then build 1
| Task | Work |
| --- | --- |
| FIX-08, 09 | Undo notices for the moodboard, presets, packs, collaborators and storage links; undo covers the story bible |
| FIX-10, 11 | True music lengths per model; stop offering a music model for sound effects |
| FIX-12 | Update `mammoth` and `vite`; test DOCX import. The `electron-builder` update is a major version, so try it separately and keep it only if packaging works. |
| FIX-13 | Remove Sampler from new blueprints; old graphs still load |
| FIX-14 | Raise 8 to 10 px text to the smallest token on Images, Nodes and Set Design |
| FIX-15 | Start the live checklist used in stage 11 |
| Leftovers | Prove that the old root `services/`, `components/` and `workspaces/` folders are unused, then list them for the owner. Not deleted without a yes. |

### Stage 3. Lip sync, consent and sound
ADD-11 comes first, because ADD-01 and ADD-02 need it. Then ADD-01, IMP-04 (dialogue, Gujarati default, Sarvam), IMP-05, IMP-06.

### Stage 4. Character swap, styles and channels
ADD-02, ADD-08, ADD-13. The Avatar page is split into Talking avatar, Lip sync and Swap character.

### Stage 5. AI clipping
ADD-03. The face tracker must run on the computer, work offline once installed and have a licence that fits GPL-3.0. If none passes, manual crop points ship first.

### Stage 6. Micro drama series builder
IMP-01 to 03, ADD-05. A series record sits above projects, and existing projects open unchanged. Old Micro drama text is moved, never dropped.

### Stage 7. Motion, ads and brand
ADD-09 first (brand data), then ADD-04 stages 1 and 2, then ADD-06. HyperFrames (ADD-04 stage 3) is only assessed in writing. Remotion is not used.

### Stage 8. Better existing pages
ADD-18, ADD-19, ADD-22, ADD-25.

### Stage 9. Editing and publishing
ADD-07, ADD-10, ADD-12, ADD-14, ADD-23.

### Stage 10. Planning tools, then build 2
ADD-16, ADD-17, ADD-20, ADD-21, ADD-24. Power results in ADD-20 are always shown as estimates that an electrician must check.

### Stage 11. Handover
One live checklist: feature, provider, expected cost, steps, pass or fail. One report: Done, Paused, Not started, Found during work.

## Main risks

| Risk | What I do |
| --- | --- |
| A provider's real input differs from its page | Input shapes live in one place per model, so a live failure is a small fix |
| Fake tests pass but the real model fails | The feature says "Not checked live" in the tracker and changelog until stage 11 |
| Conflicts with other sessions | Small stages, a fresh branch each time, short edits in shared files |
| `App.tsx` and `ProjectHubWorkspace.tsx` are very large | New code goes in new files; they get only connecting lines |
| Old projects break | Each new saved field is optional, with a test that opens an older project |

## Not in this plan

ADD-15, any DramaClaw code, watermark removal, open face swap, web login or credits, and everything else the report lists under "Leave out". Product name (O-10), key rotation (O-30) and moving `future-improve/` stay with the owner.
