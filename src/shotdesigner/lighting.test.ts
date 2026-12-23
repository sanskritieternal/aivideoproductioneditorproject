import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShotPrompt } from '../types';
import { charactersAt } from '../scene/stageModel.ts';
import { ensureHost, type StageHost } from './planModel.ts';
import { runBlockingBatch, runBlockingCommand } from './commands.ts';
import { renderCameraView } from './cameraView.ts';
import { gearCsv, gearList, lightingPdf } from './lightingExport.ts';
import { applyLightSend, lightingFrame, lightingFrameSvg, planLightSend, readLighting, takeLightOut, withLightLine } from './lightingRead.ts';
import { orderedShots } from './shotList.ts';

const run = (host: StageHost, id: string, params: Record<string, unknown>) => { const out = runBlockingCommand(host, id, params, 0); assert.ok(out.ok, `${id}: ${out.error}`); return ensureHost(out.host as StageHost); };
/** One person at the centre looking at -Z, one light, and three cameras at very different places. */
const scene = () => {
  let host = ensureHost(null as unknown as StageHost);
  host = run(host, 'character.add', { name: 'Meera', x: 0, z: 0, yawDeg: 0 });
  for (const [name, x, z] of [['A', 0, -4], ['B', -4, -0.5], ['C', 3, 3]] as const) host = run(run(host, 'camera.add', { name, x, z }), 'camera.aimAt', { id: name, targetId: 'Meera' });
  return run(host, 'light.add', { model: 'amaran-200d-s', head: 'bare', name: 'Key', x: -2.4, z: -1.6, heightM: 2 });
};
const DEG = 180 / Math.PI;
const turn = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const PHRASES: [RegExp, number][] = [[/key light from the front, near/, 0], [/key light from the front right/, 45], [/key light from the front left/, -45], [/key light from camera right/, 90], [/key light from camera left/, -90], [/key light from behind on the right/, 135], [/key light from behind on the left/, -135], [/key light from behind,/, 180]];

test('three shots of one plan keep the same light direction, in the words and in the reference frame', () => {
  const host = scene();
  const shots = orderedShots(host.stage);
  assert.equal(shots.length, 3);
  const light = host.lights.find((entry) => entry.name === 'Key')!;
  const face = charactersAt(host.stage, 0)[0].position;
  const real = Math.atan2(light.position!.x - face.x, -(light.position!.z - face.z)) * DEG;
  const fixed = new Set<string>(); const views = new Set<string>(); const turns = new Set<number>();
  for (const shot of shots) {
    const { words } = readLighting(host, shot.id);
    fixed.add(words.split('. ')[0]);
    const camera = host.stage.cameras.find((entry) => entry.id === shot.cameraId)!;
    const toCamera = Math.atan2(camera.position.x - face.x, -(camera.position.z - face.z)) * DEG;
    const said = PHRASES.find(([phrase]) => phrase.test(words));
    assert.ok(said, words);
    views.add(said![0].source);
    // Camera right is a turn against the clock seen from the person.
    assert.ok(turn(toCamera - said![1], real) <= 23, `${words} (camera ${camera.name})`);
    // The picture: the brightest of the nine strips of the head, counted from the left of the picture, looks to the light.
    const polys = lightingFrame(host, shot.id)!.polys.filter((poly) => poly.label?.startsWith('face:'));
    assert.equal(polys.length, 9);
    const x = (poly: (typeof polys)[number]) => poly.pts.reduce((sum, pt) => sum + pt[0], 0) / poly.pts.length;
    const light9 = [...polys].sort((p, q) => x(p) - x(q)).map((poly) => parseInt(poly.fill.slice(1, 3), 16));
    const fromCamera = (((toCamera - real) % 360) + 540) % 360 - 180;
    if (Math.abs(fromCamera) > 160) {
      // The light stands behind the head: the side the camera sees is dark.
      assert.ok(Math.max(...light9) < 40, `${light9}`);
    } else {
      const best = light9.indexOf(Math.max(...light9));
      const shownAt = Math.asin(-1 + (2 * best + 1) / 9) * DEG;
      assert.ok(Math.abs(shownAt - Math.max(-63, Math.min(63, fromCamera))) <= 15, `${camera.name}: ${shownAt} for ${fromCamera}`);
    }
    turns.add(Math.round(fromCamera));
  }
  assert.ok([...turns].some((value) => value > 20) && [...turns].some((value) => value < -20), 'lit from the left in one shot and from the right in another');
  assert.equal(fixed.size, 1, 'the first sentence is the same in every shot');
  assert.ok(views.size >= 2, 'the cameras really see the light from different sides');
});

test('the camera view without a light plan is unchanged and the frame has no names on it', () => {
  const host = scene();
  const plain = renderCameraView(host, host.stage.cameras[0].id, 0)!;
  assert.ok(plain.polys.every((poly) => !poly.label));
  const frame = lightingFrameSvg(host, orderedShots(host.stage)[0].id)!;
  assert.doesNotMatch(frame.svg, /<text/);
  assert.doesNotMatch(frame.svg, /NaN|undefined/);
});

