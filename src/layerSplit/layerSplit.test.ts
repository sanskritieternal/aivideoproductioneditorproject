import test from 'node:test';
import assert from 'node:assert/strict';
import { composeLayers, growMask, largestDifference, type Pixels } from './splitCore.ts';
import { layersToComposition, layersToDesign } from './layerDelivery.ts';
import { aeLayers } from '../workspaces/fusion-ae/aeOps.ts';
import { createSplitStore, readFound, type SplitDeps } from './splitSession.ts';

const W = 120;
const H = 90;
const make = (colour: (x: number, y: number) => number[]): Pixels => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) data.set([...colour(x, y), 255].slice(0, 4), (y * W + x) * 4);
  return { data, width: W, height: H };
};
let seed = 7;
const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed % 31) - 15; };
/** How much of a round thing covers a pixel, with a soft edge. */
const disc = (cx: number, cy: number, r: number) => (x: number, y: number) => Math.min(1, Math.max(0, (r - Math.hypot(x - cx, y - cy)) / 4 + 0.5));
const person = disc(50, 45, 25);
const ball = disc(70, 50, 12);
const behind = (x: number, y: number) => [x * 2, 120 + y, 255 - x];
/** A flat picture: a noisy scene, a person in front of it and a ball in front of the person. */
const scene = make((x, y) => behind(x, y).map((value, c) => {
  let out = value + noise();
  out += ([220, 170, 20][c] - out) * person(x, y);
  out += ([10, 5, 250][c] - out) * ball(x, y);
  return out;
}));

const session = (patch: Partial<SplitDeps> = {}) => {
  const calls: string[] = [];
  let n = 0;
  const store = createSplitStore({
    find: async () => '{"things":[{"name":"ball","role":"object","box":[470,400,710,720]},{"name":"person","role":"subject","box":[180,200,650,800]}]}',
    // Like a real service: a cut-out with a soft edge that is not quite the true one.
    cutOut: async (crop) => { calls.push(`cut ${crop.width}`); const data = new Uint8ClampedArray(crop.data); const isBall = crop.width < 50; const box = isBall ? { x: 54, y: 34 } : { x: 18, y: 14 };
      for (let i = 0; i < crop.width * crop.height; i += 1) { const x = box.x + (i % crop.width); const y = box.y + Math.floor(i / crop.width); data[i * 4 + 3] = 255 * (isBall ? disc(70, 50, 11) : disc(50, 45, 24))(x, y); }
      return { ...crop, data }; },
    // A fill with a colour shift, as fill models have.
    fill: async () => { calls.push('fill'); return make((x, y) => behind(x, y).map((value) => value + 12)); },
    spend: (what) => { calls.push(`pay ${what}`); }, startTask: () => ({ update: () => {}, complete: () => {}, fail: () => {} }), newId: () => `p${(n += 1)}`, ...patch,
  });
  store.actions.open(scene, 'scene.png');
  return { store, calls };
};

test('the layers put back together are the original picture', async () => {
  const { store, calls } = session();
  await store.actions.find();
  assert.deepEqual(store.getState().pieces.map((piece) => piece.name), ['ball', 'person']);
  const result = await store.actions.split();
  assert.deepEqual(calls.filter((call) => call.startsWith('pay')), ['pay find', 'pay cut', 'pay cut', 'pay fill']);
  assert.equal(result.layers.length, 2);
  const again = composeLayers(result.background, result.layers);
  assert.ok(largestDifference(scene, again) <= 1, `largest difference ${largestDifference(scene, again)}`);
  assert.equal(result.difference, largestDifference(scene, again));
});

test('each layer moves alone, and the gap behind it is filled', async () => {
  const { store } = session();
  await store.actions.find();
  const { background, layers } = await store.actions.split();
  const moved = composeLayers(background, layers, { [layers[0].id]: { x: 0, y: -30 } });
  const at = (picture: Pixels, x: number, y: number) => [...picture.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)];
  assert.deepEqual(at(moved, 40, 45), at(scene, 40, 45), 'the person stays');
  assert.deepEqual(at(moved, 5, 5), at(scene, 5, 5), 'the scene stays');
  const old = at(moved, 78, 50);
  assert.ok(old[2] < 230 && Math.abs(old[0] - 156) < 20, `where the ball was there is scene now (${old})`);
  assert.ok(at(moved, 70, 20)[2] > 240, 'the ball is higher up');
  for (let i = 3; i < background.data.length; i += 4) assert.equal(background.data[i], 255);
  const away = composeLayers(background, layers, { [layers[0].id]: { x: 500, y: 0 }, [layers[1].id]: { x: 500, y: 0 } });
  assert.equal(largestDifference(background, away), 0);
  assert.ok(Math.abs(at(background, 50, 45)[0] - 100) < 12, 'the colour shift of the fill is taken out');
});

