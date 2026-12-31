// Background runs (plan 109): what a run and a job are, and which states may follow which. Pure, so it runs under node's tests.
const { randomUUID } = require('crypto');

const RUN_NEXT = {
  queued: ['running', 'paused', 'cancelled', 'interrupted'],
  running: ['pausing', 'paused', 'needs-you', 'cancelling', 'finished', 'interrupted'],
  pausing: ['paused', 'running', 'cancelling', 'finished', 'interrupted'],
  paused: ['queued', 'running', 'cancelled', 'interrupted'],
  'needs-you': ['queued', 'running', 'paused', 'cancelled', 'interrupted'],
  cancelling: ['cancelled', 'interrupted'],
  interrupted: ['queued', 'paused', 'cancelled'],
  // A finished run can be queued again to retry what failed.
  finished: ['queued'],
  cancelled: ['queued'],
};

const JOB_NEXT = {
  waiting: ['blocked', 'ready', 'cancelled'],
  blocked: ['waiting', 'ready', 'cancelled'],
  ready: ['submitting', 'waiting', 'blocked', 'cancelled'],
  submitting: ['submitted', 'downloading', 'produced', 'failed', 'unknown', 'cancelled', 'waiting'],
  submitted: ['downloading', 'produced', 'failed', 'unknown', 'cancelled', 'waiting'],
  downloading: ['produced', 'failed', 'unknown', 'cancelled'],
  produced: ['applied', 'review'],
  applied: [],
  review: ['applied'],
  failed: ['waiting', 'ready', 'cancelled'],
  // A paid result can still arrive for a job that was cancelled.
  cancelled: ['waiting', 'ready', 'produced'],
  // Sent, outcome not known: only the person may send it again.
  unknown: ['submitted', 'produced', 'failed', 'waiting', 'cancelled'],
};

const RUN_TYPES = ['concept', 'storyboard', 'filming', 'autonomous'];
const SENT = ['submitting', 'submitted', 'downloading'];
const DONE = ['produced', 'applied', 'review'];

const moveTo = (table, what, item, status, now) => {
  if (item.status === status) return item;
  if (!(table[item.status] || []).includes(status)) throw new Error(`A ${what} cannot go from ${item.status} to ${status}.`);
  return { ...item, status, updatedAt: now };
};

const moveRun = (run, status, now = Date.now()) => moveTo(RUN_NEXT, 'run', run, status, now);
const moveJob = (job, status, now = Date.now()) => moveTo(JOB_NEXT, 'job', job, status, now);

const need = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`A run needs ${name}.`);
  return value;
};

const createRun = ({ projectId, projectPath, projectName, type, items, priority = 0, provider = '', options = {} }, now = Date.now()) => {
  need(projectId, 'a project id');
  need(projectPath, 'a project folder');
  if (!RUN_TYPES.includes(type)) throw new Error(`Unknown run type: ${type}.`);
  if (!Array.isArray(items) || !items.length) throw new Error('A run needs at least one item.');
  const runId = `run-${randomUUID()}`;
  const jobs = items.map((item) => ({
    jobId: `job-${randomUUID()}`, runId, projectId, itemId: need(String(item.itemId ?? ''), 'an item id'),
    shotId: item.shotId || null, label: String(item.label || item.itemId), dependsOn: item.dependsOn ? String(item.dependsOn) : null,
    status: 'waiting', attempts: 0, requests: [], outputs: [], upstreamOutput: null, error: null, createdAt: now, updatedAt: now,
  }));
  if (new Set(jobs.map((job) => job.itemId)).size !== jobs.length) throw new Error('A run cannot hold the same item twice.');
  return { runId, projectId, projectPath, projectName: String(projectName || ''), type, priority, provider: String(provider || ''), options, step: '', conflicts: [], changes: [], status: 'queued', waitingReason: null, error: null, createdAt: now, updatedAt: now, jobs };
};

/** Jobs whose upstream job has not produced are blocked when it failed or was cancelled, and wait while it is still to do. */
const settleDependencies = (run, now = Date.now()) => {
  const byItem = new Map(run.jobs.map((job) => [job.itemId, job]));
  const jobs = run.jobs.map((job) => {
    if (!job.dependsOn || !['waiting', 'blocked', 'ready'].includes(job.status)) return job;
    const upstream = byItem.get(job.dependsOn);
    if (!upstream || DONE.includes(upstream.status)) return job.status === 'ready' ? job : moveJob(job, 'ready', now);
    const next = ['failed', 'cancelled', 'unknown', 'blocked'].includes(upstream.status) ? 'blocked' : 'waiting';
    return moveJob(job, next, now);
  });
  return { ...run, jobs };
};

/** A run and its project are matched by ids, so every shot of the saved project gets one before the run reads it. */
const withShotIds = (project, makeId) => {
  const shots = project.projectHub?.shotPrompts;
  if (!Array.isArray(shots) || shots.every((shot) => shot.shotId)) return null;
  return { ...project, projectHub: { ...project.projectHub, shotPrompts: shots.map((shot) => (shot.shotId ? shot : { ...shot, shotId: `shot_${makeId()}` })) } };
};

/** After the app was closed or crashed: nothing is running, and a request sent without an id has an unknown outcome. */
const markInterrupted = (run, now = Date.now()) => {
  if (!['queued', 'running', 'pausing', 'cancelling'].includes(run.status)) return run;
  const jobs = run.jobs.map((job) => (SENT.includes(job.status) && !job.requests.some((request) => request.id) ? moveJob(job, 'unknown', now) : job));
  return { ...moveRun(run, 'interrupted', now), jobs };
};

/** Retry keeps what succeeded. Unknown outcomes are only sent again when the person says so. */
const retryRun = (run, { includeUnknown = false } = {}, now = Date.now()) => {
  const again = includeUnknown ? ['failed', 'cancelled', 'blocked', 'unknown'] : ['failed', 'cancelled', 'blocked'];
  const jobs = run.jobs.map((job) => (again.includes(job.status) ? { ...moveJob(job, 'waiting', now), error: null } : job));
  return settleDependencies({ ...(run.status === 'queued' ? run : moveRun(run, 'queued', now)), jobs, error: null }, now);
};

module.exports = { RUN_TYPES, SENT, DONE, createRun, moveRun, moveJob, settleDependencies, markInterrupted, retryRun, withShotIds };
