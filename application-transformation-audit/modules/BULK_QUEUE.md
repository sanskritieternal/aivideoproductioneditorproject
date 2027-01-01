# BULK_QUEUE — Batch Generation, Recovery & Ordered Assembly
<!-- Fully implemented | IMPROVE | P1 | Job Queue System | F-049 (plus P0 migration/switch integrity risks) -->

## 1. Current purpose
Virtualized batch prompt runner supporting line, CSV, and JSON imports, per-row route/aspect/duration overrides, concurrency (up to 6), retries (up to 3), per-row Hold/Stop, spend gating, crash recovery, and ordered timeline placement (`src/workspaces/BulkQueueWorkspace.tsx`, `src/services/bulkQueue*.ts`).

## 2. Current implementation status
**Fully implemented** in feature registry (`F-049` P1, IMPROVE), with **P0 data-integrity defects** in queue migration/project switching (`bulkQueue.ts:332,374`, `bulkQueueRunner.ts:191`) plus confirmed missing `wordRulesGate`, 4 false-ready preflights, hardcoded `1000` vs `5000` cap message, and a non-null `!` retry crash risk.

## 3. Exact source files inspected
- `src/workspaces/BulkQueueWorkspace.tsx` (368 lines; cap msg L83, preflight L99–107, non-null `getBulkRoute(id)!` L109, table L300–368)
- `src/services/bulkQueue.ts` (423 lines; `MAX_ROWS_UNBOUND`/`MAX_ROWS` L54–55, migration & persistence L325–395)
- `src/services/bulkQueueRunner.ts` (233 lines; hold/stop L55–84, spend/retry/run loop L140–233, non-null `!` L168, L215)
- `src/services/bulkQueueRoutes.ts` (173 lines; `customVideo` L39–58, `geminiOmni` L60–71, `catalogRoutes` L73–85, `veoStudioImage` L87–101, `nanoBanana` L103–115, `imagen` L117–128, `endpointRoute` L132–145)
- `src/App.tsx:8349,10527` (project switch & media updater)
- `docs/application-transformation-audit/QUEUE-PROBE.md` (prior synthetic probe reference)
- `docs/application-transformation-audit/feature-registry.json:1093-1113`

## 4. User workflows
- Paste prompts or import `.txt`/CSV/JSON (up to 5 MB, `BulkQueueWorkspace.tsx:89`), normalize routes (`bulkQueueRoutes.ts`), tweak per-row kind/model/aspect/seconds.
- Review preflight cost estimate (`listedBatchCost`, `L112`), confirm modal (`L114-118`), run with Pause/Resume/Stop or per-row Hold/Release/Stop (`L340-348`).
- Inspect virtualized rows (`visibleRowWindow`, `L56`), retry failed/done rows (`L335-338`), open in Media (`L129-135`), or auto-place onto timeline in row order (`bulkQueueRunner.ts:211-218`).

## 5. Architecture & state flow
External store `bulkQueue.ts` persists to project file `BULK_QUEUE_FILE` when bound (`L328-341`), or `localStorage` when unbound (`L341`). `BulkQueueWorkspace.tsx` subscribes via `useSyncExternalStore` (`L47-51`). `runBulkQueue` (`bulkQueueRunner.ts:140`) gates spend (`L148,L164`), executes `withProviderRetry` + `withUsageTag` (`L161-188`), attaches media (`L191`), patches row status (`L193`), and appends ordered clips (`L211-218`).

## 6. Integrations & dependencies
- Routes: `custom-video`, `gemini-omni`, `FAL_VIDEO_CATALOG` text models (`fal:*`), `veo-studio-image`, `nano-banana-2`, `imagen-4`, and custom `ep-*` endpoints (`bulkQueueRoutes.ts:39-145`).
- Shared services: `spendGuard` (`bulkQueueRunner.ts:9,148,164`), `withProviderRetry`, `withUsageTag`, `shotRunControl` (`beginShotRun`/`ShotStoppedError`), `cueTimeline.appendClipsInOrder` (`L212`).

## 7. Prompt, model, and provider behavior
- Prompts are passed verbatim into `row.prompt` without `wordRulesGate`, `structurePromptForModel`, or `adaptPromptForModel`.
- `normalizeImportedRoutes` maps imported specs; unknown routes show `<option value={row.route}>Unknown: ...</option>` (`BulkQueueWorkspace.tsx:308`).
- Retries re-run `checkSpend` and `recordSpend` (`bulkQueueRunner.ts:164-167`), accurately counting paid retry attempts.

