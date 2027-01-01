# 27 · Implementation packages

Each work order owns the named slice only. The source list is a reading and change boundary. Imported contracts and shell adapters require coordination under [the roadmap](../26-IMPLEMENTATION-ROADMAP.md). Linked module designs and verification criteria are part of scope. Keep owner approvals for external effects. Use generated data, fake providers and disposable folders. Preserve existing tests and add a failing fixture before implementation.

## Q01 · Make queue migration durable and isolate late work · P0

**Start after** baseline tests only. Own bulkQueue, bulkQueueRunner and project queue IO. Shell owner wires the callback.

**Inspect and coordinate** `src/services/bulkQueue.ts:332`, `src/services/bulkQueue.ts:374`, `src/services/bulkQueueRunner.ts:191`

**Implement** Propagate write failure independently of write-tail recovery. Verify read-back before clearing the old value. Use a monotonic binding generation on load and completion. Persist the originating job before notification. Quarantine late outputs under their source, never in the current bin.

**Compatibility** Keep the legacy serialized rows until acknowledged. On interrupted migration deduplicate by row ID and retain both copies for recovery.

**Verification** Turn the three cases in QUEUE-PROBE.md into tests, including a successful control, rejected write, delayed completion and reversed reads. Restart between each state change.

**Risk** A replay could submit a paid task twice. Reconcile unknown remote state before resubmission.

- [BULK_QUEUE](../modules/BULK_QUEUE.md) — A rejected migration leaves a recoverable source. A stale load or completion cannot change a different project.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## D01 · Preserve last-good assets across partial writes · P0

**Start after** baseline tests only. Own the project serializer, recovery layer and brand slot store. Exclude edits to UI navigation.

**Inspect and coordinate** `src/App.tsx:3985`, `src/services/projectService.ts:818`, `electron/main.js:428`, `electron/project-file-recovery.js:91`, `electron/brand-kits.js:147`, `src/workspaces/BrandKitWorkspace.tsx:94`

**Implement** Stage replacement under a new name, bound the copy, verify content, persist the new reference atomically, then retire unreferenced files. Surface copy failure and recovery. Reconcile the three known-key discrepancies. Distinguish deliberate offline links.

**Compatibility** Read existing kit slots, v1/v2 projects and prior backups unchanged. Keep originals until a verified reopen and use a journal for interrupted staging.

**Verification** Inject failure before copy, after copy, during metadata write and during reopen. Include an unavailable linked asset and an older build opening the prior copy.

**Risk** Premature cleanup and disk amplification. Limit staging and protect prior referenced revisions.

- [DATA](../modules/DATA.md) — An interrupted save or future schema never silently discards the last valid project or its asset references .
- [BRAND_KIT](../modules/BRAND_KIT.md) — Slider saves debounced 200ms; name controlled (no blur loss); CampaignPanel routes through pipelineTextService instead of Gemini-only.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## C01 · Enforce the declared destination on attachments · P0

**Start after** baseline tests only. Own the assistant attachment dispatcher and its destination preview. No model changes.

**Inspect and coordinate** `src/components/AIAssistant.tsx:723`, `src/services/geminiService.ts:1280`

**Implement** Resolve modality and final recipient before decoding or fetching remote bytes. Show a blocking local-only outcome when no local vision route exists. Require new consent on route change and redact metadata.

**Compatibility** Existing conversations retain attachments locally. No historical permission becomes consent to transmit.

**Verification** Mock local text, remote vision, disabled networking, revoked permission, stale selection and nested retries. Assert zero remote calls in local-only mode.

**Risk** A provider fallback can change recipients. Re-evaluate the resolved route on each attempt.

- [AI_ASSISTANT](../modules/AI_ASSISTANT.md) — Local-only attachment handling makes zero outbound calls.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## B01 · Settle hosted usage exactly once · P0

**Start after** baseline tests only. Hosted environments only. Own usage endpoints, BYOK spend limits, billing SQL and demo deployment exclusions.

**Inspect and coordinate** `src/services/subscriptionService.ts:42`, `src/services/byokProxyClient.ts:116`, `api/byok/proxy.js:87`, `api/usage/record.js:248`

**Implement** Authorize at the team boundary, reserve against a caller-independent estimate, persist a unique operation record and commit ledger and balance atomically. Make webhook replay harmless. Mark ambiguous completion for reconciliation.

**Compatibility** Add nullable references first and reconcile legacy totals without synthesizing historical charges. Dry-run the transaction on a synthetic schema. No production rollout in this task.

**Verification** Race requests at the remaining limit, retry after each write failure, repeat webhook delivery, deny a second tenant and compare ledger totals.

**Risk** Provider settlement may be delayed. Use a reconciled pending state, never a blind refund or charge.

- [HOSTED](../modules/HOSTED.md) — Two concurrent attempts with the same operation ID create one debit and demo records never appear in a live tenant .

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## S01 · Guard the whole season run and order prerequisite writing · P0

**Start after** baseline tests only. Season runner, send guard, setup map and the project dispatch contract.

**Inspect and coordinate** `src/series/SeasonRunStep.tsx:84`, `src/series/seasonRun.ts:67`, `src/series/sendEpisode.ts:93`, `src/series/SeriesBuilder.tsx:123`

**Implement** Validate write permission and generate missing scripts before the nonblank send guard. Plan the full downstream spend or dispatch a bounded single stage. Stop if an enabled hard cap has an unpriceable stage. Show actual scope and propagate episode caps.

