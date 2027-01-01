# Migration and Backward Compatibility

- Redesign runs in isolated worktree **`F:\wt-calm-studio`** (`redesign/calm-studio`) so `F:\ai-video-production-editor` stays untouched on `main` (`1323b963`).
- Use separate Electron/browser profile and port when comparing side-by-side.
- Legacy `OUTFIT` route and backslash spend keys (`APP-1286`) remain backward-compatible.
