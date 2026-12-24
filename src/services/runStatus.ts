/**
 * What an Autonomous run means for the pages around it (plan 106, G1 and U1), in one place so
 * Activity, Projects and Dashboard agree.
 */
export type RunState = 'running' | 'waiting' | null;

/** Null when no run is active. A run that is paused, or held for the person, is "waiting". */
export const runState = (status: string | undefined, holdReason?: string | null): RunState => {
  if (status !== 'running' && status !== 'pausing' && status !== 'paused') return null;
  return holdReason || status === 'paused' ? 'waiting' : 'running';
};

/** Generate is locked only while the run is working; a held run gives the page back so the problem can be fixed. */
export const runLocksGenerate = (status: string, held: boolean): boolean => (status === 'running' || status === 'pausing') && !held;

/** Nothing would stop this run: it never pauses for an OK and has no spending limit. */
export const needsNoLimitConfirm = (runMode: string, pauseMode: string, maxCost: number): boolean => runMode === 'autonomous' && pauseMode === 'never' && !(maxCost > 0);
