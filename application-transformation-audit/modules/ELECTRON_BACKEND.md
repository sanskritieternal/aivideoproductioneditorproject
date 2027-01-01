# ELECTRON_BACKEND — Main Process, Security Guards, Local Agents & Media Handlers

<!-- Module audit | Feature IDs: F-001, F-002, F-028, F-093, F-095, F-096, F-097, F-098, F-099, F-100 | Priority: P0 -->

## 1. Current purpose
Provides the desktop runtime boundary for AI Video Production Editor (`4.0.18`): sandboxed window creation, IPC sender enforcement, OS-encrypted secret storage, HTTPS egress proxying with DNS pinning, local MCP server, ACP local agent spawning, LAN/local model bridge, Midjourney browser automation, FFmpeg timeline/delivery/playback rendering, storyboard PDF export, and safe project folder deletion.

## 2. Entry points & file inventory
- `electron/main.js` (1,499L) — app lifecycle, window sandbox (`L162-167`), crash handlers (`L122-126`), OFX registration (`L964`), storyboard PDF IPC (`L1018-1105`), `localAgents:setPolicy` IPC (`L1169`).
- `electron/preload.js` (451L) — `contextBridge.exposeInMainWorld('electron', …)` (`L3`), secrets (`L29-36`), PDF export (`L79`), `playbackRender` (`L125-128`), `ofx` (`L255`).
- `electron/ipc-sender-guard.js` (17L) — wraps `ipcMain.handle`/`on` to require `event.sender === contents && event.senderFrame === contents.mainFrame`.
- `electron/secure-network-proxy.js` (255L), `electron/secret-store.js` (102L), `electron/key-injection.js` (103L), `electron/redactSecrets.js` (8L).
- `electron/studio-mcp-server.js` (639L), `electron/local-agents.js` (529L), `electron/local-ai.js` (362L), `electron/local-ai-utils.js` (107L), `electron/midjourney-agent.js` (1,022L).
- `electron/ffmpeg-handler.js` (2,364L), `electron/export-settings.js` (648L), `electron/trash-guard.js` (45L), `electron/playback-render.js` (192L).

## 3. Current architecture & runtime flow
Renderer code invokes whitelisted methods on `window.electron`; `ipc-sender-guard.js:1-15` validates sender identity before dispatching to main-process handlers. Remote AI HTTP traffic crosses the loopback bridge in `secure-network-proxy.js:146-255` (`127.0.0.1` ephemeral port, `x-studio-proxy-token`), optionally injecting real keys from `secret-store.js` via `key-injection.js:57`. Local model hubs and model downloads go through `local-ai.js:344-353`, while external coding CLIs (`claude-code`, `codex`, `gemini-cli`) communicate over stdio ACP via `local-agents.js:27-56,180-245`. Rendering invokes bundled `ffmpeg-static` through `ffmpeg-handler.js` and `playback-render.js`.

## 4. Feature inventory & registry IDs
- `F-001` (KEEP, P0): Sandbox shell (`sandbox: true`, `nodeIntegration: false`, `contextIsolation: true`) + IPC sender guard.
- `F-002` (IMPROVE, P0): Crash/diagnostics logging (`main.js:122-126`).
- `F-028` (IMPROVE, P0): Local AI bridge, ComfyUI/Ollama proxy, model downloader (`local-ai.js`, `local-ai-utils.js`).
- `F-093` (IMPROVE, P0): Studio MCP server (`127.0.0.1` bearer token + `/api` REST bridge + builtin UI capture tools).
- `F-095` (EXPAND, P0): Secret store (`safeStorage`) & opt-in managed key-injection proxy.
- `F-096` (IMPROVE, P0): FFmpeg timeline render, proxy generation, delivery guard (`export-guard.js`).
- `F-097` (IMPROVE, P0): Storyboard PDF export hidden `BrowserWindow` (`main.js:1018-1105`).
- `F-098` (IMPROVE, P0): Local ACP agents (`local-agents.js`, `main.js:423,429,544,1169`).
- `F-099` (IMPROVE, P0): Midjourney browser agent (`persist:midjourney`, CDP network tap).
- `F-100` (CENTRALIZE, P0): Unified secret redaction utility (`redactSecrets.js` vs renderer duplicates).

