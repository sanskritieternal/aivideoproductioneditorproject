# CONTINUITY_MEMORY — Creative DNA, Embeddings, Vision Review, Shot Identity & Agent Tools

<!-- Module audit | Feature IDs: F-113, F-114 | Cross-ref: F-016, F-121, F-126, F-132 | Priority: P1 -->

## 1. Current purpose
Maintains cross-shot visual/narrative consistency and project intelligence: Creative DNA director profiles, multimodal Gemini embeddings/memory, automated vision continuity review, shot context reference attachment, stable shot IDs & staleness hashing, character turnaround/voice contracts, and the 63-tool `projectAgentTools` surface consumed by internal agents and MCP.

## 2. Entry points & file inventory
- `src/services/creativeDnaService.ts` (315L) — presets, persona mapping, profile normalization & summarization.
- `src/services/geminiEmbeddingService.ts` (1,278L) — multimodal embedding generation, storage & similarity lookups.
- `src/services/visionReviewProviders.ts` (199L) — HTTP POST helper + retry loop for vision review providers (Anthropic, etc.).
- `src/utils/shotContextComposer.ts` (77L) — converts concept `ReferenceItem` records into `ShotContextReference` entries.
- `src/services/shotIdentity.ts` (169L) — immutable `shotId`, `imageInputsHash`, `videoInputsHash`, `shotStaleness`.
- `src/services/characterSheetPrompts.ts` (156L) — turnaround views, expression/pose catalogs & prompt builders.
- `src/services/characterVoice.ts` (284L) — 9 voice engines, consent checks (`own`/`agreed`/`synthetic`/`not-agreed`), clone/design lock profiles.
- `src/services/projectAgentTools.ts` (2,788L) — **63 named tool handlers** bridging MCP and internal agents to project state.

## 3. Current architecture & runtime flow
`creativeDnaService.ts` resolves director mode presets into story profiles. `geminiEmbeddingService.ts` computes/stores multimodal embeddings and records usage (`L12,525`), while `visionReviewProviders.ts` posts review images to external vision models (`postWithRetry`, `L157`). `shotContextComposer.ts:37-77` attaches concept references to shots; `shotIdentity.ts:41-140` tracks staleness baselines. `projectAgentTools.ts` dispatches 63 mutations/reads invoked from `electron/studio-mcp-server.js` via `studioTools:call`.

## 4. Feature inventory & registry IDs
- `F-113` (IMPROVE, P1): Continuity Engine & Multimodal Embedding Memory (`geminiEmbeddingService.ts`, `visionReview*.ts`, `shotIdentity.ts`, `shotContextComposer.ts`).
- `F-114` (REFACTOR, P1): Project Agent Tools Surface (63 tools, `projectAgentTools.ts`).
- Cross-ref: `F-016` (Creative DNA / Director phase), `F-126` (Pre-delivery & continuity QC gate), `F-132` (Local-first full-text & semantic search).

## 5. Key dependencies & callers
Consumed by `ProjectHubWorkspace` (`DirectorPhase`, `ConceptPhase`, `StoryboardPhase`, `FilmingPhase`), `Series` continuity locks, `AIAssistant`, and `studio-mcp-server.js`. `shotIdentity.ts` depends on `src/utils/hashText.ts`. `geminiEmbeddingService.ts` depends on `src/utils/usageTracker.ts`.

## 6. Data structures, storage & persistence
- `ShotTracking` (`shotIdentity.ts:20-21`): `{ image?: { hash, media }, video?: { hash, media, image? } }` stored per shot in `project.json`.
- `CharacterVoiceProfile` (`characterVoice.ts:66-80`): engine, voice, rate/pitch/volume, clone/design info, and `VoiceConsent` (`basis`, `person?`, `at`).
- `geminiEmbeddingService.ts`: persists embedding vectors in project/indexed storage (1,278L monolith mixing API client, vector math, caching, and serialization).
- `projectAgentTools.ts`: mutates live React/project state in renderer memory (persisted via project save pipeline).

## 7. External integrations & IPC/network surfaces
- `geminiEmbeddingService.ts`: invokes Gemini embedding API via SDK client (0 direct `fetch(`, 0 `providerFetch`).
- `visionReviewProviders.ts`: injects `VisionTransport` calling external HTTPS vision APIs (e.g., Anthropic, `L146`).
- `projectAgentTools.ts`: exposed over `studioTools:call` IPC to local MCP clients and Studio agents.

