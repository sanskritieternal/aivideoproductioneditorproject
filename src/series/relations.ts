/** Who stands to whom, by episode: edges of the cast graph (plan 108, stage 14). Pure. */
import { newId, findEpisode } from './series.ts';
import { hasName, matchName } from './textMatch.ts';
import type { CastMember, Relation, RelationKind, Series } from './types.ts';

export const RELATION_KINDS: Array<{ id: RelationKind; name: string }> = [
  { id: 'family', name: 'Family' }, { id: 'ally', name: 'Ally' }, { id: 'rival', name: 'Rival' }, { id: 'enemy', name: 'Enemy' }, { id: 'love', name: 'Love' }, { id: 'other', name: 'Other' },
];

const numberOf = (series: Series, episodeId: string | undefined, fallback: number): number => (episodeId ? findEpisode(series, episodeId)?.number ?? fallback : fallback);
/** The span of a relation as episode numbers, both included. A start or an end that points to a deleted episode is open. */
export const relationSpan = (series: Series, relation: Relation): { from: number; until: number } => ({
  from: numberOf(series, relation.fromEpisodeId, 1),
  until: numberOf(series, relation.untilEpisodeId, Number.POSITIVE_INFINITY),
});

/** The relations that hold in the episode with this number (from 1). */
export const relationsAt = (series: Series, episodeNumber: number): Relation[] =>
  (series.relations ?? []).filter((relation) => { const span = relationSpan(series, relation); return episodeNumber >= span.from && episodeNumber <= span.until; });

const samePair = (a: Relation, b: { a: string; b: string }) => (a.a === b.a && a.b === b.b) || (a.a === b.b && a.b === b.a);
const overlaps = (series: Series, left: Relation, right: Relation): boolean => {
  const x = relationSpan(series, left);
  const y = relationSpan(series, right);
  return x.from <= y.until && y.from <= x.until;
};

/** Adds a relation. The same two people with the same kind in an overlapping span is not added twice (the series comes back unchanged). */
export const addRelation = (series: Series, input: Omit<Relation, 'id'> & { id?: string }): Series => {
  if (input.a === input.b) throw new Error('A relation needs two different people.');
  const ids = new Set(series.cast.map((member) => member.id));
  if (!ids.has(input.a) || !ids.has(input.b)) throw new Error('Both people must be in the cast of the series.');
  const relation: Relation = { ...input, id: input.id ?? newId('rel') };
  const from = relation.fromEpisodeId ? findEpisode(series, relation.fromEpisodeId)?.number : undefined;
  const until = relation.untilEpisodeId ? findEpisode(series, relation.untilEpisodeId)?.number : undefined;
  if (from !== undefined && until !== undefined && until < from) throw new Error('A relation cannot end before it starts.');
  if ((series.relations ?? []).some((other) => samePair(other, relation) && other.kind === relation.kind && overlaps(series, other, relation))) return series;
  return { ...series, relations: [...(series.relations ?? []), relation] };
};
export const removeRelation = (series: Series, relationId: string): Series =>
  (series.relations ?? []).some((relation) => relation.id === relationId) ? { ...series, relations: (series.relations ?? []).filter((relation) => relation.id !== relationId) } : series;

// ---- suggestions from facts ----------------------------------------------------------------------------------------------------

const KIND_WORDS: Array<[RelationKind, RegExp]> = [
  ['love', /\b(love[sd]?|lover|married|marries|wife|husband|engaged|fianc[e\u00E9]e?|partner|dating|kiss(?:es|ed)?)\b/i],
  ['family', /\b(sister|brother|mother|father|mom|dad|son|daughter|uncle|aunt|cousin|grand(?:mother|father|son|daughter)|parent|family|twin)\b/i],
  ['enemy', /\b(enem(?:y|ies)|hates?|hated|betray(?:s|ed)?|kill(?:s|ed)?|vengeance|revenge)\b/i],
  ['rival', /\b(rivals?|rivalry|competes?|competing|against)\b/i],
  ['ally', /\b(allies|ally|friends?|friendship|trusts?|helps?|helped|together)\b/i],
];
export const guessKind = (text: string): RelationKind => KIND_WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'other';

export type RelationSuggestion = { a: string; b: string; kind: RelationKind; fromEpisodeId: string; note: string; factId: string };

/**
 * Turns the 'relationship' facts of the story so far into relations the owner can accept. A fact gives a suggestion when it is about one cast member
 * (castId or name) and its text names another one. A pair that already has a relation holding at that episode gets none, and a pair is suggested once.
 * Facts that end something are left out.
 */
export const suggestFromFacts = (series: Series): RelationSuggestion[] => {
  const people = series.cast.filter((member) => member.kind === 'character');
  const suggestions: RelationSuggestion[] = [];
  let number = 0;
  for (const season of series.seasons) for (const episode of season.episodes) {
    number += 1;
    for (const fact of episode.after?.facts ?? []) {
      if (fact.kind !== 'relationship' || fact.ends) continue;
      const subject: CastMember | undefined = (fact.subject.castId ? people.find((member) => member.id === fact.subject.castId) : undefined) ?? matchName(fact.subject.label, people);
      if (!subject) continue;
      for (const other of people) {
        if (other.id === subject.id || !hasName(fact.text, other.name)) continue;
        const pair = { a: subject.id, b: other.id };
        const known = (series.relations ?? []).some((relation) => samePair(relation, pair) && (() => { const span = relationSpan(series, relation); return number >= span.from && number <= span.until; })());
        if (known || suggestions.some((entry) => (entry.a === pair.a && entry.b === pair.b) || (entry.a === pair.b && entry.b === pair.a))) continue;
        suggestions.push({ ...pair, kind: guessKind(fact.text), fromEpisodeId: episode.id, note: fact.text, factId: fact.id });
      }
    }
  }
  return suggestions;
};

/** Accepts a suggestion: it becomes a relation. */
export const acceptSuggestion = (series: Series, suggestion: RelationSuggestion): Series =>
  addRelation(series, { a: suggestion.a, b: suggestion.b, kind: suggestion.kind, fromEpisodeId: suggestion.fromEpisodeId, note: suggestion.note });

// ---- graph ---------------------------------------------------------------------------------------------------------------------

/** Places the names on a circle, the first at the top, going clockwise. One name stands in the middle. Positions are rounded to a tenth. */
export const graphLayout = (names: string[], width: number, height: number, margin = 48): Array<{ name: string; x: number; y: number }> => {
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(0, Math.min(width, height) / 2 - margin);
  const round = (value: number) => Math.round(value * 10) / 10;
  if (names.length === 1) return [{ name: names[0], x: round(cx), y: round(cy) }];
  return names.map((name, at) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * at) / names.length;
    return { name, x: round(cx + radius * Math.cos(angle)), y: round(cy + radius * Math.sin(angle)) };
  });
};
