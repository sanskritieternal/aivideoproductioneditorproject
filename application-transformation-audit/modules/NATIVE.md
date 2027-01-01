# NATIVE — OpenFX host and native sidecar
<!-- Partially implemented | KEEP | P2 | Native effects host | A missing, slow or crashed effect produces a bounded recoverable result and leaves the original composition available -->

**Partially implemented · KEEP · P2** · Native effects host

## Workflow and ownership

The preload exposes status, scan, render and bake at electron/preload.js:255. electron/main.js:964 registers and disposes the host through electron/ofx/registerOfxIpc.js:1. native/ofx-host/src/main.cpp:717 dispatches status, scan, describe and render. native/ofx-host/src/bake.cpp:1 contains the bake path. Native execution was not performed.

## Limits and operational exposure

A catalog entry cannot prove compatibility with installed third-party binaries. Pixel transfer, temporal dependencies and process lifetime differ from a browser filter. Loading executable effects has higher trust requirements than a preset. Failed jobs need a visible fallback.

## Design and transition

Keep process separation. Negotiate protocol and supported image formats, cache descriptors by binary revision, limit in-flight frames and report last healthy state. Retain unknown effect settings as bypassed data. Suggest compatible built-in effects without silently substituting them.

## Verification

Run the existing client tests and a disposable mock host producing timeouts, missing frames and early exit. Gate supported platforms on a known frame and alpha comparison. **Pass when** A missing, slow or crashed effect produces a bounded recoverable result and leaves the original composition available.
