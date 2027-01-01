# SYS_ELECTRON

## What it is for

Desktop helpers for clips: join clips, download Veo files and read the size of a video.

The typed contract of the desktop bridge and the routing of web requests through the desktop main process.

Starts the desktop app: window, crash and hang handling, IPC registration, preload bridge, dev and packaged page loading.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_ELECTRON-01 | Join chained clips into one file | Fully implemented | KEEP | Limits count and size, adds silence where sound is missing and cleans up its temporary files. | electron/join-clips.js:1, src/services/longShotChain.ts:1 |
| FT-SYS_ELECTRON-02 | Download a finished Veo file safely | Fully implemented | KEEP | Only known hosts, limited redirects and a size limit. | electron/veo-video-download.js:1 |
| FT-SYS_ELECTRON-03 | Read the true size of a phone video | Fully implemented | KEEP | Takes the rotation of the file into account. | electron/video-size.js:1 |
| FT-SYS_ELECTRON-04 | Send every https request of the page through the local request bridge with a secret token | Fully implemented | KEEP | Origin and token format are checked, and the main process limits hosts and drops keys on cross-site redirects. | src/desktopNetworkProxy.ts:2-47, electron/secure-network-proxy.js:150-225 |
| FT-SYS_ELECTRON-05 | Use desktop features from the page (project files, export, local voice and speech tools, publishing, renders) | Unable to verify | KEEP | Every declared method name appears in electron/preload.js, but the handlers were not traced. | src/electron.d.ts:19-575 |
| FT-SYS_ELECTRON-06 | Single editor window with a second start focusing it | Fully implemented | KEEP | Single instance lock is in place. | electron/main.js:19-32 |
| FT-SYS_ELECTRON-07 | Recover from a renderer crash or hang and write a diagnostics log | Fully implemented | KEEP | Dialogs, stack capture and log rotation are wired. | electron/main.js:203-281, electron/hang-stack.js, electron/diagnostics-log.js |
| FT-SYS_ELECTRON-08 | Retry a failed page load | Fully implemented | KEEP | Both packaged and development paths retry. | electron/page-load-watch.js, electron/dev-server-loader.js, electron/main.js:346-365 |
| FT-SYS_ELECTRON-09 | Keyboard shortcuts for zoom in, zoom out and fit | Broken | IMPROVE | The main process swallows Ctrl with +, -, = and 0 before the page sees them. | electron/main.js:300-314, src/workspaces/PhotoWorkspace.tsx:2232-2235 |
| FT-SYS_ELECTRON-10 | Start, stop and watch a local ComfyUI | Partially implemented | IMPROVE | Approval dialog is good, but a failed start is reported as running. | electron/main.js:1311-1396 |
| FT-SYS_ELECTRON-11 | Export video, check delivery, export storyboard PDF | Fully implemented | KEEP | IPC handlers lead to the renderer and a saved file; the render engine itself was not read. | electron/main.js:969-1010,1018-1108 |
| FT-SYS_ELECTRON-12 | Draw Indian-script titles correctly and refuse broken pictures before decoding | Fully implemented | KEEP | Code read; the callers of complex-text were not traced. | electron/complex-text.js, electron/picture-check.js, electron/picture-decode.js |

## How data moves

- In: clip data or a link from the page. Out: a file or data back to the page. Temporary files are deleted.
- Page fetch to 127.0.0.1 bridge with token and target header, then to the provider. Bridge address and token come from the preload.
- Page calls window.electron (preload), which invokes named IPC channels; main.js runs them or passes them to modules; progress events go back to the page. Diagnostics go to diagnostics.log in the app data folder.

## Works well, keep

- Strict checks on hosts, sizes and counts.
- Start stops with a clear error if the bridge is missing.
- Multipart uploads keep a correct boundary.
- Sandboxed, isolated window with a sender check on every IPC handler.
- Long batches keep running when minimised.
- Careful crash, hang and slow-load diagnostics.
- Broken pictures are rejected before they can crash the app.

## Missing

- A way for the user to enlarge the interface text (zoom is fully blocked).
- An application menu chosen by the app instead of the hidden Electron default.

## Improvements, best first

- When a join fails, hand the pieces back so the person can keep them.
- Generate or check the bridge types against preload.js so signatures cannot drift; ElectronProjectApi in types.ts and the project block in electron.d.ts are two separate hand-written copies.
- Set the application menu to only the roles needed (edit roles), removing Reload and DevTools from the packaged app.
- Block only pinch and wheel zoom and let the page receive Ctrl +/-/0.
- Handle the ComfyUI child 'error' event.

## Tests

- All three files have a test file; I did not run them.
- The main-process proxy has its own test file; the page-side fetch wrapper has none in this unit.
- Small tests for guards, loaders, picture check and quit timing. main.js itself is only checked by text matching (main-window-security test); zoom blocking, default menu and ComfyUI process handling are not tested.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0426 | P2 | The hidden default Electron menu still reloads the app on Ctrl+R | one reader only | electron/main.js:196 |
| F-0427 | P2 | Ctrl +, Ctrl - and Ctrl 0 never reach the pages | confirmed | electron/main.js:300 |
| F-0428 | P2 | A ComfyUI start that fails is shown as running | confirmed | electron/main.js:1341 |
| F-0429 | P2 | Closing during an export or a running batch gives no warning | one reader only | src/App.tsx:8387 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
