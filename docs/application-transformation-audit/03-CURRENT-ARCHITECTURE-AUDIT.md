# Current Architecture Audit (`v4.0.24` @ `1323b963`)

- Local-first Electron (`45.6.1`) + React 18 + TypeScript + Vite 8 desktop studio with optional hosted Vercel/Supabase BYOK endpoints.
- **`src/App.tsx`** is **`10,351` lines** (reduced from earlier monolithic shell via `useRecentProjects` and `useProjectFile`).
- **Two-module import cycles dropped from `77` → `42`**.
- **`256`** unique `ipcMain.handle` channels; **`35`** literal `localStorage` keys.
- **Silent `catch` blocks:** `460` across `273` non-test files.
