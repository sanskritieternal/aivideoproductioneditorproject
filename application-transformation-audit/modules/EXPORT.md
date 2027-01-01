# EXPORT — Deliver / Export Pro & Interchange Pipeline

> Feature IDs: `F-073`, `F-074` · Status: **Partially implemented** · Action: **IMPROVE** (`CON-13`) · Priority: **P0**

## 1. Current purpose
Delivers finished timelines (MP4/ProRes/WebM/audio/captions), NLE/VFX interchange packages (FCPXML, OTIO, EDL, XMEML, SRT/VTT, Nuke/Natron scripts, VFX/OCIO manifests), and runs pre-export Delivery Checks.

## 2. Current architecture
`src/workspaces/ExportWorkspace.tsx` (739L, dual Premiere/DaVinci layouts) + `src/workspaces/export-pro/` (`deliveryModel.ts` 509L, `commands.ts` 224L, `deliveryFindings.ts` 68L, `preflight.ts` 54L, `interchangeBuild.ts` 78L, `interchangeCompatibility.ts` 107L, `interchangeSave.ts` 61L) + `src/utils/{fcpxmlExport,openTimelineIOExport,openTimelineIOImport,vfxHandoffManifest,vfxScriptExport,natronCompositorGraph}.ts` + `electron/{ffmpeg-handler,export-settings,export-guard}.js`.

## 3. Existing functionality
Preset render queue, preflight & Delivery Check (black/freeze/silence/loudness warnings + accepted marks), FCPXML (rational NTSC + DF/NDF), OTIO export/import, XMEML/EDL/SRT/VTT, Nuke/Natron `.py`/script export, VFX & OCIO JSON manifests, sanitized filenames (`interchangeSave.ts:22-26`), browser WebM/PNG fallback, MCP `export_*`/`export_ai_*` tools.

## 4. Implementation status
**Partially implemented** (`F-073`); **AAF export missing** (`F-074`, `L-04`).

## 5. User workflows
Review timeline → run Preflight / Delivery Check → choose delivery preset or interchange format → enqueue render → verify output report → open folder or hand off to `DISTRIBUTION`.

## 6. Technical dependencies
`electron/ffmpeg-handler.js`, `export-settings.js`, `export-guard.js`, `src/fx/bake.ts`, `src/captionStyles/*`, `src/mcp/livePage.ts`.

## 7. Data dependencies
Timeline clips/tracks/markers/captions/FX stack, project export settings, `deliveryFindings` accepted marks, `outputDirectory` / `outputLut.path`.

## 8. Integration points
`EDIT`, `TRIM`, `SOUND`, `POST`, `COMPOSITING`, `DISTRIBUTION`, `BRAND_KIT` logos/intro/outro, MCP `export_*`/`export_ai_*`.

## 9. Existing limitations
- **Browser fallback limits:** `recordInBrowser` (`ExportWorkspace.tsx:337`) is real-time WebM with **no audio**; `snapshotInBrowser` (`:393`) PNG only.
- **Classic `renderTimeline` (`electron/ffmpeg-handler.js:2198`) skips `exportGuard.assertRoomForExport` and `verifyExport`** (only `renderDelivery` runs them).
- **German leftover comments** in `ExportWorkspace.tsx:4-5,114,240,336` and `deliveryModel.ts:199`.

## 10. Missing functionality
**AAF export** for Avid/Pro Tools (`F-074`, `L-04`), unified **Pre-Delivery QC Gate** combining video/continuity/voice/license checks (`F-126`), direct platform publishing presets linked to `DISTRIBUTION` (`F-025`), full HDR 16-bit EXR sequence master (`F-123`).

## 11. UI/UX problems
Dual Premiere/DaVinci layout works well, but users cannot run one unified QC report spanning visual continuity drift + loudness + missing licenses before clicking Render.

## 12. Performance concerns
`ffmpeg-handler.js:681`: unbounded `videoStreamInfoCache` (no mtime/size invalidation); `buildTimelineCommand` (`:1333`) leaks temp `workDir` on synchronous throws before `cmd.run()`.

## 13. Security concerns
- **Python script injection (`src/utils/vfxScriptExport.ts:193`):** `# WARNING: ${warning}` interpolates raw text without stripping `\r`/`\n` — a crafted warning injects arbitrary Python lines into generated `.py` scripts!
- **`export-settings.js:198,274`:** `outputDirectory` and `outputLut.path` lack `assertNotSensitivePath`.
- **`export-settings.js:585,604`:** `fileStem` can yield `".."` from `"...mp4"`, escaping one parent dir in `sequence` mode!

