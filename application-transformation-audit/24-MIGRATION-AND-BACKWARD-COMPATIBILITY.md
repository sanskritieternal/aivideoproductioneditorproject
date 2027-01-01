# 24 — Migration & Backward-Compatibility Strategy

> Core rule: **Zero destructive rewrites. Every existing saved project folder, IndexedDB database, preset, and MCP tool contract keeps opening and working cleanly during and after transformation.**

## 1. Compatibility Promises

| Artifact | Promise | Strategy |
|---|---|---|
| **Saved Projects (`project.json` v1/v2 → v3)** | Open older projects read-safe without losing a single field | Keep `applyPassthrough` / `extractPassthrough`, add explicit `PROJECT_MIGRATIONS` step `2 → 3` (idempotent, backs up `project.v2.bak.json` before saving v3!). Higher future versions stay read-only (`checkSchemaVersion`). |
| **Unknown/Legacy Workspace IDs (`OUTFIT`, `SCENE_WALL`, `LOCAL_AI`)** | Old bookmarks/settings/MCP calls never crash | Map `'OUTFIT'` → `PROJECT` (`concept/outfits`), `'SCENE_WALL'` → `PROJECT` (`scene_wall`), `'LOCAL_AI'` → Settings `'local'` with deprecation notice before eventual cleanup. |
| **Legacy `storyBible.moodboard`** | Zero lost uploads from `ScriptPhase` | `ensureCategorizedMoodboard()` idempotently copies `moodboard[]` into `categorizedMoodboard.items` under `legacy-mb-<id>` keys; retain legacy field read-only through v3 transition. |
| **Legacy `SetDesignState.cameraPath` & `SceneMapState`** | Existing sets & 2D maps open intact | Auto-convert `cameraPath` spline keys into `animation` camera track; auto-import legacy pixel `SceneMapState` via existing `overviewImport.ts` on opt-in/first edit. |
| **Legacy `ModelCapabilityRegistry` IDs & `Sampler` Node** | Existing saved projects & graphs keep loading | Keep old alias arrays inside immutable manifests (`aliases: { 'image-workspace': [...], 'project-hub': [...] }`); keep `Sampler` as a hidden read-only pass-through migration node when opening old graphs. |
| **Script Generator Kit & `fieldGuide.ts`** | Build-enforced round-trip stays green | Update `src/scriptgen/fieldGuide.ts`, `cartoonFixture.ts`/`sampleFilms.ts`, and `src/scriptgen/kit/docs/` in lockstep with any `Project` schema addition (per `CLAUDE.md` rules!). |
| **MCP Tool Names (`~607` tools)** | Existing Claude/Codex automations keep working | Keep existing tool names working via thin aliases when consolidating or renaming internals; emit deprecation warning metadata rather than abruptly deleting tools. |
| **Secret Storage & `localStorage` Keys** | Existing users don't lose keys or prefs | Migrate `local_models_settings_v1.hfToken` automatically into `safeStorage` on startup (delete plaintext copy only *after* encrypted write confirms!); migrate `scriptflow_*_v1` into project extras only after user selects target project. |
| **Existing `api/` & `server/byok/` Callers** | Don't break live Portal/BYOK deployments | Deploy Postgres atomic RPC + HKDF decryption dual-read compatibility (support decrypting legacy SHA-256 ciphertexts and re-encrypting lazily on write) before retiring legacy code. |

## 2. Phased Data Migration Rules (`project.json` v2 → v3)

1. **Snapshot First:** Before applying v2→v3 migration, copy `project.json` → `history/project-pre-v3.json` via existing atomic recovery writer.
2. **Inline Binary Extraction (`PKG-09`, `PKG-21`):**
   - Scan `choreography.models[].dataBase64`, `previs.clips[].url` (`data:`), `avatars[].imageUrl` (`data:`), `sceneWall` inline uploads, and `auteurScript` oversized snapshots.
   - Write each decoded binary to `media/<kind>/<sha256-16>.<ext>` (deduplicated!).
   - Replace inline field with relative path; abort migration of that record (leaving original intact + warning banner) if disk write fails or space is low (`batch-guard`).
3. **Dead `blob:` URL Remediation:**
   - Replace any persisted `blob:` string (e.g., `cueTimeline.videoSource.url`, `image_generation_history_v1`) with `missingRef: { originalName, lastKnownUrlKind: 'blob' }` so UI shows a clean "Relink file" action instead of crashing or showing broken `<video>`.
4. **Media Type Upgrade:**
   - Upgrade `MediaItem` entries ending in `.glb`/`.gltf`/`.fbx` from `type: 'image'` → `'model3d'`, and `.spz`/`.ply` → `'splat'`, keeping backward-compatible fallback reader for older viewers.
5. **Moodboard Connector Preservation:**
   - Immediately patch `projectService.ts:1284-1287,1823-1831` in `PKG-05` (no version bump needed!) so connectors stop being dropped today.
6. **Add Missing Keys to `KNOWN_PROJECT_KEYS`:**
   - Add `'cueTimeline'`, `'choreography'`, `'auteurScript'` to `projectSchema.ts:16-23` immediately in `PKG-05` (safe, zero format break).

## 3. Rollback & Strangler Safety Pattern

- Every consolidation package (`CON-01`–`CON-14`) ships behind **module-level adapters** with green contract tests before deleting the legacy implementation:
  - *Step A:* Introduce unified core (e.g., `src/timeline/clipOps.ts`, `providerGateway.ts`, `blenderExport.ts`) + parity tests.
  - *Step B:* Switch callers one module at a time (PR-by-PR), keeping `npm test` + `tsc -p tsconfig.build.json --noEmit` + `npm run build` green.
  - *Step C:* Retain legacy shim for 1 minor series (e.g. `4.1.x`) if external/user files depend on it; remove dead copy only after zero callers & verified migration.
- **Uncommitted concurrent work coordination:** Before modifying `src/series/` or `src/App.tsx`, verify live `git status` and coordinate with active sessions touching `APP-1147` (per `CLAUDE.md`).
