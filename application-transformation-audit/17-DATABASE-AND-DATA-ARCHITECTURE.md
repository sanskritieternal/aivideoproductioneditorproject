# 17 — Database & Data Architecture Audit

## 1. Current Five-Tier Persistence Landscape (Verified)

This app is **local-first desktop** with an **optional hosted Supabase portal**. Today, state is scattered across **5 uncoordinated persistence tiers**:

| Tier | Backing Store | What Lives Here | Verified Defects / Risks |
|---|---|---|---|
| **1. Project Folder** | `<project>/project.json` (v2) + `media/` (`projectService.ts`, 1,963L) | Story bible, references, avatars, media items, timeline clips/tracks, markers, `moduleExtras`, `projectHub`, `reviewData`, `usageLedger`, `nodeGraph`, `designCanvas`, `setDesign`, `sceneMap`, `previs`, `sceneWall`, `worldGen`, `cueTimeline`, `choreography`, `auteurScript` | (a) `projectSchema.ts:16-23` omits `cueTimeline`, `choreography`, `auteurScript` from `KNOWN_PROJECT_KEYS`; `PROJECT_MIGRATIONS` is empty `[]`.<br>(b) **`categorizedMoodboard.connectors` silently dropped** on save & load (`projectService.ts:1284-1287,1823-1831`).<br>(c) Inline binary bloat: Choreography `.glb` (**up to 15 MB binary / 20 MB JSON**), Previs Mixamo FBX/GLB, Avatar portraits, Auteur uncapped manual snapshots, SceneWall uploads.<br>(d) Dead `blob:` URL saved in `cueTimeline.videoSource.url`.<br>(e) External moodboard `fetchAsset` error can abort whole project save; `thumbnailUrl` unextracted.<br>(f) Unrendered dead `ReviewData` fields (`reviewSets`, `variants`, `comments`, `decisions`, `tasks`). |
| **2. IndexedDB + Disk Mirror** | `ai-video-script-generator` v3, `ai-video-series`, `ai-video-voice-lines` v2 (300 MB), `voiceAnswers`, `motion`, `ads` + `electron/store-copy.js` | Script Generator runs/libraries, Series universe, Voice line cache, Motion drafts, Ads | (a) Fragmented per-module IDB backends (`2× idbBackend.ts`, `2× store.ts`).<br>(b) `scriptgen/store.ts:45` `get(id)` does full-table `getAll()` scan!<br>(c) `diskCopy.ts:57-61` lacks tombstones (failed disk delete can resurrect deleted items if IDB wiped).<br>(d) Unencrypted JSON files in `userData/store-copies`; web build lacks mirror. |
| **3. `localStorage` (33+ literal keys)** | Chromium LevelDB (`5–20 MB` quota) | Prefs, UI mode, `recent_projects_v1` (cap **8**!), `ai_provider_defaults_v1`, `scriptflow_*_v1`, `music_video_draft_v1`, `image_generation_history_v1*` (6 MB/proj, 20 MB total), `installed_plugins_v1` (full `CubeLut` float arrays!), `assistant_conversations_v1` (base64 images rewritten **on scroll**!), `studio_task_center_v2`, `studio_error_log_v1`, `spend_guard_v1`, `local_models_settings_v1` (**plaintext `hfToken`!**), `avpe.upscalePro.mock`, `cut_page_state_v1`, `analysis_model_*_v1`, color gallery | Wrong tier for large/project-scoped data! Global `scriptflow_draft_v1` & `music_video_draft_v1` leak across projects; `storageGuard.ts` silently drops writes after LRU eviction; `assetPacks.ts:491` lacks `try/catch`; `pluginService.ts:115` notifies success on quota failure! |
| **4. OS Encrypted Secret Store** | Electron `safeStorage` (`electron/secret-store.js`) wrapped by `secretStorage.ts` | API keys matching regexes (`_api_key$`, `sketchfab_token`, `unsplash_access_key`, custom endpoints, cloud OAuth) | Monkey-patches `Storage.prototype` (colliding with `storageGuard.ts`!). Secrets stay readable in renderer memory unless managed mode ON. Fire-and-forget async writes. **Misses `hfToken` inside `local_models_settings_v1`.** Plaintext fallback on Linux without keyring. |
| **5. Hosted Cloud DB (Optional)** | Supabase PostgreSQL (`docs/supabase-schema.sql` + `supabase-billing.sql`) | **13 tables:** `teams`, `team_members`, `projects`, `usage_events`, `billing_accounts`, `billing_events`, `billing_plans`, `team_billing`, `credit_ledger`, `customer_profiles`, `byok_provider_keys`, `byok_spend_limits`, `byok_spend_ledger` | RLS enabled on all 13 tables (good!). **Critical flaw in `api/`:** `api/usage/record.js` does non-atomic read-modify-write balance deduction (race/double-spend) instead of a Postgres RPC transaction; `byok_spend_limits` has TOCTOU race; `byok_provider_keys` encrypted with bare SHA-256 key (`vault.js:31-37`). |