## 8. Security, privacy & trust boundaries
- `visionReviewProviders.ts:151` maintains a private `redact(text, apiKey)` stripping only exact `apiKey` (`.slice(0, 300)`) — missing unified `redactSecrets` (`F-100`).
- `characterVoice.ts:30-45` enforces explicit consent basis before locking voices — strong privacy pattern that must be preserved across cloning endpoints.
- `projectAgentTools.ts` exposes 63 tools including project updates/imports (`project_import_package`, `project_update_story`, etc.) with **zero `spendGuard`, `withUsageTag`, or `AbortSignal` references** found inside the 2,788L file!

## 9. Correctness bugs & broken paths
- **Embedding service lacks resilience**: `src/services/geminiEmbeddingService.ts` (1,278L) contains **0 `providerFetch`**, **0 `AbortSignal`/`abort`**, and **0 `retry`** logic — leaving large indexing batches un-cancellable and brittle on transient 429/5xx failures.
- **Vision review blind 429 retry & missing usage/timeout**: `src/services/visionReviewProviders.ts:182-183` retries HTTP `429` and `>=500` blindly with **0 `Retry-After` parsing**, **0 `recordUsage` calls**, and no `AbortSignal`/timeout wiring inside `postWithRetry` (only 1 `timeout|Timeout|AbortSignal` keyword match in the entire file) — risking hung UI reviews and unrecorded API spend.
- **Shot context dedupe ignores `referenceId`**: `src/utils/shotContextComposer.ts:65-71` deduplicates only by `entry.id === nextContext.id` OR `(name.toLowerCase() && tag)`, NOT by an explicit `referenceId` link. Renaming a concept character breaks dedupe and creates duplicate context attachments; two distinct references with the same name collide.
- **Shot staleness hash omissions**: `src/services/shotIdentity.ts:24-27` (`IMAGE_INPUTS`) excludes `visualStyle`, `aspectRatio`, `imageSize`, `worldLook`, and (per `L14` comment) edits to a reference's own image/description! Changing style/ratio/world look or updating a character sheet does NOT mark existing shots out of date.
- **Data-address hashing trade-off**: `shotIdentity.ts:78` samples oversized `data:` URLs for speed (`~50 ms/picture`), trading strict byte identity for performance.

## 10. Performance, limits & resource management
Two major monoliths sit here: `projectAgentTools.ts` (2,788L, 63 tools) and `geminiEmbeddingService.ts` (1,278L). Lack of `AbortSignal` in `geminiEmbeddingService.ts` means closing a project or clicking cancel cannot terminate in-flight embedding batches.

## 11. Error handling, retries & observability
`visionReviewProviders.ts:175,181` wraps error strings with ad-hoc `redact()`, omits `Retry-After` backoff, and records zero usage entries on success or failure. `geminiEmbeddingService.ts` has 2 `recordUsage` calls (`L525`, etc.) but zero structured retry classification via `providerFailure.ts`.

## 12. Cost, billing & spend-guard implications
Vision reviews bypass `recordUsage` entirely, making continuity review spend invisible in the usage ledger. `projectAgentTools.ts` has zero `spendGuard` or `withUsageTag` wrappers inside the file, relying entirely on callers to attribute and cap MCP/agent tool calls.

## 13. Duplication, overlap & drift
`visionReviewProviders.ts:151` duplicates secret redaction (`F-100`) and retry looping (`F-106`) instead of calling `providerFetch` + `providerFailure`. `characterSheetPrompts.ts` adds yet another prompt-building island outside `promptCompiler.ts` (`F-110`). `shotIdentity.ts` relies on reference names rather than the proposed centralized UUID Asset & Reference Graph (`F-120`).

## 14. Documentation & contract drift
`shotIdentity.ts:14` honestly documents that editing a reference image/description does not invalidate shots ("id links come later"), yet users expect style/aspect/worldLook/character updates to flag stale frames consistently.

## 15. Test coverage & verification gaps
`shotContextComposer.test.ts` exists, but tests should cover reference renaming, duplicate names, and `referenceId` dedupe. `projectAgentTools.ts` (63 tools) needs modular contract tests per domain ensuring MCP schema compatibility, `spendGuard`, `AbortSignal`, and `withUsageTag`. `visionReviewProviders.ts` needs tests for `Retry-After`, timeout abort, and `recordUsage`.

## 16. CI, build & release coverage
Unit tests execute in `pr-checks.yml`. No automated live embedding or vision-review smoke test runs in CI (`F-136`).

## 17. Compatibility & migration risks
Adding `visualStyle`, `aspectRatio`, `imageSize`, and `worldLook` to `IMAGE_INPUTS` in `shotIdentity.ts:24-27` changes `imageInputsHash()` and `videoInputsHash()` for ALL existing projects — causing every shot in opened legacy projects to appear "out of date" unless handled via a versioned hash format (`v2:`) or baseline grace migration!

