import test from 'node:test';
import assert from 'node:assert/strict';

import type { SetDesignState } from '../types';
import { createSetDesignBus } from './bus.ts';
import { copyProjectBeforeFold, needsFoldCopy } from './foldCopy.ts';

/** A set as the Classic tab saved it, with fields this version does not know (`x…`). */
const classicSet = () => ({
  xRoot: 'root',
  assets: [{ id: 'a1', name: 'Crate', kind: 'primitive', primitive: 'box', position: { x: 1, y: 2, z: 3 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, material: { color: '#ff0000', xMaterial: 1 }, xAsset: 'asset' }],
  lights: [{ id: 'light-ambient', type: 'ambient', color: '#ffffff', intensity: 0.6, xLight: 'light' }],
  grid: { enabled: true, size: 12, divisions: 6, snapEnabled: true, snap: 0.25, xGrid: 'grid' },
  camera: { position: { x: 6, y: 4, z: 6 }, target: { x: 0, y: 1, z: 0 }, fov: 45, xCamera: 'camera' },
  cameraPath: { keyframes: [{ id: 'k1', time: 0, camera: { position: { x: 1, y: 1, z: 1 }, target: { x: 0, y: 0, z: 0 }, fov: 40 }, xKey: 'key' }], durationSeconds: 4, fps: 24, xPath: 'path' },
  world: { color: '#101010', strength: 1, hdriUrl: 'https://example.invalid/a.hdr', hdriBackground: true, xWorld: 'world' },
});

/** Every value of `before` is still in `after` (objects may have gained fields). */
const assertKept = (before: unknown, after: unknown, at = 'set') => {
  if (before && typeof before === 'object') {
    assert.ok(after && typeof after === 'object', `${at} is gone`);
    for (const [key, value] of Object.entries(before)) assertKept(value, (after as Record<string, unknown>)[key], `${at}.${key}`);
  } else assert.equal(after, before, at);
};

test('a Classic-made set saved by the newer tabs keeps every field, unknown ones too', () => {
  let saved = classicSet() as unknown as SetDesignState;
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next; } });
  bus.run('object.add_primitive', { primitive: 'sphere' });
  const before = classicSet();
  assertKept(before, { ...saved, assets: saved.assets.slice(0, 1) });
});

test('moving the view keeps what else is saved on the view camera', () => {
  let saved = classicSet() as unknown as SetDesignState;
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next; } });
  bus.run('cameraPath.seek', { time: 0 });
  assert.equal((saved.camera as unknown as Record<string, unknown>).xCamera, 'camera');
});

test('the project file is copied once, before the newer tabs first save the set', async () => {
  const written: Array<[string, string]> = [];
  const files = { read: async () => '{"setDesign":{}}', write: async (path: string, data: string) => { written.push([path, data]); } };
  const scene = classicSet() as unknown as SetDesignState;
  assert.equal(needsFoldCopy(scene), true);
  const path = await copyProjectBeforeFold(files, new Date('2026-12-31T10:20:30Z'));
  assert.equal(path, 'history/replaced/project_before-set-design-fold_2026-12-31T10-20-30.json');
  assert.deepEqual(written, [[path, '{"setDesign":{}}']]);
  assert.equal(needsFoldCopy({ ...scene, classicFoldCopy: path }), false);
  assert.equal(needsFoldCopy(null), false);
});

test('no copy is claimed when the project file cannot be read', async () => {
  await assert.rejects(copyProjectBeforeFold({ read: async () => null, write: async () => { throw new Error('should not write'); } }), /could not be read/);
});
