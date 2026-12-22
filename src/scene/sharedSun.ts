/**
 * One sun for Scene Map and Set Design: the sun light of the set (`SetDesignState.lights`).
 *
 * The place, date and time are only the way to set it. Both pages read the direction from the light itself,
 * so they can never show two different suns, also after the light was turned by hand in Set Design.
 */
import type { SetDesignLight } from '../types';
import { forwardFromRotation, lookAtRotation } from '../setdesign/coords.ts';
import { sunForPlace, type SunAngles, type SunPlace } from './sunPosition.ts';

const RAD = Math.PI / 180;
const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
const SUN_DISTANCE_M = 12;

type Vec = { x: number; y: number; z: number };

export const isSunLight = (light: Pick<SetDesignLight, 'type'> | null | undefined): boolean => light?.type === 'sun' || light?.type === 'directional';

/** The sun of the set: the first visible sun light, else the first hidden one. */
export const findSunLight = (lights: SetDesignLight[] | undefined): SetDesignLight | null => {
  const suns = (Array.isArray(lights) ? lights : []).filter(isSunLight);
  return suns.find((l) => !l.hidden) ?? suns[0] ?? null;
};

/** Unit vector from the set towards the sun. World: x right, y up, -z up the page. */
export const sunVector = ({ azimuthDeg, elevationDeg }: SunAngles, northDeg = 0): Vec => {
  const a = (azimuthDeg + northDeg) * RAD;
  const e = elevationDeg * RAD;
  return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: -Math.cos(a) * Math.cos(e) };
};

/** Direction and height of the sun as the light shows it (the same rule the 3D view uses). */
export const sunFromLight = (light: SetDesignLight | null, northDeg = 0): (SunAngles & { hidden: boolean }) | null => {
  if (!light) return null;
  const shine = forwardFromRotation(light.rotation || { x: -90, y: 0, z: 0 });
  const to = { x: -shine.x, y: -shine.y, z: -shine.z };
  const flat = Math.hypot(to.x, to.z);
  return {
    azimuthDeg: flat < 1e-6 ? 0 : wrap360(Math.atan2(to.x, -to.z) / RAD - northDeg),
    elevationDeg: Math.atan2(to.y, flat) / RAD,
    hidden: light.hidden === true,
  };
};

/** Turn the sun light to these angles. Adds a sun when the set has none; below the horizon it is switched off. */
export const withSun = (lights: SetDesignLight[] | undefined, angles: SunAngles, northDeg = 0): SetDesignLight[] => {
  const list = Array.isArray(lights) ? lights : [];
  const current = findSunLight(list);
  const to = sunVector(angles, northDeg);
  const position = { x: to.x * SUN_DISTANCE_M, y: to.y * SUN_DISTANCE_M, z: to.z * SUN_DISTANCE_M };
  const next: SetDesignLight = {
    ...(current ?? { id: list.some((l) => l.id === 'light-sun') ? `light-sun-${list.length + 1}` : 'light-sun', type: 'sun', name: 'Sun', color: '#ffffff', intensity: 1.2, power: 3, castShadow: true }),
    position,
    rotation: lookAtRotation(position, { x: 0, y: 0, z: 0 }),
  };
  if (angles.elevationDeg <= 0) next.hidden = true; else delete next.hidden;
  return current ? list.map((l) => (l === current ? next : l)) : [...list, next];
};

/** Does the light still stand where the saved place and time put it? */
export const sunMatchesPlace = (light: SetDesignLight | null, place: SunPlace | undefined): boolean => {
  if (!light || !place) return false;
  const wanted = sunForPlace(place);
  const real = sunFromLight(light);
  if (!wanted || !real) return false;
  const a = sunVector(wanted, place.northDeg || 0);
  const b = sunVector(real);
  return a.x * b.x + a.y * b.y + a.z * b.z > Math.cos(0.5 * RAD);
};

/** The Classic tab of Set Design counts its azimuth from the front of the set, the other way round. */
export const classicSunAngles = (light: SetDesignLight | null): { azimuth: number; elevation: number } | null => {
  const sun = sunFromLight(light);
  if (!sun) return null;
  return { azimuth: Math.round(wrap360(180 - sun.azimuthDeg) * 10) / 10, elevation: Math.round(sun.elevationDeg * 10) / 10 };
};
