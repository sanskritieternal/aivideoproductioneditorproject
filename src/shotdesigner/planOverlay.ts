/**
 * Extra drawing on top of the floor plan: measure lines, focus lines, the sun and warning marks.
 * Same flat list of shapes as planScene.ts, so screen, PNG, SVG and PDF show the same.
 */
import { cameraFovDeg, forwardVector, degToRad, type StageCamera, type StageCharacter, type StageState } from '../scene/stageModel.ts';
import { formatLength, measureLengthM, type PlanMeasure, type PlanUnits } from '../scene/planExtras.ts';
import type { CameraFocus } from '../scene/depthOfField.ts';
import { findSunLight, sunFromLight, sunVector } from '../scene/sharedSun.ts';
import type { StageHost } from './planModel.ts';
import type { PlanBounds, PlanPrim } from './planScene.ts';
import type { PlanWarning } from './planChecks.ts';
import type { XZ } from './shotGeometry.ts';

export type OverlayColors = { text: string; muted: string; halo: string; select: string; sun: string; warn: string };

/** One measure line with end ticks and its length. `k` is metres per screen pixel. */
export const measurePrims = (m: PlanMeasure, k: number, colors: OverlayColors, units: PlanUnits, selected = false): PlanPrim[] => {
  const len = measureLengthM(m);
  const ux = len > 1e-9 ? (m.x2 - m.x1) / len : 1;
  const uz = len > 1e-9 ? (m.z2 - m.z1) / len : 0;
  const tick = 6 * k;
  const stroke = selected ? colors.select : colors.text;
  const end = (x: number, z: number): PlanPrim => ({ t: 'poly', pts: [[x - uz * tick, z + ux * tick], [x + uz * tick, z - ux * tick]], closed: false, stroke, sw: 1.6 * k, role: 'measure', objectId: m.id });
  const text = `${m.label ? `${m.label}: ` : ''}${formatLength(len, units)}`;
  return [
    { t: 'poly', pts: [[m.x1, m.z1], [m.x2, m.z2]], closed: false, stroke, sw: 1.4 * k, role: 'measure', objectId: m.id },
    end(m.x1, m.z1),
    end(m.x2, m.z2),
    { t: 'text', x: (m.x1 + m.x2) / 2, y: (m.z1 + m.z2) / 2 - 7 * k, text, size: 11 * k, fill: stroke, anchor: 'middle', weight: 600, halo: colors.halo, role: 'measure', objectId: m.id },
  ];
};

/** Near, focus and far lines across the view of a camera. */
export const focusPrims = (cam: StageCamera, focus: CameraFocus, aspect: number, k: number, colors: OverlayColors, units: PlanUnits): PlanPrim[] => {
  const tilt = Math.cos(degToRad(cam.pitchDeg));
  if (tilt < 0.17) return []; // Looking almost straight up or down: lines across the floor say nothing.
  const half = Math.tan(degToRad(cameraFovDeg(cam, aspect).horizontal) / 2);
  const f = forwardVector(cam.yawDeg);
  const across = (axisM: number): XZ[] => {
    const d = axisM / tilt;
    const w = axisM * half;
    const [cx, cz] = [cam.position.x + f.x * d, cam.position.z + f.z * d];
    return [[cx - f.z * w, cz + f.x * w], [cx + f.z * w, cz - f.x * w]];
  };
  const far = Number.isFinite(focus.farM) ? Math.min(focus.farM, 100) : null;
  const near = across(focus.nearM);
  const out: PlanPrim[] = [];
  const back = across(far ?? Math.max(focus.focusM * 2, 12));
  out.push({ t: 'poly', pts: [near[0], near[1], back[1], back[0]], closed: true, fill: cam.color, opacity: 0.16, role: 'focus' });
  const line = (pts: XZ[], label: string, main: boolean) => {
    out.push({ t: 'poly', pts, closed: false, stroke: cam.color, sw: (main ? 2 : 1.3) * k, dash: main ? undefined : [5 * k, 3 * k], role: 'focus' });
    out.push({ t: 'text', x: pts[1][0], y: pts[1][1] - 4 * k, text: label, size: 10 * k, fill: colors.text, halo: colors.halo, anchor: 'middle', role: 'focus' });
  };
  line(near, `near ${formatLength(focus.nearM, units)}`, false);
  line(across(focus.focusM), `focus ${formatLength(focus.focusM, units)}${focus.auto ? ' (auto)' : ''}`, true);
  if (far !== null) line(across(far), `far ${formatLength(focus.farM, units)}`, false);
  else out.push({ t: 'text', x: (back[0][0] + back[1][0]) / 2, y: (back[0][1] + back[1][1]) / 2, text: 'sharp to the horizon', size: 10 * k, fill: colors.text, halo: colors.halo, anchor: 'middle', role: 'focus' });
  return out;
};