## 14. Reliability concerns
- **`clip.disabled` inconsistency:** `fcpxmlExport.ts:182` & `ExportWorkspace.tsx:148` skip disabled clips, **but `openTimelineIOExport.ts:183`, `vfxHandoffManifest.ts:138`, and `interchangeCompatibility.ts:19` do NOT!** Direct/MCP calls export disabled clips.
- **NTSC frame-rate corruption:** `fcpxmlExport.ts:48-53` preserves `1001/24000s`, `1001/30000s`, `1001/60000s`; **`openTimelineIOExport.ts:76-80`, `openTimelineIOImport.ts:75`, and `vfxHandoffManifest.ts:46-50` all call `Math.round(numeric)`**, corrupting 23.976/29.97/59.94 timing!
- **OTIO import bugs (`openTimelineIOImport.ts`):** Line `259` calculates `sourceOut = sourceIn + clipDuration` ignoring `speed` (read on `L248`); line `199` resets `isLocked`/`isMuted`/`isSolo` to `false`; line `269` ignores disabled flags.

## 15. Architectural weaknesses
`ExportWorkspace.tsx:287-328` duplicates format switches (`otio`, `nuke`, `natron`, `vfx-manifest`, `ocio-manifest`, `fcpxml`) already owned by `interchangeBuild.ts` (delegating only `xmeml`/`edl`/`srt`/`vtt`).

## 16. Duplicate or overlapping functionality
**3× duplicated `createTrackActivityResolver`** (`fcpxmlExport.ts:75`, `openTimelineIOExport.ts:112`, `vfxHandoffManifest.ts:62`) + a 4th inline copy `activeClips` in `interchangeCompatibility.ts:14`.

## 17. Opportunities for consolidation (`CON-13`)
Extract `src/utils/interchangeCore.ts` providing shared `createTrackActivityResolver`, exact rational NTSC timebases, uniform `clip.disabled` filtering, and newline-safe script escaping; route 100% of `ExportWorkspace.tsx` formats through `interchangeBuild.ts`.

## 18. Opportunities for AI automation
Auto-generate platform-specific cutdowns/aspect exports, metadata/chapters/alt-text, and automated pre-delivery QC triage summaries.

## 19. Opportunities for professional improvement
Broadcast-verified EBU R128 loudness pass, ProRes 4444 XQ / EXR HDR sequence mastering, AAF/OMF audio handoff, watch-folder auto-encode.

## 20. Proposed future architecture
`ExportWorkspace` → `Pre-Delivery QC Gate` (`F-126`) → `interchangeBuild` (`interchangeCore.ts`) / `ffmpeg-handler` (`exportGuard` mandatory on ALL renders!) → `Distribution Hub`.

## 21. Recommended new features
AAF export (`F-074`), unified QC Gate report PDF/JSON (`F-126`), batch multi-platform render presets (16:9 + 9:16 + 1:1 + captions).

## 22. Detailed implementation requirements
1. Create `src/utils/interchangeCore.ts` and refactor FCPXML, OTIO, VFX manifest, and `interchangeCompatibility` onto it (`PKG-06`).
2. Fix `openTimelineIOImport.ts:199,259,269` (`speed`, track flags, disabled flag).
3. Strip `\r`/`\n` in `vfxScriptExport.ts:193` `# WARNING:` comments.
4. Route `ExportWorkspace.tsx:287-328` entirely through `interchangeBuild.ts`.
5. Guard `outputDirectory`/`outputLut.path`, fix `fileStem` `".."` (`export-settings.js`), run `exportGuard` in classic `renderTimeline`, cap `videoStreamInfoCache`, wrap `workDir` in `try/finally` (`PKG-02`).

## 23. Migration and compatibility considerations
Keep all `export_*` / `export_ai_*` MCP tools and existing preset JSONs intact; note NTSC round-trip changes produce exact rational frame counts rather than rounded integers.

## 24. Testing requirements
Existing `export-pro/*` and `src/utils/*Export*.test.ts` suites. Add regression tests for: `clip.disabled` across all exporters, 23.976/29.97/59.94 exact rational round-trip, OTIO import speed=2x, `vfxScriptExport` newline injection, `fileStem("...mp4")`.

## 25. Acceptance criteria
Zero disabled clips leak into any interchange export via UI or MCP; NTSC durations match within 0 frames; Python exports cannot break out of `# WARNING:` comments; all FFmpeg exports pass `exportGuard`.

## 26. Implementation priority
**P0** (Packages `PKG-02`, `PKG-06`; AAF in `PKG-24d`).
