/**
 * Edits made in the Live view, done on the script text itself.
 *
 * The text stays the only copy of the script. Every edit here takes the text, changes the lines it is about and gives the
 * new text back; all other lines, their line ends, blank lines and lines the grammar does not know stay as they were.
 * So Live and Source can never show two different scripts.
 *
 * An edit that would change the shape of the script by accident (a step that reads as a section name, a cut in the middle of
 * a spoken line) is refused with a reason. Lines are counted from 1, the same way as in the parser.
 */
import { isBlockLine, parseAuteurScript } from './grammarParser.ts';
import type { MacroState } from './types.ts';

/** One shape, because the project builds without strictNullChecks. With `error` the text is the old text. */
export type EditResult = { text: string; error?: string; focusLine?: number };

export type TextLine = { text: string; eol: string };

export const splitLines = (text: string): TextLine[] => {
  const out: TextLine[] = [];
  const re = /\r\n|\r|\n/g;
  let from = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    out.push({ text: text.slice(from, m.index), eol: m[0] });
    from = m.index + m[0].length;
  }
  out.push({ text: text.slice(from), eol: '' });
  return out;
};

export const joinLines = (lines: TextLine[]): string => lines.map((line) => line.text + line.eol).join('');

const eolOf = (lines: TextLine[]): string => lines.find((line) => line.eol)?.eol ?? '\n';
const oneLine = (words: string): string => words.replace(/\s*(?:\r\n|\r|\n)\s*/g, ' ').trim();
const LABEL = /^S\d+(?=$|[\s.:])/i;
const MARKER = /^(\s*(?:->[ \t]*)?)([\s\S]*?)(\s*)$/;

type Step = { state: MacroState; stateAt: number; sub: number };
const findStep = (states: MacroState[], line: number): Step | null => {
  for (let i = 0; i < states.length; i += 1) {
    if (states[i].firstLine.lineNumber === line) return { state: states[i], stateAt: i, sub: -1 };
    const sub = states[i].subStates.findIndex((entry) => entry.lineNumber === line);
    if (sub >= 0) return { state: states[i], stateAt: i, sub };
  }
  return null;
};

const statesOf = (text: string): MacroState[] => parseAuteurScript(text).executionStates;
const lastLineOf = (state: MacroState): number => state.subStates[state.subStates.length - 1]?.lineNumber ?? state.firstLine.lineNumber;
const refuse = (text: string, error: string): EditResult => ({ text, error });
const GONE = 'This step is no longer in the script.';

/** Why these words cannot be a beat or a step, or '' when they can. */
const wordsProblem = (words: string, beat: boolean): string => {
  if (isBlockLine(words)) return `"${words}" alone on a line starts a new section. Add a word to it.`;
  if (beat && words.startsWith('->')) return 'A beat cannot start with ->. That is a step inside a beat.';
  return '';
};

/** "S1, S2, S3 ..." stay in order after a move. Only when the labels were in order before: a writer's own numbers are not touched. */
const labelsInOrder = (states: MacroState[]): boolean => states.length > 0 && states.every((state) => {
  const label = LABEL.exec(state.firstLine.rawLine);
  return Boolean(label) && Number(label![0].slice(1)) === state.index;
});
const renumber = (text: string): string => {
  const lines = splitLines(text);
  for (const state of statesOf(text)) {
    const line = lines[state.firstLine.lineNumber - 1];
    line.text = line.text.replace(/^(\s*)(S)\d+(?=$|[\s.:])/i, (_all, space: string, s: string) => `${space}${s}${state.index}`);
  }
  return joinLines(lines);
};
const keepLabels = (before: string, after: string): string => (labelsInOrder(statesOf(before)) ? renumber(after) : after);

