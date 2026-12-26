/** Search over a whole series: scripts, parts, story-so-far facts, the world book and the cast (plan 108, stage 13). Pure. */
import { findEpisode } from './series.ts';
import type { Series } from './types.ts';
import { USE_KEYS, entriesOf } from './worldbook.ts';

export type HitKind = 'script' | 'part' | 'fact' | 'region' | 'faction' | 'environment' | 'glossary' | 'cast';
export const HIT_KINDS: Array<{ kind: HitKind; label: string }> = [
  { kind: 'script', label: 'Scripts' }, { kind: 'part', label: 'Parts' }, { kind: 'fact', label: 'Story so far' },
  { kind: 'region', label: 'Places' }, { kind: 'faction', label: 'Factions' }, { kind: 'environment', label: 'Environments' }, { kind: 'glossary', label: 'Glossary' }, { kind: 'cast', label: 'Cast' },
];

type Doc = { kind: HitKind; id: string; label: string; episodeId?: string; episodeNumber?: number; text: string; folded: string };
export type SearchIndex = { docs: Doc[]; size: number };

const FOLD = new Map<string, string>();
/** One character folded to lower case without a Latin accent. The length never changes, so a place in the folded text is a place in the text. */
const foldChar = (char: string): string => {
  const known = FOLD.get(char);
  if (known !== undefined) return known;
  let folded = char.toLowerCase();
  if (char.charCodeAt(0) > 127) {
    const base = char.normalize('NFD');
    if (base.length > 1 && /^[\u0300-\u036f]+$/.test(base.slice(1))) folded = base[0].toLowerCase();
  }
  if (folded.length !== char.length) folded = char;
  FOLD.set(char, folded);
  return folded;
};
export const foldText = (text: string): string => {
  let ascii = true;
  for (let at = 0; at < text.length; at += 1) if (text.charCodeAt(at) > 127) { ascii = false; break; }
  if (ascii) return text.toLowerCase();
  let out = '';
  for (let at = 0; at < text.length; at += 1) out += foldChar(text[at]);
  return out;
};

export const buildIndex = (series: Series): SearchIndex => {
  const docs: Doc[] = [];
  const add = (doc: Omit<Doc, 'folded'>) => { if (doc.text.trim()) docs.push({ ...doc, folded: foldText(doc.text) }); };
  let number = 0;
  for (const season of series.seasons) for (const episode of season.episodes) {
    number += 1;
    const base = { episodeId: episode.id, episodeNumber: number };
    add({ kind: 'script', id: `${episode.id}:script`, label: `Episode ${number}${episode.title ? `: ${episode.title}` : ''}`, ...base, text: episode.script });
    for (const part of episode.parts ?? []) add({ kind: 'part', id: `${episode.id}:${part.id}`, label: `Episode ${number}: ${part.title}`, ...base, text: [part.title, part.note].filter(Boolean).join('\n') });
    (episode.after?.facts ?? []).forEach((fact) => add({ kind: 'fact', id: `${episode.id}:${fact.id}`, label: `Episode ${number}: ${fact.subject.label}`, ...base, text: `${fact.subject.label}: ${fact.text}` }));
  }
  const kindOf = { regions: 'region', factions: 'faction', environments: 'environment', glossary: 'glossary' } as const;
  for (const key of USE_KEYS) for (const entry of entriesOf(series.worldbook, key)) add({ kind: kindOf[key], id: entry.id, label: entry.name, text: `${entry.name}\n${entry.summary}` });
  for (const member of series.cast) add({ kind: 'cast', id: member.id, label: member.name, text: [member.name, member.description, member.facts].filter(Boolean).join('\n') });
  return { docs, size: docs.reduce((sum, doc) => sum + doc.text.length, 0) };
};

export type SearchHit = { kind: HitKind; id: string; label: string; episodeId?: string; episodeNumber?: number; /** Place in the text of the document (0 based). */ offset: number; /** Line in the document (1 based). */ line: number; snippet: string };
export type SearchGroup = { kind: HitKind; label: string; total: number; hits: SearchHit[] };
export type SearchResult = { query: string; groups: SearchGroup[]; total: number };

export const MIN_QUERY = 2;
const PER_DOC = 3;
const snippetAt = (text: string, offset: number, length: number): string => {
  const from = Math.max(0, offset - 40);
  const to = Math.min(text.length, offset + length + 60);
  return `${from > 0 ? '\u2026' : ''}${text.slice(from, to).replace(/\s+/g, ' ').trim()}${to < text.length ? '\u2026' : ''}`;
};
const lineAt = (text: string, offset: number): number => { let line = 1; for (let at = text.indexOf('\n'); at >= 0 && at < offset; at = text.indexOf('\n', at + 1)) line += 1; return line; };

/**
 * Finds the query (case and Latin accents ignored; Hindi and other scripts are compared as they are) and groups hits by kind.
 * `limit` is the most hits listed in each group; `total` of a group counts all hits. A document gives at most 3 hits.
 */
export const search = (index: SearchIndex, query: string, limit = 20): SearchResult => {
  const wanted = foldText(query.trim().replace(/\s+/g, ' '));
  const empty: SearchResult = { query, groups: [], total: 0 };
  if ([...wanted].length < MIN_QUERY) return empty;
  const found = new Map<HitKind, { total: number; hits: SearchHit[] }>();
  for (const doc of index.docs) {
    let from = 0;
    for (let count = 0; count < PER_DOC; count += 1) {
      const at = doc.folded.indexOf(wanted, from);
      if (at < 0) break;
      from = at + wanted.length;
      const group = found.get(doc.kind) ?? { total: 0, hits: [] };
      group.total += 1;
      if (group.hits.length < limit) group.hits.push({ kind: doc.kind, id: doc.id, label: doc.label, episodeId: doc.episodeId, episodeNumber: doc.episodeNumber, offset: at, line: lineAt(doc.text, at), snippet: snippetAt(doc.text, at, wanted.length) });
      found.set(doc.kind, group);
    }
  }
  const groups = HIT_KINDS.filter(({ kind }) => found.has(kind)).map(({ kind, label }) => ({ kind, label, total: found.get(kind)!.total, hits: found.get(kind)!.hits }));
  return { query, groups, total: groups.reduce((sum, group) => sum + group.total, 0) };
};

/** The episode a hit belongs to, for the page to open it. */
export const hitEpisode = (series: Series, hit: SearchHit) => (hit.episodeId ? findEpisode(series, hit.episodeId) : null);
