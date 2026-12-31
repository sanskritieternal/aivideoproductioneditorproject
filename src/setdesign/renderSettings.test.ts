/** Sky, sun, exposure, quality and render presets, moved from Set Design's Classic tab (plan 110). */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { SetDesignState } from '../types';
import { findSunLight, sunFromLight } from '../scene/sharedSun.ts';
import { createSetDesignBus } from './bus.ts';
import { createSetScene } from './sceneBuilder.ts';

const start = () => {
  let saved = null as SetDesignState | null;
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next; } });
  return { bus, get: () => bus.getScene() };
};

const sunOf = (scene: SetDesignState) => {
  const light = findSunLight(scene.lights)!;
  const sun = sunFromLight(light)!;
  return { light, azimuth: Math.round(sun.azimuthDeg), elevation: Math.round(sun.elevationDeg) };
};

test('sky, exposure and quality are saved in the set', () => {
  const { bus, get } = start();
  bus.run('scene.render', { sky: true, exposure: 9, quality: 'cinematic' });
  assert.deepEqual([get().world!.sky, get().world!.exposure, get().world!.quality], [true, 3, 'cinematic']);
  bus.run('scene.render', { quality: 'standard' });
  assert.equal('quality' in get().world!, false);
  assert.throws(() => bus.run('scene.render', { quality: 'best' }), /standard, realtime, cinematic or final/);
});

test('the sun controls turn the sun light of the set, not a second sun', () => {
  const { bus, get } = start();
  bus.run('scene.sun', { azimuth: 90, elevation: 30, power: 2 });
  bus.run('scene.sun', { elevation: 45 });
  const { light, azimuth, elevation } = sunOf(get());
  assert.deepEqual([azimuth, elevation, light.power], [90, 45, 2]);
  assert.equal(get().lights.filter((l) => l.type === 'sun' || l.type === 'directional').length, 1);
  bus.run('scene.sun', { on: false });
  assert.equal(sunOf(get()).light.hidden, true);
  bus.run('scene.sun', { on: true });
  assert.equal(sunOf(get()).light.hidden, undefined);
});

test('a render preset sets quality, exposure, sky and sun; Classic azimuths are turned round', () => {
  const { bus, get } = start();
  bus.run('scene.render_preset', { preset: 'render-preset-soft-studio' });
  const world = get().world!;
  assert.deepEqual([world.quality, world.exposure, world.sky], ['cinematic', 1.05, false]);
  const { azimuth, elevation, light } = sunOf(get());
  assert.deepEqual([azimuth, elevation, light.power], [35, 32, 1.2]);
  assert.throws(() => bus.run('scene.render_preset', { preset: 'nope' }), /Unknown render preset/);
});

test('the sky is drawn only when it is on and the view is rendered', () => {
  const { bus, get } = start();
  const view = createSetScene({ mode: 'viewport' });
  const sky = () => view.scene.children.find((child) => child.name === 'sky' && child.visible);
  view.sync(get(), { shading: 'rendered' });
  assert.equal(sky(), undefined);
  bus.run('scene.render', { sky: true });
  view.sync(get(), { shading: 'rendered' });
  assert.ok(sky());
  view.sync(get(), { shading: 'solid' });
  assert.equal(sky(), undefined);
  view.sync(get(), { shading: 'rendered', pass: 'depth' });
  assert.equal(sky(), undefined);
  view.dispose();
});
