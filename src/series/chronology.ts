/** Release order and story order of the episodes, flashbacks and order warnings (plan 108, stage 14). Pure. */
import { findEpisode } from './series.ts';
import type { Series, SeriesEpisode } from './types.ts';

export type OrderedEpisode = { episodeId: string; title: string; seasonId: string; /** Position in release order, from 1. */ releaseNumber: number; label?: string; flashback: boolean };

const all = (series: Series): OrderedEpisode[] => {
  let number = 0;
  return series.seasons.flatMap((season) => season.episodes.map((episode) => ({
    episodeId: episode.id, title: episode.title, seasonId: season.id, releaseNumber: (number += 1), label: episode.storyTime?.label, flashback: isFlashback(episode),
  })));
};

/** An episode is a flashback when one of its parts is marked as one. */
export const isFlashback = (episode: Pick<SeriesEpisode, 'parts'>): boolean => Boolean(episode.parts?.some((part) => part.flashback));

/** The order viewers see the episodes. */
export const releaseOrder = (series: Series): OrderedEpisode[] => all(series);

/**
 * The order of the story. An episode with a story time sits at its `order` number; an episode without one keeps its release number as its place.
 * Equal places keep release order. So "order: 0" puts an episode before episode 1, and "order: 2.5" between episode 2 and 3.
 */
export const storyOrder = (series: Series): Array<OrderedEpisode & { storyNumber: number; moved: boolean }> => {
  const place = (item: OrderedEpisode) => {
    const order = findEpisode(series, item.episodeId)?.episode.storyTime?.order;
    return typeof order === 'number' && Number.isFinite(order) ? order : item.releaseNumber;
  };
  const sorted = all(series).map((item) => ({ item, place: place(item) })).sort((a, b) => a.place - b.place || a.item.releaseNumber - b.item.releaseNumber);
  return sorted.map(({ item }, at) => ({ ...item, storyNumber: at + 1, moved: at + 1 !== item.releaseNumber }));
};

/** Does any episode have its own story time? Without one the two orders are the same and the page can hide the toggle. */
export const hasStoryTime = (series: Series): boolean => series.seasons.some((season) => season.episodes.some((episode) => typeof episode.storyTime?.order === 'number' && Number.isFinite(episode.storyTime.order)));

export type OrderWarning = { subject: string; earlier: { episodeId: string; episodeNumber: number; factId: string; text: string; storyTime: string }; later: { episodeId: string; episodeNumber: number; factId: string; text: string; storyTime: string }; message: string };

/** The first number in a story time label ("Year 10", "1998", "-3 days"). Null when there is none, and then two facts cannot be compared. */
export const storyValue = (label: string | undefined): number | null => {
  const match = String(label ?? '').match(/-?\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : null;
};
const subjectKey = (fact: { subject: { castId?: string; entryId?: string; label: string } }): string => fact.subject.castId ?? fact.subject.entryId ?? fact.subject.label.trim().toLowerCase();

/**
 * A warning only when two facts about the same subject, in two different episodes, have story times in the opposite order to their release:
 * the fact that viewers see later happened earlier in the story. A later fact in a flashback episode is not a mistake and gives no warning.
 * Facts without a story time that holds a number are left alone.
 */
export const orderWarnings = (series: Series): OrderWarning[] => {
  const facts: Array<{ key: string; subject: string; number: number; episodeId: string; flashback: boolean; fact: { id: string; text: string }; label: string; value: number }> = [];
  let number = 0;
  for (const season of series.seasons) for (const episode of season.episodes) {
    number += 1;
    for (const fact of episode.after?.facts ?? []) {
      const value = storyValue(fact.storyTime);
      if (value === null) continue;
      facts.push({ key: subjectKey(fact), subject: fact.subject.label, number, episodeId: episode.id, flashback: isFlashback(episode), fact, label: String(fact.storyTime), value });
    }
  }
  const warnings: OrderWarning[] = [];
  const bySubject = new Map<string, typeof facts>();
  for (const entry of facts) bySubject.set(entry.key, [...(bySubject.get(entry.key) ?? []), entry]);
  for (const list of bySubject.values()) {
    for (let later = 1; later < list.length; later += 1) {
      if (list[later].flashback) continue;
      // The latest earlier-released fact that the later one contradicts.
      for (let earlier = later - 1; earlier >= 0; earlier -= 1) {
        if (list[earlier].number === list[later].number || list[earlier].value <= list[later].value) continue;
        const a = list[earlier];
        const b = list[later];
        warnings.push({
          subject: b.subject,
          earlier: { episodeId: a.episodeId, episodeNumber: a.number, factId: a.fact.id, text: a.fact.text, storyTime: a.label },
          later: { episodeId: b.episodeId, episodeNumber: b.number, factId: b.fact.id, text: b.fact.text, storyTime: b.label },
          message: `${b.subject}: episode ${b.number} says "${b.label}", but episode ${a.number} already said "${a.label}". Viewers see the later episode second, so the story times are in the wrong order.`,
        });
        break;
      }
    }
  }
  return warnings;
};
