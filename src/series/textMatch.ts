/** Finding quotes and names in a text of any language. Pure. */

const DOUBLE = /[\u201C\u201D\u201E\u00AB\u00BB]/;
const SINGLE = /[\u2018\u2019\u201B\u0060]/;
const HIDDEN = /[\u200B\u200C\u200D\u2060\uFEFF]/;

/** The text as it is compared: one kind of quotation mark, one space, lower case. `at[i]` is the place of each kept character in `text`. */
const fold = (text: string): { folded: string; at: number[] } => {
  let folded = '';
  const at: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (HIDDEN.test(char)) continue;
    const next = /\s/.test(char) ? ' ' : DOUBLE.test(char) ? '"' : SINGLE.test(char) ? "'" : /[\u2013\u2014]/.test(char) ? '-' : char.toLowerCase();
    if (next === ' ' && (folded === '' || folded.endsWith(' '))) continue;
    for (const piece of next) { folded += piece; at.push(index); }
  }
  return { folded, at };
};

const MIN_QUOTE = 6;

/** The quote exactly as the text has it, or null when the text does not have it. Very short quotes prove nothing and give null. */
export const findQuote = (text: string, quote: string): string | null => {
  const source = String(text || '').normalize('NFC');
  const { folded, at } = fold(source);
  const wanted = fold(String(quote || '').normalize('NFC').trim().replace(/^["'\u201C\u201D\u2018\u2019\u00AB]+|["'\u201C\u201D\u2018\u2019\u00BB]+$/g, '')).folded.trim();
  if (wanted.length < MIN_QUOTE) return null;
  const from = folded.indexOf(wanted);
  if (from < 0) return null;
  return source.slice(at[from], at[from + wanted.length - 1] + 1);
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const plainName = (name: string): string => String(name || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** The name stands in the text as a whole word (also in Hindi, where a vowel sign is part of the word). */
export const hasName = (text: string, name: string): boolean => {
  const wanted = plainName(name);
  if (wanted.length < 2) return false;
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(wanted)}(?![\\p{L}\\p{M}\\p{N}])`, 'u').test(plainName(text));
};

/** Which of `names` a listed name means: the same name first, then "Meera" for "Meera Kapoor". */
export const matchName = <T extends { name: string }>(listed: string, items: T[]): T | undefined =>
  items.find((item) => plainName(item.name) === plainName(listed)) ?? items.find((item) => hasName(listed, item.name) || hasName(item.name, listed));

/** A short, stable mark of a text, to see that it changed. Not for security. */
export const textMark = (text: string): string => {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + code) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
};

/** The JSON object in a model's answer, also when it stands inside a code block. */
export const readJson = (answer: string): Record<string, unknown> => {
  const text = String(answer || '');
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  if (from >= 0 && to > from) {
    try {
      const value = JSON.parse(text.slice(from, to + 1));
      if (value && typeof value === 'object') return value as Record<string, unknown>;
    } catch { /* said below */ }
  }
  throw new Error('The text model did not answer in the form that was asked for. Nothing was changed. Try again, or choose another text model in Settings.');
};

export const asText = (value: unknown, max = 600): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
