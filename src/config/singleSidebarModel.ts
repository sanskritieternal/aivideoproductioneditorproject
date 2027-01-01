/**
 * Data of the single sidebar of the calm style (plan 96, stage 3). Pure: the component only draws it.
 * Every page of `nav` is in exactly one real group; the Pinned group repeats the pinned pages on top.
 */
export type SgItem = { id: string; name: string; description: string };
export type SgGroup = { id: string; name: string; description: string; items: SgItem[]; open: boolean; pinned?: boolean; hasActive: boolean };

type NavLike = { groups: Array<{ id: string; name: string; description: string; items: Array<{ id: unknown; name: string; description: string }> }> };

export const SG_PINNED_KEY = 'sg_pinned_v1';
export const SG_FOLDED_KEY = 'sg_folded_v1';
export const SG_MINI_KEY = 'sg_mini_v1';

export const readStringList = (raw: string | null): string[] => {
  try {
    const value = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch { return []; }
};

/**
 * @param folded ids of groups the user closed (`+id` forms are not used: a group is open unless folded). A group with the active page is always open.
 */
export const buildSingleSidebar = (nav: NavLike, activeId: string, pinnedIds: string[], folded: string[]): SgGroup[] => {
  const byId = new Map<string, SgItem>();
  for (const group of nav.groups) for (const item of group.items) byId.set(String(item.id), { id: String(item.id), name: item.name, description: item.description });
  const groups: SgGroup[] = nav.groups.map((group) => {
    const items = group.items.map((item) => byId.get(String(item.id))!);
    const hasActive = items.some((item) => item.id === activeId);
    return { id: group.id, name: group.name, description: group.description, items, hasActive, open: hasActive || !folded.includes(group.id) };
  });
  // Pinned pages that the current mode hides are left out (they are not in `nav`).
  const pinnedItems = pinnedIds.map((id) => byId.get(id)).filter((item): item is SgItem => Boolean(item));
  if (pinnedItems.length === 0) return groups;
  return [
    { id: 'PINNED', name: 'Pinned', description: 'Pages you pinned', items: pinnedItems, pinned: true, hasActive: false, open: !folded.includes('PINNED') },
    ...groups,
  ];
};

export const togglePinned = (pinned: string[], id: string): string[] => (pinned.includes(id) ? pinned.filter((entry) => entry !== id) : [...pinned, id]);
export const toggleFolded = (folded: string[], id: string): string[] => (folded.includes(id) ? folded.filter((entry) => entry !== id) : [...folded, id]);

/**
 * Calm Studio 6-mode navigation (PKG-02): organizes every real Workspace destination by filmmaking stage.
 * Every id stays reachable through the sidebar, pinned list, and Ctrl+K command palette.
 */
export type CalmModeId = 'home' | 'develop' | 'plan' | 'create' | 'post' | 'ship';
export type CalmModeDef = { id: CalmModeId; label: string; ids: readonly string[] };

export const CALM_MODES: readonly CalmModeDef[] = [
  { id: 'home', label: 'Home', ids: ['DASHBOARD', 'PROJECTS', 'RUNS', 'DISTRIBUTION', 'SERIES', 'MICRODRAMA'] },
  { id: 'develop', label: 'Develop', ids: ['SCRIPT_GEN_WIZARD', 'SCRIPT_GEN_RUNS', 'SCRIPT_GEN_TOPICS', 'SCRIPT_GEN_LIBRARY', 'SCRIPT_GEN_SETTINGS', 'AUTEUR_SCRIPT_STUDIO', 'SCRIPTFLOW', 'NOTEBOOKLM', 'MOODBOARD'] },
  { id: 'plan', label: 'Plan', ids: ['PROJECT', 'SHOT_MANAGER', 'SET_DESIGN', 'PREVIS', 'SCENE_MAP', 'SCENE_WALL', 'CHOREOGRAPHY', 'SCRIPT_CUE_TIMELINE', 'BRAND_KIT', 'OUTFIT'] },
  { id: 'create', label: 'Create', ids: ['IMAGE_GEN', 'VIDEO_GEN', 'NODES', 'BULK_QUEUE', 'VOICE', 'AVATAR', 'DESIGN', 'WORLD_GEN', 'ASSET_LIBRARY', 'REEL_MAKER', 'PROMO_TEMPLATES', 'EXPLAINER_VIDEOS', 'AI_CLIPPING', 'MUSIC_VIDEO'] },
  { id: 'post', label: 'Post', ids: ['IMPORT', 'EDIT', 'TRIM', 'PHOTO', 'UPSCALE', 'COMPOSITING', 'POST', 'SOUND', 'B_ROLL', 'LAYER_SPLIT'] },
  { id: 'ship', label: 'Ship', ids: ['ANALYSIS', 'REVIEW', 'REQUESTS', 'EXPORT'] },
];

export const CALM_SYSTEM_IDS: readonly string[] = [
  'AI_ASSISTANT', 'TEAM', 'PLUGINS', 'LOCAL_AI', 'GUIDE', 'CHANGELOG', 'ERROR_LOG', 'MCP', 'DESIGN_SYSTEM',
];

export const calmModeForWorkspace = (workspaceId: string): CalmModeId => {
  const found = CALM_MODES.find((mode) => mode.ids.includes(workspaceId));
  return found ? found.id : 'home';
};
