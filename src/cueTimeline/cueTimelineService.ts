/**
 * Script Cue Timeline: pure, framework-free logic. No React, no DOM.
 */
import type { ShotPrompt } from '../types.ts';
import type { CueTimelineState, ScriptCue } from './types.ts';

const makeCueId = (): string => `cue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const clampTimes = (startSec: number, endSec: number): { startSec: number; endSec: number } => {
  const start = Number.isFinite(startSec) && startSec >= 0 ? startSec : 0;
  let end = Number.isFinite(endSec) && endSec >= 0 ? endSec : 0;
  if (end < start) end = start;
  return { startSec: start, endSec: end };
};

export function createCue(state: CueTimelineState, cue: Omit<ScriptCue, 'id'>): CueTimelineState {
  const { startSec, endSec } = clampTimes(cue.startSec, cue.endSec);
  const next: ScriptCue = { ...cue, startSec, endSec, id: makeCueId() };
  return { ...state, cues: [...state.cues, next] };
}

export function updateCue(state: CueTimelineState, id: string, patch: Partial<ScriptCue>): CueTimelineState {
  return {
    ...state,
    cues: state.cues.map((existing) => {
      if (existing.id !== id) return existing;
      const merged: ScriptCue = { ...existing, ...patch, id: existing.id };
      const { startSec, endSec } = clampTimes(merged.startSec, merged.endSec);
      return { ...merged, startSec, endSec };
    }),
  };
}

export function deleteCue(state: CueTimelineState, id: string): CueTimelineState {
  return { ...state, cues: state.cues.filter((cue) => cue.id !== id) };
}

export function reorderCues(state: CueTimelineState): CueTimelineState {
  const cues = state.cues
    .map((cue, index) => ({ cue, index }))
    .sort((a, b) => a.cue.startSec - b.cue.startSec || a.index - b.index)
    .map((entry) => entry.cue);
  return { ...state, cues };
}

export function findActiveCue(cues: ScriptCue[], timeSec: number): ScriptCue | null {
  let best: ScriptCue | null = null;
  for (const cue of cues) {
    if (timeSec >= cue.startSec && timeSec < cue.endSec) {
      if (!best || cue.startSec < best.startSec) best = cue;
    }
  }
  return best;
}

export function exportCuesJson(state: CueTimelineState): string {
  return JSON.stringify({ version: 1, cues: state.cues }, null, 2);
}

const isValidCue = (value: unknown): value is ScriptCue => {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return false;
  if (typeof obj.label !== 'string') return false;
  if (typeof obj.startSec !== 'number' || !Number.isFinite(obj.startSec)) return false;
  if (typeof obj.endSec !== 'number' || !Number.isFinite(obj.endSec)) return false;
  if (obj.sceneId !== undefined && typeof obj.sceneId !== 'string') return false;
  if (obj.shotId !== undefined && typeof obj.shotId !== 'string') return false;
  if (obj.note !== undefined && typeof obj.note !== 'string') return false;
  if (obj.autoScore !== undefined && typeof obj.autoScore !== 'number') return false;
  return true;
};

export function importCuesJson(json: string): ScriptCue[] {
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return [];
    const rawCues = (parsed as Record<string, unknown>).cues;
    if (!Array.isArray(rawCues)) return [];
    const result: ScriptCue[] = [];
    for (const rawCue of rawCues) {
      if (!isValidCue(rawCue)) continue;
      const { startSec, endSec } = clampTimes(rawCue.startSec, rawCue.endSec);
      result.push({ ...rawCue, startSec, endSec });
    }
    return result;
  } catch {
    return [];
  }
}

const deriveAutoScore = (shot: ShotPrompt): number | undefined => {
  const reviews = Array.isArray(shot.videoReviews) ? shot.videoReviews : [];
  const scores = reviews
    .map((review) => (review && typeof review.score === 'number' && Number.isFinite(review.score) ? review.score : null))
    .filter((score): score is number => score !== null);
  if (scores.length > 0) {
    const avg = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return Math.round(avg * 10) / 10;
  }
  return undefined;
};

export function autoFillCuesFromReviews(shotPrompts: ShotPrompt[]): ScriptCue[] {
  if (!Array.isArray(shotPrompts)) return [];
  const result: ScriptCue[] = [];
  for (const shot of shotPrompts) {
    if (!shot || typeof shot !== 'object') continue;
    const hasReviews = Array.isArray(shot.videoReviews) && shot.videoReviews.length > 0;
    const hasComparison = Boolean(shot.videoTakeComparison);
    if (!hasReviews && !hasComparison) continue;
    let autoScore: number | undefined;
    try {
      autoScore = deriveAutoScore(shot);
    } catch {
      autoScore = undefined;
    }
    const label = shot.shotLabel || `Shot ${shot.shot}`;
    const cue: ScriptCue = {
      id: makeCueId(),
      label,
      shotId: shot.shotId,
      startSec: 0,
      endSec: 0,
      ...(autoScore !== undefined ? { autoScore } : {}),
    };
    result.push(cue);
  }
  return result;
}
