/**
 * How the Season run waits for the app's autonomous run of one episode project (APP-1147).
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
