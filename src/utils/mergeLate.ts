// An AI answer arrives after the user has gone on working: put only what the AI changed into the newest state.
type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const withId = (list: unknown[]): boolean => list.every((entry) => isPlain(entry) && typeof entry.id === 'string');

/**
 * `before` is what the AI was given, `after` what it made of it, `latest` what is there now. Lists whose entries have an
 * id are merged entry by entry; anything the AI did not touch keeps its newest value.
 */
export const mergeLate = <T>(before: T, after: T, latest: T): T => {
  if (after === before || JSON.stringify(after) === JSON.stringify(before)) return latest;
  if (Array.isArray(before) && Array.isArray(after) && Array.isArray(latest) && withId(before) && withId(after) && withId(latest)) {
    const was = new Map((before as Plain[]).map((entry) => [entry.id, entry]));
    const made = new Map((after as Plain[]).map((entry) => [entry.id, entry]));
    const kept = (latest as Plain[])
      .filter((entry) => made.has(entry.id) || !was.has(entry.id))
      .map((entry) => (made.has(entry.id) && was.has(entry.id) ? mergeLate(was.get(entry.id)!, made.get(entry.id)!, entry) : entry));
    return [...kept, ...(after as Plain[]).filter((entry) => !was.has(entry.id))] as T;
  }
  if (isPlain(before) && isPlain(after) && isPlain(latest)) {
    const out: Plain = { ...latest };
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (!(key in after)) delete out[key];
      else if (!(key in before)) out[key] = after[key];
      else out[key] = mergeLate(before[key], after[key], latest[key]);
    }
    return out as T;
  }
  return after;
};
