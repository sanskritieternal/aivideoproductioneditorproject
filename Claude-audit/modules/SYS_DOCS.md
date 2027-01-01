# SYS_DOCS

## What it is for

Support chat on the public documentation web page.

Public documentation page with video list, support links and a help chat, plus the small Rainline demo project.

Keep generated documents and the Guide page bundle in step.

Repository documents for users and contributors: README, first-run, key setup, security, licence, notice, legacy folders.

Developer, reference and marketing documents in docs/.

Page guides, generated reference pages shown in the in-app Guide, and a few planning and QA documents.

Documents for users and developers: the generated field reference (docs/reference), release notes, the UI workflow guide and marketing text. This entry covers only the documents in this reading list, not the Trim, Color, Review or Export screen code.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_DOCS-01 | Ask questions about the app, with a documentation-only fallback without a key | Fully implemented | KEEP | Web page only; uses a key typed in the browser or set at build time. | src/components/DocsSupportChat.tsx, src/docs.tsx:161 |
| FT-SYS_DOCS-02 | Read setup, workflow and troubleshooting notes and watch tutorial videos | Partially implemented | IMPROVE | Page works; the content is general and partly out of date. | src/docs.tsx, src/docs/supportResources.ts, docs.html |
| FT-SYS_DOCS-03 | Ask the help chat a question (with own Gemini key, or get matching notes without one) | Partially implemented | IMPROVE | Sends the question to Google from the browser; old workflow text and an embeddable default key. | src/docs.tsx:189, src/components/DocsSupportChat.tsx:100-150, src/docs/docSupportData.ts |
| FT-SYS_DOCS-04 | Try the Rainline demo story (script, brief, shot list) | Fully implemented | KEEP | Plain files that match each other; loaded by copy and paste. | examples/demo-project/README.md, examples/demo-project/script.md |
| FT-SYS_DOCS-05 | Generate the cinematic knowledge coverage document | Fully implemented | KEEP | Small generator from app data. | scripts/generate-knowledge-coverage.mjs:1 |
| FT-SYS_DOCS-06 | Rebuild the guide from the dev server | Fully implemented | KEEP | Accepts only local requests with a custom header. | scripts/guide-sync-plugin.mjs:1 |
| FT-SYS_DOCS-07 | Write the Film Look Bible from app data | Fully implemented | KEEP | One small generator. | scripts/write-film-look-bible.mjs:1 |
| FT-SYS_DOCS-08 | Set up the app for the first time from the documents | Partially implemented | IMPROVE | Download advice and some names are out of date. | docs/FIRST_10_MINUTES.md:13, README.md:112 |
| FT-SYS_DOCS-09 | Learn where provider keys are stored | Partially implemented | IMPROVE | Describes the web build only. | docs/BYOK_PROVIDER_SETUP.md:17 |
| FT-SYS_DOCS-10 | Check licences of bundled parts | Partially implemented | IMPROVE | Some runtime parts and a downloaded model are not listed. | NOTICE:25 |
| FT-SYS_DOCS-11 | Look up providers and models | Unable to verify | KEEP | The Settings tab layout matches the code; model and price details were not checked one by one. | docs/model-providers.md:28 |
| FT-SYS_DOCS-12 | General user manual | Partially implemented | MERGE | It says four tabs where there are five and repeats the in-app guides. | docs/ai-video-production-editor.md:28 |
| FT-SYS_DOCS-13 | Read page guides and reference pages inside the app | Fully implemented | IMPROVE | Documents with a guide marker are bundled; some reference text is wrong. | src/data/guideRegistry.ts:9, src/services/guideDocs.ts:31 |
| FT-SYS_DOCS-14 | Keep reference pages in step with the source | Fully implemented | IMPROVE | The check passes, but it cannot catch mistakes made by the generator itself. | scripts/build-docs.mjs, scripts/docs-gen/generator.mjs |
| FT-SYS_DOCS-15 | Build the field reference from the app source with npm run docs:build, and check it in CI with docs:check | Partially implemented | IMPROVE | It runs and is checked, but it reads the source as text, so computed lists and many tool parameters come out as code or are missing. | package.json:36-37, scripts/docs-gen/generator.mjs:429-440, .github/workflows/pr-checks.yml:44 |
| FT-SYS_DOCS-16 | Look up bible fields, record types, presets and libraries in one master reference | Partially implemented | IMPROVE | Most tables are usable, but camera and lens say Not found and several tables show source code. | docs/reference/PRODUCTION_BIBLE_MASTER.md:2512-2516, :46-47, :3020 |
| FT-SYS_DOCS-17 | Look up the agent tools and their parameters | Partially implemented | IMPROVE | All 63 tools are listed, but 37 show none of their parameters and 10 show only some. | scripts/docs-gen/generator.mjs:331-360, docs/reference/PRODUCTION_BIBLE_MASTER.md:3823-3829 |
| FT-SYS_DOCS-18 | Read one reference page per app area (files, records, tools, screen facts) | Partially implemented | IMPROVE | Many pages, including Color and Trim, give type tables with blank descriptions and say the screen was not opened yet. | docs/reference/32-trim.md:1-20, docs/reference/AREAS_INDEX.md:8-40, scripts/docs-gen/ui_overlay.json |
| FT-SYS_DOCS-19 | Follow the UI workflow guide from script to render (linked from the README) | Partially implemented | REDESIGN | Its step order and provider table no longer match the app. | README.md:93, docs/ui-production-workflow-guide.md:52-63, :206-214 |

## How data moves

