/** What agents can read and do on the Auteur Script Studio page. An agent can propose words; the script itself changes only through a card. */
import { useLivePage } from '../../mcp/livePage';
import { activeBranchId, listBranches } from '../branches.ts';
import { openCards, sideBySide } from '../changeCards.ts';
import { compareRuns, runScore } from '../evalGrid.ts';
import type { AuteurStudio } from './useAuteurStudio';

export const useAuteurAgent = (studio: AuteurStudio, options: { evalModel: string; setEvalModel: (id: string) => void; models: string[] }): void => {
  const recipeOf = (id: unknown) => {
    const recipe = (studio.latest.current.recipes ?? []).find((entry) => entry.id === id || entry.name === id);
    if (!recipe) throw new Error('This recipe does not exist. See info.recipes.');
    return recipe;
  };
  useLivePage('auteurScript', {
    settings: { evalModel: { value: options.evalModel, set: (value: unknown) => options.setEvalModel(String(value)), type: 'string', options: options.models } },
    info: () => {
      const state = studio.latest.current;
      return {
        scriptText: state.scriptText,
        beats: studio.parsed.executionStates.map((entry) => ({ beat: entry.index, words: entry.firstLine.rawLine, steps: entry.subStates.map((step) => step.rawLine) })),
        parseErrors: studio.parsed.errors,
        openCards: openCards(state.proposal).map(({ id, line, before, after }) => ({ id, line, before, after })),
        questions: studio.questions?.list ?? [],
        recipes: (state.recipes ?? []).map(({ id, name, modelId }) => ({ id, name, rewriteFor: modelId || null })),
        branches: listBranches(state).map(({ id, name }) => ({ id, name, open: id === activeBranchId(state) })),
        clip: studio.video ? { name: studio.video.name, durationSec: studio.video.durationSec } : null,
        checks: (state.evalRuns ?? []).map((run) => ({ id: run.id, clip: run.clipName, createdAt: run.createdAt, donePercent: runScore(run) })),
        latestCheck: state.evalRuns?.[0] ?? null,
        busy: studio.busy || null,
      };
    },
    actions: {
      askChanges: (args) => studio.askChanges(String(args.instruction ?? ''), Array.isArray(args.answers) ? (args.answers as unknown[]).map((answer, i) => ({ question: studio.questions?.list[i] ?? `Question ${i + 1}`, answer: String(answer) })) : []),
      proposeText: (args) => studio.proposeText(String(args.scriptText ?? ''), String(args.summary ?? '')),
      acceptCard: (args) => { studio.decide(String(args.cardId ?? ''), true); return { accepted: args.cardId }; },
      refuseCard: (args) => { studio.decide(String(args.cardId ?? ''), false); return { refused: args.cardId }; },
      runRecipe: (args) => studio.doExport(recipeOf(args.recipe)),
      rewriteExport: (args) => studio.doRewrite(recipeOf(args.recipe)),
      loadClip: (args) => { studio.loadVideoUrl(String(args.url ?? '')); return { loaded: true }; },
      checkClip: (args) => studio.checkClip(options.evalModel, Array.isArray(args.beats) ? (args.beats as unknown[]).map(Number) : undefined),
      compareChecks: (args) => {
        const runs = studio.latest.current.evalRuns ?? [];
        const before = runs.find((run) => run.id === args.beforeId);
        const after = runs.find((run) => run.id === args.afterId);
        if (!before || !after) throw new Error('Give two ids from info.checks.');
        return compareRuns(before, after);
      },
      newBranch: (args) => { studio.newBranch(String(args.name ?? '')); return { made: args.name }; },
      openBranch: (args) => { studio.openBranch(String(args.branchId ?? '')); return { open: args.branchId }; },
      compareBranch: (args) => {
        const other = listBranches(studio.latest.current).find((branch) => branch.id === args.branchId);
        if (!other) throw new Error('This branch does not exist. See info.branches.');
        return { differences: sideBySide(studio.latest.current.scriptText, other.scriptText).filter((row) => !row.same) };
      },
      cardsFromBranch: (args) => studio.cardsFromBranch(String(args.branchId ?? '')),
    },
  });
};