test('even a wrong cut-out and a strange fill give the picture back', async () => {
  const { store } = session({ cutOut: async (crop) => { const data = new Uint8ClampedArray(crop.data); for (let i = 3; i < data.length; i += 4) data[i] = (i * 37) % 256; return { ...crop, data }; }, fill: async () => make((x, y) => [(x * 91) % 256, (y * 57) % 256, ((x + y) * 33) % 256]) });
  await store.actions.find();
  assert.ok((await store.actions.split()).difference <= 1);
});

test('what was paid for is used again', async () => {
  let fails = true;
  const { store, calls } = session({ fill: async () => { if (fails) throw new Error('busy'); return make(behind); } });
  await store.actions.find();
  await assert.rejects(store.actions.split(), /busy/);
  assert.equal(store.getState().busy, '');
  fails = false;
  await store.actions.split();
  assert.equal(calls.filter((call) => call === 'pay cut').length, 2);
  await store.actions.split();
  assert.equal(calls.filter((call) => call === 'pay fill').length, 2, 'one failed and one good; the third split is free');
});

test('a limit stops before the request, and an empty part is named', async () => {
  let asked = 0;
  const stopped = session({ spend: () => { throw new Error('Stopped: limit'); }, cutOut: async () => { asked += 1; throw new Error(); } });
  await assert.rejects(stopped.store.actions.split(), /limit/); assert.equal(asked, 0);
  const { store } = session({ cutOut: async (crop) => { const data = new Uint8ClampedArray(crop.data); if (crop.width > 50) for (let i = 3; i < data.length; i += 4) data[i] = 0; return { ...crop, data }; } });
  await store.actions.find();
  assert.deepEqual((await store.actions.split()).missed, ['person']);
});

test('parts can be added, ordered and changed by hand, and a model answer is checked', () => {
  const { store } = session();
  const id = store.actions.add('cup', { x: 10, y: 10, width: 20, height: 20 });
  assert.equal(store.getState().pieces[0].id, id);
  store.actions.move(id, 1); assert.equal(store.getState().pieces[1].id, id);
  store.actions.edit(id, { box: { x: 90, y: -5, width: 50, height: 0 } });
  assert.deepEqual(store.getState().pieces[1].box, { x: 90, y: 0, width: 10, height: 1 });
  assert.throws(() => readFound('sorry'), /cannot read/);
  assert.deepEqual(readFound('{"things":[{"name":"a","box":[0,0,0,0]},{"name":"b","box":["x",1,2,3]},{"name":"","role":"subject","box":[-50,0,2000,500]}]}'), [{ name: 'subject', role: 'subject', box: { x: 0, y: 0, width: 100, height: 50 } }]);
  assert.deepEqual([...growMask([0, 0, 0, 1, 0, 0], 6, 1, 1)], [0, 0, 1, 1, 1, 0]);
});

test('the layers keep their order and place in Design and in Composite', () => {
  const files = [{ name: 'Background', box: { x: 0, y: 0, width: 960, height: 540 }, mediaId: 'm0', url: 'u0' }, { name: 'cup', box: { x: 100, y: 50, width: 200, height: 100 }, mediaId: 'm1', url: 'u1' }];
  const design = layersToDesign(null, { width: 960, height: 540 }, files);
  assert.deepEqual(design.elements.map(({ name, x, y, width, height }) => ({ name, x, y, width, height })), [{ name: 'Background', x: 0, y: 0, width: 1920, height: 1080 }, { name: 'cup', x: 200, y: 100, width: 400, height: 200 }]);
  assert.ok(design.elements[1].zIndex > design.elements[0].zIndex);
  assert.equal(layersToDesign(design, { width: 100, height: 100 }, files.slice(1)).elements.length, 3, 'what is there stays');
  const comp = layersToComposition('x', { width: 960, height: 540 }, files);
  assert.deepEqual([comp.width, comp.height], [960, 540]);
  assert.deepEqual(aeLayers(comp).map((layer) => comp.nodes.find((node) => node.id === layer.sourceId)!.mediaId), ['m1', 'm0'], 'the front layer is on top');
});
