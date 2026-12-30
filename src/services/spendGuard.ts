/**
 * A ceiling on how many paid generations the app starts, so a batch, a queue or an agent cannot run up a bill unnoticed.
 *
 * The app does not know what a provider charges, so the limits are in ITEMS (one image, one clip) and, when the user
 * has typed a price per item for a provider (batchEstimate.pricePerItem), also in the user's own cost unit. A limit of 0
 * means no limit, which is the default: nothing changes until the user (or an agent, with the user's approval) sets one.
 *
 *   maxItemsPerRun      one batch / queue run
 *   maxItemsPerSession  everything since the editor was opened
 *   maxCost             session total in the user's price unit; counts only items from providers with a typed price
 */
import { listedPricePerItem, pricePerItem, type EstimateStore } from './batchEstimate.ts';
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';

export type SpendSettings = { maxItemsPerRun: number; maxItemsPerSession: number; maxCost: number };
export const NO_LIMIT: SpendSettings = { maxItemsPerRun: 0, maxItemsPerSession: 0, maxCost: 0 };
export const SPEND_SETTINGS_KEY = 'spend_guard_v1';

// One shape (not a union): the project builds without strictNullChecks, where a union of literals does not narrow.
export type SpendDecision = { ok: boolean; reason?: string; limit?: 'run' | 'session' | 'cost' | 'price' };

type Store = EstimateStore;
const defaultStore = (): Store | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

const clean = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const getSpendSettings = (store: Store | null = defaultStore()): SpendSettings => {
  try {
    const raw = store?.getItem(SPEND_SETTINGS_KEY);
    if (!raw) return { ...NO_LIMIT };
    const data = JSON.parse(raw) as Partial<SpendSettings>;
    return { maxItemsPerRun: Math.floor(clean(data.maxItemsPerRun)), maxItemsPerSession: Math.floor(clean(data.maxItemsPerSession)), maxCost: clean(data.maxCost) };
  } catch {
    return { ...NO_LIMIT };
  }
};

export const setSpendSettings = (patch: Partial<SpendSettings>, store: Store | null = defaultStore()): SpendSettings => {
  const next = { ...getSpendSettings(store), ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, k === 'maxCost' ? clean(v) : Math.floor(clean(v))])) } as SpendSettings;
  try { store?.setItem(SPEND_SETTINGS_KEY, JSON.stringify(next)); } catch { /* storage blocked: kept for this session by the caller */ }
  return next;
};

/** Running totals since the editor opened. */
const session = { items: 0, cost: 0 };
/** Models with no known price that the person allowed to run under a money limit, until the editor is closed. */
const allowedUnpriced = new Set<string>();

/** Runs on this computer or a free service: nothing to count. */
const FREE = new Set(['edge', 'windows', 'local', 'comfyui', 'drawthings', 'kokoro', 'whisper']);

type Asker = (question: string) => Promise<boolean>;
let asker: Asker | null = null;
const pending = new Map<string, Promise<boolean>>();
/** The window that asks about a model with no price (App.tsx). Tests and headless code leave it unset. */
export const setSpendAsker = (next: Asker | null) => { asker = next; pending.clear(); };
/** Asks once per model however many renders are waiting; a yes lets that model run until the editor is closed. */
const askOnce = (provider: string): Promise<boolean> => {
  if (!asker) return Promise.resolve(false);
  let answer = pending.get(provider);
  if (!answer) {
    answer = asker(`A spending limit is set, and the price of ${provider || 'this model'} is not known, so it cannot be counted. Run it anyway until the editor is closed?`)
      .catch(() => false)
      .then((yes) => { pending.delete(provider); if (yes) allowedUnpriced.add(provider); return yes; });
    pending.set(provider, answer);
  }
  return answer;
};

/** The price of one item: the one the person typed, else the app's price list. Null when neither knows the model. */
export const spendPrice = (provider: string | undefined, store: Store | null = defaultStore()): number | null => {
  if (!provider?.trim()) return null;
  if (FREE.has(provider.trim().toLowerCase())) return 0;
  const typed = pricePerItem(provider, store);
  if (typed !== null) return typed;
  // A model that runs on this computer (or your own server's "Local" entry) sends no bill.
  if (/\blocal\b|comfyui|draw.?things/i.test(provider)) return 0;
  const rates = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];
  return listedPricePerItem(provider, 'image', rates) ?? listedPricePerItem(provider, 'video', rates);
};

