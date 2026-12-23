/**
 * Change cards: the difference between the script and a proposed script, cut into pieces that are accepted or refused one by one.
 *
 * A proposal never touches the script. Only `acceptCard` gives back a new text, for the one card it is called with. If the
 * writer changed that part of the script in the meantime, the card is not applied and says so.
 */
import { joinLines, splitLines, type TextLine } from './liveEdit.ts';

export type CardStatus = 'open' | 'accepted' | 'refused';

export interface ChangeCard {
  id: string;
  /** Line (from 1) in the script the proposal was made for, where `before` starts. For an insertion: the line it is put before. */
  line: number;
  before: string[];
  after: string[];
  /** The unchanged line just before and just after; absent at the start or the end of the script. */
  prev?: string;
  next?: string;
  status: CardStatus;
}

export interface ChangeProposal {
  id: string;
  /** Who made it, for the heading: "AI", "Agent" or the name of a branch. */
  source: string;
  summary: string;
  createdAt: string;
  cards: ChangeCard[];
}

export type DiffRow = { kind: 'same' | 'removed' | 'added'; text: string; oldLine?: number; newLine?: number };

/** Longest common subsequence over lines, after taking off the equal start and end. */
export const diffLines = (oldText: string, newText: string): DiffRow[] => {
  const a = splitLines(oldText).map((line) => line.text);
  const b = splitLines(newText).map((line) => line.text);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  const rows: DiffRow[] = a.slice(0, head).map((text, i) => ({ kind: 'same', text, oldLine: i + 1, newLine: i + 1 }));
  const width = midB.length + 1;
  // Two very different long texts would need a very large table: they become one block of removed and added lines.
  const table = midA.length * midB.length <= 4_000_000 ? new Uint32Array((midA.length + 1) * width) : null;
  if (table) for (let i = midA.length - 1; i >= 0; i -= 1) for (let j = midB.length - 1; j >= 0; j -= 1) {
    table[i * width + j] = midA[i] === midB[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  let i = 0;
  let j = 0;
  while (i < midA.length || j < midB.length) {
    if (table && i < midA.length && j < midB.length && midA[i] === midB[j]) { rows.push({ kind: 'same', text: midA[i], oldLine: head + i + 1, newLine: head + j + 1 }); i += 1; j += 1; }
    else if (i < midA.length && (j >= midB.length || !table || table[(i + 1) * width + j] >= table[i * width + j + 1])) { rows.push({ kind: 'removed', text: midA[i], oldLine: head + i + 1 }); i += 1; }
    else { rows.push({ kind: 'added', text: midB[j], newLine: head + j + 1 }); j += 1; }
  }
  for (let k = 0; k < tail; k += 1) rows.push({ kind: 'same', text: a[a.length - tail + k], oldLine: a.length - tail + k + 1, newLine: b.length - tail + k + 1 });
  return rows;
};

const nextId = (what: string): string => `${what}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const makeProposal = (scriptText: string, proposedText: string, source: string, summary: string): ChangeProposal => {
  const id = nextId('proposal');
  const cards: ChangeCard[] = [];
  const rows = diffLines(scriptText, proposedText);
  let oldLine = 1;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].kind === 'same') { oldLine += 1; continue; }
    const card: ChangeCard = { id: `${id}-${cards.length + 1}`, line: oldLine, before: [], after: [], status: 'open' };
    if (i > 0) card.prev = rows[i - 1].text;
    while (i < rows.length && rows[i].kind !== 'same') {
      (rows[i].kind === 'removed' ? card.before : card.after).push(rows[i].text);
      if (rows[i].kind === 'removed') oldLine += 1;
      i += 1;
    }
    if (i < rows.length) card.next = rows[i].text;
    i -= 1;
    cards.push(card);
  }
  return { id, source, summary, createdAt: new Date().toISOString(), cards };
};

const matchesAt = (lines: TextLine[], card: ChangeCard, at: number): boolean => {
  if (at < 0 || at + card.before.length > lines.length) return false;
  if (card.before.some((text, i) => lines[at + i].text !== text)) return false;
  const prev = at === 0 ? undefined : lines[at - 1].text;
  const next = lines[at + card.before.length]?.text;
  // Words to replace find their own place. An insertion has none, so one neighbour with words, or both neighbours, must be there.
  if (card.before.some((text) => text.trim())) return true;
  const prevOk = prev === card.prev;
  const nextOk = next === card.next;
  return (prevOk && nextOk) || (prevOk && Boolean(card.prev?.trim())) || (nextOk && Boolean(card.next?.trim()));
};

const CHANGED = 'This part of the script was changed after the proposal was made, so the card no longer fits. Refuse it, or ask again.';

/** Accepts one card: the new script text and the proposal with that card marked. With `error` nothing changed. */
export const acceptCard = (scriptText: string, proposal: ChangeProposal, cardId: string): { text: string; proposal: ChangeProposal; error?: string } => {
  const card = proposal.cards.find((entry) => entry.id === cardId);
  if (!card || card.status !== 'open') return { text: scriptText, proposal, error: 'This card is already decided.' };
  const moved = proposal.cards.reduce((sum, entry) => (entry.status === 'accepted' && entry.line < card.line ? sum + entry.after.length - entry.before.length : sum), 0);
  const lines = splitLines(scriptText);
  const want = card.line - 1 + moved;
  let at = -1;
  for (let step = 0; step <= lines.length && at < 0; step += 1) {
    if (matchesAt(lines, card, want - step)) at = want - step;
    else if (matchesAt(lines, card, want + step)) at = want + step;
  }
  if (at < 0) return { text: scriptText, proposal, error: CHANGED };
  const eol = lines.find((line) => line.eol)?.eol ?? '\n';
  lines.splice(at, card.before.length, ...card.after.map((text) => ({ text, eol })));
  lines.forEach((line, i) => { line.eol = i === lines.length - 1 ? '' : line.eol || eol; });
  return { text: joinLines(lines), proposal: withStatus(proposal, cardId, 'accepted') };
};

const withStatus = (proposal: ChangeProposal, cardId: string, status: CardStatus): ChangeProposal => ({
  ...proposal, cards: proposal.cards.map((card) => (card.id === cardId ? { ...card, status } : card)),
});

export const refuseCard = (proposal: ChangeProposal, cardId: string): ChangeProposal => {
  const card = proposal.cards.find((entry) => entry.id === cardId);
  return card?.status === 'open' ? withStatus(proposal, cardId, 'refused') : proposal;
};

export const openCards = (proposal: ChangeProposal | null | undefined): ChangeCard[] => (proposal?.cards ?? []).filter((card) => card.status === 'open');

/** The two texts side by side: a removed run and the added run after it share rows. */
export type SideRow = { left?: string; right?: string; leftLine?: number; rightLine?: number; same: boolean };
export const sideBySide = (leftText: string, rightText: string): SideRow[] => {
  const out: SideRow[] = [];
  const rows = diffLines(leftText, rightText);
  for (let i = 0; i < rows.length;) {
    if (rows[i].kind === 'same') { out.push({ left: rows[i].text, right: rows[i].text, leftLine: rows[i].oldLine, rightLine: rows[i].newLine, same: true }); i += 1; continue; }
    const gone: DiffRow[] = [];
    const come: DiffRow[] = [];
    while (i < rows.length && rows[i].kind !== 'same') { (rows[i].kind === 'removed' ? gone : come).push(rows[i]); i += 1; }
    for (let k = 0; k < Math.max(gone.length, come.length); k += 1) {
      out.push({ ...(gone[k] ? { left: gone[k].text, leftLine: gone[k].oldLine } : {}), ...(come[k] ? { right: come[k].text, rightLine: come[k].newLine } : {}), same: false });
    }
  }
  return out;
};
