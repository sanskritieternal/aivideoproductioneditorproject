// Reading the package files (brief, research, bible, script, shots): the same small parsers as check_project.py.
import { pyRe, reEscape, splitLines } from './py.ts';

export type Dict = Map<string, string>;
export const get = (d: Dict, key: string, fallback = ''): string => d.get(key) ?? fallback;
const toDict = (pairs: Array<[string, string]>): Dict => { const d: Dict = new Map(); for (const [k, v] of pairs) d.set(k, v); return d; };

const DURATION = pyRe('\\|\\s*(\\d+(?:\\.\\d+)?)\\s*s\\s*\\|');
export const URL_RE = pyRe('https?://[^\\s|)>\\]]+');
export const CODE = pyRe('\\b(?:CH|DV|ENV|PROP)-[A-Z0-9][A-Z0-9-]*\\b', 'g');
export const SLUG = pyRe('^(INT\\./EXT\\.|EXT\\./INT\\.|INT\\.|EXT\\.|I/E\\.) \\S');
const HEAD = pyRe('^### Shot (S\\d+-\\d+) — Scene (\\d+)\\s*$');
const KV_LINE = pyRe('^([A-Za-z][A-Za-z0-9 ./()—-]*?):\\s?(.*)$');
const SEG = pyRe('([A-Z][^:"]{0,70}): "([^"]*)"', 'g');

export const codesIn = (text: string): string[] => text.match(CODE) ?? [];

/** "key: value" lines with indented continuation lines, as a list of [key, value] (check_project.py kv_blocks). */
export const kvBlocks = (text: string): Array<[string, string]> => {
  const out: Array<[string, string]> = [];
  let last: number | null = null;
  for (const line of splitLines(text)) {
    if (!line.trim() || line.startsWith('```')) continue;
    if (line.startsWith('# ')) { last = null; continue; }
    if (/^https?:\/\//.test(line)) { out.push(['_source', line.trim()]); last = null; continue; }
    if (line[0] === ' ' || line[0] === '\t') {
      if (last !== null) out[last] = [out[last][0], `${out[last][1]}\n${line.trim()}`.trim()];
      continue;
    }
    const m = KV_LINE.exec(line);
    if (m) {
      const v = m[2].trim();
      out.push([m[1].trim(), v === '|' ? '' : v]);
      last = out.length - 1;
    } else last = null;
  }
  return out;
};

export const kvDict = (text: string): Dict => toDict(kvBlocks(text));

export type Shot = { label: string; scene: number; fields: Dict; sources: string[]; /** The shot's sources section says `No factual claim`: it states no fact, so it needs no source (the generator's own note, GEN-057). */ noFactualClaim?: boolean };

const fieldsOf = (buf: string[]): { fields: Dict; sources: string[] } => {
  const pairs = kvBlocks(buf.join('\n'));
  return { fields: toDict(pairs.filter(([k]) => k !== '_source')), sources: pairs.filter(([k]) => k === '_source').map(([, v]) => v) };
};

export const parseShots = (text: string): Shot[] => {
  const shots: Shot[] = [];
  let cur: Shot | null = null;
  let buf: string[] = [];
  const close = () => { if (cur) { const { fields, sources } = fieldsOf(buf); cur.fields = fields; cur.sources = sources; cur.noFactualClaim = buf.some((l) => /^no factual claim\b/i.test(l.trim())); } };
  for (const line of splitLines(text)) {
    const m = HEAD.exec(line.trim());
    if (m) {
      close();
      cur = { label: m[1], scene: parseInt(m[2], 10), fields: new Map(), sources: [] };
      shots.push(cur);
      buf = [];
    } else if (cur) buf.push(line);
  }
  close();
  return shots;
};

/** The text under "## <title>..." up to the next "## " or "# " heading; null when the heading is not there. */
export const section = (text: string, title: string): string | null => {
  const m = pyRe(`(?m)^## ${reEscape(title)}[^\\n]*\\n(.*?)(?=^## |^# |\\Z)`, 's').exec(text);
  return m ? m[1] : null;
};

/** The rows of the first markdown table in a block, without its header row. */
export const tableRows = (block: string | null): string[][] => {
  const rows: string[][] = [];
  for (const line of splitLines(block || '')) {
    const t = line.trim();
    if (t.startsWith('|') && !/^\s*\|[\s:|-]+\|\s*$/.test(line)) {
      rows.push(t.replace(/^\|+|\|+$/g, '').split('|').map((cell) => cell.trim()));
    }
  }
  return rows.slice(1);
};

const PLACEHOLDERS = new Set(['none', 'n/a', 'na', 'not applicable', 'no narration', 'no dialogue', 'no speech', 'nil', 'null',
  '0 seconds', 'tbd', 'todo', '-', '—', 'not yet timelined', 'unset']);
export const isPlaceholder = (v: string): boolean => PLACEHOLDERS.has(v.trim().replace(/^"+|"+$/g, '').trim().toLowerCase());

/** The [speaker, words] segments of a voiceover that is made only of 'Name: "words"' parts (empty otherwise). */
export const speakerSegments = (vo: string): Array<[string, string]> => {
  const segs = [...vo.matchAll(SEG)].map((m) => [m[1], m[2]] as [string, string]);
  if (!segs.length || vo.replace(SEG, '').trim()) return [];
  return segs;
};

/** Planned seconds of a shot: the '| Ns |' on the first description line, else secondsPerShot. */
export const shotSeconds = (s: Shot, sps: number): number => {
  const first = splitLines((get(s.fields, 'description') || '').trim()).slice(0, 1);
  const m = first.length ? DURATION.exec(first[0]) : null;
  return m ? Number(m[1]) : sps;
};