**Compatibility** Keep old estimates as advisory. Require confirmation before resuming an older autonomous checkpoint under the new policy.

**Verification** Use the real send guard with a fake writer. Supply concept-only funds, a failed review, cancellation and late cost reconciliation. No later stage may start without budget.

**Risk** A coarse estimate can block valid work. Allow explicit per-step approval without bypassing a hard limit.

- [SERIES](../modules/SERIES.md) — Blank unsent episodes get authorized writing before send and a concept-only budget cannot launch a whole episode.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## I02 · Bind project, shot, task and take revisions · P1

**Start after** D01, Q01. Own shotIdentity, shotLinks, reviewLogic, cue and take adapters. One integrator owns App wiring.

**Inspect and coordinate** `src/workspaces/ProjectHubWorkspace.tsx:1`, `src/workspaces/ProjectsTableView.tsx:1`, `src/services/autonomousProject.ts:1`, `electron/trash-guard.js:11`, `electron/trash-guard.js:31`, `src/types.ts:2346`, `src/workspaces/ReviewWorkspace.tsx:266`, `src/mcp/modules/reviewTools.ts:251`, `src/mcp/toolModules.ts:84`, `src/mcp/modules/reviewTools.ts:305`, `src/services/reviewLogic.ts:263`, `src/workspaces/RequestsWorkspace.tsx:24`, `src/App.tsx:10082`, `src/takeManager/shotManagerExport.ts:138`, `src/takeManager/shotManagerExport.ts:140`, `src/App.tsx:10417`, `src/cueTimeline/MatchReportPanel.tsx:1`, `src/App.tsx:4007`, `src/services/projectService.ts:78`

**Implement** Attach stable project, shot and take IDs plus input revision to delayed commands, annotation anchors, cues and worklist exports. Compare expected revision before apply. Show ambiguous links and stale results in Review. Preserve the displayed numbering.

**Compatibility** Read existing shot IDs. Resolve numeric-only references once against the source snapshot, preserve aliases and keep unresolved items explicit. Duplicate as a new project with lineage.

**Verification** Renumber, switch folders, restore an archived take, edit the source mid-generation, reject a conflicting update and reload. Include portable cue media and annotation coordinates.

**Risk** Identity repair can misassociate old notes. Avoid name-only joins and require confirmation on collisions.

- [PROJECT](../modules/PROJECT.md) — Unused ~4,100 copied import lines stripped; dead !teamMode branch removed; phases share typed context store.
- [PROJECTS](../modules/PROJECTS.md) — Recent cap raised from 8 to >=50; trash-guard resolves symlinks; handleCreateNewProject builds clean snapshot without waitUntil.
- [REVIEW](../modules/REVIEW.md) — Adds app-page-scroll; fixes review_get_annotation_image vs shortenDataUrls (return disk path or exempt); reconciles/removes unused ReviewData legacy fields; feeds Vision Review findings as draft requests.
- [REQUESTS](../modules/REQUESTS.md) — PDF HTML report includes task statuses, missing assets, and annotation previews; cleans exhaustive-deps.
- [SHOT_MANAGER](../modules/SHOT_MANAGER.md) — Desktop IPC folder export replaces blocked multi-download loop; report keyed by shotId (no dup overwrite); NearViewport virtualization; Storyboard surfaces archive counts.
- [SCRIPT_CUE_TIMELINE](../modules/SCRIPT_CUE_TIMELINE.md) — No dead blob: URL saved to project.json; URLs revoked; shared Eval helper with Auteur; rename services/cueTimeline.ts collision; dedupe import IDs.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## L02 · Keep full-resolution sources and rights through reuse · P1

**Start after** D01. Own useLibraryAssets, library projection, ingest and upscale provenance.

**Inspect and coordinate** `src/App.tsx:10060`, `docs/UPSTREAM_DIVERGENCE.md:57`, `src/data/assetPacks.ts:486`, `src/data/assetPacks.ts:28`, `src/media/exr/exrLoader.ts:128`, `src/workspaces/media-pro/mediaStore.ts:81`, `src/workspaces/media-pro/MediaCard.tsx:21`, `src/workspaces/media-pro/MediaImportPage.tsx:109`, `src/workspaces/studioToolsRegistry.ts:103`, `src/broll/brollApp.ts:82`, `src/mcp/modules/brollTools.ts:7`, `src/clipping/clippingApp.ts:3`, `src/workspaces/UpscaleWorkspace.tsx:187`, `src/workspaces/upscale-pro/upscaleRuntime.ts:450`, `src/workspaces/upscale-pro/upscaleOps.test.ts:130`

**Implement** Create a shared asset descriptor with original and proxy IDs, content revision, attribution, permitted use and derivative history. Page the scan and preserve source on copy. Keep linked, managed and offline states separate. Record actual upscale engine.

**Compatibility** Project from stored media first, backfill lazily and do not treat a missing original as a high-resolution master.

**Verification** Copy a proxy-backed stock clip into a clean project, remove the index, relink, then inspect planned render input and credit sidecar. Cancel a multi-folder scan.

**Risk** A fingerprint cannot establish rights. Maintain owner review for unknown origin.

