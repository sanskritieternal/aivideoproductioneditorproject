/**
 * Script Cue Timeline: types for syncing script/scene cues against a reference video,
 * with manual time-coded windows the user drags in on the timeline.
 */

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
}

export interface CueVideoSource {
  kind: 'file' | 'url';
  /** An object URL (for 'file') or a remote URL (for 'url'). */
  url: string;
  fileName?: string;
}

export interface CueTimelineState {
  videoSource: CueVideoSource | null;
  cues: ScriptCue[];
}

export const EMPTY_CUE_TIMELINE_STATE: CueTimelineState = { videoSource: null, cues: [] };
