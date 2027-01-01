import type React from 'react';
import type { Workspace } from '../types';
import { UIMode, getWorkspaceDisplayLabel, getWorkspaceGroupDisplayLabel } from './uiModes';
import {
  TagIcon,
  ScriptIcon,
  BoxIcon,
  FolderIcon,
  UploadIcon,
  EditIcon,
  TrimIcon,
  ColorIcon,
  ExportIcon,
  ImageIcon,
  VideoIcon,
  SparklesIcon,
  UserCircleIcon,
  BrainCircuitIcon,
  InfoIcon,
  ClipboardCheckIcon,
  ListIcon,
  LayersIcon,
  MusicNoteIcon,
  MapIcon,
  GridIcon,
  ClapperboardIcon,
  HomeIcon,
  BrainIcon,
  WandSparklesIcon,
  LandscapeIcon,
  CameraIcon,
  FilmIcon,
  PaletteIcon,
  ApertureIcon,
  MessageIcon,
  AudioIcon,
} from '../components/icons';
import { STUDIO_TOOLS, studioToolsForGroup, type StudioToolEntry } from '../workspaces/studioToolsRegistry';

export type WorkspaceNavIcon = React.FC<{ className?: string }>;

export type WorkspaceNavItem = {
  id: Workspace;
  name: string;
  description: string;
  icon: WorkspaceNavIcon;
};

export type WorkspaceNavGroup = {
  id: string;
  name: string;
  description: string;
  icon: WorkspaceNavIcon;
  items: WorkspaceNavItem[];
};

