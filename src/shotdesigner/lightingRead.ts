/** Reads the lighting plan for one shot: who is lit, by what, from where, and the words and picture for AI shots. Pure. */
import type { ShotPrompt } from '../types';
import { camerasAt, charactersAt, eyeHeightM, type StageState } from '../scene/stageModel.ts';
import { fixtureById, shaperById } from '../scene/lightFixtures.ts';
import { DEFAULT_EXPOSURE } from '../scene/lightingPlan.ts';
import { activeLights, fStopFor, luxAt, readFace, readPower, ratioLabel, setupForShot, stopLabel, totalLux, unit, type LitLight, type Vec } from '../scene/lightMeter.ts';
import { isSunLight } from '../scene/sharedSun.ts';
import { kelvinToHex, lightColor } from '../setdesign/lightColor.ts';
import { cameraViewToSvg, renderCameraView, type LightAt } from './cameraView.ts';
import { lineThroughElement } from './planChecks.ts';
import { planElements, type StageHost } from './planModel.ts';
import { orderedShots, shotRows } from './shotList.ts';

type Host = StageHost & { stage: StageState };
const DEG = 180 / Math.PI;
const wrap = (deg: number): number => { const d = ((deg % 360) + 360) % 360; return d > 180 ? d - 360 : d; };

/** Walls and solid furniture stop light. Windows and doors in a wall are openings. */
const LIGHT_PASSES = new Set(['rug', 'road', 'pavement', 'track', 'light', 'door', 'window']);
export const blocker = (host: Host) => {
  const elements = planElements(host);
  const solid = elements.filter((el) => !LIGHT_PASSES.has(el.category));
  const open = elements.filter((el) => el.category === 'window' || el.category === 'door');
  return (from: Vec, to: Vec): boolean => solid.some((el) => {
    const part = lineThroughElement(el, from, to);
    // A lamp that stands on the furniture, or a face at its edge, is not blocked by it.
    if (!part || part[0] < 0.02 || part[1] > 0.98) return false;
    return el.category !== 'wall' || !open.some((hole) => lineThroughElement({ ...hole, d: Math.max(hole.d, el.d + 0.1) }, from, to));
  });
};

export type ShotLight = {
  id: string; name: string; role: 'key' | 'fill' | 'back';
  /** From the person to the light, seen from above: 0 = where the camera is, plus = camera right. */
  fromCameraDeg: number; elevationDeg: number;
  /** Seen from the person: 0 = in front, plus = on the person's right. */
  fromFaceDeg: number;
  /** Direction on the plan, the same for every camera: 0 = up the page, clockwise. */
  worldDeg: number;
  lux: number | null; soft: boolean; kelvin: number | null;
};
export type LightingReading = {
  shotId: string | null; cameraId: string | null; setupName: string | null;
  subject: { id: string; name: string } | null;
  lights: ShotLight[];
  faceLux: number | null; stop: string | null; ratio: string | null; stopsDarker: number | null; brightSide: 'left' | 'right' | null;
  meters: { id: string; name: string; lux: number; stop: string }[];
  power: ReturnType<typeof readPower>;
  notes: string[]; words: string;
};

const place = (deg: number): string => {
  const a = Math.abs(deg); const side = deg > 0 ? 'right' : 'left';
  if (a <= 22.5) return 'from the front, near the camera';
  if (a <= 67.5) return `from the front ${side}`;
  if (a <= 112.5) return `from camera ${side}`;
  if (a <= 157.5) return `from behind on the ${side}`;
  return 'from behind';
};
const ownSide = (deg: number, name: string): string => {
  const a = Math.abs(deg); const side = deg > 0 ? 'right' : 'left';
  if (a <= 22.5) return `in front of ${name}`;
  if (a <= 67.5) return `in front of ${name} on ${name}'s ${side}`;
  if (a <= 112.5) return `on ${name}'s ${side}`;
  if (a <= 157.5) return `behind ${name} on ${name}'s ${side}`;
  return `behind ${name}`;
};
const height = (deg: number): string => (deg > 60 ? 'from above' : deg > 25 ? 'high' : deg < -8 ? 'from below' : 'at face height');
const colour = (kelvin: number | null): string => (kelvin === null ? '' : kelvin <= 3600 ? 'warm ' : kelvin < 5000 ? 'neutral white ' : kelvin <= 6200 ? 'daylight white ' : 'cool blue ');

