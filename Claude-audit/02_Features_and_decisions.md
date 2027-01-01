# Feature list and decisions

1592 features in 89 modules. Full list: [data/features.csv](data/features.csv). One file per module is in [modules/](modules/). The same ability may appear twice where two readers described one page.

## By status

| Status | Features |
|---|---|
| Fully implemented | 861 |
| Partially implemented | 408 |
| Unable to verify | 191 |
| Broken | 61 |
| Disconnected | 21 |
| UI only | 13 |
| Missing | 12 |
| Deprecated | 8 |
| Placeholder | 6 |
| Duplicate | 4 |
| Backend only | 4 |
| Mock implementation | 3 |

## By decision

| Decision | Features |
|---|---|
| KEEP | 820 |
| IMPROVE | 593 |
| INVESTIGATE | 54 |
| REMOVE | 22 |
| REDESIGN | 22 |
| REFACTOR | 20 |
| EXPAND | 15 |
| ADD | 14 |
| MERGE | 12 |
| REPLACE | 11 |
| CENTRALIZE | 6 |
| DEPRECATE | 3 |

## By module

| Module | Features | Not fully working | P0 | P1 |
|---|---|---|---|---|
| [AI_ASSISTANT](modules/AI_ASSISTANT.md) | 14 | 8 | 0 | 1 |
| [AI_CLIPPING](modules/AI_CLIPPING.md) | 9 | 2 | 0 | 0 |
| [ANALYSIS](modules/ANALYSIS.md) | 11 | 2 | 0 | 0 |
| [ASSET_LIBRARY](modules/ASSET_LIBRARY.md) | 12 | 6 | 0 | 0 |
| [AUTEUR_SCRIPT_STUDIO](modules/AUTEUR_SCRIPT_STUDIO.md) | 12 | 3 | 0 | 0 |
| [AVATAR](modules/AVATAR.md) | 10 | 5 | 0 | 1 |
| [BRAND_KIT](modules/BRAND_KIT.md) | 12 | 5 | 0 | 1 |
| [BULK_QUEUE](modules/BULK_QUEUE.md) | 12 | 3 | 0 | 0 |
| [B_ROLL](modules/B_ROLL.md) | 7 | 1 | 0 | 0 |
| [CHANGELOG](modules/CHANGELOG.md) | 4 | 1 | 0 | 0 |
| [CHOREOGRAPHY](modules/CHOREOGRAPHY.md) | 8 | 2 | 0 | 0 |
| [COMPOSITING](modules/COMPOSITING.md) | 39 | 25 | 0 | 3 |
| [DASHBOARD](modules/DASHBOARD.md) | 11 | 3 | 0 | 0 |
| [DESIGN](modules/DESIGN.md) | 12 | 6 | 0 | 1 |
| [DESIGN_SYSTEM](modules/DESIGN_SYSTEM.md) | 14 | 5 | 0 | 0 |
| [DISTRIBUTION](modules/DISTRIBUTION.md) | 5 | 1 | 0 | 0 |
| [EDIT](modules/EDIT.md) | 65 | 31 | 0 | 4 |
| [ERROR_LOG](modules/ERROR_LOG.md) | 3 | 2 | 0 | 0 |
| [EXPLAINER_VIDEOS](modules/EXPLAINER_VIDEOS.md) | 8 | 2 | 0 | 2 |
| [EXPORT](modules/EXPORT.md) | 22 | 8 | 0 | 6 |
| [GUIDE](modules/GUIDE.md) | 14 | 10 | 0 | 0 |
| [IMAGE_GEN](modules/IMAGE_GEN.md) | 35 | 20 | 0 | 1 |
| [IMPORT](modules/IMPORT.md) | 21 | 9 | 0 | 2 |
| [LAYER_SPLIT](modules/LAYER_SPLIT.md) | 7 | 2 | 0 | 0 |
| [LOCAL_AI](modules/LOCAL_AI.md) | 13 | 3 | 0 | 0 |
| [MCP](modules/MCP.md) | 20 | 6 | 0 | 1 |
| [MICRODRAMA](modules/MICRODRAMA.md) | 10 | 2 | 0 | 0 |
| [MOODBOARD](modules/MOODBOARD.md) | 9 | 5 | 2 | 1 |
| [MUSIC_VIDEO](modules/MUSIC_VIDEO.md) | 6 | 2 | 0 | 0 |
| [NODES](modules/NODES.md) | 28 | 19 | 1 | 5 |
| [NOTEBOOKLM](modules/NOTEBOOKLM.md) | 6 | 6 | 0 | 0 |
| [PHOTO](modules/PHOTO.md) | 17 | 8 | 0 | 4 |
| [PLUGINS](modules/PLUGINS.md) | 6 | 5 | 0 | 1 |
| [POST](modules/POST.md) | 12 | 6 | 0 | 1 |
| [PREVIS](modules/PREVIS.md) | 7 | 3 | 0 | 1 |
| [PROJECT](modules/PROJECT.md) | 163 | 69 | 1 | 13 |
| [PROJECTS](modules/PROJECTS.md) | 11 | 4 | 0 | 1 |
| [PROMO_TEMPLATES](modules/PROMO_TEMPLATES.md) | 26 | 6 | 0 | 0 |
| [REEL_MAKER](modules/REEL_MAKER.md) | 21 | 5 | 0 | 1 |
| [REQUESTS](modules/REQUESTS.md) | 4 | 1 | 0 | 0 |
| [REVIEW](modules/REVIEW.md) | 8 | 3 | 0 | 0 |
| [SCENE_MAP](modules/SCENE_MAP.md) | 30 | 17 | 0 | 3 |
| [SCRIPTFLOW](modules/SCRIPTFLOW.md) | 16 | 5 | 0 | 1 |
| [SCRIPT_CUE_TIMELINE](modules/SCRIPT_CUE_TIMELINE.md) | 15 | 8 | 0 | 0 |
| [SCRIPT_GEN_LIBRARY](modules/SCRIPT_GEN_LIBRARY.md) | 21 | 5 | 0 | 0 |
| [SCRIPT_GEN_RUNS](modules/SCRIPT_GEN_RUNS.md) | 12 | 3 | 0 | 0 |
| [SCRIPT_GEN_SETTINGS](modules/SCRIPT_GEN_SETTINGS.md) | 9 | 3 | 0 | 0 |
| [SCRIPT_GEN_TOPICS](modules/SCRIPT_GEN_TOPICS.md) | 19 | 8 | 0 | 0 |
| [SCRIPT_GEN_WIZARD](modules/SCRIPT_GEN_WIZARD.md) | 29 | 16 | 1 | 3 |
| [SERIES](modules/SERIES.md) | 44 | 23 | 1 | 8 |
| [SET_DESIGN](modules/SET_DESIGN.md) | 37 | 22 | 1 | 1 |
| [SHOT_MANAGER](modules/SHOT_MANAGER.md) | 8 | 6 | 0 | 0 |
| [SOUND](modules/SOUND.md) | 41 | 24 | 1 | 0 |
| [SYS_AI_PROVIDERS](modules/SYS_AI_PROVIDERS.md) | 33 | 9 | 0 | 0 |
| [SYS_AUTONOMOUS](modules/SYS_AUTONOMOUS.md) | 8 | 3 | 1 | 1 |
| [SYS_BUILD](modules/SYS_BUILD.md) | 21 | 9 | 0 | 0 |
| [SYS_CAMERA_LOOKS](modules/SYS_CAMERA_LOOKS.md) | 20 | 8 | 0 | 0 |
| [SYS_CHARACTER_IDENTITY](modules/SYS_CHARACTER_IDENTITY.md) | 23 | 7 | 0 | 3 |
| [SYS_CONTINUITY](modules/SYS_CONTINUITY.md) | 16 | 6 | 0 | 0 |
| [SYS_COST](modules/SYS_COST.md) | 21 | 11 | 1 | 3 |
| [SYS_DOCS](modules/SYS_DOCS.md) | 19 | 12 | 0 | 0 |
| [SYS_ELECTRON](modules/SYS_ELECTRON.md) | 12 | 3 | 0 | 0 |
| [SYS_EMBED_SDK](modules/SYS_EMBED_SDK.md) | 11 | 5 | 0 | 0 |
| [SYS_EXR](modules/SYS_EXR.md) | 2 | 0 | 0 | 0 |
| [SYS_FX](modules/SYS_FX.md) | 19 | 7 | 0 | 0 |
| [SYS_HOSTED](modules/SYS_HOSTED.md) | 34 | 25 | 0 | 0 |
| [SYS_JOBS](modules/SYS_JOBS.md) | 17 | 5 | 1 | 0 |
| [SYS_LEGACY](modules/SYS_LEGACY.md) | 10 | 9 | 0 | 0 |
| [SYS_MODEL_LIST](modules/SYS_MODEL_LIST.md) | 23 | 6 | 0 | 0 |
| [SYS_OPENFX](modules/SYS_OPENFX.md) | 9 | 9 | 0 | 0 |
| [SYS_OUTFIT](modules/SYS_OUTFIT.md) | 11 | 5 | 0 | 1 |
| [SYS_PROJECT_SAVE](modules/SYS_PROJECT_SAVE.md) | 29 | 18 | 3 | 6 |
| [SYS_PROMPTS](modules/SYS_PROMPTS.md) | 7 | 3 | 0 | 0 |
| [SYS_PUBLISHING](modules/SYS_PUBLISHING.md) | 7 | 2 | 0 | 0 |
| [SYS_SCENE_WALL](modules/SYS_SCENE_WALL.md) | 11 | 7 | 0 | 1 |
| [SYS_SCRIPTGEN_ENGINE](modules/SYS_SCRIPTGEN_ENGINE.md) | 24 | 9 | 0 | 2 |
| [SYS_SCRIPTGEN_KIT](modules/SYS_SCRIPTGEN_KIT.md) | 10 | 5 | 0 | 0 |
| [SYS_SECURITY](modules/SYS_SECURITY.md) | 11 | 5 | 0 | 0 |
| [SYS_SETTINGS](modules/SYS_SETTINGS.md) | 6 | 2 | 0 | 1 |
| [SYS_SHELL](modules/SYS_SHELL.md) | 31 | 10 | 0 | 0 |
| [SYS_TESTS](modules/SYS_TESTS.md) | 14 | 11 | 0 | 0 |
| [SYS_VR](modules/SYS_VR.md) | 5 | 4 | 0 | 0 |
| [SYS_WORD_RULES](modules/SYS_WORD_RULES.md) | 2 | 0 | 0 | 0 |
| [TEAM](modules/TEAM.md) | 14 | 9 | 0 | 0 |
| [TRIM](modules/TRIM.md) | 11 | 6 | 0 | 0 |
| [UPSCALE](modules/UPSCALE.md) | 25 | 17 | 0 | 4 |
| [VIDEO_GEN](modules/VIDEO_GEN.md) | 18 | 7 | 0 | 2 |
| [VOICE](modules/VOICE.md) | 36 | 16 | 0 | 3 |
| [WORLD_GEN](modules/WORLD_GEN.md) | 7 | 6 | 0 | 0 |
