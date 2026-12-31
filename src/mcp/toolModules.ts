/**
 * MCP tool modules for the "ai-video-studio" server.
 *
 * Every page/feature contributes a module with JSON-schema tools. App.tsx
 * merges all modules into the tool list it publishes to the local MCP server
 * (see `registerStudioTools` in services/localAgentsService.ts), so new
 * features become agent-drivable without touching the App tool table.
 *
 * Handlers get a `StudioToolContext`: read access to the current project
 * state plus a small set of write actions provided by App.tsx. UI-only state
 * (e.g. an export queue that lives in a page component) is reached through
 * live commands (see liveCommands.ts).
 */
import type { MediaItem, TimelineClip, TimelineTrack, Workspace } from '../types';
import { gatePaidTool } from './paidApproval.ts';
import { TOOL_MARKS } from './toolMarks.ts';

export type JsonSchema = {
  type: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  required?: string[];
  enum?: Array<string | number>;
  minimum?: number;
  maximum?: number;
};

export type StudioState = {
  activeWorkspace: Workspace;
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  mediaItems: MediaItem[];
  playheadPosition: number;
  selectedClipId: string | null;
  projectPath: string | null;
  /** Optional project extensions (markers, soundMix, compositions …). */
  extras: Record<string, unknown>;
};

export type StudioActions = {
  setActiveWorkspace: (workspace: Workspace) => void;
  updateClip: (clip: TimelineClip) => void;
  setTimelineClips: (clips: TimelineClip[]) => void;
  setTimelineTracks: (tracks: TimelineTrack[]) => void;
  addMediaItem: (item: MediaItem) => void;
  setPlayhead: (seconds: number) => void;
  selectClip: (clipId: string | null) => void;
  setExtra: (key: string, value: unknown) => void;
};

export type StudioToolContext = {
  getState: () => StudioState;
  actions: StudioActions;
};

export type StudioToolResult = Record<string, unknown> & { ok?: boolean; message?: string };

export type StudioTool = {
  /** snake_case, prefixed by area: fx_, timeline_, export_, color_, … */
  name: string;
  description: string;
  parameters: JsonSchema;
  /** Marks tools that change project data (shown to users as "write"). */
  writes?: boolean;
  /** Spends provider credits (prefixed "[COSTS CREDITS]" in the description). */
  cost?: 'paid';
  /** Deletes or irreversibly overwrites data (prefixed "[DELETES]"). */
  destructive?: boolean;
  handler: (args: Record<string, unknown>, ctx: StudioToolContext) => Promise<StudioToolResult> | StudioToolResult;
};

export type StudioToolModule = {
  id: string;
  label: string;
  tools: StudioTool[];
};

// A generated image/video can come back as a data: URL many MB long — in a result's media
// item, a nested catalog entry, anywhere — and a reply that size overflows the MCP transport,
// dropping the connection even though the generation itself succeeded (see
// docs/qa-full-feature-test-2026-11-14.md #18). This was previously only applied inside the
// livePage tool framework, so any other tool module that happened to return a raw data: URL
// hit the same failure unprotected; applying it once here, centrally, covers every tool.
const DATA_URL_INLINE_LIMIT = 2000;
export const shortenDataUrls = <T>(value: T): T => {
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > DATA_URL_INLINE_LIMIT) {
      const mime = value.slice(5, value.indexOf(';', 5) > -1 ? value.indexOf(';', 5) : value.indexOf(',', 5));
      return `(embedded ${mime || 'file'}, ${Math.round(value.length / 1024)} KB as base64 — too large to inline; save the project and read it from the media bin instead)` as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((entry) => shortenDataUrls(entry)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) out[key] = shortenDataUrls(entry);
    return out as T;
  }
  return value;
};

const modules = new Map<string, StudioToolModule>();
const listeners = new Set<() => void>();

