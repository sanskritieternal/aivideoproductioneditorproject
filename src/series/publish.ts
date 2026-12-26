/** Titles, descriptions, playlist order, thumbnails and cost of a series (plan 108, stage 12). Pure. */
import type { Series, SeriesBudget, SeriesPublish } from './types.ts';

const two = (value: number) => String(Math.max(0, Math.round(value))).padStart(2, '0');

export const DEFAULT_TITLE_PATTERN = 'S{season}E{episode} - {title}';
export const DEFAULT_DESCRIPTION_TEMPLATE = '{summary}\n\n{chapters}\n\nNext: {next}';
export const TITLE_LIMIT = 100;

/** "S01E03 - The Gate". `{season}` and `{episode}` are two digits; an unknown word in braces stays as it is. The result is at most 100 letters (the YouTube limit). */
export const renderTitle = (pattern: string, values: { season: number; episode: number; title: string }): string => {
  const used = pattern.trim() ? pattern : DEFAULT_TITLE_PATTERN;
  const text = used.replace(/\{(season|episode|title)\}/g, (_all, key: string) => (key === 'title' ? values.title.trim() : two(values[key as 'season' | 'episode'])))
    .replace(/\s+/g, ' ').trim().replace(/\s*[-\u2013\u2014:]\s*$/, '');
  const letters = [...text];
  return letters.length > TITLE_LIMIT ? `${letters.slice(0, TITLE_LIMIT - 1).join('').trimEnd()}\u2026` : text;
};

/** Fills `{summary}`, `{chapters}` and `{next}`. A line that held only an empty value goes away, and blank lines are not doubled. */
export const renderDescription = (template: string, values: { summary?: string; chapters?: string; next?: string }): string => {
  const used = template.trim() ? template : DEFAULT_DESCRIPTION_TEMPLATE;
  const lines = used.replace(/\r\n/g, '\n').split('\n').flatMap((line) => {
    const tokens = [...line.matchAll(/\{(summary|chapters|next)\}/g)].map((match) => match[1] as 'summary' | 'chapters' | 'next');
    if (!tokens.length) return [line];
    if (tokens.every((token) => !(values[token] ?? '').trim())) return [];
    // "Next: {next}" with no next episode: the whole line is dropped, not left as "Next: ".
    return [line.replace(/\{(summary|chapters|next)\}/g, (_all, key: 'summary' | 'chapters' | 'next') => (values[key] ?? '').trim())];
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

export type PlaylistItem = { episodeId: string; position: number; seasonId: string; seasonNumber: number; episodeInSeason: number; title: string };
/** The order viewers watch: season by season, episode by episode, numbered from 1. */
export const playlistOrder = (series: Series): PlaylistItem[] => {
  let position = 0;
  return series.seasons.flatMap((season, seasonAt) => season.episodes.map((episode, at) => ({ episodeId: episode.id, position: (position += 1), seasonId: season.id, seasonNumber: seasonAt + 1, episodeInSeason: at + 1, title: episode.title })));
};

/** The title of every episode by the series pattern, in playlist order. */
export const titlesFor = (series: Series): Array<PlaylistItem & { youtubeTitle: string }> =>
  playlistOrder(series).map((item) => ({ ...item, youtubeTitle: renderTitle(series.publish?.titlePattern ?? '', { season: item.seasonNumber, episode: item.episodeInSeason, title: item.title }) }));

export type ThumbnailPlan = { style: NonNullable<SeriesPublish['thumbnailStyle']>; label: string; steps: string[]; automatic: boolean };
export const thumbnailPlan = (style: SeriesPublish['thumbnailStyle'] | undefined): ThumbnailPlan => {
  if (style === 'close-up-number') return { style, label: 'Close-up and number', automatic: true, steps: ['Pick the best close-up of the main character from the filmed shots.', 'Put the episode number in large letters on it.', 'Keep the same place and colour for the number in every episode.'] };
  if (style === 'manual') return { style, label: 'I make it myself', automatic: false, steps: ['The app makes no thumbnail.', 'Add your own picture when you publish.'] };
  return { style: 'frame-title', label: 'Frame and title', automatic: true, steps: ['Pick a strong frame of the episode.', 'Write the episode title on it in the series font.', 'Keep the title inside the safe area so the app of the viewer does not cover it.'] };
};

// ---- cost ----------------------------------------------------------------------------------------------------------------------

/** One cost entry of an episode. `cost: null` means the price is not known (plan 98: unknown is never zero). */
export type LedgerLine = { episodeId: string; cost: number | null };
export type Cost = { total: number; /** Some lines have no price, so the total is at least this much. */ partial: boolean; lines: number };

const round = (value: number) => Math.round(value * 100) / 100;
const sum = (parts: Cost[]): Cost => ({ total: round(parts.reduce((all, part) => all + part.total, 0)), partial: parts.some((part) => part.partial), lines: parts.reduce((all, part) => all + part.lines, 0) });

/** The cost of one episode from the ledger lines. Without lines the saved `episode.cost` is used. */
export const episodeCost = (series: Series, episodeId: string, ledger: LedgerLine[]): Cost => {
  const lines = ledger.filter((line) => line.episodeId === episodeId);
  if (lines.length) return { total: round(lines.reduce((all, line) => all + (typeof line.cost === 'number' && Number.isFinite(line.cost) ? line.cost : 0), 0)), partial: lines.some((line) => typeof line.cost !== 'number' || !Number.isFinite(line.cost)), lines: lines.length };
  const saved = series.seasons.flatMap((season) => season.episodes).find((episode) => episode.id === episodeId)?.cost;
  return saved ? { total: round(saved.total), partial: Boolean(saved.partial), lines: 0 } : { total: 0, partial: false, lines: 0 };
};
export const seasonCost = (series: Series, seasonId: string, ledger: LedgerLine[]): Cost =>
  sum((series.seasons.find((season) => season.id === seasonId)?.episodes ?? []).map((episode) => episodeCost(series, episode.id, ledger)));
export const seriesCost = (series: Series, ledger: LedgerLine[]): Cost => sum(series.seasons.map((season) => seasonCost(series, season.id, ledger)));

export type BudgetState = 'ok' | 'warn80' | 'over';
export type BudgetStatus = { state: BudgetState; share: number | null; text: string };
export const WARN_SHARE = 0.8;
/** `ok` below 80 % of the limit, `warn80` from 80 % up to the limit, `over` above it. Without a limit it is always `ok`. */
export const budgetStatus = (total: number, budget: SeriesBudget | undefined, partial = false): BudgetStatus => {
  const limit = budget?.limit;
  const unit = budget?.currency ?? '';
  const amount = (value: number) => `${round(value)}${unit ? ` ${unit}` : ''}`;
  const more = partial ? ' (at least; some prices are not known)' : '';
  if (!(typeof limit === 'number' && limit > 0)) return { state: 'ok', share: null, text: `Spent ${amount(total)}${more}. No budget is set.` };
  const share = round((total / limit) * 100) / 100;
  if (total > limit) return { state: 'over', share, text: `Over the budget: ${amount(total)}${more} of ${amount(limit)}.` };
  if (total >= limit * WARN_SHARE) return { state: 'warn80', share, text: `Close to the budget: ${amount(total)}${more} of ${amount(limit)} (${Math.round(share * 100)} %).` };
  return { state: 'ok', share, text: `Within the budget: ${amount(total)}${more} of ${amount(limit)}.` };
};
