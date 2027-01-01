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
/** What the person allowed over a limit, so the backstop in a provider layer does not refuse it after all. */
const allowedOver = { items: 0, cost: 0 };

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
export const resetSessionSpend = () => { session.items = 0; session.cost = 0; allowedOver.items = 0; allowedOver.cost = 0; allowedUnpriced.clear(); };
export const getAllowedUnpriced = () => [...allowedUnpriced];
export const allowUnpriced = (provider: string | undefined) => { allowedUnpriced.add(String(provider ?? '')); };

type Request = {
  /** How many paid items this step would start. */
  items?: number;
  /** Provider or route name, used to look up the user's typed price. */
  provider?: string;
  /** Items already started in the current run (the caller keeps this count). */
  runItems?: number;
  /** The project this spend belongs to, when it is not the open one (a background run, plan 109). */
  project?: string;
};

const listeners = new Set<(request: { items: number; provider?: string; cost: number }) => void>();
/** Told about every item counted; a background run window passes them on to the editor window (plan 109). */
export const onSpendRecorded = (listener: (request: { items: number; provider?: string; cost: number }) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** A background run window starts from what the editor window has already counted. */
export const seedSessionSpend = (spent: { items: number; cost: number }) => { session.items = clean(spent?.items); session.cost = clean(spent?.cost); };

const money = (value: number) => (Math.round(value * 100) / 100).toString();

/** One key for a project folder regardless of slash style, trailing slash or letter case (APP-1286). */
export const normalizeSpendPath = (path: string | null | undefined): string =>
  String(path || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** The open project: its own limit (Setup, or the series it came from) counts what was spent on it, across restarts (audit F-0075). */
let openProject = '';
export const setSpendProject = (path: string | null | undefined) => { openProject = normalizeSpendPath(path); };
const projectSpentKey = (project: string) => `studio_spend_project_v1:${project}`;
const legacyBackslashKey = (project: string) => project.replace(/\//g, '\\');
const readStoredProjectSpent = (key: string, store: Store | null): number => {
  const current = clean(store?.getItem(projectSpentKey(key)));
  const legacyKey = legacyBackslashKey(key);
  const legacy = legacyKey !== key ? clean(store?.getItem(projectSpentKey(legacyKey))) : 0;
  return current + legacy;
};
/** A background run window holds its project's total in memory, from the editor's figure; only the editor saves it. */
let seeded: { path: string; spent: number } | null = null;
export const seedProjectSpend = (path: string | null, spent = 0) => { seeded = path ? { path: normalizeSpendPath(path), spent: clean(spent) } : null; };
export const projectSpent = (path: string, store: Store | null = defaultStore()): number => {
  const key = normalizeSpendPath(path);
  return seeded?.path === key ? seeded.spent : readStoredProjectSpent(key, store);
};
/** Read straight from the Project work prefs (PROJECT_HUB_UI_PREFS_KEY), where Setup and "Send" from a series keep it. */
const projectLimit = (store: Store | null, project: string = openProject): number => {
  const target = normalizeSpendPath(project);
  if (!target) return 0;
  try {
    const prefs = JSON.parse(store?.getItem('project_hub_ui_prefs_v1') || '{}') as Record<string, { setup?: { spendLimit?: unknown } }>;
    if (prefs?.[target]?.setup?.spendLimit !== undefined) return clean(prefs[target].setup?.spendLimit);
    for (const [rawKey, entry] of Object.entries(prefs || {})) {
      if (normalizeSpendPath(rawKey) === target) return clean(entry?.setup?.spendLimit);
    }
    return 0;
  } catch { return 0; }
};
const ownerOf = (request: { project?: string }) => (request.project ? normalizeSpendPath(request.project) : openProject);

/** The money a season run has left (audit F-0006); null when no run holds a limit. */
let run: { left: number } | null = null;
export const setRunBudget = (left: number | null) => { run = left === null ? null : { left: Math.max(0, left) }; };

/** True when any money limit applies, so a price that is not known has to be asked about. */
export const moneyLimitOn = (store: Store | null = defaultStore(), project: string = openProject): boolean => getSpendSettings(store).maxCost > 0 || projectLimit(store, project) > 0 || run !== null;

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
  const owner = ownerOf(request);
  if (moneyLimitOn(store, owner) && request.provider !== undefined) {
    const price = spendPrice(request.provider, store);
    if (price === null && !allowedUnpriced.has(request.provider)) {
      return { ok: false, limit: 'price', reason: `Stopped: a spending limit is set, and the price of ${request.provider || 'this model'} is not known. Answer the question in the editor, or type its price (Set price per item), then try again.` };
    }
    const cost = (price ?? 0) * items;
    const own = projectLimit(store, owner);
    if (price !== null && own > 0 && projectSpent(owner, store) + cost > own) {
      return { ok: false, limit: 'cost', reason: `Stopped: this would take this project to ${money(projectSpent(owner, store) + cost)}, over its limit of ${money(own)}. Raise "Limit for this project" in Project Setup to continue.` };
    }
    if (price !== null && run && cost > run.left) {
      return { ok: false, limit: 'cost', reason: `Stopped: the season run has ${money(run.left)} left and this costs about ${money(cost)}. To go on, press Stop, raise the limit of the run, then Resume.` };
    }
    if (price !== null && settings.maxCost > 0 && session.cost + price * items > settings.maxCost) {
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
export const recordSpend = (request: Pick<Request, 'items' | 'provider' | 'project'> = {}, store: Store | null = defaultStore()): void => {
  const items = Math.max(1, Math.floor(request.items ?? 1));
  session.items += items;
  const price = spendPrice(request.provider, store);
  listeners.forEach((listener) => listener({ items, provider: request.provider, cost: (price ?? 0) * items }));
  if (price === null) return;
  session.cost += price * items;
  if (run) run.left = Math.max(0, run.left - price * items);
  const owner = ownerOf(request);
  if (owner && seeded && seeded.path === owner) seeded.spent += price * items;
  else if (owner) try {
    const next = projectSpent(owner, store) + price * items;
    store?.setItem(projectSpentKey(owner), String(next));
    const legacyKey = legacyBackslashKey(owner);
    if (legacyKey !== owner) {
      if (store?.removeItem) store.removeItem(projectSpentKey(legacyKey));
      else store?.setItem(projectSpentKey(legacyKey), '0');
    }
  } catch { /* storage full */ }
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

/**
 * The gate for one press of a button (audit WP-33): at a limit the person is asked whether to go over it this once,
 * instead of being refused. Without anyone to ask (tests, headless runs) it stops.
 */
export const takeHandSpend = async (provider: string, items = 1, store: Store | null = defaultStore()): Promise<void> => {
  const request = { provider, items };
  let decision = decide(request, store);
  if (decision.limit === 'price' && await askOnce(provider)) decision = decide(request, store);
  if (!decision.ok) {
    const goOn = decision.limit !== 'price' && asker && await asker(`${String(decision.reason || '').replace(/^Stopped: /, '')} Go over the limit this once?`);
    if (!goOn) throw new Error(decision.reason || 'The spending limit stops this request.');
    allowedOver.items = session.items + items;
    allowedOver.cost = session.cost + (spendPrice(provider, store) ?? 0) * items;
  }
  recordSpend(request, store);
};

/**
 * The backstop inside a provider layer that runs after the button or batch has already counted the item: it refuses only
 * when more has been counted than the limit, so the last item within a limit is not refused for being counted twice.
 */
export const spendExceeded = (store: Store | null = defaultStore()): SpendDecision => {
  const settings = getSpendSettings(store);
  const items = settings.maxItemsPerSession > 0 && session.items > Math.max(settings.maxItemsPerSession, allowedOver.items);
  const cost = settings.maxCost > 0 && session.cost > Math.max(settings.maxCost, allowedOver.cost) + 1e-9;
  return items || cost ? { ok: false, limit: items ? 'session' : 'cost', reason: 'Stopped: the spending limit of this session is used up. Raise the limit to continue.' } : { ok: true };
};

/** Task kinds whose items cost provider credits. Analysis, uploads and exports do not. */
const PAID_KINDS = new Set(['image', 'video', 'audio', '3d', 'music', 'voice', 'avatar']);
export const isPaidKind = (kind: string | undefined): boolean => PAID_KINDS.has(String(kind || ''));
