/** Draws lights, beams and meters on the floor plan. */
import type { StageState } from '../scene/stageModel.ts';
import { fixtureById, headOf } from '../scene/lightFixtures.ts';
import { shaped } from '../scene/lightMeter.ts';
import { forwardFromRotation } from '../setdesign/coords.ts';
import { kelvinToHex, lightColor } from '../setdesign/lightColor.ts';
import type { LightingReading } from './lightingRead.ts';
import { planTheme, type PlanPrim } from './planScene.ts';
import type { StageHost } from './planModel.ts';

const DARKER = '#e0a100';
export const lightPrims = (host: StageHost & { stage: StageState }, reading: LightingReading, k: number, theme: 'dark' | 'light'): PlanPrim[] => {
  const colors = planTheme(theme);
  const plan = host.stage.plan?.lighting;
  const setup = plan?.setups?.find((entry) => reading.shotId && entry.shotIds.includes(reading.shotId));
  const prims: PlanPrim[] = [];
  for (const light of host.lights ?? []) {
    if (light.hidden || !light.position || (light.type !== 'spot' && light.type !== 'area' && light.type !== 'point')) continue;
    const gear = plan?.gear?.[light.id];
    const fixture = fixtureById(gear?.model);
    const on = !setup?.lights[light.id]?.off;
    const { x, z } = light.position;
    const kelvin = light.useTemperature ? light.temperature : fixture?.kelvin;
    // Near white is not seen on white paper.
    const tint = kelvin ? (kelvin >= 5000 && theme === 'light' ? '#4a90d9' : kelvin < 5000 && theme === 'light' ? DARKER : kelvinToHex(kelvin)) : lightColor(light);
    const f = forwardFromRotation(light.rotation ?? { x: -90, y: 0, z: 0 });
    const flat = Math.hypot(f.x, f.z);
    const beam = fixture ? shaped(headOf(fixture, gear?.head).beamDeg, gear?.shaper).beamDeg : light.type === 'spot' ? light.spotSize ?? 45 : 110;
    if (on && beam < 360 && flat > 0.05) {
      const reach = Math.min(6, Math.max(1.5, light.position.y > 1.6 && f.y < -0.05 ? ((light.position.y - 1) / -f.y) * flat : 4));
      const middle = Math.atan2(f.z, f.x); const half = (Math.min(beam, 150) * Math.PI) / 360;
      prims.push({ t: 'poly', closed: true, fill: tint, opacity: 0.2, role: 'cone', objectId: light.id, pts: [[x, z], ...[-1, -0.5, 0, 0.5, 1].map((share) => [x + Math.cos(middle + half * share) * reach, z + Math.sin(middle + half * share) * reach] as [number, number])] });
    }
    prims.push({ t: 'circle', cx: x, cy: z, r: 9 * k, fill: on ? tint : colors.element, stroke: colors.text, sw: 1.5 * k, opacity: on ? 1 : 0.6, role: 'body', objectId: light.id });
    prims.push({ t: 'text', x, y: z + 23 * k, text: `${light.name || light.id}${on ? '' : ' (off)'}`, size: 11 * k, fill: colors.text, anchor: 'middle', halo: colors.halo, role: 'label', objectId: light.id });
  }
  for (const meter of plan?.meters ?? []) {
    const read = reading.meters.find((entry) => entry.id === meter.id);
    prims.push({ t: 'circle', cx: meter.x, cy: meter.z, r: 5 * k, fill: colors.text, stroke: colors.halo, sw: 1.5 * k, role: 'body', objectId: meter.id });
    prims.push({ t: 'text', x: meter.x + 9 * k, y: meter.z + 4 * k, text: read ? `${Math.round(read.lux)} lux, ${read.stop}` : meter.name, size: 11 * k, fill: colors.text, halo: colors.halo, role: 'label', objectId: meter.id });
  }
  return prims;
};
