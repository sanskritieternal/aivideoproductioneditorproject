# SYS_FX

## What it is for

One picture-effect engine (WebGL2) used by the timeline preview, the Photo editor, the Color page and export. I read ACES Transform, Deband, Fake Diagnostic, Film Emulation, the keyframe model and the FX lab test page.

GPU effect stacks (Optics Lab, Lens Physics, Photorealizer, Primary Grade and others) with one panel, keyframes, live preview and a bake step for export.

MCP effects and After Effects style layer tools.

Developer tools for film emulation tables and native effect checks.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_FX-01 | Add, reorder, switch off, reset and remove effects on a clip, with a mix slider and presets | Fully implemented | KEEP | The change is saved on clip.fxStack in the project and the preview reads it. | src/fx/ui/FxStackPanel.tsx:397-486, src/components/InspectorPanel.tsx:836, src/workspaces/edit-pro/ProPanels.tsx:449 |
| FT-SYS_FX-02 | Animate clip position, scale, rotation, opacity, volume and effect values with keyframes and easing | Fully implemented | KEEP | Pure functions with tests; the export bake resolves them frame by frame. | src/fx/clipAnimation.ts:96-265, src/fx/keyframes.ts:58-77, src/fx/bake.ts:214 |
| FT-SYS_FX-03 | ACES Transform (bring footage into ACEScct and back to Rec.709 or sRGB) | Fully implemented | IMPROVE | Works, but building its table takes about 2.5 seconds on the main thread the first time it is used. | src/fx/effects/acesTransform/index.ts:36-69, model.ts:451-481 |
| FT-SYS_FX-04 | Deband: repair banding in skies, with five profiles and inspection views | Fully implemented | KEEP | The screen settings reach the shader and tests compare the reference with the original plugin. | src/fx/effects/deband/index.ts:50-82, shader.ts:192-206 |
| FT-SYS_FX-05 | Fake Diagnostic: show parts of a picture that look artificial, or gently correct them | Fully implemented | KEEP | Single-frame analysis is complete; temporal settings are hidden and declared ignored. | src/fx/effects/fakeDiagnostic/index.ts:73-116, shader.ts:181-240 |
| FT-SYS_FX-06 | Film Emulation: film stocks, prints, grain, halation, bloom, damage, looks presets | Fully implemented | KEEP | All visible sliders reach the shader; temporal sliders are hidden on purpose. | src/fx/effects/filmEmulation/index.ts:122-294, shader.ts:439-533, spectral/lut.ts:131 |
| FT-SYS_FX-07 | Preview effects while playing or scrubbing | Fully implemented | KEEP | Falls back to the untouched picture if WebGL fails. | src/fx/preview.ts:46-97, src/playback/compositor.ts:751 |
| FT-SYS_FX-08 | Use installed OpenFX plugins together with built-in effects | Partially implemented | IMPROVE | Preview handles mixed stacks, but a non-animated export sends every effect to the plugin host and fails for effects with no plugin. | src/fx/ofx.ts:206-252, src/fx/bake.ts:152-161 |
| FT-SYS_FX-09 | Developer page that compares the graphics-card picture with the reference maths | Fully implemented | KEEP | Developer tool only; I did not run it (needs a browser). | src/fx/dev/fxLab.ts:96-115 |
| FT-SYS_FX-10 | Add, remove, reorder, switch on or off and mix effects on a clip, photo layer, grade node or compositing layer | Fully implemented | KEEP | Each caller writes the stack back to the clip, layer or node. | src/fx/ui/FxStackPanel.tsx:397, src/components/InspectorPanel.tsx:836, src/workspaces/edit-pro/ProPanels.tsx:449, src/workspaces/PhotoWorkspace.tsx:3179 |
| FT-SYS_FX-11 | Change effect settings and choose lens or camera presets | Fully implemented | KEEP | Values go into instance.params and both preview and bake read them through the same registry. | src/fx/ui/FxStackPanel.tsx:287, src/fx/registry.ts:49 |
| FT-SYS_FX-12 | Keyframe effect settings (stopwatch and track navigator) in the Edit workspace | Fully implemented | KEEP | The bake resolves the stack for every frame. | src/workspaces/edit-pro/ProPanels.tsx:449, src/fx/bake.ts:246 |
| FT-SYS_FX-13 | See effects in the program monitor and photo canvas | Partially implemented | IMPROVE | It works, but blur, bloom and colour fringe sizes are in fixed pixels, so a reduced preview can look stronger than the export. | src/fx/preview.ts:46, src/playback/compositor.ts:771, src/fx/effects/opticsLab/shader.ts:212 |
| FT-SYS_FX-14 | Burn effects into an export | Fully implemented | KEEP | Export and the agent review render both bake through the same renderer. | src/workspaces/ExportWorkspace.tsx:445, src/fx/bake.ts:165 |
| FT-SYS_FX-15 | Apply effects to photo pixels | Partially implemented | IMPROVE | Layers above 4096 pixels are rendered smaller and stretched back. | src/workspaces/PhotoWorkspace.tsx:1563, src/fx/renderer.ts:42 |
| FT-SYS_FX-16 | Add, change and remove effects and AE layers | Unable to verify | KEEP | Tool layer read only. | src/mcp/modules/fxTools.ts, aeTools.ts |
| FT-SYS_FX-17 | Make film emulation tables and test stills | Unable to verify | KEEP | Read, not run. | scripts/film-emulation-luts.mts, film-emulation-stills.mts, film-emulation-data.mjs |
| FT-SYS_FX-18 | Compare native effect maths with the app's version | Unable to verify | KEEP | Needs a C++ build; not run. | scripts/fx-probes/*.cpp, ofx-oracle.mts, README.md |
| FT-SYS_FX-19 | Bake the look library | Unable to verify | KEEP | Has a test by name; not run. | scripts/bake-look-library.mjs |

