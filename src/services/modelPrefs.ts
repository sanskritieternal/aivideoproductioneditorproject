/**
 * Which registered models the user has switched off, and the pure listing the
 * shared picker and the Models page both use (plan 49, APP-280, phase 2).
 *
 * Switching a model off only hides it from pickers. It never deletes it, never
 * changes a saved project, and a picker always keeps the model that is
 * currently selected visible so an old project still opens as it was saved.
 */
import { isModelStopped } from '../data/modelLifecycle.ts';
import { HOSTED_TEXT_MODELS } from './hostedTextModels.ts';
import {
  MODEL_CAPABILITY_RECORDS,
  describeModelOutputGate,
  describeModelRuntimeAvailability,
  getModelAlias,
  resolveModelAvailability,
  resolveModelOutputGate,
  type ModelCapabilityRecord,
  type ModelEntryPoint,
  type ModelMediaKind,
  type ModelOutputGateStatus,
  type ModelRuntimeAvailability,
  type ModelTask,
} from './modelCapabilityRegistry.ts';
import { getModelProvider, normalizeProviderId } from './modelProviderRegistry.ts';

export const MODEL_PREFS_STORAGE_KEY = 'model_registry_prefs_v1';

export type ModelPrefs = { version: 1; disabled: string[] };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const readModelPrefs = (storage: StorageLike | null = defaultStorage()): ModelPrefs => {
  try {
    const raw = storage?.getItem(MODEL_PREFS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<ModelPrefs> : {};
    const disabled = Array.isArray(parsed.disabled) ? parsed.disabled.filter((key): key is string => typeof key === 'string') : [];
    return { version: 1, disabled: [...new Set(disabled)] };
  } catch {
    return { version: 1, disabled: [] };
  }
};

const listeners = new Set<() => void>();

/** Subscribe to changes made in this window (the Models page and open pickers). */
export const subscribeModelPrefs = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

let cachedSnapshot: ModelPrefs | null = null;

/** Stable snapshot for `useSyncExternalStore`: the same object until prefs change. */
export const getModelPrefsSnapshot = (): ModelPrefs => {
  if (!cachedSnapshot) cachedSnapshot = readModelPrefs();
  return cachedSnapshot;
};

export const setModelEnabled = (key: string, enabled: boolean, storage: StorageLike | null = defaultStorage()): ModelPrefs => {
  const current = readModelPrefs(storage);
  const disabled = new Set(current.disabled);
  if (enabled) disabled.delete(key); else disabled.add(key);
  const next: ModelPrefs = { version: 1, disabled: [...disabled] };
  try { storage?.setItem(MODEL_PREFS_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage blocked: the change lasts for this session only */ }
  cachedSnapshot = next;
  listeners.forEach((listener) => listener());
  return next;
};

export const isModelEnabled = (key: string, prefs: ModelPrefs = getModelPrefsSnapshot()): boolean => !prefs.disabled.includes(key);

export type ModelListOptions = {
  entryPoint?: ModelEntryPoint;
  media?: ModelMediaKind | readonly ModelMediaKind[];
  task?: ModelTask;
  /** Only this provider (any spelling). */
  provider?: string;
  /** Provider ids with a key or setup, used for "ready" and the gate label. */
  configuredProviders?: ReadonlySet<string>;
  prefs?: ModelPrefs;
  /** Keep switched-off models in the list (the Models page does). */
  includeDisabled?: boolean;
  /** Ids that must stay visible even when switched off: the current selection. */
  keepIds?: readonly string[];
  records?: readonly ModelCapabilityRecord[];
};

export type ModelListItem = {
  record: ModelCapabilityRecord;
  /** The id the entry point stores (`aliases[entryPoint][0]`), or the record key without an entry point. */
  id: string;
  label: string;
  providerId: string;
  providerLabel: string;
  enabled: boolean;
  availability: ModelRuntimeAvailability;
  availabilityLabel: string;
  gate: ModelOutputGateStatus;
  gateLabel: string;
};

export const listModels = (options: ModelListOptions = {}): ModelListItem[] => {
  const {
    entryPoint, task, configuredProviders = new Set<string>(), includeDisabled = false, keepIds = [], records = MODEL_CAPABILITY_RECORDS,
  } = options;
  const prefs = options.prefs ?? getModelPrefsSnapshot();
  const media = options.media === undefined ? undefined : Array.isArray(options.media) ? options.media : [options.media as ModelMediaKind];
  const wantedProvider = options.provider ? normalizeProviderId(options.provider) : '';
  const items: ModelListItem[] = [];
  for (const record of records) {
    if (media && !media.includes(record.media)) continue;
    if (entryPoint && !record.entryPoints.includes(entryPoint)) continue;
    if (task && !record.tasks.includes(task)) continue;
    const providerId = normalizeProviderId(record.availability.providerSetting || record.provider) || 'unknown';
    const providerOfRecord = normalizeProviderId(record.provider);
    // "custom" is the whole group of self-hosted connections: the saved video connection and every added endpoint.
    if (wantedProvider && wantedProvider !== providerId && wantedProvider !== providerOfRecord && !(wantedProvider === 'custom' && providerId.startsWith('ep-'))) continue;
    const id = (entryPoint && getModelAlias(record, entryPoint)) || record.key;
    const enabled = isModelEnabled(record.key, prefs);
    if (!enabled && !includeDisabled && !keepIds.includes(id) && !keepIds.includes(record.key)) continue;
    const availability = resolveModelAvailability(record, configuredProviders);
    const gate = resolveModelOutputGate(record, configuredProviders);
    items.push({
      record,
      id,
      label: record.label,
      providerId,
      providerLabel: getModelProvider(providerId)?.label || record.provider,
      enabled,
      availability,
      availabilityLabel: describeModelRuntimeAvailability(availability),
      gate,
      gateLabel: describeModelOutputGate(gate),
    });
  }
  return items;
};

/** Groups list items by provider label, keeping each group in registry order. */
export const groupModelItems = (items: readonly ModelListItem[]): Array<{ providerId: string; providerLabel: string; items: ModelListItem[] }> => {
  const groups = new Map<string, { providerId: string; providerLabel: string; items: ModelListItem[] }>();
  for (const item of items) {
    const group = groups.get(item.providerId) || { providerId: item.providerId, providerLabel: item.providerLabel, items: [] };
    group.items.push(item);
    groups.set(item.providerId, group);
  }
  return [...groups.values()].sort((a, b) => a.providerLabel.localeCompare(b.providerLabel));
};

/** Short note for a picker option, for example "needs setup". Empty when the model is ready. */
/** Audit D-008: a hosted text model id was written from the provider's own list and never run with a real key; the picker says so until it has been. */
export const describeOptionHint = (item: Pick<ModelListItem, 'availability' | 'enabled'> & { record?: Pick<ModelListItem['record'], 'media' | 'verification' | 'provider'> }): string => {
  if (!item.enabled) return 'switched off';
  if (item.availability === 'needs-provider-configuration') return 'needs key';
  if (item.availability === 'needs-local-setup') return 'needs local setup';
  if (item.availability === 'unavailable') return 'unavailable';
  if (item.record && item.record.media === 'text' && item.record.verification === 'not-verified' && item.record.provider in HOSTED_TEXT_MODELS) return 'not tried yet';
  return '';
};

/**
 * True when a workspace should still show this option. Use it to filter a
 * hand-written model list so the Models page switches apply there too.
 * Options the registry does not know, and the current selection, always show.
 */
export const isModelOptionVisible = (
  optionId: string,
  entryPoint: ModelEntryPoint,
  selectedId?: string,
  prefs: ModelPrefs = getModelPrefsSnapshot(),
  records: readonly ModelCapabilityRecord[] = MODEL_CAPABILITY_RECORDS,
): boolean => {
  if (optionId === selectedId) return true;
  // Past its stop date a model leaves every list; a saved project still shows the one it was made with.
  if (isModelStopped(optionId)) return false;
  const record = records.find((item) => item.aliases[entryPoint]?.includes(optionId));
  return !record || isModelEnabled(record.key, prefs);
};
