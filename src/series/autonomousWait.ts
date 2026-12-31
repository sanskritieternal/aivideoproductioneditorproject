/**
 * How the Season run waits for the app's autonomous run of one episode project (APP-1149).
 *
 * The autonomous run holds itself when it needs the person (a step to approve, or a problem to fix). Before, the Season run
 * gave that step up at once and said "press Resume on the Projects page (this page does not follow that queue)". Now the
 * Season run keeps waiting while the project's run is held. The person can press Resume on this page or on the Projects
 * page; Stop ends the wait.
 */
import type { AutonomousQueueSnapshot } from '../services/autonomousQueue.ts';

export type WaitResult = { ok: boolean; message?: string };

/** Why the project's run is waiting for the person right now, or null when it is not. */
export const heldReason = (hold: string | null | undefined, snapshot: AutonomousQueueSnapshot | null | undefined, paths?: string[]): string | null => {
  if (hold) return hold;
  if (!snapshot || snapshot.status !== 'paused') return null;
  if (paths && !snapshot.projects.some((item) => paths.includes(item.path))) return null;
  return snapshot.pauseReason || 'The autonomous run is paused.';
};

export type WaitOptions = {
  /** Seconds the run may work, not counting the time it is held for the person. */
  maxSeconds?: number;
  /** Seconds to wait for the project to show up in the queue before giving up. */
  startGrace?: number;
};

type RunRecord = { runId: string; type: string; projectPath: string; status: string };

/** The same wait for runs that work in the background: a run that waits for the person is waited for, not given up. */
export const waitForBackgroundEnd = async (
  paths: string[],
  earlier: Set<string>,
  list: () => Promise<RunRecord[]>,
  same: (a: string, b: string) => boolean,
  sleep: (ms: number) => Promise<unknown>,
  startGrace = 20,
): Promise<WaitResult> => {
  let waited = 0;
  for (;;) {
    await sleep(1000);
    const all = await list();
    // Runs that had already ended before this one was asked for do not count.
    const mine = all.filter((run) => run.type === 'autonomous' && !earlier.has(run.runId) && paths.some((path) => same(path, run.projectPath)));
    if (!mine.length) {
      waited += 1;
      if (waited > startGrace) return { ok: false, message: 'The autonomous run did not start. Check the Runs page.' };
      continue;
    }
    if (mine.some((run) => run.status === 'cancelled')) return { ok: false, message: 'The autonomous run was stopped.' };
    // Held for the person (paused, needs you, interrupted) is waited for, like one that is working.
    if (mine.every((run) => run.status === 'finished')) return { ok: true };
  }
};

/** Resolves when the projects are done, need the person, or the run was stopped. Held time does not count against the limit. */
export const waitForAutonomousEnd = async (
  paths: string[],
  read: () => { hold: string | null | undefined; snapshot: AutonomousQueueSnapshot | null | undefined },
  sleep: (ms: number) => Promise<unknown>,
  options: WaitOptions = {},
): Promise<WaitResult> => {
  const maxSeconds = options.maxSeconds ?? 6 * 60 * 60;
  const startGrace = options.startGrace ?? 20;
  let worked = 0;
  while (worked < maxSeconds) {
    await sleep(1000);
    const { hold, snapshot } = read();
    const mine = (snapshot?.projects ?? []).filter((item) => paths.includes(item.path));
    // Held for the person: keep waiting. They press Resume here or on the Projects page, or press Stop.
    if (heldReason(hold, snapshot, paths)) continue;
    worked += 1;
    if (mine.length && mine.every((item) => item.status === 'done' || item.status === 'needs-you')) {
      const stuck = mine.find((item) => item.status === 'needs-you');
      return stuck ? { ok: false, message: stuck.error || 'The autonomous run needs you.' } : { ok: true };
    }
    if (mine.length && snapshot?.status === 'stopped') return { ok: false, message: 'The autonomous run was stopped.' };
    if (!mine.length && worked > startGrace) return { ok: false, message: 'The autonomous run did not start. Check the Projects page.' };
  }
  return { ok: false, message: 'The autonomous run took too long.' };
};
