/**
 * Compare pace: numbers with timecodes from one or more videos, beside the user's own episode.
 * Only lengths and times are read from a reference; nothing of its story, names or words. Pure.
 */
import type { ShotPrompt } from '../types';
import { shotSeconds } from '../services/animatic.ts';
import { lineSeconds } from '../services/narrationFit.ts';
import { withByteOrderMark, toCsv } from './csv.ts';
import { formatTimecode } from './framePlanner.ts';
import { cutsToShots } from './shotTable.ts';

export const MAX_REFERENCES = 6;
export const PACE_SENSITIVITY = { low: 0.45, normal: 0.3, high: 0.18 } as const;
export type PaceSensitivity = keyof typeof PACE_SENSITIVITY;

/** What electron/pacing-measure.js gives back for one file. */
export type PaceRaw = { duration: number; cuts: number[]; hasSound: boolean; step: number; levels: number[]; talk: Array<{ start: number; end: number }> };
export type PaceSpan = { start: number; end: number };
export type HookWhy = 'you' | 'talk' | 'cut' | 'loud' | 'none';

export type Pace = {
  duration: number;
  shots: PaceSpan[];
  /** False when the video has no sound track: talking and quiet are then unknown, not zero. */
  hasSound: boolean;
  talk: PaceSpan[];
  averageShot: number;
  middleShot: number;
  longestShot: number;
  longestShotAt: number;
  cutsPerMinute: number;
  talkSeconds: number | null;
  talkShare: number | null;
  firstTalkAt: number | null;
  hookAt: number | null;
  hookWhy: HookWhy;
  lastShot: number;
  /** Seconds between the last word and the end. */
  afterLastTalk: number | null;
  /** Seconds of quiet at the very end. 0 means that the sound runs to the last moment. */
  quietAtEnd: number | null;
};

