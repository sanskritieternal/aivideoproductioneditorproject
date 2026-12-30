import test from 'node:test';
import assert from 'node:assert/strict';
import { addGeneratedModel } from './addGeneratedModel.ts';
import { createSetDesignBus } from './bus.ts';
import type { SetDesignState } from '../types';

// A finished 3D job must not write an old copy of the set over newer work, nor touch another project (audit F-0081).

const setUp = (projectKey: () => string | null) => {
  let scene = { assets: [], cameras: [], lights: [] } as unknown as SetDesignState;
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => scene, setScene: (next) => { scene = next; }, getProjectKey: projectKey });
  return { bus, scene: () => scene, change: (next: SetDesignState) => { scene = next; } };
};
const media = { id: 'm1', name: 'chair mesh.glb', type: 'image' as const, url: 'data:model/gltf-binary;base64,Z2xi' };
const object = { url: 'https://example.com/chair.glb', format: 'glb', name: 'Chair', mediaId: 'm1' };

test('the model is added to the set as it is when the job ends', async () => {
  const set = setUp(() => 'F:/one');
  const startedFor = set.bus.projectKey();
  set.change({ ...set.scene(), assets: [{ id: 'later', name: 'Added meanwhile' } as any] });
  const added: unknown[] = [];
  assert.equal(await addGeneratedModel({ startedFor, media: [media], addMedia: (item) => added.push(item), object }, { bus: set.bus }), true);
  assert.deepEqual(set.scene().assets.map((asset) => asset.name), ['Added meanwhile', 'Chair']);
  assert.equal(added.length, 1);
  set.bus.undo();
  assert.deepEqual(set.scene().assets.map((asset) => asset.name), ['Added meanwhile']);
});

test('with another project open, nothing is added and the file goes to its own project', async () => {
  let open = 'F:/one';
  const set = setUp(() => open);
  const startedFor = set.bus.projectKey();
  open = 'F:/two';
  const written: any[] = [];
  const told: string[] = [];
  const added: unknown[] = [];
  const result = await addGeneratedModel(
    { startedFor, media: [media], addMedia: (item) => added.push(item), object },
    { bus: set.bus, writeFile: async (payload) => { written.push(payload); }, tell: (message) => told.push(message) },
  );
  assert.equal(result, false);
  assert.equal(set.scene().assets.length, 0);
  assert.equal(added.length, 0);
  assert.equal(written[0].folderPath, 'F:/one');
  assert.match(written[0].relativePath, /^media\/late-results\/m1_chair_mesh\.glb$/);
  assert.equal(told.length, 1);
});