- [ASSET_LIBRARY](../modules/ASSET_LIBRARY.md) — Reuses useLibraryAssets.ts; real 'recent' sorting; removes model-pack-slot placeholder; validates pack URLs; moves packs to IDB; adds Send-to-Moodboard.
- [IMPORT](../modules/IMPORT.md) — projectBinKey hashes paths, ExrThumb revokes preview blobs, probeDuration calls load() .
- [B_ROLL](../modules/B_ROLL.md) — Replaces url.slice(8) with filePathOf() for POSIX safety; adds brollTools.test.ts.
- [UPSCALE](../modules/UPSCALE.md) — Every job identifies the actual model per step, distinguishes a still approximation from video and reports unresolved remote charges after cancellation. .

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## R02 · Resolve model, quote, prompt and recipient before dispatch · P1

**Start after** C01, Q01. Own model records and request resolution, the standalone generation inspectors and prompt preview.

**Inspect and coordinate** `src/services/modelProviderRegistry.ts:40`, `src/services/modelProviderRegistry.ts:105`, `src/services/modelProviderRegistry.ts:123`, `src/services/modelCapabilityRegistry.ts:61`, `src/components/ApiKeyModal.tsx:560`, `src/App.tsx:8879`, `src/components/ApiKeyModal.tsx:256`, `src/components/ApiKeyModal.tsx:272`, `src/workspaces/ImageGenerationWorkspace.tsx:1001`, `src/services/falAiService.ts:18`, `src/services/comfyUiService.ts:510`, `src/services/storageGuard.ts:6`, `src/App.tsx:5623`, `src/App.tsx:10504`, `src/services/scriptFlow.ts:360`

**Implement** Resolve a route once. Present canonical input, adaptation diff, omissions, supported controls, provider destination and price. Freeze the payload and effective model. Preserve original wording. Requote after edits. Share the shot context and reference rail but retain still-specific and time-based controls.

**Compatibility** Map recorded selected models separately from resolved models. Mark older take destinations unknown and leave prior drafts accessible only from their scope.

**Verification** Contract-test fake Auto, unavailable local model, custom endpoint, oversized reference set, exact quoted signage, RTL dialogue and cancellation. Reopen a still as a video start frame without resending it.

**Risk** A single universal form can conceal constraints. Delegate validation to modality-specific adapters.

- [PROVIDERS](../modules/PROVIDERS.md) — Settings, Auto, generation and evidence resolve the same provider model and task for a given request, independent of page load order. .
- [SETTINGS](../modules/SETTINGS.md) — Saving a credential reports durable, session-only or failed state and leaves unrelated preferences intact after restart. .
- [IMAGE_GEN](../modules/IMAGE_GEN.md) — Split 5,743L monolith; resolve Auto before billing/ref-limit/shaping/evidence; fix qwen-max-fal-edit; stop handleReuse compounding; add mask/inpaint & abort cancel.
- [VIDEO_GEN](../modules/VIDEO_GEN.md) — Pure videoRequestBuilder resolves Auto first; lazy-encodes only accepted inputs; warns on URL-only local files (grok); exposes audio/kling-motion controls; adds persistent history & real cancel.
- [SCRIPTFLOW](../modules/SCRIPTFLOW.md) — Honors pipelineTextService; drafts/scenes stored per project (not global localStorage); sceneNumber offset fixed on append; video routing clarified.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## G02 · Make script import reversible and acknowledge durable saves · P1

**Start after** I02. Generator, research, Auteur adapters and the project import boundary.

**Inspect and coordinate** `src/App.tsx:10457`, `src/services/diskCopyApp.ts:54`, `src/scriptgen/store.ts:45`, `src/App.tsx:10458`, `src/scriptgen/types.ts:594`, `src/scriptgen/topics.ts:352`, `src/scriptgen/topics.ts:364`, `src/App.tsx:10459`, `src/App.tsx:10495`, `tracker/SCRIPT_GENERATOR.md:63`, `src/scriptgen/backup.ts:23`, `src/App.tsx:10517`, `src/App.tsx:9935`, `src/App.tsx:1093`, `src/services/projectService.ts:17`, `src/App.tsx:10551`, `electron/mcp-client.js:6`, `electron/mcp-client.js:56`

**Implement** Version source notes, run, topic and package identity. Preview scene-level diff against the expected project revision, preserve explicit writer choices and locks, then issue a save receipt. Mark imports complete only after acknowledgment. Keep a reversible proposal for out-of-budget text.

**Compatibility** Support text-only, blueprint, Auteur and existing package formats. Update fieldGuide, importer, fixtures and kit documentation together. Preserve old run files on failed restore.

**Verification** Import, fail save and retry. Include same-title topics, renamed references, multilingual locks, hand-edited shots and a restored draft. Verify one copy per shot and reproducible rules.

**Risk** Overzealous repair loses creative intent. Keep source immutable and record each transformation.