/** New words for one beat or step. Indentation and the "->" stay. */
export const setStepText = (text: string, line: number, words: string): EditResult => {
  const step = findStep(statesOf(text), line);
  if (!step) return refuse(text, GONE);
  const next = oneLine(words);
  if (!next && step.sub < 0) return refuse(text, 'A beat needs words. Use Delete to take it out.');
  const problem = wordsProblem(next, step.sub < 0);
  if (problem) return refuse(text, problem);
  const lines = splitLines(text);
  const [, head, , tail] = MARKER.exec(lines[line - 1].text)!;
  lines[line - 1].text = head + (step.sub >= 0 && next && !/\s$/.test(head) ? ' ' : '') + next + tail;
  return { text: joinLines(lines), focusLine: line };
};

/** Cuts a beat or step in two at `offset` (counted in its words). 'step' makes the second half a "->" step, 'beat' a new beat. */
export const splitStep = (text: string, line: number, offset: number, as: 'step' | 'beat' = 'step'): EditResult => {
  const step = findStep(statesOf(text), line);
  if (!step) return refuse(text, GONE);
  const source = step.sub < 0 ? step.state.firstLine : step.state.subStates[step.sub];
  const words = source.rawLine;
  const at = Math.max(0, Math.min(words.length, offset));
  for (const tag of source.tags) {
    const from = words.indexOf(tag.raw);
    if (from >= 0 && at > from && at < from + tag.raw.length) return refuse(text, `Do not cut inside ${tag.raw}. Put the cursor before or after it.`);
  }
  const first = words.slice(0, at).trim();
  let second = words.slice(at).trim();
  if (step.sub < 0 && !first.replace(LABEL, '').trim()) return refuse(text, 'The first half is empty. Put the cursor after some words.');
  const labelled = Boolean(LABEL.exec(step.state.firstLine.rawLine));
  if (as === 'beat') {
    if (labelled) second = `S${step.state.index + 1}${second ? ` ${second}` : ''}`;
    if (!second) return refuse(text, 'The second half is empty. Put the cursor before some words.');
  }
  const problem = wordsProblem(first, step.sub < 0) || wordsProblem(second, as === 'beat');
  if (problem) return refuse(text, problem);

  const lines = splitLines(text);
  const eol = eolOf(lines);
  const old = lines[line - 1];
  const [, head] = MARKER.exec(old.text)!;
  const indent = /^\s*/.exec(old.text)![0];
  const lastEol = old.eol;
  old.text = (head + first).trimEnd();
  old.eol = eol;
  const added: TextLine[] = as === 'beat' ? [{ text: '', eol }, { text: indent + second, eol: lastEol }] : [{ text: `${step.sub < 0 ? indent : /^\s*/.exec(head)![0]}->${second ? ` ${second}` : ''}`, eol: lastEol }];
  lines.splice(line, 0, ...added);
  const joined = joinLines(lines);
  return { text: as === 'beat' ? keepLabels(text, joined) : joined, focusLine: line + added.length };
};

/** Puts a step, or a whole beat, behind the words before it. */
export const mergeWithPrevious = (text: string, line: number): EditResult => {
  const states = statesOf(text);
  const step = findStep(states, line);
  if (!step) return refuse(text, GONE);
  if (step.sub < 0 && step.stateAt === 0) return refuse(text, 'This is the first beat. There is nothing before it.');
  const target = step.sub > 0 ? step.state.subStates[step.sub - 1].lineNumber
    : step.sub === 0 ? step.state.firstLine.lineNumber : lastLineOf(states[step.stateAt - 1]);
  const lines = splitLines(text);
  if (step.sub < 0 && lines.slice(target, line - 1).some((entry) => entry.text.trim())) return refuse(text, 'Another section stands between these two beats.');
  const moved = (step.sub < 0 ? step.state.firstLine.rawLine.replace(LABEL, '').replace(/^[.:]/, '') : step.state.subStates[step.sub].rawLine).trim();
  lines[target - 1].text = `${lines[target - 1].text.trimEnd()}${moved ? ` ${moved}` : ''}`;
  lines[target - 1].eol = lines[line - 1].eol;
  lines.splice(target, line - target);
  return { text: keepLabels(text, joinLines(lines)), focusLine: target };
};

