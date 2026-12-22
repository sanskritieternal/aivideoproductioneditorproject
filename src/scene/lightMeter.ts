/** Light maths: brightness at a point from the maker's figures, exposure, contrast on a face and power. Results are for planning. */
import type { SetDesignLight } from '../types';
import { forwardFromRotation } from '../setdesign/coords.ts';
import { fixtureById, headOf, type LightHead } from './lightFixtures.ts';
import { DEFAULT_MAINS, type CutSide, type LightGear, type LightingPlan, type LightSetup } from './lightingPlan.ts';

export type Vec = { x: number; y: number; z: number };
const RAD = Math.PI / 180;
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec): number => Math.hypot(a.x, a.y, a.z);
export const unit = (a: Vec): Vec => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** Lux in the middle of the beam. Between the maker's distances the curve joins them; outside, light falls with the square of the distance. */
export const luxOnAxis = (head: LightHead, distanceM: number): number => {
  const d = Math.max(0.1, distanceM);
  const points = head.lux;
  const first = points[0]; const last = points[points.length - 1];
  if (d <= first[0]) return first[1] * (first[0] / d) ** 2;
  if (d >= last[0]) return last[1] * (last[0] / d) ** 2;
  const i = points.findIndex(([at]) => at >= d);
  const [d0, e0] = points[i - 1]; const [d1, e1] = points[i];
  return Math.exp(Math.log(e0) + ((Math.log(e1) - Math.log(e0)) * (Math.log(d) - Math.log(d0))) / (Math.log(d1) - Math.log(d0)));
};

/** Share of the middle brightness at an angle: half at the edge of the beam, as the makers define it. The shape between is an estimate. */
export const beamShare = (beamDeg: number, offDeg: number): number => (beamDeg >= 360 ? 1 : 0.5 ** ((offDeg / (beamDeg / 2)) ** 2));

const solid = (beamDeg: number): number => 1 - Math.cos((Math.min(beamDeg, 180) / 2) * RAD);
/** When a cloth spreads a narrow beam, the same light covers a bigger area. */
const spread = (from: number, to: number, kept: number): { beamDeg: number; factor: number } => ({ beamDeg: to, factor: kept * Math.min(1, solid(from) / solid(to)) });
/** Beam and brightness after the shaper. All estimates; see LIGHT_SHAPERS. */
export const shaped = (beamDeg: number, shaper: LightGear['shaper']): { beamDeg: number; factor: number } => {
  if (shaper === 'softbox') return spread(beamDeg, Math.min(110, Math.max(90, beamDeg)), 0.65);
  if (shaper === 'diffusion') return spread(beamDeg, Math.min(120, Math.max(100, beamDeg)), 0.5);
  if (shaper === 'bounce') return spread(beamDeg, 120, 0.4);
  if (shaper === 'grid') return { beamDeg: Math.min(50, beamDeg), factor: 0.7 };
  return { beamDeg, factor: 1 };
};
const LEAK = 0.03;

export type LitLight = { light: SetDesignLight; gear?: LightGear; dim: number; position: Vec; forward: Vec };
/** The lights that are on in a setup. Room light without a place (ambient) and the sun have no lamp and are not in the meter. */
export const activeLights = (lights: SetDesignLight[] | undefined, plan: LightingPlan | undefined, setup?: LightSetup): LitLight[] =>
  (lights ?? []).filter((light) => light.type !== 'ambient' && !light.hidden && !setup?.lights[light.id]?.off).map((light) => {
    const gear = plan?.gear?.[light.id];
    return { light, gear, dim: setup?.lights[light.id]?.dim ?? gear?.dim ?? 1, position: light.position ?? { x: 0, y: 3, z: 0 }, forward: unit(forwardFromRotation(light.rotation ?? { x: -90, y: 0, z: 0 })) };
  }).filter((entry) => entry.dim > 0);
export const setupForShot = (plan: LightingPlan | undefined, shotId: string | null | undefined): LightSetup | undefined => (shotId ? plan?.setups?.find((setup) => setup.shotIds.includes(shotId)) : undefined);

const cutAway = (entry: LitLight, to: Vec): boolean => {
  const shaper = entry.gear?.shaper;
  if (shaper !== 'flag' && shaper !== 'barndoors') return false;
  let right = cross(entry.forward, { x: 0, y: 1, z: 0 });
  if (len(right) < 1e-6) right = { x: 1, y: 0, z: 0 };
  right = unit(right);
  const side = dot(to, right); const up = dot(to, cross(right, entry.forward)); const front = dot(to, entry.forward);
  if (shaper === 'barndoors') return Math.abs(Math.atan2(side, front)) > 20 * RAD;
  const cut: Record<CutSide, boolean> = { left: side < 0, right: side > 0, top: up > 0, bottom: up < 0 };
  return cut[entry.gear?.cut ?? 'left'];
};

