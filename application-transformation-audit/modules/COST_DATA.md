# COST_DATA — Usage Ledger, Pricing, Spend Guard, Schema, Storage & Job Queue

<!-- Module audit | Feature IDs: F-115, F-116, F-117, F-118, F-137 | Priority: P0 -->

## 1. Current purpose
Tracks AI generation spend, computes cost estimates and per-scene rollups, enforces session/project spend limits, versions and persists `project.json` + browser/disk storage mirrors, manages background tasks, and defines the 13-table Supabase SQL schema backing hosted portal/billing features.

## 2. Entry points & file inventory
- Pricing & ledger: `src/utils/usageCost.ts` (201L), `src/utils/generationPricing.ts` (105L), `src/data/defaultCostRates.ts` (229L), `src/services/batchEstimate.ts` (199L), `src/utils/usageTracker.ts` (187L).
- Spend guard: `src/services/spendGuard.ts` (99L).
- Persistence & schema: `src/services/projectSchema.ts` (83L), `src/services/projectService.ts` (1,963L), `src/services/storageGuard.ts` (100L), `electron/store-copy.js` (86L).
- Task queue: `src/services/taskCenter.ts` (323L).
- Hosted SQL schema: `docs/supabase-schema.sql` (35L, 4 tables), `docs/supabase-billing.sql` (349L, 9 tables), `docs/supabase-rls.sql` (95L, RLS policies).

## 3. Current architecture & runtime flow
Provider calls emit entries via `usageTracker.recordUsage()` (`L33-65`); routes wrap calls in `withUsageTag` to attribute `sceneNumber`/`shot`/`jobId`/`attempt`. `usageCost.ts` summarizes totals (`summarizeUsage`, `L39`) and scene breakdowns (`summarizeByScene`, `L129`). `spendGuard.ts` checks session limits pre-dispatch. Projects persist through `projectService.ts` + `projectSchema.ts` (`PROJECT_SCHEMA_VERSION = 2`), while `storageGuard.ts` intercepts `localStorage` quota errors and `electron/store-copy.js` mirrors browser DB records to disk (`APP-1043`). `taskCenter.ts` persists serializable task metadata in `localStorage` (`L61,78`).

## 4. Feature inventory & registry IDs
- `F-115` (IMPROVE, P0): Usage Ledger & Accurate Cost Attribution (`usageCost.ts`, `generationPricing.ts`, `defaultCostRates.ts`, `usageTracker.ts`, `batchEstimate.ts`).
- `F-116` (CENTRALIZE, P1): Unified Persistent Spend Guard & Project Budgets (`spendGuard.ts`).
- `F-117` (REFACTOR, P1): Unified Persistence, Schema v3 & Storage Layer (`projectSchema.ts`, `projectService.ts`, `electron/store-copy.js`, 33+ `localStorage` keys).
- `F-118` (EXPAND, P1): Durable Background Job Queue & Retry Recovery (`taskCenter.ts`, `nodeJobQueue.ts`, `bulkQueueRunner.ts`).
- `F-137` (ADD, P3): Local SQLite Project Index & Asset Metadata DB.

## 5. Key dependencies & callers
Ledger/pricing helpers feed `ProjectHub`, `Series` season budgets (`seasonRun.ts`), `Billing.tsx`, and `ImageGen`/`VideoGen` estimates. `storageGuard.ts` is installed in `src/index.tsx:101` directly after `installSecretStorage` (`L96`). `store-copy.js` registers IPC channels for browser-DB durability.

## 6. Data structures, storage & persistence
Five persistence tiers operate today (`F-117`): (1) `project.json` on disk (`projectService.ts`, schema v2), (2) IndexedDB + `electron/store-copy.js` disk mirror, (3) 33+ `localStorage` keys (`studio_task_center_v2`, `word_rules_v1`, `spendGuard` settings, etc.), (4) OS `safeStorage` (`electron/secret-store.js`), and (5) 13 Supabase SQL tables:
- `docs/supabase-schema.sql`: `teams`, `team_members`, `projects`, `usage_events`.
- `docs/supabase-billing.sql`: `billing_accounts`, `billing_events`, `billing_plans`, `team_billing`, `credit_ledger`, `customer_profiles`, `byok_provider_keys`, `byok_spend_limits`, `byok_spend_ledger`.
- `docs/supabase-rls.sql`: RLS policies on the 4 core tables (verify RLS coverage for the 9 billing tables).

