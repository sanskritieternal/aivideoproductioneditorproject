/**
 * Sun, sky, exposure and quality of a set (plan 110, moved from the Classic tab). The sun is the set's
 * own sun light, the one Scene Map shows; the rest is saved on `world`.
 */
import type { SetDesignLight, SetDesignState } from '../types';
import { findSunLight, sunFromLight, withSun } from '../scene/sharedSun.ts';
import { clampRenderExposure } from '../utils/setDesignRender.ts';

export type SunChange = { azimuth?: number; elevation?: number; power?: number; on?: boolean };
export type RenderChange = { quality?: string; exposure?: number; sky?: boolean; hdriBackground?: boolean; sun?: SunChange };

const QUALITIES = ['realtime', 'cinematic', 'final'] as const;

export const setSun = (scene: SetDesignState, change: SunChange): SetDesignLight[] => {
  const { azimuth, elevation, power, on } = change;
  let lights = scene.lights;
  const current = findSunLight(lights);
  const turn = azimuth !== undefined || elevation !== undefined;
  if (turn || (!current && (on === true || power !== undefined))) {
    const now = sunFromLight(current);
    lights = withSun(lights, { azimuthDeg: azimuth ?? now?.azimuthDeg ?? 145, elevationDeg: Math.min(90, Math.max(-5, elevation ?? now?.elevationDeg ?? 30)) });
  }
  const sun = findSunLight(lights);
  if (!sun || (power === undefined && on === undefined)) return lights;
  const next: SetDesignLight = { ...sun };
  if (power !== undefined) next.power = Math.min(20, Math.max(0, power));
  if (on === true) delete next.hidden;
  if (on === false) next.hidden = true;
  return lights.map((light) => (light === sun ? next : light));
};

export const applyRender = (scene: SetDesignState, change: RenderChange): SetDesignState => {
  const { quality, exposure, sky, hdriBackground, sun } = change;
  const world = { ...(scene.world || { color: '#3d3d40', strength: 0.6 }) };
  if (quality !== undefined) {
    if (quality === 'standard') delete world.quality;
    else if ((QUALITIES as readonly string[]).includes(quality)) world.quality = quality as (typeof QUALITIES)[number];
    else throw new Error('quality must be standard, realtime, cinematic or final.');
  }
  if (exposure !== undefined) world.exposure = clampRenderExposure(exposure);
  if (sky !== undefined) world.sky = sky;
  if (hdriBackground !== undefined && world.hdriUrl) world.hdriBackground = hdriBackground;
  const lights = sun ? setSun(scene, sun) : scene.lights;
  return { ...scene, world, lights };
};