- [SCRIPT_GEN_RUNS](../modules/SCRIPT_GEN_RUNS.md) — Single-key IDB get() eliminates full-table scans; diskCopy tombstones prevent resurrection of deleted records.
- [SCRIPT_GEN_TOPICS](../modules/SCRIPT_GEN_TOPICS.md) — Single-key IDB get() eliminates full-table scans; diskCopy tombstones prevent resurrection of deleted records.
- [SCRIPT_GEN_WIZARD](../modules/SCRIPT_GEN_WIZARD.md) — Single-key IDB get() eliminates full-table scans; diskCopy tombstones prevent resurrection of deleted records.
- [SCRIPT_GEN_SETTINGS](../modules/SCRIPT_GEN_SETTINGS.md) — Single-key IDB get() eliminates full-table scans; diskCopy tombstones prevent resurrection of deleted records.
- [AUTEUR_SCRIPT_STUDIO](../modules/AUTEUR_SCRIPT_STUDIO.md) — Bridges savedDocuments with Series today; adds explicit Import/Push with storyBible.script & shotPrompts; Library delete confirmed; 60s snapshot throttle; spend recorded post-dispatch.
- [NOTEBOOKLM](../modules/NOTEBOOKLM.md) — All hrefs validated ^https?:; deterministic seeded node positions (no Math.random / 420-frame React rAF churn); keyboard focusable nodes.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## J02 · Verify job outcomes across UI and agents · P1

**Start after** Q01, C01, I02, R02. Own Task Center projection, durable checkpoints, automation runtime and MCP catalog adapters.

**Inspect and coordinate** `src/App.tsx:1175`, `src/App.tsx:10718`, `src/App.tsx:10627`, `src/services/taskCenter.ts:77`, `src/services/studioAgentTaskService.ts:50`, `src/hooks/useStudioAgentRuntime.ts:258`, `src/App.tsx:1759`, `src/App.tsx:2115`, `src/mcp/toolModules.ts:135`, `electron/studio-mcp-server.js:91`, `electron/studio-mcp-server.js:427`, `src/workspaces/McpWorkspace.tsx:32`, `src/services/errorLog.ts:15`, `electron/main.js:274`, `src/services/errorLog.ts:21`, `electron/redactSecrets.js:5`

**Implement** Normalize started, submitted, detached, cancelled, failed, reviewed and committed. Correlate attempt with project, expected revision and billable operation. Verify a readable output, explicit no-op or failure before the next agent step. Distinguish addressable from listed tools.

**Compatibility** Adapt existing node, bulk and project logs without replay. Preserve session history limits and keep provider-specific handles local.

**Verification** Replay delayed, duplicated and reordered events from two projects. Restart after submit. Assert one candidate, consistent progress and no repeat spending. Compare catalog and dispatch coverage.

**Risk** A closed UI cannot imply remote cancellation. Show unknown state until reconciliation.

- [JOBS](../modules/JOBS.md) — Closing during a submitted operation restores its remote state, original project and recovery choices without resubmission. .
- [AGENTS](../modules/AGENTS.md) — A creative task cannot advance on a successful callback alone without an output reference, an approved no-op or a review decision. .
- [MCP](../modules/MCP.md) — resolveFileArgs checks sensitive-paths.js; labelForClient bug fixed; rate/body limit tightened; McpWorkspace memo fixed; 4 untested MCP modules gain tests.
- [ERROR_LOG](../modules/ERROR_LOG.md) — Uses shared redactor; tightens sameFailure dedupe (retains longer diagnostic text); adds export-to-file & read-only MCP error_log tool.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## E02 · Share edit semantics and keep effect intent · P1

**Start after** baseline tests only. Own split operation, timeline model and composition or color adapters. Leave transport layouts intact.

**Inspect and coordinate** `src/workspaces/edit-pro/editOps.ts:33`, `src/workspaces/edit-pro/editOps.ts:288`, `src/workspaces/cut-pro/editOps.ts:206`, `src/workspaces/CompositingWorkspace.tsx:1625`, `src/workspaces/fusion-pro/CompShell.tsx:95`, `src/workspaces/CompositingWorkspace.tsx:440`, `src/workspaces/fusion-shared/compPersist.ts:13`, `src/App.tsx:10313`, `src/workspaces/color-pro/ColorPage.tsx:142`, `src/workspaces/GradingWorkspace.tsx:123`, `src/services/geminiService.ts:1766`

**Implement** Make one pure split preserve outer transitions, linked audio, locks, time mapping, retiming and keyframes. Compare render planning and preview. Preserve unsupported graph nodes. Label grade recommendations by actual samples and distinguish filename-only input.

**Compatibility** Existing saved cuts remain byte-equivalent until edited. Do not remove pre-existing transitions heuristically.

**Verification** Run EDIT-PROBE.md fixtures, gaps, reverse and mixed-rate media, duplicate sources and nested graphs. Compare frame indices and render plan at both boundaries after undo and reload.

**Risk** Changes to split math can shift sound or drop keys. Differential-test both old paths before switching.

- [EDIT](../modules/EDIT.md) — Only the original outgoing boundary receives the fade after a split.
- [TRIM](../modules/TRIM.md) — cut-pro reuses shared splitClip with edit-pro, dead void sN removed, cut_page_state_v1 scoped/migrated .
- [COMPOSITING](../modules/COMPOSITING.md) — Divergent local and project compositions can be inspected and recovered, including unknown node records, without silently discarding a branch. .
- [POST](../modules/POST.md) — An upload is marked metadata-only unless actual samples are included, and every accepted cue keeps its media reference and time range. .

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## X02 · Freeze delivery intent and verify published outputs · P1

**Start after** E02, I02, L02. Own exportState, delivery job creation, sound preflight and publishing records.

**Inspect and coordinate** `src/workspaces/export-pro/exportState.ts:113`, `src/workspaces/ExportWorkspace.tsx:427`, `src/workspaces/DistributionWorkspace.tsx:1`, `src/services/distributionQueue.ts:1`, `electron/youtube-upload.js:1`, `electron/sound/mixdown.js:158`

