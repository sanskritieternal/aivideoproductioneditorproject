// What a batch is expected to take, to weigh and to cost, shown before it starts.
//
// Time comes from what earlier batches on the same page really took (kept on this machine),
// falling back to a rough default. Disk size comes from per-kind defaults that the user's own
// finished files correct over time. Money uses the price the user typed for the provider; when there is
// none, the app's own price list is used if it knows the model (marked as a rough guide).

import type { CostRate } from '../types.ts';
import { listEndpointChoices } from './customEndpoints.ts';
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';

export type EstimateKind = 'image' | 'video' | 'audio' | '3d' | 'analysis' | 'upload' | 'export' | 'agent' | 'other';

export type EstimateStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
};

const defaultStore = (): EstimateStore | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

/** Seconds one item takes when nothing has been measured yet. */
export const DEFAULT_SECONDS_PER_ITEM: Record<EstimateKind, number> = {
  image: 210, video: 216, audio: 20, '3d': 240, analysis: 30, upload: 20, export: 60, agent: 60, other: 60,
};
/** Bytes one finished item takes on disk when nothing has been measured yet. */
export const DEFAULT_BYTES_PER_ITEM: Record<EstimateKind, number> = {
  image: 2_000_000, video: 12_000_000, audio: 1_500_000, '3d': 20_000_000, analysis: 0, upload: 0, export: 200_000_000, agent: 0, other: 1_000_000,
};
/** Free space kept back for the project file, caches and the system. */
export const DISK_MARGIN_BYTES = 500_000_000;

const timeKey = (page: string) => `studio_batch_seconds_v1:${page}`;
const priceKey = (provider: string) => `studio_batch_price_v1:${provider.trim().toLowerCase()}`;
/** The same key for a model's shown name and its id ("Veo 3.1 HQ", "veo-3.1-hq"), so a typed price is found by either (audit F-0010). */
const plainKey = (provider: string) => priceKey(provider.toLowerCase().replace(/[^a-z0-9]+/g, ''));

