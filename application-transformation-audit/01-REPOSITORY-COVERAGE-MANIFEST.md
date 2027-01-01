# 01 — Repository Coverage Manifest

> Snapshot: `main` · base commit `ca9fc3d3506e88f5f0e6335ac6a495bac0f3567d` · App version `4.0.18` · Audit date `2026-12-29`
> Machine-readable full per-file manifest (all **5,499** files): [`repository-coverage.json`](repository-coverage.json)

## 1. Coverage Totals

| Metric | Count |
|---|---:|
| Total non-excluded project files accounted for | **5,499** |
| Git-tracked files (incl. BOM-normalized `.claude/launch.json`) | 5,497 |
| Modified files in working copy (pre-existing concurrent edits) | 8 |
| Extra untracked source/test files (`src/series/autonomousWait*.ts`) | 2 |
| Excluded directories / gitignored runtime artifacts | 13 |
| Test files inventoried | 983 |
| Files with specific line-level audit findings recorded | 62 |

### Working-Copy State Observed (Untouched by This Audit)

- Modified before audit: `CHANGELOG.md`, `docs/pages/PAGE_SERIES.md`, `src/App.tsx`, `src/series/SeasonRunStep.tsx`, `src/series/SeriesBuilder.tsx`, `tasks.md`, `tracker/APP.md`, `tracker/MASTER.md`
- Untracked before audit: `src/series/autonomousWait.ts`, `src/series/autonomousWait.test.ts`, and prior partial stubs in `docs/application-transformation-audit/` (now replaced with complete deliverables)

## 2. Analysis Status Breakdown

| Analysis Status | Files |
|---|---:|
| Scanned + module-audited | 2,129 |
| Inventoried (test suite) | 983 |
| Indexed (generated archive) | 898 |
| Scanned + classified | 609 |
| Indexed (historical evidence) | 427 |
| Inventoried (binary/media asset) | 318 |
| Deeply audited | 62 |
| Verified unimported legacy copy | 39 |
| Excluded (third-party headers) | 21 |
| Audited (LIVE hosted API — misclassified in LEGACY_ROOT_FOLDERS.md) | 13 |

## 3. File Type Breakdown

| File Type | Files |
|---|---:|
| `frontend-source` | 1,943 |
| `test` | 983 |
| `generated-doc-archive` | 898 |
| `historical-evidence` | 427 |
| `asset` | 318 |
| `doc` | 232 |
| `script` | 151 |
| `electron-backend` | 139 |
| `plan` | 99 |
| `legacy-root-copy` | 56 |
| `embedded-doc` | 44 |
| `other` | 42 |
| `config` | 34 |
| `data-json` | 31 |
| `style` | 25 |
| `native-third-party` | 21 |
| `html-entry` | 20 |
| `native-cpp` | 18 |
| `sdk-package` | 7 |
| `tracker` | 7 |
| `hosted-server` | 4 |

## 4. Excluded Third-Party, Build & Runtime Artifacts

| Path | Top-Level Entries | Exclusion Reason |
|---|---:|---|
| `.git` | 14 | Git VCS object database and metadata |
| `build` | 3 | Installer packaging icons/resources (checked separately if needed) |
| `dist` | 7 | Generated Vite renderer build output |
| `dist-electron` | 12 | Generated Electron main/preload build output |
| `node_modules` | 565 | Third-party npm dependencies (package-lock.json inspected instead) |
| `output` | 1 | Generated local media/render outputs |
| `release` | 7 | Generated electron-builder installer/package artifacts |
| `tmp` | 9 | Temporary local scratch/work artifacts |
| `workspaces` | 8 | Runtime/local user workspace artifacts |
| `docs/ui-audit` | 4 | Gitignored local UI audit screenshots and traces |
| `guide-bundle` | 1 | Generated guide bundle output (npm run guide:bundle) |
| `prompt_templates.json` | 1 | Gitignored runtime-written app data file |
| `.claude/scheduled_tasks.lock` | 1 | Gitignored per-session lock file |

## 5. Module Coverage Summary (128 Repository Groups)

