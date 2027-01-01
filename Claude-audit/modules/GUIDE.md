# GUIDE

## What it is for

Builds the Guide from the project's documents, shows sync history and preset tables.

In-app guide built from the docs, with search, what changed and the offline copy.

Build the reference documents that the Guide shows, from the source code.

User documents that the in-app Guide page shows (files with the guide marker). Only the documents in this reading list were checked, not the Guide screen itself.

In-app help: one guide per page, writer documents (package format), and three tutorials.

The in-app Guide shows the generated reference pages to the user. Only that content was judged here, not the Guide screen itself.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-GUIDE-01 | Read and search guide pages and release notes | Unable to verify | KEEP | Loaders and search read; the page was not. | src/services/guideDocs.ts:60, src/data/guideRegistry.ts:10 |
| FT-GUIDE-02 | Online guide update | Disconnected | KEEP | Owner keeps the online check off on purpose. | src/services/guideBundle.ts:60 |
| FT-GUIDE-03 | Run the guide sync in a development build | Unable to verify | KEEP | Client read; server plugin not read. | src/services/guideSync.ts:80 |
| FT-GUIDE-04 | Read and search guide pages, preset ids and release notes | Fully implemented | KEEP | Read in full. | src/workspaces/GuideWorkspace.tsx, src/components/GuideDiagrams.tsx |
| FT-GUIDE-05 | Regenerate reference pages and keep a history of changes | Fully implemented | KEEP | Has tests for check mode, archiving and failure. | scripts/docs-gen/generator.mjs, sync.mjs, scripts/build-docs.mjs |
| FT-GUIDE-06 | Reference pages covering every screen | Partially implemented | IMPROVE | Many newer screens are not in the area list. | scripts/docs-gen/generator.mjs:994, docs/reference/AREAS_INDEX.md |
| FT-GUIDE-07 | Build an online guide bundle | Backend only | KEEP | The online check is off by the owner's decision. | scripts/build-guide-bundle.mjs |
| FT-GUIDE-08 | Read the built-in guide documents inside the app | Fully implemented | IMPROVE | Documents are loaded at build time; some statements in them are wrong. | src/data/guideRegistry.ts:9 |
| FT-GUIDE-09 | Follow the package-to-film and how-import-works walkthroughs | Partially implemented | IMPROVE | The confirm claim and step list are wrong and one import detail is missing. | docs/GUIDE_PACKAGE_TO_FILM.md:25, docs/GUIDE_HOW_IMPORT_WORKS.md:13 |
| FT-GUIDE-10 | Use the bible template to fill a project by hand or with an agent | Partially implemented | IMPROVE | Several 'UI only' labels are out of date. | docs/BIBLE_TEMPLATE.md:97, docs/BIBLE_TEMPLATE.md:465 |
| FT-GUIDE-11 | Read a guide for each sidebar page | Partially implemented | IMPROVE | The guides read well, but some give wrong step names and a wrong default style. | docs/pages/PAGE_MICRODRAMA.md:20, docs/pages/PAGE_DESIGN_SYSTEM.md:24 |
| FT-GUIDE-12 | Read the package format documents and tutorials | Partially implemented | IMPROVE | The Shot template does not import and several statements are out of date. | src/workspaces/GuideWorkspace.tsx:25, docs/SCENE_TEMPLATE.md:109 |
| FT-GUIDE-13 | Look up preset ids and copy a table | Fully implemented | KEEP | A separate screen built from the app's lists, so the gaps in the document appendix do not have to be relied on. | src/workspaces/GuideWorkspace.tsx:101-113 |
| FT-GUIDE-14 | Read the generated reference pages inside the app | Partially implemented | IMPROVE | The pages are bundled, but the faults listed for the generator reach the user here. | src/data/guideRegistry.ts:9, docs/reference/PRODUCTION_BIBLE_MASTER.md:1 |

## How data moves

- docs/*.md and CHANGELOG.md are read at build time.
- Docs bundled into the app; nothing of the project is saved.
- Source arrays and types plus a hand-kept overlay go into Markdown files under docs/reference.
- docs/*.md and CHANGELOG.md are read by Vite at build time, turned into guide pages by guideDocs.ts and shown in the app. Nothing is saved.
- Markdown files in docs/ with a 'guide:' header are bundled and shown on the Guide page. Nothing is saved.
- Markdown with a guide marker is bundled at build time and shown in the Guide page.

## Works well, keep

- Internal documents stay out unless marked
- A downloaded bundle is size-checked and hash-checked
- Works offline
- Hand-written text is kept or archived before overwrite.
- Output is the same on repeated runs.
- The documents ship with the matching release
- Field tables in the appendix are generated from code
- The page guides are in simple English and mostly state costs and limits honestly
- Tests keep a guide for every page
- The relative links between documents in docs/ and docs/pages/ resolve
- Documents opt in with a marker, so internal files stay out.

## Overlaps

- **IMPORT**: The field list is written by hand in the format documents and again in the Bible template and the generator's master documents. Suggestion: Share one part: generate the field tables and examples from the importer. (docs/PRODUCTION_BIBLE_FORMAT.md:1452, src/services/projectPackage.ts:496)

## Missing

- A plain statement of which buttons spend credits and which ask first
- A check that the examples in the writer documents really import
- A short ready-made example package folder for Tutorial 1
- Plain-English explanations on pages that are only type tables.

## Improvements, best first

- None needed from this read
- Refresh the screen overlay and fail when a screen is in no area.
- Correct the confirm and MCP claims
- Generate the MCP 'Fill via' labels from the tool list
- Remove test project names from the generated tables
- Fix the Shot template and test it
- Correct the Microdrama, Dashboard and Design system guides
- Fix the appendix generator
- Keep developer-only tables (record types, internal state notes) out of what a film-maker sees, or label them as developer reference.

## Tests

- guideDocs, guideBundle, guideHistory, guideSync and pageGuides tests exist.
- Parser and sync behaviour are covered; coverage of screens and freshness of the overlay are not.
- Seen by name: guideDocs.test.ts, pageGuides.test.ts, kit.test.ts, docs:check, check-doc-links. They cover structure, generation and links, not whether a claim about the app is true.
- guideDocs and pageGuides tests cover that documents exist and are listed; the test names show no check that the templates import or that page-guide text matches the screen.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0203 | P2 | In-app guide says credit-using actions all ask to confirm, but Run Continuity Review starts at once | confirmed | docs/GUIDE_PACKAGE_TO_FILM.md:25 |
| F-0204 | P2 | The Guide's Shot template imports as zero shots | confirmed | docs/SCENE_TEMPLATE.md:109 |
| F-0536 | P3 | Bible template says several pages have no MCP path, but they now have many MCP tools | partly right | docs/BIBLE_TEMPLATE.md:97 |
| F-0537 | P3 | Guide's list of project steps leaves out Setup, Review, Marketing and Publishing | one reader only | docs/GUIDE_PACKAGE_TO_FILM.md:5 |
| F-0713 | P4 | Bible template shown in the app contains the names of the owner's test projects | one reader only | docs/BIBLE_TEMPLATE.md:1096 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
