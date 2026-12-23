/**
 * Optional extras of the floor plan: units, measure lines, the place and time of the sun and the lighting plan.
 * Stored in `SetDesignState.stage.plan`. Old projects have none of them and stay as they are.
 */
import { normalizeLighting, type LightingPlan } from './lightingPlan.ts';
import { DATE_RE, TIME_RE, type SunPlace } from './sunPosition.ts';

export type PlanUnits = 'm' | 'ft';
export type PlanMeasure = { id: string; x1: number; z1: number; x2: number; z2: number; label?: string };
export type PlanExtras = { units?: PlanUnits; measures?: PlanMeasure[]; sun?: SunPlace; lighting?: LightingPlan };

export const MAX_MEASURES = 200;
export const METRES_PER_FOOT = 0.3048;

const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

/** A valid place, or null. */
export const normalizeSunPlace = (raw: unknown): SunPlace | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const latitude = num(r.latitude, -90, 90);
  const longitude = num(r.longitude, -180, 180);
  if (latitude === null || longitude === null) return null;
  if (typeof r.date !== 'string' || !DATE_RE.test(r.date) || !Number.isFinite(Date.parse(r.date))) return null;
  if (typeof r.time !== 'string' || !TIME_RE.test(r.time)) return null;
  const out: SunPlace = { latitude, longitude, date: r.date, time: r.time };
  if (typeof r.place === 'string' && r.place) out.place = r.place.slice(0, 80);
  if (typeof r.timeZone === 'string' && /^[A-Za-z0-9_+\-/]{1,60}$/.test(r.timeZone)) out.timeZone = r.timeZone;
  const offset = num(r.utcOffsetMin, -14 * 60, 14 * 60);
  if (r.utcOffsetMin !== undefined && offset !== null) out.utcOffsetMin = offset;
  const north = num(r.northDeg, -360, 360);
  if (r.northDeg !== undefined && north !== null && north !== 0) out.northDeg = north;
  return out;
};

/** Reads the extras from a saved plan; returns only what is there and valid. */
export const normalizePlanExtras = (raw: Record<string, unknown>): PlanExtras => {
  const out: PlanExtras = {};
  if (raw.units === 'm' || raw.units === 'ft') out.units = raw.units;
  if (Array.isArray(raw.measures)) {
    const measures: PlanMeasure[] = [];
    for (const entry of raw.measures.slice(0, MAX_MEASURES)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const [x1, z1, x2, z2] = [e.x1, e.z1, e.x2, e.z2].map((v) => num(v, -1e5, 1e5));
      if (x1 === null || z1 === null || x2 === null || z2 === null) continue;
      const id = typeof e.id === 'string' && e.id ? e.id.slice(0, 120) : `measure-${measures.length + 1}`;
      if (measures.some((m) => m.id === id)) continue;
      measures.push({ id, x1, z1, x2, z2, ...(typeof e.label === 'string' && e.label ? { label: e.label.slice(0, 80) } : {}) });
    }
    if (measures.length) out.measures = measures;
  }
  const sun = normalizeSunPlace(raw.sun);
  if (sun) out.sun = sun;
  const lighting = normalizeLighting(raw.lighting);
  if (lighting) out.lighting = lighting;
  return out;
};

// ── lengths ─────────────────────────────────────────────────────────────────

export const toUnits = (metres: number, units: PlanUnits = 'm'): number => (units === 'ft' ? metres / METRES_PER_FOOT : metres);
export const fromUnits = (value: number, units: PlanUnits = 'm'): number => (units === 'ft' ? value * METRES_PER_FOOT : value);

/** "5.00 m", or feet and inches: 16 ft 4.9 in. */
export const formatLength = (metres: number, units: PlanUnits = 'm'): string => {
  const m = Math.abs(metres);
  if (units !== 'ft') return `${m.toFixed(2)} m`;
  const tenths = Math.round((m / METRES_PER_FOOT) * 120);
  const feet = Math.floor(tenths / 120);
  const inches = (tenths - feet * 120) / 10;
  return inches === 0 ? `${feet} ft` : `${feet} ft ${inches} in`;
};

export const measureLengthM = (m: Pick<PlanMeasure, 'x1' | 'z1' | 'x2' | 'z2'>): number => Math.hypot(m.x2 - m.x1, m.z2 - m.z1);

/**
 * New scale of the location picture when the user marks two points and types the real distance.
 * The first point stays where it is on the plan.
 */
export const rescalePicture = (
  picture: { mPerPx: number; x: number; z: number },
  a: { x: number; z: number },
  b: { x: number; z: number },
  realM: number,
): { mPerPx: number; x: number; z: number } | null => {
  const drawn = Math.hypot(b.x - a.x, b.z - a.z);
  if (!(drawn > 1e-6) || !(realM > 0) || !Number.isFinite(realM)) return null;
  const k = realM / drawn;
  const mPerPx = picture.mPerPx * k;
  if (mPerPx < 1e-5 || mPerPx > 100) return null;
  return { mPerPx, x: a.x - (a.x - picture.x) * k, z: a.z - (a.z - picture.z) * k };
};
