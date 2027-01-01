# Working in this repository (AI Video Production Editor)

Rules for any agent working here. `AGENTS.md` points to this file.

## The tracker

Every bug, issue, improvement or suggestion that turns up, or changes status, goes into [tracker/](tracker/README.md): add or change the row in `tracker/APP.md` (the app) or `tracker/SCRIPT_GENERATOR.md` (the script generator and its scripts), then run `python tracker/build_master.py` and commit both the area file and `tracker/MASTER.md`. Do not edit `MASTER.md` by hand. When you finish a fix, set its row to Completed with the version and say whether it was checked live or only unit-tested.

## Keeping the app in step

Tests fail when these fall behind; fix the source, do not weaken the test (plan 50).

- A new or renamed sidebar page gets a guide in `docs/pages/PAGE_<ID>.md`, in simple English. When you change what a page does, update its guide in the same pull request.
- The newest release in `CHANGELOG.md` equals the version in `package.json`. The app reads the version from there; never type it into a component.
- Colours come from tokens; shared buttons are defined once in `index.css`; the limits in `src/config/designTokens.test.ts` only go down. A token change is written into `DESIGN.md` too.
- A document-like page scrolls through `app-page-scroll`. Look at a UI change in dark and light, 1600 and 1024 wide (`node scripts/audit-ui-pages.mjs` against a dev server).
- The MCP, Changelog and Design system pages read from the app itself; do not add hand-written lists to them.

## Working from tasks.md

[tasks.md](tasks.md) is the one list of all work: open tracker rows, `OWNER_TODO.md` rows and the plans in `future-improvements/`. It is generated; do not edit it by hand. After any change to a tracker row, an owner row or a plan (or when you add a new plan file), run `npm run tasks` (it runs both build scripts) and commit the results with it. `npm run tasks:check`, and a test in `scripts/tasks-sync.test.mjs`, fail when `tasks.md` or `MASTER.md` is out of date.

When the user says to work from `tasks.md` (or `AGENTS.md` plus `tasks.md`): ask every foreseeable question first, then work autonomously until every item that does not need the user is finished, verifying each one and updating its source row. Park items that need the user (keys, their machine, releases, pushes) with the exact question, ask again only for a new blocker, and end with one report: Done, Paused, Not started, Found during work. The full steps are at the top of `tasks.md`.

## Open items for the owner

When you finish work and something is left for the owner (a decision, a check on their own machine or accounts, a release or pull-request choice) or you leave work for later on purpose, add a row to [tracker/OWNER_TODO.md](tracker/OWNER_TODO.md) before you say you are done: next free `O-` (owner) or `L-` (later) number, what to do, and a pointer to the tracker row or report. Mark a row Done instead of deleting it.

## Commands

- Tests: `npm test`
- Typecheck for the build: `npx tsc -p tsconfig.build.json --noEmit` (`tsconfig.json` does not cover `src`)
- Build: `npm run build`
- Packaging and tags: [RELEASE_PROCESS.md](RELEASE_PROCESS.md). Every build the user keeps gets its own version, a `## [X.Y.Z]` section in `CHANGELOG.md` and an annotated tag `vX.Y.Z`; tags stay local until the user says to push. Numbers run 3.2.299, then 4.0.0 to 4.0.99, 4.1.0 and so on (100 builds per minor series, 10 minor series per major series); the changelog has no gaps and `src/config/appVersion.test.ts` fails when one appears. A test build nobody keeps reuses the current number and gets no tag.

## Working rules

- Work in the main folder; no worktree is required. Other sessions may edit it at the same time, so run `git status` before committing, stage only your own files, and recheck the free version number against `origin/main` before bumping. A worktree is optional, for risky parallel work only, and remove it once its branch is merged.
- Push, open a pull request, merge, push tags, or close the user's running editor only when the user says so.
- Report what was checked live and what was only unit-tested; do not call something fixed that was not seen working.
- Reports of tests live in `qa-reports/`, plans in `future-improvements/`.
- When you add or change a saved field of Project work (a key of `ShotPrompt`, `ReferenceItem`, `StoryBible`, the world types or the outfit and age types in `src/types.ts`), decide in the same pull request what the Script Generator does with it, in `src/scriptgen/fieldGuide.ts`: `written` (and write it, and read it back in the importer), `planned` (with a tracker item) or `skipped` (with the reason). The build fails until you do. A field you mark `written` must also be given a value in `src/scriptgen/cartoonFixture.ts` or `src/scriptgen/sampleFilms.ts`: `src/scriptgen/fieldRoundtrip.test.ts` writes that full package, imports it and fails when a `written` field does not arrive on the saved project. The generator rules exist in three forms, all made from the app (the master): the app itself, the files of the generator folder and the skill file with the Claude skill (Library → Generator kit). The master documents are in `src/scriptgen/kit/docs`; `src/scriptgen/kit/kit.test.ts` fails when they do not describe a `written` field. When you change a rule or a field, change the master document in the same pull request. `src/scriptgen/fieldFiles.test.ts` does the same for the fields of the brief and the bible: a new one needs a value in `cartoonFixture.ts` or `sampleFilms.ts` (a commercial and a documentary), or a reason in its list.

## Live browser check rule

After any UI, CSS, layout, shortcut, or user-visible feature change:
1. Ensure the Vite dev server for the active folder is running (`127.0.0.1:5174` for `F:\wt-calm-studio`, `127.0.0.1:5173` for `main`).
2. Open `http://127.0.0.1:<port>/studio.html` in the browser (using the browser subagent or Playwright) with a clean/isolated state.
3. Click through every added or changed feature and check both **dark and light** themes at **1600×900** and **1024×700** for overlap, clipping, overflow, or unintended wrapping.
4. Report any `pageerror`, console errors, and failed network requests (`4xx`/`5xx`), distinguishing real issues from expected missing-Electron-bridge noise in pure browser preview.
5. Never trigger paid AI calls or touch real project folders during verification.

