# SYS_OPENFX

## What it is for

Native OpenFX plugins shown beside the built-in effects, rendered by the desktop host.

Runs real OpenFX video-effect plugins (the kind used by DaVinci Resolve) through a separate CPU host program, so they can be previewed on a picture or burned into a clip at export. The host program is written for macOS only.

A small C++ probe for one effect plug-in.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_OPENFX-01 | Scan for plugins and add them to a stack | Unable to verify | INVESTIGATE | The path is complete in code; no native host or plugin was run. | src/fx/ui/FxStackPanel.tsx:474, src/fx/ofx.ts:206 |
| FT-SYS_OPENFX-02 | Preview a plugin on the current frame | Partially implemented | IMPROVE | A failing plugin is retried without end and the user sees no error. | src/fx/ofx.ts:276-298 |
| FT-SYS_OPENFX-03 | Export with plugins | Unable to verify | KEEP | Wired, with a clear error for mix below 100 percent, but not run. | src/fx/bake.ts:281, src/fx/bake.ts:152 |
| FT-SYS_OPENFX-04 | Find the OpenFX plugins installed on the computer and list them in the effect picker | Partially implemented | DEPRECATE | The code is wired end to end, but the host program only builds on macOS and is not put into the packaged app, so on the owner's Windows PC the list is always empty. | src/fx/ofx.ts:158-178, electron/ofx/registerOfxIpc.js:88-101, native/ofx-host/Makefile:18-27, package.json:182-187 |
| FT-SYS_OPENFX-05 | Rescan OFX plugins (link in the effect picker) | Broken | REMOVE | On Windows it is shown but every scan fails with 'host binary not found' (run in Node) and the error only goes to the console; hide it where the host is not available. | src/fx/ui/FxStackPanel.tsx:472-477, src/fx/ofx.ts:164-167 |
| FT-SYS_OPENFX-06 | Preview an OpenFX effect on the current frame or photo | Partially implemented | DEPRECATE | Complete for macOS development builds; cannot work on Windows. Tested only with a fake host; the real-host test is skipped here. | src/fx/ofx.ts:204-260, electron/ofx/registerOfxIpc.js:103-119, native/ofx-host/src/main.cpp (handleRender) |
| FT-SYS_OPENFX-07 | Burn OpenFX effects into a clip at export, with progress and cancel | Partially implemented | DEPRECATE | Traced from export to a ProRes file in the project's bake folder; macOS only. | src/fx/bake.ts:281-320, electron/ofx/registerOfxIpc.js:142-177, native/ofx-host/src/bake.cpp |
| FT-SYS_OPENFX-08 | Recover automatically when a plugin crashes or hangs (restart host, resend settings) | Partially implemented | KEEP | Client behaviour is unit-tested with a fake host; it matters only where the host exists. | electron/ofx/ofxHostClient.js:145-260, electron/ofx/ofxHostClient.test.js:179-226 |
| FT-SYS_OPENFX-09 | Probe the Photorealizer plug-in | Unable to verify | KEEP | Needs a compiler and the plug-in; not built or run. | scripts/fx-probes/photorealizer-probe.cpp:1 |

## How data moves

- Frame pixels and parameters go to the native host over the preload bridge; the result comes back as pixels for preview, or whole files are baked by ofx.bake.
- Effect settings and picture pixels go from the renderer (FxStackPanel, ofx.ts, bake.ts) over ofx:* IPC to registerOfxIpc, then over stdin/stdout to the avpe-ofx-host process. It loads plugin bundles from /Library/OFX/Plugins, ~/Library/OFX/Plugins and OFX_PLUGIN_PATH. Preview returns pixels only. Export writes a .mov into the project's bake folder using ffmpeg. The scan cache is userData/ofx-scan-cache.json.
- The probe loads a plug-in and prints what it finds.

## Works well, keep

- Mixed GPU and plugin stacks keep their order.
- Keyframed plugin stacks are baked frame by frame.
- Plugins run in a separate process, so a plugin crash or hang does not take the app down; scanning isolates each bundle and has a timeout.
- The client serialises requests, has timeouts, a restart limit and clean cancel; 10 of 11 tests pass here (the real-host one is skipped).
- The protocol is documented and pixel sizes are checked on both sides.
- The six built-in WebGL effects work without the host, and are preferred over the matching plugin in the picker.

## In use

- In the effect picker on desktop, 'Searching for installed OFX plugins' shows briefly, then a 'Rescan OFX plugins' link. On Windows nothing is ever added and no message is shown.
- The same picker is used in the Inspector, Color, Edit, Fusion and Photo screens.

## Missing

- A visible message on the effect card when a plugin fails
- A Windows version of the host, or a clear 'not available on Windows' message.
- The host program in the packaged app (package.json extraResources lists only fonts).

## Improvements, best first

- Remember the failed key and stop retrying; show the error on the card.
- Make ofx:status/ofx:scan availability drive the UI: hide the scanning hint and Rescan link when the host is not available, or show one plain line saying OpenFX plugins are not supported on this computer.
- Decide whether to keep the native host at all, since the owner uses Windows and has said macOS support is not needed (said for captions). Porting it would need the POSIX parts (posix_spawn, poll, dlfcn, pthreads, sigaction) replaced and .ofx Win64 bundle paths added.
- If it is kept, have the main process ignore renderer-supplied ffmpegPath, encoderArgs and plugin search paths.

## Tests

- No test for OfxPreviewCache in the files read.
- ofxHostClient.test.js covers format names, binary candidates, missing binary, argument checks, framing, errors, crash restart, timeouts, parameter resend and bake progress with a fake host. Not covered: registerOfxIpc, the C++ host (integration test skipped without a built binary), FxStackPanel behaviour when the host is missing.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0672 | P3 | OFX bridge lets the app window choose which program and plugin code the main process runs | one reader only | electron/ofx/registerOfxIpc.js:153 |
| F-0673 | P3 | A failing OFX plugin is re-rendered in an endless loop in the paused preview | partly right | src/fx/ofx.ts:294 |
| F-0674 | P3 | 'Rescan OFX plugins' is shown on Windows but can never find anything and says nothing | confirmed | src/fx/ui/FxStackPanel.tsx:474 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
