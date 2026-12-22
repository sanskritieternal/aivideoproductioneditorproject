/**
 * Camera warnings for the floor plan: camera inside a wall, actor hidden behind something, actor out of
 * focus, 180-degree line and jump cuts. They only advise; nothing is changed or blocked.
 */
import {
  camerasAt, charactersAt, eyeHeightM, wrapDeg, DEFAULT_ASPECT,
  type StageCamera, type StageCharacter, type StageState,
} from '../scene/stageModel.ts';
import { cameraFocus, focusOf, type CameraFocus } from '../scene/depthOfField.ts';
import { planElements, type PlanElement, type StageHost } from './planModel.ts';
import { axisWarnings, shotCode, shotFacts, subjectsInFrame } from './shotGeometry.ts';
import { orderedShots } from './shotList.ts';

export type PlanWarningKind = 'camera-in-wall' | 'camera-in-object' | 'actor-blocked' | 'actor-out-of-focus' | 'line-crossed' | 'jump-cut';
export type PlanWarning = { kind: PlanWarningKind; message: string; cameraId?: string; objectId?: string; shotIds?: string[]; timeS?: number };

/** Things that lie flat, that you look through, or that are only a mark on the plan. */
const NOT_SOLID = new Set(['rug', 'road', 'pavement', 'track', 'light', 'door', 'window']);

/** World point → the element's own axes (x along its width, z along its depth). */
const toLocal = (el: PlanElement, x: number, z: number): [number, number] => {
  const a = (el.yawDeg * Math.PI) / 180;
  const dx = x - el.x;
  const dz = z - el.z;
  return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)];
};

const inside = (el: PlanElement, p: { x: number; y: number; z: number }, margin = 0): boolean => {
  const [lx, lz] = toLocal(el, p.x, p.z);
  return Math.abs(lx) <= el.w / 2 + margin && Math.abs(lz) <= el.d / 2 + margin && p.y >= el.y - margin && p.y <= el.y + el.h + margin;
};

type P3 = { x: number; y: number; z: number };

/** Part of the line a→b inside the element, as [from, to] in 0..1, or null. */
export const lineThroughElement = (el: PlanElement, a: P3, b: P3): [number, number] | null => {
  const [ax, az] = toLocal(el, a.x, a.z);
  const [bx, bz] = toLocal(el, b.x, b.z);
  let from = 0;
  let to = 1;
  for (const [start, end, lo, hi] of [[ax, bx, -el.w / 2, el.w / 2], [az, bz, -el.d / 2, el.d / 2], [a.y, b.y, el.y, el.y + el.h]] as const) {
    const d = end - start;
    if (Math.abs(d) < 1e-9) { if (start < lo || start > hi) return null; continue; }
    const t1 = (lo - start) / d;
    const t2 = (hi - start) / d;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
    if (from > to) return null;
  }
  return [from, to];
};

const HEAD_RADIUS_M = 0.12;

/** What stands between the camera and the figure's eyes; null when the view is free. Doors count as open. */
export const blockerOf = (cam: StageCamera, chr: StageCharacter, elements: PlanElement[], characters: StageCharacter[]): { id: string; name: string } | null => {
  const a = cam.position;
  const b = { x: chr.position.x, y: eyeHeightM(chr), z: chr.position.z };
  const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (length < 0.05) return null;
  const openings = elements.filter((e) => e.category === 'door' || e.category === 'window');
  for (const el of elements) {
    if (NOT_SOLID.has(el.category) || inside(el, a)) continue;
    const hit = lineThroughElement(el, a, b);
    // The last few centimetres belong to the figure: a chair it sits in does not hide it.
    if (!hit || hit[0] * length > length - 0.3) continue;
    const mid = (hit[0] + hit[1]) / 2;
    const p = { x: a.x + (b.x - a.x) * mid, y: a.y + (b.y - a.y) * mid, z: a.z + (b.z - a.z) * mid };
    if (el.category === 'wall' && openings.some((o) => inside(o, p, 0.12))) continue;
    return { id: el.id, name: el.label };
  }
  for (const other of characters) {
    if (other.id === chr.id || other.hidden) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const flat = dx * dx + dz * dz;
    if (flat < 1e-6) continue;
    const t = ((other.position.x - a.x) * dx + (other.position.z - a.z) * dz) / flat;
    if (t <= 0.02 || t >= 0.98) continue;
    const off = Math.hypot(a.x + dx * t - other.position.x, a.z + dz * t - other.position.z);
    const top = eyeHeightM(other) + 0.12;
    if (off < HEAD_RADIUS_M && a.y + (b.y - a.y) * t < top) return { id: other.id, name: other.name };
  }
  return null;
};

/** Figures in the picture, the one nearest the middle first. */
const framed = (cam: StageCamera, characters: StageCharacter[], aspect: number): StageCharacter[] =>
  [...subjectsInFrame(cam, characters, aspect, 0)]
    .sort((a, b) => Math.abs(a.offsetDeg) - Math.abs(b.offsetDeg) || a.depthM - b.depthM)
    .map((s) => characters.find((c) => c.id === s.id) as StageCharacter);

