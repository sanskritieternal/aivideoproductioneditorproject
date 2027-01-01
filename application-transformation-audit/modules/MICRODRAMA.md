# Module Audit: `MICRODRAMA` — 9:16 Vertical Microdrama Pipeline

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented · MERGE · P2**

## 1. Current purpose
Vertical 9:16 short-drama authoring tool bundling a 90-second Hook/Escalation/Freeze screenplay builder, video prompt preset builder, mobile speaker EQ spec-note generator, and post-filming checklist (`src/workspaces/MicrodramaWorkspace.tsx:1-825`).

## 2. Current architecture
- `MicrodramaWorkspace.tsx` (`825L`): 5-tab UI (`series`, `script`, `video`, `audio`, `after`) containing hardcoded preset arrays (`SUBGENRE_PRESETS`, `FOCAL_LENGTH_PRESETS`, `ARCHETYPE_PRESETS`, `ENVIRONMENT_PRESETS`, `L64-175`) and inline SVG icons (`L32-61`).
- `MicrodramaParts.tsx` (`40L`): `BeatBar` (90s track with 40s reversal marker) and `PhonePreview` (9:16 caption safe-area frame).
- `microdramaBeats.ts` (`77L`): pure beat segment math + `buildMicrodramaShot` mapping subgenre IDs to valid `lightingPresetId` values (`L42-76`).
- `microdramaScript.ts` (`38L`): pure helpers syncing `storyBible.microdrama` `{ hook, escalation, freeze }` with `storyBible.script` while saving prior script in `scriptRevisions` (`L29-36`).

## 3. Existing functionality
- **Series tab** (`L358-364`): redirect stub card saying *"Series now has its own page"* with button calling `project?.show('SERIES')`.
- **Script tab** (`L368-488`): Hook (0–15s), Escalation (15–60s), Freeze (60–90s) inputs, sample text buttons (no AI), AI `WriteParts`, `ChecklistPanel`, diff comparison before overwriting existing project script.
- **Video tab** (`L490-655`): subgenre/model/archetype/environment/lens selectors feeding `buildScenePrompt` (`series/scenePrompt.ts`) and pushing shots to `shotPrompts` via `buildMicrodramaShot`.
- **Audio tab** (`L656+`): HPF/EQ/loudness/cliffhanger sliders + decorative SVG curve that appends plain-text **notes** to `storyBible.productionGuidelines` (explicitly states it does not change export audio; `L295-307`).
- **After filming tab** (`L365`): renders shared `AfterFilming` from `src/series/AfterFilmingTab.tsx`.

## 4. Implementation status
- **Partially implemented** — `F-022` (*9:16 Vertical Microdrama Pipeline*, **MERGE**, **P2**, target: *Project Templates / Series*).

## 5. User workflows
- Create new project with `Start in: Microdrama` → draft Hook/Escalation/Freeze → compare & promote to `storyBible.script`.
- Pick vertical archetype/environment/lens presets → inject calibrated 9:16 shot into storyboard.
- Append mobile EQ spec notes into `productionGuidelines`, then run `After filming` checks.

## 6. Technical dependencies
- `series/AfterFilmingTab.tsx`, `series/ChecklistPanel.tsx`, `series/WriteParts.tsx`, `series/scenePrompt.ts`, `series/scriptChecklist.ts`, `VIDEO_DEFAULT_MODELS` (`modelCapabilityRegistry.ts`), `appDialogs`.

## 7. Data dependencies
- Reads/writes `storyBible.microdrama`, `storyBible.script`, `storyBible.scriptRevisions`, `storyBible.productionGuidelines`, `storyBible.projectType`, and appends to `shotPrompts`.
- No independent store or MCP module.

## 8. Integration points
- Mounted in `App.tsx:10103-10117`; passes `storyBible`, `shotPrompts`, `mediaItems`, `references`, `apiKeyReady`, `setReviewData`, and `project={seriesProjectBridge()}`.
- `ProjectsTableView.tsx:582` allows creating a project starting in `MICRODRAMA`.