## 5. Key dependencies & callers
Depends on Node built-ins (`http`, `fs`, `child_process`, `crypto`), `electron` (`safeStorage`, `BrowserWindow`, `dialog`, `shell`, `ipcMain`), `ipaddr.js`, `undici`, `ffmpeg-static`, `fluent-ffmpeg`. Callers are renderer services via `window.electron` (`src/services/secretStorage.ts`, `src/services/localModelService.ts`, `src/services/localAgentsService.ts`, `src/services/midjourneyAgentService.ts`) plus external MCP clients connecting via `~/.ai-video-production-editor/studio-connect.json` (`studio-mcp-server.js:9`).

## 6. Data structures, storage & persistence
- `secret-store.js:20-95`: OS-encrypted (`safeStorage.encryptString` base64) JSON blob on disk; entries undecryptable across machines are skipped (`L58`).
- `studio-mcp-server.js`: in-memory `sessions` map (capped at 200 entries, `L517`), `pendingCalls` map, `activity` log, `tools` array.
- `local-agents.js`: in-memory `sessions` map (`permissionPolicy` defaults to `'ask'`, `L181`), approved roots persisted via `rootsStore()`, activity log via `activityLog()`.
- `playback-render.js:76`: in-memory `sessions` map streaming JPEG stdin to `.part` MP4 files.
- `ffmpeg-handler.js:681`: unbounded in-memory `videoStreamInfoCache` `Map`.

## 7. External integrations & IPC/network surfaces
- Loopback HTTP proxy (`/fetch`) in `secure-network-proxy.js:150-245` with `Access-Control-Allow-Origin: *` and `Access-Control-Allow-Private-Network: true`.
- Loopback MCP/REST server in `studio-mcp-server.js:8-9,477,535` (unauthenticated `/api/health`; bearer-gated `/api/tools`, MCP JSON-RPC).
- LAN/local HTTP bridge in `local-ai.js:44,120,344-353` plus HTTPS downloads from `huggingface.co`, `hf.co`, `modelscope.cn`, `civitai.com`, `github.com` (`local-ai-utils.js:35`).
- Child-process spawns: FFmpeg (`playback-render.js:26`, `ffmpeg-handler.js:683`), ACP CLI/adapters (`local-agents.js:215-225`), Midjourney Chromium session (`midjourney-agent.js:62`).

