// Applies what a background run made to its project, without undoing what was changed there meanwhile (plan 109).
// Three copies are compared: the project at the start of the run, the run's own copy, and the project as it is now.
// Applying the same result twice changes nothing.

type Record_ = Record<string, any>;

/** Each kind of media: the address in use, its takes and which take it is. */
const MEDIA = [
  { url: 'imageUrl', list: 'imageVersions', index: 'selectedVersionIndex' },
  { url: 'videoUrl', list: 'videoVersions', index: 'selectedVideoIndex' },
  { url: 'voiceoverUrl', list: 'voiceoverVersions', index: 'selectedVoiceoverIndex' },
] as const;
const MEDIA_KEYS = new Set<string>(MEDIA.flatMap(({ url, list, index }) => [url, list, index]));
/** What says what the picture or clip should show. Changed after the start: the new take is not selected. */
const WORDS = ['name', 'description', 'prompt', 'motionPrompt', 'voiceoverText', 'startFrameUrl', 'endFrameUrl', 'clipSeconds'];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const usable = (url: unknown): url is string => typeof url === 'string' && url !== '' && !url.startsWith('blob:');
const takes = (record: Record_ | undefined, url: string, list: string): string[] =>
  [...new Set([...(record?.[list] || []), record?.[url]].filter(usable))];

export type RunConflict = { id: string; label: string; reason: string };

export const mergeRecord = (start: Record_, made: Record_, now: Record_): { record: Record_; conflicts: string[] } => {
  const out: Record_ = { ...now };
  const conflicts: string[] = [];
  const edited = WORDS.filter((key) => !same(start[key], now[key]));
  for (const { url, list, index } of MEDIA) {
    const before = new Set(takes(start, url, list));
    const fresh = takes(made, url, list).filter((entry) => !before.has(entry));
    if (!fresh.length) continue;
    const current = takes(now, url, list);
    const missing = fresh.filter((entry) => !current.includes(entry));
    if (!missing.length) continue;
    const all = [...current, ...missing];
    const chosen = usable(made[url]) && fresh.includes(made[url]) ? made[url] : missing[missing.length - 1];
    const untouched = !edited.length && same(start[url], now[url]);
    out[list] = all;
    out[url] = untouched ? chosen : now[url];
    out[index] = usable(out[url]) ? all.indexOf(out[url]) : now[index];
    if (!untouched) conflicts.push(edited.length ? `The ${edited.join(' and ')} changed after the run started: the new result is a take.` : 'Another picture or clip was chosen after the run started: the new result is a take.');
  }
  for (const key of new Set([...Object.keys(start), ...Object.keys(made)])) {
    if (MEDIA_KEYS.has(key) || /^is[A-Z]/.test(key) || same(start[key], made[key])) continue;
    if (same(start[key], now[key])) out[key] = made[key];
    else if (!same(now[key], made[key])) conflicts.push(`"${key}" changed both in the project and in the run: the project's value was kept.`);
  }
  return { record: out, conflicts: [...new Set(conflicts)] };
};

export type MergeResult<T> = {
  records: T[];
  conflicts: RunConflict[];
  /** Made for an item that is no longer in the project. The files stay in the project folder. */
  orphaned: Array<{ id: string; label: string; record: T }>;
};

export const mergeRun = <T extends object>(start: T[], made: T[], now: T[], idOf: (record: T) => string | undefined, labelOf: (record: T) => string): MergeResult<T> => {
  const index = (list: T[]) => new Map(list.map((record) => [idOf(record), record] as const).filter(([id]) => id));
  const starts = index(start);
  const makes = index(made);
  const conflicts: RunConflict[] = [];
  const orphaned: MergeResult<T>['orphaned'] = [];
  const present = new Set<string>();
  const records = now.map((record) => {
    const id = idOf(record);
    if (!id) return record;
    present.add(id);
    const before = starts.get(id);
    const after = makes.get(id);
    if (!before || !after || same(before, after)) return record;
    const merged = mergeRecord(before, after, record);
    merged.conflicts.forEach((reason) => conflicts.push({ id, label: labelOf(record), reason }));
    return merged.record as T;
  });
  for (const [id, after] of makes) {
    const before = starts.get(id);
    if (id && before && !present.has(id) && !same(before, after)) orphaned.push({ id, label: labelOf(after), record: after });
  }
  return { records, conflicts, orphaned };
};

/** Entries the run added to a list that only grows (media bin items, cost lines), once each. */
export const appendNew = <T extends { id?: string }>(start: T[] = [], made: T[] = [], now: T[] = []): T[] => {
  const known = new Set([...start, ...now].map((entry) => entry.id));
  const fresh = made.filter((entry) => entry.id && !known.has(entry.id));
  return fresh.length ? [...now, ...fresh] : now;
};

/** One item's result: how it was before the run made it, how it came out, and what was added beside it. */
export type RunOutput = { list: 'shotPrompts' | 'references'; before: any; after: any; media: any[]; usage: any[] };
export const recordKey = (record: any): string => String(record?.shotId ?? record?.id ?? record?.shot ?? '');
export const recordLabel = (record: any): string => String(record?.name || (record?.shot !== undefined ? `Shot ${record.shot}` : recordKey(record)));
