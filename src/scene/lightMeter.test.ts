import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHT_FIXTURES, LIGHT_SHAPERS, type LightFixture } from './lightFixtures.ts';
import { normalizeLighting } from './lightingPlan.ts';
import { activeLights, beamShare, fStopFor, luxAt, luxOnAxis, ratioLabel, readFace, readPower, shaped, stopLabel } from './lightMeter.ts';
import { normalizePlanExtras } from './planExtras.ts';
import { lookAtRotation } from '../setdesign/coords.ts';
import type { SetDesignLight } from '../types';

const lamp = (id: string, position: { x: number; y: number; z: number }, target = { x: 0, y: 1.5, z: 0 }): SetDesignLight => ({ id, name: id, type: 'spot', color: '#ffffff', intensity: 1, castShadow: true, position, rotation: lookAtRotation(position, target) });
const within = (got: number, want: number, share: number, text: string) => assert.ok(Math.abs(got / want - 1) <= share, `${text}: ${got} instead of ${want}`);

test('20 lights and six shapers; every light names its source, and estimates say so', () => {
  assert.ok(LIGHT_FIXTURES.length >= 20);
  assert.ok(LIGHT_FIXTURES.filter((entry) => !entry.estimate).length >= 20, '20 lights with figures of the maker');
  assert.equal(LIGHT_SHAPERS.length, 6);
  assert.equal(new Set(LIGHT_FIXTURES.map((entry) => entry.id)).size, LIGHT_FIXTURES.length);
  for (const entry of LIGHT_FIXTURES) {
    assert.ok(entry.watts > 0 && entry.heads.length && entry.source, entry.id);
    if (entry.estimate) assert.match(entry.source, /^Estimate/); else assert.match(entry.url ?? '', /^https:\/\//, entry.id);
    for (const head of entry.heads) for (let i = 1; i < head.lux.length; i += 1) assert.ok(head.lux[i][0] > head.lux[i - 1][0] && head.lux[i][1] < head.lux[i - 1][1], `${entry.id} ${head.id}`);
  }
});

// Typed again from the makers' pages (see `url` in lightFixtures.ts), so a typing mistake in the table is found.
const PUBLISHED: [string, string, number, number][] = [
  ['aputure-ls-600d-pro', 'bare', 3, 2600], ['aputure-ls-600d-pro', 'reflector', 5, 3000], ['aputure-storm-1200x', 'reflector-30', 3, 41800], ['amaran-200d-s', 'reflector', 3, 5730], ['amaran-100d-s', 'bare', 5, 189],
  ['arri-650-plus', 'spot', 3, 5861], ['arri-650-plus', 'flood', 5, 430], ['arri-300-plus', 'middle', 3, 1000], ['arri-skypanel-s60-c', 'panel', 5, 553], ['arri-skypanel-s30-c', 'panel', 9, 87], ['nanlite-forza-300b-ii', 'bare', 2, 3440],
];
test('the meter gives the published brightness at the published distances, within 1 %', () => {
  for (const [model, head, distance, lux] of PUBLISHED) {
    const light = lamp('a', { x: 0, y: 1.5, z: distance });
    const [entry] = activeLights([light], { gear: { a: { model, head } } });
    within(luxAt(entry, { x: 0, y: 1.5, z: 0 })!, lux, 0.01, `${model} ${head} at ${distance} m`);
  }
});

test('a distance left out of the table is found again within 15 % (panels and lamps without reflector)', () => {
  const check = (entry: LightFixture) => entry.heads.filter((head) => head.lux.length >= 3 && head.beamDeg >= 100).forEach((head) => {
    for (let i = 1; i < head.lux.length - 1; i += 1) within(luxOnAxis({ ...head, lux: head.lux.filter((_, j) => j !== i) }, head.lux[i][0]), head.lux[i][1], 0.15, `${entry.id} ${head.id} at ${head.lux[i][0]} m`);
  });
  LIGHT_FIXTURES.forEach(check);
});

test('light falls with the square of the distance outside the table, and to half at the edge of the beam', () => {
  const head = LIGHT_FIXTURES.find((entry) => entry.id === 'arri-300-plus')!.heads[0];
  within(luxOnAxis(head, 10), 180 / 4, 0.001, 'twice the last distance');
  within(luxOnAxis(head, 0.5), 4500 * 4, 0.001, 'half the first distance');
  within(beamShare(55, 27.5), 0.5, 1e-9, 'edge of the beam');
});

test('the softbox leaves what amaran measured on its F21c and F22x, within 12 %', () => {
  for (const [bare, box] of [[3360, 2048], [403, 280], [6960, 4510], [824, 582]]) within(bare * shaped(110, 'softbox').factor, box, 0.12, `${bare}`);
});

test('shapers: the flag cuts one side, barn doors both, the grid keeps the light narrow', () => {
  const light = lamp('a', { x: 0, y: 1.5, z: 3 });
  const read = (gear: object, x: number) => luxAt(activeLights([light], { gear: { a: { model: 'amaran-200d-s', head: 'bare', ...gear } } })[0], { x, y: 1.5, z: 0 })!;
  // The lamp looks to -Z, so its left is -X.
  assert.ok(read({ shaper: 'flag', cut: 'left' }, -0.5) < read({}, -0.5) * 0.1);
  assert.ok(read({ shaper: 'flag', cut: 'left' }, 0.5) === read({}, 0.5));
  assert.ok(read({ shaper: 'barndoors' }, 2) < read({}, 2) * 0.1 && read({ shaper: 'barndoors' }, -2) < read({}, -2) * 0.1);
  assert.ok(read({ shaper: 'grid' }, 2) / read({ shaper: 'grid' }, 0) < read({}, 2) / read({}, 0));
  assert.ok(read({ shaper: 'diffusion' }, 0) < read({}, 0) && read({ shaper: 'bounce' }, 0) < read({ shaper: 'diffusion' }, 0));
});

test('exposure follows the Sekonic formula: 2720 lux at ISO 100 and 1/50 s is f/4', () => {
  within(fStopFor(2720, 100, 50), 4, 0.001, 'f-stop');
  assert.equal(stopLabel(4.02), 'f/4');
  assert.equal(stopLabel(0), 'too dark for f/1');
});

test('contrast: two equal lights at the same angle give 1:1; one at half brightness gives 2:1; a lone side light gives a black side', () => {
  const lights = [lamp('l', { x: -2, y: 1.5, z: -2 }), lamp('r', { x: 2, y: 1.5, z: -2 })];
  const gear = { model: 'amaran-200d-s', head: 'bare' };
  // The person looks to -Z, where the lights are.
  const read = (dim: number) => readFace(activeLights(lights, { gear: { l: gear, r: { ...gear, dim } } }), { x: 0, y: 1.5, z: 0 }, 0)!;
  within(read(1).ratio, 1, 0.001, 'equal');
  within(read(0.5).ratio, 2, 0.001, 'half');
  assert.equal(read(0.5).brightSide, 'left');
  assert.equal(ratioLabel(readFace(activeLights([lights[0]], { gear: { l: gear } }), { x: 0, y: 1.5, z: 0 }, 0)!.ratio), 'one side is black');
});

test('power: the setup with the highest load counts, dimmed lights count in full, and it warns', () => {
  const lights = [lamp('a', { x: 1, y: 2, z: 1 }), lamp('b', { x: 2, y: 2, z: 1 }), lamp('c', { x: 3, y: 2, z: 1 })];
  const gear = { a: { model: 'aputure-storm-1200x', dim: 0.1 }, b: { model: 'arri-650-plus' } };
  const mains = { volts: 230, amps: 10 };
  const all = readPower(lights, { gear, mains });
  assert.deepEqual([all.watts, all.limitWatts, all.state, all.unknown], [2100, 2300, 'close', ['c']]);
  assert.match(all.note, /estimate.*electrician must check/i);
  assert.equal(readPower(lights, { gear, mains: { volts: 230, amps: 6 } }).state, 'overload');
  assert.equal(readPower(lights, { gear, mains: { volts: 230, amps: 16 } }).state, 'ok');
  // Shots without a setup use all lights, so a small setup does not lower the load.
  assert.equal(readPower(lights, { gear, setups: [{ id: 's', name: 'Night', shotIds: [], lights: { a: { off: true } } }] }).watts, 2100);
});

test('old plans have no lighting; broken lighting is dropped without harm', () => {
  assert.equal('lighting' in normalizePlanExtras({ units: 'm' }), false);
  assert.equal(normalizeLighting({ gear: { a: { model: 'nothing' } }, meters: 'x' }), undefined);
  const good = normalizeLighting({ gear: { a: { model: 'arri-150', dim: 7, shaper: 'flag' } }, setups: [{ id: 's', shotIds: ['1', '1'], lights: { a: { off: true } } }, { id: 't', shotIds: ['1', '2'] }], meters: [{ x: 1, z: 2 }] })!;
  assert.deepEqual(good.gear, { a: { model: 'arri-150', shaper: 'flag', cut: 'left' } });
  assert.deepEqual(good.setups!.map((entry) => entry.shotIds), [['1'], ['2']]);
  assert.deepEqual(normalizeLighting(JSON.parse(JSON.stringify(good))), good);
});
