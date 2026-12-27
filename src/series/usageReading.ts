/**
 * The cost of an episode project that is not open (plan 108 follow-up). The desktop handler `project:statSummary` cannot price anything (it
 * cannot import the app's TypeScript), so it sends the usage ledger in groups and the project's own price list; this module prices them with
 * the same rules as the Cost page of the project (`summarizeUsage`): a line with no rate is not priced and never counts as zero.
 */
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';
import { summarizeUsage } from '../utils/usageCost.ts';
import type { CostRate, UsageEntry } from '../types.ts';

/** One group of ledger entries, as `project:statSummary` sends them: the same provider, model, kind, unit and outcome, units added up. */
export type UsageGroup = {
  provider: string;
  model?: string;
  kind: string;
  unitLabel: string;
  outcome?: string;
  units: number;
  count: number;
};

export type EpisodeCostReading = { at: string; total: number; partial?: boolean; unpriced?: number };

const FALLBACK_RATES: CostRate[] = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];

/** Entries for `summarizeUsage`. A group of failed or cancelled attempts becomes one entry for each attempt (they are counted, not priced). */
export const expandGroups = (groups: readonly UsageGroup[]): UsageEntry[] => {
  const entries: UsageEntry[] = [];
  groups.forEach((group, at) => {
    const failed = group.outcome === 'failed' || group.outcome === 'cancelled';
    const base = { provider: group.provider, model: group.model, kind: group.kind, unitLabel: group.unitLabel, createdAt: '' } as unknown as UsageEntry;
    if (failed) {
      for (let index = 0; index < Math.max(1, Math.floor(group.count)); index += 1) entries.push({ ...base, id: `g${at}-${index}`, units: 0, outcome: group.outcome as UsageEntry['outcome'] });
    } else {
      entries.push({ ...base, id: `g${at}`, units: Number.isFinite(group.units) ? group.units : 0 });
    }
  });
  return entries;
};

/**
 * The cost reading of one project, or null when the summary does not carry a ledger (an older editor, or a project that could not be read):
 * then nothing is saved and an earlier reading stays. A project with an empty ledger is a real zero.
 * `unpriced` counts lines with no rate and attempts with no known charge; with any of them the total is "at least".
 */
export const costReading = (summary: { usageGroups?: readonly UsageGroup[]; costRates?: CostRate[] | null } | null | undefined, now: string): EpisodeCostReading | null => {
  if (!summary || !Array.isArray(summary.usageGroups)) return null;
  const rates = Array.isArray(summary.costRates) && summary.costRates.length ? summary.costRates : FALLBACK_RATES;
  const result = summarizeUsage(expandGroups(summary.usageGroups), rates);
  const unpriced = result.unpricedLines + result.pendingAttempts;
  const total = Math.round(result.pricedTotal * 100) / 100;
  return { at: now, total, ...(unpriced > 0 ? { partial: true, unpriced } : {}) };
};

/** The words for a saved reading. */
export const readingNote = (cost: { at: string; partial?: boolean; unpriced?: number }): string => {
  const day = cost.at ? cost.at.slice(0, 10) : '';
  const when = day ? `Read from its project on ${day}` : 'Read from its project';
  return cost.partial ? `${when}; ${cost.unpriced ?? 0} price${cost.unpriced === 1 ? '' : 's'} not known, so this is at least` : when;
};

/**
 * What an episode project cost between two readings, for the season run. Null when either reading is missing, or the later one is lower
 * (a ledger that was cleared): then the caller falls back to its planning number. `partial` when either reading was partial.
 */
export const costBetween = (before: EpisodeCostReading | null | undefined, after: EpisodeCostReading | null | undefined): { amount: number; partial: boolean } | null => {
  if (!before || !after) return null;
  const amount = Math.round((after.total - before.total) * 100) / 100;
  if (!(amount >= 0)) return null;
  return { amount, partial: Boolean(before.partial || after.partial) };
};

/**
 * The cost of one step of the season run from two readings of the project's ledger, taken before and after the autonomous run.
 * Without both readings, or when the ledger did not change (it may not have reached the disk yet, and the cap must not be left unguarded),
 * the planning number is counted and the note says so.
 */
export const runStepCost = (before: EpisodeCostReading | null | undefined, after: EpisodeCostReading | null | undefined, planning: number): { cost: number; source: 'read' | 'planned'; note: string } => {
  const between = costBetween(before, after);
  if (!between) return { cost: planning, source: 'planned', note: `The project's cost could not be read before and after the run, so the planning number ${planning.toFixed(2)} is counted.` };
  const newlyUnpriced = Math.max(0, (after?.unpriced ?? 0) - (before?.unpriced ?? 0));
  if (between.amount === 0 && newlyUnpriced > 0) return { cost: planning, source: 'planned', note: `The run made ${newlyUnpriced} ${newlyUnpriced === 1 ? 'call' : 'calls'} with no known price (a plan or gateway, such as VEO Studio, bills in its own way), so the planning number ${planning.toFixed(2)} is counted. Type a rate for the model on the Cost page to count the real price.` };
  if (between.amount === 0) return { cost: planning, source: 'planned', note: `The project's ledger did not change, so the planning number ${planning.toFixed(2)} is counted to keep the limit safe.` };
  return { cost: between.amount, source: 'read', note: `The run cost ${between.amount.toFixed(2)}, read from the project's usage ledger${between.partial ? ' (at least: some prices are not known)' : ''}.` };
};
