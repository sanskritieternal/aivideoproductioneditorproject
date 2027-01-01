# SYS_SHELL

## What it is for

Here: the start animation and sound, and the first-run welcome window.

Marks pictures whose local file is gone.

The list of Studio Tool pages and the one host that loads them.

Read part: shared hooks for dialog focus, undo history and settings in step.

Workspace navigation, UI mode and splash screen tools.

Page routing, start page, global keys and banners in App.tsx.

App start, left sidebar, UI modes (Simple, Standard, Pro), Ctrl K page finder, page colours and error handling at the window level.

My part: in-app notices and questions, undo of removals, shortcuts, focus in dialogs, file addresses and reading in-page blobs.

Header, three sidebar looks, command palette, app notices and confirms, searchable dropdowns, error screen, options pop-up, About box and shared list helpers.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SHELL-01 | Watch or skip a short start animation with sound | Fully implemented | KEEP | It runs beside the app start, has a safety timer, and can be skipped with a click, Esc, Space or Enter. | src/splash/SplashHost.tsx:20-32, src/splash/SplashOverlay.tsx:36-160, src/index.tsx:80-86 |
| FT-SYS_SHELL-02 | Choose animation on/off, sound, volume, style and background, and play a preview | Fully implemented | KEEP | Settings are checked, saved and fall back safely. | src/splash/SplashSettingsSection.tsx, src/splash/splashSettings.ts, src/components/ApiKeyModal.tsx:884 |
| FT-SYS_SHELL-03 | Reduced motion shows a still logo without sound | Fully implemented | KEEP | The system setting is respected. | src/splash/SplashOverlay.tsx:26-32, 104-111, src/splash/renderSplashFrame.ts:470-476 |
| FT-SYS_SHELL-04 | First-run welcome: mode, theme, connect AI, ready page | Fully implemented | IMPROVE | It finds local tools and sets good defaults, but on a replay it can replace a chosen text model. | src/components/OnboardingModal.tsx:60-96, 190-240, 420-430, src/App.tsx:11000-11013 |
| FT-SYS_SHELL-05 | Replay the welcome window from Settings | Partially implemented | IMPROVE | It treats the replay like a first run for the text model. | src/components/ApiKeyModal.tsx:881, src/App.tsx:8895-8900, src/services/onboardingDetection.ts:101-128 |
| FT-SYS_SHELL-06 | See who is online and what runs in the Activity drawer | Fully implemented | KEEP | On one computer it honestly says Local session and Just you. | src/components/PresenceBar.tsx, src/App.tsx:10716-10733 |
| FT-SYS_SHELL-07 | Show a clear mark in place of a broken picture | Fully implemented | KEEP | One listener covers every page and is removed when the picture loads again. | src/services/missingPicture.ts:10, src/services/missingPicture.ts:34, src/index.tsx |
| FT-SYS_SHELL-08 | Open Reel Maker, Promo Templates, Explainer Videos, AI Clipping, B-roll Finder, Split into Layers and Music Video from the sidebar | Fully implemented | KEEP | One list drives the sidebar and the page switch. | src/workspaces/studioToolsRegistry.ts, src/workspaces/StudioToolHost.tsx, src/App.tsx:10563 |
| FT-SYS_SHELL-09 | See a 'could not open' message with Try again if a page fails | Partially implemented | IMPROVE | A failed lazy load stays cached, so Try again cannot reload that case (rare in a desktop app). | src/workspaces/StudioToolHost.tsx:15-36 |
| FT-SYS_SHELL-10 | Keep keyboard focus inside dialogs | Fully implemented | KEEP | Small and complete. | src/hooks/useDialogFocus.ts |
| FT-SYS_SHELL-11 | Undo and redo history and the 'at the same time' setting | Fully implemented | KEEP | Thin wrappers over services. | src/hooks/useHistoryState.ts, src/hooks/useGenerationLanes.ts |
| FT-SYS_SHELL-12 | List and open pages, set UI mode, list tools | Fully implemented | KEEP | Calls App setters directly. | src/mcp/modules/workspaceTools.ts:55-130, src/App.tsx:8566, :8590 |
| FT-SYS_SHELL-13 | Change and play the splash screen | Unable to verify | KEEP | Splash store not traced. | src/mcp/modules/splashTools.ts:47-100 |
| FT-SYS_SHELL-14 | Switch pages with sidebar and shortcuts | Fully implemented | KEEP | Shortcut definitions are matched and access checked. | src/App.tsx:6965-7000 |
| FT-SYS_SHELL-15 | Choose which page opens at start | Partially implemented | IMPROVE | Choosing Project Hub leaves the app on Dashboard. | src/App.tsx:897, src/App.tsx:2980-2989 |
| FT-SYS_SHELL-16 | Start the app: splash, secure key storage, storage-full guard, custom endpoints, paid-tool question, then load the app | Fully implemented | KEEP | Each step is chained in order and a start failure shows a full-page message. | src/index.tsx:96-124 |
| FT-SYS_SHELL-17 | See a notice instead of losing the page when a background error happens | Partially implemented | IMPROVE | Only page content has an error boundary; a render error elsewhere leaves a blank window. | src/index.tsx:51-67, src/index.tsx:115-121, src/services/fatalErrorPolicy.ts:1-21 |
| FT-SYS_SHELL-18 | Choose Simple, Standard or Pro, which changes the pages shown | Partially implemented | IMPROVE | The sidebar filters correctly, but some buttons still point at hidden pages. | src/config/uiModes.ts:35-160, src/App.tsx:3288-3296 |
| FT-SYS_SHELL-19 | Use the single sidebar: groups, fold, pin pages | Fully implemented | KEEP | Pinned and folded lists are saved in browser storage. | src/config/singleSidebarModel.ts:22-43, src/components/SingleSidebar.tsx:19-48 |
| FT-SYS_SHELL-20 | Find a page or action with Ctrl K (not on the Edit page, where Ctrl K splits) | Fully implemented | KEEP | Fuzzy search over the pages the current mode allows. | src/config/commandPalette.ts:25-72, src/components/SingleSidebar.tsx:28-33 |
| FT-SYS_SHELL-21 | Use the app text in one language; website text in English, German and French | Fully implemented | KEEP | Missing texts fall back to English. | src/i18n/index.ts:19-52, src/i18n/translate.ts:19-26 |
| FT-SYS_SHELL-22 | Non-blocking notices, confirmations and Undo after removal | Unable to verify | KEEP | Store read; the dialog host not read. | src/services/appDialogs.ts:90 |
| FT-SYS_SHELL-23 | Keyboard shortcuts and key names for Windows | Unable to verify | KEEP | Matching logic read. | src/utils/shortcuts.ts:20, src/utils/platformKeys.ts:4 |
| FT-SYS_SHELL-24 | Survive a full browser storage | Fully implemented | IMPROVE | Installed at start and tells the user once; it can remove histories for a write that still fails. | src/services/storageGuard.ts:76, src/index.tsx:101 |
| FT-SYS_SHELL-25 | Move between pages with the calm, Vivid or Classic sidebar | Fully implemented | KEEP | Read in full; owner chose to keep all three looks. | src/components/AppSidebar.tsx, SingleSidebar.tsx, VividSidebar.tsx |
| FT-SYS_SHELL-26 | Find a page or tool with Ctrl K | Fully implemented | KEEP | Traced to page switching; off on Edit by design of the key check. | src/components/CommandPalette.tsx, src/config/commandPalette.ts:69 |
| FT-SYS_SHELL-27 | Project menu: choose folder, save, history, media health, open folder, close | Partially implemented | REDESIGN | Choose Project Folder can overwrite another project (see finding). | src/components/Header.tsx:240, src/App.tsx:3664 |
| FT-SYS_SHELL-28 | Account menu: theme, Settings, About, Exit Studio | Partially implemented | IMPROVE | Exit Studio misbehaves on desktop. | src/components/Header.tsx:346-500, src/App.tsx:3158 |
| FT-SYS_SHELL-29 | Notices and confirm or text-entry dialogs | Fully implemented | IMPROVE | Works; dangerous questions start on Cancel; no focus trap. | src/components/AppDialogHost.tsx |
| FT-SYS_SHELL-30 | Search inside long dropdowns | Fully implemented | KEEP | Writes the pick back to the real list with a normal change event. | src/components/SelectSearchEnhancer.tsx, SearchSelect.tsx |
| FT-SYS_SHELL-31 | Page error screen with Try again, emergency save and Dashboard | Fully implemented | IMPROVE | Can report a save that did not happen. | src/components/WorkspaceErrorBoundary.tsx |

