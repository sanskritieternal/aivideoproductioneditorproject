# LEGACY_ROOT — Unimported Pre-`src/` Root Folders

<!-- Module audit | Feature IDs: F-104 | Priority: P3 -->

## 1. Current purpose
Retains historical copies of application source directories from before the codebase moved into `src/`, kept in the repository root solely as frozen legacy artifacts (per `tracker/OWNER_TODO.md` `O-240`). They are excluded from production builds and typechecks — **strictly excluding `api/`**, which is live-wired (see `HOSTED_PORTAL_API.md`).

## 2. Entry points & file inventory
Measured on disk (39 files across the listed legacy paths in this checkout; audit scope tracks 56 unimported stale root files per `O-240` when counting additional root/config sketches — verify exact diff before deletion, excluding live `api/`):
- `components/`: 22 files (175,673 bytes).
- `services/`: 5 files (115,152 bytes).
- `workspaces/`: 8 files (366,675 bytes — includes stale ~278 KB `ProjectHub` copy referenced in `F-104`).
- `hooks/`: 1 file (2,108 bytes).
- `utils/`: 1 file (5,714 bytes).
- `index.tsx`: 16L (367 bytes) — imports removed `./App`.
- `constants.tsx`: 143L (4,115 bytes).
- **Explicitly excluded**: `api/` (17 live serverless files — NOT legacy!).

## 3. Current architecture & runtime flow
Zero active runtime flow. `index.html`, `studio.html`, `landing.html`, `embed.html`, and `portal.html` load exclusively from `src/*.tsx`. `tsconfig.build.json` covers `src/` only (as noted in `CLAUDE.md`). None of `vite.config.ts`, `vite.desktop.config.ts`, `electron/`, or `src/` import root `components/`, `services/`, `workspaces/`, `hooks/`, `utils/`, `index.tsx`, or `constants.tsx` (note: regex scans for `../components/` match `src/components/` from subdirectories inside `src/`, not root `components/`).

## 4. Feature inventory & registry IDs
- `F-104` (DEPRECATE, P3): Unimported Root Copies (`components/`, `services/`, `workspaces/`, `hooks/`, `utils/`, `index.tsx`, `constants.tsx`, excl. `api/`).

## 5. Key dependencies & callers
Zero live callers. Internal relative imports inside these files reference deleted root `../types` / `./types` / `./App` (documented in `docs/LEGACY_ROOT_FOLDERS.md:9-10`).

## 6. Data structures, storage & persistence
None at runtime. Disk footprint across the 7 checked paths totals ~670 KB of stale TypeScript/TSX source.

## 7. External integrations & IPC/network surfaces
None — none of these files execute in Electron, Vite web, or Vercel builds.

## 8. Security, privacy & trust boundaries
Low direct runtime risk (never bundled), **but moderate indirect risk**: security fixes applied in `src/` are not mirrored here, and automated scanners/LLMs/agents searching by filename (`ProjectHub`, `services/`) repeatedly read or edit stale root copies instead of `src/`, causing wasted effort or misreported vulnerabilities.

## 9. Correctness bugs & broken paths
Per `docs/LEGACY_ROOT_FOLDERS.md:9-10`, `index.tsx` imports missing `./App`, and `components/`, `services/`, `workspaces/`, `constants.tsx` contain 26 broken imports to deleted `../types` / `./types`. They do not fail CI only because `tsconfig.build.json` excludes them.

## 10. Performance, limits & resource management
Minimal repo size impact (~670 KB), but significant indexing/search noise for editors, grep, and coding agents scanning top-level folders (especially the large stale `workspaces/` files totaling 366 KB).

## 11. Error handling, retries & observability
Not applicable at runtime; no logging or telemetry exists.

## 12. Cost, billing & spend-guard implications
Indirect developer/agent token waste: agents hit stale root duplicates during search and audit tasks, requiring extra turns to disambiguate `src/` vs root.

## 13. Duplication, overlap & drift
100% shadowed by `src/components/`, `src/services/`, `src/workspaces/`, `src/hooks/`, `src/utils/`, `src/index.tsx`, and `src/constants.tsx`. Every file here is severely drifted from `4.0.18`.

