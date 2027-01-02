// Failed generations, kept on this computer so they can be read later (the Error log page). Only the reason and where it happened
// are saved, never prompts or pictures; anything that looks like a key is removed first.

import { studioEventBus } from '../core/eventBus.ts';

export type ErrorLogEntry = {
  id: string;
  time: number;
  /** Where it happened, for example "Storyboard" or "Video". */
  source: string;
  reason: string;
  project?: string;
  shot?: string;
  model?: string;
};

export const ERROR_LOG_KEY = 'studio_error_log_v1';
export const ERROR_LOG_MAX = 300;
const REASON_MAX = 1000;
/** The same failure is reported by several layers (the provider call, the shot, the batch); inside this time they are one entry. */
const SAME_FAILURE_MS = 60_000;

export const redactSecrets = (text: string): string => text
  .replace(/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [removed]')
  .replace(/((?:api[_-]?key|token|secret|authorization|password)["']?\s*[:=]\s*["']?)(?!bearer\b|basic\b)[A-Za-z0-9._~+/=:-]{6,}/gi, '$1[removed]')
  .replace(/\b(sk|pk|rk|r8|hf|AIza|fal|vs)[-_]?[A-Za-z0-9_-]{16,}/g, '[removed]')
  .replace(/([?&](?:key|token|sig|signature|X-Amz-[A-Za-z]+)=)[^&\s"']+/gi, '$1[removed]');

const shotKey = (shot?: string) => (shot || '').replace(/^shot\s*/i, '').trim();

const sameFailure = (old: ErrorLogEntry, next: ErrorLogEntry): boolean => {
  if (next.time - old.time > SAME_FAILURE_MS) return false;
  if (old.shot && next.shot && shotKey(old.shot) !== shotKey(next.shot)) return false;
  const [short, long] = old.reason.length <= next.reason.length ? [old.reason, next.reason] : [next.reason, old.reason];
  return short === long || (short.length >= 20 && long.includes(short.replace(/\.+$/, '')));
};

/** The list with one more failure, newest first. */
export const addToErrorLog = (list: ErrorLogEntry[], next: ErrorLogEntry): ErrorLogEntry[] => {
  const index = list.findIndex((old) => sameFailure(old, next));
  if (index < 0) return [next, ...list].slice(0, ERROR_LOG_MAX);
  const old = list[index];
  // The report that names the shot comes from the page: its place, project and model are the ones a person knows.
  const named = !old.shot && next.shot ? next : null;
  const merged: ErrorLogEntry = {
    ...old,
    reason: old.reason.length <= next.reason.length ? old.reason : next.reason,
    source: named?.source ?? old.source,
    project: named?.project || old.project || next.project,
    shot: old.shot || next.shot,
    model: named?.model || old.model || next.model,
  };
  return list.map((entry, at) => (at === index ? merged : entry));
};

const listeners = new Set<() => void>();
let cache: ErrorLogEntry[] | null = null;

export const getErrorLog = (): ErrorLogEntry[] => {
  if (cache) return cache;
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(ERROR_LOG_KEY) || '[]');
    cache = Array.isArray(saved) ? saved.filter((entry) => entry && typeof entry.reason === 'string') : [];
  } catch {
    cache = [];
  }
  return cache!;
};

const save = (list: ErrorLogEntry[]) => {
  cache = list;
  try { globalThis.localStorage?.setItem(ERROR_LOG_KEY, JSON.stringify(list)); } catch { /* A full store must not break the job that failed. */ }
  listeners.forEach((listener) => listener());
};

let counter = 0;
export const recordError = (input: { source: string; reason: unknown; project?: string; shot?: string; model?: string }): void => {
  const raw = input.reason instanceof Error ? input.reason.message : String(input.reason ?? '');
  const reason = redactSecrets(raw.trim()).slice(0, REASON_MAX);
  if (!reason) return;
  const time = Date.now();
  save(addToErrorLog(getErrorLog(), {
    id: `err-${time.toString(36)}-${(counter += 1)}`, time, reason,
    source: input.source,
    // A background task knows its project only by an internal id, which means nothing to a reader.
    project: input.project && !/^saved-[0-9a-f]+$/.test(input.project) ? input.project : undefined, shot: input.shot || undefined, model: input.model || undefined,
  }));
  studioEventBus.emit('notification:push', { level: 'error', message: `${input.source}: ${reason}` });
};

export const clearErrorLog = () => save([]);

export const subscribeErrorLog = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
