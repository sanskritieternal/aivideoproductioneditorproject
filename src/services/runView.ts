// What the Runs page says about a background run, and which buttons it offers (plan 109).
export type RunJobView = { jobId: string; itemId: string; label: string; status: string; error?: string | null; attempts: number };
export type RunConflict = { id: string; label: string; mine: unknown; generated: unknown };
export type RunView = { step?: string; conflicts?: RunConflict[]; changes?: Array<{ id: string; label: string; what: string }>; runId: string; projectPath: string; projectName: string; type: string; provider?: string; status: string; waitingReason?: string | null; createdAt: number; jobs: RunJobView[] };

export const RUN_STATUS: Record<string, string> = {
  queued: 'Queued', running: 'Running', pausing: 'Pausing', paused: 'Paused', 'needs-you': 'Needs you', cancelling: 'Cancelling', cancelled: 'Cancelled', finished: 'Finished', interrupted: 'Interrupted',
};
export const JOB_STATUS: Record<string, string> = {
  waiting: 'Waiting', blocked: 'Blocked by an earlier item', ready: 'Next in line', submitting: 'Sending', submitted: 'At the provider', downloading: 'Downloading', produced: 'Made', applied: 'Done', review: 'Check this', failed: 'Failed', cancelled: 'Cancelled', unknown: 'Sent, outcome unknown',
};
const TYPE: Record<string, string> = { concept: 'Concept pictures', storyboard: 'Storyboard frames', filming: 'Filming', autonomous: 'Autonomous run' };

export const runTitle = (run: RunView): string => {
  const folder = run.projectPath.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'Project';
  return `${run.projectName || folder} · ${TYPE[run.type] || run.type}`;
};

/** One side of a choice, in a line. */
export const valueText = (value: unknown): string => {
  if (value === undefined || value === null || value === '') return 'nothing';
  if (typeof value === 'string') return /^(file|media|https?|blob|data):/.test(value) ? value.split(/[\\/]/).pop()! : value.slice(0, 200);
  if (typeof value !== 'object') return String(value);
  const record = value as { name?: unknown; shot?: unknown; description?: unknown };
  return String(record.name || record.description || (record.shot !== undefined ? `Shot ${record.shot}` : JSON.stringify(value))).slice(0, 200);
};

const DONE = ['produced', 'applied', 'review'];
export const runProgress = (run: RunView): string => {
  // A whole project is one long job: its step says more than a count of one.
  if (run.type === 'autonomous') return run.step || 'Autonomous steps';
  const count = (...states: string[]) => run.jobs.filter((job) => states.includes(job.status)).length;
  return [
    `${count(...DONE)} of ${run.jobs.length} done`,
    count('submitting', 'submitted', 'downloading') ? `${count('submitting', 'submitted', 'downloading')} in progress` : '',
    count('failed') ? `${count('failed')} failed` : '',
    count('unknown') ? `${count('unknown')} unknown` : '',
    count('review') ? `${count('review')} to check` : '',
  ].filter(Boolean).join(' · ');
};

export const sentCount = (run: RunView): number => run.jobs.reduce((total, job) => total + job.attempts, 0);

export const runActions = (run: RunView) => {
  const has = (...states: string[]) => run.jobs.some((job) => states.includes(job.status));
  const over = run.status === 'finished' || run.status === 'cancelled';
  return {
    pause: run.status === 'queued' || run.status === 'running',
    /** Offered while the run waits for its turn. */
    next: run.status === 'queued' || (run.status === 'running' && Boolean(run.waitingReason?.startsWith('Waiting'))),
    resume: ['paused', 'needs-you', 'interrupted', 'pausing'].includes(run.status),
    cancel: !over && run.status !== 'cancelling',
    // A waiting Autonomous run goes on with Resume, which makes only what is missing.
    retry: run.type !== 'autonomous' && (over || ['paused', 'needs-you', 'interrupted'].includes(run.status)) && has('failed', 'cancelled', 'blocked'),
    /** Sends again what may already have been made and charged, so it is asked about first. */
    retryUnknown: has('unknown') && (over || ['paused', 'needs-you', 'interrupted'].includes(run.status)),
    remove: over || run.status === 'interrupted',
  };
};

const OVER = ['finished', 'cancelled'];
/** The background Autonomous runs as the Projects page shows them: the newest run of each folder. */
export const autonomousStates = (runs: RunView[]) => {
  const newest = new Map<string, RunView>();
  for (const run of runs) if (run.type === 'autonomous') newest.set(run.projectPath, run);
  const states: Record<string, { status: 'queued' | 'running' | 'needs-you' | 'done'; error?: string; held?: boolean }> = {};
  const live: RunView[] = [];
  let done = false;
  for (const [path, run] of newest) {
    if (run.status === 'cancelled') continue;
    if (run.status === 'finished') { states[path] = { status: 'done' }; done = true; continue; }
    live.push(run);
    if (run.status === 'queued') states[path] = { status: 'queued' };
    else if (run.status === 'running' || run.status === 'pausing' || run.status === 'cancelling') states[path] = { status: 'running' };
    else if (run.status === 'paused') states[path] = { status: 'queued', held: true };
    else states[path] = { status: 'needs-you', error: run.waitingReason || 'Interrupted: press Resume.' };
  }
  const active = live.some((run) => ['queued', 'running', 'pausing', 'cancelling'].includes(run.status));
  const status: 'running' | 'paused' | 'finished' = active ? 'running' : live.some((run) => !OVER.includes(run.status)) ? 'paused' : 'finished';
  return { states, live, done, status, waitingReason: live.find((run) => run.status === 'needs-you')?.waitingReason || undefined };
};
