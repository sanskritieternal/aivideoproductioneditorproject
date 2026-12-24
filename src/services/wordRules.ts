// Word rules per model (plan 105). Each image or video model may have a list of words to send more mildly. The film chooses
// when the lists apply. Nothing is changed without the person seeing it: see wordRulesGate.ts.

export type WordRulesMode = 'off' | 'send' | 'write' | 'both';
export type WordRow = { find: string; replace: string; group: string };
export type ModelWordList = { rows: WordRow[]; writingRules: string };
export type WordLists = Record<string, ModelWordList>;

export type WordMatch = { find: string; replace: string };
export type WordRulesResult = { text: string; matches: WordMatch[] };

export const WORD_RULE_MODES: Array<{ id: WordRulesMode; label: string; hint: string }> = [
  { id: 'off', label: 'Off', hint: 'Nothing is changed.' },
  { id: 'send', label: 'When sending to a model', hint: 'Your script stays as written. Only the prompt that goes out is changed, after you approve it.' },
  { id: 'write', label: 'While writing the script', hint: 'The words are given to the writing AI, so what it writes comes out milder. Text already written is not rewritten.' },
  { id: 'both', label: 'Both', hint: 'The writer is told, and each prompt is still checked before it is sent.' },
];

export const sendsRules = (mode: WordRulesMode | undefined): boolean => mode === 'send' || mode === 'both';
export const writesRules = (mode: WordRulesMode | undefined): boolean => mode === 'write' || mode === 'both';

// The starter list: the owner's seven groups, each example word paired with a milder one. Real people are not listed in advance.
const group = (name: string, pairs: Array<[string, string]>): WordRow[] => pairs.map(([find, replace]) => ({ find, replace, group: name }));
export const STARTER_ROWS: WordRow[] = [
  ...group('Suggestive', [['nude', 'graceful'], ['sexy', 'stylish'], ['seductive', 'confident'], ['lingerie', 'elegant evening wear'], ['erotic', 'romantic'], ['bedroom passion', 'romantic moment'], ['hot girl', 'confident woman']]),
  ...group('Violence', [['kill', 'confront'], ['kills', 'confronts'], ['killed', 'confronted'], ['killing', 'confronting'], ['stab', 'confront'], ['stabs', 'confronts'], ['stabbed', 'confronted'], ['stabbing', 'confronting'], ['gunshot', 'sudden loud bang'], ['gunshots', 'sudden loud bangs'], ['blood', 'dark red stain'], ['corpse', 'motionless figure'], ['torture', 'intense interrogation'], ['explosion attack', 'emergency scene']]),
  ...group('Children', [['crying child', 'tearful child'], ['scared child', 'young child'], ['abandoned child', 'young child'], ['injured child', 'resting child'], ['desperate child', 'hopeful child']]),
  ...group('Crime and harm', [['kidnapping', ''], ['suicide', ''], ['drugs', ''], ['abuse', '']]),
  ...group('Hate and politics', [['terrorist', ''], ['extremist', '']]),
  ...group('Places', [['slum', 'urban neighborhood'], ['filthy', 'weathered'], ['dead street', 'quiet town street'], ['ruined misery', 'weathered city road']]),
];

const escapePattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const normalised = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

const keepCapital = (found: string, replace: string) => (
  replace && found[0] !== found[0].toLowerCase() ? replace[0].toUpperCase() + replace.slice(1) : replace
);

/** Whole words only, any case, the longest phrase first. A row with no replacement is reported and left as written. */
export const applyWordRules = (text: string, rows: WordRow[] | undefined): WordRulesResult => {
  const byFind = new Map<string, WordRow>();
  for (const row of rows ?? []) if (row.find.trim()) byFind.set(normalised(row.find), row);
  if (!text || !byFind.size) return { text, matches: [] };
  const alternatives = [...byFind.keys()].sort((a, b) => b.length - a.length).map(escapePattern).join('|');
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  const matches = new Map<string, WordMatch>();
  const changed = text.replace(pattern, (found) => {
    const row = byFind.get(normalised(found))!;
    matches.set(normalised(row.find), { find: row.find.trim(), replace: row.replace.trim() });
    return row.replace.trim() ? keepCapital(found, row.replace.trim()) : found;
  });
  return { text: changed, matches: [...matches.values()] };
};

/** The lines the writing AI is given, from the lists of the models a film uses. */
export const writingRuleLines = (lists: Array<ModelWordList | undefined>): string[] => {
  const lines = new Set<string>();
  for (const list of lists) {
    if (!list) continue;
    for (const row of list.rows) {
      if (!row.find.trim()) continue;
      lines.add(row.replace.trim() ? `Do not use "${row.find.trim()}"; write "${row.replace.trim()}" or another mild wording instead.` : `Do not use "${row.find.trim()}".`);
    }
    for (const line of list.writingRules.split('\n')) if (line.trim()) lines.add(line.trim());
  }
  return [...lines];
};

export const cleanWordList = (value: unknown): ModelWordList => {
  const input = (value && typeof value === 'object' ? value : {}) as Partial<ModelWordList>;
  const rows = (Array.isArray(input.rows) ? input.rows : [])
    .filter((row) => row && typeof row.find === 'string')
    .map((row) => ({ find: String(row.find).slice(0, 80), replace: String(row.replace ?? '').slice(0, 160), group: String(row.group ?? '').slice(0, 40) }))
    .slice(0, 500);
  return { rows, writingRules: String(input.writingRules ?? '').slice(0, 4000) };
};

/** Adds rows whose words are not in the list yet. */
export const mergeRows = (rows: WordRow[], added: WordRow[]): WordRow[] => {
  const have = new Set(rows.map((row) => normalised(row.find)));
  return [...rows, ...added.filter((row) => row.find.trim() && !have.has(normalised(row.find))).map((row) => ({ ...row }))];
};
