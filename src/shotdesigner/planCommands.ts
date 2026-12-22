/**
 * Floor-plan commands for outdoor places, measuring, focus and the sun. Listed with all other blocking
 * commands (commands.ts), so the page, the undo history and the agent tools get them the same way.
 */
import { charactersAt, eyeHeightM, finite, makeStageId, type StageState } from '../scene/stageModel.ts';
import { DEFAULT_F_STOP, axisDepthM } from '../scene/depthOfField.ts';
import {
  MAX_MEASURES, formatLength, measureLengthM, normalizeSunPlace, rescalePicture, type PlanMeasure,
} from '../scene/planExtras.ts';
import { SUN_PLACES, sunForPlace, sunTimes } from '../scene/sunPosition.ts';
import { findSunLight, sunFromLight, withSun } from '../scene/sharedSun.ts';
import { createPlanAsset, type StageHost } from './planModel.ts';
import type { BlockingCommand, ParamSpec } from './commands.ts';

type Host = StageHost & { stage: StageState };

const num = (description: string, required = false): ParamSpec => ({ type: 'number', description, required });
const text = (description: string, required = false, values?: readonly string[]): ParamSpec => ({ type: 'string', description, required, enum: values });
const fail = (message: string): never => { throw new Error(message); };

const withPlan = (host: Host, patch: Record<string, unknown>): Host => {
  const plan = { ...(host.stage.plan || {}), ...patch } as Record<string, unknown>;
  for (const key of Object.keys(plan)) if (plan[key] === undefined) delete plan[key];
  return { ...host, stage: { ...host.stage, plan } };
};

export const STRIP_KINDS = ['road', 'pavement', 'track'] as const;
export const STRIP_WIDTH_M: Record<(typeof STRIP_KINDS)[number], number> = { road: 6, pavement: 1.8, track: 0.6 };

/** A road, pavement or camera track from one point to another. Its depth runs along the line. */
export const createStrip = (kind: (typeof STRIP_KINDS)[number], x1: number, z1: number, x2: number, z2: number, width?: number) => createPlanAsset({
  category: kind,
  x: (x1 + x2) / 2,
  z: (z1 + z2) / 2,
  w: finite(width, STRIP_WIDTH_M[kind], 0.1, 60),
  d: Math.max(0.1, Math.hypot(x2 - x1, z2 - z1)),
  yawDeg: (Math.atan2(x2 - x1, z2 - z1) * 180) / Math.PI,
});

const units = (host: Host) => host.stage.plan?.units ?? 'm';
const r1 = (v: number) => Math.round(v * 10) / 10;