test('a setup switches a light off for its shots only; a wall stops the light', () => {
  let host = scene();
  const [first, second] = orderedShots(host.stage);
  host = run(host, 'setup.add', { name: 'Dark', shotIds: [first.id] });
  host = run(host, 'setup.setLight', { id: 'Dark', lightId: 'Key', on: false });
  assert.equal(readLighting(host, first.id).words, '');
  assert.ok(readLighting(host, second.id).faceLux! > 100);
  assert.equal(readLighting(run(host, 'setup.update', { id: 'Dark', shotIds: [second.id] }), first.id).setupName, null);
  const walled = run(host, 'plan.addWall', { x1: -1, z1: -3, x2: -1, z2: 3 });
  assert.equal(Math.round(readLighting(walled, second.id).faceLux!), 0);
  // The saved form keeps the plan, and deleting the light in Set Design leaves no error.
  const reopened = ensureHost(JSON.parse(JSON.stringify(host)));
  assert.deepEqual(readLighting(reopened, second.id), readLighting(host, second.id));
  assert.equal(readLighting({ ...host, lights: [] } as typeof host, second.id).words, '');
});

test('the sun of a new set is not the key light next to real lamps, until its place and time are set', () => {
  const host = scene();
  host.lights = [...host.lights.filter((light) => light.type !== 'sun' && light.type !== 'directional'), { id: 'sun', name: 'Sun', type: 'sun', color: '#ffffff', intensity: 1, castShadow: true, position: { x: 0, y: 5, z: 0 }, rotation: { x: -60, y: 0, z: 0 } } as never];
  const names = (h: typeof host) => readLighting(h, null).lights.map((light) => light.name);
  assert.deepEqual(names(host), ['Key']);
  assert.ok(names({ ...host, stage: { ...host.stage, plan: { ...host.stage.plan, sun: { lat: 28.6, lon: 77.2, date: '2026-06-21', time: '15:00' } as never } } }).includes('Sun'));
  assert.deepEqual(names({ ...host, lights: host.lights.slice(-1) }), ['Sun']);
});

test('a light keeps its lit spot when it moves', () => {
  const host = run(scene(), 'light.move', { id: 'Key', x: 2.4 });
  assert.ok(readLighting(host, null).faceLux! > 500);
  assert.match(readLighting(host, orderedShots(host.stage)[0].id).words, /on Meera's right/);
});

test('sending the light keeps the words of the user, hides no description and can be repeated', () => {
  let host = scene();
  const [a, b, c] = orderedShots(host.stage);
  host = run(run(run(host, 'shot.link', { id: a.id, storyboardShot: 1 }), 'shot.link', { id: b.id, storyboardShot: 2 }), 'shot.link', { id: c.id, storyboardShot: 9 });
  const board = [{ shot: 1, prompt: 'Meera cooks.', lightingPresetId: 'natural', continuityRefinedPrompt: 'Refined.' }, { shot: 2, prompt: '', description: 'Meera looks up.' }, { shot: 3, prompt: 'Other' }] as unknown as ShotPrompt[];
  const { send, skipped } = planLightSend(host, board);
  assert.deepEqual(send.map((item) => [item.storyboardShot, item.removesPreset]), [[1, true], [2, false]]);
  assert.deepEqual(skipped.map((item) => item.reason), ['not in the Storyboard yet']);
  const next = applyLightSend(board, send, { [a.id]: 'data:frame' });
  assert.match(next[0].prompt, /^Meera cooks\.\nLight: The key light stands/);
  assert.match(next[0].continuityRefinedPrompt!, /^Refined\.\nLight:/);
  assert.equal(next[0].lightingPresetId, undefined);
  assert.equal(next[0].sketchUrl, 'data:frame');
  assert.match(next[1].prompt, /^Meera looks up\.\nLight:/);
  assert.equal(next[2], board[2]);
  // Taking the light out keeps what was done to the shot in the meantime.
  const later = next.map((entry, i) => (i === 0 ? { ...entry, imageUrl: 'data:new-picture', sketchUrl: 'data:my-own-sketch' } : i === 1 ? { ...entry, prompt: 'My new words' } : entry));
  const back = takeLightOut(later, board, next);
  assert.deepEqual([back[0].prompt, back[0].imageUrl, back[0].sketchUrl, back[0].lightingPresetId], [board[0].prompt, 'data:new-picture', 'data:my-own-sketch', board[0].lightingPresetId]);
  assert.equal(back[1].prompt, 'My new words');
  assert.deepEqual(applyLightSend(next, send, {})[0].prompt, next[0].prompt);
  assert.equal(withLightLine('Light: my own words', 'The key light stands x').split('\n').length, 2);
});

test('gear list has no repeats, and CSV and PDF carry the power note', () => {
  let host = scene();
  host = run(host, 'light.add', { model: 'amaran-200d-s', x: 2, z: -2, shaper: 'softbox' });
  host = run(host, 'meter.add', { x: 1, z: 0 });
  const rows = gearList(host);
  assert.equal(new Set(rows.map((row) => `${row.group}${row.item}`)).size, rows.length);
  assert.equal(rows.find((row) => row.item === 'amaran 200d S')?.count, 2);
  assert.ok(rows.some((row) => row.group === 'Cameras') && rows.some((row) => row.group === 'Lenses') && rows.some((row) => row.item === 'Softbox'));
  assert.match(gearCsv(host), /electrician must check/);
  const pdf = lightingPdf(host, 'Test');
  assert.equal(new TextDecoder('latin1').decode(pdf.slice(0, 5)), '%PDF-');
});

test('wrong names give a clear error and change nothing', () => {
  const host = scene();
  for (const [id, params] of [['light.add', { model: 'none', x: 0, z: 0 }], ['light.setGear', { id: 'zz' }], ['setup.add', { shotIds: ['99Z'] }], ['meter.move', { id: 'q' }]] as const) assert.equal(runBlockingCommand(host, id, params, 0).ok, false, id);
  assert.equal(runBlockingBatch(host, [{ command: 'light.delete', params: { id: 'Key' } }]).ok, true);
});
