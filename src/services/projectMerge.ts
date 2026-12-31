// Three-way merge of a project (plan 109): what a background run read (base), what it made (made) and what is there now.
// A value only the run changed takes the run's; a value only the person changed stays; where both changed, the person's stays
// and the run's is kept as a choice. Nothing is compared by time: the content itself is the version.
import { mergeRecord } from './runMerge.ts';

/** The parts of a project an Autonomous run can change. */
export const PROJECT_PARTS = ['storyBible', 'references', 'shotPrompts', 'mediaItems', 'timelineClips', 'timelineTracks', 'sequenceMarkers', 'moduleExtras', 'usageLedger'] as const;
export type ProjectPart = typeof PROJECT_PARTS[number];
export type ProjectParts = Partial<Record<ProjectPart, any>>;

/** One place both sides changed. `path` names keys and record ids, not positions. */
export type Conflict = { id: string; path: string[]; label: string; mine: unknown; generated: unknown };

/** Words that say where something is; flags of work in progress are not content. */
const isNoise = (key: string) => /^is[A-Z]|IsGenerating$/.test(key);
const clean = (value: any): any => {
  if (Array.isArray(value)) return value.map(clean);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().filter((key) => !isNoise(key) && value[key] !== undefined).map((key) => [key, clean(value[key])]));
};
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(clean(a)) === JSON.stringify(clean(b));

const idOf = (entry: any): string | undefined => (entry && typeof entry === 'object' ? entry.shotId ?? entry.id : undefined);
const keyed = (value: unknown): value is any[] => Array.isArray(value) && value.every((entry) => idOf(entry) !== undefined);
const plain = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const nameOf = (entry: any, id: string) => String(entry?.name || (entry?.shot !== undefined ? `Shot ${entry.shot}` : id));
const MEDIA_RECORDS = new Set(['shotPrompts', 'references']);

type Walk = { conflicts: Conflict[] };

const conflict = (walk: Walk, path: string[], labels: string[], mine: unknown, generated: unknown) => {
  walk.conflicts.push({ id: path.join('/'), path, label: labels.join(' · '), mine, generated });
};

const mergeValue = (walk: Walk, path: string[], labels: string[], base: any, made: any, now: any): any => {
  if (same(base, made) || same(made, now)) return now;
  if (same(base, now)) return made;
  if (keyed(now) && keyed(made) && (base === undefined || keyed(base))) return mergeList(walk, path, labels, base || [], made, now);
  if (plain(base) && plain(made) && plain(now)) return mergeObject(walk, path, labels, base, made, now);
  conflict(walk, path, labels, now, made);
  return now;
};

const mergeObject = (walk: Walk, path: string[], labels: string[], base: Record<string, any>, made: Record<string, any>, now: Record<string, any>) => {
  const out: Record<string, any> = { ...now };
  for (const key of new Set([...Object.keys(base), ...Object.keys(made)])) {
    if (isNoise(key)) continue;
    const value = mergeValue(walk, [...path, key], [...labels, key], base[key], made[key], now[key]);
    if (value !== now[key]) out[key] = value;
  }
  return out;
};

/** A shot or reference: takes are collected and never overwritten (runMerge), everything else merges value by value. */
const mergeEntry = (walk: Walk, path: string[], labels: string[], base: any, made: any, now: any) => {
  if (!MEDIA_RECORDS.has(path[0])) return mergeObject(walk, path, labels, base, made, now);
  const media = mergeRecord(base, made, now);
  const withTakes = media.record;
  const rest = (record: any) => Object.fromEntries(Object.entries(record).filter(([key]) => !/^(imageUrl|imageVersions|selectedVersionIndex|videoUrl|videoVersions|selectedVideoIndex|voiceoverUrl|voiceoverVersions|selectedVoiceoverIndex)$/.test(key)));
  const merged = mergeObject(walk, path, labels, rest(base), rest(made), withTakes);
  // The run's newer take that was not selected is offered as a choice.
  if (media.conflicts.length) {
    for (const key of ['imageUrl', 'videoUrl', 'voiceoverUrl']) {
      if (made[key] && !same(base[key], made[key]) && withTakes[key] !== made[key]) conflict(walk, [...path, key], [...labels, key], now[key], made[key]);
    }
  }
  return merged;
};

const mergeList = (walk: Walk, path: string[], labels: string[], base: any[], made: any[], now: any[]): any[] => {
  const index = (list: any[]) => new Map(list.map((entry) => [idOf(entry)!, entry]));
  const bases = index(base);
  const makes = index(made);
  const present = index(now);
  let changed = false;
  const out: any[] = [];
  for (const entry of now) {
    const id = idOf(entry)!;
    const before = bases.get(id);
    const after = makes.get(id);
    if (before && !after) {
      // The run removed it.
      if (same(before, entry)) { changed = true; continue; }
      conflict(walk, [...path, id], [...labels, nameOf(entry, id)], entry, undefined);
      out.push(entry);
      continue;
    }
    if (!after || same(before, after)) { out.push(entry); continue; }
    const merged = before ? mergeEntry(walk, [...path, id], [...labels, nameOf(entry, id)], before, after, entry) : entry;
    if (!before && !same(entry, after)) conflict(walk, [...path, id], [...labels, nameOf(entry, id)], entry, after);
    if (merged !== entry) changed = true;
    out.push(merged);
  }
  for (const [id, after] of makes) {
    if (present.has(id)) continue;
    const before = bases.get(id);
    if (!before) { out.push(after); changed = true; }
    // The person removed it: it stays removed, and what the run made for it is kept as a choice.
    else if (!same(before, after)) conflict(walk, [...path, id], [...labels, nameOf(after, id)], undefined, after);
  }
  return changed ? out : now;
};

export const mergeProject = (base: ProjectParts, made: ProjectParts, now: ProjectParts): { parts: ProjectParts; changed: ProjectPart[]; conflicts: Conflict[] } => {
  const walk: Walk = { conflicts: [] };
  const parts: ProjectParts = { ...now };
  const changed: ProjectPart[] = [];
  for (const part of PROJECT_PARTS) {
    if (made[part] === undefined) continue;
    const value = mergeValue(walk, [part], [part], base[part], made[part], now[part]);
    if (value !== now[part]) { parts[part] = value; changed.push(part); }
  }
  return { parts, changed, conflicts: walk.conflicts };
};

const read = (value: any, path: string[]): any => path.reduce((at, step) => {
  if (Array.isArray(at)) return at.find((entry) => idOf(entry) === step);
  return at?.[step];
}, value);

const write = (value: any, path: string[], next: unknown): any => {
  if (!path.length) return next;
  const [step, ...rest] = path;
  if (Array.isArray(value)) {
    const at = value.findIndex((entry) => idOf(entry) === step);
    if (at < 0) return next === undefined ? value : [...value, next];
    if (!rest.length && next === undefined) return value.filter((_, index) => index !== at);
    return value.map((entry, index) => (index === at ? write(entry, rest, next) : entry));
  }
  return { ...(value || {}), [step]: write(value?.[step], rest, next) };
};

/** "Use the generated one": only if the place still holds what the choice showed; otherwise the person is asked again. */
export const applyGenerated = (parts: ProjectParts, chosen: Conflict): { ok: true; parts: ProjectParts } | { ok: false; current: unknown } => {
  const current = read(parts, chosen.path);
  if (!same(current, chosen.mine)) return { ok: false, current };
  return { ok: true, parts: write(parts, chosen.path, chosen.generated) };
};
