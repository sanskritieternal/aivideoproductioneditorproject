/**
 * Eval grid: did the clip do what the script asks? One row for each track (action, camera, speech ...), one column for each beat.
 *
 * A video model watches the clip once and answers every cell. A cell it did not answer is "not checked", never "missing". Runs are kept, so two
 * clips of the same scene can be compared cell by cell. A person can correct a cell; that is remembered.
 */
import { actionWords, RECIPE_PARTS, type RecipePart } from './customRecipes.ts';
import type { AuteurParsedScript, EvalCell, EvalCellStatus, EvalRun } from './types.ts';

export const MAX_EVAL_CELLS = 80;
export const MAX_EVAL_RUNS = 20;
const MAX_WORDS = 400;
export const CELL_LABELS: Record<EvalCellStatus, string> = { done: 'Done', partly: 'Partly', missing: 'Missing', unchecked: 'Not checked' };

/** What the script asks, cell by cell, for the chosen beats (all beats when `beats` is left out). */
export const expectedCells = (parsed: AuteurParsedScript, beats?: number[]): EvalCell[] => parsed.executionStates
  .filter((state) => !beats || beats.includes(state.index))
  .flatMap((state) => {
    const lines = [state.firstLine, ...state.subStates];
    return RECIPE_PARTS.map(({ id: track }): EvalCell | null => {
      const found = track === 'action' ? lines.map(actionWords).filter(Boolean)
        : lines.flatMap((line) => line.tags.filter((tag) => tag.kind === track).map((tag) => (track === 'camera' ? `Camera ${tag.cameraSlot}` : track === 'dialogue' ? `${tag.speaker}${tag.tone ? ` (${tag.tone})` : ''}: ${tag.text}` : tag.text ?? '')));
      const wanted = found.join(' / ').slice(0, MAX_WORDS);
      return wanted ? { beat: state.index, track, wanted, status: 'unchecked' } : null;
    }).filter((cell): cell is EvalCell => cell !== null);
  });

export const EVAL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    cells: {
      type: 'array',
      items: {
        type: 'object',
        properties: { number: { type: 'integer' }, status: { type: 'string', enum: ['done', 'partly', 'missing'] }, atSec: { type: 'number' }, note: { type: 'string' } },
        required: ['number', 'status'],
      },
    },
    mainProblem: { type: 'string' },
  },
  required: ['cells'],
};

export const buildEvalPrompt = (cells: EvalCell[], durationSec: number): string => [
  'You check one video clip against its script. Watch the whole clip and listen to its sound.',
  `The clip is ${durationSec > 0 ? `${durationSec.toFixed(1)} seconds long` : 'of unknown length'}. Each numbered item is one thing the script asks for, in one beat.`,
  cells.map((cell, i) => `${i + 1}. [beat ${cell.beat}, ${RECIPE_PARTS.find((p) => p.id === cell.track)!.label}] ${cell.wanted}`).join('\n'),
  'For each number answer: status "done" when the clip clearly does it, "partly" when only a part of it or in another way, "missing" when it is not there. atSec = the second where it starts, left out when it is missing. note = one short sentence about what you saw or heard. A camera item is done when the picture changes to or keeps one clear camera position for that beat. Do not guess: when you cannot tell, leave the number out.',
  'mainProblem = the one thing to repair first, in one sentence. Leave it out when there is none.',
].join('\n\n');