const dropLines = (lines: TextLine[], from: number, count: number): TextLine[] => {
  const next = lines.slice();
  next.splice(from, count);
  // The text ended without a line end: it still does.
  if (from === next.length && next.length) next[next.length - 1] = { ...next[next.length - 1], eol: '' };
  return next;
};

/** Takes out one step, or a beat with all its steps. */
export const deleteStep = (text: string, line: number): EditResult => {
  const step = findStep(statesOf(text), line);
  if (!step) return refuse(text, GONE);
  const lines = splitLines(text);
  if (step.sub >= 0) return { text: joinLines(dropLines(lines, line - 1, 1)) };
  const last = lastLineOf(step.state);
  let count = last - line + 1;
  while (line - 1 + count < lines.length - 1 && !lines[line - 1 + count].text.trim()) count += 1;
  return { text: keepLabels(text, joinLines(dropLines(lines, line - 1, count))) };
};

/** Moves a beat with its steps to another place. Both numbers count beats from 1. Blank lines and sections between beats stay where they are. */
export const moveBeat = (text: string, from: number, to: number): EditResult => {
  const states = statesOf(text);
  if (!states[from - 1] || !states[to - 1]) return refuse(text, GONE);
  if (from === to) return { text };
  const lines = splitLines(text);
  const spans = states.map((state) => ({ start: state.firstLine.lineNumber - 1, end: lastLineOf(state) }));
  const order = states.map((_state, i) => i);
  order.splice(to - 1, 0, order.splice(from - 1, 1)[0]);
  const out: TextLine[] = lines.slice(0, spans[0].start);
  let focusLine = 1;
  spans.forEach((slot, i) => {
    const chunk = lines.slice(spans[order[i]].start, spans[order[i]].end).map((entry) => ({ ...entry }));
    // The line end after a beat belongs to the place, so a text without a last line end keeps none.
    chunk[chunk.length - 1].eol = lines[slot.end - 1].eol;
    if (i === to - 1) focusLine = out.length + 1;
    out.push(...chunk, ...lines.slice(slot.end, spans[i + 1]?.start ?? lines.length));
  });
  return { text: keepLabels(text, joinLines(out)), focusLine };
};

/** Moves a step to place `position` (from 1) of beat `beat` (from 1). */
export const moveStep = (text: string, line: number, beat: number, position: number): EditResult => {
  const states = statesOf(text);
  const step = findStep(states, line);
  const target = states[beat - 1];
  if (!step || step.sub < 0 || !target) return refuse(text, GONE);
  const others = target.subStates.filter((entry) => entry.lineNumber !== line);
  const place = Math.max(1, Math.min(others.length + 1, position));
  const after = place === 1 ? target.firstLine.lineNumber : others[place - 2].lineNumber;
  const lines = splitLines(text);
  const eol = eolOf(lines);
  const moved: TextLine = { text: lines[line - 1].text, eol };
  const rest = dropLines(lines, line - 1, 1);
  const at = after > line ? after - 1 : after;
  if (at === rest.length) { rest[at - 1] = { ...rest[at - 1], eol }; moved.eol = ''; }
  rest.splice(at, 0, moved);
  return { text: joinLines(rest), focusLine: at + 1 };
};

