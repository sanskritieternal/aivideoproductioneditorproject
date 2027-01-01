# SYS_LEGACY

## What it is for

An old placeholder page.

Old copies of the app in the repository root, from before the code moved into src/. In my list: components/, services/, hooks/, utils/, index.tsx, constants.tsx and test_notebooklm_mcp.py. All 32 files are dead code. The desktop build, the web build, the type check, the tests and the Tailwind class scan do not read them, and no file outside the old folders imports them.

Old diagnosis and language helper scripts.

Marketing drafts and old notes that still point at the original author's project.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_LEGACY-01 | Old Script page | Placeholder | REMOVE | ScriptWorkspace shows only fixed text and appears only for an unknown page id; the dashboard would be a better place to land. | src/App.tsx:10576 |
| FT-SYS_LEGACY-02 | Old start screens and account windows: start session, pick a plan, enter a licence key, billing history, About window | Deprecated | KEEP | Nothing loads these (the licence check and invoices are simulated); the owner decided to keep the old folders. | components/AuthScreen.tsx:9, components/PricingScreen.tsx:9, components/CheckoutModal.tsx:11, components/BillingModal.tsx:11, components/AboutModal.tsx:10 |
| FT-SYS_LEGACY-03 | Old editor screen: header with undo and project menu, media bin, timeline, preview player, inspector with keyframes, effects and transitions | Deprecated | KEEP | Their import of ../types points to a file that does not exist, so they cannot be built. | components/Header.tsx:25, components/Timeline.tsx:32, components/PreviewPlayer.tsx:52, components/InspectorPanel.tsx:45 |
| FT-SYS_LEGACY-04 | Old AI helpers: chat assistant, live voice director, image editor, sketch canvas, options window, key setup window | Deprecated | KEEP | Unreachable old copies; the live versions are under src/components. | components/AIAssistant.tsx:17, components/LiveConversation.tsx:14, components/ImageEditorModal.tsx:15, components/ApiKeyModal.tsx:9 |
| FT-SYS_LEGACY-05 | Old provider and project services: Gemini, Replicate, ElevenLabs, PDF script reading, project folder save and load | Deprecated | KEEP | No file in src/, electron/, server/ or scripts/ imports them, so no key or saved project ever passes through them. | services/geminiService.ts:146, services/replicateService.ts:205, services/elevenLabsService.ts:39, services/pdfParsingService.ts:10, services/projectService.ts:248 |
| FT-SYS_LEGACY-06 | Old start file, effect lists, undo hook and media helpers | Deprecated | KEEP | index.tsx imports ./App, which does not exist; no HTML page loads it. | index.tsx:3, constants.tsx:4, hooks/useHistoryState.ts:22, utils/helpers.ts:1 |
| FT-SYS_LEGACY-07 | Manual script that starts a NotebookLM MCP server and lists its resources | Disconnected | KEEP | No package script, test or document refers to it; it is not part of the test run. | test_notebooklm_mcp.py:5-17 |
| FT-SYS_LEGACY-08 | Diagnose a Scene Wall script import with Gemini | Duplicate | REMOVE | It keeps its own copy of the parsing and prompt, so it can differ from the app, and it spends the key in .env with no dry run. | scripts/scene-wall-import-diagnose.mjs:24, scripts/scene-wall-import-diagnose.mjs:181 |
| FT-SYS_LEGACY-09 | Detect the language of source text for audits | Fully implemented | KEEP | Has its own test file. | scripts/lib/language-detect.mjs:1 |
| FT-SYS_LEGACY-10 | Launch and promotion texts | Unable to verify | INVESTIGATE | They are drafts for the original project and it is not clear the owner will use them. | docs/marketing/ludwig-intro-reel.md:75, docs/marketing/launch-kit.md |

## How data moves

- None.
- None in the running app: nothing imports these files. If they ran, they would read keys from browser storage and write project folders through window.electron.project, but they cannot run.
- A script file and a key from .env go to Gemini; a report is printed.
- Static files, not used by the app.

## Works well, keep

- Never shown in normal use
- The exclusion is clean: tsconfig.build.json includes only src, Tailwind scans only studio.html and src, electron-builder packs only dist and dist-electron, and the test runner walks only src, electron and scripts.
- A script of mine that resolved relative imports in 3,352 files found no import from outside into the old folders.
- docs/LEGACY_ROOT_FOLDERS.md records the decision and says to change files in src/ only.

## In use

- The user cannot reach any of these screens.

## Improvements, best first

- Send an unknown page id to the dashboard and delete the placeholder
- In docs/LEGACY_ROOT_FOLDERS.md, take api/ out of the dead list and say it is the server code of the hosted web version.
- Add test_notebooklm_mcp.py to docs/LEGACY_ROOT_FOLDERS.md as an unused manual script. It runs a third-party package downloaded through uv.
- Remove the Scene Wall diagnose script, or make it import the app's parser
- Label them as upstream material or remove them after the owner decides

## Tests

- None of the 32 files has a test and no test imports them. That is expected for dead code. Nothing fails if a new import into these folders is added, although the missing ../types would make most such imports fail the build.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0671 | P3 | The legacy-folders document lists api/ as old and unused, but the hosted web app calls it | one reader only | docs/LEGACY_ROOT_FOLDERS.md:11 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
