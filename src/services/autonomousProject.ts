// Runs one project from its script folder to finished media, for the autonomous queue.
//
// It drives the same project tools an external agent uses (project_open, project_import_package,
// project_generate*), so the editor behaves exactly as it does for the MCP push. Every step only
// does what is still missing, so a retry or a later run picks up where the last one stopped.

import type { AutonomousProjectResult } from './autonomousQueue.ts';

type Tools = Record<string, (args: any) => Promise<unknown>>;

export type AutonomousShot = { shot: number; shotId?: string; imageUrl?: string; startFrameUrl?: string; videoUrl?: string; voiceoverText?: string; voiceoverUrl?: string };
export type AutonomousReference = { id: string; name?: string; imageUrl?: string; /** Heard, never shown (a narrator): it gets no picture. */ voiceOnly?: boolean };

export type AutonomousProblem = { step: string; label: string; message: string; fatal: boolean };

export type AutonomousDeps = {
  tools: Tools;
  /** The open project's current data (read fresh each call). */
  getState: () => { projectPath: string | null; shotPrompts: AutonomousShot[]; references: AutonomousReference[] };
  /** Folder with 1_Brief.md … 5_Shots.md for this project, or null when none is linked. */
  scriptFolderFor: (projectPath: string) => string | null;
  /** Saves the generated files and a report into the output folder. */
  exportOutput: (info: { projectPath: string; scriptFolder: string; shots: AutonomousShot[]; references: AutonomousReference[]; log: string[] }) => Promise<void>;
  /** Resolves when the run may continue (waits while paused) and rejects when it was stopped. */
  checkpoint?: () => Promise<void>;
  /** Called before each step that still has work to do (Project Setup's "Pause for my OK": the caller may pause the run here, then the checkpoint waits). */
  beforeStep?: (step: { id: string; label: string; paid: boolean }) => Promise<void> | void;
  /**
   * Called when a step cannot finish (a clip the model refused, a missing key, a credits error ...). The run then waits for the person:
   * it resolves when they press Resume ('retry', the step runs again for what is still missing) or Stop ('stop'). With no handler the
   * project fails at once, as before. The run never moves on, and never exports, past a step that has a problem.
   */
  onProblem?: (problem: AutonomousProblem) => Promise<'retry' | 'stop'>;
  /** Shots per generation call; a failure then costs at most one chunk of progress. */
  chunkSize?: number;
  /** Shots and references held because the person edited what the run would use for them (plan 109): nothing is made for them. */
  held?: () => { shots: string[]; references: string[] };
  /** True once the person pressed Stop: a batch that is running sends nothing more (audit F-0082). */
  isCancelled?: () => boolean;
  onProgress?: (message: string) => void;
};

/** Errors that would hit every project the same way, so the whole queue should hold. */
export const isFatalGenerationError = (message: string): boolean =>
  /insufficient (credits?|funds|balance)|out of credits|quota|billing|api[ -]?key|unauthori[sz]ed|forbidden|\b40[123]\b|payment required/i.test(message);

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const hasFrame = (shot: AutonomousShot) => Boolean(shot.imageUrl || shot.startFrameUrl);

const needsPicture = (ref: AutonomousReference) => !ref.imageUrl && !ref.voiceOnly;
const HELD_MESSAGE = 'Some items are held because you edited them. Choose whether the run uses your edits.';

const failure = (error: string): AutonomousProjectResult => ({ ok: false, error, fatal: isFatalGenerationError(error) });

type ShotResult = { shot?: number; ok?: boolean; error?: string };
const failedShotMessages = (result: unknown): string[] => {
  const results = (result as { results?: ShotResult[] } | null)?.results;
  return Array.isArray(results) ? results.filter((entry) => entry && entry.ok === false).map((entry) => `shot ${entry.shot}: ${entry.error || 'failed'}`) : [];
};

/** Folder paths compared the way the editor keys them: slashes and case do not matter, a closing slash does not count. */
export const samePath = (a: string, b: string): boolean => {
  const norm = (value: string) => value.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return norm(a) === norm(b);
};

const chunks = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
};

