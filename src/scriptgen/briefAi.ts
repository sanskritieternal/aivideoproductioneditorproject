// Asking the chosen text model to fill the brief. The prompt and the check of the answer are plain functions; the call itself is passed in
// (see askStructuredJson in geminiService.ts), so all of this runs under node's test runner.

import {
  ASPECT_RATIOS, NARRATOR_VOICES, PRODUCTION_FORMATS, lookLineFor, parseNumber, type Brief,
} from './brief.ts';
import type { Niche, Structure, StyleVariation, VisualStyle } from './types.ts';

/** The brief fields the model may fill. The others (topic, niche, structure, cards, approval, extras) are your choices. */
export const AI_BRIEF_KEYS = ['promise', 'audience', 'lengthSeconds', 'productionFormat', 'aspectRatio', 'narrationLanguage', 'onScreenText', 'narratorSetup', 'narratorVoice', 'tone', 'mustInclude', 'mustAvoid', 'preferredSources'];

export type AiMode = 'fill' | 'redo';

/** Which keys to ask for: with "fill" only the ones that are empty or still a default; with "redo" all of them. */
export const keysToAsk = (brief: Brief, defaulted: string[], mode: AiMode): string[] =>
  AI_BRIEF_KEYS.filter((key) => mode === 'redo' || !(brief[key] ?? '').trim() || defaulted.includes(key));

/** A look that you or your channel chose is kept by "fill"; the model is asked for one only when there is none, or only a default (audit F-0097). */
export const asksForLook = (brief: Brief, defaulted: string[], mode: AiMode): boolean =>
  mode === 'redo' || !(brief.visualStyle ?? '').trim() || defaulted.includes('visualStyle');

export type BriefAiContext = {
  niche: Niche | null;
  structure: Pick<Structure, 'name' | 'beats'> | null;
  styles: Array<Pick<VisualStyle, 'id' | 'name' | 'group' | 'variationIds' | 'suitsNiches'>>;
  variations: StyleVariation[];
  /** The topic type the film was started from on the Topics page ("Animal Stories"), when it was. */
  topicType?: string;
};

const bullets = (title: string, items: string[]): string => (items.length ? `${title}:\n${items.map((item) => `- ${item}`).join('\n')}\n` : '');

export const buildBriefPrompt = (brief: Brief, keys: string[], context: BriefAiContext, askLook = true): string => {
  const niche = context.niche;
  const nicheText = niche
    ? [
      `Niche: ${niche.name}. ${niche.sections.useWhen.join(' ')}`,
      bullets('The content must', niche.sections.must),
      bullets('The content never', niche.sections.never),
      bullets('Script and shot rules', niche.sections.scriptAndShots.filter((line) => !/default structure/i.test(line))),
      bullets('Stop and ask the user first in these cases', niche.sections.stopAndAsk),
    ].filter(Boolean).join('\n')
    : 'Niche: General (there are no niche rules).';
  const typeText = context.topicType ? `Topic type: ${context.topicType}. Keep the film inside this type.` : '';
  const structureText = context.structure ? `Structure: ${context.structure.name}, ${context.structure.beats.length} beats: ${context.structure.beats.map((beat) => beat.name).join(', ')}.` : 'Structure: none chosen yet.';
  const styleList = context.styles
    .map((style) => `${style.id} ${style.name} (${style.group}${style.suitsNiches.length ? `; suits ${style.suitsNiches.join(', ')}` : ''})`)
    .join('\n');
  const variationList = context.variations.map((variation) => `${variation.id}: ${variation.name}`).join(', ');
  const known = Object.entries(brief).filter(([key, value]) => value && !keys.includes(key)).map(([key, value]) => `${key}: ${value}`).join('\n');
  const current = Object.entries(brief).filter(([key, value]) => value && keys.includes(key)).map(([key, value]) => `${key}: ${value}`).join('\n');
  return [
    'You are helping to plan a video made with an AI production editor. Fill in the brief for the film below.',
    'Return only the JSON asked for. Be specific to this topic. Do not invent facts about the topic; the research step comes later.',
    '',
    `Topic: ${brief.topic}`,
    typeText,
    nicheText,
    structureText,
    '',
    known ? `Already decided by the user (keep consistent with it):\n${known}\n` : '',
    current ? `Current values you may replace (a default, or an earlier guess):\n${current}\n` : '',
    `Fill these fields: ${keys.join(', ')}.`,
    'Rules for the values:',
    '- lengthSeconds: a number of seconds. Use the length the topic names if it names one; otherwise keep the current value.',
    `- productionFormat: one of ${PRODUCTION_FORMATS.join(', ')}.`,
    `- aspectRatio: one of ${ASPECT_RATIOS.join(', ')}. Use 9:16 for a short or social film.`,
    '- narrationLanguage: the language and script, for example Hindi in Devanagari. Keep the current one if the topic does not say.',
    '- onScreenText: none, key terms or full quotes. narratorSetup: one narrator, narrator plus speaking characters or characters only.',
    `- narratorVoice: one of ${NARRATOR_VOICES.join(', ')}.`,
    '- tone: three words at most. promise: one sentence on what the viewer knows or feels at the end. audience: who it is for and what they already know.',
    '- mustInclude, mustAvoid, preferredSources: short plain lists in one line, or an empty string when there is nothing to say.',
    ...(askLook ? [
      '- styleId: the id of ONE look from the list below that suits the topic, the niche and the audience. variationId: the id of one variation offered by that style, or an empty string.',
      '',
      `Looks:\n${styleList || '(none)'}`,
      variationList ? `\nVariations (a style offers only some of them): ${variationList}` : '',
    ] : ['- The look is already chosen. Do not choose another one.']),
  ].filter((line) => line !== '').join('\n');
};

