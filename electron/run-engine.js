// The scheduler of background runs (plan 109). It decides which job starts, keeps the job's state on disk before anything is
// sent, and takes turns between projects. The worker window does the work; the editor window permits spending and applies
// results. All three are handed in, so this runs under node's tests with stand-ins.
const { createRun, moveRun, moveJob, settleDependencies, retryRun } = require('./run-model');

const KIND = { concept: 'image', storyboard: 'image', filming: 'video', autonomous: 'autonomous' };
const ACTIVE = ['queued', 'running', 'pausing', 'needs-you', 'paused', 'cancelling'];
const IN_FLIGHT = ['submitting', 'submitted', 'downloading'];

const text = (error) => (error instanceof Error ? error.message : String(error));

/**
 * @param deps.store run store
 * @param deps.worker (run) => { execute(job, {onRequest}): Promise<{ok, outputs?, error?, needsYou?}>, cancel(job), close() }
 * @param deps.permit (run, job) => Promise<{ok, reason?, release?}>: a free place and the spending limits
 * @param deps.apply (run, job) => Promise<{review?: string}>
 * @param deps.lanes (kind) => places for that kind, shared by every run
 */
const createRunEngine = ({ store, worker, permit = async () => ({ ok: true }), apply = async () => ({}), lanes = () => 1, onChange = () => {}, now = () => Date.now() }) => {
  const workers = new Map();
  const running = new Map(); // jobId -> runId
  let lastRun = null;
  let ticking = null;
  let again = false;
  const idle = [];

  const put = (run) => { const next = { ...run, updatedAt: now() }; store.save(next); onChange(next); return next; };
  const get = (runId) => store.get(runId);
  const update = (runId, change) => { const run = get(runId); return run ? put(change(run)) : null; };
  const setJob = (runId, jobId, change) => update(runId, (run) => ({ ...run, jobs: run.jobs.map((job) => (job.jobId === jobId ? change(job) : job)) }));
  const jobOf = (run, jobId) => run.jobs.find((job) => job.jobId === jobId);

  const workerFor = (run) => {
    if (!workers.has(run.runId)) workers.set(run.runId, worker(run));
    return workers.get(run.runId);
  };
  const closeWorker = (runId) => {
    const open = workers.get(runId);
    workers.delete(runId);
    if (open) open.close();
  };

  /** Moves a run on when nothing of it is in flight or left to start. */
  const settle = (runId) => {
    const run = get(runId);
    if (!run || [...running.values()].includes(runId)) return run;
    if (run.status === 'pausing') return put(moveRun(run, 'paused', now()));
    if (run.status === 'cancelling') { closeWorker(runId); return put(moveRun(run, 'cancelled', now())); }
    if (run.status === 'running' && !run.jobs.some((job) => ['waiting', 'ready', 'submitting', 'submitted', 'downloading'].includes(job.status))) {
      closeWorker(runId);
      // A request with no answer (its window went away, as when the editor quits) is not a finished run.
      if (run.jobs.some((job) => job.status === 'unknown')) return put({ ...moveRun(run, 'interrupted', now()), waitingReason: null });
      return put({ ...moveRun(run, 'finished', now()), waitingReason: null });
    }
    return run;
  };

  /** Puts a made result into its project. It stays "produced" until that worked, and is tried again later. */
  const deliver = async (runId, jobId) => {
    try {
      const applied = await apply(get(runId), jobOf(get(runId), jobId));
      setJob(runId, jobId, (job) => ({ ...moveJob(job, applied && applied.review ? 'review' : 'applied', now()), error: (applied && applied.review) || null }));
    } catch (error) {
      setJob(runId, jobId, (job) => ({ ...job, error: `Made, but not yet put into the project: ${text(error)}` }));
    }
  };
  let applying = null;
  /** Results that were made while the editor could not take them (it closed or crashed). */
  const applyPending = () => (applying ||= (async () => {
    for (const run of store.list()) {
      for (const job of run.jobs) if (job.status === 'produced' && !running.has(job.jobId)) await deliver(run.runId, job.jobId);
    }
  })().finally(() => { applying = null; }));

  const perform = async (runId, jobId, release) => {
    try {
      const run = get(runId);
      const result = await workerFor(run).execute(jobOf(run, jobId), {
        onRequest: (request) => setJob(runId, jobId, (job) => ({ ...moveJob(job, 'submitted', now()), requests: [...job.requests, request] })),
      });
      if (!get(runId)) return;
      const cancelled = jobOf(get(runId), jobId).status === 'cancelled';
      if (result.paused && !cancelled) {
        // Stopped at a checkpoint: it goes on from there, in a new window that reads the project again.
        setJob(runId, jobId, (job) => moveJob(job, 'waiting', now()));
        closeWorker(runId);
      } else if (result.ok) {
        // A result that arrives after Cancel was paid for: it is kept like any other.
        setJob(runId, jobId, (job) => ({ ...moveJob(job, 'produced', now()), outputs: result.outputs || [], error: null }));
        await deliver(runId, jobId);
      } else if (!cancelled) {
        setJob(runId, jobId, (job) => ({ ...moveJob(job, 'failed', now()), error: result.error || 'It did not produce a result.' }));
        if (result.needsYou) closeWorker(runId);
        if (result.needsYou) update(runId, (current) => (current.status === 'running' ? { ...moveRun(current, 'needs-you', now()), waitingReason: result.error, gate: result.gate || null } : current));
      }
    } catch (error) {
      // The worker went away mid-job: whether the request was sent is not known.
      if (get(runId) && IN_FLIGHT.includes(jobOf(get(runId), jobId).status)) setJob(runId, jobId, (job) => ({ ...moveJob(job, 'unknown', now()), error: text(error) }));
      closeWorker(runId);
    } finally {
      running.delete(jobId);
      release();
      update(runId, (run) => settleDependencies(run, now()));
      settle(runId);
      void tick();
    }
  };

  /** Active runs, higher priority first; among equals the one after the last served goes first, so projects take turns. */
  const order = () => {
    const runs = store.list().filter((run) => ['queued', 'running'].includes(run.status));
    const at = runs.findIndex((run) => run.runId === lastRun);
    const turned = at < 0 ? runs : [...runs.slice(at + 1), ...runs.slice(0, at + 1)];
    return turned.sort((a, b) => b.priority - a.priority);
  };

  const startOne = async () => {
    for (const found of order()) {
      // One run at a time works in a project folder, so two runs cannot race over the same shot.
      const other = store.list().find((run) => run.runId !== found.runId && run.projectId === found.projectId && workers.has(run.runId));
      if (other) { if (found.waitingReason !== 'Waiting for the other run of this project.') put({ ...found, waitingReason: 'Waiting for the other run of this project.' }); continue; }
      let run = settleDependencies(found, now());
      run = { ...run, jobs: run.jobs.map((job) => (job.status === 'waiting' && !job.dependsOn ? moveJob(job, 'ready', now()) : job)) };
      const job = run.jobs.find((entry) => entry.status === 'ready' && !running.has(entry.jobId));
      if (!job) {
        if (run.status === 'queued') run = moveRun(run, 'running', now());
        put(run);
        settle(run.runId);
        continue;
      }
      const kind = KIND[run.type];
      const busy = [...running.values()].filter((runId) => KIND[get(runId).type] === kind).length;
      if (busy >= Math.max(1, lanes(kind))) {
        const reason = `Waiting for a free ${kind} place (${busy} in use).`;
        if (run.waitingReason !== reason) put({ ...run, waitingReason: reason });
        continue;
      }
      const answer = await permit(run, job);
      const fresh = get(run.runId);
      if (!fresh || !['queued', 'running'].includes(fresh.status)) { answer.release?.(); continue; }
      if (!answer.ok) {
        put({ ...(fresh.status === 'queued' ? moveRun(fresh, 'running', now()) : fresh), jobs: run.jobs });
        update(run.runId, (current) => ({ ...moveRun(current, 'needs-you', now()), waitingReason: answer.reason || 'Not permitted to send more.' }));
        continue;
      }
      // On disk as "being sent" before anything is sent, so a crash never leads to a second send.
      put({
        ...(fresh.status === 'queued' ? moveRun(fresh, 'running', now()) : fresh), waitingReason: null,
        jobs: run.jobs.map((entry) => (entry.jobId === job.jobId ? { ...moveJob(entry, 'submitting', now()), attempts: entry.attempts + 1, upstreamOutput: job.dependsOn ? run.jobs.find((up) => up.itemId === job.dependsOn)?.outputs[0] || null : null } : entry)),
      });
      running.set(job.jobId, run.runId);
      lastRun = run.runId;
      void perform(run.runId, job.jobId, answer.release || (() => {}));
      return true;
    }
    return false;
  };

  const tick = () => {
    if (ticking) { again = true; return ticking; }
    ticking = (async () => {
      do { again = false; while (await startOne()); } while (again);
    })().finally(() => {
      ticking = null;
      if (!running.size) idle.splice(0).forEach((resolve) => resolve());
    });
    return ticking;
  };

  const control = (runId, change) => { const run = update(runId, change); if (run) settle(runId); void tick(); return get(runId); };

  return {
    tick,
    applyPending,
    start: (request) => {
      const open = store.list().filter((run) => run.projectId === request.projectId && ACTIVE.includes(run.status));
      const wanted = new Set(request.items.map((item) => String(item.itemId)));
      const taken = open.filter((run) => run.type === request.type).flatMap((run) => run.jobs).filter((job) => wanted.has(job.itemId) && !['applied', 'review', 'failed', 'cancelled'].includes(job.status));
      if (request.type === 'autonomous' && open.some((run) => run.type === 'autonomous')) throw new Error('This project already has an Autonomous run.');
      if (taken.length) throw new Error(`A run of this project is already making ${taken.map((job) => job.label).join(', ')}.`);
      const run = put(createRun(request, now()));
      void tick();
      return run;
    },
    pause: (runId) => {
      const run = control(runId, (current) => (current.status === 'queued' ? moveRun(current, 'paused', now()) : current.status === 'running' ? moveRun(current, 'pausing', now()) : current));
      // A long job (a whole project) is told to stop at its next checkpoint.
      if (run?.status === 'pausing') for (const job of run.jobs) if (IN_FLIGHT.includes(job.status)) workers.get(runId)?.pause?.(job);
      return get(runId);
    },
    note: (runId, patch) => { const run = update(runId, (current) => ({ ...current, ...patch(current) })); return run; },
    resume: (runId, options) => control(runId, (run) => {
      if (run.status === 'pausing') return moveRun(run, 'running', now());
      if (!['paused', 'needs-you', 'interrupted'].includes(run.status)) return run;
      // A whole-project job that stopped for the person is started again; it only does what is still missing.
      const jobs = run.type === 'autonomous' ? run.jobs.map((job) => (['failed', 'unknown'].includes(job.status) ? { ...moveJob(job, 'waiting', now()), error: null } : job)) : run.jobs;
      const approved = run.gate ? [...(run.options.approved || []), run.gate] : run.options.approved;
      return { ...moveRun(run, 'queued', now()), jobs, waitingReason: null, gate: null, changes: [], options: { ...run.options, inputs: undefined, ...options, approved } };
    }),
    /** Unsent work stops. Sent work is asked to stop where the provider can; it may still be charged and may still arrive. */
    cancel: (runId) => {
      const run = get(runId);
      if (!run || ['finished', 'cancelled', 'cancelling'].includes(run.status)) return run;
      const open = workers.get(runId);
      for (const job of run.jobs) if (IN_FLIGHT.includes(job.status)) open?.cancel(job);
      const jobs = run.jobs.map((job) => (['applied', 'review', 'produced', 'failed', 'cancelled', 'unknown'].includes(job.status) ? job : moveJob(job, 'cancelled', now())));
      return control(runId, () => ({ ...(['queued', 'paused', 'needs-you', 'interrupted'].includes(run.status) ? moveRun(run, 'cancelled', now()) : moveRun(run, 'cancelling', now())), jobs, waitingReason: null }));
    },
    /** Stops one item: a waiting one is not sent; a sent one is asked to stop where the provider can. */
    cancelJob: (runId, jobId) => {
      const run = get(runId);
      const job = run && jobOf(run, jobId);
      if (!job || !['waiting', 'blocked', 'ready', ...IN_FLIGHT].includes(job.status)) return run;
      if (IN_FLIGHT.includes(job.status)) workers.get(runId)?.cancel(job);
      setJob(runId, jobId, (entry) => moveJob(entry, 'cancelled', now()));
      return control(runId, (current) => settleDependencies(current, now()));
    },
    /** "Run next": this run goes before the others for the next free place. */
    prioritize: (runId) => {
      const top = Math.max(0, ...store.list().map((run) => run.priority || 0));
      return control(runId, (run) => ({ ...run, priority: top + 1 }));
    },
    retry: (runId, options) => control(runId, (run) => retryRun(run, options, now())),
    remove: (runId) => {
      if ([...running.values()].includes(runId)) throw new Error('Cancel the run first.');
      if (get(runId)?.jobs.some((job) => job.status === 'produced')) throw new Error('A made result is not in its project yet. Open the Runs page again in a moment, or keep this run.'); closeWorker(runId); store.remove(runId);
    },
    list: () => store.list(),
    busy: () => running.size > 0 || store.list().some((run) => ['queued', 'running', 'pausing', 'cancelling'].includes(run.status)),
    whenIdle: () => new Promise((resolve) => { if (!running.size && !ticking) resolve(); else idle.push(resolve); }),
  };
};

module.exports = { createRunEngine };