## How data moves

- The effect list and values are saved on clip.fxStack (or on Fusion and Color nodes) in the project. Preview reads the decoded frame, renders on the graphics card and draws it. Export renders the same stack frame by frame and sends raw frames to the main process. Film stock tables are generated from Kodak curve files in the app itself; nothing is sent online.
- Stack is stored on the clip (project), photo layer or compositing node. The renderer reads source video or image, draws with WebGL2, and returns a canvas to preview. For export, bake.ts renders frames, sends them to the main process, which writes intermediate files; a project copy points at them and the user's project is not changed.
- Tool > project clips and compositions.
- Developer runs them; outputs are tables, stills and comparison numbers.

## Works well, keep

- The preview and the export use the same renderer and keyframe code.
- The Film Emulation, Deband and Fake Diagnostic maths have reference versions with tests.
- A shader error in preview shows the original picture, so playback does not break.
- The same renderer serves preview and export.
- Bake works on a copy of the project and cancels cleanly.
- Shaders have CPU reference code and parity fixtures.
- The bake cache key covers stack parameters, mix and keyframes.
- Separate probes per effect with written instructions.

## In use

- The per-effect reset button also removes that effect's keyframes; in Edit this can be undone with timeline undo.

## Missing

- A before/after switch or split view for one effect (I saw only the on/off button).
- A warning when an inspection view (matte, map) is left on, because it will be burned into the export.
- Effects that scale with picture size, so a 1080p look matches a 4K look
- Tiled rendering for stills larger than 4096 pixels
- A way to save and reuse an effect stack as the user's own preset

## Improvements, best first

- Build the ACES table ahead of time or in a worker.
- For mixed plugin stacks, render frame by frame with renderStackAsync instead of requiring a plugin for every effect.
- Render large stills in tiles, or warn before applying effects to a picture above 4096 pixels.
- Scale pixel radii by render width over source width in preview.
- Consider marking remove actions destructive

## Tests

- Good tests for the maths of each effect, the keyframes and the bake cache key. The graphics shaders are only compared on a manual developer page, so no automatic test checks the picture the user actually sees.
- Parameter defaults, identity at zero strength, parity case mirroring and Primary Grade maths are covered. No test covers preview against export at different sizes, the 4096 limit or the OFX preview cache.
- fx and ae tests exist.
- bake-look-library test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0649 | P3 | Mixing an installed OpenFX plugin with built-in effects can fail or change the look on export | one reader only | src/fx/bake.ts:157 |
| F-0650 | P3 | Lens blur, bloom and fringe sizes do not follow the preview size | one reader only | src/fx/effects/opticsLab/shader.ts:212 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
