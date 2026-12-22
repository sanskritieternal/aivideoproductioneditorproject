// Pure full-text search over shots for the Shot & Take Manager's
// Ctrl+Shift+F search panel (plan 102). No UI, no highlighting — just the
// matches and a plain-text snippet; the panel builds its own highlighting.

import type { ShotPrompt } from '../types.ts';

export type ShotSearchFieldKind = 'label' | 'number' | 'prompt' | 'note' | 'caption';

export interface ShotSearchMatch {
  field: ShotSearchFieldKind;
  snippet: string;
}

export interface ShotSearchResult {
  shot: ShotPrompt;
  matches: ShotSearchMatch[];
}

const SNIPPET_CONTEXT = 25;
const ELLIPSIS = '…';

const shotLabelOf = (shot: ShotPrompt): string => {
  const label = shot.shotLabel;
  if (typeof label === 'string' && label.trim().length > 0) return label;
  return `Shot ${shot.shot}`;
};

/** Builds a short (~60 char) plain-text snippet of context around a match. */
const buildSnippet = (text: string, matchStart: number, matchLength: number): string => {
  const start = Math.max(0, matchStart - SNIPPET_CONTEXT);
  const end = Math.min(text.length, matchStart + matchLength + SNIPPET_CONTEXT);
  const prefix = start > 0 ? ELLIPSIS : '';
  const suffix = end < text.length ? ELLIPSIS : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
};

const matchField = (field: ShotSearchFieldKind, value: unknown, needle: string): ShotSearchMatch | null => {
  if (typeof value !== 'string' || value.length === 0) return null;
  const index = value.toLowerCase().indexOf(needle);
  if (index === -1) return null;
  return { field, snippet: buildSnippet(value, index, needle.length) };
};

/**
 * Case-insensitive substring search across a shot's label, number, prompt,
 * note and caption. An empty/whitespace-only query returns no results (the
 * caller shows the full list itself in that case). Multi-word queries are
 * treated as one literal substring for v1 — no per-word fallback.
 */
export const searchShots = (shotPrompts: ShotPrompt[], query: string): ShotSearchResult[] => {
  if (!Array.isArray(shotPrompts) || shotPrompts.length === 0) return [];
  const needle = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (needle.length === 0) return [];

  const results: ShotSearchResult[] = [];
  for (const shot of shotPrompts) {
    if (!shot) continue;
    const matches: ShotSearchMatch[] = [];

    const labelMatch = matchField('label', shotLabelOf(shot), needle);
    if (labelMatch) matches.push(labelMatch);

    const numberMatch = matchField('number', String(shot.shot), needle);
    if (numberMatch) matches.push(numberMatch);

    const promptMatch = matchField('prompt', shot.prompt, needle);
    if (promptMatch) matches.push(promptMatch);

    const noteMatch = matchField('note', shot.shotManagerNote, needle);
    if (noteMatch) matches.push(noteMatch);

    const captionMatch = matchField('caption', shot.shotManagerCaption, needle);
    if (captionMatch) matches.push(captionMatch);

    if (matches.length > 0) {
      results.push({ shot, matches });
    }
  }
  return results;
};
