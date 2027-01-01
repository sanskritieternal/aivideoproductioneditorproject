# BUILD_RELEASE — Bundling, Packaging, Signing, Auto-Update & CI

<!-- Module audit | Feature IDs: F-105 | Priority: P1 -->

## 1. Current purpose
Builds the renderer (`vite build` / `vite.desktop.config.ts`) and Electron main process (`scripts/build-main.js`), packages macOS/Windows/Linux desktop artifacts via `electron-builder` (`package.json:171-220`), manages macOS notarization/entitlements (`electron/entitlements.mac.plist`), and runs automated checks and release workflows in `.github/workflows/`.

## 2. Entry points & file inventory
- `scripts/build-main.js` (33L) — esbuild bundle for `electron/main.js`, `preload.js`, `studio-mcp-stdio.js`, `local-voice-worker.js`, `local-ocr-worker.js` (`L19`).
- `package.json` (225L) — scripts (`L32-82`), `dependencies` (`L120-149`), `devDependencies` (`L150-170`), `build` (`L171-220`).
- `electron/entitlements.mac.plist` (17L) — hardened-runtime entitlements (`allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation`, `device.audio-input`).
- `.github/workflows/pr-checks.yml` (58L), `.github/workflows/desktop-release.yml` (202L), `.github/workflows/repository-guard.yml` (21L).
- Related release scripts referenced by `package.json`: `scripts/prepare-whisper-lib.cjs`, `scripts/check-release-env.mjs`, `scripts/notarize.js`, `scripts/check-public-release.mjs`.

## 3. Current architecture & runtime flow
`npm run build` (`package.json:34`) runs whisper prep -> `tsc -p tsconfig.build.json` -> `vite build --config vite.desktop.config.ts` -> `node scripts/build-main.js`. `npm run electron:build` (`L44`) checks release env -> syncs docs -> runs `build` -> invokes `electron-builder` outputting to `release/`. On tag pushes, `desktop-release.yml` runs tests on Ubuntu, builds signed/notarized universal macOS DMG (when Apple secrets exist), builds **unsigned** Windows NSIS EXE (`L157`), and uploads `latest-mac.yml` (`L124,135`) and `latest.yml` (`L168`) to GitHub Releases.

## 4. Feature inventory & registry IDs
- `F-105` (EXPAND, P1): Build config, signing, auto-update & CI checks (`scripts/build-main.js`, `package.json`, `.github/workflows/*`, `APP-102`).

## 5. Key dependencies & callers
Uses `esbuild ^0.28.0`, `vite ^8.0.10`, `typescript ^5.2.2`, `electron ^45.6.1`, `electron-builder ^26.8.1`, `@electron/notarize ^2.3.2`. Notice `build-main.js:8-13` externalizes ALL `pkg.dependencies` and `pkg.devDependencies` from the main bundle.

## 6. Data structures, storage & persistence
Build outputs land in `dist/` (renderer), `dist-electron/` (main/preload/workers), and `release/` (installers + `latest*.yml`). `extraResources` copies `resources/fonts` to `fonts` (`package.json:182-187`).

## 7. External integrations & IPC/network surfaces
GitHub Actions runners (`ubuntu-latest`, `windows-latest`, macOS runner), Apple Notary service (`scripts/notarize.js`), `npm` registry (`ffmpeg-static` postinstall download noted in `pr-checks.yml:36`), and GitHub Releases artifact upload (`desktop-release.yml:173-202`).

## 8. Security, privacy & trust boundaries
- **Unsigned Windows installer** (`desktop-release.yml:157`, `tracker/APP.md:110` `APP-102`): sets `CSC_IDENTITY_AUTO_DISCOVERY: 'false'`, shipping unsigned NSIS executables that trigger SmartScreen warnings and lack tamper-proof publisher identity.
- **Broad macOS entitlements** (`electron/entitlements.mac.plist`): enables `com.apple.security.cs.allow-jit`, `com.apple.security.cs.allow-unsigned-executable-memory`, and `com.apple.security.cs.disable-library-validation` — verify all three remain required for bundled native addons (`sherpa-onnx`, Chromium/V8).
- **No auto-update client despite publishing update manifests**: `desktop-release.yml:124,135,168` uploads `release/latest-mac.yml` and `release/latest.yml`, yet repo-wide search found **zero** `electron-updater` / `autoUpdater` references in `src/`, `electron/`, or `scripts/`. Users receive no security patches automatically.
- **Linux target omitted from release workflow check**: `package.json:215-217` defines `AppImage`, confirm whether release CI publishes/signs it.