const kelvinOf = (entry: LitLight): number | null => (entry.light.useTemperature && entry.light.temperature ? entry.light.temperature : fixtureById(entry.gear?.model)?.kelvin ?? null);
const isSoft = (entry: LitLight): boolean => shaperById(entry.gear?.shaper)?.soft ?? (fixtureById(entry.gear?.model)?.kind === 'panel' || fixtureById(entry.gear?.model)?.kind === 'tube' || entry.light.type === 'area');
/** Only to order lights by strength: a set light without a real lamp has no lux. */
const weight = (entry: LitLight, face: Vec, lux: number | null): number => {
  if (lux !== null) return lux;
  if (isSunLight(entry.light)) return 5000 * entry.dim;
  const d = Math.max(0.5, Math.hypot(face.x - entry.position.x, face.y - entry.position.y, face.z - entry.position.z));
  return ((entry.light.power ?? entry.light.intensity * 50) * entry.dim * 2) / d ** 2;
};

/** Every new set has a sun so that the 3D view is not dark. Next to real lamps it counts only when the user has given the place and time of the sun. */
const sunCounts = (host: Host): boolean => Boolean(host.stage.plan?.sun) || !(host.lights ?? []).some((light) => host.stage.plan?.lighting?.gear?.[light.id]);

const shotContext = (host: Host, shotId: string | null | undefined) => {
  const stage = host.stage;
  const shot = stage.shots.find((entry) => entry.id === shotId) ?? null;
  const timeS = shot?.startS ?? 0;
  const chars = charactersAt(stage, timeS).filter((entry) => !entry.hidden);
  const cams = camerasAt(stage, timeS, chars);
  const camera = cams.find((entry) => entry.id === (shot?.cameraId ?? stage.activeCameraId)) ?? cams[0] ?? null;
  const row = shot ? shotRows(stage).find((entry) => entry.id === shot.id) : undefined;
  const subject = chars.find((entry) => entry.id === row?.subjects[0]?.id) ?? chars[0] ?? null;
  const setup = setupForShot(stage.plan?.lighting, shot?.id);
  return { stage, shot, timeS, camera, subject, setup, face: subject ? { x: subject.position.x, y: eyeHeightM(subject), z: subject.position.z } : null, entries: activeLights(host.lights, stage.plan?.lighting, setup).filter((entry) => !isSunLight(entry.light) || sunCounts(host)) };
};

export const readLighting = (host: Host, shotId?: string | null): LightingReading => {
  const { stage, shot, camera, subject, setup, face, entries } = shotContext(host, shotId);
  const plan = stage.plan?.lighting;
  const blocked = blocker(host);
  const exposure = plan?.exposure ?? DEFAULT_EXPOSURE;
  const notes: string[] = [];
  let lights: ShotLight[] = [];
  let faceLux: number | null = null;
  let contrast: ReturnType<typeof readFace> = null;
  const eye = camera?.position ?? null;

  if (subject && face) {
    const toCamera = eye ? Math.atan2(eye.x - face.x, -(eye.z - face.z)) * DEG : -subject.yawDeg;
    const seen = entries.map((entry) => {
      const sun = isSunLight(entry.light);
      const way = sun ? { x: -entry.forward.x, y: -entry.forward.y, z: -entry.forward.z } : unit({ x: entry.position.x - face.x, y: entry.position.y - face.y, z: entry.position.z - face.z });
      const lux = luxAt(entry, face, blocked);
      const worldDeg = Math.atan2(way.x, -way.z) * DEG;
      // Seen from the person towards the camera, a clockwise turn goes to the camera's left.
      const light: ShotLight = {
        id: entry.light.id, name: entry.light.name || entry.light.id, role: 'fill', worldDeg: (worldDeg + 360) % 360, fromCameraDeg: wrap(toCamera - worldDeg), fromFaceDeg: wrap(worldDeg + subject.yawDeg),
        elevationDeg: Math.atan2(way.y, Math.hypot(way.x, way.z)) * DEG, lux, soft: isSoft(entry), kelvin: kelvinOf(entry),
      };
      const reach = lux === null && blocked(sun ? { x: face.x + way.x * 200, y: face.y + way.y * 200, z: face.z + way.z * 200 } : entry.position, face) ? 0 : weight(entry, face, lux);
      return { light, reach };
    }).filter((entry) => entry.reach > 0.5).sort((a, b) => b.reach - a.reach);
    const strongest = seen[0]?.reach ?? 0;
    // The strongest light the face can see is the key; what comes from behind is a back light.
    const key = seen.find((entry) => Math.abs(entry.light.fromFaceDeg) <= 115) ?? seen[0];
    lights = seen.filter((entry) => entry.reach >= strongest / 64).map(({ light }) => ({ ...light, role: light === key?.light ? 'key' : Math.abs(light.fromCameraDeg) > 112.5 ? 'back' : 'fill' }));
    lights.sort((a, b) => Number(b.role === 'key') - Number(a.role === 'key'));
    if (entries.some((entry) => entry.gear)) {
      const toEye = eye ? unit({ x: eye.x - face.x, y: eye.y - face.y, z: eye.z - face.z }) : { x: 0, y: 0, z: 1 };
      faceLux = totalLux(entries, face, toEye, 'dome', blocked);
      contrast = readFace(entries, face, subject.yawDeg, blocked);
    }
  } else notes.push('Put a person on the plan to get a reading on the face.');
  const nameless = entries.filter((entry) => !entry.gear && !isSunLight(entry.light));
  if (nameless.length) notes.push(`Not in the reading, no real lamp chosen: ${nameless.map((entry) => entry.light.name || entry.light.id).join(', ')}.`);
  if (entries.some((entry) => isSunLight(entry.light))) notes.push('The sun is in the words and the picture, but not in the reading.');
  if (entries.some((entry) => entry.gear?.shaper)) notes.push('What a shaper takes away is an estimate.');
  if (entries.some((entry) => fixtureById(entry.gear?.model)?.estimate)) notes.push('At least one light has only estimated figures.');

  const power = readPower(host.lights, plan);
  const meters = (plan?.meters ?? []).map((meter) => {
    const facing = eye ? unit({ x: eye.x - meter.x, y: eye.y - meter.y, z: eye.z - meter.z }) : { x: 0, y: 0, z: 1 };
    const lux = totalLux(entries, meter, facing, 'dome', blocked);
    return { id: meter.id, name: meter.name, lux, stop: stopLabel(fStopFor(lux, exposure.iso, exposure.shutter)) };
  });
  const reading: LightingReading = {
    shotId: shot?.id ?? null, cameraId: camera?.id ?? null, setupName: setup?.name ?? null, subject: subject ? { id: subject.id, name: subject.name } : null, lights, faceLux,
    stop: faceLux === null ? null : stopLabel(fStopFor(faceLux, exposure.iso, exposure.shutter)), ratio: contrast ? ratioLabel(contrast.ratio) : null, stopsDarker: contrast ? contrast.stops : null, brightSide: contrast?.brightSide ?? null,
    meters, power, notes, words: '',
  };
  reading.words = lightWords(reading);
  return reading;
};

