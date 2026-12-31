// The Autonomous run of one project inside a run window (plan 109). It works on its own copy, hands over what it made at
// every save point, stops at a checkpoint when paused and holds what the person edited.
import { runAutonomousProject, type AutonomousDeps } from './autonomousProject.ts';
import { PROJECT_PARTS, mergeProject, type ProjectParts } from './projectMerge.ts';
import { staleInputs, type Stale } from './runInputs.ts';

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
  let ready = false;
  let problem = '';

  const publish = async () => {
    await settle();
    const made = await host.keep(copy(host.parts()));
    const { current } = await host.publish({ base, made });
    const found = staleInputs(mergeProject(base, made, seen).parts, current);
    stale = {
      changes: [...stale.changes.filter((entry) => !found.changes.some((next) => next.id === entry.id)), ...found.changes],
      shots: [...new Set([...stale.shots, ...found.shots])],
      references: [...new Set([...stale.references, ...found.references])],
      everything: stale.everything || found.everything,
    };
    base = made;
    seen = current;
    host.progress({ changes: stale.changes });
  };

  const begin = async () => {
    if (ready) return;
    ready = true;
    await settle();
    seen = copy(host.parts());
    // "Keep the run's inputs": what the run had goes back over what it has just read.
    if (options.inputs === 'keep' && recorded) {
      const own = copy(host.parts());
      for (const part of PROJECT_PARTS) if (recorded[part] !== undefined) (own as any)[part] = recorded[part];
      host.replace(own);
      await settle();
    }
    base = await host.keep(copy(host.parts()), true);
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