const BASE_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    id: 'PROJECTS',
    name: 'Project',
    description: 'Brief, assets, research',
    icon: ScriptIcon,
    items: [
      { id: 'DASHBOARD', name: 'Dashboard', description: 'Overview of recent projects and activity', icon: HomeIcon },
      { id: 'PROJECTS', name: 'Projects', description: 'Browse, open, rename or delete projects', icon: FolderIcon },
      { id: 'DISTRIBUTION', name: 'Distribution', description: 'Every platform a project posts to, with its time and state', icon: ListIcon },
      { id: 'RUNS', name: 'Runs', description: 'Work running in the background, in every project', icon: ListIcon },
      { id: 'PROJECT', name: 'Project work', description: 'Story, shots, production plan', icon: ClapperboardIcon },
      { id: 'MICRODRAMA', name: 'Microdrama', description: 'Mobile-first 9:16 series pipeline', icon: FilmIcon },
      { id: 'SERIES', name: 'Series', description: 'Seasons, world, cast and episodes of a long story', icon: LayersIcon },
      { id: 'ASSET_LIBRARY', name: 'Library', description: 'Reusable media and packs', icon: BoxIcon },
      { id: 'MOODBOARD', name: 'Moodboard', description: 'Visual direction and references', icon: PaletteIcon },
      { id: 'BRAND_KIT', name: 'Brand Kit', description: 'Channel logos stamped on the finished video', icon: TagIcon },
      { id: 'OUTFIT', name: 'Outfit & Wardrobe', description: 'Character base and clothing references per outfit', icon: UserCircleIcon },
      { id: 'NOTEBOOKLM', name: 'Research', description: 'Source notes and context', icon: BrainIcon },
      { id: 'TEAM', name: 'Team', description: 'Collaboration, shared spaces, chat', icon: UserCircleIcon },
      { id: 'PLUGINS', name: 'Plugins', description: 'Install packs, LUTs and host plugins', icon: LayersIcon },
      { id: 'LOCAL_AI', name: 'Local AI', description: 'Models on your computer; opens in Settings', icon: BrainCircuitIcon },
    ],
  },
  {
    id: 'SCRIPT_GENERATOR',
    name: 'Script Generator',
    description: 'Niches, structures, styles and extras for generated scripts',
    icon: ScriptIcon,
    items: [
      { id: 'SCRIPT_GEN_RUNS', name: 'Runs', description: 'Your generator runs, one film each', icon: ListIcon },
      { id: 'SCRIPT_GEN_TOPICS', name: 'Topics', description: 'Pick a niche, a type and a topic, then start a film with the niche setup', icon: TagIcon },
      { id: 'SCRIPT_GEN_WIZARD', name: 'Wizard', description: 'Brief, research, bible, script and shots for the open run', icon: WandSparklesIcon },
      { id: 'SCRIPT_GEN_LIBRARY', name: 'Library', description: 'Niches, structures, visual styles, shot presets, music styles and extras', icon: LayersIcon },
      { id: 'SCRIPT_GEN_SETTINGS', name: 'Generator settings', description: 'Where the AI runs, import from the old generator folder and storage', icon: ListIcon },
    ],
  },
  {
    id: 'SCENE_TOOLS',
    name: 'Scene Tools',
    description: 'Write the script, block the camera, sync cues and manage takes for a scene',
    icon: ClapperboardIcon,
    items: [
      { id: 'AUTEUR_SCRIPT_STUDIO', name: 'Auteur Script Studio', description: 'Write and audit a script in the Auteur grammar, with an AI co-writer', icon: ScriptIcon },
      { id: 'CHOREOGRAPHY', name: 'Choreography Sketchbook', description: 'Type a camera and blocking score, see it played on a simple 3D stage', icon: CameraIcon },
      { id: 'SCRIPT_CUE_TIMELINE', name: 'Script Cue Timeline', description: 'Sync the script to a reference or final video, cue by cue', icon: ClipboardCheckIcon },
      { id: 'SHOT_MANAGER', name: 'Shot & Take Manager', description: 'Browse, reorder and archive each shot’s takes', icon: GridIcon },
    ],
  },
  {
    id: 'CREATE',
    name: 'Create',
    description: 'Generate and import media',
    icon: SparklesIcon,
    items: [
      { id: 'SCRIPTFLOW', name: 'ScriptFlow Gen', description: 'Script to scenes, prompts and clips in one pass', icon: ScriptIcon },
      { id: 'BULK_QUEUE', name: 'Bulk queue', description: 'Many prompts to many videos or images', icon: ListIcon },
      { id: 'IMPORT', name: 'Import', description: 'Bring footage and audio in', icon: UploadIcon },
      { id: 'DESIGN', name: 'Design', description: 'Compose title cards and social assets', icon: ImageIcon },
      { id: 'IMAGE_GEN', name: 'Images', description: 'Create stills and references', icon: WandSparklesIcon },
      { id: 'VIDEO_GEN', name: 'Video', description: 'Generate motion clips', icon: VideoIcon },
      { id: 'NODES', name: 'Nodes', description: 'Build advanced AI chains', icon: LayersIcon },
      { id: 'SET_DESIGN', name: 'Set Design', description: 'Arrange props and cameras', icon: CameraIcon },
      { id: 'SCENE_MAP', name: 'Scene Map', description: 'Floor plan, blocking and camera plan', icon: GridIcon },
      { id: 'PREVIS', name: '3D Previs', description: 'Script to 3D scenes, cameras and animatic', icon: CameraIcon },
      { id: 'WORLD_GEN', name: 'World', description: 'Develop worlds and settings', icon: LandscapeIcon },
      { id: 'AVATAR', name: 'Avatar', description: 'Characters and presenters', icon: UserCircleIcon },
      { id: 'VOICE', name: 'Voice', description: 'Text to speech with free and premium voices', icon: AudioIcon },
      { id: 'SOUND', name: 'Sound', description: 'Voice, music, and effects', icon: MusicNoteIcon },
    ],
  },
  {
    id: 'EDITING',
    name: 'Edit',
    description: 'Cut, enhance, finish',
    icon: EditIcon,
    items: [
      { id: 'EDIT', name: 'Timeline', description: 'Assemble the main timeline', icon: EditIcon },
      { id: 'PHOTO', name: 'Photo', description: 'Retouch and prepare stills', icon: ApertureIcon },
      { id: 'UPSCALE', name: 'Upscale', description: 'Improve resolution and detail', icon: SparklesIcon },
      { id: 'COMPOSITING', name: 'Composite', description: 'Layer, key, and blend shots', icon: LayersIcon },
      { id: 'TRIM', name: 'Trim', description: 'Tighten selected clips', icon: TrimIcon },
      { id: 'POST', name: 'Color', description: 'Grade and polish the look', icon: ColorIcon },
    ],
  },
  {
    id: 'REVIEW',
    name: 'Review',
    description: 'Check quality and requests',
    icon: BrainCircuitIcon,
    items: [
      { id: 'ANALYSIS', name: 'Analysis', description: 'Find pacing and quality issues', icon: BrainCircuitIcon },
      { id: 'AI_ASSISTANT', name: 'AI Assistant', description: 'Plan and act with your production copilot', icon: MessageIcon },
      { id: 'REVIEW', name: 'Director', description: 'Approve and annotate work', icon: ClipboardCheckIcon },
      { id: 'REQUESTS', name: 'Requests', description: 'Handle change requests', icon: ListIcon },
    ],
  },
  {
    id: 'DELIVERY',
    name: 'Deliver',
    description: 'Render and deliver',
    icon: ExportIcon,
    items: [{ id: 'EXPORT', name: 'Export', description: 'Choose format and render', icon: ExportIcon }],
  },
  {
    id: 'HELP',
    name: 'Help',
    description: 'Guide, version history, agent connection and design system',
    icon: InfoIcon,
    items: [
      { id: 'GUIDE', name: 'Guide', description: 'How to use each page, how packages are written and imported', icon: InfoIcon },
      { id: 'CHANGELOG', name: 'Changelog', description: 'Version history: what changed in every release', icon: ListIcon },
      { id: 'ERROR_LOG', name: 'Error log', description: 'Every failed generation, why it failed and what to do', icon: ClipboardCheckIcon },
      { id: 'MCP', name: 'MCP', description: 'Connect Claude, Codex or another agent and see its tools', icon: LayersIcon },
      { id: 'DESIGN_SYSTEM', name: 'Design system', description: 'Colours, type, buttons and fields the app is built from', icon: PaletteIcon },
    ],
  },
];

