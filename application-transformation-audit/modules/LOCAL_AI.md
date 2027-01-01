# Module Audit: `LOCAL_AI` — Local Models, ComfyUI, Draw Things & Local LLMs

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented · IMPROVE · P0**

## 1. Current purpose
Local/offline AI runtime settings and execution bridge covering Ollama/LM Studio/OpenAI-compatible text LLMs, one-click resumable Hugging Face open-weights downloads for ComfyUI, and Apple Silicon Draw Things probing (`src/components/LocalAiSections.tsx:1-543`, `src/services/localModelService.ts:1-348`, `src/services/localLlmService.ts:1-587`, `electron/local-ai.js:1-362`, `electron/local-ai-utils.js:1-107`).

## 2. Current architecture
- **Navigation redirect:** `LOCAL_AI` remains in `workspaceNav.ts:75` and `uiModes.ts`, but `App.tsx:911, 2486` redirects clicks straight to `openSettingsAt('local')` (highlighting sidebar via `localAiShown ? 'LOCAL_AI' : activeWorkspace` at `App.tsx:10583, 10817`), rendering `LocalAiSections.tsx` (`543L`) with 3 tabs: `TextModelsPanel`, `ImageModelsPanel`, `DrawThingsPanel`.
- **Services:** `localLlmService.ts` (`587L`) translates Gemini `generateContent` requests to OpenAI-compatible chat completions (`withLocalLlm`, `L565`) via Electron IPC or `fetch`. `localModelService.ts` (`348L`) manages settings (`local_models_settings_v1`, `L16`), Hugging Face downloads, missing-node checks, and ComfyUI execution (`runLocalModelInner`).
- **Electron bridge (`electron/local-ai.js`, `362L` + `local-ai-utils.js`, `107L`):** exposes `localAi:request|stream|cancelStream|downloadVeoVideo` and `localModels:download|cancel|check|delete|pickFolder|openFolder` (`L347-353`).

## 3. Existing functionality
- Probe local LLM servers, list models, pull/delete Ollama models with NDJSON progress streaming, test prompt, display global `pipelineTextService` selection (`LocalAiSections.tsx:76-267`).
- Pick ComfyUI `models` folder, check installed/partial bytes, download resumable `.part` files from allowed hubs (`huggingface.co`, `hf.co`, `modelscope.cn`, `civitai.com`, `github.com`), remove unshared model files, run local image/video workflows through ComfyUI API (`localModelService.ts:119-330`).
- Configure and probe Draw Things HTTP server on port 7860 (`LocalAiSections.tsx:480-516`).
- Single transient retry (`ECONNRESET`/`ECONNREFUSED`/`EPIPE`/`EAI_AGAIN`) in `electron/local-ai.js:40, 100-110`.

## 4. Implementation status
- **Partially implemented** — `F-028` (*Local AI Models, ComfyUI & CLI Agents*, **IMPROVE**, **P0**, target: *Local AI Runtime*).

## 5. User workflows
- Open `Local AI` (Settings → On this computer) → probe/pull Ollama or LM Studio model → choose global model in AI Providers/Models.
- Set ComfyUI `models` folder + optional HF token (gated models) → download open-weights checkpoint/VAE/enhancer → select in `Images`/`Video`.
- Mac/iPad users enable Draw Things HTTP API and verify connectivity.

## 6. Technical dependencies
- `electron/local-ai.js`, `electron/local-ai-utils.js`, `electron/veo-video-download.js`, `comfyUiService.ts`, `drawThingsService.ts`, `localWorkflowFill.ts`, `localModelCatalog.ts`, `pipelineTextService.ts`, `taskCenter.ts`, `customEndpoints.ts`, `endpointRunner.ts`.

## 7. Data dependencies
- `localStorage`: `local_models_settings_v1` (**contains plaintext `hfToken`**, `localModelService.ts:16-41`), `local_llm_config_v1` (`localLlmService.ts:36`), `comfyui_config_v1` (`localModelService.ts:17`).
- Disk: user-chosen ComfyUI `models/` folder (`.part` resumable downloads renamed on completion).
- Optional external hosts: `huggingface.co`, `hf.co`, `modelscope.cn`, `civitai.com`, `github.com`.

## 8. Integration points
- Embedded inside Settings (`openSettingsAt('local')`, `App.tsx:911, 2486`).
- Consumed by `IMAGE_GEN`, `VIDEO_GEN`, `ProjectHub`, and `withLocalLlm` Gemini fallback/override pipeline.
- Related sibling: `electron/local-agents.js` (ACP CLI agents: Claude Code, Codex, Gemini CLI).

## 9. Existing limitations
- **P0 SSRF bypass (`electron/local-ai-utils.js:13, 31`):**
  1. `L31`: `host.startsWith('fd') || host.startsWith('fc')` runs on **arbitrary strings without checking `net.isIP(host) === 6`**, allowing public internet domains starting with `fd` or `fc` (e.g. `fd.evil.com`, `fc2.com`) through the local-only IPC proxy!
  2. `L13`: `/^169\.254\./` is listed inside `PRIVATE_V4`, exposing cloud/link-local metadata endpoints (`169.254.169.254`) to the un-CORSed main-process proxy!
