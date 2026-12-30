import { useSyncExternalStore } from 'react';
import { notify } from './appDialogs.ts';
import { cleanBrandKits, findBrandKit, type BrandAsset, type BrandKit } from './brandKits';

// One list of brand kits for the whole app, read from the app's data folder. Pages subscribe to
// it, and the player reads the kit of the open project from here without each page passing it down.

type State = { kits: BrandKit[]; loaded: boolean; activeId: string | null };
let state: State = { kits: [], loaded: false, activeId: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const api = () => (typeof window !== 'undefined' ? window.electron?.brandKits : undefined);

/** Brand kits keep files on disk, so they need the desktop app. */
export const brandKitsAvailable = () => Boolean(api());

let loading: Promise<BrandKit[]> | null = null;
let saveTicket = 0;
export const loadBrandKits = (force = false): Promise<BrandKit[]> => {
  if (!force && state.loaded) return Promise.resolve(state.kits);
  if (!force && loading) return loading;
  const bridge = api();
  if (!bridge) { set({ loaded: true }); return Promise.resolve([]); }
  loading = bridge.load()
    .then((result) => {
      const kits = cleanBrandKits(result?.kits);
      if (result?.damaged) notify('The brand kit list is damaged and could not be read. The old file and its logos are kept; new kits are saved beside them.', { tone: 'warning', key: 'brand-kits' });
      set({ kits, loaded: true });
      return kits;
    })
    .catch(() => { set({ loaded: true }); return state.kits; })
    .finally(() => { loading = null; });
  return loading;
};

/** Shows the change at once, then keeps what the app actually stored. */
export const saveBrandKits = async (kits: BrandKit[]): Promise<{ ok: boolean; error?: string }> => {
  const bridge = api();
  if (!bridge) return { ok: false, error: 'Brand kits are available in the desktop app only.' };
  const before = state.kits;
  // A slider sends many saves in a row: only the newest answer may replace what is shown.
  const ticket = (saveTicket += 1);
  set({ kits: cleanBrandKits(kits) });
  try {
    const result = await bridge.save({ kits });
    if (ticket !== saveTicket) return { ok: true };
    if (!result?.ok) { set({ kits: before }); return { ok: false, error: result?.error || 'The brand kits could not be saved.' }; }
    set({ kits: cleanBrandKits(result.kits) });
    return { ok: true };
  } catch (error) {
    if (ticket === saveTicket) set({ kits: before });
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

/** Opens a file dialog and copies the chosen file into the kit. Resolves to null when cancelled. */
export const importBrandAsset = async (kitId: string, slot: string): Promise<BrandAsset | null> => {
  const bridge = api();
  if (!bridge) throw new Error('Brand kits are available in the desktop app only.');
  const result = await bridge.importAsset({ kitId, slot });
  if (!result?.ok) throw new Error(result?.error || 'The file could not be added.');
  return result.canceled || !result.asset ? null : result.asset;
};

/** The kit of the project that is open, by id. The player shows this kit's logos. */
export const setActiveBrandKitId = (id: string | null | undefined) => {
  const next = id || null;
  if (next !== state.activeId) set({ activeId: next });
  if (next && !state.loaded) void loadBrandKits();
};

const getState = () => state;
export const useBrandKits = () => {
  const current = useSyncExternalStore(subscribe, getState, getState);
  return { kits: current.kits, loaded: current.loaded, available: brandKitsAvailable() };
};
export const useActiveBrandKit = (): BrandKit | null => {
  const current = useSyncExternalStore(subscribe, getState, getState);
  return findBrandKit(current.kits, current.activeId);
};
