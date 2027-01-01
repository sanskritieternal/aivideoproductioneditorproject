# Re-Audit Delta Report — `v4.0.24` + Batches 1–3 (`1323b963`)

**Baseline compared against:**
- Transformation audit: `v4.0.18` (`ca9fc3d3`)
- Claude audit: `v4.0.20` (`9dfbd074`)
- Consolidated master audit: [MASTER-REPORT.md](../consolidated-master-audit/MASTER-REPORT.md)
- **Current verified commit:** `main` @ `1323b963` (`v4.0.24` + local Batches 1–3 fixes)

---

## 1. Tracker Delta

| Metric | At `v4.0.24` (`a718f152`) | Post-Batches (`1323b963`) | Change |
|---|---|---|---|
| Open tracker rows (`APP` / `GEN`) | 52 | **39** | **−13** |
| Completed / closed tracker rows | 1,149 | **1,162** | **+13** |
| Owner list items (`O-` / `L-`) | 138 | 138 | 0 |
| Open plans in `future-improvements/` | 11 / 93 | 11 / 93 | 0 |

---

## 2. Closed in `v4.0.21` → `v4.0.24` (Claude)

- **Background runs & assistant:** Dedicated **Runs** page (Pause/Cancel/Retry/Resume/"Run next", close-to-tray prompt), Season run in background, background assistant continuing with panel closed + per-turn undo.
- **Spending & data safety:** Spending limits across paid buttons, agent tools, and custom endpoints (`APP-1313`); save-over-existing-folder prompt + backup (`APP-1312`); Node Space save-on-leave (`APP-1314`); large video save crash fix (`APP-1318`).
- **Consolidations completed:** Unified moodboard (`moodboardBoard.ts`), unified look list, Node Studio & Natron panel removed (converted to compositions), Set Design Classic tab removed (folded into newer tabs + backup copy), unified PDF script reading, shared previs/stage shot sizes & camera moves, `App.tsx` split (`useRecentProjects`, `useProjectFile` — 10,337 lines).
- **Workflow additions:** Take large view & compare window, unfinished paid jobs Fetch button, script/shot version history compare/restore, cross-project Library import, export title margins/no-fade, optional small MCP tool list + Local only switch.

---

## 3. Closed in Batches 1–3 (`1323b963`, Local Commit)

| Batch | ID | Summary | Verification |
|---|---|---|---|
| 1 | `APP-1214` | Import with renumbering remaps pre-existing `extraAssets.linkedShotNumbers` once before merging package links; `App.tsx` skips duplicate remap | Unit + `tsc` |
| 1 | `APP-1215` | All 4 export parity items: `titleLayer` below higher-track clips, AI review draft calls `bakeTitlesForExport`, `brightness: 0` → pure black `lutyuv`, Fast browser export hides Title Safe guides | Real FFmpeg + unit + live Chrome + `tsc` |
| 1 | `APP-1262` | Sound page `trimClip` (`edge: 'start'`) slices/shifts keyframes in `slip` & `shuffle` modes | Unit + live Chrome + `tsc` |
| 1 | `APP-1286` | `normalizeSpendPath()` unifies `/`, `\`, trailing slashes, and case across project spend total/limit; migrates legacy keys | Unit + live Chrome `localStorage` + `tsc` |
| 1 | `APP-1296` | Season run failure messages direct user to fix & start a new run instead of disabled `Resume` | `tsc` + live Chrome page load |
| 2 | `APP-1221` | `isCameraDirective()` keeps narrative sentences with comma-embedded camera terms (`"He waits, close-up of his hands."`) in story order | Unit + live Chrome + `tsc` |
| 2 | `APP-1287` | Unified `documentParsingService.ts` `parseDocx()` onto `mammoth.convertToHtml` + `importedFromHtml` + `chaptersToText` | Live Chrome module load + `tsc` |
| 2 | `APP-1289` | Local CLI turns (Claude Code / Codex / Gemini CLI) wait for their own project and record before/after snapshots for `"Undo this turn"` | Unit + live Chrome + `tsc` |
| 2 | `APP-1298` | `pdfPagesToBlocks()` breaks outline/note PDFs on relative indent/dedent steps *(dual-column dialogue speaker splitting remains separate)* | Unit + live Chrome + `tsc` |
| 3 | `APP-1315` | Waiting run notice compares `projectPath` against open project; never calls the open project `"another project"` | `tsc` |
| 3 | `APP-1316` | `project_generate_shot_images` reports `ok: true, savedInOriginProject: true` when project switches mid-call | Unit + `tsc` |
| 3 | `APP-1317` | `suggestNextStep(error, kind)` matches `image`/`audio`/`video`; hides `"Retry only the 0 failed"` when 0 failed | Unit + live Chrome + `tsc` |
| 3 | `APP-1319` | `NodeWorkspace.tsx` hydrates missing `previewUrl`/`previewType` from `mediaItems` using persisted `resultMediaId` | `tsc` + live Chrome page load |

---

## 4. Still Pending Before Public Release / Redesign Sign-Off

### Open concrete bugs/suggestions at top of `tasks.md`
1. **`APP-1213` / `F-0084` / `L-43` (Deferred by owner — release blocker):** Structured `Age` field & `"aged 8"` child-safety detection gap in `referencePrompts.ts`. **Must close before any public release.**
2. **`APP-1098`:** Blank generated clips (mitigation & diagnostics added; awaits owner confirmation).
3. **`APP-1147`:** `studio_screenshot` target `filming.setup.voiceSource` bounding box offset (from `4.0.18` clean profile).
4. **`APP-1308`:** Set Design Blender integration (scope to be decided).

### Structural items still present in `src/`
- **3 separate `editOps.ts` files** (`edit-pro`, `cut-pro`, `sound-pro`) — candidate for shared `clipOps.ts` consolidation during/after redesign.
- **`OUTFIT` literal** still in `src/types.ts:15` (legacy route kept for compatibility).
- **`App.tsx`** remains `~10,350` lines (can continue modularizing incrementally).
- **Console CSP warning noticed during live Chrome check:** `'form-action' contains 'child-src' as a source expression. Did you want to add it as a directive and forget a semicolon?` (pre-existing, low-priority cleanup).

### Unverified live (requires keys, accounts, or packaged installer)
- Real-provider checks listed in `CHANGELOG.md` (AI blockout, background assistant, music, video-shape fields for Clarity/Topaz/WAN/Seedance/Grok/PixVerse, Gemini/Replicate refusals, Midjourney, `APP-459`, `APP-913`, `APP-915`).
- Packaged Windows/macOS installer smoke tests, live hosted portal / Supabase billing, two-person Team collaboration, and real `.docx`/`.pdf` + signed-in CLI agent turns in Electron.

---

## 5. Redesign Transition Ready

- **Side-by-side worktree:** `F:\wt-calm-studio` on branch `redesign/calm-studio` branched from `1323b963`.
- **Main folder untouched:** `F:\ai-video-production-editor` stays on stable `main` (`1323b963`) for side-by-side comparison.
- **Reference prototype:** [ui-ux-transformation-preview.html](ui-ux-transformation-preview.html) and [10-UI-UX-TRANSFORMATION.md](10-UI-UX-TRANSFORMATION.md).
- **Parity checklist:** [feature-registry.json](feature-registry.json) (all existing working features must be preserved before retiring the old layout).
