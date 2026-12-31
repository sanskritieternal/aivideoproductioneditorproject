// What the Runs page says about a background run, and which buttons it offers (plan 109).
export type RunJobView = { jobId: string; itemId: string; label: string; status: string; error?: string | null; attempts: number };
export type RunView = { runId: string; projectPath: string; projectName: string; type: string; provider?: string; status: string; waitingReason?: string | null; createdAt: number; jobs: RunJobView[] };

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

const DONE = ['produced', 'applied', 'review'];
export const runProgress = (run: RunView): string => {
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
    resume: ['paused', 'needs-you', 'interrupted', 'pausing'].includes(run.status),
    cancel: !over && run.status !== 'cancelling',
    retry: (over || ['paused', 'needs-you', 'interrupted'].includes(run.status)) && has('failed', 'cancelled', 'blocked'),
    /** Sends again what may already have been made and charged, so it is asked about first. */
    retryUnknown: has('unknown') && (over || ['paused', 'needs-you', 'interrupted'].includes(run.status)),
    remove: over || run.status === 'interrupted',
  };
};
