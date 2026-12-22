/**
 * Script Cue Timeline: pure, framework-free logic. No React, no DOM.
 */
import type { ShotPrompt } from '../types.ts';
import type {
  CueTimelineState,
  CueTimingBuffers,
  ScriptCue,
  ScriptCueCategory,
} from './types.ts';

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

// Tie-break rule: among cues active at timeSec, the one that STARTS latest wins; if two
// share the exact same startSec, the one earlier in the `cues` array wins. The strict `<`
// comparison below already gives this: a later cue only replaces `best` when it starts
// strictly after it, so among equal-startSec cues the first one encountered sticks.
export function findActiveCue(cues: ScriptCue[], timeSec: number): ScriptCue | null {
  let best: ScriptCue | null = null;
  for (const cue of cues) {
    if (timeSec >= cue.startSec && timeSec < cue.endSec) {
      if (!best || cue.startSec > best.startSec) best = cue;
    }
  }
  return best;
}

/** All cues whose [startSec, endSec) window contains timeSec, sorted by startSec ascending. */
export function findActiveCues(cues: ScriptCue[], timeSec: number): ScriptCue[] {
  if (!Array.isArray(cues)) return [];
  return cues
    .filter((cue) => cue && timeSec >= cue.startSec && timeSec < cue.endSec)
    .sort((a, b) => a.startSec - b.startSec);
}

/** Expands a cue's own window by the applicable global + per-category buffers. */
export function getVisibilityWindow(
  cue: ScriptCue,
  buffers: CueTimingBuffers | undefined,
): { startSec: number; endSec: number } {
  if (!cue || !buffers) {
    return { startSec: cue?.startSec ?? 0, endSec: cue?.endSec ?? 0 };
  }
  const perCategory = cue.category ? buffers.perCategory?.[cue.category] : undefined;
  const beforeSec = (Number.isFinite(buffers.globalBeforeSec) ? buffers.globalBeforeSec : 0)
    + (perCategory && Number.isFinite(perCategory.beforeSec) ? perCategory.beforeSec : 0);
  const afterSec = (Number.isFinite(buffers.globalAfterSec) ? buffers.globalAfterSec : 0)
    + (perCategory && Number.isFinite(perCategory.afterSec) ? perCategory.afterSec : 0);
  const startSec = Math.max(0, cue.startSec - beforeSec);
  const endSec = Math.max(startSec, cue.endSec + afterSec);
  return { startSec, endSec };
}

/** Same semantics as findActiveCues but checking each cue's buffered window. */
export function findActiveCuesWithBuffers(
  cues: ScriptCue[],
  timeSec: number,
  buffers: CueTimingBuffers | undefined,
): ScriptCue[] {
  if (!Array.isArray(cues)) return [];
  return cues
    .filter((cue) => {
      if (!cue) return false;
      const { startSec, endSec } = getVisibilityWindow(cue, buffers);
      return timeSec >= startSec && timeSec < endSec;
    })
    .sort((a, b) => a.startSec - b.startSec);
}

/** Buckets cues by category (missing category -> 'uncategorized'), each sorted by startSec. */
export function groupCuesByCategory(
  cues: ScriptCue[],
): Partial<Record<ScriptCueCategory | 'uncategorized', ScriptCue[]>> {
  const result: Partial<Record<ScriptCueCategory | 'uncategorized', ScriptCue[]>> = {};
  if (!Array.isArray(cues)) return result;
  for (const cue of cues) {
    if (!cue) continue;
    const key: ScriptCueCategory | 'uncategorized' = cue.category ?? 'uncategorized';
    if (!result[key]) result[key] = [];
    result[key]!.push(cue);
  }
  for (const key of Object.keys(result) as Array<ScriptCueCategory | 'uncategorized'>) {
    result[key]!.sort((a, b) => a.startSec - b.startSec);
  }
  return result;
}

