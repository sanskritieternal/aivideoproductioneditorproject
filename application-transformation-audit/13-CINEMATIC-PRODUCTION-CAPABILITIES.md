# 13 — Cinematic Production Capabilities Audit

> Evaluated from the perspective of a film director, DP, production designer, supervising sound editor, colorist, and VFX supervisor.

## 1. Existing Cinematographic Strengths (Rare in AI Tools)

This repository already possesses **remarkably serious filmmaking DNA** that most AI video apps completely ignore:

- **Unified Cinematic Knowledge Registry (`src/knowledge/registry.ts`):** 13 structured preset families (`shotType`, `lighting`, `camera`, `lens`, `movement`, `composition`, `weather`, `eyeline`, `screenSide`, `costume`, `prop`, `sound`, `cut`) plus **19 cinematic conflict rules** and `cameraData.ts` as single lens/camera source.
- **Photometric Camera & Lighting Planning (`src/shotdesigner/`):** Real-world metre floor plans, FOV cones, **180° line-of-action warnings**, depth-of-field (`depthOfField.ts`), solar azimuth/elevation (`sunPosition.ts`), real lamp photometry (lux, beam angle, shapers, face contrast ratio, f-stop meter, **breaker load amps/watts**!).
- **Creative DNA (`creativeDnaService.ts`):** 4-level cascade (Project → Scene → Shot → Task) controlling `directorMode`, `emotionalVector`, `pacingMode`, `characterEnergy`, `cameraBehavior`, `editRhythm`, `lightingIntent`.
- **Character & Wardrobe Continuity (`ConceptPhase`, `characterSheetPrompts.ts`, `characterLocks.ts`):** 6 turnaround views, **32 expressions**, **12 poses**, age variants, outfit wardrobes, locked visual tokens, voice casting + consent.
- **Film Emulation & Color Pipeline (`src/fx/`):** Multi-pass WebGL2 float shaders (`filmEmulation`, `opticsLab`, `lensPhysics`, `primaryGrade`, `acesTransform`, `deband`, `vr360Reframe`), real `.cube` LUTs, BT.709 scopes, parity fixtures.
- **Sound & Dialogue Craft (`VoiceStudio` + `Sound Pro`):** Multi-speaker casting, pronunciation dictionary, Indian-language script support (Sarvam Bulbul v3, RTL/Devanagari/Arabic/Urdu ASS captions), Fairlight/Pro Tools/Studio DAW, beat-synced music video & multicam loudness FFT alignment.

## 2. Where Cinematic Craft Breaks Down Today

| Filmmaking Discipline | Current Gap / Defect | Impact on Film Quality |
|---|---|---|
| **Spatial Continuity (Set → Map → Previs → Choreography)** | **5 incompatible coordinate/yaw/camera models** (`-Z` vs `+Z`, CW vs CCW, `{x,y,z}` vs `[x,y,z]`, hardcoded 36×20.25mm sensor in Choreography, 3-wall bare boxes in Previs). | Cannot block a scene once and carry exact lens, actor mark, and camera trajectory into Previs, Storyboard, and Video Gen! |
| **Lighting Continuity** | Classic `SetDesignWorkspace` turns `spot`, `area`, and `sun` lights into `DirectionalLight`, forgets sun settings on reload, and uses `ACESFilmic` while Set Pro uses `AgX`. | What the DP sees in Set Design ≠ what Storyboard/Video gets. |
| **Screen Direction, Eyeline & Match-on-Action** | `eyelineData.ts` & 180° warnings exist in **static** Shot Designer plans, NOT validated on *rendered* clips in `visionClipReview.ts` or `Timeline`. | AI cuts often flip look-direction or jump the axis across reverse shots. |
| **Performance & Emotional Arc** | 32 expressions and 12 poses exist for *turnaround sheets*, not as a shot-level **performance beat curve** binding facial expression, body tension, dialogue prosody, and camera distance. | Performances feel flat or tonally disconnected from scene beats. |
| **Multi-Keyframe & Complex Camera Choreography** | `VideoGen` only exposes Start/End frames (and drops extra Veo elements); `Previs` animatics have no audio track; `Choreography` exports MP4 to temp playback cache; no 16-keyframe trajectory control. | Directors lack beat-accurate control over long blocking shots and camera reveals. |
| **Editorial Rhythm & Story Structure** | `pacing.ts` measures cut lengths in `Analysis`, `DirectorPhase` plans pacing — but the `Edit` timeline doesn't show live **scene tension/ASL (average shot length) curves**, beat markers across acts, or script-to-cut coverage checks. | Editors cut blind to intended dramatic rhythm. |
| **Color & Dynamic Range Finishing** | `media/exr` lacks native `PIZ`/`B44`/`DWAA`/AOVs; `FX_ENGINE` caps at `4096 px`; `colorGrading.ts` `FILM_LUTS` are actually CSS filter deltas; `openColorIO.ts` is manifest-only; `Upscale` skips grain >4K and drops HDR/ProRes flags on cloud video; `Photorealizer` CoreML mask is a stub. | Cannot deliver true 16-bit ACEScg HDR finishing end-to-end. |
| **Sound Design & ADR Workflow** | `Sound Pro` omits Sonilo video-to-music/SFX (trapped in `NodeWorkspace`); `remoteAudioMastering` is a stub; `ScriptCueTimeline` drops dead `blob:` refs; `Microdrama` audio tab is notes-only rather than real mobile EQ/LUFS targets. | Extra round-trips and inconsistent loudness/foley polish. |
| **VFX & Shot Retakes** | Duplicate ReactFlow Natron panels; no unified **Targeted Retake** flow (mask region/frames → regenerate → composite seamlessly with original audio); `vfxHandoffManifest` & `OTIO` ignore `clip.disabled` & truncate NTSC rates; OpenFX is macOS-only. | Expensive whole-shot re-rolls instead of surgical fixes. |

## 3. Target Cinematic Capabilities Upgrade

1. **One Virtual Soundstage (`F-131`):** Canonical Y-up meters / `-Z` camera / `CameraPose` & `LightRig` shared by Set Pro, Camera Plan, Lighting Plan, Previs, and Choreography — plus automatic depth/pose/canny control-pass export straight to ImageGen/VideoGen/ComfyUI.
2. **Shot-to-Shot Continuity Supervisor:** Extend `visionClipReview` to compare *previous* and *next* cut frames for screen direction, eyeline match, wardrobe/prop persistence, lighting direction/color-temp ratio, and focal-length jump smoothness.
3. **Editorial Rhythm & ASL Overlay:** Live ASL, dialogue density, and CreativeDNA pacing target line overlaid on the Edit/Cut timeline (flagging scenes dragging past intended tension).
4. **Performance & Prosody Binding:** Connect script beat emotion → Character Expression Preset → Voice TTS mood/rate/energy → Camera feel (`cameraFeel.ts` / `emotionCamera.ts`) as one coherent **Beat Directive** (overrideable per shot).
5. **True ACEScg HDR & AOV Finishing (`F-123`):** Native/WASM OpenEXR (`PIZ`/`DWAA`/AOVs), remove 4K FX cap via tiled rendering, wire real ACES transform end-to-end from Luma/LTX/Runway HDR inputs to ProRes 4444 / EXR export.
6. **Targeted In-Shot Retake (`F-130`):** Select frame range + mask in Timeline/Storyboard → V2V/inpaint repair → auto-crossfade & audio preserve → compare A/B take → approve.