/** Lux of one light at a point, on a surface that faces it. 0 when something stands in between. Null: no real lamp chosen. */
export const luxAt = (entry: LitLight, point: Vec, blocked?: (from: Vec, to: Vec) => boolean): number | null => {
  const fixture = fixtureById(entry.gear?.model);
  if (!fixture) return null;
  const head = headOf(fixture, entry.gear?.head);
  const way = sub(point, entry.position);
  if (blocked?.(entry.position, point)) return 0;
  const { beamDeg, factor } = shaped(head.beamDeg, entry.gear?.shaper);
  const to = unit(way);
  const off = Math.acos(Math.max(-1, Math.min(1, dot(to, entry.forward)))) / RAD;
  // A lamp with a housing gives nothing backwards.
  if (beamDeg < 360 && off >= 90) return 0;
  return luxOnAxis(head, len(way)) * factor * beamShare(beamDeg, off) * entry.dim * (cutAway(entry, to) ? LEAK : 1);
};

type Receiver = 'flat' | 'dome';
/** All lights together on a surface (`flat`: a cheek, a wall) or on the white dome of a hand-held meter. */
export const totalLux = (entries: LitLight[], point: Vec, facing: Vec, receiver: Receiver, blocked?: (from: Vec, to: Vec) => boolean): number => entries.reduce((sum, entry) => {
  const lux = luxAt(entry, point, blocked) ?? 0;
  const cos = dot(unit(sub(entry.position, point)), facing);
  return sum + lux * (receiver === 'flat' ? Math.max(0, cos) : (1 + cos) / 2);
}, 0);

/**
 * f-stop for a reading on the dome: N squared = lux x ISO x seconds / C. C = 340 is Sekonic's constant for its dome:
 * https://answers.sekonic.com/5851973/How-are-your-exposure-meters-calibrated
 */
export const METER_C = 340;
export const fStopFor = (lux: number, iso: number, shutter: number): number => Math.sqrt((Math.max(0, lux) * iso) / shutter / METER_C);
const STOPS = [1, 1.1, 1.3, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.6, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
/** The nearest third of a stop, as it is written on a lens. */
export const stopLabel = (n: number): string => {
  if (!(n >= 0.95)) return 'too dark for f/1';
  if (n > 23.5) return 'brighter than f/22';
  return `f/${STOPS.reduce((best, stop) => (Math.abs(Math.log(stop / n)) < Math.abs(Math.log(best / n)) ? stop : best), STOPS[0])}`;
};

export type FaceReading = { brightLux: number; darkLux: number; ratio: number; stops: number; brightSide: 'left' | 'right' };
const turned = (yawDeg: number): Vec => ({ x: -Math.sin(yawDeg * RAD), y: 0, z: -Math.cos(yawDeg * RAD) });
/** Light on both cheeks. `yawDeg` is where the person looks. Null: no light on the face. Ratio Infinity: one side has no light. */
export const readFace = (entries: LitLight[], face: Vec, yawDeg: number, blocked?: (from: Vec, to: Vec) => boolean): FaceReading | null => {
  // Yaw turns against the clock seen from above, so plus is the person's left.
  const left = totalLux(entries, face, turned(yawDeg + 45), 'flat', blocked);
  const right = totalLux(entries, face, turned(yawDeg - 45), 'flat', blocked);
  const brightLux = Math.max(left, right); const darkLux = Math.min(left, right);
  if (brightLux < 0.5) return null;
  const ratio = darkLux < brightLux / 1000 ? Infinity : brightLux / darkLux;
  return { brightLux, darkLux, ratio, stops: Math.log2(ratio), brightSide: left >= right ? 'left' : 'right' };
};
export const ratioLabel = (ratio: number): string => (Number.isFinite(ratio) ? `${ratio < 10 ? Number(ratio.toFixed(1)) : Math.round(ratio)}:1` : 'one side is black');

// ---- power -----------------------------------------------------------------------------------------------------------------------

export const POWER_NOTE = 'An estimate. An electrician must check it before you connect anything.';
export type PowerReading = { watts: number; limitWatts: number; amps: number; state: 'ok' | 'close' | 'overload'; setup: string | null; unknown: string[]; note: string };
/** The setup that needs the most. A dimmed light counts in full, to be on the safe side. */
export const readPower = (lights: SetDesignLight[] | undefined, plan: LightingPlan | undefined): PowerReading => {
  const mains = plan?.mains ?? DEFAULT_MAINS;
  const load = (setup?: LightSetup) => activeLights(lights, plan, setup).reduce((sum, entry) => sum + (fixtureById(entry.gear?.model)?.watts ?? 0), 0);
  // The lights as they stand count too: shots without a setup use them.
  const top = [{ watts: load(), setup: null as string | null }, ...(plan?.setups ?? []).map((setup) => ({ watts: load(setup), setup: setup.name as string | null }))].reduce((a, b) => (b.watts > a.watts ? b : a));
  const limitWatts = mains.volts * mains.amps;
  return {
    ...top, limitWatts, amps: top.watts / mains.volts, state: top.watts > limitWatts ? 'overload' : top.watts > limitWatts * 0.8 ? 'close' : 'ok',
    unknown: (lights ?? []).filter((light) => (light.type === 'point' || light.type === 'spot' || light.type === 'area') && !light.hidden && !plan?.gear?.[light.id]).map((light) => light.name || light.id), note: POWER_NOTE,
  };
};