export const getSessionSpend = () => ({ ...session });
export const resetSessionSpend = () => { session.items = 0; session.cost = 0; allowedUnpriced.clear(); };
export const allowUnpriced = (provider: string | undefined) => { allowedUnpriced.add(String(provider ?? '')); };

type Request = {
  /** How many paid items this step would start. */
  items?: number;
  /** Provider or route name, used to look up the user's typed price. */
  provider?: string;
  /** Items already started in the current run (the caller keeps this count). */
  runItems?: number;
};

const money = (value: number) => (Math.round(value * 100) / 100).toString();

const decide = (request: Request, store: Store | null): SpendDecision => {
  const settings = getSpendSettings(store);
  const items = Math.max(1, Math.floor(request.items ?? 1));
  if (settings.maxItemsPerRun > 0 && (request.runItems ?? 0) + items > settings.maxItemsPerRun) {
    return { ok: false, limit: 'run', reason: `Stopped: this run reached its limit of ${settings.maxItemsPerRun} paid item${settings.maxItemsPerRun === 1 ? '' : 's'}. Raise the limit to continue.` };
  }
  if (settings.maxItemsPerSession > 0 && session.items + items > settings.maxItemsPerSession) {
    return { ok: false, limit: 'session', reason: `Stopped: ${session.items} paid items have already been started this session, and the limit is ${settings.maxItemsPerSession}. Raise the limit to continue.` };
  }
  // With no provider named only the item limits apply: the shared render behind it names the model and checks the money.
  if (settings.maxCost > 0 && request.provider !== undefined) {
    const price = spendPrice(request.provider, store);
    if (price === null && !allowedUnpriced.has(request.provider)) {
      return { ok: false, limit: 'price', reason: `Stopped: a spending limit is set, and the price of ${request.provider || 'this model'} is not known. Answer the question in the editor, or type its price (Set price per item), then try again.` };
    }
    if (price !== null && session.cost + price * items > settings.maxCost) {
      return { ok: false, limit: 'cost', reason: `Stopped: this would take the session to ${money(session.cost + price * items)}, over the limit of ${money(settings.maxCost)} (using your price per item, else the app's price list).` };
    }
  }
  return { ok: true };
};

/** Would starting these items stay within the limits? Does not record anything. An unknown price also puts the question on screen. */
export const checkSpend = (request: Request = {}, store: Store | null = defaultStore()): SpendDecision => {
  const decision = decide(request, store);
  if (decision.limit === 'price') void askOnce(request.provider!);
  return decision;
};

/** Counts items as started. Call once per submission, after checkSpend allowed it. */
export const recordSpend = (request: Pick<Request, 'items' | 'provider'> = {}, store: Store | null = defaultStore()): void => {
  const items = Math.max(1, Math.floor(request.items ?? 1));
  session.items += items;
  const price = spendPrice(request.provider, store);
  if (price !== null) session.cost += price * items;
};

export const describeSpendStatus = (store: Store | null = defaultStore()) => {
  const settings = getSpendSettings(store);
  return { settings, session: getSessionSpend(), limitsOn: settings.maxItemsPerRun > 0 || settings.maxItemsPerSession > 0 || settings.maxCost > 0 };
};

/**
 * The gate inside a shared paid render: checks the limits, asks about an unknown price when someone is there to answer,
 * then counts the item. Throws the reason when it may not run.
 */
export const takeSpend = async (provider: string, options: { unattended?: boolean; runItems?: number } = {}, store: Store | null = defaultStore()): Promise<void> => {
  const request = { provider, runItems: options.runItems };
  let decision = decide(request, store);
  if (decision.limit === 'price' && !options.unattended && await askOnce(provider)) decision = decide(request, store);
  if (!decision.ok) throw new Error(decision.reason || 'The spending limit stops this request.');
  recordSpend(request, store);
};

/** Task kinds whose items cost provider credits. Analysis, uploads and exports do not. */
const PAID_KINDS = new Set(['image', 'video', 'audio', '3d', 'music', 'voice', 'avatar']);
export const isPaidKind = (kind: string | undefined): boolean => PAID_KINDS.has(String(kind || ''));
