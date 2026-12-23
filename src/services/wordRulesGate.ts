// The one place a prompt is changed before it goes to a model (plan 105). It asks the person first; without a window it stops.

import { applyWordRules, sendsRules, type WordMatch, type WordRow } from './wordRules.ts';
import { readFilmWordMode, wordListFor } from './wordRulesStore.ts';
import { ShotStoppedError } from './shotRunControl.ts';

export type ReviewEntry = { key: string; label: string; original: string; changed: string; matches: WordMatch[] };
export type ReviewAnswer = { decision: 'changed' | 'original'; text: string };
export type ReviewRequest =
  | { kind: 'one'; entry: ReviewEntry; model: string; answer: (value: ReviewAnswer | null) => void }
  | { kind: 'batch'; entries: ReviewEntry[]; total: number; answer: (value: string[] | null) => void };

type Approval = { decision: 'changed' | 'original'; words: Set<string>; from?: string; text?: string };
const approvals = new Map<string, Approval>();
const changedKeys = new Set<string>();

let present: ((request: ReviewRequest) => void) | null = null;
/** The review window registers itself here. */
export const registerReviewWindow = (show: (request: ReviewRequest) => void): (() => void) => {
  present = show;
  return () => { if (present === show) present = null; };
};

// One window at a time: several shots can be made at once.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
};

const covered = (approval: Approval | undefined, matches: WordMatch[]) => Boolean(approval) && matches.every((match) => approval!.words.has(match.find.toLowerCase()));
const wordsOf = (matches: WordMatch[]) => new Set(matches.map((match) => match.find.toLowerCase()));

/** Forget what was approved for a shot, so a new press of Generate asks again. */
export const forgetApproval = (key: string): void => { approvals.delete(key); changedKeys.delete(key); };
/** True when the last prompt sent under this key was changed by a word list. */
export const wasChangedByWordRules = (key: string): boolean => changedKeys.has(key);

export type GateOptions = {
  modelId: string | null | undefined;
  /** What the approval belongs to, such as "video:4". */
  key: string;
  label: string;
  /** An agent or a queue: no window can be opened, so a listed word stops the job. */
  unattended?: boolean;
  /** Lists to use instead of the stored one (tests). */
  rows?: WordRow[];
  mode?: ReturnType<typeof readFilmWordMode>;
};

/** The prompt to send. Throws ShotStoppedError when the person cancels. */
export const gatePrompt = async (prompt: string, options: GateOptions): Promise<string> => {
  if (!sendsRules(options.mode ?? readFilmWordMode())) return prompt;
  const result = applyWordRules(prompt, options.rows ?? wordListFor(options.modelId).rows);
  if (!result.matches.length) { changedKeys.delete(options.key); return prompt; }
  const send = (approval: Approval) => {
    const text = approval.decision === 'original' ? prompt : approval.from === prompt && approval.text ? approval.text : result.text;
    if (text === prompt) changedKeys.delete(options.key); else changedKeys.add(options.key);
    return text;
  };
  if (covered(approvals.get(options.key), result.matches)) return send(approvals.get(options.key)!);
  const found = result.matches.map((match) => `"${match.find}"`).join(', ');
  if (options.unattended || !present) throw new Error(`Word rules: ${options.label} has listed words (${found}) and no window can ask you. Change the words, or generate it from the page and approve the change.`);
  return inTurn(async () => {
    if (covered(approvals.get(options.key), result.matches)) return send(approvals.get(options.key)!);
    const answer = await new Promise<ReviewAnswer | null>((resolve) => present!({ kind: 'one', model: options.modelId || '', answer: resolve, entry: { key: options.key, label: options.label, original: prompt, changed: result.text, matches: result.matches } }));
    if (!answer) throw new ShotStoppedError();
    const approval: Approval = { decision: answer.decision, words: wordsOf(result.matches), from: prompt, text: answer.text };
    approvals.set(options.key, approval);
    return send(approval);
  });
};

/** One window for a whole batch. Returns false when the person cancels it. */
export const reviewBatch = async (items: Array<{ key: string; label: string; prompt: string; modelId: string | null | undefined }>): Promise<boolean> => {
  items.forEach((item) => forgetApproval(item.key));
  if (!sendsRules(readFilmWordMode()) || !present) return true;
  const entries: ReviewEntry[] = items.flatMap((item) => {
    const result = applyWordRules(item.prompt, wordListFor(item.modelId).rows);
    return result.matches.length ? [{ key: item.key, label: item.label, original: item.prompt, changed: result.text, matches: result.matches }] : [];
  });
  if (!entries.length) return true;
  const ticked = await inTurn(() => new Promise<string[] | null>((resolve) => present!({ kind: 'batch', entries, total: items.length, answer: resolve })));
  if (!ticked) return false;
  for (const entry of entries) approvals.set(entry.key, { decision: ticked.includes(entry.key) ? 'changed' : 'original', words: wordsOf(entry.matches) });
  return true;
};
