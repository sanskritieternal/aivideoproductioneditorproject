// Storage: export everything the Script Generator keeps as one JSON file, and restore it. Also the model test and the name of the
// run backup made before "Redo all with AI". Plain functions only (they run under node's test runner).

import { channelsOf } from './channels.ts';
import type { ScriptGenStore } from './store.ts';
import { topicTypesOf } from './topics.ts';
import { readWordLists, restoreListsFromBackup } from '../services/wordRulesStore.ts';
import type { WordLists } from '../services/wordRules.ts';
import type { ExtraDefinition, MusicStyle, Niche, Run, ScriptGenSettings, Stamped, Structure, VisualStyle } from './types.ts';

export const BACKUP_KIND = 'script-generator-backup';

export type BackupFile = {
  kind: typeof BACKUP_KIND;
  version: 1;
  exportedAt: string;
  settings: ScriptGenSettings | null;
  niches: Niche[];
  structures: Structure[];
  styles: VisualStyle[];
  extras: ExtraDefinition[];
  /** Added later; a backup made before it has none. */
  music?: MusicStyle[];
  runs: Run[];
  /** The word rule lists per model (plan 105); a backup made without any has none. */
  wordLists?: WordLists;
};

export const makeBackup = async (store: ScriptGenStore, now: Date = new Date()): Promise<BackupFile> => ({
  kind: BACKUP_KIND,
  version: 1,
  exportedAt: now.toISOString(),
  settings: await store.getSettings(),
  niches: await store.niches.list(),
  structures: await store.structures.list(),
  styles: await store.styles.list(),
  extras: await store.extras.list(),
  music: await store.music.list(),
  runs: await store.runs.list(),
  ...(Object.keys(readWordLists()).length ? { wordLists: readWordLists() } : {}),
});

export const backupFileName = (now: Date = new Date()): string => `script-generator-backup-${now.toISOString().slice(0, 10)}.json`;

export const backupText = (backup: BackupFile): string => JSON.stringify(backup, null, 2);

const isStamped = (value: unknown): value is Stamped => {
  const item = value as Partial<Stamped> | null;
  return Boolean(item) && typeof item === 'object' && typeof item!.id === 'string' && item!.id.length > 0 && typeof item!.name === 'string';
};

/** Reads a backup file's text. Throws a plain sentence when it is not a backup of this generator. */
export const parseBackup = (text: string): BackupFile => {
  let data: Partial<BackupFile> | null;
  try { data = JSON.parse(text) as Partial<BackupFile>; } catch { throw new Error('This file is not a backup (it is not readable JSON).'); }
  if (!data || data.kind !== BACKUP_KIND) throw new Error('This file is not a Script Generator backup.');
  const list = <T extends Stamped>(value: unknown): T[] => (Array.isArray(value) ? value.filter(isStamped) as T[] : []);
  return {
    kind: BACKUP_KIND,
    version: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    settings: data.settings && typeof data.settings === 'object' ? data.settings : null,
    niches: list<Niche>(data.niches),
    structures: list<Structure>(data.structures),
    styles: list<VisualStyle>(data.styles),
    extras: list<ExtraDefinition>(data.extras),
    music: list<MusicStyle>(data.music),
    runs: list<Run>(data.runs),
    ...(data.wordLists && typeof data.wordLists === 'object' ? { wordLists: data.wordLists } : {}),
  };
};

