/** Cost rows of a series for the page (plan 108, stage 12). Only the open project's ledger can be read; the others show their saved cost or "not read yet". */
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';
import { summarizeUsage } from '../utils/usageCost.ts';
import type { CostRate, UsageEntry } from '../types.ts';
import { budgetStatus, episodeCost, seasonCost, seriesCost, type Cost, type LedgerLine } from './publish.ts';
import type { Series } from './types.ts';

export const DEFAULT_RATES: CostRate[] = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];

/** One ledger line per priced or unpriced group of the open episode; a failed attempt counts as a line with no price (it may have been billed). */
export const ledgerFromUsage = (episodeId: string, entries: UsageEntry[], rates: CostRate[] = DEFAULT_RATES): LedgerLine[] => {
  if (!entries.length) return [];
  const summary = summarizeUsage(entries, rates);
  const lines: LedgerLine[] = summary.lines.map((line) => ({ episodeId, cost: line.cost }));
  for (let at = 0; at < summary.pendingAttempts; at += 1) lines.push({ episodeId, cost: null });
  return lines;
};

export type EpisodeCostRow = { episodeId: string; seasonId: string; number: number; title: string; cost: Cost; source: 'ledger' | 'saved' | 'unread' };
export type CostReport = {
  series: Cost; seasons: Array<{ seasonId: string; title: string; cost: Cost; unread: number }>; episodes: EpisodeCostRow[];
  /** Episodes with no ledger and no saved cost. The totals do not include them. */
  unread: number; partial: boolean; budget: ReturnType<typeof budgetStatus>;
};

export const costReport = (series: Series, ledger: LedgerLine[]): CostReport => {
  let number = 0;
  const episodes: EpisodeCostRow[] = series.seasons.flatMap((season) => season.episodes.map((episode) => {
    number += 1;
    const lines = ledger.some((line) => line.episodeId === episode.id);
    const source: EpisodeCostRow['source'] = lines ? 'ledger' : episode.cost ? 'saved' : 'unread';
    return { episodeId: episode.id, seasonId: season.id, number, title: episode.title, cost: episodeCost(series, episode.id, ledger), source };
  }));
  const seasons = series.seasons.map((season) => ({ seasonId: season.id, title: season.title, cost: seasonCost(series, season.id, ledger), unread: episodes.filter((row) => row.seasonId === season.id && row.source === 'unread').length }));
  const total = seriesCost(series, ledger);
  const unread = episodes.filter((row) => row.source === 'unread').length;
  const partial = total.partial || unread > 0;
  return { series: total, seasons, episodes, unread, partial, budget: budgetStatus(total.total, series.budget, partial) };
};

export const money = (value: number, currency = '$'): string => `${currency.length > 1 ? '' : currency}${value.toFixed(2)}${currency.length > 1 ? ` ${currency}` : ''}`;
