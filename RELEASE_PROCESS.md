# Release process and changelog

This checkout contains application source. The current version is whatever
`package.json` says; the top versioned section of [CHANGELOG.md](CHANGELOG.md)
matches it. Every build you keep (install, share or release) gets its own number, a changelog
section and a matching `vX.Y.Z` tag, so the version the app reports identifies the build. A test
build that nobody keeps reuses the current number and gets no tag. Those tags are
kept local unless a release is meant: pushing a `v*` tag triggers the Desktop
Release workflow.

Keep [CHANGELOG.md](CHANGELOG.md) as the user-facing record of **verified,
shipped** changes. Keep proposals in [future-improve/README.md](future-improve/README.md)
and detailed live UI before/after evidence under the
[UI improvement plan](docs/live-studio-ui-improvement-plan.md).

## Version numbers

The old series is 3.2.0 to 3.2.299, one number per build. From **4.0.0** on:

- A minor series holds 100 builds: `4.0.0` to `4.0.99`, then `4.1.0`.
- A major series holds 10 minor series (0 to 9): `4.9.99` is followed by `5.0.0`.
- Every number has a section in [CHANGELOG.md](CHANGELOG.md), in order, with no gap and no repeat. A number that was
  skipped or whose notes were folded into a neighbour still gets a section with one line that says so.
- `src/config/appVersion.test.ts` fails when a number is missing, repeated or out of order, so a gap shows up at once.
- Take the next number only after checking `origin/main` and the other sessions' branches, so two sessions do not use the same one.

## Looks from the Library become built in

Before the version bump of a build made on the computer where the app is used, run:

```
npm run bake-looks
```

It reads the Library of looks the user added in the app (World → Look → "Add to my
Library"), which the app keeps in `look-library.json` in its data folder, and adds
each look that is not built in yet: the thumbnail goes to `src/assets/styles/user/`,
the entry to `src/data/userStylePresets.json`, and
`src/data/userStylePresets.generated.ts` is regenerated. Commit those changes with
the build. Looks are matched by name, so a second run adds nothing, and with no
library file the script does nothing. `--dry-run` shows what it would add.

## Before a release

1. Verify the release contents and checks. The desktop workflow runs `npm test`,
   icon and public-release checks, an npm audit, and platform builds; inspect its
   current configuration before tagging. The audit step is `npm audit --audit-level=low`;
   the `overrides` in `package.json` (glob, minimatch, tar) keep the electron-builder
   build tools clear of advisories, so when the audit fails after an update, first check
   whether an override can be raised before relaxing the level (never `npm audit fix
   --force`). Run relevant live Electron/provider
   checks for changed workflows.
   Also run a clean-install smoke test: install the packaged build on a profile with no saved settings, open it, and confirm it starts, the pages load and the model lists open (APP-567).
2. Move verified entries from `CHANGELOG.md` **Unreleased** into a section named
   `## [X.Y.Z] - YYYY-MM-DD`. Keep the package version and tag aligned. Do not
   invent historical entries or claim an unverified provider output.
3. Use that versioned section as the basis for GitHub Release notes. Inspect the
   actual release assets and notes after the workflow completes.

**Workflow status in this repository (checked 2026-11-18).** Both workflows
(Repository Guard and Desktop Release) are switched off on GitHub. Every run since
the first push on 2026-11-06 ended in `startup_failure` before any job started,
with no workflow name attached, including for Repository Guard, whose file is
valid. That points at the account or repository (Actions billing or a
restriction), not at the workflow files. Re-enable them with
`gh workflow enable "Repository Guard"` and `gh workflow enable "Desktop Release"`
once the cause is resolved under GitHub → Settings → Billing / Actions.

The current `.github/workflows/desktop-release.yml` runs on `v*` tags and builds
macOS and Windows installers from the tagged checkout. Its publish step currently
uses generic release-note text, so a maintainer must supply the versioned
changelog text to the GitHub Release separately unless the workflow is updated.
The workflow's macOS signing and notarization require the configured secrets.

## Publish the Guide

The Guide page in the editor shows the documents built into each version. To let installed editors offer
a newer Guide without a new build, publish the bundle after the release is tagged:

1. `npm run guide:bundle` writes `guide-bundle/guide-bundle.json` (the documents that carry the
   `<!-- guide: ... -->` marker plus the release notes; internal documents are never included).
2. Upload that one file to the public site at the address set in `src/config/guideSource.ts`
   (`GUIDE_BUNDLE_URL`). While that constant is empty the editor makes no request and the check is off.
3. The editor fetches it when the Guide opens, refuses a file whose hash does not match, and only offers it
   when its words differ and its version is not older than the installed one. The built-in Guide stays the
   fallback when the site cannot be reached.

## Public download mirror limitation

An earlier version of this document described a **download-only public mirror**
and `npm run release:public -- --version X.Y.Z`. That command is **not present in
this checkout's `package.json`**, and this checkout contains source. Do not assume
that tagging this source checkout creates a source-free public archive: GitHub's
automatic source downloads contain the tagged repository. Reconcile the intended
public/private repository and release-script setup before using a public tag for
that purpose.