/** A new beat after beat number `after` (0 = first). A script without [EXECUTION] gets one. */
export const addBeat = (text: string, after: number, words = 'New beat'): EditResult => {
  const states = statesOf(text);
  const plain = oneLine(words) || 'New beat';
  const problem = wordsProblem(plain, true);
  if (problem) return refuse(text, problem);
  const lines = splitLines(text);
  const eol = eolOf(lines);
  if (!states.length) {
    const header = lines.findIndex((entry) => /^\[EXECUTION\]$/i.test(entry.text.trim()));
    if (header >= 0) {
      lines[header].eol = eol;
      lines.splice(header + 1, 0, { text: `S1 ${plain}`, eol: header === lines.length - 1 ? '' : eol });
      return { text: joinLines(lines), focusLine: header + 2 };
    }
    const base = text && !/[\r\n]$/.test(text) ? `${text}${eol}` : text;
    const made = `${base}${base.trim() ? eol : ''}[EXECUTION]${eol}S1 ${plain}${eol}`;
    return { text: made, focusLine: splitLines(made).length - 1 };
  }
  const labelled = Boolean(LABEL.exec(states[0].firstLine.rawLine));
  const line = (labelled ? `S${after + 1} ` : '') + plain;
  if (after <= 0) {
    const at = states[0].firstLine.lineNumber - 1;
    lines.splice(at, 0, { text: line, eol }, { text: '', eol });
    return { text: keepLabels(text, joinLines(lines)), focusLine: at + 1 };
  }
  const at = lastLineOf(states[Math.min(after, states.length) - 1]);
  const lastEol = lines[at - 1].eol;
  lines[at - 1].eol = eol;
  lines.splice(at, 0, { text: '', eol }, { text: line, eol: lastEol });
  return { text: keepLabels(text, joinLines(lines)), focusLine: at + 2 };
};

/** Line number of every section header, in the order of `parseAuteurScript(text).blocks`. */
const headerLines = (lines: TextLine[]): number[] => lines.flatMap((entry, i) => (isBlockLine(entry.text) ? [i + 1] : []));

/** New words for a section that is not [EXECUTION]. `block` counts the sections of the script from 0. */
export const setBlockBody = (text: string, block: number, body: string): EditResult => {
  const lines = splitLines(text);
  const headers = headerLines(lines);
  if (headers[block] === undefined) return refuse(text, 'This section is no longer in the script.');
  const words = splitLines(body.trim()).map((entry) => entry.text);
  const section = words.find((entry) => isBlockLine(entry));
  if (section) return refuse(text, `"${section.trim()}" alone on a line starts a new section. Use "Add section" for that.`);
  const eol = eolOf(lines);
  const start = headers[block];
  const end = (headers[block + 1] ?? lines.length + 1) - 1;
  let from = start;
  while (from < end && !lines[from].text.trim()) from += 1;
  let to = end;
  while (to > from && !lines[to - 1].text.trim()) to -= 1;
  if (from === end) { from = start; to = start; }
  const nothing = words.length === 1 && !words[0];
  const after = lines.slice(to);
  const before = lines.slice(0, from);
  if (nothing) return { text: joinLines([...before, ...after]) };
  const lastEol = to > from ? lines[to - 1].eol : before[before.length - 1].eol || '';
  before[before.length - 1] = { ...before[before.length - 1], eol: before[before.length - 1].eol || eol };
  return { text: joinLines([...before, ...words.map((entry, i) => ({ text: entry, eol: i === words.length - 1 ? lastEol : eol })), ...after]), focusLine: from + 1 };
};

/** A new section with this name, placed before [EXECUTION] when there is one. */
export const addBlock = (text: string, name: string): EditResult => {
  const header = `[${name.trim().replace(/^\[|\]$/g, '').replace(/\s+/g, ' ').toUpperCase()}]`;
  if (!isBlockLine(header)) return refuse(text, 'A section name has only the letters A to Z and spaces.');
  const lines = splitLines(text);
  if (header !== '[PROP]' && lines.some((entry) => entry.text.trim().toUpperCase() === header)) return refuse(text, `The script already has ${header}.`);
  const eol = eolOf(lines);
  const at = lines.findIndex((entry) => /^\[EXECUTION\]$/i.test(entry.text.trim()));
  if (at >= 0) {
    lines.splice(at, 0, { text: header, eol }, { text: '', eol }, { text: '', eol });
    return { text: joinLines(lines), focusLine: at + 1 };
  }
  const base = text && !/[\r\n]$/.test(text) ? `${text}${eol}` : text;
  return { text: `${base}${base.trim() ? eol : ''}${header}${eol}`, focusLine: splitLines(base).length };
};
