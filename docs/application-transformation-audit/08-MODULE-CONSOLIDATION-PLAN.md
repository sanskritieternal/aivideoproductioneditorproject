# Module Consolidation Plan (`v4.0.24`)

- **CON-01 — Unified Moodboard** (`COMPLETED (4.0.23)`): MOODBOARD. Single moodboardBoard.ts per project.
- **CON-02 — Unified Look List** (`COMPLETED (4.0.23)`): IMAGE_GEN, PROJECT. Shared saved looks list.
- **CON-03 — Node Studio & Natron Removal** (`COMPLETED (4.0.23)`): COMPOSITING, NODES. Folded into composition views.
- **CON-04 — Set Design Classic Fold** (`COMPLETED (4.0.23)`): SET_DESIGN. Classic tab removed with backup copy.
- **CON-05 — Unified PDF & DOCX Script Reading** (`COMPLETED (4.0.23 + 1323b963)`): PROJECT, SCRIPTFLOW, VOICE. Shared HTML/PDF parsing path (APP-1287, APP-1298).
- **CON-06 — Shared Previs/Stage Shot Size & Move Enums** (`COMPLETED (3872600b)`): PREVIS, SET_DESIGN. Single list per model; MCU aligned.
- **CON-07 — Shared clipOps.ts** (`OPEN (P1)`): EDIT, TRIM, SOUND. 3 editOps.ts files remain.
- **CON-08 — Unified Script Studio** (`OPEN (P2)`): SCRIPT_GEN_WIZARD, SCRIPTFLOW, AUTEUR_SCRIPT_STUDIO. Keep modes, share ProjectScriptDocument.
- **CON-09 — Unified 3D Stage (CameraPose)** (`OPEN (P2)`): SET_DESIGN, PREVIS, SCENE_MAP, CHOREOGRAPHY. Share Y-up/-Z CameraPose contract.
- **CON-10 — Centralized AI Provider Gateway & Prompt Compiler** (`OPEN (P1)`): AI_PROVIDERS, PROMPT_SYSTEM, IMAGE_GEN, VIDEO_GEN. Single routing/cost/prompt pipeline.
