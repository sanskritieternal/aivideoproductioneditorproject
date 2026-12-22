/**
 * Script Cue Timeline: ask this app's own configured text model to read the script and propose
 * cues, end-to-end (no copy-pasting into an outside tool and no pasting JSON back in).
 *
 * The model cannot see the real video, so it is never asked for timecodes: a returned cue keeps
 * startSec/endSec at 0, exactly like the seeded cues autoFillCuesFromReviews already produces, so
 * the user places the real times afterwards the same way they already do for those.
 *
 * Pure apart from the `callTextModel` function it is given (the same shape the Script Generator's
 * Topics page uses for `askStructuredJson` from `src/services/geminiService.ts`: a prompt and a
 * plain JSON schema in, one JSON-ish answer string out). No React, no DOM, no network of its own.
 */
import type { ScriptCue, ScriptCueCategory } from './types.ts';

/** Same shape as `AskStructured` in `src/scriptgen/topics.ts` / `askStructuredJson` in `src/services/geminiService.ts`. */
export type AskTextModel = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

export type GenerateCuesResult = { ok: true; cues: ScriptCue[] } | { ok: false; error: string };

const MAX_CUES = 40;
const MAX_SCRIPT_CHARS = 20000;

const VALID_CATEGORIES: ReadonlySet<string> = new Set<ScriptCueCategory>([
  'dialogue', 'action', 'camera', 'shot', 'audio', 'vfx', 'transition', 'environment',
]);

const makeCueId = (): string => `cue-ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const cleanText = (value: unknown, max: number): string =>
  (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const stripCodeFence = (text: string): string => text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();

/** Pulls a JSON value out of a model answer that may be clean JSON, JSON in a code fence, or JSON buried in prose. */
const extractJsonPayload = (raw: string): unknown => {
  const text = stripCodeFence(raw.trim());
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    /* fall through to scanning for a JSON-looking substring */
  }
  const arrayMatch = text.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    try {
      return JSON.parse(arrayMatch[0]);
    } catch {
      /* keep trying */
    }
  }
  const objectMatch = text.match(/\{[\s\S]*\}/);
  if (objectMatch) {
    try {
      return JSON.parse(objectMatch[0]);
    } catch {
      /* give up below */
    }
  }
  return null;
};

const toCueList = (payload: unknown): unknown[] | null => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    const cues = (payload as Record<string, unknown>).cues;
    if (Array.isArray(cues)) return cues;
  }
  return null;
};

/** Validates and normalizes one item from the model's answer. Returns null (skip, never throw) for anything malformed. */
const toScriptCue = (item: unknown): ScriptCue | null => {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const label = cleanText(obj.label, 160);
  const quote = cleanText(obj.quote, 400);
  if (!label || !quote) return null;
  const categoryRaw = typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : '';
  const category = VALID_CATEGORIES.has(categoryRaw) ? (categoryRaw as ScriptCueCategory) : undefined;
  const note = cleanText(obj.note, 200);
  const cue: ScriptCue = {
    id: makeCueId(),
    label,
    quote,
    startSec: 0,
    endSec: 0,
    ...(category ? { category } : {}),
    ...(note ? { note } : {}),
  };
  return cue;
};

const buildPrompt = (scriptText: string, existingLabels: string[]): string => [
  'Read the following script (a screenplay or narration script for a short film) and propose a list of cues',
  'for a video editor to place on a timeline against footage shot from this script.',
  'Each cue needs: a short label (what it is, a few words), a category, and a short quote copied from',
  'the script that it is anchored to (so the editor can find the right moment).',
  'Categories: dialogue, action, camera, shot, audio, vfx, transition, environment.',
  'Only give a relative ordering by listing cues in the order they occur in the script - you cannot see the',
  'actual filmed video, so never invent a timecode, start time or end time for any cue.',
  existingLabels.length
    ? `Do not repeat cues that already exist:\n${existingLabels.slice(0, 30).map((label) => `- ${label}`).join('\n')}`
    : '',
  `Answer with JSON only: {"cues": [{"label": "...", "category": "...", "quote": "..."}]}. Up to ${MAX_CUES} cues.`,
  '---',
  scriptText.slice(0, MAX_SCRIPT_CHARS),
].filter(Boolean).join('\n');

const CUE_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    cues: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          category: { type: 'STRING' },
          quote: { type: 'STRING' },
        },
        required: ['label', 'quote'],
      },
    },
  },
  required: ['cues'],
};

/**
 * Asks the configured text model to read `scriptText` and propose cues. Never throws: a model error,
 * a malformed answer, or no usable cues all come back as `{ ok: false, error }` so the caller can show
 * a message. On success, `cues` is append-only data for the caller to add to the existing list (never
 * replaces it) - the same pattern `autoFillCuesFromReviews` already uses.
 */
export async function generateCuesFromScript(
  scriptText: string,
  existingCues: ScriptCue[],
  callTextModel: AskTextModel,
): Promise<GenerateCuesResult> {
  const trimmedScript = typeof scriptText === 'string' ? scriptText.trim() : '';
  if (!trimmedScript) {
    return { ok: false, error: 'There is no script text to read yet.' };
  }

  const existingLabels = Array.isArray(existingCues) ? existingCues.map((cue) => cue?.label).filter((label): label is string => Boolean(label)) : [];
  const prompt = buildPrompt(trimmedScript, existingLabels);

  let raw: string;
  try {
    raw = await callTextModel(prompt, CUE_SCHEMA);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'The text model call failed.' };
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: 'The model gave no answer. Try again.' };
  }

  const payload = extractJsonPayload(raw);
  const list = toCueList(payload);
  if (!list) {
    return { ok: false, error: 'The model did not answer with a list of cues. Try again.' };
  }

  const cues: ScriptCue[] = [];
  for (const item of list) {
    const cue = toScriptCue(item);
    if (cue) cues.push(cue);
    if (cues.length >= MAX_CUES) break;
  }

  if (!cues.length) {
    return { ok: false, error: 'The model gave no usable cues (each needs a label and a quote from the script). Try again.' };
  }

  return { ok: true, cues };
}