export const PLAN_EXTRA_COMMANDS: BlockingCommand[] = [
  {
    id: 'plan.addStrip', label: 'Draw road, pavement or track', group: 'Floor plan',
    description: 'Draw a road, a pavement or a camera track from point 1 to point 2 in meters. Use several calls for a bend.',
    params: { kind: text('What to draw', true, STRIP_KINDS), x1: num('Start x', true), z1: num('Start z', true), x2: num('End x', true), z2: num('End z', true), width: num('Width in m (road 6, pavement 1.8, track 0.6)') },
    run: ({ host }, p) => {
      const kind = STRIP_KINDS.find((k) => k === p.kind) ?? fail('kind must be road, pavement or track.');
      const asset = createStrip(kind, finite(p.x1, 0), finite(p.z1, 0), finite(p.x2, 0), finite(p.z2, 0), p.width === undefined ? undefined : finite(p.width, STRIP_WIDTH_M[kind]));
      return { host: { ...host, assets: [...host.assets, asset] }, result: { id: asset.id }, select: [asset.id] };
    },
  },
  {
    id: 'plan.setUnits', label: 'Units', group: 'Floor plan',
    description: 'Show lengths in meters (m) or feet and inches (ft). Values in commands always stay in meters.',
    params: { units: text('m or ft', true, ['m', 'ft']) },
    run: ({ host }, p) => ({ host: withPlan(host as Host, { units: p.units === 'ft' ? 'ft' : 'm' }) }),
  },
  {
    id: 'plan.scalePicture', label: 'Scale the location picture', group: 'Floor plan',
    description: 'Set the scale of the background picture: give two points on the plan and the real distance between them in meters. The first point stays in place.',
    params: { x1: num('Point 1 x', true), z1: num('Point 1 z', true), x2: num('Point 2 x', true), z2: num('Point 2 z', true), realM: num('Real distance in m', true) },
    run: ({ host }, p) => {
      const plan = host.stage.plan;
      if (!plan?.backgroundUrl) fail('Add a location picture first.');
      const next = rescalePicture(
        { mPerPx: plan?.backgroundMPerPx || 0.01, x: plan?.backgroundOffset?.x ?? 0, z: plan?.backgroundOffset?.z ?? 0 },
        { x: finite(p.x1, 0), z: finite(p.z1, 0) }, { x: finite(p.x2, 0), z: finite(p.z2, 0) }, finite(p.realM, 0),
      ) ?? fail('Choose two different points and a distance above zero.');
      return { host: withPlan(host as Host, { backgroundMPerPx: next.mPerPx, backgroundOffset: { x: next.x, z: next.z } }), result: { mPerPx: next.mPerPx } };
    },
  },
  {
    id: 'measure.add', label: 'Measure', group: 'Floor plan', shortcut: 'M',
    description: 'Save a measure line between two points in meters. The result gives its length in meters and in feet.',
    params: { x1: num('Start x', true), z1: num('Start z', true), x2: num('End x', true), z2: num('End z', true), label: text('Label') },
    run: ({ host }, p) => {
      const list = host.stage.plan?.measures ?? [];
      if (list.length >= MAX_MEASURES) fail(`A plan can hold ${MAX_MEASURES} measure lines.`);
      const m: PlanMeasure = { id: makeStageId('measure'), x1: finite(p.x1, 0), z1: finite(p.z1, 0), x2: finite(p.x2, 0), z2: finite(p.z2, 0), ...(typeof p.label === 'string' && p.label.trim() ? { label: p.label.trim().slice(0, 80) } : {}) };
      const len = measureLengthM(m);
      if (len < 0.01) fail('The two points are the same.');
      return { host: withPlan(host as Host, { measures: [...list, m] }), result: { id: m.id, lengthM: Math.round(len * 1000) / 1000, metric: formatLength(len, 'm'), imperial: formatLength(len, 'ft') }, select: [] };
    },
  },
  {
    id: 'measure.update', label: 'Label a measure line', group: 'Floor plan',
    description: 'Change the label of a measure line.',
    params: { id: text('Measure ID', true), label: text('Label; empty removes it') },
    run: ({ host }, p) => {
      const list = host.stage.plan?.measures ?? [];
      if (!list.some((m) => m.id === p.id)) fail('Measure line not found.');
      const label = typeof p.label === 'string' ? p.label.trim().slice(0, 80) : '';
      return { host: withPlan(host as Host, { measures: list.map((m) => { if (m.id !== p.id) return m; const { label: _old, ...rest } = m; return label ? { ...rest, label } : rest; }) }) };
    },
  },
  {
    id: 'measure.delete', label: 'Remove measure lines', group: 'Floor plan',
    description: 'Remove one measure line, or all of them when no ID is given.',
    params: { id: text('Measure ID') },
    run: ({ host }, p) => {
      const list = host.stage.plan?.measures ?? [];
      if (p.id && !list.some((m) => m.id === p.id)) fail('Measure line not found.');
      const rest = p.id ? list.filter((m) => m.id !== p.id) : [];
      return { host: withPlan(host as Host, { measures: rest.length ? rest : undefined }), result: { removed: list.length - rest.length } };
    },
  },
  {
    id: 'camera.setFocus', label: 'Set focus', group: 'Camera',
    description: 'Set where a camera is focused and its f-stop. Give focusDistanceM, or focusOn with a character. auto=true lets the focus follow the figure nearest the middle of the picture.',
    params: { id: text('Camera ID or name', true), focusDistanceM: num('Focus distance in m'), focusOn: text('Character ID or name'), fStop: num('f-stop, for example 2.8'), auto: { type: 'boolean', description: 'Remove the saved distance and focus by itself.' } },
    run: ({ host, timeS }, p) => {
      const cams = host.stage.cameras;
      const cam = cams.find((c) => c.id === p.id) ?? cams.find((c) => c.name.toLowerCase() === String(p.id).toLowerCase()) ?? fail('Camera not found.');
      const next = { ...cam };
      if (p.auto === true) delete next.focusDistanceM;
      if (p.focusDistanceM !== undefined) next.focusDistanceM = finite(p.focusDistanceM, 3, 0.05, 1e5);
      if (typeof p.focusOn === 'string' && p.focusOn) {
        const chars = charactersAt(host.stage, timeS);
        const chr = chars.find((c) => c.id === p.focusOn) ?? chars.find((c) => c.name.toLowerCase() === String(p.focusOn).toLowerCase()) ?? fail('Character not found.');
        const depth = axisDepthM(cam, { x: chr.position.x, y: eyeHeightM(chr), z: chr.position.z });
        if (depth <= 0.05) fail(`${chr.name} is behind camera ${cam.name}.`);
        next.focusDistanceM = Math.round(depth * 1000) / 1000;
      }
      if (p.fStop !== undefined) next.fStop = finite(p.fStop, DEFAULT_F_STOP, 0.5, 64);
      return {
        host: { ...host, stage: { ...host.stage, cameras: cams.map((c) => (c.id === cam.id ? next : c)) } },
        result: { id: cam.id, focusDistanceM: next.focusDistanceM ?? null, fStop: next.fStop ?? DEFAULT_F_STOP },
      };
    },
  },
  {
    id: 'sun.setPlace', label: 'Sun by place and time', group: 'Scene',
    description: `Turn the sun of the set to where it really stands for a place, date and local time. Scene Map and Set Design share this one sun light. Give a known place name (${SUN_PLACES.map((s) => s.name).join(', ')}) or latitude and longitude.`,
    params: { place: text('Place name'), latitude: num('Latitude, north is plus'), longitude: num('Longitude, east is plus'), timeZone: text('Time zone, for example Asia/Kolkata'), utcOffsetMin: num('Minutes ahead of UTC, when there is no time zone'), date: text('Local date, YYYY-MM-DD', true), time: text('Local time, HH:MM', true), northDeg: num('Where north is on the plan: degrees clockwise from up') },
    run: ({ host }, p) => {
      const known = typeof p.place === 'string' ? SUN_PLACES.find((s) => s.name.toLowerCase() === String(p.place).trim().toLowerCase()) : undefined;
      const own = p.latitude !== undefined && p.longitude !== undefined;
      if (!own && !known) fail('Choose a known place, or give latitude and longitude.');
      const place = normalizeSunPlace({
        ...(!own && known ? { place: known.name, latitude: known.latitude, longitude: known.longitude, timeZone: known.timeZone } : { place: p.place, latitude: p.latitude, longitude: p.longitude, timeZone: p.timeZone, utcOffsetMin: p.utcOffsetMin }),
        date: p.date, time: p.time, northDeg: p.northDeg ?? host.stage.plan?.sun?.northDeg,
      }) ?? fail('Check the date (YYYY-MM-DD) and the time (HH:MM).');
      const angles = sunForPlace(place) ?? fail('Check the date and the time.');
      return {
        host: { ...withPlan(host as Host, { sun: place }), lights: withSun(host.lights, angles, place.northDeg || 0) },
        result: { azimuthDeg: r1(angles.azimuthDeg), elevationDeg: r1(angles.elevationDeg), sunIsUp: angles.elevationDeg > 0, ...sunTimes(place) },
      };
    },
  },
  {
    id: 'sun.clearPlace', label: 'Forget the sun place', group: 'Scene',
    description: 'Remove the saved place and time. The sun light of the set stays as it is.',
    params: {},
    run: ({ host }) => ({ host: withPlan(host as Host, { sun: undefined }) }),
  },
];

/** What both pages show about the sun. */
export const describeSun = (host: StageHost & { stage: StageState }) => {
  const place = host.stage.plan?.sun;
  const sun = sunFromLight(findSunLight(host.lights), place?.northDeg || 0);
  return { place: place ?? null, sun: sun ? { azimuthDeg: r1(sun.azimuthDeg), elevationDeg: r1(sun.elevationDeg), on: !sun.hidden } : null, units: units(host) };
};
