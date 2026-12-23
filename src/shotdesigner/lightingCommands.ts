/** Commands of the lighting plan. Lights are the lights of the shared set, so Set Design shows them too. */
import type { SetDesignLight } from '../types';
import { charactersAt, eyeHeightM, finite, makeStageId, type StageState } from '../scene/stageModel.ts';
import { fixtureById, headOf, LIGHT_FIXTURES, LIGHT_SHAPERS } from '../scene/lightFixtures.ts';
import { DEFAULT_EXPOSURE, DEFAULT_MAINS, MAX_METERS, MAX_SETUPS, normalizeGear, normalizeLighting, type LightGear, type LightingPlan, type LightSetup } from '../scene/lightingPlan.ts';
import { shaped } from '../scene/lightMeter.ts';
import { forwardFromRotation, lookAtRotation } from '../setdesign/coords.ts';
import type { BlockingCommand, ParamSpec } from './commands.ts';
import type { StageHost } from './planModel.ts';

type Host = StageHost & { stage: StageState };
const num = (description: string, required = false): ParamSpec => ({ type: 'number', description, required });
const text = (description: string, required = false, values?: readonly string[]): ParamSpec => ({ type: 'string', description, required, enum: values });
const bool = (description: string): ParamSpec => ({ type: 'boolean', description });
const fail = (message: string): never => { throw new Error(message); };

const lightingOf = (host: Host): LightingPlan => host.stage.plan?.lighting ?? {};
const withLighting = (host: Host, patch: Partial<LightingPlan>): Host => {
  const { lighting: _old, ...plan } = host.stage.plan ?? {};
  const lighting = normalizeLighting({ ...lightingOf(host), ...patch });
  return { ...host, stage: { ...host.stage, plan: { ...plan, ...(lighting ? { lighting } : {}) } } };
};
const findLight = (host: Host, key: unknown): SetDesignLight => {
  const lights = (host.lights ?? []).filter((light) => light.type !== 'ambient');
  return lights.find((light) => light.id === key) ?? lights.find((light) => (light.name || '').toLowerCase() === String(key).toLowerCase()) ?? fail(`No light "${key}".`);
};
const findSetup = (host: Host, key: unknown): LightSetup => {
  const setups = lightingOf(host).setups ?? [];
  return setups.find((setup) => setup.id === key) ?? setups.find((setup) => setup.name.toLowerCase() === String(key).toLowerCase()) ?? fail(`No light setup "${key}".`);
};
const shotIds = (host: Host, raw: unknown): string[] => (Array.isArray(raw) ? raw : []).map((key) => {
  const shot = host.stage.shots.find((entry) => entry.id === key) ?? host.stage.shots.find((entry) => `${entry.number}${entry.version}`.toUpperCase() === String(key).toUpperCase());
  return shot?.id ?? fail(`No shot "${key}".`);
});

/** How the lamp looks in the 3D view of Set Design. Only the look: the meter uses the maker's figures. */
const look = (gear: LightGear): Partial<SetDesignLight> => {
  const fixture = fixtureById(gear.model)!;
  const head = headOf(fixture, gear.head);
  const { beamDeg } = shaped(head.beamDeg, gear.shaper);
  const last = head.lux[head.lux.length - 1];
  const power = Math.round(Math.min(1500, Math.max(20, 6 * Math.sqrt(last[1] * last[0] ** 2))) * (gear.dim ?? 1));
  const soft = fixture.kind === 'panel' || gear.shaper === 'softbox' || gear.shaper === 'diffusion' || gear.shaper === 'bounce';
  return {
    power, temperature: fixture.kelvin, useTemperature: true,
    ...(beamDeg >= 360 ? { type: 'point' as const } : soft ? { type: 'area' as const, size: fixture.kind === 'panel' && !gear.shaper ? 0.6 : 0.9 } : { type: 'spot' as const, spotSize: Math.round(Math.min(150, beamDeg * 1.4)), spotBlend: 0.5 }),
  };
};

