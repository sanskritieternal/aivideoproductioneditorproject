import type { CostEstimateEntry, CostRate, UsageEntry, UsageKind, UsageProvider } from '../types';

/**
 * What the usage ledger costs, with an honest edge: a line with no rate is NOT PRICED, it is not free (plan 98, stage 1).
 * It used to be added at 0, so the total looked complete and quietly left the line out.
 * Work on this machine (provider "local") costs nothing, so it is priced at 0 on purpose.
 */
export type UsageCostLine = {
  provider: UsageProvider;
  kind: UsageKind;
  model?: string;
  units: number;
  unitLabel: string;
  rate?: CostRate;
  /** The rate per unit, or null when there is none. */
  unitCost: number | null;
  /** units x unitCost, or null when the line is not priced. */
  cost: number | null;
  priced: boolean;
  label: string;
};

export type UsageCostSummary = {
  lines: UsageCostLine[];
  /** The sum of the priced lines only. */
  pricedTotal: number;
  /** How many lines have no rate. */
  unpricedLines: number;
  /** Failed or cancelled attempts: whether the provider billed them is not known, so they are not in any line or total. */
  pendingAttempts: number;
  /** True while any line is not priced or any attempt is pending: the total is then a lower bound, not the whole cost. */
  partial: boolean;
};

const FREE_PROVIDERS = new Set<string>(['local']);
/** Models whose price is not known and is not the provider's general one: ElevenLabs' general audio rate is for speech. Not priced until the user adds a rate. */
const NO_GENERAL_RATE = new Set<string>(['elevenlabs:music_v2_5:audio']);

export const summarizeUsage = (entries: UsageEntry[], rates: CostRate[]): UsageCostSummary => {
  const byModel = new Map<string, CostRate>();
  const byProvider = new Map<string, CostRate>();
  rates.forEach((rate) => {
    if (rate.model) byModel.set(`${rate.provider}:${rate.model}:${rate.kind}`, rate);
    else byProvider.set(`${rate.provider}:${rate.kind}`, rate);
  });
  const bucket = new Map<string, { provider: UsageProvider; kind: UsageKind; units: number; unitLabel: string; rate?: CostRate; model?: string }>();
  let pendingAttempts = 0;
  entries.forEach((entry) => {
    if (entry.outcome === 'failed' || entry.outcome === 'cancelled') { pendingAttempts += 1; return; }
    const modelKey = entry.model ? `${entry.provider}:${entry.model}:${entry.kind}` : null;
    const rate = (modelKey && byModel.get(modelKey)) || (modelKey && NO_GENERAL_RATE.has(modelKey) ? undefined : byProvider.get(`${entry.provider}:${entry.kind}`));
    const key = entry.model ? `model:${entry.model}:${entry.kind}` : `${entry.provider}:${entry.kind}`;
    const existing = bucket.get(key);
    if (!existing) bucket.set(key, { provider: entry.provider, kind: entry.kind, units: entry.units, unitLabel: entry.unitLabel, rate, model: entry.model });
    else existing.units += entry.units;
  });
  const lines: UsageCostLine[] = Array.from(bucket.values()).map((line) => {
    const free = !line.rate && FREE_PROVIDERS.has(line.provider);
    const unitCost = line.rate ? line.rate.unitCost : free ? 0 : null;
    const priced = unitCost !== null && Number.isFinite(unitCost);
    return {
      ...line,
      unitCost: priced ? unitCost : null,
      cost: priced ? line.units * (unitCost as number) : null,
      priced,
      label: line.rate?.label || line.model || `${line.provider} ${line.kind}`,
    };
  });
  const unpricedLines = lines.filter((line) => !line.priced).length;
  return {
    lines,
    pricedTotal: lines.reduce((sum, line) => sum + (line.cost ?? 0), 0),
    unpricedLines,
    pendingAttempts,
    partial: unpricedLines > 0 || pendingAttempts > 0,
  };
};