- Question and documentation extracts go to Gemini; a typed key is kept in localStorage.
- Static text is compiled into the page. A chat question plus up to five matching notes go to the Gemini API; nothing is saved on a server.
- App data in src goes into files in docs.
- Static files read by people and agents; no data is saved.
- Static files. The appendix blocks of the two format documents are rebuilt from the source by scripts/docs-gen/generator.mjs.
- The generator reads source files and ui_overlay.json and writes docs/reference; the app bundles the Markdown.
- Source files (types.ts, data lists, projectAgentTools.ts, ui_overlay.json) go into scripts/docs-gen, which writes Markdown and field_snapshot.json into docs/reference. guideRegistry.ts bundles the pages that carry a guide marker into the in-app Guide.

## Works well, keep

- Works without a key
- The chat still gives useful notes without a key
- Demo project is small and has clear continuity anchors
- Documents are made from the code, not typed by hand
- The dev endpoint is guarded
- Legacy root folders are explained
- Backticked file paths in the documents resolve, apart from one generated output
- Generated appendix keeps most field and tool lists current
- Button names in the 18 page guides match the app.
- The reference check passes with no changes.
- Guides are written in simple English.
- The reference is generated and CI checks that it is not stale.
- Sync keeps history, keeps hand-written text and keeps the last good files when a run fails (sync.test.mjs names).
- The sync report gives clear counts.

## Missing

- The fallback text mentions an environment variable a visitor cannot set
- A test that keeps the knowledge base in step with the app
- A Windows-first install and update guide for the owner
- A date or 'old note' label on finished reports, plans and handoff notes kept beside current manuals
- Reference coverage for newer pages such as Series, Script Cue Timeline, Choreography and Shot Manager.
- Reference pages for the newer screens AREAS_INDEX lists as not linked (Series, Shot and Take Manager, Script Cue Timeline, Choreography, Auteur Script Studio and others).
- Field descriptions and screen facts on the Trim, Color, Review and Export pages.

## Improvements, best first

- Plainer fallback wording
- Remove the build-time key
- Update the phase map and model lists
- Generate the knowledge base from docs/pages guides
- Fix key storage text
- Bring README release and feature sections up to date
- Note that api/ serves the optional hosted portal and is called by the web build over HTTP, not just an early sketch (docs/LEGACY_ROOT_FOLDERS.md:11)
- Move dated notes (bug report of 2026-11-13, 'improvement needed.md', the other-device handoff, the MCP coverage table) to a history folder
- Correct docs/midjourney-agent.md: it gives a macOS screenshot path and says one job at a time although the default is three
- Fix comment placement in the generator.
- Keep developer notes and test data out of user-facing reference pages.
- Have the generator import the pure data modules and evaluate the lists and tool schemas instead of parsing text.
- Add a docs test that fails when a page contains 'Not found in' or an unexpanded call.
- Rewrite ui-production-workflow-guide.md around the current steps, or point the README to the in-app Guide page for Project work.
- Fix the internal pointer 'generated/PRODUCTION_BIBLE_MASTER.md' (generator.mjs:757); the folder is docs/reference.

## Tests

- None seen.
- None found for the docs page or knowledge base.
- Link check only for document content.
- generator.test.mjs covers the text parsing helpers, stable output and guide markers. sync.test.mjs covers history, check mode and failures. No test checks that the printed values are real values or that tool parameters are complete.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0424 | P2 | Format documents say MCP cannot set the shot's sound policy, but it can | confirmed | docs/SCENE_TEMPLATE.md:68 |
| F-0425 | P2 | The Gemini key for the documentation chat is built into the public website | one reader only | src/components/DocsSupportChat.tsx:15 |
| F-0634 | P3 | First 10 minutes guide offers a Linux AppImage and sends users to another repository's release | one reader only | docs/FIRST_10_MINUTES.md:16 |
| F-0635 | P3 | Production Bible format still describes a 7-step pipeline | one reader only | docs/PRODUCTION_BIBLE_FORMAT.md:361 |
| F-0636 | P3 | Team reference page in the app lists old test projects as the page's options | one reader only | docs/reference/11-team.md:37 |
| F-0637 | P3 | Reference index shows developer instructions and says many newer screens are not covered | one reader only | docs/reference/AREAS_INDEX.md:50 |
| F-0638 | P3 | Field reference says the camera and lens presets were Not found | confirmed | docs/reference/PRODUCTION_BIBLE_MASTER.md:2512 |
| F-0639 | P3 | UI workflow guide linked from the README describes an older app | one reader only | docs/ui-production-workflow-guide.md:52 |
| F-0640 | P3 | A public document packed with the app holds a third party's personal contact details and old, wrong feature claims | one reader only | public/docs/ai-video-production-editor.md:99 |
| F-0641 | P3 | README says pushing a tag builds signed installers, while releases are built locally and the Windows EXE is unsigned | one reader only | README.md:245 |
| F-0642 | P3 | In-app reference pages show wrong field descriptions because comments move to the next field | one reader only | scripts/docs-gen/generator.mjs:214 |
| F-0643 | P3 | Agent tool table leaves out the parameters of 47 of 63 tools | confirmed | scripts/docs-gen/generator.mjs:331 |
| F-0644 | P3 | Website documentation and its support chat teach an old workflow | one reader only | src/docs/docSupportData.ts:15 |
| F-0645 | P3 | Support links for bugs and security reports go to the original author's repository | one reader only | src/docs/supportResources.ts:66 |
| F-0719 | P4 | The page guide of the Bulk queue says the opposite of the app about rows that were running | one reader only | docs/pages/PAGE_BULK_QUEUE.md:31 |
| F-0720 | P4 | Product spec describes a SQLite data plan the app does not have | one reader only | docs/product-spec.md:9 |
| F-0721 | P4 | NOTICE does not credit the depth model, onnxruntime-web or three.js | one reader only | NOTICE:25 |
| F-0722 | P4 | Reference pages point to a 'generated/' folder that does not exist | one reader only | scripts/docs-gen/generator.mjs:757 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
