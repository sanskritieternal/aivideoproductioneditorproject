// Where the word lists and the current film's choice are kept (plan 105). The lists are also written to a file in the app's data
// folder, so a lost browser database does not lose them (APP-1043).

import { cleanWordList, mergeRows, writingRuleLines, STARTER_ROWS, type ModelWordList, type WordLists, type WordRulesMode } from './wordRules.ts';
import { readEndpoints } from './customEndpoints.ts';
import { isVeoStudioOnline } from './veoStudioOnline.ts';

export const WORD_LISTS_KEY = 'word_rules_v1';
export const WORD_MODE_KEY = 'word_rules_film_mode_v1';

const storage = (): Storage | null => (typeof window === 'undefined' ? null : window.localStorage);
const listeners = new Set<() => void>();

const parse = (raw: string | null | undefined): WordLists => {
  try {
    const value = JSON.parse(raw || '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(value || {}).map(([id, list]) => [id, cleanWordList(list)]));
  } catch { return {}; }
};

export const readWordLists = (): WordLists => parse(storage()?.getItem(WORD_LISTS_KEY));

/** VEO Studio's hosted and local models start with the starter list (the owner's choice); a list the user saved, even an empty one, wins. */
export const isVeoStudioModelId = (modelId: string): boolean => {
  if (modelId === 'veo-studio-image') return true;
  if (modelId === 'custom-video') {
    try { return JSON.parse(storage()?.getItem('custom_video_adapter_v1') || '{}').protocol === 'veo-studio'; } catch { return false; }
  }
  return readEndpoints().some((endpoint) => modelId.startsWith(endpoint.id) && isVeoStudioOnline(endpoint));
};

export const wordListFor = (modelId: string | null | undefined): ModelWordList => {
  if (!modelId) return { rows: [], writingRules: '' };
  return readWordLists()[modelId] ?? { rows: isVeoStudioModelId(modelId) ? mergeRows([], STARTER_ROWS) : [], writingRules: '' };
};

const persist = (lists: WordLists) => {
  const json = JSON.stringify(lists);
  try { storage()?.setItem(WORD_LISTS_KEY, json); } catch { /* A full store: the file below still has them. */ }
  void (typeof window !== 'undefined' ? window.electron?.wordRules?.save({ lists }) : undefined);
  listeners.forEach((listener) => listener());
};

export const saveWordList = (modelId: string, list: ModelWordList): void => persist({ ...readWordLists(), [modelId]: cleanWordList(list) });

/** Brings the lists back from the file when the browser store has none. */
export const restoreWordLists = async (): Promise<void> => {
  if (storage()?.getItem(WORD_LISTS_KEY)) return;
  const saved = await window.electron?.wordRules?.load();
  if (saved?.lists && Object.keys(saved.lists).length && !storage()?.getItem(WORD_LISTS_KEY)) persist(parse(JSON.stringify(saved.lists)));
};

export const subscribeWordLists = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

// The open film's choice. The project keeps it; this copy lets pages outside Project work follow it.
export const readFilmWordMode = (): WordRulesMode => {
  const value = storage()?.getItem(WORD_MODE_KEY);
  return value === 'send' || value === 'write' || value === 'both' ? value : 'off';
};
export const setFilmWordMode = (mode: WordRulesMode | undefined): void => { try { storage()?.setItem(WORD_MODE_KEY, mode || 'off'); } catch { /* keep the old one */ } };

// The lists the Script Generator's writer is given. A run has no film yet, so this is chosen on the Word rules tab.
export const WORD_WRITER_KEY = 'word_rules_writer_v1';
export type WriterChoice = { image: string; video: string };
export const readWriterChoice = (): WriterChoice => {
  try {
    const value = JSON.parse(storage()?.getItem(WORD_WRITER_KEY) || '{}') as Partial<WriterChoice>;
    return { image: String(value.image || ''), video: String(value.video || '') };
  } catch { return { image: '', video: '' }; }
};
export const saveWriterChoice = (choice: WriterChoice): void => {
  try { storage()?.setItem(WORD_WRITER_KEY, JSON.stringify(choice)); } catch { /* keep the old one */ }
  listeners.forEach((listener) => listener());
};

/** The prompt with the word rules of these models added for the writing AI. */
export const withWritingRules = (prompt: string, modelIds: string[] = Object.values(readWriterChoice())): string => {
  const lines = writingRuleLines(modelIds.filter(Boolean).map((id) => wordListFor(id)));
  return lines.length ? `${prompt}\n\nWord rules for the picture and video models that will make this film — follow them in every line you write:\n${lines.map((line) => `- ${line}`).join('\n')}` : prompt;
};

/** Puts lists from a Library backup back. A list already here is kept unless `overwrite` is set. Returns how many were written. */
export const restoreListsFromBackup = (lists: unknown, overwrite = false): number => {
  const current = readWordLists();
  const added = Object.entries(parse(JSON.stringify(lists ?? {}))).filter(([id]) => overwrite || !current[id]);
  if (added.length) persist({ ...current, ...Object.fromEntries(added) });
  return added.length;
};