## 8. Assets, storage, and persistence
- Project-bound cap is `MAX_ROWS = 5000`; unbound cap is `MAX_ROWS_UNBOUND = 1000` (`bulkQueue.ts:54-55`).
- **Destructive migration catch**: `writeToProject` (`bulkQueue.ts:332-336`) swallows write errors and resolves; `bindBulkQueueToProject` (`L372-375`) awaits it and then unconditionally deletes the legacy `localStorage` copy (`removeItem`), losing queued rows if the first write fails! (Confirmed by synthetic probe in `QUEUE-PROBE.md`.)
- Whole queue is re-serialized on every debounced write (250 ms, `L338-347`).

## 9. AI/agent, safety, and billing controls
- `spendGuard` *is* enforced before every initial submission (`bulkQueueRunner.ts:148`) and retry (`L164`).
- **Missing `wordRulesGate`**: neither `BulkQueueWorkspace.tsx` nor `bulkQueueRunner.ts` imports or invokes `wordRulesGate`/`gatePrompt`, allowing restricted words straight through batch generation (including unattended/agent runs).
- `confirmAction` shows rough `listedBatchCost` (`BulkQueueWorkspace.tsx:112-117`) before launching.

## 10. Strengths & working capabilities
- Virtualized table windowing (`visibleRowWindow`, `BulkQueueWorkspace.tsx:56`) handles thousands of rows smoothly.
- Per-row Hold/Release/Stop with `AbortSignal.any` (`bulkQueueRunner.ts:183`) cleanly stops retries on a single row without aborting peers.
- Spend limit re-checked on retries (`L164`); usage tags preserve `jobId`, `attempt`, `sceneNumber`, and `shot` (`L177`).
- Interrupted `running` rows are flagged for explicit user review (`INTERRUPTED_MESSAGE`, `bulkQueue.ts:283`).

## 11. Confirmed defects & bugs
1. **Missing `wordRulesGate`** — zero word-rule preflight or per-row gate in `BulkQueueWorkspace.tsx` and `bulkQueueRunner.ts` (`F-049`).
2. **4 false-ready preflights** — `bulkQueueRoutes.ts` returns `unavailableReason: () => null` unconditionally for:
   - `geminiOmni` (`L64`),
   - `nanoBanana` (`L110`),
   - `imagen` (`L121`),
   - `endpointRoute` (`L138`) — none check whether a Gemini key or endpoint credential is actually configured.
3. **Hardcoded `1000` cap message** — `BulkQueueWorkspace.tsx:83` notifies `(the queue holds at most 1000)` even when bound to a project where `MAX_ROWS = 5000` (`bulkQueue.ts:55`).
4. **Non-null `!` crash risk on retry** — `bulkQueueRunner.ts:168`: `getBulkQueue().rows.find((entry) => entry.id === row.id)!.attempts + 1` throws `TypeError` if the row was deleted or project rebound mid-retry. (Also non-null `!` at `BulkQueueWorkspace.tsx:109` and `bulkQueueRunner.ts:215`.)
5. **Migration data loss on failed first write** — `writeToProject` (`bulkQueue.ts:332-336`) resolves after logging a warning, and `bindBulkQueueToProject` (`L374-375`) deletes `BULK_QUEUE_STORAGE_KEY` anyway.
6. **Cross-project late-completion race** — `stopBulkQueue` only prevents new starts (`bulkQueueRunner.ts:79-84`); an in-flight call finishing after project switch (`App.tsx:8349`) still executes `hooks.addMedia(named)` (`bulkQueueRunner.ts:191`) against the active project updater (`App.tsx:10527`).

## 12. Hidden risks & edge cases
- Rapid A→B→A project switches have no binding generation token in `bindBulkQueueToProject` (`bulkQueue.ts:360-380`), so a slow read of project A can overwrite B's state in memory.
- `importFile` reads up to 5 MB into memory via `file.text()` (`BulkQueueWorkspace.tsx:89-90`).
- `fal:*` route readiness (`bulkQueueRoutes.ts:77`) accepts `higgsfield_api_key` even for models that may require `fal_api_key`.
- `timeline` placement runs only after the entire batch finishes (`bulkQueueRunner.ts:211-218`), with no idempotency key preventing duplicate placement on partial reruns.

## 13. Gaps & missing capabilities
- Unattended `wordRules` batch preflight showing flagged rows before launch.
- Accurate API-key/endpoint readiness checks for the 4 unconditional routes plus broader image/video provider coverage (beyond Google/FAL/VEO/custom).
- Binding-generation guard and write+read-back migration confirmation.
- Independent "Unsaved queue — Retry save" indicator separate from "Retry generation".

