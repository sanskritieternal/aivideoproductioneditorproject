# NATIVE_OFX — Native OpenFX 1.5 Host C++ Binary & IPC

> Feature IDs: `F-078`, `F-133` · Status: **Partially implemented (macOS-only + IPC security risk)** · Action: **IMPROVE** / **ADD** · Priority: **P0** (security) / **P3** (Win/Linux)

## 1. Current purpose
Runs third-party OpenFX 1.5 C++ plugins (color, blur, grain, film emulation, etc.) in an isolated native child process (`avpe-ofx-host`) so plugin crashes never take down the Electron app.

## 2. Current architecture
`native/ofx-host/src/` (18 C++ source/header files incl. `ofx_host.cpp` 2,272L, `main.cpp`, `io.cpp`, plus 21 vendored OpenFX 1.5/ACES/OCIO headers in `third_party/openfx/`), `native/ofx-host/Makefile`, `electron/ofx/ofxHostClient.js`, and `electron/ofx/registerOfxIpc.js`. Registered in `electron/main.js:90,964-965` and exposed via `electron/preload.js:255-266`.

## 3. Existing functionality
Out-of-process plugin host with per-bundle scan isolation, signal crash handlers (`SIGBUS`/`SIGPIPE`), restart throttling (5 restarts / 60s), `posix_spawn` without shell (`io.cpp:250`), `stdout` isolation for misbehaving plugins, payload byte-length validation, IPC methods (`status`, `scan`, `render`, `framesNeeded`, `destroyInstance`, `bake`, `cancelBake`, `onBakeProgress`).

## 4. Implementation status
**Partially implemented** (`F-078`): functional on **macOS only**; **completely unavailable on Windows & Linux** (`F-133`).

## 5. User workflows
Install `.ofx.bundle` on macOS → scan plugins → apply inside `EDIT` / `PHOTO` / `POST` / `FX_ENGINE` → preview frames → bake via `ofx:bake` during export.

## 6. Technical dependencies
macOS `xcrun clang++`, `CoreFoundation`, POSIX (`<dirent.h>`, `<poll.h>`, `<unistd.h>`, `posix_spawn`), `ffmpegBinaryPath`, `electron/ofx/*`, `src/fx/ofx.ts`.

## 7. Data dependencies
Plugin binaries at `/Library/OFX/Plugins` & `~/Library/OFX/Plugins` (`main.cpp:139-140`), `bundlePath`, frame RGBA buffers, `input`/`output` bake file paths.

## 8. Integration points
`electron/main.js:90,964-965`, `electron/preload.js:255-266`, `src/fx/ofx.ts`, `src/fx/bake.ts`, `PHOTO`, `EDIT`, `EXPORT`.

## 9. Existing limitations
- **CRITICAL Platform Blocker:** `native/ofx-host/Makefile` is **macOS-only** (`xcrun clang++`, `-arch arm64`/`x86_64`, `-mmacosx-version-min=11.0`, `-framework CoreFoundation`, `lipo`). `electron/ofx/ofxHostClient.js:12` hardcodes `BINARY_NAME = 'avpe-ofx-host'` (no `.exe` support).
- `src/fx/bake.ts:157` throws on partial-mix OFX (`mix < 0.9999`).
- `src/fx/ofx.ts:258` never invokes `destroyInstance`, leaking native plugin memory.

## 10. Missing functionality
Windows & Linux builds (CMake + Win32/POSIX abstractions + `.exe` resolution, `F-133`), plugin signature/trust verification UI, GPU OpenGL/Metal/Vulkan texture sharing (zero-copy IPC instead of raw frame copy).

## 11. UI/UX problems
Windows/Linux users get no clear platform explanation when viewing OFX controls/plugins page; no native plugin compatibility/crash badge list.

## 12. Performance concerns
CPU frame copy over IPC pipes for live previews; `ofx:bake` single-threaded fallback for keyframed mixes.

