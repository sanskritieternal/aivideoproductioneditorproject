// The app's side of the copy on disk (APP-1043): the desktop bridge, and what the user is told. In a browser there is no
// bridge, and the database is used as it is.

import { notify } from './appDialogs';
import { copiedKeyedBackend, copiedListBackend, type CopyEvents, type DiskCopy } from './diskCopy.ts';
import { recordError } from './errorLog';

type Answer = { ok: boolean; result?: unknown; error?: string };

const bridge = (): DiskCopy | null => {
  const api = typeof window === 'undefined' ? undefined : window.electron?.storeCopy;
  if (!api) return null;
  const unwrap = async (answer: Promise<Answer>) => {
    const { ok, result, error } = await answer;
    if (!ok) throw new Error(error || 'The copy on disk did not answer.');
    return result;
  };
  return {
    write: async (database, collection, key, value) => { await unwrap(api.write({ database, collection, key, value })); },
    remove: async (database, collection, key) => { await unwrap(api.remove({ database, collection, key })); },
    read: async (database) => (await unwrap(api.read({ database }))) as Awaited<ReturnType<DiskCopy['read']>>,
    restoring: async (database) => Boolean(await unwrap(api.restoring({ database }))),
    setRestoring: async (database, on) => { await unwrap(api.setRestoring({ database, on })); },
  };
};

// One and many of each thing that can come back. Settings are left out: they are not something a person counts.
const LABELS: Record<string, [string, string]> = {
  runs: ['run', 'runs'], niches: ['niche', 'niches'], structures: ['structure', 'structures'], styles: ['visual style', 'visual styles'],
  extras: ['extra', 'extras'], music: ['music style', 'music styles'], items: ['item', 'items'],
};

const told = new Set<string>();
const events = (what: string): CopyEvents => ({
  restored: (_database, counts) => {
    const list = Object.entries(counts).filter(([collection]) => LABELS[collection]).map(([collection, count]) => `${count} ${LABELS[collection][count === 1 ? 0 : 1]}`).join(', ');
    const message = `The saved ${what} data was missing from the app's database, so it was brought back from the copy on disk${list ? `: ${list}` : ''}.`;
    notify(message, { tone: 'warning', sticky: true });
    recordError({ source: 'Saved data', reason: message });
  },
  failed: (database, error) => {
    if (told.has(database)) return;
    told.add(database);
    const message = `The copy on disk of the ${what} data could not be written. Your work is saved, but the copy is behind. ${error instanceof Error ? error.message : String(error)}`;
    notify(message, { tone: 'error', sticky: true });
    recordError({ source: 'Saved data', reason: message });
  },
});

type Keyed<C extends string> = Parameters<typeof copiedKeyedBackend<C>>[0];
type Listed = Parameters<typeof copiedListBackend>[0];

/** `open` is given what to call when the browser has to make the database anew. */
export const withKeyedCopy = <C extends string>(database: string, what: string, collections: C[], open: (onCreated: () => void) => Keyed<C>): Keyed<C> => {
  const copy = bridge();
  if (!copy) return open(() => undefined);
  let created = () => {};
  const copied = copiedKeyedBackend(open(() => created()), database, collections, copy, events(what));
  created = copied.created;
  return copied.backend;
};

export const withListCopy = (database: string, what: string, open: (onCreated: () => void) => Listed): Listed => {
  const copy = bridge();
  if (!copy) return open(() => undefined);
  let created = () => {};
  const copied = copiedListBackend(open(() => created()), database, copy, events(what));
  created = copied.created;
  return copied.backend;
};