## How data moves

- Start settings and welcome choices are in the browser store; the played mark is in the session store. The welcome window also writes keys, local model and default providers.
- Listens to picture errors in the page; saves nothing.
- The registry entry's loader is wrapped in React.lazy; the host passes add-to-bin, add-to-timeline, open-settings and navigate callbacks.
- In memory only.
- Page and mode changes in App state.
- Start preferences come from localStorage and set the first page.
- UI mode, language, sidebar pins and folds come from and go to localStorage. Page ids come from workspaceNav plus the studio tools registry. Uncaught errors go to the console (copied to the diagnostics log) and to a notice.
- Messages from services to the dialog host; blob and data addresses answered from memory.
- Page state comes from App.tsx; the shell calls App handlers to switch page, save, close and restore. Theme and sidebar choices are kept in browser storage.

## Works well, keep

- The animation is drawn off the main thread, so a slow start does not make it stutter.
- The start sound is made by code and is checked for loudness in a test.
- Small, central and tested
- A new tool needs one line
- Each page has its own error boundary
- Simple
- Tools refuse pages hidden by the UI mode with a clear message.
- A crashed page shows an error boundary with a Save project button
- One list of pages feeds sidebar, breadcrumb and Ctrl K.
- A test keeps the three mode lists in step with the sidebar.
- Storage-full and missing-bridge cases are handled at start.
- Questions never block agent calls
- Notice log keeps faded messages
- One failing page does not take the whole app down
- Delete questions do not accept Enter by habit
- Long dropdowns gain search without changing each page