| Module Group | Files | Tests | Deeply Audited Key Files | Lines Scanned | Size |
|---|---:|---:|---:|---:|---:|
| `.claude` | 1 | 0 | 0 | 12 | 0.2 KB |
| `.githooks` | 1 | 0 | 0 | 11 | 0.4 KB |
| `.github` | 10 | 0 | 0 | 542 | 16.2 KB |
| `LICENSE` | 1 | 0 | 0 | 675 | 35.0 KB |
| `NOTICE` | 1 | 0 | 0 | 106 | 5.5 KB |
| `audit-reports` | 45 | 0 | 0 | 28,326 | 1,536.6 KB |
| `build` | 3 | 0 | 0 | 0 | 343.9 KB |
| `conductor` | 13 | 0 | 0 | 642 | 34.1 KB |
| `design-mockups` | 88 | 0 | 0 | 19,546 | 3,009.6 KB |
| `docs-active` | 128 | 0 | 1 | 29,817 | 15,220.3 KB |
| `docs-history` | 898 | 0 | 0 | 0 | 58,084.7 KB |
| `docs-pages` | 59 | 0 | 0 | 2,336 | 232.8 KB |
| `electron` | 287 | 148 | 9 | 37,893 | 1,991.5 KB |
| `examples` | 4 | 0 | 0 | 194 | 7.0 KB |
| `future-improve` | 123 | 0 | 0 | 60,664 | 173,267.6 KB |
| `future-improvements` | 99 | 0 | 0 | 8,996 | 905.6 KB |
| `legacy-api` | 17 | 0 | 4 | 1,847 | 64.6 KB |
| `legacy-components` | 22 | 0 | 0 | 3,493 | 171.6 KB |
| `legacy-constants.tsx` | 1 | 0 | 0 | 144 | 4.0 KB |
| `legacy-hooks` | 1 | 0 | 0 | 76 | 2.1 KB |
| `legacy-index.tsx` | 1 | 0 | 0 | 17 | 0.4 KB |
| `legacy-services` | 5 | 0 | 0 | 2,990 | 112.5 KB |
| `legacy-utils` | 1 | 0 | 0 | 168 | 5.6 KB |
| `legacy-workspaces` | 8 | 0 | 0 | 5,773 | 358.1 KB |
| `mockups` | 19 | 0 | 0 | 1,132 | 156.4 KB |
| `native` | 39 | 0 | 0 | 6,430 | 628.6 KB |
| `packages` | 7 | 0 | 1 | 718 | 20.5 KB |
| `public` | 27 | 0 | 0 | 114 | 2,635.3 KB |
| `qa-reports` | 152 | 0 | 0 | 8,703 | 13,476.3 KB |
| `repo-root` | 49 | 0 | 0 | 29,009 | 1,754.2 KB |
| `resources` | 20 | 0 | 0 | 976 | 3,083.6 KB |
| `scripts` | 166 | 15 | 0 | 17,514 | 996.7 KB |
| `server` | 4 | 0 | 1 | 495 | 18.8 KB |
| `src-App.tsx` | 1 | 0 | 1 | 11,069 | 531.8 KB |
| `src-ads` | 7 | 1 | 0 | 842 | 71.3 KB |
| `src-agb.tsx` | 1 | 0 | 0 | 48 | 1.7 KB |
| `src-analysisTools` | 20 | 2 | 0 | 2,908 | 172.7 KB |
| `src-assets` | 278 | 0 | 0 | 0 | 50,841.1 KB |
| `src-auteurScript` | 31 | 10 | 0 | 4,732 | 247.8 KB |
| `src-brand` | 13 | 2 | 0 | 1,682 | 160.8 KB |
| `src-broll` | 8 | 1 | 0 | 860 | 62.4 KB |
| `src-captionStyles` | 10 | 3 | 0 | 1,623 | 114.2 KB |
| `src-characterChat` | 4 | 1 | 0 | 305 | 20.1 KB |
| `src-choreography` | 24 | 5 | 0 | 4,073 | 188.4 KB |
| `src-clipping` | 18 | 3 | 0 | 2,741 | 177.8 KB |
| `src-components` | 170 | 7 | 1 | 37,460 | 2,033.3 KB |
| `src-config` | 29 | 13 | 0 | 2,102 | 101.6 KB |
| `src-constants.tsx` | 1 | 0 | 0 | 476 | 14.7 KB |
| `src-contact.tsx` | 1 | 0 | 0 | 59 | 2.1 KB |
| `src-contexts` | 1 | 0 | 0 | 55 | 1.6 KB |
| `src-cueTimeline` | 8 | 3 | 0 | 1,798 | 84.6 KB |
| `src-data` | 91 | 33 | 0 | 18,682 | 1,002.3 KB |
| `src-datenschutz.tsx` | 1 | 0 | 0 | 54 | 1.8 KB |
| `src-desktopNetworkProxy.ts` | 1 | 0 | 0 | 47 | 2.0 KB |
| `src-docs` | 2 | 0 | 0 | 731 | 48.2 KB |
| `src-docs.tsx` | 1 | 0 | 0 | 201 | 7.4 KB |
| `src-editSound` | 1 | 0 | 0 | 90 | 5.2 KB |
| `src-electron.d.ts` | 1 | 0 | 0 | 575 | 42.5 KB |
| `src-embed-host-demo.ts` | 1 | 0 | 0 | 68 | 2.1 KB |
| `src-embed.tsx` | 1 | 0 | 0 | 16 | 0.4 KB |
| `src-explainer` | 20 | 7 | 0 | 3,549 | 227.3 KB |
| `src-faq.tsx` | 1 | 0 | 0 | 59 | 2.0 KB |
| `src-fx` | 172 | 14 | 1 | 32,032 | 2,326.7 KB |
| `src-hooks` | 10 | 0 | 0 | 1,731 | 78.5 KB |
| `src-i18n` | 15 | 9 | 0 | 1,305 | 67.8 KB |
| `src-index.tsx` | 1 | 0 | 0 | 125 | 6.2 KB |
| `src-knowledge` | 4 | 2 | 0 | 442 | 33.0 KB |
| `src-landing` | 7 | 1 | 0 | 1,134 | 41.4 KB |
| `src-landing-en.tsx` | 1 | 0 | 0 | 10 | 0.3 KB |
| `src-landing-fr.tsx` | 1 | 0 | 0 | 10 | 0.3 KB |
| `src-landing.css` | 1 | 0 | 0 | 3,428 | 64.8 KB |
| `src-landing.tsx` | 1 | 0 | 0 | 10 | 0.3 KB |
| `src-layerSplit` | 7 | 1 | 0 | 844 | 57.9 KB |
| `src-lib` | 1 | 0 | 0 | 25 | 0.7 KB |
| `src-mcp` | 127 | 55 | 0 | 21,183 | 1,313.8 KB |
| `src-media` | 18 | 1 | 1 | 2,301 | 97.6 KB |
| `src-momentEdit` | 4 | 1 | 0 | 489 | 36.1 KB |
| `src-motion` | 15 | 1 | 0 | 1,534 | 119.3 KB |
| `src-multicam` | 5 | 1 | 0 | 654 | 42.7 KB |
| `src-musicVideo` | 9 | 2 | 0 | 1,372 | 96.3 KB |
| `src-playback` | 21 | 6 | 0 | 3,255 | 303.4 KB |
| `src-portal` | 16 | 0 | 0 | 2,589 | 77.6 KB |
| `src-portfolio.tsx` | 1 | 0 | 0 | 109 | 4.1 KB |
| `src-previs` | 8 | 2 | 0 | 1,175 | 56.8 KB |
| `src-pricing.tsx` | 1 | 0 | 0 | 62 | 2.2 KB |
| `src-promo` | 43 | 8 | 0 | 12,857 | 410.8 KB |
| `src-publishing` | 5 | 1 | 0 | 397 | 27.3 KB |
| `src-reel` | 48 | 16 | 0 | 5,424 | 336.6 KB |
| `src-scene` | 13 | 4 | 0 | 1,909 | 105.3 KB |
| `src-scriptgen` | 219 | 79 | 0 | 36,632 | 3,156.6 KB |
| `src-sdk` | 5 | 0 | 0 | 997 | 33.1 KB |
| `src-series` | 129 | 32 | 1 | 12,076 | 835.1 KB |
| `src-services` | 757 | 325 | 10 | 113,351 | 6,035.2 KB |
| `src-services.tsx` | 1 | 0 | 0 | 59 | 2.1 KB |
| `src-setdesign` | 51 | 13 | 0 | 9,763 | 518.6 KB |
| `src-shotdesigner` | 35 | 6 | 0 | 6,887 | 422.3 KB |
| `src-software.tsx` | 1 | 0 | 0 | 59 | 2.0 KB |
| `src-splash` | 14 | 1 | 0 | 1,894 | 81.2 KB |
| `src-styles` | 1 | 0 | 0 | 642 | 29.0 KB |
| `src-takeManager` | 6 | 3 | 0 | 1,143 | 47.3 KB |
| `src-transcriptEdit` | 6 | 2 | 0 | 725 | 47.6 KB |
| `src-types` | 1 | 0 | 0 | 122 | 3.7 KB |
| `src-types.ts` | 1 | 0 | 0 | 2,774 | 88.4 KB |
| `src-utils` | 139 | 63 | 1 | 15,738 | 711.1 KB |
| `src-vite-env.d.ts` | 1 | 0 | 0 | 18 | 0.4 KB |
| `src-vr` | 7 | 2 | 0 | 1,024 | 42.1 KB |
| `src-widerruf.tsx` | 1 | 0 | 0 | 52 | 1.7 KB |
| `tracker` | 7 | 0 | 0 | 2,664 | 1,689.2 KB |
| `tutorials` | 49 | 0 | 0 | 11,785 | 594.5 KB |
| `ws-avatar` | 2 | 0 | 0 | 297 | 19.8 KB |
| `ws-color-pro` | 20 | 2 | 0 | 3,488 | 181.8 KB |
| `ws-cut-pro` | 12 | 3 | 0 | 2,817 | 151.3 KB |
| `ws-edit-pro` | 32 | 9 | 0 | 5,651 | 291.7 KB |
| `ws-export-pro` | 25 | 7 | 0 | 4,180 | 244.3 KB |
| `ws-fusion-ae` | 8 | 1 | 0 | 4,784 | 227.4 KB |
| `ws-fusion-nuke` | 4 | 1 | 0 | 793 | 39.4 KB |
| `ws-fusion-pro` | 12 | 0 | 0 | 3,298 | 169.4 KB |
| `ws-fusion-shared` | 40 | 6 | 0 | 9,743 | 435.9 KB |
| `ws-imageGen` | 4 | 1 | 0 | 602 | 28.5 KB |
| `ws-media-pro` | 6 | 1 | 0 | 2,457 | 136.9 KB |
| `ws-nodes` | 1 | 0 | 0 | 308 | 21.8 KB |
| `ws-photo-pro` | 44 | 15 | 0 | 6,274 | 303.3 KB |
| `ws-project-hub` | 86 | 16 | 0 | 28,550 | 1,977.2 KB |
| `ws-script-generator` | 48 | 1 | 0 | 6,527 | 467.3 KB |
| `ws-set-pro` | 9 | 0 | 0 | 3,365 | 204.6 KB |
| `ws-sound-pro` | 34 | 5 | 0 | 8,563 | 420.7 KB |
| `ws-top` | 67 | 8 | 30 | 53,242 | 2,840.3 KB |
| `ws-upscale-pro` | 13 | 2 | 0 | 3,263 | 154.6 KB |

