# RELEASE — Build, QA and distribution
<!-- Partially implemented | IMPROVE | P1 | Release engineering | A candidate proves schema recovery, offline launch and media round trip on its promised platform before promotion -->

**Partially implemented · IMPROVE · P1** · Release engineering

## Workflow and ownership

package.json:34 and :44 separate builds from packaging. scripts/build-main.js:16 bundles desktop entry points and workers. tsconfig.build.json:3 covers src and excludes tests. .github/workflows/pr-checks.yml:12 exercises Windows and Linux. .github/workflows/desktop-release.yml:6 handles tags. scripts/run-tests.mjs:20 discovers test suites and partitions long commands.

## Limits and operational exposure

Passing the renderer check leaves independent API, native host, distribution SDK and signed installer contracts to verify. Packaging mutates generated docs and can be slow. Treat release credentials and signing profiles as external to all fixtures. No update delivery was exercised.

## Design and transition

Produce a versioned compatibility receipt binding commit, packaged resources, supported migrations and smoke results. Add isolated package tests for worker availability and previous-version reopen. Keep tag numbering and owner-controlled promotion. Automatically group failures by boundary without publishing diagnostics.

## Verification

Use disposable CI output and a sandboxed test profile. Verify previous fixture, offline boot, restore, export cancellation, missing dependency and downgrade behavior. Keep signing separate. **Pass when** A candidate proves schema recovery, offline launch and media round trip on its promised platform before promotion.