## 14. Documentation & contract drift
- `docs/LEGACY_ROOT_FOLDERS.md:11` **erroneously** lumps live `api/` with dead legacy folders (`"api/ is the early hosted-API sketch. Not imported by src/."`). That claim is directly contradicted by `src/App.tsx:2904,3202,8773`, `src/portal/pages/Billing.tsx:254-657`, `src/services/byokProxyClient.ts:116`, and `src/services/subscriptionService.ts:42,75,106`.
- `tracker/OWNER_TODO.md:195` (`O-240`) tracks the owner decision (`Done` on branch `claude/batch4a-links-snapshots`, keeping folders rather than deleting them). Reconcile whether the owner actually wants permanent retention or archive/removal now that git history preserves them.

## 15. Test coverage & verification gaps
Not tested (unbuildable). No CI guard prevents a developer from accidentally importing a root legacy file into `src/` or `electron/`.

## 16. CI, build & release coverage
Excluded from `tsconfig.build.json`, `vite.config.ts`, `vite.desktop.config.ts`, and `electron-builder` `files` (`package.json:177-181`). Not packaged into desktop installers or Vercel `dist/`.

## 17. Compatibility & migration risks
Deleting the 7 legacy paths carries near-zero runtime risk since git history preserves every byte permanently. Must verify `git grep` across `scripts/`, `docs/`, and active tests for any literal path references before deletion, and **never touch `api/`**.

## 18. Missing capabilities & industry gaps
Standard repositories remove pre-refactor directory stubs immediately post-move (relying on git history/tags) rather than leaving broken copies alongside live source trees.

## 19. Recommended target architecture
Keep only active `src/`, `electron/`, `api/`, `server/`, `packages/`, `scripts/`, `native/`. Archive or remove the 7 dead root paths (`components/`, `services/`, `workspaces/`, `hooks/`, `utils/`, `index.tsx`, `constants.tsx`) in a single reversible commit after owner sign-off; fix `docs/LEGACY_ROOT_FOLDERS.md` to accurately distinguish live `api/` from historical evidence folders (`future-improve/`, `qa-reports/`, `audit-reports/`, `docs/history/`).

## 20. Consolidation & decoupling plan
1. Immediately correct `docs/LEGACY_ROOT_FOLDERS.md:11` to remove `api/` from the legacy table and document it as live serverless code.
2. Add an optional import-boundary check in `scripts/check-doc-links.mjs` or test suite asserting nothing in `src/`/`electron/` resolves to root legacy paths.
3. Revisit `O-240`: delete the 7 stale root paths (relying on git tag history) or move to `.archive/` ignored by default tooling (`.ignore` / `.vscode/settings.json`).

## 21. UX / operator / developer experience impact
No end-user impact. Substantial DX win for engineers and AI agents: search results return only live `src/` files, ending confusion over stale `ProjectHub` and service copies.

## 22. AI & agent integration opportunities
Removing stale root copies eliminates a major hallucination trap where coding agents patch dead root files or mis-audit obsolete code as live production defects.

## 23. Concrete acceptance criteria
- `docs/LEGACY_ROOT_FOLDERS.md` explicitly excludes `api/` from legacy/dead folders and cross-links `HOSTED_PORTAL_API.md`.
- Owner confirms revised `O-240` disposition (delete vs ignore-in-place).
- Exact file list verified (39 files in the 7 named paths + reconcile any remaining files making up the 56-file `O-240` inventory) with zero references in `src/`, `electron/`, `scripts/`, or `package.json`.
- `npm test`, `npx tsc -p tsconfig.build.json --noEmit`, and `npm run build:web` remain green post-cleanup.

## 24. Verification & proof plan
Run import-graph scan confirming zero incoming edges into the 7 root paths, update `docs/LEGACY_ROOT_FOLDERS.md`, run `node scripts/check-doc-links.mjs`, and (if deleted) verify `npm run build` + `npm test` + `git status` confirm `api/` is intact.

## 25. Dependencies, blockers & open owner questions
- Owner approval required to reverse `O-240` ("kept, not deleted") and remove the stale root copies.
- Reconcile exact count difference (39 files across the 7 listed paths vs 56 total referenced in `O-240`) before bulk deletion.

## 26. Implementation priority
**P3 (cleanup & DX hygiene)** — except correcting `docs/LEGACY_ROOT_FOLDERS.md:11` (removing live `api/` from the dead list), which should land immediately alongside `HOSTED_PORTAL_API.md` (**P0/P1**).