- **P0 Missing sensitive-path & symlink guards (`electron/local-ai.js:218, 304, 317, 333-353`):** `localModels:download|check|delete` rely only on string-based `resolveInsideRoot` (`path.resolve`) without calling `sensitiveReadReason` or `fs.realpathSync` — allowing operations against sensitive OS/app folders or symlink escapes inside `root`. `openFolder` (`L333-342`) also omits `sensitiveReadReason` and calls `mkdir({ recursive: true })` on arbitrary renderer-supplied paths!
- **P0 Plaintext secret (`localModelService.ts:22-41`):** `hfToken` is persisted in plaintext inside `localStorage['local_models_settings_v1']` rather than OS keychain (`safeStorage` / `secret-store.js`).
- **Bug — video output precedence (`localModelService.ts:230`):** `video: key !== 'images' || /\.(mp4|webm|mov|gif|webp)$/i.test(file.filename) && key !== 'images'` — because `&&` binds tighter and both branches require `key !== 'images'`, animated `.mp4`/`.webm`/`.gif`/`.webp` outputs reported under ComfyUI's `images` key are misclassified as `video: false`!
- **Readiness ambiguity (`U03`):** UI doesn't cleanly distinguish *files installed on disk*, *runtime reachable*, and *workflow nodes compatible* before running a model.
- **Misleading `local-ai.js` `request` vs `stream` timeout:** `stream` (`L114-160`) has no idle timeout and buffers `4xx/5xx` bodies unbounded; `attemptRequest` (`L42-89`) buffers entire binary video/image responses into RAM (`Buffer.concat` at `L77` + base64) with no max-size cap.

## 10. Missing functionality
- Pre-run 3-part local readiness check (`Installed files` × `Runtime online` × `Compatible ComfyUI nodes`).
- Automatic OS `safeStorage` migration for `hfToken` + explicit `"Clear token"` button.
- Streaming response-size cap and download SHA-256 verification against model catalog hashes.

## 11. UI/UX problems
- Clicking `Local AI` in the sidebar jumps into `Settings` modal/view instead of a dedicated page, slightly surprising users who expect a workspace tab (though highlighted in sidebar via `localAiShown`).
- `TextModelsPanel` (`LocalAiSections.tsx:86-90`) shows an error string when a hosted model is configured globally rather than a neutral info state.
- `ImageModelsPanel` hides whether an installed model has missing ComfyUI custom nodes until generation fails.

## 12. Performance concerns
- `attemptRequest` (`electron/local-ai.js:42-89`) buffers full binary bodies in RAM (`L77`) and base64-encodes them over IPC (high memory spike for large local videos).
- `ImageModelsPanel` (`LocalAiSections.tsx:310-313`) checks every catalog model sequentially in a `for...await` loop.
- `localModelService.ts:292-318` polls ComfyUI `/history` + `/queue` every 1.5s for up to 60 minutes (video).

## 13. Security concerns
- **P0:** `isAllowedLocalUrl` IPv6 ULA hostname bypass (`fc*`/`fd*`) and `169.254.*` link-local exposure (`electron/local-ai-utils.js:13, 31`).
- **P0:** `localModels:*` IPC missing `sensitiveReadReason` and `realpath` symlink checks (`electron/local-ai.js:218, 304, 317, 333-353`).
- **P0:** Plaintext `hfToken` in `localStorage` (`localModelService.ts:22-41`); token is also passed from renderer over IPC on every download instead of resolved inside main process from `secret-store.js`.
- `openDownload` (`electron/local-ai.js:180-206`) properly strips `hfToken` on CDN redirects via `shouldSendHfToken`, though final redirect destination hosts aren't checked against private/link-local IPs!

## 14. Reliability concerns
- **Bug (`localModelService.ts:230`):** operator precedence misclassifies video files under ComfyUI `images` output array as still images.
- `cancelLocalModelDownload` (`L164-170`) cancels active transfer, leaving `.part` files behind cleanly for resume, but `removeLocalModel` (`L174-187`) checks `others` without guarding concurrent downloads.
- `download` (`electron/local-ai.js:227`) compares `expectedSize` only for exact equality (`existing.size === expectedSize`); if upstream updates a model weight file size slightly, resume loops append against stale offsets without ETag/`If-Range` check.

## 15. Architectural weaknesses
- `LOCAL_AI` mixes direct `localStorage` settings, secret token storage, ComfyUI execution, and Electron main-process raw HTTP proxying across 4 files with inconsistent guard coverage.
- `electron/local-ai.js:348-353` skips shared `sensitive-paths.js` guard already imported in `electron/main.js:76`.

## 16. Duplicate or overlapping functionality
- `LOCAL_AI` duplicates a sidebar nav entry (`workspaceNav.ts:75`) pointing to Settings (`openSettingsAt('local')`).
- `localAi:request` overlaps `secure-network-proxy.js` HTTP forwarding (different trust rules).

