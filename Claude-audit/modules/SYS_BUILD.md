# SYS_BUILD

## What it is for

The HTML entry pages: public web pages, studio web entries, the portal and two developer lab pages.

Build and repository setup files: environment template, git ignore list, pre-push hook, preview launch settings and lock file.

Scripts that build, brand, check and package the app.

Configuration and helper scripts that type-check, bundle, sign and start the app.

Build guide, release process, contributor rules and GitHub workflows, as far as they are in this list.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_BUILD-01 | Open the web pages and the portal from their HTML entries | Fully implemented | KEEP | All are listed as build inputs (build not run). | vite.config.ts:49-68, portal.html |
| FT-SYS_BUILD-02 | Developer lab pages for effects and sound | Fully implemented | KEEP | Dev-server only pages, not part of the build inputs. | fx-lab.html, sound-lab.html |
| FT-SYS_BUILD-03 | Start the editor in a browser preview for development | Fully implemented | KEEP | One configuration runs npm run dev on port 5173 (not started here). | .claude/launch.json:1-12 |
| FT-SYS_BUILD-04 | Build the desktop app with only the editor page | Fully implemented | KEEP | The desktop input list contains studio.html only, so website and portal pages are not packed (read, not built). | vite.desktop.config.ts:9-27, vite.config.ts:36-40 |
| FT-SYS_BUILD-05 | Set optional service addresses and keys for a build | Partially implemented | IMPROVE | It works, but VITE_ secrets would be baked into the program without any warning. | .env.example:1-49, src/config/env.ts:8-30 |
| FT-SYS_BUILD-06 | Keep secrets and build output out of git | Fully implemented | KEEP | Environment files, certificates and keys are ignored. | .gitignore |
| FT-SYS_BUILD-07 | Guard pushes with a git hook | Disconnected | REMOVE | Nothing enables it, and it would block all pushes if enabled. | .githooks/pre-push:1-11 |
| FT-SYS_BUILD-08 | Build the desktop app (renderer and main process) | Partially implemented | IMPROVE | Builds the editor page only, but leaves out helper scripts the app calls. | package.json scripts.build and build.files, scripts/build-main.js |
| FT-SYS_BUILD-09 | Block a release that would include a private key | Fully implemented | KEEP | Runs as part of electron:build; a separate npm run build does not run it. | scripts/check-release-env.mjs |
| FT-SYS_BUILD-10 | Check the public release for unwanted content and broken links | Fully implemented | KEEP | Developer checks run by hand. | scripts/check-public-release.mjs, scripts/check-doc-links.mjs |
| FT-SYS_BUILD-11 | Make icons, logo files and splash preview | Fully implemented | KEEP | Icon building needs macOS tools, so it cannot be run on the owner's PC. | scripts/brand/build-icons.mjs, build-svgs.mjs |
| FT-SYS_BUILD-12 | Bundle caption and promo fonts with their licences | Fully implemented | KEEP | Listed files exist with the listed sizes and each family has an OFL text; checksums were not verified. | resources/fonts/captions/manifest.json, package.json extraResources |
| FT-SYS_BUILD-13 | Start the app from source by double-click (start-electron.bat) | Fully implemented | KEEP | Clears ELECTRON_RUN_AS_NODE, checks for npm and pauses with a message on failure. | start-electron.bat:1 |
| FT-SYS_BUILD-14 | Build the web pages and the desktop editor, with version and collaboration hosts set at build time | Fully implemented | KEEP | The version is read from package.json and heavy libraries get their own chunks. | vite.config.ts:14, vite.desktop.config.ts:1, package.json |
| FT-SYS_BUILD-15 | Type-check the app source | Partially implemented | IMPROVE | It runs, but strict mode is not on, so null and undefined mistakes are not caught. | tsconfig.json:1, tsconfig.build.json:1 |
| FT-SYS_BUILD-16 | Prepare the whisper library after install | Fully implemented | KEEP | Wired to postinstall and build. | scripts/prepare-whisper-lib.cjs:1 |
| FT-SYS_BUILD-17 | Sign and notarize a Mac build and set the GitHub release secrets | Unable to verify | INVESTIGATE | Needs a Mac and Apple accounts; the secrets script defaults to another developer's repository and team ID. | scripts/notarize.js:1, scripts/notarize-dmg.sh:1, scripts/set-github-release-secrets.sh:4 |
| FT-SYS_BUILD-18 | Generate cloud database types | Broken | IMPROVE | npx cannot be started this way on Windows. | scripts/generate-supabase-types.mjs:11, package.json:45 |
| FT-SYS_BUILD-19 | Build and package the app from the written steps | Partially implemented | IMPROVE | The build guide is stale; the package scripts are the real steps. | docs/BUILD_GUIDE.md:112, package.json:44 |
| FT-SYS_BUILD-20 | Automatic checks on a pull request | Unable to verify | KEEP | Read only; no run was seen. | .github/workflows/pr-checks.yml |
| FT-SYS_BUILD-21 | Automatic installers on a version tag | Unable to verify | INVESTIGATE | Documented as switched off and likely to fail on fonts if switched on. | .github/workflows/desktop-release.yml:31, RELEASE_PROCESS.md |

