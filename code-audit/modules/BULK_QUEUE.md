# Bulk Queue

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## Q01 · Make queue migration durable and isolate late work · P0

**Module gate** — A rejected migration leaves a recoverable source. A stale load or completion cannot change a different project

Propagate write failure independently of write-tail recovery. Verify read-back before clearing the old value. Use a monotonic binding generation on load and completion. Persist the originating job before notification. Quarantine late outputs under their source, never in the current bin.

**Risk** — A replay could submit a paid task twice. Reconcile unknown remote state before resubmission.

**Test** — Turn the three cases in QUEUE-PROBE.md into tests, including a successful control, rejected write, delayed completion and reversed reads. Restart between each state change.