## 17. Opportunities for consolidation
- Reuse `secret-store.js` (`safeStorage`) for `hfToken`, `sensitive-paths.js` + `realpath` for `localModels:*`, and shared `isPrivateOrLinkLocalIp` helper across `local-ai-utils.js` and `secure-network-proxy.js` (`PKG-02`, `PKG-03`).
- Combine `Installed`/`Reachable`/`Nodes OK` into one shared `probeLocalReadiness(modelId)` check consumed by `LocalAiSections`, `ImageGen`, and `VideoGen`.

## 18. Opportunities for AI automation
- Auto-recommend best local LLM/ComfyUI models based on detected GPU VRAM / system RAM and check missing custom nodes proactively with exact ComfyUI update instructions.

## 19. Opportunities for professional improvement
- Support `If-Range` / ETag + optional SHA-256 verification on Hugging Face model downloads.
- Stream large binary ComfyUI outputs directly to temp/project files instead of buffering base64 through IPC.
- Keep `Local AI` redirect honest (clearly labeled in Settings nav, or remove duplicate sidebar confusion).

## 20. Proposed future architecture
Hardened `LocalAiRuntime` in main process: strict `net.isIP`-validated loopback/RFC1918/ULA proxy (blocking `169.254.*` & public DNS tricks), `sensitive-paths` + `realpath` guarded `localModels` IPC, `hfToken` held exclusively in OS `safeStorage` (injected in main only on `huggingface.co`/`hf.co`), streaming download integrity (ETag + SHA-256), and unified 3-state readiness probe feeding renderer studios.

## 21. Recommended new features
- Hardware-aware model recommender (RAM/VRAM badge + "Will fit on this GPU").
- Pre-flight `"Installed · Runtime · Nodes"` compatibility matrix per catalog model.
- Streaming file-direct ComfyUI output saver (bypassing base64 IPC).

## 22. Detailed implementation requirements
- **P0 (`PKG-02`, `electron/local-ai-utils.js:13, 31`):**
  1. Remove `/^169\.254\./` from `PRIVATE_V4` (`L13`).
  2. Require `net.isIP(host) === 6` before matching IPv6 ULA (`/^f[cd][0-9a-f]{2}:/i`) or link-local (`/^fe80:/i`) at `L31`; block redirect targets resolving to private/link-local IPs in `openDownload`.
- **P0 (`PKG-02`, `electron/local-ai.js:218, 304, 317, 333-353`):**
  1. Run `sensitiveReadReason` on `root` and `openFolder` path before any mkdir/stat/read/write/delete.
  2. Resolve `fs.realpathSync` (or nearest existing parent realpath for new files) inside `resolveInsideRoot` to block symlink escapes.
  3. Add response-size cap and idle timeout to `attemptRequest` and `stream`.
- **P0 (`PKG-03`, `localModelService.ts:16-41, 230`):**
  1. Move `hfToken` out of `local_models_settings_v1` into OS `safeStorage` (`secret-store.js`), migrating & deleting any existing plaintext copy on first read.
  2. Fix `collectOutputs` (`L230`) to: `video: key !== 'images' || /\.(mp4|webm|mov|gif|webp)$/i.test(file.filename)`.
- Add `If-Range` / SHA-256 check on resumable downloads and parallel `checkModelInstalled` probe in `LocalAiSections.tsx`.

## 23. Migration and compatibility considerations
- Automatically migrate plaintext `hfToken` from `local_models_settings_v1` into `safeStorage` and strip the field from `localStorage` without forcing users to re-enter it.
- Keep `modelsRoot` and `local_llm_config_v1` settings intact; keep `LOCAL_AI` sidebar redirect functioning.

## 24. Testing requirements
- Security unit tests (`electron/local-ai-utils`): reject `fc2.com`, `fd.example.com`, `169.254.169.254`, and symlink-escape paths; allow `127.0.0.1`, `[::1]`, `[fd00::1]`, `[fc00::1]`, `192.168.1.5`.
- IPC tests: `localModels:download|check|delete|openFolder` refuse OS/app sensitive paths.
- Unit tests: `collectOutputs` classifies `images: [{ filename: 'clip.mp4' }]` as `video: true`; `hfToken` migration clears plaintext key from `localStorage`.

## 25. Acceptance criteria
- IPv6 ULA check validates `net.isIP(host) === 6` and `169.254.*` is blocked.
- `localModels:*` IPC enforces `sensitiveReadReason` and `realpath` containment.
- `hfToken` resides in `safeStorage` (absent from `local_models_settings_v1`).
- Video extension precedence bug (`localModelService.ts:230`) fixed.
- UI distinguishes installed files, reachable runtime, and compatible workflow nodes before execution.

## 26. Implementation priority
- **P0 (Effort: M)** — Immediate Wave 1 security & bugfix packages (`PKG-02`, `PKG-03`).