## 7. External integrations & IPC/network surfaces
`electron/store-copy.js` IPC channels read/write disk mirrors (`MAX_CHARS` cap at `L25`). Hosted usage sync posts to `/api/usage/record` (see `HOSTED_PORTAL_API.md`). `taskCenter.ts` executes renderer callbacks directly (no main-process durable worker queue).

## 8. Security, privacy & trust boundaries
- `src/index.tsx:96,101` **double monkey-patches `Storage.prototype.setItem`**: first `installSecretStorage(Storage.prototype, ...)`, then `installStorageGuard(Storage.prototype, ...)`. Ordering bugs or throws inside either wrapper can bypass secret interception or leak quota fallback writes.
- `store-copy.js:15` validates names with regex `NAME.test(name)` — maintain strict path containment.
- `supabase-rls.sql` defines RLS for only the 4 core tables; verify all 9 tables in `supabase-billing.sql` enforce RLS/service-role isolation in production.

## 9. Correctness bugs & broken paths
- **`NO_GENERAL_RATE` omission bug** (`src/utils/usageCost.ts:37,51,132-138`): `summarizeUsage` (`L51`) skips provider fallback when `NO_GENERAL_RATE.has(modelKey)` (e.g., `elevenlabs:music_v2_5:audio`), so music is honestly reported as unpriced. `summarizeByScene` (`L132-138`) **omits `NO_GENERAL_RATE`** — falsely charging ElevenLabs' general speech rate for music and breaking equality with `summarizeUsage().pricedTotal`!
- **Dual rate resolver & margin constants**: `src/utils/generationPricing.ts:3` exports `BILLING_MARGIN_MULTIPLIER = 1.02` and `resolveCostRate()` (`L23-44`), while `src/data/defaultCostRates.ts:5-6` hardcodes `providerCost * 1.02` independently — plus `server/byok/pricing.js` duplicates the table again!
- **Fragile substring price matching** (`src/services/batchEstimate.ts:84-89`): `listedPricePerItem` matches models via bidirectional substring (`name.includes(wanted) || wanted.includes(name)`, `L87`), which can misprice short/shared names (picking the max price across unintended matches).
- **Stale Nov 1 promo note**: `src/data/defaultCostRates.ts:101` labels `machgen-minimax-h3-turbo` `'($0.01/s promo until Nov 1)'` and `server/byok/pricing.js:29` comments `// $0.01/s promo until Nov 1, 2026.` (past current audit date `2026-12-29`). Note: `batchEstimate.ts` pulls those rates/labels rather than containing the Nov 1 string itself.
- **Contested concurrent attribution** (`src/utils/usageTracker.ts:56-62`): untagged entries recorded while `openClaims.size > 1` mark every active claim `contested = true`, dropping `sceneNumber`/`shot` attribution during parallel generation.
- **Spend guard fail-open & ephemeral state** (`src/services/spendGuard.ts:75-79,94`): when `settings.maxCost > 0`, line 77 checks `if (price !== null && session.cost + price * items > settings.maxCost)` — silently **allowing unpriced models (`price === null`)** to bypass the cost cap! Session totals live in memory (lost on reload), and callers pass mixed provider namespaces instead of canonical `provider:model` keys.
- **Missing `KNOWN_PROJECT_KEYS` entries** (`src/services/projectSchema.ts:16-23,53`): `cueTimeline`, `choreography`, and `auteurScript` are actively read/written by `src/services/projectService.ts:15-17,78-80,184-186,219-221,1627-1629,1890-1892` yet omitted from `KNOWN_PROJECT_KEYS`, routing them through untyped `passthrough` instead of formal schema keys. `PROJECT_MIGRATIONS` (`L53`) is still empty.

## 10. Performance, limits & resource management
`AssetLibrary` and `Distribution` parse full recent `project.json` files (potentially 50+ MB with inline data) on mount because no local SQLite metadata/asset index exists (`F-137`). `storageGuard.ts` evicts other projects' picture histories LRU via regex date scan (`newestTime`), avoiding full JSON parse, which helps prevent quota crashes. `taskCenter.ts:61,78` serializes task history into `localStorage` on every state change.

