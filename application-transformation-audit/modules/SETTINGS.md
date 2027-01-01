# SETTINGS — Connections, preferences and credential lifecycle
<!-- Partially implemented | REFACTOR | P1 | Configuration and credential service | Saving a credential reports durable, session-only or failed state and leaves unrelated preferences intact after restart. -->

## Existing path

The settings component combines providers, local runtimes, 3D libraries, agent connections, cloud, publishing, trends, shortcuts, startup and autosave (`src/components/ApiKeyModal.tsx:560`). The app supplies callbacks and initial section at `src/App.tsx:8879`. Saving validates the main custom video connection, updates provider cards, model defaults, transcription, cloud clients and then calls the parent (`src/components/ApiKeyModal.tsx:256`, `src/components/ApiKeyModal.tsx:272`, `src/components/ApiKeyModal.tsx:314`). Autosave preferences also have a dedicated update callback at line 214. Provider tabs remain mounted across selection as covered by `src/components/apiKeyModalTabs.test.ts:17`.

## Actual storage boundary

At startup, `src/index.tsx:96` installs a storage adapter before App loads. With an available desktop bridge, `src/services/secretStorage.ts:54` migrates recognized secrets, proxies synchronous storage calls and supports managed placeholders. `electron/preload.js:29` invokes main handlers at `electron/main.js:455`, backed by OS encryption at `electron/secret-store.js:46`. Without the bridge or store the wrapper can be unavailable. Later writes update memory and call the bridge asynchronously (`src/services/secretStorage.ts:111`). A rejected write can leave current-session availability without persistence. These are source paths, not a claim about this machine.

## Proposed change and acceptance · P1

Separate configuration, credentials and transient probes. Surface storage mode, dirty state, setting scope and per-section commit outcome in the UI. Await the credential service's durable acknowledgement, offer a deliberate session-only option when unavailable, and retain the prior working configuration after a failed update. Keep the current intercepting adapter for older consumers until migrated. Use Settings and onboarding as clients of one capability-aware profile service. Diagnose unsupported combinations deterministically and let the assistant explain sanitized health results without key access. Load expensive checks on demand while preserving unfinished forms.

Extend `src/services/secretStorage.test.ts:56`, `src/services/secretStorage.test.ts:109` and `src/services/secretStorage.test.ts:126` with rejected writes, interrupted migration, relaunch and partial form changes. Require truthful status, no accidental clearing of another provider, no secret in project or report data and unchanged shortcut, autosave and startup preferences.