/** Where a light points: a named person, a point on the plan, or the face of the first person. */
const aimPoint = (host: Host, timeS: number, p: Record<string, unknown>) => {
  const chars = charactersAt(host.stage, timeS);
  if (p.aimX !== undefined && p.aimZ !== undefined) return { x: finite(p.aimX, 0), y: finite(p.aimHeight, 1.5, 0, 100), z: finite(p.aimZ, 0) };
  const chr = p.aimAt ? chars.find((c) => c.id === p.aimAt) ?? chars.find((c) => c.name.toLowerCase() === String(p.aimAt).toLowerCase()) ?? fail(`No person "${p.aimAt}".`) : chars[0];
  return chr ? { x: chr.position.x, y: eyeHeightM(chr), z: chr.position.z } : { x: 0, y: 1.5, z: 0 };
};
const gearFrom = (base: Partial<LightGear>, p: Record<string, unknown>): LightGear => {
  const raw = { ...base, ...(p.model !== undefined ? { model: p.model, ...(p.model !== base.model ? { head: undefined } : {}) } : {}), ...(p.head !== undefined ? { head: p.head } : {}), ...(p.shaper !== undefined ? { shaper: p.shaper === 'none' ? undefined : p.shaper } : {}), ...(p.cut !== undefined ? { cut: p.cut } : {}), ...(p.dimPercent !== undefined ? { dim: finite(p.dimPercent, 100, 0, 100) / 100 } : {}) };
  return normalizeGear(raw) ?? fail('Choose a light from the list (model).');
};
const MODELS = LIGHT_FIXTURES.map((entry) => entry.id);
const GEAR_PARAMS = {
  head: text('Reflector or zoom position of this light; the first one when left out'),
  shaper: text('Light shaper', false, ['none', ...LIGHT_SHAPERS.map((entry) => entry.id)]),
  cut: text('Side the black flag cuts, seen from the lamp', false, ['left', 'right', 'top', 'bottom']),
  dimPercent: num('Brightness 0 to 100'),
};
const AIM_PARAMS = { aimAt: text('Person the light points at (ID or name)'), aimX: num('Point to aim at: x in m'), aimZ: num('Point to aim at: z in m'), aimHeight: num('Point to aim at: height in m') };

