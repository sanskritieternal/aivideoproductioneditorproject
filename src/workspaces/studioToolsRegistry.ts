import type React from 'react';
import type { MediaItem } from '../types.ts';
import type { UIMode } from '../config/uiModes.ts';
import { ReelIcon } from '../reel/reelIcon.ts';
import { PromoIcon } from '../promo/promoIcon.ts';
import { ExplainerIcon } from '../explainer/explainerIcon.ts';
import { ClippingIcon } from '../clipping/clippingIcon.ts';
import { BrollIcon } from '../broll/brollIcon.ts';
import { LayerSplitIcon } from '../layerSplit/layerSplitIcon.ts';
import { MusicVideoIcon } from '../musicVideo/musicVideoIcon.ts';
import type { StudioToolContext } from '../mcp/toolModules.ts';

/**
 * Registration seam for the Studio Tools (Reel Maker, promo templates, explainer
 * videos, analysis tools, ...). See future-improvements/34-studio-tools-master-plan.md.
 *
 * A new screen adds ONE entry to STUDIO_TOOLS below and nothing else: the
 * Workspace type, the sidebar, the mode filter, the assistant's page list and
 * the page switch in App.tsx all read this list. Keep each screen's code in its
 * own folder and load it lazily through `load`, so it costs nothing until opened.
 */

/** Sidebar groups a tool may sit in (ids from WORKSPACE_NAV_GROUPS). */
export type StudioToolGroup = 'CREATE' | 'EDITING' | 'REVIEW';

/** What the host gives every registered screen. Keep it small; add a field only when two tools need it. */
export type StudioToolProps = {
  /** Adds a finished file to the project's media bin. */
  onAddGeneratedMedia: (item: MediaItem) => void;
  /** Opens the API keys / settings dialog. */
  onOpenSettings: () => void;
  /** Switches the editor to another page by its workspace id. */
  onNavigate: (workspace: string) => void;
  /** Adds a finished file to the media bin and lays it on the timeline at the playhead. */
  onAddToTimeline?: (item: MediaItem) => void;
  /** The open project, and the project tools that make its shots (Music Video, B-roll Finder, Split into Layers). */
  studio?: { context: StudioToolContext; tools: Record<string, (args: any) => Promise<unknown>> };
};

export type StudioToolIcon = React.FC<{ className?: string }>;

export type StudioToolEntry = {
  /** Workspace id: UPPER_SNAKE_CASE, unique, never one of the built-in ids. */
  id: string;
  /** Sidebar label. */
  name: string;
  /** One plain sentence, shown as the tooltip. */
  description: string;
  icon: StudioToolIcon;
  group: StudioToolGroup;
  /** UI modes that show it. Omit for all three. */
  modes?: readonly UIMode[];
  /** Prefixes of the MCP tools that operate this screen (for the page index). */
  mcpPrefixes?: readonly string[];
  /** Stays open (hidden) once visited, so work running on it goes on while another page is shown. */
  keepAlive?: boolean;
  /** Lazy import of the screen: `() => import('../reel/ReelMakerWorkspace')`. */
  load: () => Promise<{ default: React.ComponentType<StudioToolProps> }>;
};

/** Helper that keeps the id literals so the Workspace type can include them. */
export const defineStudioTools = <const T extends readonly StudioToolEntry[]>(tools: T): T => tools;

/**
 * THE LIST. One line per tool, appended here by the plan that builds it:
 *   33 Reel Maker, 36 Promo templates, 37 Explainer videos, 38 Analysis tools.
 * Do not reorder existing lines (it is the order in the sidebar).
 */