## 9. Existing limitations
- **Bad default tab (`MicrodramaWorkspace.tsx:211`):** `useState(() => (hasText(parts) && !storyBible.seriesEpisode ? 'script' : 'series'))` lands brand-new empty projects and series-linked episodes on the dead `'series'` redirect stub instead of `'script'`.
- **Unused props (`L22-27, L198-202`):** `App.tsx:10108-10114` passes `mediaItems`, `setMediaItems`, `references`, `setReferences`, `apiKeyReady`, and `setReviewData`; none are used inside `MicrodramaWorkspace.tsx` (`apiKeyReady` isn't even destructured!).
- **Non-functional audio DSP (`L295-307`):** Mobile EQ & loudness sliders only emit text lines into `productionGuidelines` — disconnected from `SoundWorkspace` / `soundMix` / FFmpeg export loudness!
- **Duplicate inline SVGs (`L32-61`):** redefines `ScriptIcon`, `VideoIcon`, `AudioIcon`, `SparklesIcon` instead of importing from `src/components/icons`.
- **Ephemeral cliffhanger choice (`L215`):** `selectedCliffhanger` is local component state only — never saved into `storyBible.microdrama` or passed to `partsToScript` / checklist, resetting on tab/project switch.

## 10. Missing functionality
- Applying mobile mastering presets directly to `soundMix` / export loudness configuration (opt-in preset link).
- Persisting selected `cliffhanger` type and visual/lens preset defaults on `storyBible.microdrama` / project template.
- Direct bridge linking promoted hooks to existing storyboard shots without overwriting unrelated script edits (`T03`).

## 11. UI/UX problems
- Opening `Microdrama` from the sidebar shows a blank-feeling redirect card (*"Series now has its own page"*) when starting fresh.
- Audio tab visually mimics a real mastering console (`Mobile EQ Profile Curve`, dB sliders, LUFS slider), risking user confusion despite the fine-print *"notes only"* label.
- Two separate `Script` authoring views (`Microdrama` vs `ProjectHub/ScriptPhase` vs `Series`) fragment workflow without clear handoff indicators.

## 12. Performance concerns
- Negligible CPU/memory footprint (`825L` single component); SVG EQ spline updates synchronously on slider drag with no heavy math.

## 13. Security concerns
- No direct network/IPC/HTML injection risks; sample text and preset strings are static literals; `putAsProjectScript` preserves prior script in `scriptRevisions`.

## 14. Reliability concerns
- Switching projects while `MicrodramaWorkspace` stays mounted retains transient local state (`selectedSubgenre`, `shotDescription`, `hpfEnabled`, `targetLoudness`, `comparing`, `check`) from the previous project — risking injecting Project A's prompt or audio specs into Project B!
- `selectedCliffhanger` is ephemeral and lost on reload.

## 15. Architectural weaknesses
- `MicrodramaWorkspace` duplicates vertical-drama presets & icons inline rather than modeling Microdrama as a **Project Template** + optional **Series** preset pack.
- Dead redirect tab (`'series'`) and 6 unused props from `App.tsx` add coupling without value.

## 16. Duplicate or overlapping functionality
- Overlaps `SERIES` (series/episode management & `AfterFilming`/`WriteParts`/`ChecklistPanel` already live in `src/series/*`), `PROJECT/ScriptPhase` (script drafting), `SOUND` (actual EQ/loudness processing), and `IMAGE_GEN`/`VIDEO_GEN` prompt builders.

## 17. Opportunities for consolidation
- **Merge (`F-022`):** Convert Microdrama presets into a first-class 9:16 **Project Template** selectable at project creation (`NewProject`), with BeatBar/PhonePreview/Vertical Presets available inside `SERIES` and `PROJECT/ScriptPhase`, while keeping `MICRODRAMA` route cleanly redirected or slimmed until migration completes.
- Drop duplicate inline SVG icons (`L32-61`) and unused `App.tsx:10108-10114` props.

## 18. Opportunities for AI automation
- Auto-evaluate Hook/Escalation/40s reversal pacing inline while drafting (local heuristic first, opt-in LLM polish).
- Auto-generate beat-aligned vertical shot list directly into `shotPrompts` preserving existing shots.

## 19. Opportunities for professional improvement
- Convert Mobile Audio tab into a truthful **Mobile Delivery Profile** panel that optionally applies a real `Sound` EQ + LUFS preset (`-14`/`-10` LUFS) in one click, or clearly mark it as production notes.
- Show side-by-side 9:16 safe-zone overlays matching TikTok / Reels / Shorts UI chrome.

## 20. Proposed future architecture
Thin `MicrodramaTemplatePack` data module (subgenres, archetypes, environments, 9:16 beat rules, mobile loudness preset) consumed by unified **Project Templates** (`PROJECTS`), **Unified Script Platform** (`ScriptPhase`/`Series`), and **Sound/Export** presets — retiring the standalone monolithic tab shell.

## 21. Recommended new features
- Platform-specific caption/button safe-zone overlay selector (TikTok, Instagram Reels, YouTube Shorts).
- Selective beat promotion (update only Hook or Freeze without replacing entire screenplay; `T03`).
- Real one-click "Apply mobile mastering preset to Sound/Export" action.

## 22. Detailed implementation requirements
- Change default `activeTab` (`MicrodramaWorkspace.tsx:211`) to `'script'` (remove `'series'` redirect tab or move link to header `ActionBar`).
- Drop unused props (`mediaItems`, `setMediaItems`, `references`, `setReferences`, `apiKeyReady`, `setReviewData`) from `MicrodramaWorkspaceProps` (`L22-27`) and `App.tsx:10108-10114`.
- Key local state reset by `projectPath` (or lift transient video/audio spec drafts into `storyBible.microdrama`) so switching projects never leaks drafts.
- Either wire Audio tab sliders to a real `soundMix` preset object or retitle the panel explicitly as **Mobile Audio Spec Notes** with an `"Open in Sound"` button.
- Reuse shared icons from `src/components/icons` and drop `L32-61`.
- Persist `selectedCliffhanger` if kept in UI.

## 23. Migration and compatibility considerations
- Keep reading `storyBible.microdrama` and `scriptToParts(storyBible.script)` (`microdramaScript.ts:13-22`) for pre-4.0.3 projects.
- Preserve `startIn: 'MICRODRAMA'` option in `ProjectsTableView` / `handleCreateNewProject` (`App.tsx:3763`) redirecting to `PROJECT` with 9:16 vertical template once merged.

## 24. Testing requirements
- Unit tests: `microdramaScript.test.ts` and `microdramaShot.test.ts` (keep passing); add test verifying default tab opens `'script'` for empty & series-linked projects, and project switch resets transient shot/audio inputs.
- UI audit: verify 9:16 `PhonePreview` and tabs at 1024px & 1600px in light/dark.

## 25. Acceptance criteria
- Default tab opens `'script'` (never the `'series'` redirect stub).
- Zero unused props passed from `App.tsx:10103-10117`.
- Mobile Audio tab is honestly labeled as spec notes (or wired to real `soundMix` preset) and never implies export DSP runs silently.
- Promoting a revised hook leaves `soundMix`/export settings untouched and preserves prior script revision.

## 26. Implementation priority
- **P2 (Effort: S)** — Immediate cleanup under `PKG-14` (default tab, unused props, honest Audio label); template merge follows in `T03`.