export const makeEvalRun = async (
  input: { cells: EvalCell[]; durationSec: number; clipName: string; model: string; branchName?: string },
  ask: (prompt: string, schema: Record<string, unknown>) => Promise<unknown>,
): Promise<EvalRun> => {
  if (!input.cells.length) throw new Error('The chosen beats ask for nothing that can be checked.');
  if (input.cells.length > MAX_EVAL_CELLS) throw new Error(`One check takes at most ${MAX_EVAL_CELLS} items. Choose fewer beats.`);
  const data = await ask(buildEvalPrompt(input.cells, input.durationSec), EVAL_SCHEMA) as { cells?: unknown; mainProblem?: unknown } | null;
  const answers = new Map((Array.isArray(data?.cells) ? data.cells as Record<string, unknown>[] : []).filter((entry) => entry && typeof entry === 'object').map((entry) => [Number(entry.number), entry]));
  const cells = input.cells.map((cell, i): EvalCell => {
    const answer = answers.get(i + 1);
    if (!answer || !['done', 'partly', 'missing'].includes(String(answer.status))) return { ...cell, status: 'unchecked' };
    const at = typeof answer.atSec === 'number' ? answer.atSec : NaN;
    const note = typeof answer.note === 'string' ? answer.note.trim().slice(0, 300) : '';
    return {
      ...cell, status: answer.status as EvalCellStatus, ...(note ? { note } : {}),
      ...(answer.status !== 'missing' && Number.isFinite(at) && at >= 0 && (!(input.durationSec > 0) || at <= input.durationSec) ? { atSec: at } : {}),
    };
  });
  if (cells.every((cell) => cell.status === 'unchecked')) throw new Error('The model gave no usable answer about this clip.');
  const mainProblem = typeof data?.mainProblem === 'string' ? data.mainProblem.trim().slice(0, 300) : '';
  return {
    id: `eval-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString(), clipName: input.clipName, model: input.model,
    ...(input.branchName ? { branchName: input.branchName } : {}), cells, ...(mainProblem ? { mainProblem } : {}),
  };
};

/** Newest first; the oldest go when there are more than the limit. */
export const addRun = (runs: EvalRun[] | undefined, run: EvalRun): EvalRun[] => [run, ...(runs ?? [])].slice(0, MAX_EVAL_RUNS);

export const setCell = (runs: EvalRun[] | undefined, runId: string, beat: number, track: RecipePart, status: EvalCellStatus): EvalRun[] => (runs ?? []).map((run) => (run.id !== runId ? run : {
  ...run, cells: run.cells.map((cell) => (cell.beat === beat && cell.track === track ? { ...cell, status, byHand: true } : cell)),
}));

const VALUE: Record<EvalCellStatus, number> = { missing: 0, partly: 1, done: 2, unchecked: -1 };

/** Share of the checked cells that is done; a partly done cell counts half. Null when nothing was checked. */
export const runScore = (run: EvalRun): number | null => {
  const checked = run.cells.filter((cell) => cell.status !== 'unchecked');
  return checked.length ? Math.round((checked.reduce((sum, cell) => sum + VALUE[cell.status], 0) / (checked.length * 2)) * 100) : null;
};

export type CellChange = { beat: number; track: RecipePart; wanted: string; before: EvalCellStatus; after: EvalCellStatus; change: 'better' | 'worse' | 'same' | 'unknown' };

/** Cells that ask for the same thing in both runs. Cells whose script words changed are left out and counted in `different`. */
export const compareRuns = (before: EvalRun, after: EvalRun): { cells: CellChange[]; better: number; worse: number; different: number } => {
  const cells: CellChange[] = [];
  let different = 0;
  for (const now of after.cells) {
    const old = before.cells.find((cell) => cell.beat === now.beat && cell.track === now.track);
    if (!old || old.wanted !== now.wanted) { different += 1; continue; }
    const change = old.status === 'unchecked' || now.status === 'unchecked' ? 'unknown' : VALUE[now.status] > VALUE[old.status] ? 'better' : VALUE[now.status] < VALUE[old.status] ? 'worse' : 'same';
    cells.push({ beat: now.beat, track: now.track, wanted: now.wanted, before: old.status, after: now.status, change });
  }
  different += before.cells.filter((old) => !after.cells.some((cell) => cell.beat === old.beat && cell.track === old.track)).length;
  return { cells, better: cells.filter((c) => c.change === 'better').length, worse: cells.filter((c) => c.change === 'worse').length, different };
};
