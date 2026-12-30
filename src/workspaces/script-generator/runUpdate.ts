import type { Run } from '../../scriptgen/types.ts';

/**
 * A change to the open run: the new run, or a function that makes it from the newest run.
 * Use the function form after anything slow (a model answer, a folder write): the run that was in hand when the work began may be out of date by
 * then, and saving it would throw away what was changed in the meantime (GEN-087).
 */
export type RunChange = Run | ((current: Run) => Run);

/** The run a change makes. A function change needs a current run; with none it makes nothing. */
export const applyRunChange = (current: Run | null, change: RunChange): Run | null => (typeof change === 'function' ? (current ? change(current) : null) : change);

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const hasIds = (list: unknown[]): boolean => list.every((item) => isObject(item) && typeof item.id === 'string');

/**
 * Puts what changed between `before` and `after` onto `current`, and leaves the rest of `current` as it is. A slow job read `before` and answered
 * with `after`; what was typed meanwhile is in `current` (audit F-0069). Lists whose items have an id are matched by id, chapter-like lists by place.
 */
export const mergeDrafted = <T>(before: T, after: T, current: T): T => {
  if (same(before, after)) return current;
  if (same(before, current)) return after;
  if (isObject(after) && isObject(current)) {
    const old = (isObject(before) ? before : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(current), ...Object.keys(after)])) {
      const value = mergeDrafted(old[key], (after as Record<string, unknown>)[key], (current as Record<string, unknown>)[key]);
      if (value !== undefined) out[key] = value;
    }
    return out as T;
  }
  if (Array.isArray(before) && Array.isArray(after) && Array.isArray(current)) {
    if (after.length && hasIds(before) && hasIds(after) && hasIds(current)) {
      const byId = (list: unknown[]) => new Map(list.map((item) => [(item as { id: string }).id, item]));
      const old = byId(before);
      const now = byId(current);
      const merged = after.map((item) => {
        const { id } = item as { id: string };
        return same(old.get(id), item) && now.has(id) ? now.get(id) : item;
      });
      const added = current.filter((item) => !old.has((item as { id: string }).id) && !after.some((other) => (other as { id: string }).id === (item as { id: string }).id));
      return [...merged, ...added] as T;
    }
    if (before.length === after.length && after.length === current.length && current.every(isObject)) return after.map((item, i) => mergeDrafted(before[i], item, current[i])) as T;
  }
  return after;
};

type RunRepo = { get: (id: string) => Promise<Run | null>; put: (run: Run) => Promise<void> };

/**
 * Saves a run without writing an older copy over a newer one (audit F-0071): when the stored run is not the one this change started from
 * (`base`), only what the change altered is put onto the stored run. Returns what was saved.
 */
export const persistRun = async (repo: RunRepo, base: Run | null, next: Run): Promise<Run> => {
  const stored = await repo.get(next.id);
  const merged = stored && base && base.id === next.id && !same(stored, base) ? mergeDrafted(base, next, stored) : next;
  await repo.put(merged);
  return merged;
};