## 8. Security, privacy & trust boundaries
- **Proxy token comparison** (`secure-network-proxy.js:161`): uses `!==` instead of `crypto.timingSafeEqual`.
- **Unbounded upload body** (`secure-network-proxy.js:178-179`): `pipeline(request, fs.createWriteStream(uploadPath))` writes arbitrarily large request bodies to temp disk with no byte limit.
- **Broad `HOST_SUFFIXES`** (`secure-network-proxy.js:41-52`): allows `.amazonaws.com`, `.cloudfront.net`, `.cloudflarestorage.com`, `.githubusercontent.com`, `.googleapis.com` — broad multi-tenant suffixes weakened as SSRF egress allowlists.
- **Key-injection coverage gap** (`key-injection.js:19-39`): `RULES` covers 19 secret names, missing 12+ provider/service keys referenced elsewhere (e.g., OpenAI, Anthropic, OpenRouter, DeepSeek, Hugging Face, MiniMax, Deepgram, Supabase/OAuth tokens). Managed mode is also opt-in (`L3`).
- **Narrow `redactSecrets`** (`electron/redactSecrets.js:5-6`): strips only `[?&](key|token|access_token|api_key|apikey|auth)=` query params; misses `Authorization: Bearer`, JSON/KV secrets, and provider prefixes (`sk-`, `r8_`, `hf_`, `AIza`, `fal`, `ghp_`, `xai-`).
- **Local-AI SSRF & arbitrary delete** (`local-ai-utils.js:13,31`; `local-ai.js:314-319`): `isAllowedLocalUrl` permits `169.254.*` (cloud metadata link-local) and checks `host.startsWith('fd') || host.startsWith('fc')` without verifying `isIP(host) === 6`, matching public domains like `fd.example.com` / `fc-host.com`; `localModels:delete` accepts any renderer-supplied `root` without checking sensitive roots.
- **Local agents policy escalation** (`local-agents.js:68,496-502`; `main.js:423,429,544,1169`): `localAgents:setPolicy` switches running sessions to `'allow'` with no native confirmation dialog; `noteProjectFolder` accepts any absolute path without sensitive-root checks.
- **Midjourney isolation** (`midjourney-agent.js:62-78,522-528,645-668`): `persist:midjourney` window omits `setWindowOpenHandler`, `will-navigate`, and `setPermissionRequestHandler`; `persist()` joins unvalidated `job.folderPath`; CDP debugger stays attached while idle.
- **MCP file bridge** (`studio-mcp-server.js:91-106,162`): `resolveFileArgs` converts arbitrary existing local paths on matching keys to `file://` URLs with no `sensitive-paths.js` check; `readBody` allows up to 200 MB (`L162`).
- **PDF export** (`main.js:1045-1066`): injects CSP `<meta>` only if `<head>` or `<html>` matches (`L1046-1048`); omits explicit `nodeIntegration: false` (relies on `sandbox: true` default); writes temp file with `Date.now()` instead of `fs.mkdtemp` (`L1049`).

## 9. Correctness bugs & broken paths
- `studio-mcp-server.js:427`: passes `sessions.get(context.sessionId) || null` (an object `{ name, contextId }` stored at `L407`) directly to `labelForClient(name)` (`L47-51`), instead of `.name`. `RegExp.prototype.test` coerces the object to `"[object Object]"`, logging the raw object as client label.
- `export-settings.js:575-580`: `fileStem()` allows `.` characters (`[^a-z0-9._ -]+`), so crafted names like `..` pass through sanitization into `path.join(dir, stem)`.
- `ffmpeg-handler.js:330-337`: `resolveSourcePath` falls through from contained `mediaItem.path` to unvalidated `file://` `mediaItem.url`/`sourceUrl`; `inspectVideoStream` (`L681-695`) runs `ffmpeg -i` without `-protocol_whitelist`.
- `midjourney-agent.js:645-668`: CDP `Network.loadingFinished` stores unbounded `pending` entries if response bodies fail before finish.

## 10. Performance, limits & resource management
- `ffmpeg-handler.js:681`: `videoStreamInfoCache` `Map` has no eviction cap or mtime invalidation.
- `secure-network-proxy.js:178-179`: no upload byte limit or disk-space check before buffering POST/PUT bodies to `os.tmpdir()`.
- `studio-mcp-server.js:162`: 200 MB body cap allows large RAM spikes in `Buffer.concat(chunks)`.
- `playback-render.js:76`: verify session concurrency cap so stalled renderer loops cannot spawn unlimited `ffmpeg` processes.
- `main.js:1049`: `storyboard-export-${Date.now()}.html` risks filename collisions on concurrent exports.

## 11. Error handling, retries & observability
`main.js:122-126` hooks `uncaughtException` and `unhandledRejection` into diagnostics logging (`F-002`). `secure-network-proxy.js:230-236` properly closes upload streams (`closeStream`, APP-207) and removes temp dirs in `finally`. `studio-mcp-server.js:146` surfaces clear timeout causes when renderer dialogs block IPC. However, `electron/redactSecrets.js:5-6` misses most credential formats before writing to `diagnostics.log`, and `local-agents.js` logs decisions only per-session in memory/activity file without central audit signing (`F-128`).