## 18. Missing capabilities & industry gaps
Missing provider-agnostic embedding adapter (currently Gemini-only, `geminiEmbeddingService.ts`), centralized UUID Asset & Reference Graph (`F-120`), unified pre-delivery continuity QC gate (`F-126`), local-first semantic + full-text search index (`F-132`), and modular multi-agent orchestration (`F-121`).

## 19. Recommended target architecture
Split `geminiEmbeddingService.ts` into a provider-agnostic `EmbeddingAdapter` (using `providerFetch`, `providerFailure`, `AbortSignal`, `recordUsage`) + vector index store (`F-132`). Route `visionReviewProviders.ts` through the unified provider gateway (`F-106`). Add `referenceId` foreign keys from `F-120` into `shotContextComposer.ts` and `shotIdentity.ts` (`v2` staleness hash). Split `projectAgentTools.ts` into domain modules (`story`, `world`, `shots`, `assets`, `reels`, `sceneWall`, `export`) wrapped by a middleware applying `spendGuard`, `AbortSignal`, and `withUsageTag`.

## 20. Consolidation & decoupling plan
1. Wire `visionReviewProviders.ts` to `providerFetch` + `Retry-After` + timeout + `recordUsage` + unified `redactSecrets`.
2. Add `AbortSignal`, batch cancellation, and `providerFailure` retry around `geminiEmbeddingService.ts`.
3. Add `referenceId` to `ShotContextReference` in `shotContextComposer.ts:65-71` (keeping name fallback for legacy reads).
4. Bump `shotIdentity.ts` hash to `v2` including `visualStyle`, `aspectRatio`, `imageSize`, `worldLook`, and reference revision IDs without falsely flagging legacy baselines.
5. Split `projectAgentTools.ts` (2,788L) into domain tool files behind a shared middleware enforcing `spendGuard`, `AbortSignal`, and `withUsageTag`, preserving exact MCP tool names.

## 21. UX / operator / developer experience impact
Users get accurate "out of date" badges when changing film style, ratio, or character sheets, cancellable embedding indexing, truthful vision-review cost tracking, and fewer duplicate context refs. Developers stop navigating a 2,788L tool monolith.

## 22. AI & agent integration opportunities
Clean domain-scoped agent tools with `AbortSignal`, `withUsageTag`, `spendGuard`, and a provider-agnostic embedding memory directly unlock the 10-specialist Multi-Agent Studio Orchestrator (`F-121`), semantic search (`F-132`), and automated QC gate (`F-126`).

## 23. Concrete acceptance criteria
- `geminiEmbeddingService.ts`: supports `AbortSignal`, quota-aware retry (`providerFailure`), `providerFetch`, and provider-agnostic adapter seam.
- `visionReviewProviders.ts`: parses `Retry-After`, enforces request timeout, calls `recordUsage`, and uses unified `redactSecrets`.
- `shotContextComposer.ts`: deduplicates by `referenceId` (with legacy fallback).
- `shotIdentity.ts`: versioned staleness hash includes `visualStyle`, `aspectRatio`, `imageSize`, `worldLook`, and reference edit version without invalidating unchanged legacy projects erroneously.
- `projectAgentTools.ts`: split by domain; all 63 tools wrapped with `spendGuard`, `AbortSignal`, and `withUsageTag`; MCP tool contract unchanged.
- `characterVoice.ts`: consent gates preserved across every voice/clone tool.

## 24. Verification & proof plan
Add tests for: `visionReviewProviders` `429 Retry-After` + timeout + `recordUsage`, `geminiEmbeddingService` abort mid-batch + 5xx retry, `shotContextComposer` renamed-reference dedupe & same-name distinct-ID preservation, `shotIdentity` `v2` hash sensitivity & legacy `v1` tolerance, and middleware assertions covering all 63 tools in `projectAgentTools`.

## 25. Dependencies, blockers & open owner questions
- Depends on `F-106` (unified provider transport) and `F-120` (UUID Asset & Reference Graph) for canonical `referenceId` / revision tracking.
- Owner preference needed on whether legacy projects should show a one-time notice when `shotIdentity` upgrades to `v2` hashing.

## 26. Implementation priority
**P1** — fix `visionReviewProviders.ts` (timeout/`Retry-After`/`recordUsage`), `geminiEmbeddingService.ts` (abort/retry), `shotContextComposer.ts` (`referenceId`), `shotIdentity.ts` (staleness omissions, versioned hash), and `projectAgentTools.ts` domain split + guard middleware (`F-113`, `F-114`).
