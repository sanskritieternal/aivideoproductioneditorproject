/**
 * All work of Auteur Script Studio in one place: edits with undo, change cards, recipes, clip checks and branches.
 * It lives at page level, so a paid answer that comes back after the user changed the tab is not lost. The buttons and the agent
 * tools call the same functions.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { askStructuredJson, askVideoJson } from '../../services/geminiService';
import { planAnalysisRoute, readAnalysisRouteState } from '../../services/analysisRouting.ts';
import { getResolvedPipelineTextSelection } from '../../services/pipelineTextService.ts';
import { checkSpend, recordSpend } from '../../services/spendGuard.ts';
import { proposeScriptDraft, proposeScriptPatch, type AnsweredQuestion } from '../aiCoWriter.ts';
import { activeBranchId, createBranch, listBranches, proposalFromBranch, switchBranch } from '../branches.ts';
import { acceptCard, makeProposal, openCards, refuseCard } from '../changeCards.ts';
import { rewritePieces, runRecipe, type CustomRecipe, type ExportPiece } from '../customRecipes.ts';
import { addRun, expectedCells, makeEvalRun } from '../evalGrid.ts';
import { parseAuteurScript } from '../grammarParser.ts';
import type { EditResult } from '../liveEdit.ts';
import type { AuteurScriptState, EvalRun } from '../types.ts';
import { takeAutoSnapshot, takeSnapshot } from '../versionHistory.ts';

export type StudioVideo = { url: string; name: string; own: boolean; durationSec: number };
export type ExportResult = { recipeId: string; pieces: ExportPiece[]; rewritten: boolean; missed: string[] };
const UNDO_STEPS = 200;

/** One question to the chosen text model. The spending limit counts only for the provider that bills by key. */
const askText = async (prompt: string, schema: Record<string, unknown>): Promise<string> => {
  if (getResolvedPipelineTextSelection().selection.providerId === 'gemini-api') {
    const gate = checkSpend({ provider: 'gemini' });
    if (!gate.ok) throw new Error(gate.reason);
    recordSpend({ provider: 'gemini' });
  }
  return askStructuredJson(prompt, schema);
};