**Implement** Capture timeline revision, media dependencies, ranges, color, mix, captions and engine. Require a deliberate rebase if stale. Persist file-check results and attach delivery proof to the approved version. Distinguish manual package, private upload and public release.

**Compatibility** Label legacy queued jobs as unfrozen and require revision selection. Retain current interchange formats and all user files.

**Verification** Edit after enqueue, move a clip, mute a track, remove required dialogue, cancel and retry. Compare rendered duration, range and caption offsets. Never publish in CI.

**Risk** Frozen manifests can reference purged proxies. Keep required assets until job retirement.

- [EXPORT](../modules/EXPORT.md) — A queued export either renders its recorded sequence revision and mix or asks the editor to inspect a changed source before dispatch. .
- [DISTRIBUTION](../modules/DISTRIBUTION.md) — Sees >8 projects via expanded Project Index; parallel Promise.allSettled reads; batched setStoryBible; dynamic overdue clock.
- [SOUND](../modules/SOUND.md) — handleGenerate & handleDemucs enforce spendGuard/confirm; sonauto/sonilo use registerBlobUrl & AbortSignal poll timeouts; Sonilo video-to-music/SFX surfaced here too.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## V02 · Keep character, dialogue and likeness consent linked · P1

**Start after** I02, R02. Own character voice decisions, dialogue lines, avatar consent and sync handoff.

**Inspect and coordinate** `src/characterChat/characterChatApp.ts:1`, `src/App.tsx:3992`

**Implement** Match by cue ID, speaker and voice revision. Bind consent to purpose, subject, backend and revocation. Reverify at generation and reuse. Align captions and lip-sync versions without replacing original sound.

**Compatibility** Carry legacy voice references as unconfirmed where scope is unknown. Preserve line text, ordering and cached media separately.

**Verification** Two speakers repeat the same phrase, swap order, change voice, withdraw consent and reopen. Assert correct time slots and no blocked outbound call.

**Risk** Reusing old voice caches can bypass changed permissions. Key and invalidate by consent revision.

- [VOICE](../modules/VOICE.md) — Adds sarvam label to ENGINE_NAMES; wires spendGuard for paid calls; removes inaccurate 5s duration fallback; splits 1,961L UI; adds sarvamVoice & IDB tests.
- [AVATAR](../modules/AVATAR.md) — SwapTab tracks ownsUploadUrl before revokeObjectURL; LikenessConsentCard enforced on ALL talking-avatar modes; spendGuard/wordRules wired; ElevenLabs retry & shared VoicePicker.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## P02 · Separate tenant access from creative collaboration · P1

**Start after** B01, I02. Own Portal data/auth and collaboration adapters, preserving offline folders.

**Inspect and coordinate** `src/portal/PortalApp.tsx:15`, `src/portal/services/auth.ts:99`, `src/portal/services/dataService.ts:18`, `src/workspaces/TeamWorkspace.tsx:1`, `src/workspaces/project-hub/TeamPhase.tsx:1`

**Implement** Separate explicit demo, offline, empty and failed results. Expose document freshness, membership, locks and asset availability independently. Preview same-resource conflicts and enforce role on commands.

**Compatibility** Do not migrate cached demo work into a live team. Add remote revision negotiation only to opted-in projects.

**Verification** Exercise two tenants, revoked viewers, simultaneous edits to the same and different shots, network loss, reconnection and missing assets.

**Risk** Remote services are optional and unverified. Maintain the standalone code path and isolate remote test data.

- [PORTAL](../modules/PORTAL.md) — Missing configuration is clearly distinct from empty authorized data and a failed query offers a retry .
- [TEAM](../modules/TEAM.md) — TeamWorkspace mounts TeamPhase directly without 6,038-line ProjectHub; displays real sync status instead of all recentProjects.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## H02 · Unify route and desktop contracts incrementally · P1

**Start after** baseline tests only. Own shared route descriptors, error boundaries, IPC wrappers and release checks.

**Inspect and coordinate** `src/index.tsx:96`, `src/config/workspaceNav.ts:58`, `src/workspaces/studioToolsRegistry.ts:67`, `src/config/uiModes.ts:193`, `electron/main.js:26`, `electron/preload.js:50`, `electron/main.js:495`, `package.json:34`, `scripts/build-main.js:16`, `tsconfig.build.json:3`, `.github/workflows/pr-checks.yml:12`

**Implement** Wrap existing dispatch in typed commands. Assert matching sidebar, palette and agent decisions. Type one bridge group at a time. Add scoped cancellation, keyboard restoration and a smoke gate for packaged workers.

**Compatibility** Retain redirects and existing IPC names behind adapters. Migrate one low-risk workspace first. Maintain version and guide checks.

**Verification** Route matrix over mode and role plus blocked commands, recoverable worker errors, two platforms and four theme/width snapshots. Compare render counts during scrubbing.

**Risk** Large shell conflicts. Integrate contract changes separately from screen changes and use one App owner.

- [SHELL](../modules/SHELL.md) — Palette, sidebar and agent agree on every available destination and a rejected switch leaves selection and focus intact .
- [DESKTOP](../modules/DESKTOP.md) — Every privileged command has a scoped handler, typed input, bounded lifetime and a recoverable error in the invoking page .
- [RELEASE](../modules/RELEASE.md) — A candidate proves schema recovery, offline launch and media round trip on its promised platform before promotion .

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## K02 · Transfer staged shots without changing the wrong scene · P1