## 11. Error handling, retries & observability
`taskCenter.ts:77,98` strips `cancel`, `retry`, and `open` functions when persisting to `localStorage`, marking active tasks `'interrupted'` on restart with no automatic HTTP abort or durable resume checkpoint (`F-118`). `usageCost.ts:49` correctly tracks `failed`/`cancelled` entries as `pendingAttempts` rather than free/zero.

## 12. Cost, billing & spend-guard implications
This module *is* the cost accuracy foundation. `NO_GENERAL_RATE` omission, substring matching, contested attribution, fail-open unpriced `spendGuard`, in-memory session resets, and mixed namespaces directly distort reported spend and undermine hard budget caps (compounding `SERIES` `F-021` and `api/usage/record.js` `F-101`).

## 13. Duplication, overlap & drift
- Cost math duplicated across `usageCost.ts` (`summarizeUsage` vs `summarizeByScene`), `generationPricing.ts`, `defaultCostRates.ts`, `batchEstimate.ts`, and `server/byok/pricing.js`.
- Three separate job runners (`taskCenter.ts`, `nodeJobQueue.ts`, `bulkQueueRunner.ts`) duplicate status/retry/cancel logic (`F-118`).
- Two `Storage.prototype.setItem` monkey-patches (`src/index.tsx:96,101`).

## 14. Documentation & contract drift
`usageCost.ts:123` doc comment promises `summarizeByScene().pricedTotal` **"Equals the priced total of summarizeUsage for the same entries"** — FALSE whenever an entry hits `NO_GENERAL_RATE` (e.g., `elevenlabs:music_v2_5:audio`)! `defaultCostRates.ts:101` & `server/byok/pricing.js:29` retain expired Nov 1, 2026 promo notes.

## 15. Test coverage & verification gaps
`usageCost.test.ts`? (verify parity test), `defaultCostRates.test.ts`, and `usageTracker.test.ts` exist, yet no test checks `summarizeUsage().pricedTotal === summarizeByScene().pricedTotal` on `NO_GENERAL_RATE` entries, no test covers `spendGuard` unpriced fail-closed behavior or restart persistence, and no schema test asserts every key written by `projectService.ts` appears in `KNOWN_PROJECT_KEYS`!

## 16. CI, build & release coverage
Unit tests run in `pr-checks.yml`. No automated schema-key completeness test, SQL RLS validation test, or pricing-table parity check between `src/data/defaultCostRates.ts` and `server/byok/pricing.js` runs in CI.

## 17. Compatibility & migration risks
Changing `spendGuard` from fail-open to fail-closed on unpriced models when `maxCost > 0` will block custom/unpriced endpoints unless the UI offers a clear "set estimated bound or allow unpriced" prompt. Adding `cueTimeline`/`choreography`/`auteurScript` to `KNOWN_PROJECT_KEYS` is backward-compatible; promoting to schema v3 (`PROJECT_MIGRATIONS`) requires golden migration tests.

## 18. Missing capabilities & industry gaps
Missing persistent daily/project/season spend reservations, single source-of-truth pricing feed synced to hosted API, durable restart-recoverable job queue (`F-118`), inline base64/GLB extraction to `media/`, and local SQLite metadata/search index (`F-137`).

## 19. Recommended target architecture
Extract one pure `costRateResolver` (single `BILLING_MARGIN_MULTIPLIER`, single `NO_GENERAL_RATE` guard, exact `provider:model:kind` lookup) shared by `summarizeUsage`, `summarizeByScene`, `batchEstimate`, and `server/byok/pricing.js`. Pass explicit `UsageTag` to every provider call to eliminate `contested` claims. Persist `spendGuard` reservations to IDB/`store-copy.js` with fail-closed unpriced policy when `maxCost > 0`. Compose `secretStorage` + `storageGuard` in a single `Storage.prototype.setItem` wrapper. Add `cueTimeline`, `choreography`, and `auteurScript` to `KNOWN_PROJECT_KEYS` and promote `taskCenter` + `nodeJobQueue` + `bulkQueueRunner` onto one durable Job Queue (`F-118`).