## 13. Security concerns
- **P0 IPC Trust Violation (`electron/ofx/registerOfxIpc.js:150-156`, `ofxHostClient.js:516`):** `ofx:bake` trusts renderer-supplied `payload.ffmpegPath`, `payload.input`, `payload.output`, and `bundlePath` with **no allowlist or sensitive-path validation**! A compromised renderer can pass an arbitrary executable as `ffmpegPath` or overwrite arbitrary files.
- **Arbitrary dynamic library load (`ofx:scan` → `dlopen` at `ofx_host.cpp:1289`):** Forwards arbitrary renderer `paths` with no directory allowlist or native approval prompt.
- macOS `entitlements.mac.plist` enables `disable-library-validation` (reduces hardened-runtime protection; verify minimal necessity).

## 14. Reliability concerns
`_binaryPath` cache doesn't re-check if the binary is deleted post-startup (`ofxHostClient.js:132`). `native/ofx-host/scripts/smoke.mjs` is macOS-only.

## 15. Architectural weaknesses
Hardcoded Unix/macOS build pipeline in a cross-platform Electron app; no abstraction separating host transport from OS plugin loader (`dlopen` vs `LoadLibraryW`).

## 16. Duplicate or overlapping functionality
Complements `FX_ENGINE` WebGL2 effects and `PLUGINS` GitHub installer (which only downloads external installers without wiring OFX scanning directly).

## 17. Opportunities for consolidation
Surface installed/blocked OFX plugins inside `PLUGINS` Manager with explicit trust state and crash counts; align `ofx:bake` executable/path guards with `electron/ffmpeg-handler.js` & `sensitive-paths.js`.

## 18. Opportunities for AI automation
Auto-diagnose plugin crash logs and suggest equivalent built-in WebGL2 FX fallback when an OFX plugin crashes or is unsupported on the current OS.

## 19. Opportunities for professional improvement
Cross-platform CMake build (`Win/Linux/macOS`), zero-copy GPU texture sharing (Metal/DX12/Vulkan), official OFX suite conformance testing.

## 20. Proposed future architecture
Cross-platform CMake `avpe-ofx-host(.exe)` + strict main-process path/binary allowlist + explicit user approval dialog for non-standard plugin directories + `destroyInstance` cleanup on clip/resize teardown.

## 21. Recommended new features
Windows & Linux OpenFX host (`F-133`), Plugin Trust & Crash Quarantine list, GPU-accelerated OFX frame sharing, partial-mix export support.

## 22. Detailed implementation requirements
1. **P0 (`PKG-02`):** In `electron/ofx/registerOfxIpc.js:150-156`, **ignore** `payload.ffmpegPath` (always inject trusted main-process `ffmpegBinaryPath`), enforce `assertNotSensitivePath` on `input`/`output`, and restrict `bundlePath` / `ofx:scan` `paths` to standard OFX dirs + explicitly user-approved folders.
2. Add `.exe` platform resolution to `ofxHostClient.js:12` and show clear OS-support message on Win/Linux.
3. Add `destroyInstance` lifecycle cleanup in `src/fx/ofx.ts:258` (`PKG-16`).
4. Draft CMake cross-platform port (`native/ofx-host/CMakeLists.txt`, `PKG-24e`).

## 23. Migration and compatibility considerations
Keep `window.electron.ofx` IPC shape backward compatible (simply ignore untrusted `ffmpegPath` field instead of breaking callers passing it).

## 24. Testing requirements
Existing `electron/ofx/ofxHostClient.test.js` + macOS `smoke.mjs`. Add unit tests rejecting caller `ffmpegPath` override, sensitive `input`/`output` paths, and unapproved `ofx:scan` paths; add Windows/Linux CI compile smoke once CMake lands.

## 25. Acceptance criteria
Passing a fake `ffmpegPath` to `ofx:bake` never executes it; unapproved plugin directories cannot trigger `dlopen`; `destroyInstance` fires on resize/unmount; Win/Linux UI clearly states current macOS-only support until `F-133` ships.

## 26. Implementation priority
**P0** (IPC security hardening, `PKG-02`); **P3** (Windows/Linux port, `PKG-24e`).