export const runAutonomousProject = async (projectPath: string, deps: AutonomousDeps): Promise<AutonomousProjectResult> => {
  const { tools, getState } = deps;
  const size = Math.max(1, deps.chunkSize ?? 8);
  const log: string[] = [];
  const say = (message: string) => { log.push(message); deps.onProgress?.(message); };
  let attached = false;
  // Another project (or none) in front of the run: everything below reads and pays for the open one, so nothing more is done (audit F-0009).
  const elsewhere = () => {
    if (!attached) return false;
    const open = getState().projectPath;
    return !open || !samePath(open, projectPath);
  };
  const cancelled = () => elsewhere() || Boolean(deps.isCancelled?.());
  const heldShot = (shot: AutonomousShot) => Boolean(shot.shotId && deps.held?.().shots.includes(shot.shotId));
  const shots = () => getState().shotPrompts.filter((shot) => !heldShot(shot));
  const references = () => getState().references.filter((ref) => !deps.held?.().references.includes(ref.id));
  const holding = () => Boolean(deps.held?.().shots.length || deps.held?.().references.length);
  const checkpoint = async () => {
    await deps.checkpoint?.();
    while (elsewhere()) {
      const message = `Another project is open. Open ${projectPath} and press Resume.`;
      say(message);
      if (!deps.onProblem || (await deps.onProblem({ step: 'project', label: 'Another project is open', message, fatal: false })) === 'stop') throw new Error(message);
      await deps.checkpoint?.();
    }
  };
  const gate = async (id: string, label: string, paid: boolean) => { await deps.beforeStep?.({ id, label, paid }); await checkpoint(); };

  /**
   * Runs one step until it has no problem. `work` returns a message when something is still wrong, or null when the step is done.
   * With an onProblem handler the run waits for the person and runs the step again; without one the project fails.
   */
  const settle = async (id: string, label: string, work: () => Promise<string | null>): Promise<AutonomousProjectResult | null> => {
    for (;;) {
      const message = await work();
      if (!message) return null;
      if (!deps.onProblem) return failure(message);
      say(`Waiting for you at "${label}": ${message}`);
      const decision = await deps.onProblem({ step: id, label, message, fatal: isFatalGenerationError(message) });
      await checkpoint();
      if (decision === 'stop') return failure(message);
      say(`Trying "${label}" again`);
    }
  };

  /** A step that is a tool of its own (narration, soundtrack, rough cut): ask what is pending first, run it only if something is. */
  const toolStep = async (id: string, label: string, tool: string, paid: boolean): Promise<AutonomousProjectResult | null> => {
    const call = tools[tool];
    if (!call) { say(`${label}: this editor has no ${tool} tool, so the step was left for you.`); return null; }
    const check = (await call({ check: true })) as { pending?: number; problem?: string; detail?: string } | undefined;
    if (!check?.problem && !(check?.pending && check.pending > 0)) { if (check?.detail) say(`${label}: ${check.detail}`); return null; }
    let gated = false;
    return settle(id, label, async () => {
      const probe = (await call({ check: true })) as { pending?: number; problem?: string } | undefined;
      if (probe?.problem) return probe.problem;
      if (!(probe?.pending && probe.pending > 0)) return null;
      if (!gated) { await gate(id, label, paid); gated = true; }
      say(label);
      // wait: true so the editor answers with the result, not with a background job (the long tools run as jobs by default).
      const result = (await call({ wait: true, __isCancelled: cancelled })) as { problem?: string; detail?: string } | undefined;
      await tools.project_save?.({});
      if (result?.detail) say(`${label}: ${result.detail}`);
      return result?.problem || null;
    });
  };

  try {
    const scriptFolder = deps.scriptFolderFor(projectPath);
    if (!scriptFolder) return { ok: false, error: 'No script folder is linked to this project. Choose one for it and retry.' };

    say('Opening the project');
    await tools.project_open({ folderPath: projectPath });
    await checkpoint();
    // The tool can answer ok while another project stays open (a held run resumed while a different project is loaded). Working on
    // it would film the wrong project and export its clips under this one's name (APP-1136), so stop here instead.
    const opened = getState().projectPath;
    if (opened && !samePath(opened, projectPath)) return { ok: false, error: `The editor could not switch to this project: ${opened} is still open. Open the project once, then press Resume.` };
    attached = Boolean(opened);

    if (getState().shotPrompts.length === 0) {
      await gate('script', 'Script: read the script folder', false);
      const stuck = await settle('script', 'Script: read the script folder', async () => {
        say('Importing the script folder');
        await tools.project_import_package({ folderPath: scriptFolder, apply: true });
        await tools.project_save({});
        return getState().shotPrompts.length === 0 ? `Nothing was imported from ${scriptFolder}. It needs the numbered script files (4_Script.txt, 5_Shots.md …).` : null;
      });
      if (stuck) return stuck;
    }
    await checkpoint();

    // 1. Reference images for the cast, locations and props.
    if (references().some(needsPicture)) {
      await gate('concept', 'Concept: reference pictures', true);
      const stuck = await settle('concept', 'Concept: reference pictures', async () => {
        if (!references().some(needsPicture)) return null;
        say('Generating reference images');
        await tools.project_generate({ task: 'concepts', wait: true, __isCancelled: cancelled });
        await tools.project_save({});
        await checkpoint();
        const missing = references().filter(needsPicture);
        return missing.length ? `${missing.length} reference image${missing.length === 1 ? '' : 's'} could not be made (${missing.slice(0, 3).map((ref) => ref.name || ref.id).join(', ')}).` : null;
      });
      if (stuck) return stuck;
    }
    await checkpoint();

    // 2. Storyboard frames, a few shots at a time.
    if (shots().some((shot) => !hasFrame(shot))) {
      await gate('storyboard', 'Storyboard: frames', true);
      const stuck = await settle('storyboard', 'Storyboard: frames', async () => {
        // One step is one batch for the spending limit; a repeat after Resume starts a new one.
        let imagesSent = 0;
        const errors: string[] = [];
        for (const group of chunks(shots().filter((shot) => !hasFrame(shot)).map((shot) => shot.shot), size)) {
          await checkpoint();
          // Read again before every request: the person may have edited a shot since the list was made.
          const wanted = group.filter((number) => shots().some((shot) => shot.shot === number));
          if (!wanted.length) continue;
          say(`Storyboard frames: shots ${wanted[0]}–${wanted[wanted.length - 1]}`);
          const result = await tools.project_generate_shot_images({ shots: wanted, wait: true, __isCancelled: cancelled, __runItems: imagesSent });
          imagesSent = Number((result as { submitted?: number } | undefined)?.submitted) || imagesSent + wanted.length;
          errors.push(...failedShotMessages(result));
          await tools.project_save({});
          const fatal = errors.find(isFatalGenerationError);
          if (fatal) return fatal;
        }
        await checkpoint();
        const noFrame = shots().filter((shot) => !hasFrame(shot));
        return noFrame.length ? `${noFrame.length} shot${noFrame.length === 1 ? '' : 's'} have no storyboard frame. ${errors.slice(0, 2).join('; ')}`.trim() : null;
      });
      if (stuck) return stuck;
    }

    // 3. Videos.
    if (shots().some((shot) => !shot.videoUrl)) {
      await gate('filming', 'Filming: clips', true);
      const stuck = await settle('filming', 'Filming: clips', async () => {
          // One step is one batch for the spending limit; a repeat after Resume starts a new one.
        let videosSent = 0;
        const errors: string[] = [];
        for (const group of chunks(shots().filter((shot) => !shot.videoUrl).map((shot) => shot.shot), size)) {
          await checkpoint();
          // Read again before every request: the person may have edited a shot since the list was made.
          const wanted = group.filter((number) => shots().some((shot) => shot.shot === number));
          if (!wanted.length) continue;
          say(`Videos: shots ${wanted[0]}–${wanted[wanted.length - 1]}`);
          const result = await tools.project_generate_shot_videos({ shots: wanted, wait: true, __isCancelled: cancelled, __runItems: videosSent });
          videosSent = Number((result as { submitted?: number } | undefined)?.submitted) || videosSent + wanted.length;
          errors.push(...failedShotMessages(result));
          await tools.project_save({});
          const fatal = errors.find(isFatalGenerationError);
          if (fatal) return fatal;
        }
        await checkpoint();
        const noVideo = shots().filter((shot) => !shot.videoUrl);
        return noVideo.length ? `${noVideo.length} shot${noVideo.length === 1 ? '' : 's'} have no video. ${errors.slice(0, 2).join('; ')}`.trim() : null;
      });
      if (stuck) return stuck;
    }

    // Voice, music and the export read the whole film, so they wait while anything is held.
    if (holding()) return failure(HELD_MESSAGE);

    // 4. Voice, soundtrack and the rough cut. Each asks the editor what is still to do; a step with a problem waits for the person.
    for (const [id, label, tool, paid] of [
      ['voice', 'Voice: record the narration', 'project_record_narration', true],
      ['music', 'Music: build the soundtrack from cues', 'project_build_soundtrack', true],
      ['export', 'Export: assemble the rough cut on the Timeline', 'project_assemble_rough_cut', false],
      ['render', 'Export: render the final video', 'project_render_final_video', false],
    ] as const) {
      await checkpoint();
      const stuck = await toolStep(id, label, tool, paid);
      if (stuck) return stuck;
    }

    // 5. Save the results next to the script. Only reached when no step above is left with a problem.
    await gate('output', 'Save the output', false);
    say('Saving the output');
    const state = getState();
    await deps.exportOutput({ projectPath, scriptFolder, shots: state.shotPrompts, references: state.references, log });
    return true;
  } catch (error) {
    return failure(errorText(error));
  }
};
