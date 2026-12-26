/** The nine production steps of an episode as dots (plan 108, stage 11). Pure. */
import { PROGRESS_STEPS, type EpisodeProgress, type ProgressStep, type StepState } from './typesExtra.ts';
import type { SeriesEpisode } from './types.ts';
import type { CostRate } from '../types';
import type { UsageGroup } from './usageReading.ts';

/**
 * What can be read cheaply from a project folder. The first six fields are what `project:statSummary` (electron/main.js) returns today.
 * The rest must be added to that summary by the page that uses this module; a field that is left out gives 'unknown', never 'none'.
 */
export type ProjectSummaryLite = {
  shotsTotal: number;
  shotsFramed: number;
  shotsFilmed: number;
  referencesTotal: number;
  referencesWithImage: number;
  timelineClipsCount?: number;
  hasSetup?: boolean;
  hasScript?: boolean;
  hasWorld?: boolean;
  /** Review of the cut: nothing, some checks, or all three kinds (script, storyboard, cut). */
  review?: 'none' | 'part' | 'done';
  hasMarketing?: boolean;
  publishing?: 'none' | 'draft' | 'published';
  /** The usage ledger in groups and the project's price list (see `usageReading.ts`). Left out by an editor that does not send them. */
  usageGroups?: UsageGroup[];
  costRates?: CostRate[] | null;
};

export const STEP_LABELS: Record<ProgressStep, string> = {
  setup: 'Setup', script: 'Script', world: 'World', concept: 'Concept', storyboard: 'Storyboard', filming: 'Filming', review: 'Review', marketing: 'Marketing', publishing: 'Publishing',
};

const unknownSteps = (): Record<ProgressStep, StepState> => Object.fromEntries(PROGRESS_STEPS.map((step) => [step, 'unknown'])) as Record<ProgressStep, StepState>;
const flag = (value: boolean | undefined): StepState => (value === undefined ? 'unknown' : value ? 'done' : 'none');
const count = (done: number, total: number): StepState => (total <= 0 ? 'none' : done >= total ? 'done' : done > 0 ? 'part' : 'none');
const finite = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Step states from a project summary. A project that cannot be read (null, undefined, folder moved) gives 'unknown' for every step.
 * Having shots proves there was a script and a setup, so those are 'done' then.
 */
export const stepStatesFromProject = (summary: ProjectSummaryLite | null | undefined): Record<ProgressStep, StepState> => {
  if (!summary || typeof summary !== 'object') return unknownSteps();
  const shots = finite(summary.shotsTotal);
  const hasShots = shots > 0;
  return {
    setup: hasShots ? 'done' : flag(summary.hasSetup),
    script: hasShots ? 'done' : flag(summary.hasScript),
    world: flag(summary.hasWorld),
    concept: count(finite(summary.referencesWithImage), finite(summary.referencesTotal)),
    storyboard: count(finite(summary.shotsFramed), shots),
    filming: count(finite(summary.shotsFilmed), shots),
    review: summary.review ?? 'unknown',
    marketing: flag(summary.hasMarketing),
    publishing: summary.publishing === undefined ? 'unknown' : summary.publishing === 'published' ? 'done' : summary.publishing === 'draft' ? 'part' : 'none',
  };
};

/** The progress record to save on an episode. */
export const progressRecord = (summary: ProjectSummaryLite | null | undefined, now: string): EpisodeProgress => ({ at: now, steps: stepStatesFromProject(summary) });

export type CachedProgress = { steps: Record<ProgressStep, StepState>; at: string; ageMs: number; fresh: boolean };
/** The saved progress of an episode and whether it is still fresh. Null when none was saved. A date that cannot be read counts as stale. */
export const cachedProgress = (episode: Pick<SeriesEpisode, 'progress'>, now: number | Date | string, maxAgeMs: number): CachedProgress | null => {
  const saved = episode.progress;
  if (!saved?.steps) return null;
  const nowMs = typeof now === 'number' ? now : new Date(now).getTime();
  const savedMs = new Date(saved.at).getTime();
  const ageMs = Number.isFinite(nowMs) && Number.isFinite(savedMs) ? Math.max(0, nowMs - savedMs) : Number.POSITIVE_INFINITY;
  const steps = { ...unknownSteps(), ...saved.steps };
  return { steps, at: saved.at, ageMs, fresh: ageMs <= maxAgeMs };
};

/** The dots in order, for the strip: step, label and state. */
export const progressDots = (steps: Record<ProgressStep, StepState>): Array<{ step: ProgressStep; label: string; state: StepState }> =>
  PROGRESS_STEPS.map((step) => ({ step, label: STEP_LABELS[step], state: steps[step] ?? 'unknown' }));

/** Share of the known steps that are done (a half step counts a half). 'unknown' steps are left out; null when nothing is known. */
export const progressShare = (steps: Record<ProgressStep, StepState>): number | null => {
  const known = PROGRESS_STEPS.filter((step) => steps[step] && steps[step] !== 'unknown');
  if (!known.length) return null;
  return Math.round((known.reduce((sum, step) => sum + (steps[step] === 'done' ? 1 : steps[step] === 'part' ? 0.5 : 0), 0) / known.length) * 100) / 100;
};

/** The first step that is not done and not unknown, or null. */
export const nextStep = (steps: Record<ProgressStep, StepState>): ProgressStep | null => PROGRESS_STEPS.find((step) => steps[step] === 'none' || steps[step] === 'part') ?? null;