/**
 * Adds the registered Studio Tools (src/workspaces/studioToolsRegistry.ts) to the end of the
 * sidebar group each one names. A tool naming a group that does not exist is skipped.
 */
export const withStudioTools = (
  groups: WorkspaceNavGroup[],
  tools: readonly StudioToolEntry[] = STUDIO_TOOLS,
): WorkspaceNavGroup[] =>
  groups.map((group) => {
    const added = studioToolsForGroup(group.id, tools)
      .map((tool): WorkspaceNavItem => ({
        id: tool.id as Workspace,
        name: tool.name,
        description: tool.description,
        icon: tool.icon,
      }));
    return added.length ? { ...group, items: [...group.items, ...added] } : group;
  });

export const WORKSPACE_NAV_GROUPS: WorkspaceNavGroup[] = withStudioTools(BASE_NAV_GROUPS);

export type ResolveWorkspaceNavParams = {
  activeWorkspace: Workspace;
  uiMode: UIMode;
  allowedWorkspaces?: Workspace[];
  showReview?: boolean;
  showRequests?: boolean;
};

export type ResolvedWorkspaceNav = {
  groups: WorkspaceNavGroup[];
  items: WorkspaceNavItem[];
  activeGroup: WorkspaceNavGroup | undefined;
  activeItem: WorkspaceNavItem | undefined;
  activeIndex: number;
  nextItem: WorkspaceNavItem | undefined;
  previousItem: WorkspaceNavItem | undefined;
};

/**
 * Filters the static nav tree to what the current mode/role can see and
 * resolves the active + neighbouring entries. Shared by the sidebar and the
 * toolbar breadcrumb so both always agree.
 */
export const resolveWorkspaceNav = ({
  activeWorkspace,
  uiMode,
  allowedWorkspaces,
  showReview = true,
  showRequests = true,
}: ResolveWorkspaceNavParams): ResolvedWorkspaceNav => {
  const allowed = allowedWorkspaces ? new Set(allowedWorkspaces) : null;

  const groups = WORKSPACE_NAV_GROUPS
    .map((group) => {
      const items = group.items
        .filter((item) => {
          if (allowed && !allowed.has(item.id)) return false;
          if (!showReview && item.id === 'REVIEW') return false;
          if (!showRequests && item.id === 'REQUESTS') return false;
          return true;
        })
        .map((item) => ({
          ...item,
          name: getWorkspaceDisplayLabel(item.id, item.name, uiMode),
        }));
      return {
        ...group,
        name: getWorkspaceGroupDisplayLabel(group.id, group.name, uiMode),
        items,
      };
    })
    .filter((group) => group.items.length > 0);

  const items = groups.flatMap((group) => group.items);
  const activeGroup = groups.find((group) => group.items.some((item) => item.id === activeWorkspace));
  const activeItem = activeGroup?.items.find((item) => item.id === activeWorkspace);
  const activeIndex = items.findIndex((item) => item.id === activeWorkspace);

  return {
    groups,
    items,
    activeGroup,
    activeItem,
    activeIndex,
    nextItem: activeIndex >= 0 ? items[activeIndex + 1] : undefined,
    previousItem: activeIndex > 0 ? items[activeIndex - 1] : undefined,
  };
};
