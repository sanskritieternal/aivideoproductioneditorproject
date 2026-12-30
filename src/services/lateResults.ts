// A generation asked for in one project may finish after another project is open (audit F-0011). Every setter the
// project page gets is bound to the project it was drawn for: while that project is open the change is applied to it,
// and afterwards it is applied to that project's saved copy on disk. It never lands in the other project.

/** One opening of a project. Its folder is null until the first save. */
export type ProjectOwner = { id: number; path: string | null };
export type ProjectChange = { field: string; value: unknown };

export type LateResultsDeps = {
  /** Applies the changes to the saved project in this folder, in order. */
  writeSaved: (folder: string, changes: ProjectChange[]) => Promise<void>;
  onSaved: (folder: string) => void;
  onLost: (folder: string | null, error?: unknown) => void;
};

type Live = (value: any) => void;

const key = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** True when a shot or a reference card says something is still being made for it. */
export const hasPendingWork = (items: object[]): boolean => items.some((item) => Object.entries(item).some(([name, value]) => name.startsWith('isGenerating') && value === true));

let projectChanges = 0;
/** Goes up each time another project is opened or this one closed. A loop that sends paid requests notes it and stops when it moves. */
export const projectSerial = (): number => projectChanges;

/** For work outside the project page: gives an "add to the Media Bin" tied to the project that is open now. */
export const mediaKeeper: { bind?: () => (item: unknown) => void } = {};

export const createLateResults = (deps: LateResultsDeps) => {
  let opened = 0;
  let current: ProjectOwner = { id: opened, path: null };
  let held = false;
  const waiting: Array<{ owner: ProjectOwner; change: ProjectChange; live: Live }> = [];
  const queued = new Map<string, { folder: string; changes: Array<ProjectChange & { live: Live }> }>();
  const writing = new Map<string, Promise<void>>();

  const isOpen = (owner: ProjectOwner) => owner === current || Boolean(owner.path && current.path && key(owner.path) === key(current.path));

  const drain = (id: string): Promise<void> => {
    const busy = writing.get(id);
    if (busy) return busy;
    const run = (async () => {
      // Changes that arrive together are written in one save.
      await Promise.resolve();
      for (let entry = queued.get(id); entry; entry = queued.get(id)) {
        queued.delete(id);
        // Opened again meanwhile: the open copy takes them.
        if (current.path && key(current.path) === id) { entry.changes.forEach((change) => change.live(change.value)); continue; }
        try {
          await deps.writeSaved(entry.folder, entry.changes.map(({ field, value }) => ({ field, value })));
          deps.onSaved(entry.folder);
        } catch (error) {
          deps.onLost(entry.folder, error);
        }
      }
    })().finally(() => { writing.delete(id); });
    writing.set(id, run);
    return run;
  };

  const deliver = (owner: ProjectOwner, change: ProjectChange, live: Live) => {
    if (held) { waiting.push({ owner, change, live }); return; }
    if (isOpen(owner)) { live(change.value); return; }
    if (!owner.path) { deps.onLost(null); return; }
    const id = key(owner.path);
    const entry = queued.get(id) || { folder: owner.path, changes: [] };
    entry.changes.push({ ...change, live });
    queued.set(id, entry);
    void drain(id);
  };

  return {
    owner: () => current,
    /** Another project is being opened, or this one closed. */
    moveTo: (path: string | null): ProjectOwner => { opened += 1; projectChanges += 1; current = { id: opened, path }; return current; },
    /** The open project got its folder, or was saved under another one: it is the same project. */
    named: (path: string) => { current.path = path; },
    /** While the open project is being saved and left, arriving results wait, so none lands between the two. */
    hold: () => { held = true; },
    release: () => {
      held = false;
      waiting.splice(0).forEach((item) => deliver(item.owner, item.change, item.live));
    },
    /** Resolves when nothing is being written to this folder any more (or, without a folder, to any). */
    flush: async (path?: string): Promise<void> => {
      if (path) { await writing.get(key(path)); return; }
      while (writing.size) await Promise.all([...writing.values()]);
    },
    bind: <T extends (value: any) => void>(owner: ProjectOwner, field: string, live: T): T => (
      ((value: unknown) => deliver(owner, { field, value }, live)) as T
    ),
  };
};

export type LateResults = ReturnType<typeof createLateResults>;