export const LIGHTING_COMMANDS: BlockingCommand[] = [
  {
    id: 'light.add', label: 'Add light', group: 'Lighting',
    description: 'Add a real light to the shared set. It points at the first person unless you say otherwise.',
    params: { model: text('Light from the list', true, MODELS), x: num('x in m', true), z: num('z in m', true), heightM: num('Height in m (default 2.2)'), name: text('Name, for example Key'), ...GEAR_PARAMS, ...AIM_PARAMS },
    run: ({ host, timeS }, p) => {
      const gear = gearFrom({}, p);
      const fixture = fixtureById(gear.model)!;
      const names = new Set((host.lights ?? []).map((light) => light.name));
      const wanted = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 60) : fixture.label;
      let name = wanted;
      for (let i = 2; names.has(name); i += 1) name = `${wanted} ${i}`;
      const position = { x: finite(p.x, 0), y: finite(p.heightM, 2.2, 0, 50), z: finite(p.z, 0) };
      const light: SetDesignLight = { id: makeStageId('light'), name, type: 'spot', color: '#ffffff', intensity: 1, castShadow: true, position, rotation: lookAtRotation(position, aimPoint(host, timeS, p)), ...look(gear) };
      const next = withLighting(host, { gear: { ...lightingOf(host).gear, [light.id]: gear } });
      return { host: { ...next, lights: [...(host.lights ?? []), light] }, result: { id: light.id, name }, select: [light.id] };
    },
  },
  {
    id: 'light.setGear', label: 'Choose lamp and shaper', group: 'Lighting',
    description: 'Say which real light a light of the set is, and its reflector, shaper and brightness.',
    params: { id: text('Light ID or name', true), model: text('Light from the list', false, MODELS), ...GEAR_PARAMS },
    run: ({ host }, p) => {
      const light = findLight(host, p.id);
      if (light.type === 'sun' || light.type === 'directional') fail('The sun has no lamp.');
      const gear = gearFrom(lightingOf(host).gear?.[light.id] ?? {}, p);
      const next = withLighting(host, { gear: { ...lightingOf(host).gear, [light.id]: gear } });
      return { host: { ...next, lights: host.lights.map((entry) => (entry.id === light.id ? { ...entry, ...look(gear) } : entry)) }, result: { id: light.id, ...gear } };
    },
  },
  {
    id: 'light.move', label: 'Move or aim light', group: 'Lighting',
    description: 'Move a light, change its height or aim it. Without an aim it keeps pointing at the same spot when it moves.',
    params: { id: text('Light ID or name', true), x: num('x in m'), z: num('z in m'), heightM: num('Height in m'), name: text('New name'), ...AIM_PARAMS },
    run: ({ host, timeS }, p) => {
      const light = findLight(host, p.id);
      const old = light.position ?? { x: 0, y: 3, z: 0 };
      const position = { x: finite(p.x, old.x), y: finite(p.heightM, old.y, 0, 50), z: finite(p.z, old.z) };
      const aims = p.aimAt !== undefined || p.aimX !== undefined;
      const sun = light.type === 'sun' || light.type === 'directional';
      let rotation = light.rotation;
      if (aims) rotation = lookAtRotation(position, aimPoint(host, timeS, p));
      else if (!sun && (position.x !== old.x || position.y !== old.y || position.z !== old.z)) {
        // Keep the lit spot: the point at the height of a face along the beam, or 3 m ahead.
        const f = forwardFromRotation(light.rotation ?? { x: -90, y: 0, z: 0 });
        const reach = f.y < -0.05 && old.y > 1.6 ? Math.min(30, (old.y - 1.5) / -f.y) : 3;
        rotation = lookAtRotation(position, { x: old.x + f.x * reach, y: old.y + f.y * reach, z: old.z + f.z * reach });
      }
      const name = typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim().slice(0, 60) } : {};
      return { host: { ...host, lights: host.lights.map((entry) => (entry.id === light.id ? { ...entry, position, rotation, ...name } : entry)) }, result: { id: light.id }, select: [light.id] };
    },
  },
  {
    id: 'light.delete', label: 'Delete light', group: 'Lighting',
    description: 'Delete a light from the shared set.',
    params: { id: text('Light ID or name', true) },
    run: ({ host }, p) => {
      const light = findLight(host, p.id);
      const { [light.id]: _gone, ...gear } = lightingOf(host).gear ?? {};
      const setups = (lightingOf(host).setups ?? []).map((setup) => { const { [light.id]: _l, ...lights } = setup.lights; return { ...setup, lights }; });
      return { host: { ...withLighting(host, { gear, setups }), lights: host.lights.filter((entry) => entry.id !== light.id) }, result: { deleted: light.id }, select: [] };
    },
  },
  {
    id: 'setup.add', label: 'Add light setup', group: 'Lighting',
    description: 'A light setup says which lights are on, and how bright, for some shots. Shots without a setup use the lights as they stand.',
    params: { name: text('Name'), shotIds: { type: 'array', description: 'Shot IDs or codes such as 1A' } },
    run: ({ host }, p) => {
      const setups = lightingOf(host).setups ?? [];
      if (setups.length >= MAX_SETUPS) fail(`A plan can hold ${MAX_SETUPS} light setups.`);
      const ids = shotIds(host, p.shotIds);
      const setup: LightSetup = { id: makeStageId('setup'), name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Setup ${setups.length + 1}`, shotIds: ids, lights: {} };
      return { host: withLighting(host, { setups: [...setups.map((entry) => ({ ...entry, shotIds: entry.shotIds.filter((id) => !ids.includes(id)) })), setup] }), result: { id: setup.id, name: setup.name } };
    },
  },
  {
    id: 'setup.update', label: 'Change light setup', group: 'Lighting',
    description: 'Change the name or the shots of a light setup. A shot can be in one setup only.',
    params: { id: text('Setup ID or name', true), name: text('Name'), shotIds: { type: 'array', description: 'All shots of this setup: IDs or codes' } },
    run: ({ host }, p) => {
      const setup = findSetup(host, p.id);
      const ids = p.shotIds === undefined ? setup.shotIds : shotIds(host, p.shotIds);
      const setups = lightingOf(host).setups!.map((entry) => (entry.id === setup.id ? { ...entry, shotIds: ids, ...(typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim() } : {}) } : { ...entry, shotIds: entry.shotIds.filter((id) => !ids.includes(id)) }));
      return { host: withLighting(host, { setups }), result: { id: setup.id } };
    },
  },
  {
    id: 'setup.setLight', label: 'Light in this setup', group: 'Lighting',
    description: 'Switch a light on or off, or change its brightness, in one setup only.',
    params: { id: text('Setup ID or name', true), lightId: text('Light ID or name', true), on: bool('On or off'), dimPercent: num('Brightness 0 to 100') },
    run: ({ host }, p) => {
      const setup = findSetup(host, p.id);
      const light = findLight(host, p.lightId);
      const change = { ...setup.lights[light.id] };
      if (p.on === true) delete change.off;
      if (p.on === false) change.off = true;
      if (p.dimPercent !== undefined) change.dim = finite(p.dimPercent, 100, 0, 100) / 100;
      return { host: withLighting(host, { setups: lightingOf(host).setups!.map((entry) => (entry.id === setup.id ? { ...entry, lights: { ...entry.lights, [light.id]: change } } : entry)) }), result: { setup: setup.id, light: light.id, ...change } };
    },
  },
  {
    id: 'setup.delete', label: 'Delete light setup', group: 'Lighting',
    description: 'Delete a light setup. Its shots use the lights as they stand.',
    params: { id: text('Setup ID or name', true) },
    run: ({ host }, p) => { const setup = findSetup(host, p.id); return { host: withLighting(host, { setups: lightingOf(host).setups!.filter((entry) => entry.id !== setup.id) }), result: { deleted: setup.id } }; },
  },
  {
    id: 'meter.add', label: 'Add light meter', group: 'Lighting',
    description: 'Put a light meter on the plan. It faces the camera of the shot.',
    params: { x: num('x in m', true), z: num('z in m', true), heightM: num('Height in m (default 1.5)'), name: text('Name') },
    run: ({ host }, p) => {
      const meters = lightingOf(host).meters ?? [];
      if (meters.length >= MAX_METERS) fail(`A plan can hold ${MAX_METERS} light meters.`);
      const meter = { id: makeStageId('meter'), name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Meter ${meters.length + 1}`, x: finite(p.x, 0), y: finite(p.heightM, 1.5, 0, 50), z: finite(p.z, 0) };
      return { host: withLighting(host, { meters: [...meters, meter] }), result: { id: meter.id } };
    },
  },
  {
    id: 'meter.move', label: 'Move light meter', group: 'Lighting',
    description: 'Move a light meter.',
    params: { id: text('Meter ID', true), x: num('x in m'), z: num('z in m'), heightM: num('Height in m') },
    run: ({ host }, p) => {
      const meters = lightingOf(host).meters ?? [];
      if (!meters.some((meter) => meter.id === p.id)) fail('Light meter not found.');
      return { host: withLighting(host, { meters: meters.map((meter) => (meter.id === p.id ? { ...meter, x: finite(p.x, meter.x), y: finite(p.heightM, meter.y, 0, 50), z: finite(p.z, meter.z) } : meter)) }) };
    },
  },
  {
    id: 'meter.delete', label: 'Delete light meter', group: 'Lighting',
    description: 'Delete a light meter.',
    params: { id: text('Meter ID', true) },
    run: ({ host }, p) => {
      const meters = lightingOf(host).meters ?? [];
      if (!meters.some((meter) => meter.id === p.id)) fail('Light meter not found.');
      return { host: withLighting(host, { meters: meters.filter((meter) => meter.id !== p.id) }) };
    },
  },
  {
    id: 'light.setMains', label: 'Mains power', group: 'Lighting',
    description: 'Voltage and breaker of the location, for the power estimate. An electrician must check the result.',
    params: { volts: num('Volts (default 230)'), amps: num('Breaker in ampere (default 10)') },
    run: ({ host }, p) => { const now = lightingOf(host).mains ?? DEFAULT_MAINS; return { host: withLighting(host, { mains: { volts: finite(p.volts, now.volts, 50, 500), amps: finite(p.amps, now.amps, 1, 1000) } }) }; },
  },
  {
    id: 'light.setExposure', label: 'Camera exposure', group: 'Lighting',
    description: 'ISO and shutter for the f-stop of the light meters.',
    params: { iso: num('ISO (default 800)'), shutter: num('Shutter as 1/x second (default 50)') },
    run: ({ host }, p) => { const now = lightingOf(host).exposure ?? DEFAULT_EXPOSURE; return { host: withLighting(host, { exposure: { iso: finite(p.iso, now.iso, 25, 102400), shutter: finite(p.shutter, now.shutter, 1, 8000) } }) }; },
  },
];