## 12. Cost, billing & spend-guard implications
`studio-mcp-server.js:177` warns MCP agents only in prompt instructions ("say what you are about to generate before large batches") rather than enforcing a main-process spend reservation. Key injection (`key-injection.js`) protects credentials from exfiltration but does not track per-provider quota or token spend. Unbounded proxy uploads or runaway Midjourney/ACP loops risk silent provider spend.

## 13. Duplication, overlap & drift
Secret redaction is duplicated across at least four implementations (`F-100`): `electron/redactSecrets.js:5-6`, `src/services/errorLog.ts:21-25`, `src/services/veoStudioImage.ts:25,51`, and `src/services/visionReviewProviders.ts:151`. Both `secure-network-proxy.js:16-52` and `key-injection.js:19-39` maintain separate provider host allowlists that drift apart.

## 14. Documentation & contract drift
`electron/key-injection.js:10-12` accurately documents body/IPC exclusions, yet Settings UI and security summaries imply stronger isolation when managed mode is opt-in and 12+ keys are absent. `studio-mcp-server.js:90` comment still states `(webSecurity is off for local media)` while `main.js:162-167` hardens the main window; verify current `webSecurity` setting.

## 15. Test coverage & verification gaps
`electron/` includes unit tests (`studio-mcp-server.test.js`, `agent-connect.test.js`, FFmpeg filter tests), but gaps remain around: non-constant-time proxy token tests, `secure-network-proxy` body-cap exhaustion, `local-ai-utils` IPv6/link-local adversarial hostnames (`fd.evil.com`, `169.254.169.254`), `localModels:delete` sensitive-path rejection, `studio-mcp-server` builtin tool `labelForClient` logging, `export-settings` `fileStem('..')`, and `midjourney-agent` navigation denial.

## 16. CI, build & release coverage
`scripts/build-main.js:19` bundles `main.js`, `preload.js`, `studio-mcp-stdio.js`, and worker entries into `dist-electron/` (see `BUILD_RELEASE.md`). `pr-checks.yml:19,47` runs `npm test` on Ubuntu and Windows, which executes `electron/*.test.js` including FFmpeg tests via `ffmpeg-static`. No dedicated SAST/secret-redaction or Electron fuse audit runs in CI.

## 17. Compatibility & migration risks
Tightening `HOST_SUFFIXES` in `secure-network-proxy.js:41-52` could break signed S3/GCS/Cloudflare media redirects if dynamic redirect hosts are not explicitly enumerated or user-approved via `approvedHosts`. Making managed key-injection default requires updating providers that send keys in JSON bodies rather than headers/query strings. Blocking `169.254.*` must not break legitimate LAN `192.168.*`/`10.*`/`172.16-31.*` Ollama/ComfyUI setups.

## 18. Missing capabilities & industry gaps
Lacks unified cross-process secret redaction, Electron Fuses hardening, main-process spend enforcement for MCP/ACP calls, OS-level filesystem sandboxing for third-party OpenFX (`F-133`), and signed immutable audit logs for agent/export actions (`F-128`).

## 19. Recommended target architecture
Consolidate provider host metadata into one generated manifest feeding both `secure-network-proxy.js` and `key-injection.js`. Share one `redactSecrets` module between main and renderer (`F-100`). Route all file-path IPC (`resolveFileArgs`, `localModels:delete`, `noteProjectFolder`, `midjourney.persist`, `resolveSourcePath`) through `sensitive-paths.js` + `trash-guard.js`. Enforce strict `BrowserWindow` lockdown helper on every secondary window (`pdfWindow`, `midjourney` window).

## 20. Consolidation & decoupling plan
1. Extract `shared/redactSecrets.cjs` (or dual ESM/CJS helper) and delete the 3 renderer duplicates.
2. Add a single `validateFilesystemTarget(p, roots)` helper used by `studio-mcp-server.js`, `local-ai.js`, `local-agents.js`, `midjourney-agent.js`, and `ffmpeg-handler.js`.
3. Derive `key-injection.js` `RULES` and `secure-network-proxy.js` exact hosts from one provider manifest.
4. Decompose `ffmpeg-handler.js` (2,364L) into `probe`, `proxy`, `filtergraph`, and `delivery` sub-modules.

