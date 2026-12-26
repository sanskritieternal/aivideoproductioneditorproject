/** Small pure helpers for the "After the episode" step (plan 108, stages 5, 6 and 9). The screens only call them. */
import type { MatchReport, ScriptCue } from '../cueTimeline/types.ts';
import type { ReferenceItem } from '../types';
import { promotionId } from './promote.ts';
import { MIN_CHAPTERS, MIN_CHAPTER_SECONDS } from './fidelity.ts';
import { plainName } from './textMatch.ts';
import type { EpisodeAfter, EpisodeChapter, Promotion, PromotionKind, Series, StateFact } from './types.ts';

const same = (a: StateFact, b: StateFact): boolean => a.kind === b.kind && plainName(a.subject.label) === plainName(b.subject.label) && plainName(a.text) === plainName(b.text);

/** The saved facts of an episode, or an empty record that the owner starts. */
export const baseAfter = (after: EpisodeAfter | undefined, now: string): EpisodeAfter => after ?? { at: now, by: 'owner', facts: [], endLooks: [], checked: false };

/** What a search found that is not already saved (same kind, subject and words). */
export const newProposals = (saved: StateFact[], found: StateFact[]): StateFact[] => found.filter((fact, index) => !saved.some((own) => same(own, fact)) && found.findIndex((other) => same(other, fact)) === index);

/** Saves some facts. A change after a confirm takes the confirm back, so the owner looks again. */
export const addFacts = (after: EpisodeAfter | undefined, facts: StateFact[], now: string): EpisodeAfter => {
  const base = baseAfter(after, now);
  const fresh = newProposals(base.facts, facts).map((fact) => { const { quoteMissing: _gone, ...rest } = fact as StateFact & { quoteMissing?: boolean }; return rest; });
  return { ...base, at: now, by: base.by === 'rules' && fresh.length ? 'owner' : base.by, facts: [...base.facts, ...fresh], checked: fresh.length ? false : base.checked };
};
export const editFact = (after: EpisodeAfter, id: string, patch: Partial<Pick<StateFact, 'text' | 'kind' | 'ends'>> & { label?: string }, now: string): EpisodeAfter => ({
  ...after, at: now, by: 'owner', checked: false,
  facts: after.facts.map((fact) => (fact.id !== id ? fact : { ...fact, ...(patch.text !== undefined ? { text: patch.text } : {}), ...(patch.kind ? { kind: patch.kind } : {}), ...(patch.ends !== undefined ? { ends: patch.ends } : {}), ...(patch.label !== undefined ? { subject: { ...fact.subject, label: patch.label } } : {}) })),
});
export const removeFact = (after: EpisodeAfter, id: string, now: string): EpisodeAfter => ({ ...after, at: now, by: 'owner', checked: false, facts: after.facts.filter((fact) => fact.id !== id) });
/** The owner says these facts and looks are right. */
export const confirmAfter = (after: EpisodeAfter | undefined, now: string): EpisodeAfter => ({ ...baseAfter(after, now), at: now, by: 'owner', checked: true });
export const saveEndLooks = (after: EpisodeAfter | undefined, looks: EpisodeAfter['endLooks'], now: string): EpisodeAfter => ({ ...baseAfter(after, now), at: now, endLooks: looks, checked: false });

/** The episode after this one in the whole series, or null for the last. */
export const nextEpisodeId = (series: Series, episodeId: string): string | null => {
  const all = series.seasons.flatMap((season) => season.episodes);
  const at = all.findIndex((episode) => episode.id === episodeId);
  return at >= 0 && at + 1 < all.length ? all[at + 1].id : null;
};

/** The facts that were proved by the footage, as a short line. */
export const proofSummary = (facts: StateFact[]): string => {
  const count = (state: string) => facts.filter((fact) => (fact.verified ?? 'unchecked') === state).length;
  return `${count('shown')} shown, ${count('not shown')} not shown, ${count('unchecked')} not checked`;
};

/** The times a footage check found, as cues for the chapters. Parts with no time are left out. */
export const reportCues = (report: MatchReport): ScriptCue[] => report.parts
  .filter((part) => part.status !== 'missing' && part.status !== 'unchecked' && part.startSec !== undefined && part.endSec !== undefined && part.endSec > part.startSec)
  .map((part) => ({ id: part.id, label: part.quote.slice(0, 60), startSec: part.startSec!, endSec: part.endSec!, quote: part.quote, ...(part.startIndex !== undefined ? { startIndex: part.startIndex, endIndex: part.endIndex } : {}) }));

/** "1:05", "01:02:03" or "65" as seconds. Anything else is null. */
export const parseClock = (text: string): number | null => {
  const clean = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(clean)) return null;
  const parts = clean.split(':').map(Number);
  if (parts.length > 1 && parts.slice(1).some((value) => value > 59)) return null;
  return parts.reduce((sum, value) => sum * 60 + value, 0);
};

/** The times the owner typed beat the times found by the check. A part whose time is empty or wrong keeps the found time. */
export const mergeStarts = (found: EpisodeChapter[], typed: Record<string, string>): EpisodeChapter[] => {
  const out = new Map(found.map((entry) => [entry.partId, entry]));
  for (const [partId, text] of Object.entries(typed)) {
    const seconds = parseClock(text);
    if (seconds !== null) out.set(partId, { partId, seconds });
  }
  return [...out.values()];
};

export type ChapterRule = { id: string; text: string; ok: boolean };
/** The YouTube rules in the order they are shown, each with OK or Not yet. */
export const chapterRules = (chapters: EpisodeChapter[], duration?: number): ChapterRule[] => {
  const sorted = [...chapters].sort((a, b) => a.seconds - b.seconds);
  const gaps = sorted.map((entry, index) => (index + 1 < sorted.length ? sorted[index + 1].seconds : duration ?? Infinity) - entry.seconds);
  return [
    { id: 'first', text: 'The first chapter starts at 00:00', ok: sorted.length > 0 && sorted[0].seconds === 0 },
    { id: 'count', text: `At least ${MIN_CHAPTERS} chapters`, ok: sorted.length >= MIN_CHAPTERS },
    { id: 'length', text: `Each chapter is at least ${MIN_CHAPTER_SECONDS} seconds long`, ok: sorted.length > 0 && gaps.every((gap) => gap >= MIN_CHAPTER_SECONDS) },
  ];
};

const KIND_OF: Partial<Record<ReferenceItem['type'], PromotionKind>> = { character: 'character', environment: 'place', prop: 'prop', product: 'prop' };
/** Things of the project that the series cast already has by name. They are not offered as new; their empty fields can be filled. */
export const alreadyInSeries = (series: Series, references: ReferenceItem[]): Promotion[] => references.flatMap((reference): Promotion[] => {
  const kind = KIND_OF[reference.type];
  if (!kind || !reference.name?.trim()) return [];
  const same = series.cast.some((member) => member.kind === kind && plainName(member.name) === plainName(reference.name));
  return same ? [{ id: promotionId(kind, reference.name), episodeId: '', kind, name: reference.name.trim(), summary: reference.description ?? '', status: 'new' }] : [];
});
