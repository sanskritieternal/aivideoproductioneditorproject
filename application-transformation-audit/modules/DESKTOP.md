# DESKTOP — Privileged runtime, workers and bridge
<!-- Partially implemented | REFACTOR | P1 | Desktop services | Every privileged command has a scoped handler, typed input, bounded lifetime and a recoverable error in the invoking page -->

**Partially implemented · REFACTOR · P1** · Desktop services

## Workflow and ownership

electron/main.js:26 installs sender checks, :162 isolates the renderer, :361 loads packaged studio.html. electron/preload.js:50 mediates folder data, :255 OFX. Media health, history and proxies run at electron/main.js:495, :519 and :831. Renderer recovery and quit coordination appear at :179 and :209.

## Limits and operational exposure

The main process fronts file operations, network, native children and credentials. A long operation or a stale completion can affect unrelated work. Dynamic handlers prevent concluding that a string mismatch is a defect. Renderer success requires an actual completion and a durable result.

## Design and transition

Keep context isolation and dedicated workers. Extract versioned bridge groups with request ID, project scope, validated payload and cancellation signal. Preserve channel names through adapters. Drive diagnostics and agent-visible command discovery from this contract, with allowlists and redaction before logging.

## Verification

Pair every literal invoke with a handler or an explicit runtime registration. Exercise rejected senders with existing fixture guards, worker crash, cancel, app quit and malformed results on a temporary profile. **Pass when** Every privileged command has a scoped handler, typed input, bounded lifetime and a recoverable error in the invoking page.