## 9. Correctness bugs & broken paths
- **Missing `NODE_ENV=production` in main-process build** (`scripts/build-main.js:5,25-26`, `package.json:34,44`): `const production = process.env.NODE_ENV === 'production';` controls `minify` and `sourcemap: !production`, yet neither `npm run build` nor `npm run electron:build` sets `NODE_ENV=production`, shipping unminified `dist-electron/` JS plus sourcemaps into production installers unless CI externally sets it.
- **`ffmpeg-static` missing from `asarUnpack`** (`package.json:188-192`): `asarUnpack` unpacks `sherpa-onnx-*`, `@whisper/**`, and `tesseract.js*`, but omits `node_modules/ffmpeg-static/**` even though `electron/playback-render.js:27` explicitly expects `found.replace('app.asar', 'app.asar.unpacked')`. Verify whether `electron-builder` auto-unpacks it or if fresh installs fail to spawn FFmpeg.
- **Dual `sherpa-onnx-node` versions** (`package.json:129,145`): ships both `"@whisper/sherpa-onnx-node": "npm:sherpa-onnx-node@2.0.3"` AND `"sherpa-onnx-node": "1.12.40"` in runtime `dependencies`, inflating bundle size and native library risk.

## 10. Performance, limits & resource management
**Runtime `dependencies` bloat** (`package.json:120-149`): serverless/tooling packages are bundled as runtime app dependencies instead of `devDependencies` or workspace packages:
- `stripe` (`^14.25.0`, `L146`), `micro` (`^10.0.1`, `L136`), `@types/micro` (`^7.3.7`, `L128`) — serverless API deps, unused by Electron desktop.
- `playwright-core` (`^1.59.1`, `L141`) — automation/browser dep, should not ship inside every desktop runtime `node_modules`.
- Also verify whether `@google/genai`, `react`, `react-dom`, `three`, `reactflow`, `pdfjs-dist`, `tesseract.js`, `onnxruntime-web` need to stay runtime vs renderer-bundled (externalizing them in `build-main.js` keeps them on disk inside `asar`!).

## 11. Error handling, retries & observability
`scripts/build-main.js:30-32` swallows esbuild's actual error object (`catch(() => console.error('Main process build failed.'))`), hindering CI diagnosis. `desktop-release.yml:58-60` cleanly gates public tag releases on macOS signing secrets, but has no equivalent gate for Windows signing.

## 12. Cost, billing & spend-guard implications
Shipping duplicate native runtimes (`sherpa-onnx-node` 1.12.40 + 2.0.3) and oversized `dependencies` increases GitHub Actions build minutes, universal macOS notarization time, and user download bandwidth. Lack of auto-update traps users on old pricing/model-deprecation tables (`modelLifecycle.ts` 2027-01 sunsets!).

## 13. Duplication, overlap & drift
- `desktop-release.yml` uploads `latest-mac.yml` / `latest.yml` for an updater that does not exist.
- `package.json` runtime `dependencies` mixes Electron main, Vite renderer, Vercel API (`stripe`, `micro`), and QA tools (`playwright-core`).
- `scripts/build-main.js` relies on ambient `NODE_ENV` instead of an explicit `--prod` flag or `build` script env var.

## 14. Documentation & contract drift
`CLAUDE.md` specifies `tsconfig.build.json` covers `src/`, leaving `packages/storyboard-embed-sdk/`, `api/`, and `server/byok/` outside PR typechecks. `desktop-release.yml:201` release notes tell users installers are published on GitHub, implying standard desktop lifecycle despite missing auto-update and unsigned Windows binaries (`APP-102`).

## 15. Test coverage & verification gaps
`pr-checks.yml` runs `tsc -p tsconfig.build.json --noEmit` and `npm test` on Ubuntu + Windows (`L19,41,47`), and tracker sync check (`L51`). **CI gaps**:
- Never runs `packages/storyboard-embed-sdk` build/typecheck/tests (`F-103`).
- Never typechecks/tests `api/` or `server/byok/` (`F-101`).
- Never runs `npm run build` / `electron-builder --dir` smoke test verifying `NODE_ENV=production`, `ffmpeg-static` unpacked binary executability, or absence of sourcemaps.
- No macOS matrix runner in `pr-checks.yml`.

## 16. CI, build & release coverage
This module *is* CI/build/release. Current strengths: `desktop-release.yml` enforces macOS signing for tags (`L58`), verifies with `codesign --verify --deep --strict` (`L105`), and runs `npm test` before packaging (`L31`). Major gaps: Windows signing (`APP-102`), no auto-update (`electron-updater`), no `NODE_ENV=production`, no `api/`/`server/`/`packages/` checks, no packaged binary smoke test in PR CI.