export const useAuteurStudio = (state: AuteurScriptState, onChange: (next: AuteurScriptState) => void) => {
  const latest = useRef(state);
  latest.current = state;
  const commit = useCallback((next: AuteurScriptState) => { latest.current = next; onChange(next); }, [onChange]);

  const [busy, setBusy] = useState('');
  const busyRef = useRef('');
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [questions, setQuestions] = useState<{ instruction: string; list: string[] } | null>(null);
  const [exported, setExported] = useState<ExportResult | null>(null);
  const [video, setVideoState] = useState<StudioVideo | null>(null);
  const [focus, setFocus] = useState<{ line: number; end?: boolean } | null>(null);

  // ---- undo of edits in Live -------------------------------------------------------------------------------------------------
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const known = useRef(state.scriptText);
  useEffect(() => {
    // The text was changed by something else (Source, Library, a branch): the old steps do not fit it any more.
    if (state.scriptText !== known.current) { undoStack.current = []; redoStack.current = []; known.current = state.scriptText; }
  }, [state.scriptText]);

  const writeText = useCallback((text: string, base: AuteurScriptState = latest.current) => {
    undoStack.current = [...undoStack.current, latest.current.scriptText].slice(-UNDO_STEPS);
    redoStack.current = [];
    known.current = text;
    commit({ ...base, scriptText: text });
  }, [commit]);

  /** Runs an edit on the newest text. The reason of a refused edit is shown, and the text stays as it was. */
  const edit = useCallback((change: (text: string) => EditResult): boolean => {
    const out = change(latest.current.scriptText);
    if (out.error) { setMessage({ text: out.error, bad: true }); return false; }
    setMessage(null);
    if (out.text !== latest.current.scriptText) writeText(out.text, takeAutoSnapshot(latest.current));
    if (out.focusLine) setFocus({ line: out.focusLine });
    return true;
  }, [writeText]);

  const step = useCallback((from: React.MutableRefObject<string[]>, to: React.MutableRefObject<string[]>) => {
    const text = from.current[from.current.length - 1];
    if (text === undefined) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, latest.current.scriptText];
    known.current = text;
    commit({ ...latest.current, scriptText: text });
  }, [commit]);

  // ---- one long job at a time ------------------------------------------------------------------------------------------------
  const run = useCallback(async <T,>(name: string, work: () => Promise<T>): Promise<T> => {
    if (busyRef.current) throw new Error(`Please wait. "${busyRef.current}" is still running.`);
    busyRef.current = name;
    setBusy(name);
    setMessage(null);
    try { return await work(); } finally { busyRef.current = ''; setBusy(''); }
  }, []);

  /** For buttons: shows the error in place of throwing it. */
  const say = useCallback((work: () => unknown): void => {
    void (async () => { try { await work(); } catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), bad: true }); } })();
  }, []);

  const noOpenCards = () => {
    if (openCards(latest.current.proposal).length) throw new Error('Some change cards still wait. Accept or refuse them first.');
  };
  const putProposal = (scriptText: string, proposed: string, source: string, summary: string) => {
    const proposal = makeProposal(scriptText, proposed, source, summary);
    if (!proposal.cards.length) { setMessage({ text: 'The answer has no changes.' }); return 0; }
    commit({ ...latest.current, proposal });
    setMessage({ text: `${proposal.cards.length} change card${proposal.cards.length === 1 ? '' : 's'} to look at. The script is not changed yet.` });
    return proposal.cards.length;
  };

  const askChanges = (instruction: string, answers: AnsweredQuestion[] = []) => run('Ask for changes', async () => {
    noOpenCards();
    const text = latest.current.scriptText;
    const out = await proposeScriptPatch(text, instruction, askText, answers);
    if ('error' in out) throw new Error(out.error);
    if (out.questions?.length) { setQuestions({ instruction, list: out.questions }); setMessage({ text: 'The model has a question first. It is asked only once.' }); return { cards: 0, questions: out.questions }; }
    setQuestions(null);
    return { cards: putProposal(text, out.patchedText, 'AI', out.summary), questions: [] as string[] };
  });

  const askDraft = (brief: string) => run('Write a draft', async () => {
    noOpenCards();
    const text = latest.current.scriptText;
    const out = await proposeScriptDraft(brief, askText);
    if ('error' in out) throw new Error(out.error);
    return { cards: putProposal(text, out.scriptText, 'AI', 'A new script from your brief.') };
  });

  /** For agents: a full new text becomes cards, never the script. */
  const proposeText = (proposed: string, summary: string) => {
    noOpenCards();
    if (!proposed.trim()) throw new Error('The proposed script is empty.');
    return { cards: putProposal(latest.current.scriptText, proposed, 'Agent', summary || 'A change proposed by an agent.') };
  };

  const decide = (cardId: string, accept: boolean) => {
    const now = latest.current;
    if (!now.proposal) throw new Error('There are no change cards.');
    if (!now.proposal.cards.some((card) => card.id === cardId)) throw new Error('This change card does not exist.');
    if (!accept) { commit({ ...now, proposal: refuseCard(now.proposal, cardId) }); return; }
    const out = acceptCard(now.scriptText, now.proposal, cardId);
    if (out.error) throw new Error(out.error);
    // One safety copy for each proposal, before its first accepted card.
    const base = now.proposal.cards.some((card) => card.status === 'accepted') ? now : takeSnapshot(now, 'manual', `before changes from ${now.proposal.source}`);
    writeText(out.text, { ...base, proposal: out.proposal });
  };

  const closeProposal = () => { const { proposal: _done, ...rest } = latest.current; commit(rest); };

  /** Other questions to the text model, with the same guard and the same "one job at a time". */
  const askOther = <T,>(name: string, work: (ask: typeof askText) => Promise<T>) => run(name, () => work(askText));

  // ---- recipes ---------------------------------------------------------------------------------------------------------------
  const doExport = (recipe: CustomRecipe): ExportResult => {
    const out = { recipeId: recipe.id, pieces: runRecipe(parseAuteurScript(latest.current.scriptText), recipe), rewritten: false, missed: [] as string[] };
    if (!out.pieces.length) throw new Error('This recipe gives no text for this script.');
    setExported(out);
    return out;
  };
  const doRewrite = (recipe: CustomRecipe) => run('Rewrite', async () => {
    const out = await rewritePieces(doExport(recipe).pieces, recipe, askText);
    const made: ExportResult = { recipeId: recipe.id, ...out, rewritten: true };
    setExported(made);
    return made;
  });

  // ---- clip check ------------------------------------------------------------------------------------------------------------
  const videoRef = useRef<StudioVideo | null>(null);
  const setVideo = useCallback((next: StudioVideo | null) => {
    if (videoRef.current?.own && videoRef.current.url !== next?.url) URL.revokeObjectURL(videoRef.current.url);
    videoRef.current = next;
    setVideoState(next);
  }, []);
  useEffect(() => () => { if (videoRef.current?.own) URL.revokeObjectURL(videoRef.current.url); }, []);

  const loadVideoUrl = (address: string) => {
    let parsed: URL | null = null;
    try { parsed = new URL(address.trim()); } catch { /* said below */ }
    if (!parsed || !/^https?:$/.test(parsed.protocol)) throw new Error('Give a full address that starts with https:// or http://.');
    setVideo({ url: parsed.href, name: decodeURIComponent(parsed.pathname.split('/').pop() || 'video'), own: false, durationSec: 0 });
  };

  const checkClip = (model: string, beats?: number[]): Promise<EvalRun> => run('Check the clip', async () => {
    const clip = videoRef.current;
    if (!clip) throw new Error('Load a clip first.');
    const route = planAnalysisRoute('deep', readAnalysisRouteState(), model);
    if (!route.ready) throw new Error(route.reason);
    const now = latest.current;
    const branchName = now.branches?.length ? listBranches(now).find((branch) => branch.id === activeBranchId(now))?.name : undefined;
    const made = await makeEvalRun({ cells: expectedCells(parseAuteurScript(now.scriptText), beats), durationSec: clip.durationSec, clipName: clip.name, model, branchName }, async (prompt, schema) => {
      const gate = checkSpend({ provider: 'gemini' });
      if (!gate.ok) throw new Error(gate.reason);
      recordSpend({ provider: 'gemini' });
      return askVideoJson({ video: clip.url, prompt, schema, model, fps: clip.durationSec <= 60 ? 2 : 1, note: 'Auteur script and clip check' });
    });
    commit({ ...latest.current, evalRuns: addRun(latest.current.evalRuns, made) });
    setMessage({ text: 'Check finished. Click a cell to read the note or to correct it.' });
    return made;
  });

  // ---- branches --------------------------------------------------------------------------------------------------------------
  const notBusy = () => { if (busyRef.current) throw new Error(`Please wait. "${busyRef.current}" is still running.`); };
  const openBranch = (id: string) => { notBusy(); noOpenCards(); setQuestions(null); commit(switchBranch(latest.current, id)); };
  const newBranch = (name: string) => { notBusy(); noOpenCards(); commit(createBranch(latest.current, name)); };
  const cardsFromBranch = (id: string) => {
    notBusy(); noOpenCards();
    const proposal = proposalFromBranch(latest.current, id);
    if (!proposal.cards.length) throw new Error('The two branches are the same.');
    commit({ ...latest.current, proposal });
    return { cards: proposal.cards.length };
  };

  const parsed = useMemo(() => parseAuteurScript(state.scriptText), [state.scriptText]);
  return {
    state, latest, commit, parsed, busy, message, setMessage, say,
    edit, focus, clearFocus: () => setFocus(null),
    undo: () => step(undoStack, redoStack), redo: () => step(redoStack, undoStack),
    canUndo: undoStack.current.length > 0, canRedo: redoStack.current.length > 0,
    questions, setQuestions, askChanges, askDraft, proposeText, decide, closeProposal, askText: askOther,
    exported, setExported, doExport, doRewrite,
    video, setVideo, loadVideoUrl, checkClip,
    openBranch, newBranch, cardsFromBranch,
  };
};

export type AuteurStudio = ReturnType<typeof useAuteurStudio>;
