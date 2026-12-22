import { getReelLanguage, type ReelLineRole, type ReelScriptLine } from './reelTypes.ts';
import { pickKeyWords, targetWordCount } from './linePlanner.ts';

/**
 * The prompt that turns a topic into a reel script, and the reader for its reply.
 * Truthfulness is part of the prompt and of the screen: the model may not invent numbers, prices, offers, quotes or claims.
 */

export const TRUTHFULNESS_RULE =
  'Use only facts the user gave you or that are common knowledge and certain. Do not invent statistics, prices, discounts, offers, guarantees, awards, reviews, quotes or names. If a fact is not given, leave it out or speak in general terms.';

export type ScriptPromptInput = { topic: string; language: string; lengthSec: number; cta?: string; /** Tone, audience and what to keep out, when a channel is chosen. */ notes?: string };

export const buildReelScriptPrompt = ({ topic, language, lengthSec, cta, notes }: ScriptPromptInput): string => {
  const lang = getReelLanguage(language);
  const words = targetWordCount(lengthSec, language);
  return [
    `Write the spoken script of a ${lengthSec}-second vertical video reel in ${lang.name}.`,
    `Topic: ${topic.trim()}`,
    ...(notes?.trim() ? [notes.trim()] : []),
    `Length: about ${words} spoken words in total (a person reads it in ${lengthSec} seconds). Do not go over ${Math.round(words * 1.1)}.`,
    'Shape: a hook of one short line that makes people stay, then the body in short lines, then a call to action.',
    cta?.trim() ? `Call to action, use this meaning: ${cta.trim()}` : 'Call to action: one short, honest line (follow, save, try it). Do not promise anything.',
    'Every line is at most 9 words and reads aloud easily. No emoji, no hashtags, no stage directions, no line numbers.',
    `Truthfulness: ${TRUTHFULNESS_RULE}`,
    'For each line also give up to 2 "keyWords": words copied exactly from that line that carry the meaning (they get highlighted).',
    'Reply with JSON only, no text around it: {"lines":[{"role":"hook"|"body"|"cta","text":"...","keyWords":["..."]}]}',
  ].join('\n');
};

const ROLES: ReelLineRole[] = ['hook', 'body', 'cta'];

/** Reads the model's reply. Tolerates code fences and extra text; drops key words that are not in the line. Returns [] when nothing usable. */
export const parseReelScriptReply = (reply: string): ReelScriptLine[] => {
  const text = String(reply ?? '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  let data: unknown;
  try { data = JSON.parse(text.slice(start, end + 1)); } catch { return []; }
  const raw = (data as { lines?: unknown })?.lines;
  if (!Array.isArray(raw)) return [];
  const lines: ReelScriptLine[] = [];
  for (const item of raw) {
    const entry = item as { role?: unknown; text?: unknown; keyWords?: unknown };
    const lineText = typeof entry?.text === 'string' ? entry.text.replace(/\s+/g, ' ').trim() : '';
    if (!lineText) continue;
    const given = Array.isArray(entry.keyWords) ? entry.keyWords.filter((word): word is string => typeof word === 'string') : [];
    const inLine = given.map((word) => word.trim()).filter((word) => word && lineText.toLowerCase().includes(word.toLowerCase())).slice(0, 2);
    const role = ROLES.includes(entry.role as ReelLineRole) ? (entry.role as ReelLineRole) : lines.length === 0 ? 'hook' : 'body';
    lines.push({ text: lineText, role, keyWords: inLine.length ? inLine : pickKeyWords(lineText) });
  }
  return lines;
};