export function registerStudioToolModule(module: StudioToolModule): void {
  for (const tool of module.tools) {
    if (!/^[a-z][a-z0-9_]*$/.test(tool.name)) throw new Error(`Invalid MCP tool name "${tool.name}" (use snake_case).`);
  }
  // The delete mark of toolMarks.ts reaches the description and the MCP page.
  for (const tool of module.tools) if (TOOL_MARKS[tool.name]?.includes('delete')) tool.destructive = true;
  modules.set(module.id, module);
  listeners.forEach((listener) => listener());
}

export function listStudioToolModules(): StudioToolModule[] {
  return [...modules.values()];
}

export function subscribeStudioToolModules(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Declarations + executor in the shape `registerStudioTools` expects. */
export function collectStudioTools(getContext: () => StudioToolContext) {
  const declarations: Array<{ name: string; description: string; parameters: JsonSchema }> = [];
  const executor: Record<string, (args: Record<string, unknown>) => Promise<StudioToolResult>> = {};
  const seen = new Set<string>();
  for (const module of modules.values()) {
    for (const tool of module.tools) {
      if (seen.has(tool.name)) throw new Error(`Duplicate MCP tool name "${tool.name}" (module ${module.id}).`);
      seen.add(tool.name);
      const prefix = `${tool.cost === 'paid' ? '[COSTS CREDITS] ' : ''}${tool.destructive ? '[DELETES] ' : ''}`;
      declarations.push({ name: tool.name, description: `${prefix}${tool.description}${tool.writes ? ' (changes the project)' : ''}`, parameters: tool.parameters });
      executor[tool.name] = async (args) => {
        try {
          // A paid tool the agent has confirmed still needs the spending limits and a person's yes (see paidApproval.ts).
          if (tool.cost === 'paid' && (args ?? {}).confirm === true) {
            const gate = await gatePaidTool(tool.name, { model: (args ?? {}).model });
            if (!gate.ok) return { ok: false, message: gate.message, ...(gate.approval ? { approval: gate.approval } : {}) };
          }
          const result = await tool.handler(args ?? {}, getContext());
          // Most handlers destructure the exact fields they expect and correctly error on a
          // missing one, but a few just read `args.someField` directly — a caller who gets a
          // field name slightly wrong there (e.g. `label` instead of `name`) gets no signal
          // at all: the call quietly "succeeds" having silently dropped the value. Known
          // schemas (`settings`, free-form passthroughs) use their own nested validation, so
          // only flag this at the top level, and only as a warning — never fail a call that
          // already produced a real result just because of this.
          const known = new Set(Object.keys(tool.parameters.properties ?? {}));
          const unknown = Object.keys(args ?? {}).filter((key) => !known.has(key));
          return unknown.length
            ? shortenDataUrls({ ok: true, ...result, _unknownParameters: `These parameters are not recognized by ${tool.name} and were ignored: ${unknown.join(', ')}. Known parameters: ${[...known].join(', ') || '(none)'}.` })
            : shortenDataUrls({ ok: true, ...result });
        } catch (error) {
          return { ok: false, message: error instanceof Error ? error.message : String(error) };
        }
      };
    }
  }
  return { declarations, executor };
}

// ------------------------------------------------------------ helpers for handlers

export const str = (args: Record<string, unknown>, key: string, fallback?: string): string => {
  const value = args[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (fallback !== undefined) return fallback;
  throw new Error(`Parameter "${key}" is required.`);
};

export const numArg = (args: Record<string, unknown>, key: string, fallback?: number): number => {
  const value = typeof args[key] === 'string' ? Number(args[key]) : args[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`Parameter "${key}" must be a number.`);
};

export const findClip = (ctx: StudioToolContext, clipId?: unknown): TimelineClip => {
  const state = ctx.getState();
  const id = typeof clipId === 'string' && clipId ? clipId : state.selectedClipId;
  const clip = state.timelineClips.find((entry) => entry.id === id);
  if (!clip) throw new Error(id ? `Clip ${id} not found.` : 'No clip selected; pass clipId.');
  return clip;
};