/** Plain words for an image or video model. The first sentence is the same in every shot while the person and the light stay. */
const lightWords = (reading: LightingReading): string => {
  const key = reading.lights[0];
  if (!key || !reading.subject) return '';
  const name = reading.subject.name;
  const say = (light: ShotLight) => `${light.soft ? 'soft' : 'hard'} ${colour(light.kelvin)}`.trim();
  const others = reading.lights.slice(1, 4).map((light) => `${say(light)} ${light.role === 'back' ? 'back light' : 'weaker fill light'} ${place(light.fromCameraDeg)}`);
  const stops = reading.stopsDarker;
  const dark = stops === null ? '' : stops < 0.4 ? ' Both sides of the face are equally bright.' : stops > 5 ? ' The other side of the face is almost black.' : ` The dark side of the face is about ${stops < 0.8 ? 'half a stop' : stops < 1.5 ? 'one stop' : `${Math.round(stops)} stops`} darker.`;
  return `The key light stands ${ownSide(key.fromFaceDeg, name)} and does not move between shots. In this view: ${say(key)} key light ${place(key.fromCameraDeg)}, ${height(key.elevationDeg)}${others.length ? `; ${others.join('; ')}` : ''}.${dark}`;
};

// ---- reference frame ---------------------------------------------------------------------------------------------------------------

const rgb = (hex: string): [number, number, number] => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); const v = m ? parseInt(m[1], 16) : 0xffffff; return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };

/** Picture of the shot lit by the plan, without names or lines, so a picture model does not copy them. */
export const lightingFrame = (host: Host, shotId: string | null | undefined, widthPx = 960) => {
  const { camera, timeS, face, entries } = shotContext(host, shotId);
  if (!camera) return null;
  const blocked = blocker(host);
  const lamps = entries.map((entry) => ({ entry, sun: isSunLight(entry.light), tint: rgb(kelvinOf(entry) ? kelvinToHex(kelvinOf(entry)!) : lightColor(entry.light)) }));
  const strength = (lamp: (typeof lamps)[number], point: Vec, normal: Vec): number => {
    const { entry, sun } = lamp;
    const way = sun ? { x: -entry.forward.x, y: -entry.forward.y, z: -entry.forward.z } : unit({ x: entry.position.x - point.x, y: entry.position.y - point.y, z: entry.position.z - point.z });
    const cos = way.x * normal.x + way.y * normal.y + way.z * normal.z;
    if (cos <= 0) return 0;
    const near = { x: point.x + normal.x * 0.05, y: point.y + normal.y * 0.05, z: point.z + normal.z * 0.05 };
    const lux = luxAt(entry, near, blocked);
    if (lux !== null) return lux * cos;
    const from = sun ? { x: near.x + way.x * 200, y: near.y + way.y * 200, z: near.z + way.z * 200 } : entry.position;
    return blocked(from, near) ? 0 : weight(entry, near, null) * cos;
  };
  const onFace = face ? lamps.map((lamp) => { const p = lamp.entry.position; const way = lamp.sun ? { x: -lamp.entry.forward.x, y: -lamp.entry.forward.y, z: -lamp.entry.forward.z } : unit({ x: p.x - face.x, y: p.y - face.y, z: p.z - face.z }); return strength(lamp, face, way); }) : [];
  const white = Math.max(1, ...onFace);
  const lightAt: LightAt = (point, normal) => {
    const sum = [0, 0, 0];
    for (const lamp of lamps) { const s = strength(lamp, point, normal) / white; for (let i = 0; i < 3; i += 1) sum[i] += s * lamp.tint[i]; }
    return sum.map((value) => Math.min(1.2, 0.06 + 0.94 * value ** (1 / 2.2))) as [number, number, number];
  };
  return renderCameraView(host, camera.id, timeS, widthPx, lightAt);
};
export const lightingFrameSvg = (host: Host, shotId: string | null | undefined, widthPx = 960): { svg: string; width: number; height: number } | null => {
  const frame = lightingFrame(host, shotId, widthPx);
  return frame ? { svg: cameraViewToSvg({ ...frame, labels: [] }, { thirds: false, plain: true }), width: frame.width, height: frame.height } : null;
};