**Start after** I02. Own spatial handoff, scene-wall links, score commits and durable staged drafts.

**Inspect and coordinate** `src/workspaces/SceneMapWorkspace.tsx:19`, `src/scene/setDesignAdapter.ts:1`, `src/scene/setDesignAdapter.ts:5`, `src/shotdesigner/session.ts:211`, `src/workspaces/SceneWallWorkspace.tsx:1`, `src/workspaces/project-hub/SceneWallPhase.tsx:1`, `src/App.tsx:1309`, `src/App.tsx:10273`, `src/App.tsx:9931`, `src/App.tsx:1092`, `src/services/projectService.ts:16`, `src/workspaces/studioToolsRegistry.ts:85`, `src/explainer/ExplainerWorkspace.tsx:25`, `src/workspaces/studioToolsRegistry.ts:91`, `src/explainer/ExplainerWorkspace.tsx:214`

**Implement** Send a previewable patch containing stable shot and scene references, camera transform, units and source revision. Use media revision in draft signatures. Flag competing positions. Leave stage-specific animation data in its owning view.

**Compatibility** Keep existing coordinates and old scene numbers, resolve at first import and preserve unmapped edits.

**Verification** Repeat a send after renumbering, change frame rate, replace equal-length audio, close the draft then reopen it. Verify no duplicate or silent reassignment.

**Risk** Coordinate axes differ. Publish conversion fixtures with expected framing and timing.

- [SCENE_MAP](../modules/SCENE_MAP.md) — Legacy hidden DOM retired and setDesignAdapter delegates to setdesign/coords + cameraMath .
- [SCENE_WALL](../modules/SCENE_WALL.md) — Dead standalone App.tsx guards removed; rebalanceOrders skipped on text edits; single-card delete has confirm/undo.
- [CHOREOGRAPHY](../modules/CHOREOGRAPHY.md) — .glb models extracted to media/models/ (not 20 MB base64 in project.json); MP4 saved outside auto-pruned playback cache; shared CameraPose adapter.
- [EXPLAINER_VIDEOS](../modules/EXPLAINER_VIDEOS.md) — Routes askText through textRoute+spendGuard; content hash replaces .bytes.length autosave sig; adds MCP explainer_* tools & onAddToTimeline.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## T03 · Preserve specialist drafts and reusable creative direction · P2

**Start after** K02, L02, G02. Independent per-workspace adapters for staged scenes, visual direction, vertical formats and specialist drafts. Pick one row per PR.

**Inspect and coordinate** `src/workspaces/SetDesignWorkspace.tsx:3263`, `src/workspaces/set-pro/SetProWorkspace.tsx:51`, `src/setdesign/blenderExport.ts:234`, `src/workspaces/SetDesignWorkspace.tsx:3281`, `src/previs/PrevisEngine.ts:40`, `src/workspaces/PrevisWorkspace.tsx:42`, `src/previs/types.ts:24`, `src/services/worldHistory.ts:10`, `src/workspaces/WorldGenerationWorkspace.tsx:574`, `src/services/worldViewerUrl.ts:3`, `server/byok/vault.js:3`, `src/App.tsx:10438`, `src/App.tsx:7322`, `src/workspaces/project-hub/useMoodboard.ts:56`, `src/services/projectService.ts:1255`, `src/workspaces/OutfitWorkspace.tsx:1`, `src/App.tsx:309`, `src/workspaces/MicrodramaWorkspace.tsx:1`, `src/App.tsx:10494`, `src/scriptgen/idbBackend.ts:5`, `src/workspaces/studioToolsRegistry.ts:68`, `src/reel/ReelMakerPage.tsx:8`, `src/ads/adStore.ts:20`, `src/ads/adStore.ts:36`, `src/workspaces/studioToolsRegistry.ts:76`, `src/promo/PromoWorkspace.tsx:19`, `src/motion/motionApp.ts:4`, `src/motion/MotionStart.tsx:5`, `src/App.tsx:4001`, `src/workspaces/studioToolsRegistry.ts:122`, `src/musicVideo/musicVideoApp.ts:13`, `src/mcp/modules/musicVideoTools.ts:32`, `src/clipping/clippingApp.ts:2`, `src/workspaces/PhotoWorkspace.tsx:210`, `src/workspaces/photo-pro/editorStore.ts:16`, `src/workspaces/PhotoWorkspace.tsx:136`, `src/workspaces/photo-pro/editorStore.test.ts:22`, `src/workspaces/studioToolsRegistry.ts:112`, `src/layerSplit/splitApp.ts:86`, `src/mcp/modules/layerSplitTools.ts:7`, `src/clipping/clippingApp.ts:4`, `src/workspaces/studioToolsRegistry.ts:94`, `src/clipping/clippingApp.ts:109`, `src/clipping/clippingApp.ts:24`, `src/ads/adStore.ts:9`

**Implement** Apply the linked module design and gate to each adapter. Exchange source version, timebase, rights, editability and supported fields. Distinguish editable draft from flattened media. Redirect duplicate wardrobe entry only after parity.

**Compatibility** Keep previous project and draft readers. Pin template and library version. Export unsupported fields intact alongside a loss report.

**Verification** Use a representative shot and a vertical variant across each adapter, switch projects, restart, edit one input and re-send. Prove intended fields change once and unrelated fields survive.

**Risk** Oversized scope if bundled. Each adapter releases independently and must pass its own module gate.

