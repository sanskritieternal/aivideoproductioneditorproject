/** One colour per kind of work, the same wherever it appears (Vivid style). The colours are CSS tokens. */
export type Hue = 'violet' | 'blue' | 'teal' | 'green' | 'amber' | 'pink';

const PAGE: Record<string, Hue> = {
  IMAGE_GEN: 'pink', PHOTO: 'pink', DESIGN: 'pink', MOODBOARD: 'pink',
  VIDEO_GEN: 'blue', EDIT: 'blue', TRIM: 'blue', UPSCALE: 'blue',
  VOICE: 'teal', SOUND: 'amber',
  SCRIPTFLOW: 'violet', PROJECT: 'violet',
  EXPORT: 'green',
  DASHBOARD: 'violet', PROJECTS: 'blue', DISTRIBUTION: 'blue', RUNS: 'blue', MICRODRAMA: 'pink', SERIES: 'pink', ASSET_LIBRARY: 'teal', BRAND_KIT: 'amber', NOTEBOOKLM: 'blue', TEAM: 'green', PLUGINS: 'amber', LOCAL_AI: 'teal',
  BULK_QUEUE: 'blue', IMPORT: 'green', NODES: 'violet', SET_DESIGN: 'teal', SCENE_MAP: 'green', WORLD_GEN: 'teal', AVATAR: 'amber', REEL_MAKER: 'pink', PROMO_TEMPLATES: 'amber', EXPLAINER_VIDEOS: 'blue', AI_CLIPPING: 'green', B_ROLL: 'teal', LAYER_SPLIT: 'pink', MUSIC_VIDEO: 'violet',
  COMPOSITING: 'violet', POST: 'amber', ANALYSIS: 'teal', AI_ASSISTANT: 'violet', REVIEW: 'pink', REQUESTS: 'blue',
  SCRIPT_CUE_TIMELINE: 'pink', CHOREOGRAPHY: 'green', SHOT_MANAGER: 'teal', AUTEUR_SCRIPT_STUDIO: 'violet',
};

const GROUP: Record<string, Hue> = {
  PROJECTS: 'violet', SCRIPT_GENERATOR: 'teal', SCENE_TOOLS: 'green', CREATE: 'pink', EDITING: 'blue', REVIEW: 'amber', DELIVERY: 'green', HELP: 'violet',
};

export const hueOfGroup = (groupId: string): Hue => GROUP[groupId] ?? 'violet';
export const hueOfPage = (pageId: string, groupId = ''): Hue => PAGE[pageId] ?? hueOfGroup(groupId);
