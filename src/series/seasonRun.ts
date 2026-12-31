/**
 * Run a whole season without asking at every step (plan 108, stage 11). A small, deterministic state machine: it never calls a model or the
 * app itself; every step is done by an injected `runStep`. It refuses to start without a spending limit.
 */
export const RUN_STEPS = ['send', 'setup', 'script', 'shots', 'concept', 'storyboard', 'filming', 'review'] as const;
export type RunStepName = (typeof RUN_STEPS)[number];
export type PauseRule = 'never' | 'each-step' | 'before-spending';

export type RunEpisode = { id: string; title?: string; /** The episode already has a script. */ hasScript?: boolean; /** The episode was already sent to Project work. */ sent?: boolean };
export type StepResult = { cost: number; ok: boolean; message?: string };
export type RunStepFn = (episodeId: string, step: RunStepName) => Promise<StepResult> | StepResult;

export type RunOptions = {
  episodes: RunEpisode[];
  /** The most the run may spend, in the series currency. Must be above 0. */
  cap: number;
  pauseRule: PauseRule;
  /** When an episode has no script: write it (true) or park the episode (false). */
  writeMissingScripts: boolean;
  /** What a step is expected to cost. Without it only the actual cost counts and the steps that normally cost money are PAID_STEPS. */
  estimate?: (episodeId: string, step: RunStepName) => number;
};

export const PAID_STEPS: readonly RunStepName[] = ['script', 'shots', 'concept', 'storyboard', 'filming', 'review'];

export type RunStatus = 'ready' | 'running' | 'waiting' | 'stopped' | 'cap' | 'finished';
export type Waiting = { episodeId: string; step: RunStepName; reason: 'each-step' | 'before-spending'; estimate: number; text: string };
export type Parked = { episodeId: string; step: RunStepName; reason: string };
export type EpisodeRunState = 'queued' | 'running' | 'done' | 'needs-you' | 'failed';
export type RunReport = {
  done: string[];
  /** Episodes that were started and stopped by the owner (stop, or waiting) and not finished. */
  paused: string[];
  failed: Array<{ episodeId: string; step: RunStepName; message: string }>;
  cost: number;
  parked: Parked[];
  /** Episodes never started. */
  notStarted: string[];
  status: RunStatus;
};

export type SeasonRun = {
  status: () => RunStatus;
  waiting: () => Waiting | null;
  episodeState: (episodeId: string) => EpisodeRunState;
  cost: () => number;
  /** Goes on until it finishes, has to wait, is stopped or reaches the limit. Calling it again after `resume()` goes on from the same step. */
  go: (runStep: RunStepFn) => Promise<RunStatus>;
  /** Approves the step it waits for, or lifts a stop. */
  /** After a stop at the limit, a higher limit lets the run go on from the step it could not take. */
  resume: (newCap?: number) => void;
  /** Stops after the step that is running. */
  stop: () => void;
  report: () => RunReport;
};

const money = (value: number) => Math.round(value * 100) / 100;
const text = (cap: number) => `${cap}`;