export const STUDIO_TOOLS = defineStudioTools([
  {
    id: 'REEL_MAKER',
    name: 'Reel Maker',
    description: 'A voiced, captioned vertical reel, or a set of short ads for one product',
    icon: ReelIcon,
    group: 'CREATE',
    mcpPrefixes: [],
    load: () => import('../reel/ReelMakerPage'),
  },
  {
    id: 'PROMO_TEMPLATES',
    name: 'Promo Templates',
    description: 'A promo video from a template, or motion graphics from a description',
    icon: PromoIcon,
    group: 'CREATE',
    mcpPrefixes: [],
    load: () => import('../promo/PromoWorkspace'),
  },
  {
    id: 'EXPLAINER_VIDEOS',
    name: 'Explainer Videos',
    description: 'A narrated whiteboard or chalkboard video, drawn on stroke by stroke from a topic or your script',
    icon: ExplainerIcon,
    group: 'CREATE',
    mcpPrefixes: [],
    load: () => import('../explainer/ExplainerWorkspace'),
    keepAlive: true,
  },
  {
    id: 'AI_CLIPPING',
    name: 'AI Clipping',
    description: 'Turn a long video into short clips: the best moments, cropped, captioned and never cut in a word',
    icon: ClippingIcon,
    group: 'CREATE',
    mcpPrefixes: ['clipping_'],
    load: () => import('../clipping/ClippingWorkspace'),
  },
  {
    id: 'B_ROLL',
    name: 'B-roll Finder',
    description: 'Free stock video or AI clips for each spoken line, placed above your main clip',
    icon: BrollIcon,
    group: 'EDITING',
    mcpPrefixes: ['broll_'],
    load: () => import('../broll/BrollWorkspace'),
  },
  {
    id: 'LAYER_SPLIT',
    name: 'Split into Layers',
    description: 'Cut a flat picture into subject, objects and background, with the gaps filled',
    icon: LayerSplitIcon,
    group: 'EDITING',
    mcpPrefixes: ['layersplit_'],
    load: () => import('../layerSplit/LayerSplitWorkspace'),
  },
  {
    id: 'MUSIC_VIDEO',
    name: 'Music Video',
    description: 'Turn a song and its lyrics into shots cut on the beat, with timed lyrics',
    icon: MusicVideoIcon,
    group: 'CREATE',
    mcpPrefixes: ['music_video_'],
    load: () => import('../musicVideo/MusicVideoWorkspace'),
  },
] as const);

export type StudioToolId = (typeof STUDIO_TOOLS)[number]['id'];

type Listable = readonly Pick<StudioToolEntry, 'id'>[];

export const isStudioToolId = (id: string, tools: Listable = STUDIO_TOOLS): boolean =>
  tools.some((tool) => tool.id === id);

export const findStudioTool = (id: string, tools: readonly StudioToolEntry[] = STUDIO_TOOLS): StudioToolEntry | undefined =>
  tools.find((tool) => tool.id === id);

/** The tools that sit in one sidebar group, in list order. */
export const studioToolsForGroup = (groupId: string, tools: readonly StudioToolEntry[] = STUDIO_TOOLS): StudioToolEntry[] =>
  tools.filter((tool) => tool.group === groupId);

/** Ids of the tools a UI mode shows. */
export const studioToolIdsForMode = (mode: UIMode, tools: readonly StudioToolEntry[] = STUDIO_TOOLS): string[] =>
  tools.filter((tool) => !tool.modes || tool.modes.includes(mode)).map((tool) => tool.id);

/** Problems with a list (empty when fine). Run by the unit test and by anyone adding a line. */
export const checkStudioTools = (tools: readonly StudioToolEntry[], builtinIds: readonly string[]): string[] => {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const tool of tools) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(tool.id)) problems.push(`${tool.id}: id must be UPPER_SNAKE_CASE`);
    if (seen.has(tool.id)) problems.push(`${tool.id}: listed twice`);
    seen.add(tool.id);
    if (builtinIds.includes(tool.id)) problems.push(`${tool.id}: clashes with a built-in page`);
    if (!tool.name.trim()) problems.push(`${tool.id}: empty name`);
    if (!tool.description.trim()) problems.push(`${tool.id}: empty description`);
  }
  return problems;
};