/** Creates a cue anchored to a piece of selected script text, the same way createCue does. */
export function createCueFromSelection(
  state: CueTimelineState,
  selection: { text: string; startIndex: number; endIndex: number },
  timeSec: number,
  windowSec?: number,
): CueTimelineState {
  const text = typeof selection?.text === 'string' ? selection.text : '';
  const trimmed = text.trim();
  const label = trimmed.length > 60 ? `${trimmed.slice(0, 60).trimEnd()}…` : trimmed;
  const start = Number.isFinite(timeSec) && timeSec >= 0 ? timeSec : 0;
  const end = start + (Number.isFinite(windowSec) && (windowSec as number) >= 0 ? (windowSec as number) : 3);
  const startIndex = Number.isFinite(selection?.startIndex) ? selection.startIndex : undefined;
  const endIndex = Number.isFinite(selection?.endIndex) ? selection.endIndex : undefined;
  const cue: Omit<ScriptCue, 'id'> = {
    label: label || 'Selection',
    startSec: start,
    endSec: end,
    ...(startIndex !== undefined ? { startIndex } : {}),
    ...(endIndex !== undefined ? { endIndex } : {}),
    ...(text ? { quote: text } : {}),
  };
  return createCue(state, cue);
}

/** Re-finds each cue's quote in a changed script, keeping offsets in sync where possible. */
export function realignCues(
  cues: ScriptCue[],
  oldScriptText: string,
  newScriptText: string,
): ScriptCue[] {
  if (!Array.isArray(cues)) return [];
  const newText = typeof newScriptText === 'string' ? newScriptText : '';

  const findNearest = (needle: string, oldIndex: number): number => {
    if (!needle) return -1;
    // Fast path: still at the same position.
    if (newText.startsWith(needle, oldIndex)) return oldIndex;
    const maxOffset = Math.max(newText.length, oldIndex);
    const offsets = [0, 20, 50, 100, 200, 500, 1000];
    let offset = 0;
    while (offset <= maxOffset) {
      for (const delta of offset === 0 ? [0] : [offset, -offset]) {
        const pos = oldIndex + delta;
        if (pos < 0 || pos > newText.length) continue;
        if (newText.startsWith(needle, pos)) return pos;
      }
      const nextIndex = offsets.findIndex((value) => value > offset);
      offset = nextIndex >= 0 ? offsets[nextIndex] : offset + 500;
      if (nextIndex < 0 && offset > maxOffset) break;
    }
    // Final sweep over the whole text, nearest-to-old-position first.
    let bestPos = -1;
    let bestDist = Infinity;
    let searchFrom = 0;
    for (;;) {
      const found = newText.indexOf(needle, searchFrom);
      if (found < 0) break;
      const dist = Math.abs(found - oldIndex);
      if (dist < bestDist) {
        bestDist = dist;
        bestPos = found;
      }
      searchFrom = found + 1;
    }
    return bestPos;
  };

  return cues.map((cue) => {
    if (!cue || !cue.quote || typeof cue.startIndex !== 'number') return cue;
    const quote = cue.quote;
    let pos = findNearest(quote, cue.startIndex);
    let matchedLength = quote.length;
    if (pos < 0 && quote.length > 15) {
      const shortQuote = quote.slice(0, 15);
      pos = findNearest(shortQuote, cue.startIndex);
      matchedLength = shortQuote.length;
    }
    if (pos < 0) return cue;
    return { ...cue, startIndex: pos, endIndex: pos + matchedLength };
  });
}

export function exportCuesJson(state: CueTimelineState): string {
  return JSON.stringify({ version: 1, cues: state.cues }, null, 2);
}

const VALID_CUE_CATEGORIES: ReadonlySet<string> = new Set([
  'dialogue',
  'action',
  'camera',
  'shot',
  'audio',
  'vfx',
  'transition',
  'environment',
]);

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
  if (obj.category !== undefined && (typeof obj.category !== 'string' || !VALID_CUE_CATEGORIES.has(obj.category))) {
    return false;
  }
  if (obj.startIndex !== undefined && (typeof obj.startIndex !== 'number' || !Number.isFinite(obj.startIndex))) {
    return false;
  }
  if (obj.endIndex !== undefined && (typeof obj.endIndex !== 'number' || !Number.isFinite(obj.endIndex))) {
    return false;
  }
  if (obj.quote !== undefined && typeof obj.quote !== 'string') return false;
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