export const createRun = (options: RunOptions): SeasonRun => {
  if (!(Number.isFinite(options.cap) && options.cap > 0)) throw new Error('Set a spending limit above 0 before a season run. The run stops when it is reached, so nothing is spent without a limit.');
  if (!options.episodes.length) throw new Error('There are no episodes to run.');
  let cap = options.cap;
  // Where a limit stop parked an episode, so a raised limit can try the same step again.
  let capPark: { at: number; episodeId: string } | null = null;
  const states = new Map<string, EpisodeRunState>(options.episodes.map((episode) => [episode.id, 'queued']));
  // Making the project needs the script, so an episode without one gets its script written first (APP-1150).
  const stepsOf = (episode: RunEpisode): RunStepName[] => (episode.hasScript ? [...RUN_STEPS] : ['script', ...RUN_STEPS.filter((step) => step !== 'script')]);
  const queue = options.episodes.flatMap((episode) => stepsOf(episode).filter((step) => !(step === 'send' && episode.sent)).map((step) => ({ episode, step })));
  let at = 0;
  let status: RunStatus = 'ready';
  let waiting: Waiting | null = null;
  let approved = false;
  let stopRequested = false;
  let spent = 0;
  let stepsDone = 0;
  const parked: Parked[] = [];
  const failed: RunReport['failed'] = [];
  const touched = new Set<string>();
  const skipEpisode = (id: string) => { while (at < queue.length && queue[at].episode.id === id) at += 1; };
  const estimateOf = (id: string, step: RunStepName) => Math.max(0, options.estimate ? options.estimate(id, step) : 0);
  const spends = (id: string, step: RunStepName) => (options.estimate ? estimateOf(id, step) > 0 : PAID_STEPS.includes(step));

  const park = (episodeId: string, step: RunStepName, reason: string) => { states.set(episodeId, 'needs-you'); parked.push({ episodeId, step, reason }); skipEpisode(episodeId); };

  const go = async (runStep: RunStepFn): Promise<RunStatus> => {
    if (status === 'finished' || status === 'cap') return status;
    if (status === 'waiting' && !approved) return status;
    if (status === 'stopped' && stopRequested) return status;
    status = 'running';
    while (at < queue.length) {
      if (stopRequested) { status = 'stopped'; return status; }
      const { episode, step } = queue[at];
      // a script that is missing
      if (step === 'script' && episode.hasScript) { at += 1; continue; }
      if (step === 'script' && !options.writeMissingScripts) { park(episode.id, step, 'This episode has no script. Write it, or turn on "write missing scripts".'); continue; }
      const estimate = estimateOf(episode.id, step);
      if (money(spent + estimate) > cap) {
        capPark = { at, episodeId: episode.id };
        park(episode.id, step, `The next step ("${step}") is expected to cost ${money(estimate)}. That would pass the spending limit of ${text(cap)}.`);
        status = 'cap';
        return status;
      }
      const reason: Waiting['reason'] | null = options.pauseRule === 'each-step' && stepsDone > 0 ? 'each-step' : options.pauseRule === 'before-spending' && spends(episode.id, step) ? 'before-spending' : null;
      if (reason && !approved) {
        waiting = { episodeId: episode.id, step, reason, estimate, text: reason === 'each-step' ? `Waiting for you before "${step}" of this episode.` : `Waiting for you before "${step}": it can cost money${estimate ? ` (about ${money(estimate)})` : ''}.` };
        status = 'waiting';
        return status;
      }
      approved = false;
      waiting = null;
      states.set(episode.id, 'running');
      touched.add(episode.id);
      let result: StepResult;
      try { result = await runStep(episode.id, step); } catch (error) { result = { cost: 0, ok: false, message: error instanceof Error ? error.message : String(error) }; }
      stepsDone += 1;
      spent = money(spent + (Number.isFinite(result.cost) && result.cost > 0 ? result.cost : 0));
      // Stop during a step that then gave up: the episode stays at this step, and Resume takes it again.
      if (!result.ok && stopRequested) { status = 'stopped'; return status; }
      if (!result.ok) {
        states.set(episode.id, 'failed');
        failed.push({ episodeId: episode.id, step, message: result.message || `The step "${step}" failed.` });
        skipEpisode(episode.id);
      } else {
        at += 1;
        if (at >= queue.length || queue[at].episode.id !== episode.id) states.set(episode.id, 'done');
      }
      if (spent >= cap && at < queue.length) {
        // The limit is reached by what was really spent. The episode that is half way stays for the owner.
        const next = queue[at];
        capPark = { at, episodeId: next.episode.id };
        if (states.get(next.episode.id) === 'running') park(next.episode.id, next.step, `The spending limit of ${text(cap)} is reached.`);
        status = 'cap';
        return status;
      }
    }
    status = 'finished';
    return status;
  };

  return {
    status: () => status,
    waiting: () => waiting,
    episodeState: (id) => states.get(id) ?? 'queued',
    cost: () => spent,
    go,
    resume: (newCap?: number) => {
      // A raised limit lets a run that stopped at the limit go on, from the step it could not take.
      if (status === 'cap' && typeof newCap === 'number' && newCap > cap && capPark) {
        cap = newCap;
        const place = capPark; capPark = null;
        const index = parked.findIndex((entry) => entry.episodeId === place.episodeId);
        if (index >= 0) parked.splice(index, 1);
        if (states.get(place.episodeId) === 'needs-you') states.set(place.episodeId, 'queued');
        at = place.at; status = 'ready';
      }
      if (status === 'waiting') approved = true;
      if (status === 'stopped') { stopRequested = false; status = 'ready'; }
    },
    stop: () => { stopRequested = true; if (status !== 'running') status = status === 'finished' || status === 'cap' ? status : 'stopped'; },
    report: () => {
      const ids = options.episodes.map((episode) => episode.id);
      const stateOf = (id: string) => states.get(id) ?? 'queued';
      const open = ids.filter((id) => stateOf(id) === 'running' || (touched.has(id) && stateOf(id) === 'queued'));
      return {
        done: ids.filter((id) => stateOf(id) === 'done'),
        paused: open,
        failed: failed.slice(),
        cost: spent,
        parked: parked.slice(),
        notStarted: ids.filter((id) => stateOf(id) === 'queued' && !touched.has(id)),
        status,
      };
    },
  };
};
