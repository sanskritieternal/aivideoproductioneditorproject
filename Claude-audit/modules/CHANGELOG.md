# CHANGELOG

## What it is for

Filters release notes by words and kind of change.

Show releases read from CHANGELOG.md.

CHANGELOG.md is the release history, also shown on the Changelog page.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-CHANGELOG-01 | Search and filter the changelog | Unable to verify | KEEP | Filter read; page not read. | src/services/changelogView.ts:10 |
| FT-CHANGELOG-02 | Search releases, filter by kind, show more | Fully implemented | KEEP | Reads from the app's own file. | src/workspaces/ChangelogWorkspace.tsx |
| FT-CHANGELOG-03 | Search releases and filter by kind of change | Fully implemented | KEEP | Running the parser on the real file returned 324 releases, newest first; the screen was not run. | src/workspaces/ChangelogWorkspace.tsx:13, src/services/guideDocs.ts:146 |
| FT-CHANGELOG-04 | Page through older releases and see which one is installed | Fully implemented | KEEP | Traced in code to the version from package.json. | src/workspaces/ChangelogWorkspace.tsx:14, src/workspaces/ChangelogWorkspace.tsx:50 |

## How data moves

- Parsed CHANGELOG.md in, filtered list out.
- CHANGELOG.md to screen.
- CHANGELOG.md is bundled at build time, parsed into entries and filtered on screen. Nothing is saved by the page.

## Works well, keep

- Small pure filter with a test
- No hand-written list
- One source for the page and the file
- A version test keeps numbers in step

## In use

- Shows 15 releases with a button for older ones; has an empty message when nothing matches

## Missing

- Short user-facing summaries; many entries are long developer text with test counts and file paths

## Improvements, best first

- None needed from this read
- Fix the stale 3.2.22 footer and the old plans link

## Tests

- appVersion.test.ts and changelogView.test.ts seen by name. Nothing checks the free text in the intro or footer.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0517 | P3 | Changelog footer says the current version is 3.2.22; planned work points to an old historical folder | one reader only | CHANGELOG.md:4818 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