## 6. Key Files with Line-Level Findings (62 Files)

| File Path | Module | Type | Lines | Key Verified Findings |
|---|---|---|---:|---|
| `api/auth/login.js` | `legacy-api` | `legacy-root-copy` | 8 | Live-exposed demo stub returning hardcoded 'demo-token'. |
| `api/byok/proxy.js` | `legacy-api` | `legacy-root-copy` | 263 | Live-deployed via Vercel (contradicts LEGACY_ROOT_FOLDERS.md); SSRF + redirect auth leak (no redirect:'manual', no DNS IP check). |
| `api/stripe/checkout.ts` | `legacy-api` | `legacy-root-copy` | 237 | Open redirect (unvalidated successUrl/cancelUrl); missing owner/admin role check. |
| `api/usage/record.js` | `legacy-api` | `legacy-root-copy` | 307 | Trusts client-supplied units/rates; stale duplicate rate table; non-atomic balance deduction race. |
| `docs/LEGACY_ROOT_FOLDERS.md` | `docs-active` | `doc` | 27 | Falsely groups live api/ with dead root folders (components/, services/, workspaces/, hooks/, utils/, index.tsx, constants.tsx). |
| `electron/ffmpeg-handler.js` | `electron` | `electron-backend` | 2,365 | 2,364-line FFmpeg engine; inspectVideoStream/prepareVideoProxy skip -protocol_whitelist; resolveSourcePath unguarded file:// fallback; classic renderTimeline skips exportGuard. |
| `electron/local-ai-utils.js` | `electron` | `electron-backend` | 108 | IPv6 ULA check host.startsWith('fd')//'fc' lacks isIP(host)===6 (allows public fcdn.* domains); permits 169.254.* link-local metadata. |
| `electron/local-ai.js` | `electron` | `electron-backend` | 363 | localModels:check/delete/openFolder accept arbitrary paths without assertNotSensitivePath (L300,315,333); stream() leaks sockets on dup id / lacks timeout. |
| `electron/main.js` | `electron` | `electron-backend` | 1,500 | 1,499-line main process; strong sandbox/sender guard; uncaughtException/unhandledRejection only console.error (L122-131); exportStoryboardPdf CSP bypass & predictable tmp filename; noteProjectFolder grants unvalidated agent root. |
| `electron/midjourney-agent.js` | `electron` | `electron-backend` | 1,023 | persist:midjourney window lacks setWindowOpenHandler, will-navigate, setPermissionRequestHandler. |
| `electron/ofx/registerOfxIpc.js` | `electron` | `electron-backend` | 197 | ofx:bake trusts caller-supplied ffmpegPath/input/output/bundlePath (L150-156); macOS-only binary. |
| `electron/reel-ipc.js` | `electron` | `electron-backend` | 201 | Leaks partial .rendering.mp4 on error/cancel (L172-194); missing audio/flac extension. |
| `electron/secure-network-proxy.js` | `electron` | `electron-backend` | 256 | Non-constant-time token compare (L161); unbounded temp upload body (L179); broad cloud HOST_SUFFIXES (L41-52). |
| `electron/studio-mcp-server.js` | `electron` | `electron-backend` | 640 | resolveFileArgs lacks sensitive-paths check (L91-106); labelForClient receives object instead of name (L427). |
| `packages/storyboard-embed-sdk/src/index.ts` | `packages` | `sdk-package` | 241 | postMessage origin/token bypasses (omitting token passes check, no event.source check); 'library' vs 'worldbuilding' schema drift. |
| `server/byok/vault.js` | `server` | `hosted-server` | 119 | AES-256-GCM key via bare SHA-256 (no KDF/salt); URL allowlist omits port/cred rejection. |
| `src/App.tsx` | `src-App.tsx` | `frontend-source` | 11,069 | 11,068-line shell monolith; recentProjects capped at 8 (L3358,3398); stale close-project reset; LOCAL_AI spoofed sidebar; uncommitted APP-1147 held() missing paths arg (L9926). |
| `src/components/AIAssistant.tsx` | `src-components` | `frontend-source` | 1,334 | Unbounded while(true) tool loop (L701); onScroll writes entire store + base64 images to localStorage on every scroll event (L1185); checks !apiKeyReady instead of !geminiKeyReady. |
| `src/fx/effects/photorealizer/model.ts` | `src-fx` | `frontend-source` | 78 | Confirmed CoreML mask provider stub (L11); constant default masks. |
| `src/media/exr/exrCompression.ts` | `src-media` | `frontend-source` | 267 | PIZ, B44(A), DWAA/DWAB not implemented in custom codec (L3); fallback drops UINT & non-RGBA AOVs; unrevoked LRU blob leak (exrLoader.ts:128). |
| `src/series/SeasonRunStep.tsx` | `src-series` | `frontend-source` | 191 | Uncommitted APP-1147 bug: calls held() with no paths (L133), stop() skips autonomous.stop() when running (L138). |
| `src/services/errorLog.ts` | `src-services` | `frontend-source` | 94 | Duplicate redactSecrets stronger than electron/redactSecrets.js; substring sameFailure dedupe can swallow unrelated errors & keep shorter text. |
| `src/services/geminiService.ts` | `src-services` | `frontend-source` | 4,831 | 4,831-line monolith; 0 byokProxy, 0 providerFetch, 0 classifyFailure, only 10 recordUsage across 65 exports. |
| `src/services/modelCapabilityRegistry.ts` | `src-services` | `frontend-source` | 502 | Mutates readonly MODEL_CAPABILITY_RECORDS export at import time across 11 call sites; 15/18 static records not-verified. |
| `src/services/projectService.ts` | `src-services` | `frontend-source` | 1,964 | 1,963-line persistence engine; silently drops categorizedMoodboard.connectors on save/load (L1284-1287,1823-1831); projectSchema.ts omits cueTimeline/choreography/auteurScript from KNOWN_PROJECT_KEYS. |
| `src/services/promptCompiler.ts` | `src-services` | `frontend-source` | 66 | Unified compilePrompt has only 1 caller (src/series/scenePrompt.ts) despite 104 separate prompt builders. |
| `src/services/promptModeration.ts` | `src-services` | `frontend-source` | 79 | Duplicate restrictive moderation engine (Midjourney only); Level 2 deletes whole sentences matching risky words. |
| `src/services/providerFailure.ts` | `src-services` | `frontend-source` | 149 | Unified classifyFailure/withProviderRetry has 0 imports across all 24 provider files. |
| `src/services/secretStorage.ts` | `src-services` | `frontend-source` | 143 | Monkey-patches Storage.prototype; secrets readable in renderer when managed mode off; misses local_models_settings_v1 hfToken. |
| `src/services/spendGuard.ts` | `src-services` | `frontend-source` | 100 | In-memory session counters, fail-open when maxCost>0 and unpriced (L75-79), incompatible key namespaces across callers. |
| `src/services/wordRules.ts` | `src-services` | `frontend-source` | 84 | Starter rows alter dramatic meaning (injured child->resting child, desperate child->hopeful child); empty-replacement crime/hate words still block unattended runs. |
| `src/utils/usageCost.ts` | `src-utils` | `frontend-source` | 202 | Confirmed bug: summarizeByScene (L132) omits NO_GENERAL_RATE check, breaking invariant with summarizeUsage (L49). |
| `src/workspaces/AnalysisWorkspace.tsx` | `ws-top` | `frontend-source` | 1,095 | Only 2/5 tabs have MCP tools; reads analysis model IDs only on mount (drifts on analysis_set_models). |
| `src/workspaces/AssetLibraryWorkspace.tsx` | `ws-top` | `frontend-source` | 674 | Duplicates useLibraryAssets.ts mappers; sort='recent' is no-op (L291); unvalidated pack URLs (L435,504); uncaught localStorage quota throw. |
| `src/workspaces/AuteurScriptStudioWorkspace.tsx` | `ws-top` | `frontend-source` | 589 | Disconnected from project (void shotPrompts; void storyBibleScript L508-509); unconfirmed Library delete (L267); premature spend recording in useAuteurStudio.ts. |
| `src/workspaces/AvatarWorkspace.tsx` | `ws-top` | `frontend-source` | 848 | Main talking-avatar tab skips LikenessConsentCard, wordRulesGate, spendGuard; SwapTab.tsx:63 revokes caller seed blob URL on unmount; base64 portraits in state. |
| `src/workspaces/BulkQueueWorkspace.tsx` | `ws-top` | `frontend-source` | 369 | Solid virtualized batch runner; missing wordRulesGate; 4 false-ready preflight routes; hardcoded 1000 msg vs 5000 project cap; non-null assertion crash risk (bulkQueueRunner.ts:168). |
| `src/workspaces/ChoreographySketchbookWorkspace.tsx` | `ws-top` | `frontend-source` | 649 | 4th 3D camera workspace; inline base64 .glb up to 15 MB (~20 MB JSON) in project.json; MP4 saved to auto-pruned playback cache. |
| `src/workspaces/CompositingWorkspace.tsx` | `ws-top` | `frontend-source` | 1,657 | Two parallel comp stacks (modern Fusion/AE/Nuke CompShell + duplicate legacy ReactFlow Natron panels); Depth Anything V2 fetched from HF without SRI. |
| `src/workspaces/DesignWorkspace.tsx` | `ws-top` | `frontend-source` | 815 | No undo/redo or template-overwrite confirm; generateLayer skips spendGuard/wordRulesGate; rotation-blind resize; imageAssets capped at 24. |
| `src/workspaces/EditWorkspace.tsx` | `ws-top` | `frontend-source` | 2,771 | 2,770-line NLE shell; shares playback/compositor.ts with render cache; Ctrl+K collision with command palette. |
| `src/workspaces/ImageGenerationWorkspace.tsx` | `ws-top` | `frontend-source` | 5,744 | 5,743-line monolith; Auto billing bypass (L2600-2603); double prompt shaping (L1218,2647); modelId used instead of resolvedModelId (L2784,3201); qwen-max-fal-edit calls misnamed editImageWithFalQwenMultiAngle (L2934, omits qwenMaxAspectRatio, 1-ref cap); handleReuse compounds modifiers; blob URLs in localStorage history. |
| `src/workspaces/MicrodramaWorkspace.tsx` | `ws-top` | `frontend-source` | 826 | Default activeTab points to 'series' redirect stub (L193,353); mobile audio tab is notes-only; unused props from App.tsx. |
| `src/workspaces/MoodboardWorkspace.tsx` | `ws-top` | `frontend-source` | 1,299 | Silent hiding of legacy storyBible.moodboard on first edit (L161); double wheel listener (L711,736); broken sidebar drag-drop (L949); invalid nested button (L959); no undo/redo. |
| `src/workspaces/NodeWorkspace.tsx` | `ws-top` | `frontend-source` | 4,761 | 4,760-line ReactFlow monolith; Sampler node is pass-through placeholder (L3234-3244); output/filter/chroma/blend port-type vs executor mismatch throws at runtime; zero wordRulesGate/spendGuard in execution. |
| `src/workspaces/OutfitWorkspace.tsx` | `ws-top` | `frontend-source` | 355 | Orphaned/unreachable standalone route (missing from nav & uiModes); superseded by ConceptPhase. |
| `src/workspaces/PhotoWorkspace.tsx` | `ws-top` | `frontend-source` | 3,379 | 3,378-line layer editor; 1.6 GB HISTORY_BYTE_BUDGET (L133); JSON.stringify cache key & sync getImageData per adjustment layer; unrevoked blob URLs (L969,1524). |
| `src/workspaces/PluginsWorkspace.tsx` | `ws-top` | `frontend-source` | 392 | installPlugin skips SHA-256 verification (pluginService.ts:357-370); unvalidated manifest URL schemes; full CubeLut float arrays in localStorage; updatePlugin drops branch. |
| `src/workspaces/PrevisWorkspace.tsx` | `ws-top` | `frontend-source` | 474 | Disconnected PrevisState (+Z yaw, tuple coords); Mixamo FBX/GLB base64 in project.json; uncontrolled defaultValue camera-move select (L396); GPU leaks & rAF-free 30 Hz setTimeout. |
| `src/workspaces/ProjectHubWorkspace.tsx` | `ws-top` | `frontend-source` | 6,039 | 6,038-line hub monolith; dead !teamMode branch (L5624); 4,158 duplicated unused import lines across 10 *Phase.tsx files. |
| `src/workspaces/ReviewWorkspace.tsx` | `ws-top` | `frontend-source` | 762 | Missing app-page-scroll; unrendered legacy ReviewData fields (reviewSets, variants, comments, decisions, tasks); review_get_annotation_image broken by shortenDataUrls. |
| `src/workspaces/SceneWallWorkspace.tsx` | `ws-top` | `frontend-source` | 965 | Standalone SCENE_WALL route dead (leftover guards App.tsx:1309,3497); live mount inside ProjectHub scene_wall phase; O(N log N) rebalanceOrders on every text keystroke. |
| `src/workspaces/ScriptCueTimelineWorkspace.tsx` | `ws-top` | `frontend-source` | 750 | Persists unrevoked dead blob: URL in project.json (L160); reads videoRef.current.duration during render (L154); MatchReportPanel records spend pre-response. |
| `src/workspaces/ScriptFlowWorkspace.tsx` | `ws-top` | `frontend-source` | 670 | Ignores configured pipelineTextService (hardcodes generateTextWithGemini3Pro L80); global localStorage split-brain across projects (L59-64); sceneNumber collision on append. |
| `src/workspaces/SetDesignWorkspace.tsx` | `ws-top` | `frontend-source` | 3,282 | 3,281-line Classic tab bypasses setDesignBus undo/redo; stale async AI Director overwrite; blob URL revoke kills saved media; Python injection + missing Y->Z in buildBlenderImportScript (L1495-1536); spot/area lights downgraded. |
| `src/workspaces/ShotTakeManagerWorkspace.tsx` | `ws-top` | `frontend-source` | 821 | Unique UI for archived* takes & shotManagerNote; multi-download loop blocked by browsers (L612); duplicate shotNumber overwrite in Markdown report. |
| `src/workspaces/SoundWorkspace.tsx` | `ws-top` | `frontend-source` | 240 | Pro DAW (Fairlight/Pro Tools/Studio); remoteAudioMasteringProvider.ts is stub; handleGenerate & handleDemucs skip spendGuard; unregistered blob URLs in sonauto/sonilo. |
| `src/workspaces/TeamWorkspace.tsx` | `ws-top` | `frontend-source` | 74 | Mounts full 6,038-line ProjectHubWorkspace just to display TeamPhase; labels recent projects as shared spaces without sync check. |
| `src/workspaces/UpscaleWorkspace.tsx` | `ws-top` | `frontend-source` | 831 | Silent localStorage mock mode (avpe.upscalePro.mock); GPU grain skipped >4096 px; CPU unsharpMask freezes UI up to 40 MP; blob URL leaks (upscaleRuntime.ts:310,448). |
| `src/workspaces/VideoGenerationWorkspace.tsx` | `ws-top` | `frontend-source` | 3,067 | 3,066-line monolith; no persistent history; Auto billing bypass (L1217) & hides ref controls (L801-811); eager base64 of MP4 motion ref; grok-video drops local files (L1608); Veo discards extra element images. |
| `src/workspaces/VoiceStudioWorkspace.tsx` | `ws-top` | `frontend-source` | 1,962 | Deepest generator (9 engines, consent enforced, 300MB self-healing IDB cache); missing sarvam label in characterVoice.ts; missing spendGuard. |
| `src/workspaces/WorldGenerationWorkspace.tsx` | `ws-top` | `frontend-source` | 574 | World Labs only; multi-image mode unwired in UI; Splat->Mesh disabled stub; .glb/.spz tagged type:'image'; unsandboxed iframe (L521); unchecked window.open (L435); BYOK proxy blocked. |

## 7. Complete Per-File Traceability

Every one of the **5,499** project-owned files (including `path`, `fileType`, `ext`, `module`, `lines`, `sizeBytes`, `gitStatus`, `analysisStatus`, `findings`, `moduleDependencies`, and `exclusionReason`) is persisted in [`repository-coverage.json`](repository-coverage.json) and validated in [`29-FINAL-COVERAGE-AND-VALIDATION-REPORT.md`](29-FINAL-COVERAGE-AND-VALIDATION-REPORT.md).
