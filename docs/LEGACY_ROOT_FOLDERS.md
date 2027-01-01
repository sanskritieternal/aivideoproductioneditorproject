# Old folders in the repository root

The running app is built from `src/` only (`index.html`, `studio.html` and `portal.html` load `src/*.tsx`; `tsconfig.build.json` includes `src`; electron-builder packs `dist/` and `dist-electron/`).

These items in the repository root are **older copies from before the move into `src/`**. Nothing in `src/`, `electron/`, `vite.config.ts` or the build config imports them (checked for APP-800 with a script that resolves every relative import):

| Path | State |
|---|---|
| `index.tsx` | Imports `./App`, which no longer exists. Not used by any HTML page. |
| `components/`, `services/`, `workspaces/`, `constants.tsx` | Import `../types` or `./types`, which no longer exists (26 broken imports in total). `src/components`, `src/services` and `src/workspaces` are the live versions. |
| `hooks/`, `utils/` | Old helpers from before the move into `src/`. Not imported by `src/`. |
| `api/` | **Live hosted backend (Vercel serverless API)** — not dead code. Contains Stripe billing (`api/stripe/*`), BYOK vault proxy (`api/byok/*`), and auth routes (`api/auth/*`). |

So the broken imports do not break the production build or the type check: they are simply outside the build. They are kept, not deleted. Decision 2026-12-14 (O-240): they stay where they are; nothing is archived or deleted unless a task needs the room, because nothing reads them and removing them gains nothing.

If you change the app, change the file in `src/`. Do not fix the old copies.

## Historical evidence folders

These folders record what was true on a past date. Their links and file names are left as written, even when a target has since moved:

- `future-improve/` (design previews and audits from November 2026)
- `future-improvements/` (plans; the plan status is tracked in `tasks.md`)
- `qa-reports/`, `audit-reports/`
- `docs/history/` (generated archives of earlier documentation builds)

Check links with `node scripts/check-doc-links.mjs`. It fails only for broken links in active documents; broken links in the folders above are listed and ignored.
