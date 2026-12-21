// The Library the app ships with: a snapshot of the old generator folder (niches, structures, visual styles, extras),
// made by scripts/build-script-generator-seed.mjs. It is written once, the first time the Library is opened and nothing was
// ever imported, so a fresh install is not blank. Items the user already made stay as they are (the import never overwrites
// an item that was edited or made by hand). Later imports from the old folder still work and never undo edits.
import { applyImportBundle, type ImportBundle } from './importers.ts';
import type { ScriptGenStore } from './store.ts';

export const SEED_LABEL = 'Built into the app';

const running = new WeakMap<ScriptGenStore, Promise<boolean>>();

/** Loads the built-in Library if nothing was ever imported. Returns true when it wrote anything. Several pages asking at once share one run. */
export const seedLibraryIfEmpty = (store: ScriptGenStore, loadSeed?: () => Promise<ImportBundle>): Promise<boolean> => {
  const existing = running.get(store);
  if (existing) return existing;
  const job = seedNow(store, loadSeed).finally(() => { running.delete(store); });
  running.set(store, job);
  return job;
};

/**
 * A Library seeded before 3.2.175 holds the styles without their written look lines, and the seed is never read again once any import
 * record exists. This adds the lines to those styles, once. It only adds a missing field: nothing the user typed is changed, an edited
 * style stays edited, and a style that is not in the shipped snapshot (made by hand) is left alone. Returns how many styles got lines.
 */
export const fillVariationLinesIfNeeded = async (store: ScriptGenStore, loadSeed?: () => Promise<ImportBundle>): Promise<number> => {
  const settings = await store.getSettings();
  if (settings.variationLinesFilled) return 0;
  const styles = await store.styles.list();
  const needing = styles.filter((style) => !style.variationLines || Object.keys(style.variationLines).length === 0);
  let filled = 0;
  if (needing.length) {
    const bundle = loadSeed ? await loadSeed() : ((await import('./seed/librarySeed.json')) as { default: ImportBundle }).default;
    const shipped = new Map(bundle.styles.map((style) => [style.id, style]));
    for (const style of needing) {
      const lines = shipped.get(style.id)?.variationLines;
      if (!lines || Object.keys(lines).length === 0) continue;
      await store.styles.put({ ...style, variationLines: lines, variationIds: style.variationIds?.length ? style.variationIds : shipped.get(style.id)!.variationIds });
      filled += 1;
    }
  }
  await store.saveSettings({ ...(await store.getSettings()), variationLinesFilled: true });
  return filled;
};

/** The niches the app ships for cinematic genres (C-035, APP-536); each has rules, camera notes and a default structure of its own. */
export const CINEMATIC_GENRE_IDS = ['Horror', 'Thriller', 'Romance', 'Comedy', 'Action', 'Mystery', 'Music_Video', 'Anime'];

/**
 * A Library seeded before the cinematic genres has none of them, and the seed is never read again once an import record exists. This adds the
 * genre niches and their structures that are missing, once. It never changes or replaces an item with the same id (the person may have written
 * their own Horror), and a Library with no niches (emptied by hand) is left empty. Returns how many niches and structures were added.
 */
export const addCinematicGenresIfNeeded = async (store: ScriptGenStore, loadSeed?: () => Promise<ImportBundle>): Promise<{ niches: number; structures: number }> => {
  const settings = await store.getSettings();
  if (settings.cinematicGenresAdded) return { niches: 0, structures: 0 };
  const added = { niches: 0, structures: 0 };
  const existingNiches = await store.niches.list();
  if (settings.imports.length > 0 && existingNiches.length > 0) {
    const bundle = loadSeed ? await loadSeed() : ((await import('./seed/librarySeed.json')) as { default: ImportBundle }).default;
    const haveNiche = new Set(existingNiches.map((niche) => niche.id));
    const haveStructure = new Set((await store.structures.list()).map((structure) => structure.id));
    const niches = bundle.niches.filter((niche) => CINEMATIC_GENRE_IDS.includes(niche.id) && !haveNiche.has(niche.id));
    const wanted = new Set(niches.map((niche) => niche.defaultStructureId));
    for (const structure of bundle.structures.filter((entry) => wanted.has(entry.id) && !haveStructure.has(entry.id))) { await store.structures.put(structure); added.structures += 1; }
    for (const niche of niches) { await store.niches.put(niche); added.niches += 1; }
  }
  await store.saveSettings({ ...(await store.getSettings()), cinematicGenresAdded: true });
  return added;
};

/** Adds the ready-made social extras (socialExtras.ts) once to a Library that was made before them. An extra with the same id is left as it is. */
export const addSocialExtrasIfNeeded = async (store: ScriptGenStore): Promise<number> => {
  const settings = await store.getSettings();
  if (settings.socialExtrasAdded) return 0;
  const { SOCIAL_EXTRAS } = await import('./socialExtras.ts');
  const have = new Set((await store.extras.list()).map((extra) => extra.id.toLowerCase()));
  let added = 0;
  for (const extra of SOCIAL_EXTRAS) { if (!have.has(extra.id)) { await store.extras.put(extra); added += 1; } }
  await store.saveSettings({ ...(await store.getSettings()), socialExtrasAdded: true });
  return added;
};

const seedNow = async (store: ScriptGenStore, loadSeed?: () => Promise<ImportBundle>): Promise<boolean> => {
  const settings = await store.getSettings();
  if (settings.imports.length > 0) return false;
  const bundle = loadSeed ? await loadSeed() : ((await import('./seed/librarySeed.json')) as { default: ImportBundle }).default;
  const result = await applyImportBundle(store, bundle);
  const after = await store.getSettings();
  await store.saveSettings({ ...after, imports: [{ at: new Date().toISOString(), folder: SEED_LABEL, counts: result.counts, skipped: result.skipped, warnings: bundle.warnings }, ...after.imports].slice(0, 20) });
  return true;
};
