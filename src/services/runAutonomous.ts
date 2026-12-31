// The Autonomous run of one project inside a run window (plan 109). It works on its own copy, hands over what it made at
// every save point, stops at a checkpoint when paused and holds what the person edited.
import { runAutonomousProject, type AutonomousDeps } from './autonomousProject.ts';
import { PROJECT_PARTS, type ProjectParts } from './projectMerge.ts';
import { expectedAfterRun, staleInputs, type Stale } from './runInputs.ts';

export type AutonomousOptions = {
  scriptFolder: string;
  /** Project Setup's "Pause for my OK": which steps stop the run until the person says go. */
  pauseBefore?: string[];
  approved?: string[];
  /** After a change by the person: 'keep' goes on with what the run already had. Left out, it reads the project as it is. */
  inputs?: 'keep';
};

export type AutonomousHost = {
  tools: AutonomousDeps['tools'];
  getState: AutonomousDeps['getState'];
  parts: () => ProjectParts;
  replace: (parts: ProjectParts) => void;
  /** Turns media that only lives in this window into files of the project. */
  keep: (parts: ProjectParts, initial?: boolean) => Promise<ProjectParts>;
  exportOutput: AutonomousDeps['exportOutput'];
  publish: (payload: { base: ProjectParts; made: ProjectParts }) => Promise<{ current: ProjectParts }>;
  progress: (payload: { step?: string; changes?: Stale['changes'] }) => void;
};

export type AutonomousOutcome = { ok: boolean; paused?: boolean; needsYou?: boolean; error?: string; /** The step waiting for the person's OK. */ gate?: string };

const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
const copy = (parts: ProjectParts): ProjectParts => JSON.parse(JSON.stringify(parts));

export const runAutonomousInWindow = async (
  host: AutonomousHost, projectPath: string, options: AutonomousOptions, recorded: ProjectParts | null,
  flags: { paused: () => boolean; cancelled: () => boolean },
): Promise<AutonomousOutcome> => {
  let base: ProjectParts = {};
  /** The project as the editor window last showed it, to tell the person's edits from the run's own results. */
  let seen: ProjectParts = {};
  let gate = '';
  let stale: Stale = { changes: [], shots: [], references: [], everything: false };
  let accepted: Stale = { changes: [], shots: [], references: [], everything: false };
  let ready = false;
  let problem = '';

  /** Takes the project as it is saved now as what the run works from, except the records the person has not let it have. */
  const adopt = async (current: ProjectParts, skip: Stale) => {
    const window_ = copy(host.parts());
    const own = new Set([...skip.shots, ...skip.references]);
    const next: ProjectParts = { ...window_, ...copy(current) };
    for (const part of ['shotPrompts', 'references'] as const) {
      const mine = new Map((window_[part] || []).map((record: any) => [record.shotId ?? record.id, record]));
      next[part] = (next[part] || []).map((record: any) => { const id = record.shotId ?? record.id; return own.has(id) && mine.has(id) ? mine.get(id) : record; });
    }
    if (skip.everything) next.storyBible = window_.storyBible;
    for (const part of PROJECT_PARTS) if (next[part] === undefined) delete next[part];
    host.replace(next);
    await settle();
    base = copy(host.parts());
    seen = current;
  };

  const publish = async () => {
    await settle();
    const made = await host.keep(copy(host.parts()));
    const { current } = await host.publish({ base, made });
    const found = staleInputs(expectedAfterRun(seen, base, made, current), current);
    stale = {
      changes: [...stale.changes.filter((entry) => !found.changes.some((next) => next.id === entry.id)), ...found.changes],
      shots: [...new Set([...stale.shots, ...found.shots])],
      references: [...new Set([...stale.references, ...found.references])],
      everything: stale.everything || found.everything,
    };
    // Media is filed away by the save, so the run goes on from the saved copy's own addresses.
    await adopt(current, { ...stale, shots: [...stale.shots, ...accepted.shots], references: [...stale.references, ...accepted.references], everything: stale.everything || accepted.everything });
    host.progress({ changes: stale.changes });
  };

  const begin = async () => {
    if (ready) return;
    ready = true;
    await settle();
    base = await host.keep(copy(host.parts()), true);
    // The editor saves what is on screen and answers with it, so unsaved edits are not missed.
    const { current } = await host.publish({ base, made: base });
    // "Keep the run's inputs": what the person changed since stays with them, and the run goes on with what it had.
    if (options.inputs === 'keep' && recorded) {
      accepted = staleInputs(recorded, current);
      const own = copy(host.parts());
      for (const part of PROJECT_PARTS) if (recorded[part] !== undefined) (own as any)[part] = recorded[part];
      host.replace(own);
      await settle();
    }
    await adopt(current, accepted);
  };

  const tools = {
    ...host.tools,
    project_open: async (args: unknown) => { const result = await host.tools.project_open(args); await begin(); return result; },
    project_save: async () => { await publish(); return { ok: true }; },
  } as AutonomousDeps['tools'];

  const result = await runAutonomousProject(projectPath, {
    tools,
    getState: host.getState,
    scriptFolderFor: () => options.scriptFolder || null,
    chunkSize: 1,
    held: () => (stale.everything ? { shots: host.getState().shotPrompts.map((shot) => shot.shotId || ''), references: host.getState().references.map((ref) => ref.id) } : stale),
    isCancelled: () => flags.cancelled() || flags.paused(),
    checkpoint: async () => { if (flags.cancelled() || flags.paused()) throw new Error('Stopped'); },
    beforeStep: (step) => {
      if (!options.pauseBefore?.includes(step.id) || options.approved?.includes(step.id)) return;
      problem = `Waiting for your OK before: ${step.label}`;
      gate = step.id;
      throw new Error(problem);
    },
    onProgress: (message) => host.progress({ step: message }),
    onProblem: async (found) => { problem = `${found.label}: ${found.message}`; return 'stop'; },
    exportOutput: host.exportOutput,
  });

  // Whatever was made since the last save point reaches the project, however the run ended.
  if (ready) await publish();
  if (flags.cancelled()) return { ok: false, error: 'Cancelled.' };
  if (flags.paused()) return { ok: false, paused: true };
  if (stale.changes.length) return { ok: false, needsYou: true, error: `You changed ${stale.changes.map((change) => `${change.label} (${change.what})`).slice(0, 4).join(', ')}. Choose whether the run uses your edits.` };
  if (result === true) return { ok: true };
  const error = problem || (result === false ? 'The run did not finish.' : result.error) || 'The run did not finish.';
  return { ok: false, needsYou: true, error, ...(gate ? { gate } : {}) };
};