/** The words next to a total that is not the whole cost: "Partial: 2 lines not priced". Empty when every line is priced and no attempt is pending. */
export const partialNote = (summary: Pick<UsageCostSummary, 'unpricedLines'> & Partial<Pick<UsageCostSummary, 'pendingAttempts'>>): string => {
  const parts: string[] = [];
  if (summary.unpricedLines > 0) parts.push(`${summary.unpricedLines} line${summary.unpricedLines === 1 ? '' : 's'} not priced`);
  const pending = summary.pendingAttempts ?? 0;
  if (pending > 0) parts.push(`${pending} failed or cancelled attempt${pending === 1 ? '' : 's'} with no known charge`);
  return parts.length ? `Partial: ${parts.join('; ')}` : '';
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Cost by scene and shot (plan 98, stage 4). The same rules as summarizeUsage: a missing rate is not priced, a failed or cancelled
// attempt is pending and not counted. Only entries a route tagged (filming a shot, the bulk queue when it ran alone) have a scene;
// the rest are kept together as "no scene" so the table adds up to the same total as the lines above it.

export type ShotCost = { shot: number; cost: number; entries: number };

export type SceneCost = {
  /** The scene number, or null for entries no route tagged to a scene. */
  scene: number | null;
  /** Paid entries that went through (succeeded, or recorded before outcomes existed). */
  entries: number;
  /** Entries that are a second or later try of a job: money spent again for the same shot. */
  retries: number;
  /** Failed or cancelled attempts: the charge is not known, so they are not in the cost. */
  pendingAttempts: number;
  /** The priced cost of this scene. */
  cost: number;
  /** Entries of this scene that have no rate. */
  unpriced: number;
  /** The shot of this scene that cost the most, when shots are known. */
  topShot: ShotCost | null;
  /**
   * The saved ESTIMATE for this scene (APP-822), or null when none is saved. Only shots that have a recorded attempt in this scene are
   * counted, so the estimate and the actual cost cover the same shots. An estimate is a guess in US dollars, never a charge.
   */
  estimate: { amount: number; shots: number } | null;
};

export type SceneCostSummary = {
  scenes: SceneCost[];
  /** The scene with the highest cost (not the "no scene" group), or null when no entry is tagged to a scene. */
  topScene: SceneCost | null;
  /** True when at least one entry has a scene; with none there is nothing to show by scene. */
  tagged: boolean;
  /** Sum of every scene's cost, including "no scene". Equals the priced total of summarizeUsage for the same entries. */
  pricedTotal: number;
};

const isPending = (entry: UsageEntry) => entry.outcome === 'failed' || entry.outcome === 'cancelled';

export const summarizeByScene = (entries: UsageEntry[], rates: CostRate[], estimates: CostEstimateEntry[] = []): SceneCostSummary => {
  const byModel = new Map<string, CostRate>();
  const byProvider = new Map<string, CostRate>();
  rates.forEach((rate) => {
    if (rate.model) byModel.set(`${rate.provider}:${rate.model}:${rate.kind}`, rate);
    else byProvider.set(`${rate.provider}:${rate.kind}`, rate);
  });
  const costOf = (entry: UsageEntry): number | null => {
    const modelKey = entry.model ? `${entry.provider}:${entry.model}:${entry.kind}` : null;
    const rate = (modelKey && byModel.get(modelKey)) || (modelKey && NO_GENERAL_RATE.has(modelKey) ? undefined : byProvider.get(`${entry.provider}:${entry.kind}`));
    if (rate) return entry.units * rate.unitCost;
    return FREE_PROVIDERS.has(entry.provider) ? 0 : null;
  };
  const groups = new Map<number | null, { scene: SceneCost; shots: Map<number, ShotCost>; attempted: Set<number> }>();
  entries.forEach((entry) => {
    const scene = typeof entry.sceneNumber === 'number' ? entry.sceneNumber : null;
    let group = groups.get(scene);
    if (!group) {
      group = { scene: { scene, entries: 0, retries: 0, pendingAttempts: 0, cost: 0, unpriced: 0, topShot: null, estimate: null }, shots: new Map(), attempted: new Set() };
      groups.set(scene, group);
    }
    if (typeof entry.shot === 'number') group.attempted.add(entry.shot);
    if (isPending(entry)) { group.scene.pendingAttempts += 1; return; }
    group.scene.entries += 1;
    if ((entry.attempt ?? 1) > 1) group.scene.retries += 1;
    const cost = costOf(entry);
    if (cost === null) group.scene.unpriced += 1;
    else group.scene.cost += cost;
    if (typeof entry.shot === 'number') {
      const shot = group.shots.get(entry.shot) || { shot: entry.shot, cost: 0, entries: 0 };
      shot.entries += 1;
      if (cost !== null) shot.cost += cost;
      group.shots.set(entry.shot, shot);
    }
  });
  const scenes = Array.from(groups.values()).map(({ scene, shots, attempted }) => {
    const top = Array.from(shots.values()).sort((a, b) => b.cost - a.cost || a.shot - b.shot)[0];
    // One estimate per page and shot (the newest wins); only shots that were really attempted in this scene are compared with the actual cost.
    const latest = new Map<string, CostEstimateEntry>();
    estimates.forEach((record) => {
      if ((typeof record.sceneNumber === 'number' ? record.sceneNumber : null) !== scene.scene || !attempted.has(record.shot)) return;
      if (!Number.isFinite(record.amount) || record.amount < 0) return;
      const key = `${record.page}:${record.shot}`;
      const seen = latest.get(key);
      if (!seen || seen.createdAt <= record.createdAt) latest.set(key, record);
    });
    const picked = Array.from(latest.values());
    const estimate = picked.length ? { amount: picked.reduce((sum, record) => sum + record.amount, 0), shots: new Set(picked.map((record) => record.shot)).size } : null;
    return { ...scene, topShot: top && top.cost > 0 ? top : null, estimate };
  });
  // Scenes in order, the group with no scene last.
  scenes.sort((a, b) => (a.scene === null ? 1 : b.scene === null ? -1 : a.scene - b.scene));
  const numbered = scenes.filter((scene) => scene.scene !== null);
  const topScene = numbered.reduce<SceneCost | null>((best, scene) => (scene.cost > 0 && (!best || scene.cost > best.cost) ? scene : best), null);
  return { scenes, topScene, tagged: numbered.length > 0, pricedTotal: scenes.reduce((sum, scene) => sum + scene.cost, 0) };
};

export type ObservedModel = { model: string; provider: UsageProvider; kind: UsageKind; unitLabel: UsageEntry['unitLabel'] };

/**
 * The models that can be given a rate: every model seen in the ledger that has no model rate yet. A failed or cancelled attempt is
 * pending and never priced (APP-827), so it does not offer a model by itself; a model that only ever failed has nothing to price.
 */
export const observedModelsWithoutRate = (entries: UsageEntry[], rates: CostRate[]): ObservedModel[] => {
  const rated = new Set(rates.filter((rate) => rate.model).map((rate) => rate.model));
  const seen = new Map<string, ObservedModel>();
  entries.forEach((entry) => {
    if (!entry.model || entry.outcome === 'failed' || entry.outcome === 'cancelled') return;
    if (rated.has(entry.model) || seen.has(entry.model)) return;
    seen.set(entry.model, { model: entry.model, provider: entry.provider, kind: entry.kind, unitLabel: entry.unitLabel });
  });
  return Array.from(seen.values());
};