## 20. Consolidation & decoupling plan
1. Fix `usageCost.ts:132-138` to reuse `summarizeUsage`'s rate lookup helper (`NO_GENERAL_RATE` respected).
2. Remove stale Nov 1 promo text from `defaultCostRates.ts:101` & `server/byok/pricing.js:29`; unify margin constant (`1.02`) and rate resolver.
3. Replace `batchEstimate.ts:87` substring match with canonical `modelCapabilityRegistry` ID lookup.
4. Add `cueTimeline`, `choreography`, `auteurScript` to `projectSchema.ts:16-23`.
5. Compose `installSecretStorage` and `installStorageGuard` into one explicit wrapper (`src/index.tsx:96-101`).
6. Persist `spendGuard` with canonical `provider:model` keys and fail-closed unpriced checks (`F-116`).
7. Plan `F-118` durable Job Queue and `F-137` SQLite index.

## 21. UX / operator / developer experience impact
Scene totals match ledger totals truthfully, parallel shots keep accurate scene/shot cost attribution, budget caps survive app restarts and block surprise unpriced spend, and restarts recover interrupted jobs cleanly.

## 22. AI & agent integration opportunities
Trustworthy, reservation-backed spend tracking and a durable job queue let autonomous Season Runs (`F-021`) and Multi-Agent orchestrators (`F-121`) execute multi-hour batches within hard user-approved budgets.

## 23. Concrete acceptance criteria
- `summarizeByScene().pricedTotal === summarizeUsage().pricedTotal` even for `NO_GENERAL_RATE` entries (`elevenlabs:music_v2_5:audio`).
- Single `BILLING_MARGIN_MULTIPLIER` and single `resolveRate` helper shared across `usageCost.ts`, `generationPricing.ts`, `defaultCostRates.ts`, `batchEstimate.ts`, and `server/byok/pricing.js`; stale Nov 1 note removed.
- `batchEstimate.ts` resolves by canonical ID/alias, not bidirectional substring match.
- All provider calls carry explicit `UsageTag` (eliminating `contested` parallel drops).
- `spendGuard.ts` persists session/project/daily spend, uses canonical `provider:model` keys, and fails closed (or prompts explicit bound) on unpriced models when `maxCost > 0`.
- `projectSchema.ts` `KNOWN_PROJECT_KEYS` includes `cueTimeline`, `choreography`, `auteurScript` (enforced by automated test against `projectService.ts`).
- Single composed `Storage.prototype.setItem` guard replacing double monkey-patch (`src/index.tsx:96,101`).
- Durable IDB/disk-backed Job Queue unifies `taskCenter`, `nodeJobQueue`, and `bulkQueueRunner` (`F-118`).
- All 13 Supabase SQL tables verified for RLS coverage (`supabase-billing.sql` + `supabase-rls.sql`).

## 24. Verification & proof plan
Add tests for: `NO_GENERAL_RATE` parity between `summarizeUsage` and `summarizeByScene`, `batchEstimate` collision names, concurrent `withUsageTag` explicit attribution, `spendGuard` unpriced fail-closed + reload persistence, `projectSchema` vs `projectService` key completeness, single `Storage.prototype.setItem` wrap assertion, and `taskCenter` restart recovery (`F-118`).

## 25. Dependencies, blockers & open owner questions
- Confirm current MachGen `MiniMax-H3-Turbo` pricing post-Nov 1, 2026 (`defaultCostRates.ts:101`, `server/byok/pricing.js:29`).
- Decide whether `spendGuard` unpriced models fail closed immediately or offer an override bound dialog when `maxCost > 0`.
- Coordinate SQLite index (`F-137`) native addon packaging with `BUILD_RELEASE.md` (macOS universal + Windows).

## 26. Implementation priority
**P0** for `usageCost.ts:132-138` `NO_GENERAL_RATE` parity bug, rate/margin unification, `Nov 1` stale pricing note, and `spendGuard` fail-closed + persistence (`F-115`, `F-116`). **P1** for `projectSchema.ts` missing 3 keys, `storageGuard` double-patch fix, explicit `UsageTag`, and durable Job Queue (`F-117`, `F-118`). **P3** for local SQLite index (`F-137`).