## 17. Compatibility & migration risks
Moving `stripe`, `micro`, `playwright-core`, or `@types/micro` out of `dependencies` requires checking Vercel (`npm run build:web`) and QA scripts (`scripts/verify-*.mjs`) so CI/Vercel still install them (`optionalDependencies` or separate `api/package.json` / workspace). Adding `electron-updater` requires signed builds on Windows first, or unsigned update signature verification failures occur.

## 18. Missing capabilities & industry gaps
Missing EV/OV or Azure Trusted Signing for Windows (`APP-102`), signed auto-updater (`electron-updater` + staged rollout + rollback), SBOM / dependency vulnerability scan (`npm audit` / Dependabot), reproducible `NODE_ENV=production` packaging, and macOS PR verification.

## 19. Recommended target architecture
Separate package manifests (npm workspaces: root desktop, `packages/storyboard-embed-sdk`, optional `services/hosted-api` or dev-only serverless deps), pass explicit `--production` to `scripts/build-main.js`, add `node_modules/ffmpeg-static/**` to `asarUnpack`, adopt Windows code signing (Azure Trusted Signing or OV/EV), and wire `electron-updater` with opt-in/prompted install — OR remove `latest*.yml` until implemented.

## 20. Consolidation & decoupling plan
1. Pass explicit `NODE_ENV=production` (or `--production` flag using `cross-env`/Node script arg) inside `package.json:34,44` and print esbuild error details in `build-main.js:30`.
2. Add `node_modules/ffmpeg-static/**` explicitly to `asarUnpack` (`package.json:188-192`) and add a post-pack assertion script.
3. Reclassify `@types/micro`, `playwright-core` into `devDependencies` and isolate `stripe`/`micro` cleanly.
4. Expand `pr-checks.yml` to check `packages/storyboard-embed-sdk`, `api/`, `server/byok/`, and dry-run `scripts/build-main.js --production`.

## 21. UX / operator / developer experience impact
Windows signing removes alarming SmartScreen prompts. Auto-update prevents users from staying stuck on expired AI model endpoints or unpatched security issues. Cleaning `dependencies` speeds up `npm ci` and reduces installer download size.

## 22. AI & agent integration opportunities
Deterministic CI checks covering `api/`, `server/`, `packages/`, and packaged smoke tests give autonomous agents rapid, trustworthy verification signals before tagging releases.

## 23. Concrete acceptance criteria
- `scripts/build-main.js` produces minified `dist-electron/` without `.map` files during `npm run build` / `electron:build` and logs actual esbuild errors on failure.
- `package.json` `asarUnpack` includes `node_modules/ffmpeg-static/**` and packaged build test spawns unpacked `ffmpeg` binary successfully.
- `stripe`, `micro`, `@types/micro`, `playwright-core` moved out of desktop runtime `dependencies` (with Vercel & QA scripts still passing); duplicate `sherpa-onnx-node` versions reconciled or documented.
- Windows signing enabled (resolving `APP-102`) or release notes/tag gate explicitly reflect status.
- `electron-updater` implemented and tested against `latest*.yml`, **or** `latest*.yml` upload removed until updater ships.
- `electron/entitlements.mac.plist` justified per key (audit whether `disable-library-validation` can be narrowed).
- `pr-checks.yml` validates `api/`, `server/byok/`, and `packages/storyboard-embed-sdk`.

## 24. Verification & proof plan
Run `node scripts/build-main.js --production` and inspect `dist-electron/` (minified, zero `.map`). Run `electron-builder --dir`, inspect `app.asar.unpacked/node_modules/ffmpeg-static` and run `ffmpeg -version`. Verify `pr-checks.yml` covers all 3 sub-trees. Test `electron-updater` dry-run against mock GitHub release feed once wired.

## 25. Dependencies, blockers & open owner questions
- Owner decision on Windows code-signing certificate / Azure Trusted Signing (`APP-102`, `O-` item).
- Owner decision on shipping `electron-updater` vs removing `latest*.yml` and keeping manual GitHub downloads.
- Confirm whether `sherpa-onnx-node` `1.12.40` and `2.0.3` are both genuinely required at runtime.

## 26. Implementation priority
**P1 (release integrity & CI blind spots)** — fix `NODE_ENV=production` in `build-main.js`, verify/add `ffmpeg-static` in `asarUnpack`, add `api/`/`server/`/`packages/` to CI, resolve runtime dependency bloat (`stripe`/`micro`/`playwright-core`), and decide Windows signing (`APP-102`) + auto-updater vs `latest*.yml` removal.
