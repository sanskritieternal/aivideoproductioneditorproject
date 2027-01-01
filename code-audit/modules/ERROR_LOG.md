# Error Log

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## J02 · Verify job outcomes across UI and agents · P1

**Module gate** — Uses shared redactor; tightens sameFailure dedupe (retains longer diagnostic text); adds export-to-file & read-only MCP error_log tool

Normalize started, submitted, detached, cancelled, failed, reviewed and committed. Correlate attempt with project, expected revision and billable operation. Verify a readable output, explicit no-op or failure before the next agent step. Distinguish addressable from listed tools.

**Risk** — A closed UI cannot imply remote cancellation. Show unknown state until reconciliation.

**Test** — Replay delayed, duplicated and reordered events from two projects. Restart after submit. Assert one candidate, consistent progress and no repeat spending. Compare catalog and dispatch coverage.
