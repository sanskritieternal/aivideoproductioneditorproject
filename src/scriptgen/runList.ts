// The Runs page: where each run is, the result of its check, whether it was imported, the filters and duplicating a run.
// Plain functions only (they run under node's test runner).

import { newId } from './brief.ts';
import type { CheckContext } from './checker/index.ts';
import { packageReport } from './package.ts';
import type { Run } from './types.ts';

/** The last step the user approved, in words. */
export const stepLabel = (approved: number[], scriptApproved = false): string => {
  if (approved.includes(7)) return 'Imported into a project';
  if (approved.includes(6)) return 'Extras approved, import next';
  if (approved.includes(5)) return 'Package approved, import next';
  if (approved.includes(4)) return 'Script and shots approved';
  if (approved.includes(3)) return scriptApproved ? 'Script approved, shots next' : 'Bible approved, script next';
  if (approved.includes(2)) return 'Research approved';
  if (approved.includes(1)) return 'Brief approved, research next';
  return 'Brief (draft)';
};

/**
 * The step the wizard opens a run on: where the user last worked (the saved step), but never beyond the next step that is open.
 * Steps 6 and 7 are both open once the package (step 5) is approved. A run with nothing saved opens on the next open step.
 */
export const openingStep = (approved: number[], savedStep: number): number => {
  const next = approved.includes(6) ? 7 : approved.includes(5) ? 6 : approved.includes(4) ? 5 : approved.includes(3) ? 4 : approved.includes(2) ? 3 : approved.includes(1) ? 2 : 1;
  const furthest = approved.includes(5) ? 7 : next;
  return Math.min(furthest, Math.max(1, Number.isFinite(savedStep) && savedStep > 0 ? Math.trunc(savedStep) : next));
};

/** The name of a niche as the Library shows it ("Nature, Earth and Environment"), or the id when the Library no longer has it ("General" for none). */
export const nicheName = (niches: Array<{ id: string; name: string }>, id: string | undefined): string => {
  const wanted = (id || '').trim();
  if (!wanted) return 'General';
  return niches.find((niche) => niche.id.toLowerCase() === wanted.toLowerCase())?.name ?? wanted;
};

/** The highest step approved (0 when none). */
export const stepReached = (approved: number[]): number => approved.reduce((top, step) => Math.max(top, step), 0);

export type RunState = 'draft' | 'working' | 'package' | 'imported';

export const RUN_STATES: Array<{ key: RunState; label: string }> = [
  { key: 'draft', label: 'Draft (nothing approved)' },
  { key: 'working', label: 'In progress' },
  { key: 'package', label: 'Package approved' },
  { key: 'imported', label: 'Imported' },
];

/** The short words for a state in a sentence ("1 draft, 5 imported"). */
export const RUN_STATE_WORDS: Record<RunState, string> = { draft: 'draft', working: 'in progress', package: 'package approved', imported: 'imported' };

export const runState = (run: Pick<Run, 'approved'>): RunState => {
  if (run.approved.includes(7)) return 'imported';
  if (run.approved.includes(5)) return 'package';
  return run.approved.length ? 'working' : 'draft';
};

export type RunCheck = { errors: number; warnings: number };

/** The checker's count for a run whose script and shots are approved; null before that (there is nothing to check yet). */
export const runCheck = (run: Run, ctx: CheckContext): RunCheck | null => {
  if (!run.approved.includes(4)) return null;
  try {
    const report = packageReport(run, ctx);
    return { errors: report.errors.length, warnings: report.warnings.length };
  } catch {
    return null;
  }
};

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const checkText = (check: RunCheck | null): string => (!check ? '—' : check.errors ? `${count(check.errors, 'error')}, ${count(check.warnings, 'warning')}` : check.warnings ? count(check.warnings, 'warning') : 'No problems');

/** "Yes, in Why Kites Fly" or "No". */
export const importedText = (run: Pick<Run, 'projectImport'>): string => (run.projectImport ? `Yes, in ${run.projectImport.projectName}` : 'No');

export type RunFilter = { search: string; niche: string; state: RunState | 'all' };

export const filterRuns = (runs: Run[], filter: RunFilter): Run[] => {
  const needle = filter.search.trim().toLowerCase();
  return runs.filter((run) => {
    if (needle && !`${run.name} ${run.topic}`.toLowerCase().includes(needle)) return false;
    if (filter.niche !== 'all' && (run.brief.niche || 'General') !== filter.niche) return false;
    if (filter.state !== 'all' && runState(run) !== filter.state) return false;
    return true;
  });
};

/** A copy of a run with its own id and name. The copy keeps every step, but it was never imported anywhere. */
export const duplicateRun = (run: Run, now: Date = new Date(), suffix = 'copy'): Run => {
  const stamp = now.toISOString();
  return {
    ...JSON.parse(JSON.stringify(run)) as Run,
    id: newId(now),
    name: `${run.name.slice(0, 69 - suffix.length)} ${suffix}`,
    createdAt: stamp,
    updatedAt: stamp,
    approved: run.approved.filter((step) => step !== 7),
    projectImport: null,
  };
};