export const HOOK_TEXT: Record<HookWhy, string> = {
  you: 'set by you', talk: 'talking starts', cut: 'first cut', loud: 'the sound jumps', none: 'nothing changes in the opening',
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const middle = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return 0;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** The first quarter of a short clip, at most 15 seconds, at least 3. */
export const openingSeconds = (duration: number): number => Math.min(duration, Math.max(3, Math.min(15, duration / 4)));

const loudJump = (raw: PaceRaw, until: number): number | null => {
  if (!raw.hasSound || !(raw.step > 0)) return null;
  const back = Math.max(1, Math.round(1 / raw.step));
  for (let i = back; i < raw.levels.length && i * raw.step <= until; i += 1) {
    const before = raw.levels.slice(i - back, i).reduce((sum, v) => sum + v, 0) / back;
    if (raw.levels[i] > -35 && raw.levels[i] - Math.max(before, -70) >= 12) return i * raw.step;
  }
  return null;
};

/** The first moment in the opening at which something changes. The user can set another moment. */
const findHook = (raw: PaceRaw, shots: PaceSpan[]): { at: number | null; why: HookWhy } => {
  const until = openingSeconds(raw.duration);
  const found = ([
    ['talk', raw.talk[0]?.start], ['cut', shots[1]?.start], ['loud', loudJump(raw, until)],
  ] as Array<[HookWhy, number | null | undefined]>).filter((entry): entry is [HookWhy, number] => typeof entry[1] === 'number' && entry[1] <= until);
  if (!found.length) return { at: null, why: 'none' };
  const [why, at] = found.reduce((best, entry) => (entry[1] < best[1] ? entry : best));
  return { at: r1(at), why };
};

const quietTail = (raw: PaceRaw): number | null => {
  if (!raw.hasSound || !raw.levels.length) return null;
  const loud = Math.max(...raw.levels);
  const quiet = Math.max(-60, Math.min(-45, loud - 30));
  let i = raw.levels.length;
  while (i > 0 && raw.levels[i - 1] < quiet) i -= 1;
  return r1(Math.max(0, raw.duration - Math.min(raw.duration, i * raw.step)));
};

const summarize = (duration: number, shots: PaceSpan[], talk: PaceSpan[], hasSound: boolean, hook: { at: number | null; why: HookWhy }, quietAtEnd: number | null): Pace => {
  const lengths = shots.map((s) => s.end - s.start);
  const longest = lengths.length ? Math.max(...lengths) : 0;
  const talkSeconds = talk.reduce((sum, s) => sum + (s.end - s.start), 0);
  return {
    duration: r1(duration), shots, hasSound, talk,
    averageShot: lengths.length ? r1(duration / lengths.length) : 0,
    middleShot: r1(middle(lengths)),
    longestShot: r1(longest),
    longestShotAt: r1(shots[lengths.indexOf(longest)]?.start ?? 0),
    cutsPerMinute: duration > 0 ? r1(((shots.length - 1) * 60) / duration) : 0,
    talkSeconds: hasSound ? r1(talkSeconds) : null,
    talkShare: hasSound && duration > 0 ? Math.round((talkSeconds / duration) * 100) : null,
    firstTalkAt: talk.length ? r1(talk[0].start) : null,
    hookAt: hook.at, hookWhy: hook.why,
    lastShot: r1(lengths[lengths.length - 1] ?? 0),
    afterLastTalk: talk.length ? r1(Math.max(0, duration - talk[talk.length - 1].end)) : null,
    quietAtEnd,
  };
};

export const readPace = (raw: PaceRaw, hookSec?: number | null): Pace => {
  const shots = cutsToShots(raw.cuts, raw.duration, 0.3, 100000).shots.map(({ start, end }) => ({ start, end }));
  const talk = raw.talk.filter((s) => s.end > s.start && s.start < raw.duration).map((s) => ({ start: s.start, end: Math.min(s.end, raw.duration) }));
  const own = typeof hookSec === 'number' && Number.isFinite(hookSec) && hookSec >= 0 && hookSec <= raw.duration;
  return summarize(raw.duration, shots, talk, raw.hasSound, own ? { at: r1(hookSec), why: 'you' } : findHook({ ...raw, talk }, shots), quietTail(raw));
};

/** The storyboard as it is planned, before an episode exists: shot lengths and the lines spoken in them. */
export const planPace = (shots: ShotPrompt[]): Pace | null => {
  if (!shots.length) return null;
  const spans: PaceSpan[] = [];
  const talk: PaceSpan[] = [];
  let at = 0;
  for (const shot of [...shots].sort((a, b) => a.shot - b.shot)) {
    const own = Number(shot.clipSeconds);
    const says = shot.voiceoverText?.trim() ? lineSeconds(shot).seconds : 0;
    const length = Number.isFinite(own) && own > 0 ? own : Math.max(says, shotSeconds(shot));
    spans.push({ start: at, end: at + length });
    if (says > 0) talk.push({ start: at, end: at + Math.min(says, length) });
    at += length;
  }
  const until = openingSeconds(at);
  const firstTalk = talk[0]?.start;
  const firstCut = spans[1]?.start;
  const hook: { at: number | null; why: HookWhy } = firstTalk !== undefined && firstTalk <= until && !(firstCut < firstTalk) ? { at: r1(firstTalk), why: 'talk' }
    : firstCut !== undefined && firstCut <= until ? { at: r1(firstCut), why: 'cut' } : { at: null, why: 'none' };
  return summarize(at, spans, talk, true, hook, null);
};

// ── the table ───────────────────────────────────────────────────────────────

type Row = { key: keyof Pace; label: string; unit: 's' | '%' | 'time' | 'count'; at?: keyof Pace };
export const PACE_ROWS: Row[] = [
  { key: 'duration', label: 'Length', unit: 'time' },
  { key: 'averageShot', label: 'Average shot', unit: 's' },
  { key: 'middleShot', label: 'Middle shot length', unit: 's' },
  { key: 'longestShot', label: 'Longest shot', unit: 's', at: 'longestShotAt' },
  { key: 'cutsPerMinute', label: 'Cuts in a minute', unit: 'count' },
  { key: 'talkSeconds', label: 'Talking time (estimate)', unit: 's' },
  { key: 'talkShare', label: 'Share of talking (estimate)', unit: '%' },
  { key: 'firstTalkAt', label: 'Talking starts', unit: 'time' },
  { key: 'hookAt', label: 'Hook: first change', unit: 'time' },
  { key: 'lastShot', label: 'Last shot', unit: 's' },
  { key: 'afterLastTalk', label: 'From the last word to the end', unit: 's' },
  { key: 'quietAtEnd', label: 'Quiet at the end', unit: 's' },
];

const show = (value: number, unit: Row['unit']) => (unit === 'time' ? formatTimecode(value) : unit === 's' ? `${r1(value)} s` : unit === '%' ? `${Math.round(value)}%` : String(r1(value)));
export const paceCell = (pace: Pace, row: Row): string => {
  const value = pace[row.key];
  if (typeof value !== 'number') return '–';
  return `${show(value, row.unit)}${row.at ? ` at ${formatTimecode(pace[row.at] as number)}` : ''}`;
};

export type PaceComparison = { key: string; label: string; mine: string; references: string[]; middle: string; note: string };

/** One row for each number, with the middle value of the references and how the user's episode differs from it. */
export const comparePace = (mine: Pace | null, references: Pace[]): PaceComparison[] => PACE_ROWS.map((row) => {
  const values = references.map((p) => p[row.key]).filter((v): v is number => typeof v === 'number');
  const mid = values.length ? middle(values) : null;
  const own = mine?.[row.key];
  let note = '';
  if (typeof own === 'number' && mid !== null && row.key !== 'duration') {
    const diff = r1(own - mid);
    const same = Math.abs(diff) < (row.unit === '%' ? 5 : row.unit === 'count' ? 1 : 0.3);
    note = same ? 'about the same'
      : row.unit === 'time' ? `${Math.abs(diff)} s ${diff > 0 ? 'later' : 'earlier'}`
        : `${Math.abs(diff)}${row.unit === '%' ? ' points' : row.unit === 's' ? ' s' : ''} ${diff > 0 ? 'more' : 'less'}`;
  }
  return { key: row.key, label: row.label, mine: mine ? paceCell(mine, row) : '–', references: references.map((p) => paceCell(p, row)), middle: mid === null ? '–' : show(mid, row.unit), note };
});

/** The table for a spreadsheet. References are numbered; their file names are left out. */
export const paceCsv = (mine: Pace | null, references: Pace[]): string => withByteOrderMark(toCsv(
  [{ key: 'label', header: 'Measure' }, { key: 'mine', header: 'My episode' }, ...references.map((_, i) => ({ key: `r${i}`, header: `Reference ${i + 1}` })), { key: 'middle', header: 'Middle of references' }, { key: 'note', header: 'My episode is' }],
  comparePace(mine, references).map((row) => ({ ...row, ...Object.fromEntries(row.references.map((v, i) => [`r${i}`, v])) })),
));