/**
 * Sun sign in the top right corner: the arrow shows where the light goes, N shows north. Figures get a
 * shadow line of the right length. Drawn only when the set has a sun and a saved place.
 */
export const sunPrims = (host: StageHost & { stage: StageState }, characters: StageCharacter[], view: PlanBounds, k: number, colors: OverlayColors): PlanPrim[] => {
  const place = host.stage.plan?.sun;
  const light = findSunLight(host.lights);
  if (!place || !light) return [];
  const north = place.northDeg || 0;
  const sun = sunFromLight(light, north);
  if (!sun) return [];
  const out: PlanPrim[] = [];
  const r = 30 * k;
  const cx = view.maxX - 52 * k;
  const cz = view.minZ + 56 * k;
  const n = sunVector({ azimuthDeg: 0, elevationDeg: 0 }, north);
  out.push({ t: 'circle', cx, cy: cz, r, stroke: colors.muted, sw: 1 * k, fill: colors.halo, opacity: 0.85, role: 'sun' });
  out.push({ t: 'text', x: cx + n.x * (r + 9 * k), y: cz + n.z * (r + 9 * k) + 4 * k, text: 'N', size: 11 * k, fill: colors.text, anchor: 'middle', weight: 700, halo: colors.halo, role: 'sun' });
  const up = !sun.hidden && sun.elevationDeg > 0;
  if (up) {
    const to = sunVector({ azimuthDeg: sun.azimuthDeg, elevationDeg: 0 }, north);
    const reach = r * Math.max(0.15, Math.cos(degToRad(sun.elevationDeg)));
    const s: XZ = [cx + to.x * reach, cz + to.z * reach];
    out.push({ t: 'poly', pts: [s, [cx - to.x * r * 0.7, cz - to.z * r * 0.7]], closed: false, stroke: colors.sun, sw: 2 * k, role: 'sun' });
    const tip: XZ = [cx - to.x * r * 0.7, cz - to.z * r * 0.7];
    out.push({ t: 'poly', pts: [[tip[0] + (to.x * 7 - to.z * 4) * k, tip[1] + (to.z * 7 + to.x * 4) * k], tip, [tip[0] + (to.x * 7 + to.z * 4) * k, tip[1] + (to.z * 7 - to.x * 4) * k]], closed: false, stroke: colors.sun, sw: 2 * k, role: 'sun' });
    out.push({ t: 'circle', cx: s[0], cy: s[1], r: 6 * k, fill: colors.sun, role: 'sun' });
    for (const chr of characters) {
      if (chr.hidden) continue;
      const height = chr.posture === 'lying' ? 0.3 : chr.posture === 'sitting' ? chr.heightM * 0.75 : chr.heightM;
      const len = Math.min(30, height / Math.tan(degToRad(sun.elevationDeg)));
      out.push({ t: 'poly', pts: [[chr.position.x, chr.position.z], [chr.position.x - to.x * len, chr.position.z - to.z * len]], closed: false, stroke: colors.muted, sw: Math.max(0.12, 3 * k), opacity: 0.45, role: 'sun' });
    }
  }
  out.push({ t: 'text', x: cx, y: cz + r + 24 * k, text: up ? `Sun ${Math.round(sun.elevationDeg)}° high` : 'Sun is down', size: 10 * k, fill: colors.text, anchor: 'middle', halo: colors.halo, role: 'sun' });
  return out;
};

/** A small "!" at the camera or figure each warning is about. */
export const warningPrims = (warnings: PlanWarning[], positions: Map<string, XZ>, k: number, colors: OverlayColors): PlanPrim[] => {
  const out: PlanPrim[] = [];
  const done = new Set<string>();
  for (const w of warnings) {
    const id = w.kind === 'camera-in-wall' || w.kind === 'camera-in-object' ? w.cameraId : w.objectId;
    const at = id ? positions.get(id) : undefined;
    if (!id || !at || done.has(id)) continue;
    done.add(id);
    const [x, z] = [at[0] + 16 * k, at[1] - 16 * k];
    out.push({ t: 'circle', cx: x, cy: z, r: 7 * k, fill: colors.warn, stroke: colors.halo, sw: 1.5 * k, role: 'warning' });
    out.push({ t: 'text', x, y: z + 4 * k, text: '!', size: 11 * k, fill: colors.halo, anchor: 'middle', weight: 700, role: 'warning' });
  }
  return out;
};

