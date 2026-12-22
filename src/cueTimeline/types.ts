/**
 * Script Cue Timeline: types for syncing script/scene cues against a reference video,
 * with manual time-coded windows the user drags in on the timeline.
 */

/** One of eight broad kinds of cue a script-timeline row can be filed under. */
export type ScriptCueCategory =
  | 'dialogue'
  | 'action'
  | 'camera'
  | 'shot'
  | 'audio'
  | 'vfx'
  | 'transition'
  | 'environment';

/** Distinct, reasonably readable colors for each cue category, for the multi-track view. */
export const CUE_CATEGORY_COLORS: Record<ScriptCueCategory, string> = {
  dialogue: '#3B82F6',
  action: '#F59E0B',
  camera: '#8B5CF6',
  shot: '#10B981',
  audio: '#EC4899',
  vfx: '#06B6D4',
  transition: '#F43F5E',
  environment: '#84CC16',
};

export interface ScriptCue {
  id: string;
  /** Matches a ShotPrompt.sceneNumber (as a string) or a free scene label. */
  sceneId?: string;
  /** Matches ShotPrompt.shotId when the cue is tied to one shot. */
  shotId?: string;
  /** Short text shown on the timeline (e.g. the script line, or a scene slugline). */
  label: string;
  startSec: number;
  /** Must be >= startSec. */
  endSec: number;
  note?: string;
  /** 0-10, set when a cue was auto-filled from an existing take review score. */
  autoScore?: number;
  /** Which multi-track row this cue belongs on. Absent means uncategorized. */
  category?: ScriptCueCategory;
  /** Character offset into a script's plain text where this cue's anchor starts. */
  startIndex?: number;
  /** Character offset into a script's plain text where this cue's anchor ends. */
  endIndex?: number;
  /** The exact substring at startIndex/endIndex when the cue was created, used to re-find it later. */
  quote?: string;
}

export interface CueVideoSource {
  kind: 'file' | 'url';
  /** An object URL (for 'file') or a remote URL (for 'url'). */
  url: string;
  fileName?: string;
}

/** Extra seconds shown before/after a cue's own window, globally and per category. */
export interface CueTimingBuffers {
  globalBeforeSec: number;
  globalAfterSec: number;
  perCategory?: Partial<Record<ScriptCueCategory, { beforeSec: number; afterSec: number }>>;
}

export const DEFAULT_TIMING_BUFFERS: CueTimingBuffers = { globalBeforeSec: 0, globalAfterSec: 0 };

export interface CueTimelineState {
  videoSource: CueVideoSource | null;
  cues: ScriptCue[];
  /** Optional project-level visibility buffers. Absent means no buffer (today's exact behavior). */
  timingBuffers?: CueTimingBuffers;
}

export const EMPTY_CUE_TIMELINE_STATE: CueTimelineState = { videoSource: null, cues: [] };
