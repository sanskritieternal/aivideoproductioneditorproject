# Plan 110: fold Set Design Classic into the newer tabs

Status: done on branch claude/wizardly-meitner-755f5d (APP-1300 to APP-1304), not released. Audit WP-45 (L-47), report 05 row I. Both already save to the same set (`setDesign`), so there is no data
format to convert; the risk is losing a tool or a saved field.

## Only the Classic tab does these (`src/workspaces/SetDesignWorkspace.tsx`)

| Group | Tools |
|---|---|
| AI | AI Director (Copilot); AI blockout from a dropped or project picture; World Labs (model, image, viewer) |
| Sky and light | Procedural sky; sun azimuth, elevation and power; HDRI apply, import, clear, show as background; HDRI packs (Poly Haven, manifest, page) |
| Camera | Camera move: keyframes from the view, duration, easing, loop, record, copy path JSON; storyboard camera (pick a shot, apply preset); free camera FOV; capture as shot reference |
| Render | Engine, quality (realtime, cinematic, final), exposure, render presets |
| Assets | Sketchfab with token; library 3D assets; material presets |
| Export | Blender script: copy and download |
| Agent | live commands `setdesign.classic.playback`, `record`, `renderPreset`, `renderSettings`, `aiDirector` |

Already in the newer tabs (compare before removing): add box, sphere and plane, model import, lights, material values, grid and
snap, asset list, snapshot.

## Stages (one at a time, each checked in a test copy)

1. Copy `project.json` to `history/replaced` before the first save by the new tabs, and test: a Classic-made set opened and
   saved in the new tabs keeps every field, unknown ones too.
2. Sky, sun, HDRI and render settings (with their agent commands).
3. Camera move and storyboard camera.
4. AI Director, AI blockout, World Labs (link to the World page where it does the same), Sketchfab (keep one path).
5. Remove the Classic tab; update `docs/pages/PAGE_SET_DESIGN.md` and the tracker.

No paid AI calls in checks. Ask the owner before dropping any tool.
