import { NotSentError } from '../services/shotRunControl.ts';
import type { UsageEntry, UsageKind, UsageProvider, UsageUnit } from '../types';

type UsageListener = (entry: UsageEntry) => void;

const listeners = new Set<UsageListener>();

const buildId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `usage_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

export const subscribeUsage = (listener: UsageListener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

type UsageClaim = {
  tag: UsageTag;
  /** Entries recorded while this was the only open call: claimed after the call. */
  ids: string[];
  /** Entries that carry this call's job id and attempt themselves (the service was handed the tag): theirs with certainty. */
  explicitIds: string[];
  contested: boolean;
};
const openClaims = new Set<UsageClaim>();
/** Above 0 while an entry that no tagged call may claim is being recorded (a failed attempt the route writes itself). */
let unclaimed = 0;

export const recordUsage = (
  entry: Omit<UsageEntry, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
) => {
  const normalized: UsageEntry = {
    id: entry.id || buildId(),
    createdAt: entry.createdAt || new Date().toISOString(),
    provider: entry.provider,
    model: entry.model,
    kind: entry.kind,
    units: entry.units,
    unitLabel: entry.unitLabel,
    note: entry.note,
    // The identity fields are copied only when given, so a call that does not know them records exactly what it always did.
    ...(entry.sceneNumber !== undefined ? { sceneNumber: entry.sceneNumber } : {}),
    ...(entry.shot !== undefined ? { shot: entry.shot } : {}),
    ...(entry.jobId !== undefined ? { jobId: entry.jobId } : {}),
    ...(entry.attempt !== undefined ? { attempt: entry.attempt } : {}),
    ...(entry.outcome !== undefined ? { outcome: entry.outcome } : {}),
    ...(entry.basis !== undefined ? { basis: entry.basis } : {}),
  };
  if (normalized.jobId) {
    // An entry that names its own job and attempt (its service was handed the tag) is never guessed at, however many calls are running:
    // it is that call's, if that call is open. It is not part of the claim-after-the-call count below.
    const attempt = normalized.attempt ?? 1;
    Array.from(openClaims).find((claim) => claim.tag.jobId === normalized.jobId && claim.tag.attempt === attempt)?.explicitIds.push(normalized.id);
  } else if (unclaimed === 0) {
    // An entry recorded while exactly one tagged call is in flight belongs to that call. With two or more in flight it cannot be told
    // whose it is, so it stays without a scene (never a wrong one).
    if (openClaims.size === 1) openClaims.forEach((claim) => claim.ids.push(normalized.id));
    else if (openClaims.size > 1) openClaims.forEach((claim) => { claim.contested = true; });
  }
  listeners.forEach((listener) => listener(normalized));
  return normalized;
};

/**
 * One paid job attempt is one row. The key is the provider, the job id and the attempt (1 when not given), or null for an entry with no
 * job id, which is always a row of its own (as every entry was before). A completion that is reported twice has the same key.
 */
export const usageEntryKey = (entry: Pick<UsageEntry, 'provider' | 'jobId' | 'attempt'>): string | null =>
  entry.jobId ? `${entry.provider}|${entry.jobId}#${entry.attempt ?? 1}` : null;