## In use

- The welcome window has four steps with Back, Next and Skip.
- Local tools are checked in the background and can be checked again.

## Missing

- The welcome window cannot test a typed key before the user moves on
- A link from the mark to Media health
- A shared way for tool pages to keep their draft while another page is open
- A message and a Save button when the whole app window crashes, not only one page.
- Unsaved-changes marker that tells saved from not yet saved after each edit was not checked here

## Improvements, best first

- Pass the current pipeline text choice into the welcome detection and never replace it
- Correct old page names in the welcome text
- Open Media health from the mark
- Give the host a per-tool draft store
- Apply the Project Hub start choice, or offer Dashboard as the named default
- Make one 'open page' helper that offers to switch UI mode when the page is hidden, and use it for every button and key.
- Add a root error boundary around App and set the mounted flag from inside App.
- Do not delete other histories when the new value cannot fit anyway
- Stop app shortcuts while a modal dialog is open
- Hide Exit Studio on desktop

## Tests

- Splash: five passing tests. Welcome detection: ten passing tests, none for a saved Claude Code or Codex choice.
- missingPicture.test.ts.
- studioToolsRegistry.test.ts covers list validity and lookups; the host component is not tested.
- Underlying helpers are outside this list.
- Mode lists, sidebar model and nav drift have tests. No test checks that visible buttons only open pages the mode allows, or what happens on a render error outside the workspace boundary.
- appDialogs, storageGuard, blobRegistry, focusTrap and platformKeys tests exist.
- Only the pure models for searchable lists and near-viewport have tests next to these files; none seen for Header or the dialog host.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0469 | P2 | Buttons and keys that point to a page hidden by the UI mode throw you back to Project work | confirmed | src/App.tsx:9803 |
| F-0470 | P2 | The error screen can say 'Project saved.' when nothing was saved | confirmed | src/components/WorkspaceErrorBoundary.tsx:39 |
| F-0471 | P2 | A render error outside the page area leaves a blank window with no message | one reader only | src/index.tsx:121 |
| F-0472 | P2 | Replaying the welcome window can replace the chosen text model | confirmed | src/services/onboardingDetection.ts:112 |
| F-0689 | P3 | Start page setting 'Project Hub' opens the Dashboard | one reader only | src/App.tsx:2986 |
| F-0690 | P3 | Editor shortcuts stay active behind an open confirm dialog | one reader only | src/App.tsx:6951 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