export type RestoreResult = {
  restored: { niches: number; structures: number; styles: number; extras: number; music: number; runs: number; variations: number; channels: number; topics: number };
  /** Names of items left as they are because they were edited in the app and differ from the backup. */
  kept: string[];
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Puts a backup back. An item you edited or made in the app, and every run, is left alone when it differs from the backup,
 * unless `overwrite` is set. An item that is already the same is not counted.
 */
export const restoreBackup = async (store: ScriptGenStore, backup: BackupFile, options: { overwrite?: boolean } = {}): Promise<RestoreResult> => {
  const restored = { niches: 0, structures: 0, styles: 0, extras: 0, music: 0, runs: 0, variations: 0, channels: 0, topics: 0 };
  const kept: string[] = [];
  const apply = async <T extends Stamped>(items: T[], repo: { get: (id: string) => Promise<T | null>; put: (item: T) => Promise<void> }, key: keyof typeof restored, isRun = false) => {
    for (const item of items) {
      const existing = await repo.get(item.id);
      if (existing && same(existing, item)) continue;
      if (existing && !options.overwrite && (isRun || existing.edited || existing.origin === 'user')) { kept.push(existing.name); continue; }
      await repo.put(item);
      restored[key] += 1;
    }
  };
  await apply(backup.niches, store.niches, 'niches');
  await apply(backup.structures, store.structures, 'structures');
  await apply(backup.styles, store.styles, 'styles');
  await apply(backup.extras, store.extras, 'extras');
  await apply(backup.music ?? [], store.music, 'music');
  await apply(backup.runs, store.runs, 'runs', true);
  if (backup.settings) {
    const settings = await store.getSettings();
    const known = new Set(settings.variations.map((variation) => variation.id));
    for (const variation of backup.settings.variations ?? []) {
      if (known.has(variation.id) && !options.overwrite) continue;
      settings.variations = [...settings.variations.filter((existing) => existing.id !== variation.id), variation];
      restored.variations += 1;
    }
    for (const [from, to] of Object.entries(backup.settings.presetAliases ?? {})) {
      if (typeof to !== 'string' || (settings.presetAliases?.[from] && !options.overwrite)) continue;
      settings.presetAliases = { ...(settings.presetAliases ?? {}), [from]: to };
    }
    // The person's own topic types, topics and default setups. A type that is there already gets the topics it does not have.
    if (backup.settings.topicTypes?.length) {
      const types = [...topicTypesOf(settings)];
      for (const type of backup.settings.topicTypes) {
        const at = types.findIndex((entry) => entry.id === type.id);
        if (at < 0) { types.push(type); restored.topics += type.topics.length; continue; }
        const missing = type.topics.filter((topic) => !types[at].topics.includes(topic));
        if (!missing.length) continue;
        const details = Object.fromEntries(missing.flatMap((topic) => (type.details?.[topic] ? [[topic, type.details[topic]]] : [])));
        types[at] = { ...types[at], topics: [...types[at].topics, ...missing], details: { ...(types[at].details ?? {}), ...details } } as typeof types[number];
        restored.topics += missing.length;
      }
      settings.topicTypes = types;
    }
    for (const [niche, setup] of Object.entries(backup.settings.nicheSetups ?? {})) {
      if (settings.nicheSetups?.[niche] && !options.overwrite) continue;
      settings.nicheSetups = { ...(settings.nicheSetups ?? {}), [niche]: setup };
    }
    const channels = channelsOf(settings);
    for (const channel of channelsOf(backup.settings)) {
      const at = channels.findIndex((entry) => entry.id === channel.id);
      if (at >= 0 && same(channels[at], channel)) continue;
      if (at >= 0 && !options.overwrite) { kept.push(channel.name); continue; }
      if (at >= 0) channels[at] = channel; else channels.push(channel);
      restored.channels += 1;
    }
    if (channels.length) settings.channels = channels;
    if (backup.music?.length) settings.musicSeeded = true;
    if (options.overwrite) {
      if (backup.settings.frameRules) settings.frameRules = backup.settings.frameRules;
      if (typeof backup.settings.backupBeforeRedo === 'boolean') settings.backupBeforeRedo = backup.settings.backupBeforeRedo;
    }
    await store.saveSettings(settings);
  }
  restoreListsFromBackup(backup.wordLists, options.overwrite);
  return { restored, kept };
};

export const restoreSummary = (result: RestoreResult): string => {
  const r = result.restored;
  const total = r.niches + r.structures + r.styles + r.extras + r.music + r.runs + r.variations + r.channels + r.topics;
  const parts = [`${r.niches} niches`, `${r.structures} structures`, `${r.styles} styles`, `${r.extras} extras`, `${r.music} music styles`, `${r.runs} runs`, `${r.variations} variations`, `${r.channels} channels`, `${r.topics} topics`];
  const left = result.kept.length ? ` ${result.kept.length} you had edited were left alone: ${result.kept.slice(0, 5).join(', ')}${result.kept.length > 5 ? '…' : ''}.` : '';
  return `Restored ${total} item(s): ${parts.join(', ')}.${left}`;
};

// ---- the model test ---------------------------------------------------------------------------------------------------

export type AskJson = (prompt: string, schema: Record<string, unknown>) => Promise<string>;
export type ModelTestResult = { ok: boolean; ms: number; text: string };

/** One tiny request through the same call the wizard steps use. Never throws; the result says ok or failed and how long it took. */
export const testModel = async (ask: AskJson, clock: () => number = () => Date.now()): Promise<ModelTestResult> => {
  const start = clock();
  try {
    const answer = await ask('Reply with the JSON {"ok": true}.', { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok'] });
    const ms = clock() - start;
    let parsed: unknown = null;
    try { parsed = JSON.parse(answer); } catch { parsed = null; }
    return parsed && typeof parsed === 'object'
      ? { ok: true, ms, text: 'The model answered.' }
      : { ok: false, ms, text: 'The model answered, but not with JSON.' };
  } catch (error) {
    return { ok: false, ms: clock() - start, text: error instanceof Error ? error.message : String(error) };
  }
};

export const secondsText = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

/** The backup copy of a run is named "X backup" (kept inside the 70 character name limit). */
export const BACKUP_SUFFIX = 'backup';