## How data moves

- HTML loads one TypeScript entry each.
- .env.local is read by Vite at build time and VITE_ values go into the bundle; the Supabase and Hocuspocus addresses are also added to the editor page's security policy. Build output goes to dist and dist-electron, which the installer packs.
- Source files go through tsc, Vite and esbuild into dist and dist-electron, then electron-builder packs those plus the fonts.
- package.json and .env values go into Vite; output goes to dist; notarize scripts send the built files to Apple.
- Source goes through npm scripts to dist/ and the packaged app; workflows upload installers as artifacts.

## Works well, keep

- The desktop build takes only studio.html
- The desktop build leaves out website, portal and embed pages.
- The lock file matches package.json.
- Source maps are off in production builds.
- A secret-key guard before release.
- A test keeps website pages out of the desktop build.
- One version source for the app
- The page security policy gets only the two collaboration hosts, and only for the editor page
- A secret check stops builds that would ship keys
- RELEASE_PROCESS is detailed and honest about what is switched off

## Missing

- A release check that stops when a secret VITE_ variable is set.
- A test that opens the packaged file list and checks every runtime path exists.
- A check that the release secrets script targets the owner's own repository
- One short release checklist for Windows

## Improvements, best first

- Remove the old AI Studio import maps (aistudiocdn.com) and the CDN Tailwind script from embed.html if the bundled build does not need them
- Stop inlining the whole environment object.
- Remove or rewrite the pre-push hook.
- Add the Python scripts to the package.
- Point check-icons.mjs at src: it reads the old root components folder.
- Fix gen:types so it cannot empty the type file
- Remove the other developer's repository and Apple team defaults
- Turn on strict type checking step by step
- Retire or rewrite BUILD_GUIDE
- Align CONTRIBUTING and the PR template with pr-checks.yml
- Add fonts to the release check job

## Tests

- appVersion.test.ts covers version and changelog agreement by name. No test was seen for what the bundle contains.
- desktop-build, bundled-fonts, check-release-env, check-doc-links and csp-hosts tests exist; none checks that helper scripts are packaged.
- No tests of these configs were seen in this file list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0401 | P2 | Every VITE_ value in .env.local, keys included, is built into the app | one reader only | src/config/env.ts:10 |
| F-0621 | P3 | Release workflow runs the tests without the fonts the pull request workflow needs | one reader only | .github/workflows/desktop-release.yml:31 |
| F-0622 | P3 | Contributor checklists leave out the checks that actually block a pull request | one reader only | CONTRIBUTING.md:28 |
| F-0623 | P3 | Build guide shows old build commands and the wrong start page | one reader only | docs/BUILD_GUIDE.md:112 |
| F-0624 | P3 | npm run gen:types empties src/types/supabase.ts on Windows | one reader only | package.json:45 |
| F-0718 | P4 | The included git pre-push hook would block every push | one reader only | .githooks/pre-push:2 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