- [SET_DESIGN](../modules/SET_DESIGN.md) — Classic and Set Pro share one light/export/AI path with escaped Python generation .
- [PREVIS](../modules/PREVIS.md) — PrevisState connects to SetDesignState, Mixamo clips move out of project.json, and GPU leaks close .
- [WORLD_GEN](../modules/WORLD_GEN.md) — World Labs iframe sandboxed, window.open validated, multi-image wired or hidden, media types corrected .
- [MOODBOARD](../modules/MOODBOARD.md) — projectService round-trips connectors & thumbnailUrl safely; legacy storyBible.moodboard auto-migrated; single wheel handler; valid DOM; undo/redo added.
- [OUTFIT](../modules/OUTFIT.md) — Dead unreachable route removed from App.tsx; legacy 'OUTFIT' redirects to PROJECT concept/outfits.
- [MICRODRAMA](../modules/MICRODRAMA.md) — Default tab opens 'script' (not 'series' redirect stub); unused App.tsx props dropped; Mobile Audio labeled honestly as spec notes or wired to soundMix.
- [SCRIPT_GEN_LIBRARY](../modules/SCRIPT_GEN_LIBRARY.md) — Single-key IDB get() eliminates full-table scans; diskCopy tombstones prevent resurrection of deleted records.
- [REEL_MAKER](../modules/REEL_MAKER.md) — Routes through textRoute+spendGuard; deletes orphan .rendering.mp4 on error/cancel; adds audio/flac; adds MCP reel_* tools + onAddToTimeline parity.
- [PROMO_TEMPLATES](../modules/PROMO_TEMPLATES.md) — Template switch preserves shared sound/values or confirms reset; real cancel return value; adds MCP promo_* tools & onAddToTimeline.
- [DESIGN](../modules/DESIGN.md) — Adds undo/redo + template-overwrite confirm; gates generateLayer via spendGuard/wordRules; rotation-aware resize; font/stroke inspector; removes 24-asset cap.
- [MUSIC_VIDEO](../modules/MUSIC_VIDEO.md) — Scopes draft key per project (not global music_video_draft_v1); adds musicVideoTools.test.ts.
- [PHOTO](../modules/PHOTO.md) — A layered draft with a mask and smart filter reopens after restart and its flattened PNG remains independently usable. .
- [LAYER_SPLIT](../modules/LAYER_SPLIT.md) — Retains clean Photo/Design/Compositing handoff; adds layerSplitTools.test.ts.
- [AI_CLIPPING](../modules/AI_CLIPPING.md) — Extracts shared textRoute/hearingRoute/pictureRoute out of clippingApp.ts into src/services/studioRoutes.ts; scopes runItems per run.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## U03 · Make quality, help and local tools explain their evidence · P2

**Start after** H02, J02. Independent evidence adapters for help, connected tools, native hosts, quality checks and the public contract.

**Inspect and coordinate** `src/workspaces/DashboardWorkspace.tsx:1`, `src/data/guideRegistry.ts:10`, `src/data/guideRegistry.ts:9`, `src/config/guideSource.ts:6`, `src/workspaces/DesignSystemWorkspace.tsx:12`, `src/config/pageHues.ts:4`, `src/config/designTokens.test.ts:12`, `src/config/designTokens.test.ts:1`, `src/knowledge/registry.ts:15`, `src/services/promptCompiler.ts:39`, `src/services/shotIdentity.ts:107`, `CLAUDE.md:5`, `tracker/README.md:5`, `package.json:48`, `scripts/tasks-sync.test.mjs:1`, `vite.config.ts:47`, `src/landing.tsx:4`, `vercel.json:1`, `src/workspaces/AnalysisWorkspace.tsx:1044`, `src/workspaces/AnalysisWorkspace.tsx:16`, `src/mcp/modules/analysisTools.ts:18`, `src/components/LocalAiSections.tsx:1`, `src/services/localModelService.ts:1`, `src/services/localLlmService.ts:1`, `electron/local-ai.js:1`, `src/data/nodePortTypes.ts:1`, `src/services/nodeJobQueue.ts:1`, `src/App.tsx:10220`, `electron/preload.js:255`, `electron/main.js:964`, `electron/ofx/registerOfxIpc.js:1`, `native/ofx-host/src/main.cpp:717`, `src/workspaces/PluginsWorkspace.tsx:1`, `src/services/pluginService.ts:1`, `src/services/pluginAssetState.ts:1`, `vite.config.ts:62`, `src/sdk/storyProjectEmbedHost.ts:71`, `src/sdk/StoryProjectEmbed.tsx:96`, `packages/storyboard-embed-sdk/package.json:1`

**Implement** Present measured, configured, unavailable and unverified states with freshness. Reuse command identifiers and versioned descriptors. Keep native and extension execution separate. Add cold-cache and unsupported-configuration cases per module.

**Compatibility** Keep prior help anchors, SDK messages and graph versions through compatibility shims. Never execute archived data while indexing.

**Verification** Test an older host, malformed graph, disabled plugin, missing model, stale guide, keyboard-only navigation and a missing quality sample. Run module-level gates independently.

**Risk** A status badge can overpromise. Include evidence source and scope. Release in small owner-specific changes.