const readNumber = (store: EstimateStore | null, key: string): number | null => {
  try {
    const raw = store?.getItem(key);
    const value = raw === null || raw === undefined ? NaN : Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch { return null; }
};

/** Keeps a running average of how long one item took on a page (weights new runs 1 in 3). */
export const recordItemSeconds = (page: string, seconds: number, store: EstimateStore | null = defaultStore()) => {
  if (!store || !Number.isFinite(seconds) || seconds <= 0) return;
  const previous = readNumber(store, timeKey(page));
  const next = previous === null ? seconds : previous * (2 / 3) + seconds * (1 / 3);
  try { store.setItem(timeKey(page), String(Math.round(next * 10) / 10)); } catch { /* storage full or blocked */ }
};

export const recordedItemSeconds = (page: string, store: EstimateStore | null = defaultStore()) => readNumber(store, timeKey(page));

/** The user's price for one item from a provider, in whatever unit they track (credits, dollars). */
export const setPricePerItem = (provider: string, price: number | null, store: EstimateStore | null = defaultStore()) => {
  if (!store || !provider.trim()) return;
  try {
    const text = price === null || !Number.isFinite(price) || price < 0 ? '' : String(price);
    store.setItem(priceKey(provider), text);
    store.setItem(plainKey(provider), text);
  } catch { /* storage full or blocked */ }
};
export const pricePerItem = (provider: string | undefined, store: EstimateStore | null = defaultStore()): number | null => {
  if (!provider || !provider.trim()) return null;
  const raw = store?.getItem(priceKey(provider)) ?? store?.getItem(plainKey(provider));
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');
const DEFAULT_VIDEO_SECONDS = 5;

/**
 * The price of one item from the app's own price list (USD, with the hosted margin), found by the model name shown on the page
 * (for example "Veo 3.1 HQ"). Images are per picture; video is per second times the clip length. Null when no listed model
 * matches. When several do, the dearest wins, so the estimate errs high. Audit D-014.
 */
export const listedPricePerItem = (label: string | undefined, kind: EstimateKind, rates: CostRate[], clipSeconds = DEFAULT_VIDEO_SECONDS): number | null => {
  const wanted = squash(label || '');
  if (wanted.length < 4 || (kind !== 'image' && kind !== 'video')) return null;
  // A model on your own endpoint has its own price, which the list cannot know, even when its name looks like a listed one (plan 106, U4).
  // The pickers and the spending limit name it by its id (ep-…/model), so that counts too (APP-1313).
  if (listEndpointChoices(kind).some((choice) => choice.label === label || choice.id === label)) return null;
  const matches = rates.filter((rate) => {
    if (rate.kind !== kind) return false;
    const name = squash(rate.label || '');
    return name.length >= 4 && (name.includes(wanted) || wanted.includes(name));
  });
  if (!matches.length) return null;
  const prices = matches.map((rate) => (kind === 'video' && rate.unitLabel === 'second' ? rate.unitCost * Math.max(1, clipSeconds) : rate.unitCost));
  return Math.round(Math.max(...prices) * 100) / 100;
};

/** Total of the listed prices for rows that may use different models; rows whose model the list does not know are counted apart. */
export const listedBatchCost = (rows: Array<{ label: string; kind: 'image' | 'video'; seconds?: number }>): { total: number; priced: number; unpriced: number } => {
  const rates = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];
  let total = 0;
  let priced = 0;
  for (const row of rows) {
    const price = listedPricePerItem(row.label, row.kind, rates, row.seconds);
    if (price === null) continue;
    total += price;
    priced += 1;
  }
  return { total: Math.round(total * 100) / 100, priced, unpriced: rows.length - priced };
};

export type BatchEstimate = {
  /** The listed price of each clip, in queue order, when the clips differ in length (APP-933). */
  itemPrices?: number[];
  items: number;
  seconds: number;
  /** True when the time is a default rather than something measured on this machine. */
  secondsIsGuess: boolean;
  bytes: number;
  /** Total price, or null when there is neither a saved price nor a listed one. */
  cost: number | null;
  /** 'saved' = the user's own price per item (their unit); 'listed' = the app's price list, in US dollars and approximate. */
  costSource: 'saved' | 'listed' | null;
  /** The price of one item behind `cost` (same unit), or null when there is none. */
  itemPrice: number | null;
};

export const estimateBatch = (input: { page: string; kind: EstimateKind; items: number; parallel?: number; provider?: string; clipSeconds?: number; /** The length of each clip, one number per item (APP-933): the listed price is then added up clip by clip instead of assuming one length for all. */ itemSeconds?: number[]; store?: EstimateStore | null }): BatchEstimate => {
  const store = input.store === undefined ? defaultStore() : input.store;
  const measured = recordedItemSeconds(input.page, store);
  const perItem = measured ?? DEFAULT_SECONDS_PER_ITEM[input.kind] ?? DEFAULT_SECONDS_PER_ITEM.other;
  const lanes = Math.max(1, Math.floor(input.parallel || 1));
  const saved = pricePerItem(input.provider, store);
  const listed = saved === null ? listedPricePerItem(input.provider, input.kind, [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES], input.clipSeconds) : null;
  const price = saved ?? listed;
  // Clips of different lengths cost different amounts at a per-second price: add each clip's own listed price.
  const perClip = saved === null && input.kind === 'video' && input.itemSeconds && input.itemSeconds.length > 0
    ? input.itemSeconds.slice(0, Math.max(0, input.items)).map((seconds) => listedPricePerItem(input.provider, input.kind, [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES], seconds))
    : null;
  if (perClip && perClip.length > 0 && perClip.every((value): value is number => value !== null)) {
    const total = perClip.reduce((sum, value) => sum + value, 0);
    return {
      items: input.items,
      seconds: Math.round((perItem * input.items) / lanes),
      secondsIsGuess: measured === null,
      bytes: (DEFAULT_BYTES_PER_ITEM[input.kind] ?? 0) * input.items,
      cost: Math.round(total * 100) / 100,
      costSource: 'listed',
      itemPrice: Math.round((total / perClip.length) * 100) / 100,
      itemPrices: perClip,
    };
  }
  return {
    items: input.items,
    seconds: Math.round((perItem * input.items) / lanes),
    secondsIsGuess: measured === null,
    bytes: (DEFAULT_BYTES_PER_ITEM[input.kind] ?? 0) * input.items,
    cost: price === null ? null : Math.round(price * input.items * 100) / 100,
    costSource: saved !== null ? 'saved' : listed !== null ? 'listed' : null,
    itemPrice: price,
  };
};

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1_000_000_000) return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
};

export const formatSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 60) return 'under a minute';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `about ${hours} h ${rest} min` : `about ${hours} h`;
};

export type DiskVerdict = { level: 'ok' | 'tight' | 'short' | 'unknown'; message: string };

/** Compares what the batch needs (plus a margin) with the free space. */
export const checkDisk = (needBytes: number, freeBytes: number | null | undefined): DiskVerdict => {
  if (freeBytes === null || freeBytes === undefined || !Number.isFinite(freeBytes)) return { level: 'unknown', message: '' };
  const needed = needBytes + DISK_MARGIN_BYTES;
  if (freeBytes < needed) {
    return { level: 'short', message: `Only ${formatBytes(freeBytes)} is free on this drive, and this batch needs about ${formatBytes(needBytes)} plus room for the project. It may run out of space partway.` };
  }
  if (freeBytes < needed * 2) {
    return { level: 'tight', message: `${formatBytes(freeBytes)} is free on this drive and this batch needs about ${formatBytes(needBytes)}. It will fit, but not by much.` };
  }
  return { level: 'ok', message: '' };
};

/** The lines shown in the start dialog. */
export const describeEstimate = (estimate: BatchEstimate, currencyHint = ''): string => {
  const parts = [
    `Time: ${formatSeconds(estimate.seconds)}${estimate.secondsIsGuess ? ' (a guess; it improves after the first batch)' : ''}.`,
  ];
  if (estimate.bytes > 0) parts.push(`Disk: about ${formatBytes(estimate.bytes)}.`);
  if (estimate.cost !== null && estimate.costSource === 'listed') parts.push(`Cost: about $${estimate.cost} from the app's price list (a rough guide; your provider's bill decides).`);
  else if (estimate.cost !== null) parts.push(`Cost: about ${estimate.cost}${currencyHint ? ` ${currencyHint}` : ''} at your saved price per item.`);
  return parts.join(' ');
};
