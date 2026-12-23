/**
 * Lighting plan data. The lights themselves are the lights of the shared set (`SetDesignState.lights`); this only adds which real lamp a light
 * is, the setups per shot and the meters. Stored in `stage.plan.lighting`. Old projects have none of it. Notes for a light that was deleted in
 * Set Design are ignored.
 */
import { fixtureById, headOf, shaperById, type ShaperId } from './lightFixtures.ts';

export type CutSide = 'left' | 'right' | 'top' | 'bottom';
export type LightGear = { model: string; head?: string; shaper?: ShaperId; cut?: CutSide; /** 0 to 1; absent = full. */ dim?: number };
export type LightSetup = { id: string; name: string; shotIds: string[]; /** Only what differs from the light itself. */ lights: Record<string, { off?: boolean; dim?: number }> };
export type LightMeter = { id: string; name: string; x: number; y: number; z: number };
export type LightingPlan = {
  gear?: Record<string, LightGear>;
  setups?: LightSetup[];
  meters?: LightMeter[];
  mains?: { volts: number; amps: number };
  exposure?: { iso: number; shutter: number };
};

/** India: 230 V. 10 A is a small breaker; the user sets the real one. */
export const DEFAULT_MAINS = { volts: 230, amps: 10 };
export const DEFAULT_EXPOSURE = { iso: 800, shutter: 50 };
export const MAX_METERS = 50;
export const MAX_SETUPS = 100;

const CUTS: CutSide[] = ['left', 'right', 'top', 'bottom'];
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min: number, max: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined);
const str = (v: unknown, length = 120): string => (typeof v === 'string' ? v.slice(0, length) : '');
const goodKey = (key: string): boolean => key.length > 0 && key.length <= 120 && !['__proto__', 'constructor', 'prototype'].includes(key);

export const normalizeGear = (raw: unknown): LightGear | null => {
  if (!isRecord(raw)) return null;
  const fixture = fixtureById(str(raw.model));
  if (!fixture) return null;
  const head = headOf(fixture, str(raw.head));
  const shaper = shaperById(str(raw.shaper))?.id;
  const dim = num(raw.dim, 0, 1);
  return {
    model: fixture.id, ...(head !== fixture.heads[0] ? { head: head.id } : {}), ...(shaper ? { shaper } : {}),
    ...(shaper === 'flag' ? { cut: CUTS.find((side) => side === raw.cut) ?? 'left' } : {}), ...(dim !== undefined && dim < 1 ? { dim } : {}),
  };
};

/** Reads a saved plan; returns only what is there and valid, or undefined. */
export const normalizeLighting = (raw: unknown): LightingPlan | undefined => {
  if (!isRecord(raw)) return undefined;
  const out: LightingPlan = {};
  if (isRecord(raw.gear)) {
    const gear = Object.entries(raw.gear).slice(0, 500).flatMap(([id, entry]) => { const good = normalizeGear(entry); return good && goodKey(id) ? [[id, good] as const] : []; });
    if (gear.length) out.gear = Object.fromEntries(gear);
  }
  if (Array.isArray(raw.setups)) {
    const used = new Set<string>();
    const setups = raw.setups.slice(0, MAX_SETUPS).filter(isRecord).map((entry, i): LightSetup => ({
      id: str(entry.id) || `setup-${i + 1}`, name: str(entry.name, 80) || `Setup ${i + 1}`,
      // One shot has one setup: the first one that names it.
      shotIds: (Array.isArray(entry.shotIds) ? entry.shotIds : []).map((id) => str(id)).filter((id) => id && !used.has(id) && Boolean(used.add(id))),
      lights: Object.fromEntries(Object.entries(isRecord(entry.lights) ? entry.lights : {}).slice(0, 500).flatMap(([id, value]) => {
        if (!isRecord(value) || !goodKey(id)) return [];
        const dim = num(value.dim, 0, 1);
        const change = { ...(value.off === true ? { off: true } : {}), ...(dim !== undefined ? { dim } : {}) };
        return Object.keys(change).length ? [[id, change] as const] : [];
      })),
    })).filter((entry, i, all) => all.findIndex((other) => other.id === entry.id) === i);
    if (setups.length) out.setups = setups;
  }
  if (Array.isArray(raw.meters)) {
    const meters = raw.meters.slice(0, MAX_METERS).filter(isRecord).flatMap((entry, i): LightMeter[] => {
      const [x, y, z] = [num(entry.x, -1e5, 1e5), num(entry.y, 0, 100), num(entry.z, -1e5, 1e5)];
      return x === undefined || z === undefined ? [] : [{ id: str(entry.id) || `meter-${i + 1}`, name: str(entry.name, 80) || `Meter ${i + 1}`, x, y: y ?? 1.5, z }];
    }).filter((entry, i, all) => all.findIndex((other) => other.id === entry.id) === i);
    if (meters.length) out.meters = meters;
  }
  if (isRecord(raw.mains)) out.mains = { volts: num(raw.mains.volts, 50, 500) ?? DEFAULT_MAINS.volts, amps: num(raw.mains.amps, 1, 1000) ?? DEFAULT_MAINS.amps };
  if (isRecord(raw.exposure)) out.exposure = { iso: num(raw.exposure.iso, 25, 102400) ?? DEFAULT_EXPOSURE.iso, shutter: num(raw.exposure.shutter, 1, 8000) ?? DEFAULT_EXPOSURE.shutter };
  return Object.keys(out).length ? out : undefined;
};