export const focusAt = (stage: StageState, cam: StageCamera, characters: StageCharacter[]): CameraFocus =>
  cameraFocus(cam, framed(cam, characters, stage.aspectRatio || DEFAULT_ASPECT)[0]);

/** Warnings for one camera at one moment. */
export const cameraWarnings = (host: StageHost & { stage: StageState }, cam: StageCamera, characters: StageCharacter[], elements = planElements(host)): PlanWarning[] => {
  const out: PlanWarning[] = [];
  for (const el of elements) {
    if (NOT_SOLID.has(el.category) || !inside(el, cam.position)) continue;
    out.push(el.category === 'wall'
      ? { kind: 'camera-in-wall', message: `Camera ${cam.name} is inside a wall.`, cameraId: cam.id, objectId: el.id }
      : { kind: 'camera-in-object', message: `Camera ${cam.name} is inside ${el.label}.`, cameraId: cam.id, objectId: el.id });
  }
  const inFrame = framed(cam, characters, host.stage.aspectRatio || DEFAULT_ASPECT);
  const focus = cameraFocus(cam, inFrame[0]);
  for (const chr of inFrame) {
    const blocker = blockerOf(cam, chr, elements, characters);
    if (blocker) {
      out.push({ kind: 'actor-blocked', message: `Camera ${cam.name}: ${chr.name} is hidden behind ${blocker.name}.`, cameraId: cam.id, objectId: chr.id });
      continue;
    }
    const sharp = focusOf(cam, focus, chr);
    if (sharp !== 'sharp') out.push({ kind: 'actor-out-of-focus', message: `Camera ${cam.name}: ${chr.name} is out of focus (${sharp === 'too-near' ? 'too near' : 'too far'}).`, cameraId: cam.id, objectId: chr.id });
  }
  return out;
};

/** Two shots in a row of the same figure, same size, from almost the same side. */
export const jumpCutWarnings = (stage: StageState): PlanWarning[] => {
  const out: PlanWarning[] = [];
  const shots = orderedShots(stage);
  for (let i = 1; i < shots.length; i += 1) {
    const [a, b] = [shots[i - 1], shots[i]];
    if (a.cameraId === b.cameraId) continue;
    const [fa, fb] = [shotFacts(stage, a), shotFacts(stage, b)];
    const lead = fa.subjects[0]?.id;
    if (!lead || lead !== fb.subjects[0]?.id || fa.size !== fb.size) continue;
    const bearing = (shot: typeof a) => {
      const chars = charactersAt(stage, shot.startS);
      const cam = camerasAt(stage, shot.startS, chars).find((c) => c.id === shot.cameraId);
      const chr = chars.find((c) => c.id === lead);
      return cam && chr ? (Math.atan2(cam.position.x - chr.position.x, cam.position.z - chr.position.z) * 180) / Math.PI : null;
    };
    const [ba, bb] = [bearing(a), bearing(b)];
    if (ba === null || bb === null || Math.abs(wrapDeg(ba - bb)) >= 30) continue;
    out.push({ kind: 'jump-cut', message: `${shotCode(a)} to ${shotCode(b)} looks like a jump cut: same figure, same size, less than 30 degrees apart.`, shotIds: [a.id, b.id] });
  }
  return out;
};

/** Everything at the playhead. */
export const warningsAt = (host: StageHost & { stage: StageState }, timeS: number): PlanWarning[] => {
  const chars = charactersAt(host.stage, timeS);
  const elements = planElements(host);
  return camerasAt(host.stage, timeS, chars).filter((c) => !c.hidden).flatMap((cam) => cameraWarnings(host, cam, chars, elements));
};

/** Everything in the shot list: each shot at its start, middle and end, then the cuts between shots. */
export const planWarnings = (host: StageHost & { stage: StageState }): PlanWarning[] => {
  const { stage } = host;
  const elements = planElements(host);
  const out: PlanWarning[] = [];
  for (const shot of orderedShots(stage)) {
    const seen = new Set<string>();
    for (const t of [...new Set([shot.startS, (shot.startS + shot.endS) / 2, shot.endS])]) {
      const chars = charactersAt(stage, t);
      const cam = camerasAt(stage, t, chars).find((c) => c.id === shot.cameraId);
      if (!cam) continue;
      for (const w of cameraWarnings(host, cam, chars, elements)) {
        const key = `${w.kind}:${w.objectId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ ...w, message: `${shotCode(shot)}: ${w.message}`, shotIds: [shot.id], timeS: t });
      }
    }
  }
  for (const w of axisWarnings(stage, orderedShots(stage))) out.push({ kind: 'line-crossed', message: w.message, shotIds: [w.fromShotId, w.toShotId] });
  return [...out, ...jumpCutWarnings(stage)];
};