// ---- into the storyboard -------------------------------------------------------------------------------------------------------------

export const LIGHT_LINE = 'Light:';
/** The light words as their own line. A line sent before is replaced; the user's own words stay. */
export const withLightLine = (prompt: string | undefined, words: string): string => [...(prompt ?? '').split(/\r?\n/).filter((line) => !line.startsWith(`${LIGHT_LINE} The key light stands`)), `${LIGHT_LINE} ${words}`].join('\n').trim();

export type LightSend = { shotId: string; code: string; storyboardShot: number; words: string; removesPreset: boolean };
/** What "Use light in AI shots" will do. Only shots that are linked to the Storyboard and have light on a person. */
export const planLightSend = (host: Host, shotPrompts: ShotPrompt[], shotIds?: string[]): { send: LightSend[]; skipped: { code: string; reason: string }[] } => {
  const send: LightSend[] = []; const skipped: { code: string; reason: string }[] = [];
  const done = new Set<number>();
  for (const shot of orderedShots(host.stage)) {
    if (shotIds?.length && !shotIds.includes(shot.id)) continue;
    const code = `${shot.number}${shot.version}`;
    const target = shotPrompts.find((entry) => entry.shot === shot.storyboardShot);
    if (!target) { skipped.push({ code, reason: 'not in the Storyboard yet' }); continue; }
    if (done.has(target.shot)) { skipped.push({ code, reason: `Storyboard shot ${target.shot} already gets another one` }); continue; }
    const { words } = readLighting(host, shot.id);
    if (!words) { skipped.push({ code, reason: 'no light on a person' }); continue; }
    done.add(target.shot);
    send.push({ shotId: shot.id, code, storyboardShot: target.shot, words, removesPreset: Boolean(target.lightingPresetId) });
  }
  return { send, skipped };
};
/** Takes the light out again: only what the send changed, and only where it is still as the send left it, so later edits stay. */
export const takeLightOut = (shotPrompts: ShotPrompt[], before: ShotPrompt[], sent: ShotPrompt[]): ShotPrompt[] => shotPrompts.map((entry) => {
  const old = before.find((one) => one.shot === entry.shot) as Record<string, unknown> | undefined;
  const lit = sent.find((one) => one.shot === entry.shot) as Record<string, unknown> | undefined;
  if (!old || !lit) return entry;
  const now = { ...entry } as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(old), ...Object.keys(lit)])) if (old[key] !== lit[key] && now[key] === lit[key]) { if (old[key] === undefined) delete now[key]; else now[key] = old[key]; }
  return now as unknown as ShotPrompt;
});

export const applyLightSend = (shotPrompts: ShotPrompt[], send: LightSend[], frames: Record<string, string>): ShotPrompt[] => shotPrompts.map((entry) => {
  const item = send.find((one) => one.storyboardShot === entry.shot);
  if (!item) return entry;
  // The picture prompt uses the refined prompt first, then the prompt, then the description, so the light must not hide any of them.
  // A lighting preset would say something else than the plan.
  return { ...entry, prompt: withLightLine(entry.prompt?.trim() ? entry.prompt : entry.description, item.words), ...(entry.continuityRefinedPrompt?.trim() ? { continuityRefinedPrompt: withLightLine(entry.continuityRefinedPrompt, item.words) } : {}), ...(entry.lightingPresetId ? { lightingPresetId: undefined } : {}), ...(frames[item.shotId] ? { sketchUrl: frames[item.shotId] } : {}) };
});

