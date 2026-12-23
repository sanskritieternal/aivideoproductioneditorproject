// The "Generate all concept pictures" run (also what an Autonomous run and an agent use). Its progress lives here, not in the page,
// so the person can go on working, leave the page and come back, and still see it and press Stop (APP-1046).
import { createSlotPool, type SlotPool } from './generationSlots.ts';
import { isRateLimitFailure } from './batchRun.ts';

export type ConceptRunState = { running: boolean; stopping: boolean; total: number; done: number; names: string[]; projectKey: string };

const IDLE: ConceptRunState = { running: false, stopping: false, total: 0, done: 0, names: [], projectKey: '' };

let state: ConceptRunState = IDLE;
let slots: SlotPool | null = null;
let owner: object = {};
const listeners = new Set<() => void>();
const publish = (next: ConceptRunState) => { state = next; listeners.forEach((listener) => listener()); };

export const getConceptRun = () => state;
export const subscribeConceptRun = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** No new picture is started; the ones already asked for still arrive (they are paid for). */
export const stopConceptRun = () => {
  if (!state.running || state.stopping) return;
  publish({ ...state, stopping: true });
  slots?.cancel(owner);
};

/** A run belongs to one project: opening another one stops it. */
export const stopConceptRunForOtherProject = (projectKey: string) => {
  if (state.running && state.projectKey !== projectKey) stopConceptRun();
};

export type ConceptRunOptions<T> = {
  items: T[];
  nameOf: (item: T) => string;
  /** Makes one picture. Throws when it could not; 'stop' ends the whole run (a refused key would fail every other one too). */
  work: (item: T) => Promise<'stop' | void>;
  projectKey: string;
  /** The places shared with the other picture batches ("Pictures at once"). */
  pool?: SlotPool;
  onError?: (item: T, error: unknown) => 'stop' | void;
  /** How long to wait before trying an item again when the provider says too many at once. */
  retryWaitMs?: number;
};

const MAX_RATE_RETRIES = 3;

/** Resolves when every started item has finished. Returns false without doing anything when a run is already going. */
export const runConcepts = async <T>(options: ConceptRunOptions<T>): Promise<boolean> => {
  if (state.running) return false;
  const pool = options.pool || createSlotPool(() => 1);
  const mine = {};
  slots = pool;
  owner = mine;
  publish({ running: true, stopping: false, total: options.items.length, done: 0, names: [], projectKey: options.projectKey });
  const one = async (item: T) => {
    const release = await pool.acquire(mine);
    if (!release) return;
    const name = options.nameOf(item);
    try {
      if (state.stopping) return;
      publish({ ...state, names: [...state.names, name] });
      for (let attempt = 0; ; attempt += 1) {
        try {
          if ((await options.work(item)) === 'stop') stopConceptRun();
          return;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (attempt < MAX_RATE_RETRIES && !state.stopping && isRateLimitFailure(message)) {
            await new Promise((resolve) => setTimeout(resolve, options.retryWaitMs ?? 15000));
            if (!state.stopping) continue;
          }
          if (options.onError?.(item, error) === 'stop') stopConceptRun();
          return;
        }
      }
    } finally {
      release();
      if (state.names.includes(name)) publish({ ...state, done: state.done + 1, names: state.names.filter((entry) => entry !== name) });
    }
  };
  try {
    await Promise.all(options.items.map(one));
  } finally {
    slots = null;
    publish(IDLE);
  }
  return true;
};