## 21. UX / operator / developer experience impact
Adding a native confirmation dialog for `localAgents:setPolicy('allow')` prevents silent escalation while remaining one click for trusted workflows. Fixing `labelForClient` restores legible MCP activity rows in the UI. Rejecting `169.254.*` and fake `fd*` hostnames produces explicit error text instead of confusing network hangs.

## 22. AI & agent integration opportunities
Once `local-agents.js` and `studio-mcp-server.js` enforce path containment, native approval for `'allow'` policy, and main-process spend reservations, multi-agent studio orchestration (`F-121`) can safely delegate parallel shot/export tasks without trusting agent prompts for security boundaries.

## 23. Concrete acceptance criteria
- `secure-network-proxy.js`: `crypto.timingSafeEqual` token check, configurable upload byte cap returning `413`, narrowed `HOST_SUFFIXES`, header stripping verified on cross-origin redirects.
- `key-injection.js`: covers all integrated providers; managed mode documented and opt-out gated by native dialog.
- `local-ai-utils.js`: `isIP(host) === 6` before checking `fc`/`fd`, blocks `169.254.0.0/16`; `localModels:delete` checks `sensitive-paths.js` and rejects drive/home/app roots.
- `local-agents.js`: native dialog required for `setPolicy('allow')`; `noteProjectFolder` validates sensitive roots.
- `studio-mcp-server.js`: `resolveFileArgs` checks `sensitive-paths.js`; `L427` passes `session.name`; body cap reduced (e.g., 16–32 MB) with rate limiting.
- `midjourney-agent.js`: `setWindowOpenHandler`, `will-navigate`, `setPermissionRequestHandler` installed; `job.folderPath` validated; CDP detached when idle.
- `ffmpeg-handler.js` & `export-settings.js`: `-protocol_whitelist` on `inspectVideoStream`/`prepareVideoProxy`, bounded LRU `videoStreamInfoCache`, `fileStem('..')` rejected, classic `renderTimeline` invokes `exportGuard`.
- `main.js:1018-1105`: unconditional CSP wrapper, `fs.mkdtemp`, explicit `nodeIntegration: false`.
- `trash-guard.js`: reused by all destructive folder operations.

## 24. Verification & proof plan
Add `node --test` cases for every security guard: `timingSafeEqual` mismatch, oversized proxy upload (`413`), `fd.evil.com` & `169.254.169.254` rejection, `localModels:delete` outside approved root, `labelForClient` on builtin MCP tool call, `fileStem('..')` normalization, `sensitive-paths` rejection in `resolveFileArgs` and `noteProjectFolder`, and CSP presence on headless HTML lacking `<head>`.

## 25. Dependencies, blockers & open owner questions
- Confirm acceptable max upload body size for `secure-network-proxy.js` (e.g., 100 MB vs 256 MB for video-to-video endpoints).
- Confirm exact CDN redirect domains needed after tightening `.amazonaws.com`/`.cloudfront.net`/`.cloudflarestorage.com`.
- Align `F-128` (signed audit log) and `F-133` (Windows/Linux OFX host) scheduling.

## 26. Implementation priority
**P0 (immediate security hardening)** — fix `local-ai-utils.js` SSRF + `localModels:delete`, `secure-network-proxy.js` token/body-cap/suffixes, `local-agents.js` `setPolicy('allow')` dialog + `noteProjectFolder`, `midjourney-agent.js` window isolation + `folderPath`, `studio-mcp-server.js` `resolveFileArgs` + `labelForClient` (`L427`), `main.js` PDF sandbox, `ffmpeg-handler.js` `-protocol_whitelist` + `fileStem('..')`, and `F-100` unified `redactSecrets`. Key-injection expansion follows immediately as P0/P1.