/** The JSON shape asked for. The type names are the ones Gemini's schema uses; the local and agent routes read them too. */
export const briefJsonSchema = (keys: string[], askLook = true): Record<string, unknown> => ({
  type: 'OBJECT',
  properties: {
    fields: { type: 'OBJECT', properties: Object.fromEntries(keys.map((key) => [key, { type: 'STRING' }])), required: keys },
    ...(askLook ? { styleId: { type: 'STRING' }, variationId: { type: 'STRING' } } : {}),
  },
  required: askLook ? ['fields', 'styleId', 'variationId'] : ['fields'],
});

export type MergeResult = { brief: Brief; defaulted: string[]; styleId: string; variationId: string; applied: string[]; ignored: string[] };

const clean = (value: unknown, max = 600): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');
const pick = (value: string, options: string[]): string | null => options.find((option) => option.toLowerCase() === value.toLowerCase()) ?? null;

/** Puts the model's answer into the brief. Only the asked keys are read, and a value that is not allowed is ignored and reported. */
export const mergeAiBrief = (
  brief: Brief, defaulted: string[], styleId: string, variationId: string, answer: unknown, keys: string[],
  library: { styles: Array<Pick<VisualStyle, 'id' | 'line' | 'variationIds'>>; variations: StyleVariation[] },
  askLook = true,
): MergeResult => {
  const next: Brief = { ...brief };
  let nextDefaulted = [...defaulted];
  const applied: string[] = [];
  const ignored: string[] = [];
  const data = (answer && typeof answer === 'object' ? answer : {}) as { fields?: Record<string, unknown>; styleId?: unknown; variationId?: unknown };
  const fields = (data.fields && typeof data.fields === 'object' ? data.fields : {}) as Record<string, unknown>;
  const options: Record<string, string[] | undefined> = {
    productionFormat: PRODUCTION_FORMATS, aspectRatio: ASPECT_RATIOS, narratorVoice: NARRATOR_VOICES,
    onScreenText: ['none', 'key terms', 'full quotes'], narratorSetup: ['one narrator', 'narrator plus speaking characters', 'characters only'],
  };
  for (const key of keys) {
    if (!(key in fields)) continue;
    let value = clean(fields[key]);
    const allowed = options[key];
    if (allowed) {
      const match = pick(value, allowed);
      if (!match) { ignored.push(`${key}: "${value}" is not allowed`); continue; }
      value = match;
    }
    if (key === 'lengthSeconds') {
      const n = parseNumber(value);
      if (n === null || n <= 0) { ignored.push(`${key}: "${value}" is not a number of seconds`); continue; }
      value = String(Math.round(n));
    }
    next[key] = value;
    nextDefaulted = nextDefaulted.filter((entry) => entry !== key);
    applied.push(key);
  }
  let nextStyle = styleId;
  let nextVariation = variationId;
  // A look that was not asked for is not taken, even when the model names one anyway.
  const wantedStyle = askLook ? clean(data.styleId, 40) : '';
  if (wantedStyle) {
    const style = library.styles.find((candidate) => candidate.id === wantedStyle);
    if (!style) ignored.push(`styleId: "${wantedStyle}" is not in the Library`);
    else {
      nextStyle = style.id;
      const wantedVariation = clean(data.variationId, 60);
      const variation = wantedVariation && style.variationIds.includes(wantedVariation) ? library.variations.find((v) => v.id === wantedVariation) ?? null : null;
      if (wantedVariation && !variation) ignored.push(`variationId: "${wantedVariation}" is not offered by ${style.id}`);
      nextVariation = variation?.id ?? '';
      next.visualStyle = lookLineFor(style, variation);
      nextDefaulted = nextDefaulted.filter((entry) => entry !== 'visualStyle');
      applied.push('visualStyle');
    }
  }
  return { brief: next, defaulted: nextDefaulted, styleId: nextStyle, variationId: nextVariation, applied, ignored };
};

/** The model's text answer as JSON, or null when it is not JSON (some agents wrap it in a code fence). */
export const parseAiJson = (text: string): unknown => {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

/** One round trip: build the prompt, ask, read the answer and merge it. Throws a readable message when the answer cannot be used. */
export const fillBriefWithAi = async (
  ask: AskStructured, brief: Brief, defaulted: string[], styleId: string, variationId: string, mode: AiMode, context: BriefAiContext,
  library: { styles: Array<Pick<VisualStyle, 'id' | 'line' | 'variationIds'>>; variations: StyleVariation[] },
): Promise<MergeResult> => {
  if (!brief.topic?.trim()) throw new Error('Write the topic first; the model needs something to work from.');
  const keys = keysToAsk(brief, defaulted, mode);
  const askLook = asksForLook(brief, defaulted, mode);
  if (!keys.length && !askLook) throw new Error('Every field and the look are already filled, so there is nothing to ask. Use "Redo all with AI" to rewrite them.');
  const text = await ask(buildBriefPrompt(brief, keys, context, askLook), briefJsonSchema(keys, askLook));
  const answer = parseAiJson(text);
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the brief was not changed. Try again, or choose another text model in Settings.');
  const result = mergeAiBrief(brief, defaulted, styleId, variationId, answer, keys, library, askLook);
  if (!result.applied.length) throw new Error(`The model's answer had nothing usable, so the brief was not changed.${result.ignored.length ? ` Ignored: ${result.ignored.join('; ')}.` : ''}`);
  return result;
};