/** Adds an entry unless that job attempt is already there. Returns the same list when it is, so a caller can see nothing changed. */
export const appendUsageEntry = (entries: UsageEntry[], entry: UsageEntry): UsageEntry[] => {
  const key = usageEntryKey(entry);
  if (key && entries.some((existing) => usageEntryKey(existing) === key)) return entries;
  return [...entries, entry];
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Scene and shot on an entry, claimed after the call (plan 98, stage 3). The provider services record their own entries and know
// nothing of the shot, and shots run in parallel, so a shared "current shot" would be wrong. Instead the route that knows the shot
// wraps its call in withUsageTag: the entries recorded while it was the ONLY tagged call in flight are claimed for it afterwards.

/** `signal` is the run's Stop: a service hands it to its own requests only, so Stop never cuts off somebody else's (audit F-0430). */
export type UsageTag = { sceneNumber?: number; shot?: number; jobId: string; attempt: number; signal?: AbortSignal };
/** The identity fields of a tag as entry fields, for a service that was handed the tag and records its own entry with them. */
export const usageFields = (tag: UsageTag | undefined): Pick<UsageEntry, 'sceneNumber' | 'shot' | 'jobId' | 'attempt'> =>
  tag
    ? { ...(tag.sceneNumber !== undefined ? { sceneNumber: tag.sceneNumber } : {}), ...(tag.shot !== undefined ? { shot: tag.shot } : {}), jobId: tag.jobId, attempt: tag.attempt }
    : {};

export type UsagePatch = Partial<Pick<UsageEntry, 'sceneNumber' | 'shot' | 'jobId' | 'attempt' | 'outcome'>>;
type UpdateListener = (id: string, patch: UsagePatch) => void;
const updateListeners = new Set<UpdateListener>();

export const subscribeUsageUpdates = (listener: UpdateListener) => {
  updateListeners.add(listener);
  return () => updateListeners.delete(listener);
};

/** The usage providers the ledger knows. A model's provider name outside this list gives no failure entry (unknown is not guessed). */
const KNOWN_PROVIDERS: ReadonlySet<string> = new Set(['gemini', 'replicate', 'fal', 'higgsfield', 'ltx', 'elevenlabs', 'worldlabs', 'xai', 'sarvam', 'sonauto', 'sonilo', 'runway', 'machgen', 'deepgram', 'custom']);
/** The ledger provider for a name, or undefined. "local" is left out on purpose: work on this computer has no bill, so no failed bill either. */
export const knownUsageProvider = (name: string | undefined): UsageProvider | undefined => (name && KNOWN_PROVIDERS.has(name) ? (name as UsageProvider) : undefined);

/**
 * The ledger provider for a failed attempt, from the provider name of the engine that ran (or was picked).
 * "local" gives none (no bill). A name the ledger does not know gives none too, unless the engine was an Auto choice: then the attempt
 * is recorded with the provider "unknown" instead of being dropped, because a paid job may have been started and its cost is unknown.
 */
export const usageProviderForFailure = (name: string | undefined, autoChoice: boolean): UsageProvider | undefined => {
  if (name === 'local') return undefined;
  return knownUsageProvider(name) ?? (autoChoice ? 'unknown' : undefined);
};

/**
 * The ledger provider for a failed attempt of an engine id. A custom endpoint model (id "ep-...") has no entry in the capability registry,
 * so its provider name is empty, but it is still a paid call: it is recorded as "custom". Any other id goes by its registry provider.
 */
export const usageProviderForEngine = (engine: string | undefined, registryProvider: string | undefined, autoChoice: boolean): UsageProvider | undefined =>
  engine && engine.startsWith('ep-') ? 'custom' : usageProviderForFailure(registryProvider, autoChoice);

/** What a failed paid attempt is recorded as, when the route knows the provider. */
export type UsageFailureHint = { provider: UsageProvider | undefined; model?: string; kind: UsageKind; unitLabel: UsageUnit; note?: string };
/** A hint, or a function that makes it when the attempt has failed (for a route whose engine is only known once it has started). */
export type UsageFailureSource = UsageFailureHint | (() => UsageFailureHint | undefined);

const isCancel = (error: unknown): boolean => {
  const e = error as { name?: string; message?: string } | null;
  return Boolean(e && (e.name === 'AbortError' || /cancel|abort/i.test(String(e.message || ''))));
};

/**
 * Runs a paid call and, afterwards, tags the entries it recorded with the shot, job id, attempt and outcome. Entries recorded while
 * another tagged call was also in flight are left as they were. A call that throws before any entry was recorded is itself recorded
 * as a failed (or cancelled) attempt when the provider is known: whether a provider bills a failure is not known, so the ledger
 * marks such a row as pending and the cost screen does not count it.
 */
export const withUsageTag = async <T>(tag: UsageTag, run: (tag: UsageTag) => Promise<T>, failure?: UsageFailureSource): Promise<T> => {
  const claim: UsageClaim = { tag, ids: [], explicitIds: [], contested: false };
  openClaims.add(claim);
  const finish = (outcome: NonNullable<UsageEntry['outcome']>) => {
    openClaims.delete(claim);
    // Several entries of one attempt (a clip and its review) each need their own key, so the later ones get a numbered job id.
    claim.explicitIds.forEach((id) => updateListeners.forEach((listener) => listener(id, { outcome })));
    claim.ids.forEach((id, index) => {
      const number = claim.explicitIds.length + index;
      const patch: UsagePatch = { ...tag, jobId: number === 0 ? tag.jobId : `${tag.jobId}+${number}`, outcome };
      updateListeners.forEach((listener) => listener(id, patch));
    });
  };
  try {
    const result = await run(tag);
    finish('succeeded');
    return result;
  } catch (error) {
    const outcome = isCancel(error) ? 'cancelled' : 'failed';
    const recorded = claim.ids.length + claim.explicitIds.length;
    finish(outcome);
    let hint: UsageFailureHint | undefined;
    try { hint = typeof failure === 'function' ? failure() : failure; } catch { hint = undefined; }
    // Nothing left this computer (the word rules review was cancelled): no attempt to record.
    if (recorded === 0 && hint?.provider && !(error instanceof NotSentError)) {
      unclaimed += 1;
      try {
        recordUsage({ provider: hint.provider, model: hint.model, kind: hint.kind, units: 1, unitLabel: hint.unitLabel, note: hint.note || `${outcome === 'cancelled' ? 'Cancelled' : 'Failed'} attempt: the cost is not known`, ...tag, outcome });
      } finally {
        unclaimed -= 1;
      }
    }
    throw error;
  }
};

/**
 * Applies a tag to one entry of a ledger. If that gives the entry the key of a job attempt that is already there (the same attempt
 * reported again), the entry is dropped: one row per job attempt. An id that is not in the ledger changes nothing.
 */
export const applyUsageUpdate = (entries: UsageEntry[], id: string, patch: UsagePatch): UsageEntry[] => {
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) return entries;
  const next = { ...entries[index], ...patch };
  const key = usageEntryKey(next);
  if (key && entries.some((entry, at) => at !== index && usageEntryKey(entry) === key)) return entries.filter((_, at) => at !== index);
  return entries.map((entry, at) => (at === index ? next : entry));
};