- [DASHBOARD](../modules/DASHBOARD.md) — VividHome receives autonomousRun and recentCountLabel; provider health list matches KEY_CARDS count.
- [CHANGELOG](../modules/CHANGELOG.md) — Reads CHANGELOG.md & APP_VERSION directly with zero hand-written entries.
- [GUIDE](../modules/GUIDE.md) — Stays build-time globbed + preset-derived; never drifts from docs/pages/.
- [DESIGN_SYSTEM](../modules/DESIGN_SYSTEM.md) — Derives displayed token list directly from styleVariables; adds Help group keys to pageHues if needed; keeps shrinking hex/!important caps.
- [SHARED](../modules/SHARED.md) — A preset or policy change propagates to its consumers with stable IDs, explicit versioning and an explainable fallback .
- [GOVERNANCE](../modules/GOVERNANCE.md) — Every promoted finding has an owner, evidence link and verification level, with generated views agreeing with their sources .
- [WEB](../modules/WEB.md) — All page inputs resolve and each showcased workflow states its real availability and prerequisites .
- [ANALYSIS](../modules/ANALYSIS.md) — Adds MCP tools for ImageToPrompt, VideoMasterPrompt, VideoBreakdown + pacingTools.test.ts; live-syncs analysis model IDs with MCP.
- [LOCAL_AI](../modules/LOCAL_AI.md) — IPv6 ULA check validates isIP===6 and blocks 169.254.*; localModels IPC guards sensitive paths; hfToken moved to safeStorage; video extension precedence bug fixed.
- [NODES](../modules/NODES.md) — Runtime port contract matches nodePortTypes (output accepts image/video/audio; filter/chroma/blend video-safe or restricted); wires spendGuard & gatePrompt; migrates label switches to canonical IDs.
- [NATIVE](../modules/NATIVE.md) — A missing, slow or crashed effect produces a bounded recoverable result and leaves the original composition available .
- [PLUGINS](../modules/PLUGINS.md) — installPlugin enforces SHA-256; manifest URLs restricted to https: public hosts; LUTs moved out of localStorage to IDB/disk; updatePlugin keeps branch.
- [SDK](../modules/SDK.md) — A compatible host completes handshake and restores a project while an unexpected origin or stale session has no effect .

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## A04 · Separate historical search hits and explore timeline comparison · P3

**Start after** P02, X02. Read-only comparison of two snapshots with historical import exclusions.

**Inspect and coordinate** `index.tsx:1`, `docs/LEGACY_ROOT_FOLDERS.md:3`, `tsconfig.build.json:3`, `vite.config.ts:47`, `src/workspaces/edit-pro/editOps.ts:33`, `src/workspaces/edit-pro/editOps.ts:288`, `src/workspaces/TeamWorkspace.tsx:1`, `src/workspaces/project-hub/TeamPhase.tsx:1`

**Implement** Filter historical sources in code search, diff clip moves, trims and replaced takes by ID, then preview cherry-picks with a conflict list. Keep downloads and source mirrors unchanged.

**Compatibility** Use read-only projections for snapshots without stable IDs and disable auto-merge there.

**Verification** Compare two known cuts with duplicate clip labels and one offline asset. Verify deterministic diff and unchanged source folders.

**Risk** False matches can mislead users. Expose uncertainty and require confirmation.

- [LEGACY](../modules/LEGACY.md) — No active production entry resolves to a legacy renderer copy and old references remain available .
- [EDIT](../modules/EDIT.md) — Only the original outgoing boundary receives the fade after a split.
- [TEAM](../modules/TEAM.md) — TeamWorkspace mounts TeamPhase directly without 6,038-line ProjectHub; displays real sync status instead of all recentProjects.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.

## F05 · Evaluate a continuity-aware planning assistant offline · P4

**Start after** J02, T03, X02. Research spike using accepted episode state, coverage rules and cost facts.

**Inspect and coordinate** `src/series/SeasonRunStep.tsx:84`, `src/series/seasonRun.ts:67`, `src/series/sendEpisode.ts:93`, `src/series/SeriesBuilder.tsx:123`, `src/workspaces/ProjectHubWorkspace.tsx:1`, `src/workspaces/AnalysisWorkspace.tsx:1044`, `src/workspaces/AnalysisWorkspace.tsx:16`, `src/mcp/modules/analysisTools.ts:18`

**Implement** Rank alternative pickup shots by unresolved beats, setup reuse, expected cost and canon risk. Display evidence, uncertainty and exceptions. Make no remote calls or project mutations.

**Compatibility** Build a disposable read-only index from opted-in fixtures. Store no sensitive cast or voice samples.

**Verification** Blind-review proposed pickups against a human baseline with deliberate flashbacks and an incomplete scene. Stop if reviewers cannot trace the suggestions or the controls do not improve on current coverage review.

**Risk** Speculative value and stylistic homogenization. Keep the feature disabled pending measured benefit.

- [SERIES](../modules/SERIES.md) — Blank unsent episodes get authorized writing before send and a concept-only budget cannot launch a whole episode.
- [PROJECT](../modules/PROJECT.md) — Unused ~4,100 copied import lines stripped; dead !teamMode branch removed; phases share typed context store.
- [ANALYSIS](../modules/ANALYSIS.md) — Adds MCP tools for ImageToPrompt, VideoMasterPrompt, VideoBreakdown + pacingTools.test.ts; live-syncs analysis model IDs with MCP.

**Done** Pass the specified negative and positive cases and the linked module gates. Attach before/after evidence, rollback result and remaining unverified paths to the tracker.