## 2. Verified Data Integrity & Schema Bugs Summary

1. **`projectService.ts:1284-1287,1823-1831`** — Drops `categorizedMoodboard.connectors` on save/load.
2. **`projectSchema.ts:16-23`** — Omits `cueTimeline`, `choreography`, `auteurScript` from `KNOWN_PROJECT_KEYS`.
3. **`usageCost.ts:132`** — `summarizeByScene` ignores `NO_GENERAL_RATE`, contradicting `summarizeUsage` (`L49`).
4. **`MediaItem.type`** — Missing `'model3d'` and `'splat'`, forcing `.glb`/`.spz` to masquerade as `'image'`.
5. **`packages/storyboard-embed-sdk/src/types.ts:19`** — Uses phase `'library'` vs `'worldbuilding'` in `src/sdk/storyProjectDefaults.ts:5`.
6. **`src/services/shotIdentity.ts:14,24-27`** — Staleness hash omits `visualStyle`, `aspectRatio`, `imageSize`, `creativeDNAShotOverride`, `worldLook`, and reference edits.
7. **`src/series/store.ts` vs `src/scriptgen/store.ts`** — Two independent IDB wrappers with no single-key `get()`.
8. **`src/App.tsx:4103-4162`** — `handleCloseProject` fails to reset `sequenceMarkers`, `analysis*`, `photoEditor`, `swapSeed`, `upscaleSeed`.
9. **`src/App.tsx:3358,3398`** — Hard cap of 8 `recentProjects` silently drops older projects from `Projects` & `Distribution`.

## 3. Target Data Architecture (Local-First v3 + Optional Cloud Sync)

```mermaid
erDiagram
  PROJECT ||--o{ ASSET : owns
  PROJECT ||--o{ SCRIPT_DOC : contains
  PROJECT ||--o{ SCENE : contains
  SCENE ||--o{ SHOT : contains
  SHOT ||--o{ TAKE : versions
  SHOT }o--o{ ASSET : references
  CHARACTER ||--o{ OUTFIT : wears
  CHARACTER ||--o{ VOICE_PROFILE : speaks
  CHARACTER }o--o{ SHOT : appears_in
  SERIES ||--o{ PROJECT : episodes
  SERIES ||--o{ LORE_ENTITY : canon
  ASSET ||--o{ PROVENANCE : generated_by
  PROVENANCE }o--|| PROMPT_VERSION : compiled_from
  PROJECT ||--o{ JOB : runs
  JOB ||--o{ USAGE_ENTRY : bills
  PROJECT ||--o{ REVIEW_ITEM : tracks
```

### Clean 4-Tier Storage Contract

1. **Portable Project Bundle (`project.json` v3 + `assets/` folder):**
   - **Strict rule:** ZERO `blob:` URLs and ZERO >16 KB base64 binaries inside `project.json` (enforced by save-time validator!). All `.glb`, `.fbx`, `.spz`, `.png`, `.wav`, `.mp4`, `.exr`, `.cube`, snapshots, and moodboard thumbnails live under `assets/<kind>/<sha256-prefix>.<ext>` (content-addressed deduplication!).
   - Formal `PROJECT_MIGRATIONS` array (`v2 → v3`) extracting legacy inline blobs, migrating `storyBible.moodboard`, unifying `cameraPath → animation`, adding UUIDs for shots/scenes/characters/assets, and populating `KNOWN_PROJECT_KEYS` from a generated schema.
2. **Local Studio Index DB (SQLite via Electron main or unified IDB fallback — `F-137`):**
   - Cross-project metadata index (50–1,000+ projects!), Asset Graph edges, Generation History, Prompt Versions, Durable Job Queue, Error/Audit Log, Asset Packs, LUT metadata, Full-Text Search (FTS5), Persistent Spend Ledger.
   - Replaces **both** `localStorage` misuse (history, drafts, LUTs, chat base64, tasks, errors) **and** ad-hoc multi-store IDB duplication!
3. **Lightweight Preferences Store (`localStorage` strictly <100 KB):**
   - Only UI theme/mode/sidebar fold/panel splits/non-sensitive defaults — typed & schema-versioned (`SettingsStore`).
4. **OS Secret Vault (Managed Key-Injection Default):**
   - All API keys, `hfToken`, OAuth tokens stored strictly in `safeStorage` and injected in Electron main proxy — never exposed in `localStorage` or renderer JS when managed mode is enabled.
5. **Cloud Sync / Billing Tier (Supabase PostgreSQL):**
   - Atomic `deduct_credits(team_id, amount, key)` PL/pgSQL RPC + idempotency keys; `byok_spend_limits` atomic reservation; KMS/HKDF key wrapping replacing bare SHA-256.