## 14. Duplication & overlap
- Separate route adapter layer (`bulkQueueRoutes.ts`) duplicates `IMAGE_GEN`, `VIDEO_GEN`, and `NODES` dispatch logic (`CON-08`).
- Overlaps autonomous queue conceptually, but batch row execution should stay distinct from project-level orchestration and graph execution (`NODES`) while sharing job/attempt records.

## 15. Refactoring & architecture issues
- `bulkQueue.ts` combines pure import parsing, queue state, storage I/O, and project migration in one module; separate persistence adapter so write failures propagate explicitly as `Promise.reject` or `{ ok: false }`.
- Pass immutable `{ projectFolder, bindingGen }` into every run attempt so callbacks drop or route stale results safely.

## 16. Performance & memory considerations
- Full-queue `JSON.stringify` every 250 ms (`bulkQueue.ts:338-347`) can stall UI at 5,000 rows; switch to dirty-row delta writes once profiled.
- Table virtualization (`visibleRowWindow`) keeps DOM small, though `mediaById` memo (`BulkQueueWorkspace.tsx:70`) depends on `rows`, rebuilding on every status patch!

## 17. Security, privacy & consent review
- Missing `wordRulesGate` allows restricted/policy-blocked batch prompts to reach external providers unchecked.
- No destination/consent review when rows reference external URLs or paid proxy keys.

## 18. UX & workflow friction
- Confusing "(at most 1000)" toast when a bound project actually allows 5,000 rows (`L83`).
- Runs start with false-green preflight for Gemini/endpoint rows and fail one-by-one after confirmation.
- No grouping of failed rows by error cause for selective resubmission.

## 19. Feature classification & consolidation mapping
- `F-049` (`BULK_QUEUE` runner): Fully implemented → **IMPROVE** (P1) → Job Queue System (with P0 migration & isolation fixes per `QUEUE-PROBE.md` and `CON-08`).

## 20. Proposed target state
- Every run carries immutable `{ projectFolder, bindingGen }`; stale reads rejected, late media routed to originating project or recoverable inbox.
- Migration writes, reads back, verifies row count, and only then removes legacy `localStorage`.
- Unattended `wordRules` batch preflight + accurate route readiness + dynamic `MAX_ROWS`/`MAX_ROWS_UNBOUND` copy + safe optional lookups on retry.
- Idempotent timeline placement keyed by `(rowId, attempt)`.

## 21. Migration & backward compatibility
- Preserve `.txt`/CSV/JSON import formats, output file naming (`bulkFileName`), existing row IDs, and `stopBulkQueue` semantics.
- Keep `BULK_QUEUE_STORAGE_KEY` intact until verified project-file write+read-back succeeds.

## 22. Dependencies & sequencing
1. **P0**: Fix `writeToProject` error propagation + read-back migration guard + `bindingGen` isolation (`bulkQueue.ts`, `bulkQueueRunner.ts`).
2. **P1**: Fix retry `!` crash (`L168`), dynamic `1000`/`5000` cap label (`L83`), 4 false-ready preflights (`bulkQueueRoutes.ts`), and wire `wordRulesGate` batch preflight.
3. **P2**: Dirty-row incremental writes, fix `mediaById` memo dependency, expand provider routes via `CON-08`, group failures.

## 23. Verification & test strategy
- Extend `src/services/bulkQueue.test.ts` and `src/services/bulkQueueRowControl.test.ts` with: failed first migration + restart (legacy retained), A→B→A out-of-order reads, late completion after project switch, row deleted mid-retry (no `!` crash), `wordRules` flagged batch preflight, and Gemini/endpoint missing-key preflight checks.
- Assert dynamic cap toast reports `5000` when bound and `1000` when unbound.

## 24. Acceptance criteria
- Failed migration leaves legacy queue intact (100% row recovery after restart).
- Zero media items or timeline clips ever attach to a foreign project after switching.
- Zero rows hit providers when `wordRules` rejects or key readiness fails.
- Mid-retry row deletion never throws `TypeError`.

## 25. Open questions & unverified live behavior
- Whether `higgsfield_api_key` is valid for every `FAL_VIDEO_CATALOG` route (`bulkQueueRoutes.ts:77`) needs catalog audit / live verification.
- Exact UI latency of whole-queue writes at 5,000 rows on slow disks has not been benchmarked.

## 26. Implementation priority
**P0** for migration data-loss and cross-project late-completion isolation (`QUEUE-PROBE.md`), **P1** for `wordRulesGate`, 4 false-ready preflights, `1000`/`5000` cap copy, and retry `!` crash (`F-049`).
