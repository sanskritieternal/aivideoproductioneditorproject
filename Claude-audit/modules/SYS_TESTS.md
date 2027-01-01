# SYS_TESTS

## What it is for

The frozen checker answers and the breakage tests that keep the checker the same.

Developer tools: screen audits, fuzzing, benchmarks, a stand-in Gemini server, screenshots and design samples.

Test runner, one-time P1 verification scripts, stress and recovery checks, and performance measurements.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_TESTS-01 | Prove that the checker still gives the known answers | Fully implemented | KEEP | 836 breakages of two films are compared with frozen answers, and all pass today. | src/scriptgen/checker/mutations.test.ts, src/scriptgen/checker/frozen/mutations.json, src/scriptgen/checker/checker.test.ts |
| FT-SYS_TESTS-02 | Audit screens in themes and widths | Partially implemented | IMPROVE | The three older audits use fixed page lists that miss newer pages. | scripts/audit-ui-pages.mjs, audit-p1-03-themes.mjs, audit-p1-04-language.mjs, audit-p1-05-responsive.mjs |
| FT-SYS_TESTS-03 | Test AI flows against a local stand-in Gemini server | Fully implemented | KEEP | Binds to the local machine only; has its own test. | scripts/fake-gemini-server.mjs |
| FT-SYS_TESTS-04 | Fuzz the voice code | Broken | IMPROVE | Fails on stale expectations. | scripts/fuzz-voice.mjs:183,247 |
| FT-SYS_TESTS-05 | Edit recovery diagnostic, scale benchmark, spelling and capture tools | Unable to verify | KEEP | Read, not run. | scripts/edit-recovery-diagnostic.mjs, bench-scale.mjs, find-unknown-words.mjs, capture-screenshots.mjs |
| FT-SYS_TESTS-06 | Run all JavaScript and TypeScript tests (npm test) | Fully implemented | IMPROVE | Splits the file list for the Windows command length limit, but leaves out the Python tests. | scripts/run-tests.mjs:23 |
| FT-SYS_TESTS-07 | Python audio mastering tests | Disconnected | IMPROVE | No command runs them. | scripts/tests/test_audio_mastering_pipeline.py:8 |
| FT-SYS_TESTS-08 | Check screens in a browser for themes, resizing, keyboard, assistant, agent, video, activity, nodes, progress, export and publishing | Unable to verify | REFACTOR | Read but not run; they need a dev server and Chrome and depend on page text and selectors that drift. | scripts/verify-p1-03-themes.mjs:1, scripts/verify-p1-08-agent-handoff.mjs:1, scripts/verify-publishing-accounts-ui.mjs:1 |
| FT-SYS_TESTS-09 | Check the packaged build (the verify packaged scripts and project recovery) | Unable to verify | IMPROVE | Not run; several need a QA project outside the repository and they overwrite the real connection file. | scripts/verify-p1-22-packaged.mjs:1, scripts/test-project-recovery-packaged.mjs:1 |
| FT-SYS_TESTS-10 | Source text contract checks (p1-14 to p1-19) | Partially implemented | REMOVE | Run here: p1-16, p1-17, p1-18 and p1-19 pass, p1-14 and p1-15 fail because they are stale. | scripts/verify-p1-15-activity.mjs:10, scripts/verify-p1-14-video-controls.mjs:20 |
| FT-SYS_TESTS-11 | Stress hunt against a running editor | Unable to verify | KEEP | Read only; it has a list of allowed tools and a dry run. | scripts/stress-hunt.mjs:1, scripts/stress-hunt-lib.mjs:1 |
| FT-SYS_TESTS-12 | Check the whole app on this machine | Unable to verify | KEEP | Read only; it uses its own user data folder. | scripts/verify-on-machine.mjs:1 |
| FT-SYS_TESTS-13 | Measure memory, speech timing, voice cleaning and large project speed | Unable to verify | KEEP | Developer measurements, read but not run. | scripts/measure-memory.mjs:1, scripts/measure-speech-timing.mjs:1, scripts/profile-p2-20-baseline.mjs:1 |
| FT-SYS_TESTS-14 | Set design MCP end to end smoke check | Unable to verify | IMPROVE | Not run; it works on the everyday editor. | scripts/setdesign-mcp-smoke.mjs:17 |

## How data moves

- In: two fixture films and a list of breakages. Out: pass or fail in the test run.
- Read source or a running dev server and write reports or pictures into developer folders.
- Scripts read the source, a dev server, a packaged app or the running editor's local tool API, and write reports and screenshots under docs/ui-audit, output and qa-reports.

## Works well, keep

- Very wide cover of the checker rules at little cost.
- A broad fuzzer that states its invariants clearly.
- Most packaged checks use a temporary profile
- Stress hunt has an allow-list and a dry run

## Missing

- Tests of the AI steps with difficult answers: empty text, numbers, missing lists.
- One isolated launch helper shared by all packaged checks
- A scheduled or documented list of which verification scripts are still current

## Improvements, best first

- Add a few cases per AI step with an empty, a partial and a wrongly wrapped answer.
- Repair the fuzzer and run a short round in npm test.
- Let the audits discover pages from the sidebar.
- Give every test launch its own connection file
- Delete or archive the stale P1 scripts and their package.json commands
- Run the Python tests

## Tests

- This is the test part itself. It covers the checker very well and the AI merge code only for good answers.
- Test names exist for the diagnostic, fake server and stress hunt.
- The verification scripts are themselves tests; none of them has tests of its own.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0473 | P2 | The most used save paths of these pages have no tests | one reader only | src/services/projectService.ts:1272 |
| F-0474 | P2 | The Images page has no automatic test although it is the largest picture page | one reader only | src/workspaces/ImageGenerationWorkspace.tsx:2653 |
| F-0475 | P2 | The core Concept and script steps have no tests that run them | one reader only | src/workspaces/project-hub/conceptMatching.ts:1 |
| F-0691 | P3 | The voice fuzz check now always fails because it is out of date | one reader only | scripts/fuzz-voice.mjs:183 |
| F-0692 | P3 | The Python audio mastering tests are never run by npm test or the pull request checks | one reader only | scripts/run-tests.mjs:25 |
| F-0693 | P3 | The set design smoke script starts a new project on the everyday editor and can drop unsaved work | one reader only | scripts/setdesign-mcp-smoke.mjs:66 |
| F-0694 | P3 | Packaged test scripts overwrite and then delete the real editor's connection file | one reader only | scripts/verify-p1-12-packaged.mjs:56 |
| F-0695 | P3 | Two verification commands fail on correct code because they are out of date | one reader only | scripts/verify-p1-15-activity.mjs:10 |
| F-0696 | P3 | No test puts a real AI answer on a film that already has choices | one reader only | src/scriptgen/channels.test.ts:78 |
| F-0697 | P3 | No tests for name matching, chained clip content and the burst panels | one reader only | src/services/filmingLooks.ts:36 |
| F-0698 | P3 | The script readers, marketing section and run handling have no tests | one reader only | src/services/pdfParsingService.ts:63 |
| F-0699 | P3 | Tests check that button names are in the source text, not that the buttons give the right result | partly right | src/workspaces/project-hub/pipelineB.test.ts:31 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
