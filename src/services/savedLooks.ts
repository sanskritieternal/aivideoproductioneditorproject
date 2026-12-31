/**
 * Saved looks (APP-1103). A "look" is the art style text plus the film look of a project. The owner can keep a look under a name and use it
 * again in any project, and the last five looks that were used are remembered without asking ("Recent looks"). Kept on this computer only.
 * A film look that was locked in the project is saved unlocked, so a look picked later can still be edited.
 */
import { isFilmLookEmpty, normalizeFilmLook, type FilmLookSettings } from './filmLook.ts';

export type Look = { visualStyle: string; filmLook: FilmLookSettings };
export type NamedLook = { id: string; name: string; look: Look; savedAt: string; image?: string };
export type RecentLook = { look: Look; usedAt: string };

export const NAMED_LOOKS_KEY = 'saved_looks_v1';
export const RECENT_LOOKS_KEY = 'recent_looks_v1';
export const MAX_RECENT_LOOKS = 5;
export const MAX_NAMED_LOOKS = 100;
const MAX_NAME_LENGTH = 60;
const MAX_STYLE_LENGTH = 2000;

type StoreLike = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): StoreLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** Cleans a look for keeping: trimmed art style, film look normalised and unlocked. */
export const cleanLook = (look: { visualStyle?: string; filmLook?: FilmLookSettings | null }): Look => {
  const filmLook = normalizeFilmLook(look.filmLook);
  delete filmLook.locked;
  delete filmLook.lockedPrompt;
  return { visualStyle: String(look.visualStyle || '').trim().slice(0, MAX_STYLE_LENGTH), filmLook: isFilmLookEmpty(filmLook) ? {} : filmLook };
};

export const isLookEmpty = (look: { visualStyle?: string; filmLook?: FilmLookSettings | null }): boolean => {
  const clean = cleanLook(look);
  return !clean.visualStyle && isFilmLookEmpty(clean.filmLook);
};

/** The same look gives the same key, whatever the order of its fields. */
export const lookKey = (look: { visualStyle?: string; filmLook?: FilmLookSettings | null }): string => {
  const clean = cleanLook(look);
  const film = clean.filmLook;
  return JSON.stringify([clean.visualStyle.toLowerCase(), film.primaryId || '', film.secondaryId || '', film.secondaryShare ?? '', [...(film.layerIds || [])].sort(), film.intensity ?? '', Boolean(film.sceneAdapt)]);
};

