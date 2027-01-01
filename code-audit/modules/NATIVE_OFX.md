# Native effects

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

electron/preload.js:255 exposes the bridge, electron/main.js:964 registers the host and native/ofx-host/src/main.cpp:717 dispatches work. Preserve bypassed effects and distinguish absent binaries, timeout and cancellation. Test a temporal effect across preview, bake and reopen on a supported host. The native test was skipped. See [the native host](NATIVE.md).