const readList = <T,>(store: StoreLike | null, key: string, ok: (value: unknown) => value is T): T[] => {
  try {
    const parsed = JSON.parse(store?.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter(ok) : [];
  } catch { return []; }
};
const isNamed = (value: unknown): value is NamedLook => Boolean(value) && typeof (value as NamedLook).id === 'string' && typeof (value as NamedLook).name === 'string' && typeof (value as NamedLook).look === 'object' && (value as NamedLook).look !== null;
const isRecent = (value: unknown): value is RecentLook => Boolean(value) && typeof (value as RecentLook).look === 'object' && (value as RecentLook).look !== null;
const write = (store: StoreLike | null, key: string, value: unknown) => { try { store?.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: the look is simply not kept */ } };

/** The Images page kept its own styles apart (audit WP-45). They are copied into the looks once; the old list is left as it was. */
const OWN_STYLES_KEY = 'custom_style_presets';
const OWN_STYLES_ADDED_KEY = 'saved_looks_styles_added_v1';
type OwnStyle = { id: string; label: string; prompt: string; image?: string };
const isOwnStyle = (value: unknown): value is OwnStyle => Boolean(value) && typeof (value as OwnStyle).id === 'string' && typeof (value as OwnStyle).label === 'string' && typeof (value as OwnStyle).prompt === 'string';

/** A name no other look has, so that nothing is replaced by surprise. */
const freeName = (name: string, taken: NamedLook[], first: string): string => {
  const used = new Set(taken.map((entry) => entry.name.toLowerCase()));
  const base = name.trim().slice(0, MAX_NAME_LENGTH - 10) || 'Style';
  if (!used.has(base.toLowerCase())) return base;
  let next = `${base}${first}`;
  for (let i = 2; used.has(next.toLowerCase()); i += 1) next = `${base} ${i}`;
  return next;
};

const addOwnStylesOnce = (store: StoreLike | null) => {
  try { if (!store || store.getItem(OWN_STYLES_ADDED_KEY)) return; } catch { return; }
  const old = readList(store, OWN_STYLES_KEY, isOwnStyle);
  if (!old.length) return;
  const all = readList(store, NAMED_LOOKS_KEY, isNamed);
  for (const style of old) {
    all.push({ id: style.id, name: freeName(style.label, all, ' (style)'), look: cleanLook({ visualStyle: style.prompt }), savedAt: new Date().toISOString(), ...(style.image ? { image: style.image } : {}) });
  }
  write(store, NAMED_LOOKS_KEY, all);
  write(store, OWN_STYLES_ADDED_KEY, true);
};

export const listNamedLooks = (store: StoreLike | null = defaultStore()): NamedLook[] => {
  addOwnStylesOnce(store);
  return readList(store, NAMED_LOOKS_KEY, isNamed).map((entry) => ({ ...entry, look: cleanLook(entry.look) }));
};

/** A style added on the Images page: a new look under a free name, with its picture. */
export const addOwnStyle = (name: string, prompt: string, image: string, store: StoreLike | null = defaultStore()): NamedLook => {
  const all = listNamedLooks(store);
  const entry: NamedLook = { id: `custom-${Date.now().toString(36)}-${all.length}`, name: freeName(name, all, ' 2'), look: cleanLook({ visualStyle: prompt }), savedAt: new Date().toISOString(), ...(image ? { image } : {}) };
  write(store, NAMED_LOOKS_KEY, [...all, entry]);
  return entry;
};

export type SaveLookResult = { ok: true; entry: NamedLook; replaced: boolean } | { ok: false; reason: string };

/** Keeps the look under a name. The same name (any capitals) replaces the older look under it. An empty look is not kept. */
export const saveNamedLook = (name: string, look: { visualStyle?: string; filmLook?: FilmLookSettings | null }, store: StoreLike | null = defaultStore(), now: () => Date = () => new Date()): SaveLookResult => {
  const cleanName = String(name || '').trim().slice(0, MAX_NAME_LENGTH);
  if (!cleanName) return { ok: false, reason: 'Give the look a name.' };
  if (isLookEmpty(look)) return { ok: false, reason: 'This project has no art style or film look to save yet.' };
  const all = listNamedLooks(store);
  const existing = all.find((entry) => entry.name.toLowerCase() === cleanName.toLowerCase());
  if (!existing && all.length >= MAX_NAMED_LOOKS) return { ok: false, reason: `You can keep ${MAX_NAMED_LOOKS} looks. Delete one first.` };
  const entry: NamedLook = { id: existing?.id || `look-${now().getTime().toString(36)}-${all.length}`, name: cleanName, look: cleanLook(look), savedAt: now().toISOString(), ...(existing?.image ? { image: existing.image } : {}) };
  write(store, NAMED_LOOKS_KEY, existing ? all.map((item) => (item.id === existing.id ? entry : item)) : [...all, entry]);
  return { ok: true, entry, replaced: Boolean(existing) };
};

export const deleteNamedLook = (id: string, store: StoreLike | null = defaultStore()): void => {
  write(store, NAMED_LOOKS_KEY, listNamedLooks(store).filter((entry) => entry.id !== id));
};

export const listRecentLooks = (store: StoreLike | null = defaultStore()): RecentLook[] =>
  readList(store, RECENT_LOOKS_KEY, isRecent).map((entry) => ({ ...entry, look: cleanLook(entry.look) })).filter((entry) => !isLookEmpty(entry.look)).slice(0, MAX_RECENT_LOOKS);

/** Remembers a look that was used: newest first, the same look is moved to the front, at most five. An empty look is ignored. */
export const recordRecentLook = (look: { visualStyle?: string; filmLook?: FilmLookSettings | null }, store: StoreLike | null = defaultStore(), now: () => Date = () => new Date()): RecentLook[] => {
  if (isLookEmpty(look)) return listRecentLooks(store);
  const key = lookKey(look);
  const next = [{ look: cleanLook(look), usedAt: now().toISOString() }, ...listRecentLooks(store).filter((entry) => lookKey(entry.look) !== key)].slice(0, MAX_RECENT_LOOKS);
  write(store, RECENT_LOOKS_KEY, next);
  return next;
};

/** A short line for a look: the art style (cut at 40 letters) and the film look. */
export const describeLook = (look: Look, describeFilm: (settings: FilmLookSettings) => string): string => {
  const style = look.visualStyle.length > 40 ? `${look.visualStyle.slice(0, 40)}…` : look.visualStyle;
  const film = isFilmLookEmpty(look.filmLook) ? '' : describeFilm(look.filmLook);
  return [style, film].filter(Boolean).join(' · ') || 'Empty look';
};
