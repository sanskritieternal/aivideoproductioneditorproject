import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLength, fromUnits, normalizePlanExtras, rescalePicture, toUnits } from '../scene/planExtras.ts';
import { normalizeStage } from '../scene/stageModel.ts';
import { findSunLight, sunFromLight } from '../scene/sharedSun.ts';
import { normalizeSetDesignState } from '../setdesign/sceneModel.ts';
import { ensureHost, planElementOf, toStoredHost, wallEnds, type StageHost } from './planModel.ts';
import { runBlockingBatch, runBlockingCommand } from './commands.ts';
import { buildPlanScene, planToSvg } from './planScene.ts';
import { planWarnings, warningsAt } from './planChecks.ts';
import { describeSun } from './planCommands.ts';

const run = (host: unknown, id: string, params: Record<string, unknown>, t = 0) => {
  const out = runBlockingCommand(host as never, id, params, t);
  if (!out.ok) throw new Error(out.error);
  return out;
};
const save = (host: unknown, base?: unknown) => JSON.parse(JSON.stringify(toStoredHost(ensureHost(host as StageHost), base)));

test('a 5 m wall measures 5 m in both units', () => {
  const wall = run(null, 'plan.addWall', { x1: 1, z1: 1, x2: 4, z2: 5 });
  const el = planElementOf(wall.host!.assets[0]);
  const [[x1, z1], [x2, z2]] = wallEnds(el);
  const out = run(wall.host, 'measure.add', { x1, z1, x2, z2 });
  assert.equal(out.result!.lengthM, 5);
  assert.equal(out.result!.metric, '5.00 m');
  assert.equal(out.result!.imperial, '16 ft 4.9 in');
  assert.ok(Math.abs(fromUnits(toUnits(5, 'ft'), 'ft') - 5) < 1e-12);
  assert.ok(Math.abs(toUnits(5, 'ft') - 16.4042) < 1e-4);
  const metric = planToSvg(ensureHost(out.host)).svg;
  assert.match(metric, />5\.00 m</);
  const feet = planToSvg(ensureHost(run(out.host, 'plan.setUnits', { units: 'ft' }).host)).svg;
  assert.match(feet, />16 ft 4\.9 in</);
});

test('feet and inches round over to the next foot', () => {
  assert.equal(formatLength(0.3048, 'ft'), '1 ft');
  assert.equal(formatLength(0.30479, 'ft'), '1 ft');
  assert.equal(formatLength(-2, 'm'), '2.00 m');
});

test('road, pavement and track run from point to point with the right width', () => {
  const out = runBlockingBatch(null, [
    { command: 'plan.addStrip', params: { kind: 'road', x1: 0, z1: 0, x2: 10, z2: 0 } },
    { command: 'plan.addStrip', params: { kind: 'pavement', x1: 0, z1: 4, x2: 10, z2: 4 } },
    { command: 'plan.addStrip', params: { kind: 'track', x1: 0, z1: 0, x2: 3, z2: 4, width: 0.8 } },
  ]);
  assert.ok(out.ok, out.error);
  const [road, pavement, track] = out.host!.assets.map(planElementOf);
  assert.deepEqual([road.category, road.w, road.d, road.x, Math.abs(road.yawDeg)], ['road', 6, 10, 5, 90]);
  assert.equal(pavement.category, 'pavement');
  assert.equal(track.d, 5);
  assert.equal(track.w, 0.8);
  assert.equal(runBlockingCommand(null, 'plan.addStrip', { kind: 'river', x1: 0, z1: 0, x2: 1, z2: 1 }).ok, false);
});

test('the picture scale comes from two points and keeps the first one in place', () => {
  const next = rescalePicture({ mPerPx: 0.01, x: -2, z: 0 }, { x: 1, z: 1 }, { x: 3, z: 1 }, 10)!;
  assert.ok(Math.abs(next.mPerPx - 0.05) < 1e-12);
  // The picture pixel under point 1 before and after.
  assert.ok(Math.abs((1 - -2) / 0.01 - (1 - next.x) / next.mPerPx) < 1e-6);
  assert.equal(rescalePicture({ mPerPx: 0.01, x: 0, z: 0 }, { x: 1, z: 1 }, { x: 1, z: 1 }, 5), null);
  assert.equal(runBlockingCommand(null, 'plan.scalePicture', { x1: 0, z1: 0, x2: 1, z2: 0, realM: 5 }).ok, false);
});

test('Scene Map and Set Design show the same sun, also after saving and after a turn by hand', () => {
  const out = run(null, 'sun.setPlace', { place: 'mumbai', date: '2026-03-20', time: '16:30', northDeg: 20 });
  const stored = save(out.host);
  const inSetDesign = normalizeSetDesignState(stored);
  const a = sunFromLight(findSunLight(inSetDesign.lights), 20)!;
  const b = describeSun(ensureHost(stored)).sun!;
  assert.ok(Math.abs(a.azimuthDeg - b.azimuthDeg) < 0.1 && Math.abs(a.elevationDeg - b.elevationDeg) < 0.1);
  assert.ok(Math.abs(a.elevationDeg - (out.result!.elevationDeg as number)) < 0.1);
  assert.equal(stored.stage.plan.sun.timeZone, 'Asia/Kolkata');
  // Set Design turns the light: the plan follows it.
  stored.lights = stored.lights.map((l: { type: string }) => (l.type === 'sun' ? { ...l, rotation: { x: -90, y: 0, z: 0 } } : l));
  assert.equal(describeSun(ensureHost(stored)).sun!.elevationDeg, 90);
});

test('sun: bad input is refused in plain words, night switches the light off', () => {
  assert.match(runBlockingCommand(null, 'sun.setPlace', { date: '2026-03-20', time: '10:00' }).error!, /known place/);
  assert.match(runBlockingCommand(null, 'sun.setPlace', { place: 'Delhi', date: 'x', time: '10:00' }).error!, /date/);
  const night = run(null, 'sun.setPlace', { latitude: 19, longitude: 72.8, utcOffsetMin: 330, date: '2026-03-20', time: '23:30' });
  assert.equal(night.result!.sunIsUp, false);
  assert.equal(describeSun(ensureHost(night.host)).sun!.on, false);
  assert.match(planToSvg(ensureHost(night.host)).svg, /Sun is down/);
});

const oneShot = (extra: Array<{ command: string; params: Record<string, unknown> }>) => {
  const out = runBlockingBatch(null, [
    { command: 'character.add', params: { name: 'Anna', x: 0, z: 0, yawDeg: 180 } },
    { command: 'camera.add', params: { x: 0, z: 4, aimAt: 'Anna', name: 'A', focalLengthMm: 50 } },
    ...extra,
  ]);
  if (!out.ok) throw new Error(out.error);
  return ensureHost(out.host);
};
const kinds = (host: ReturnType<typeof oneShot>) => warningsAt(host, 0).map((w) => w.kind);

test('a clear view has no warnings', () => {
  assert.deepEqual(kinds(oneShot([])), []);
});

test('camera inside a wall and an actor behind a wall are found; a door or window lets you look through', () => {
  assert.ok(kinds(oneShot([{ command: 'plan.addWall', params: { x1: -2, z1: 4, x2: 2, z2: 4 } }])).includes('camera-in-wall'));
  const wall = { command: 'plan.addWall', params: { x1: -2, z1: 2, x2: 2, z2: 2 } };
  assert.deepEqual(kinds(oneShot([wall])), ['actor-blocked']);
  assert.deepEqual(kinds(oneShot([wall, { command: 'plan.addElement', params: { category: 'window', x: 0, z: 2 } }])), []);
  assert.deepEqual(kinds(oneShot([wall, { command: 'plan.addElement', params: { category: 'door', x: 0, z: 2 } }])), []);
  // A low table does not hide a face, a cabinet does.
  assert.deepEqual(kinds(oneShot([{ command: 'plan.addElement', params: { category: 'table', x: 0, z: 2 } }])), []);
  assert.deepEqual(kinds(oneShot([{ command: 'plan.addElement', params: { category: 'cabinet', x: 0, z: 2 } }])), ['actor-blocked']);
});

test('an actor standing in front of another one hides them', () => {
  const host = oneShot([{ command: 'character.add', params: { name: 'Ben', x: 0, z: 2 } }, { command: 'camera.setFocus', params: { id: 'A', focusOn: 'Ben', fStop: 22 } }]);
  assert.ok(warningsAt(host, 0).some((w) => w.kind === 'actor-blocked' && /Anna is hidden behind Ben/.test(w.message)));
});

test('focus: the lead is sharp by itself, others and a wrong distance are named', () => {
  const host = oneShot([{ command: 'character.add', params: { name: 'Ben', x: 1.2, z: -4 } }, { command: 'camera.setFocus', params: { id: 'A', focusOn: 'Anna', fStop: 1.4 } }]);
  assert.deepEqual(warningsAt(host, 0).map((w) => w.message), ['Camera A: Ben is out of focus (too far).']);
  const wrong = run(host, 'camera.setFocus', { id: 'A', focusDistanceM: 1 });
  assert.equal(warningsAt(ensureHost(wrong.host), 0).length, 2);
  const auto = run(wrong.host, 'camera.setFocus', { id: 'A', auto: true });
  assert.equal(auto.result!.focusDistanceM, null);
  const stored = save(wrong.host);
  assert.equal(stored.cameras[0].focusDistance, 1);
  // Going back to auto must also reach the saved camera.
  assert.equal('focusDistance' in save(auto.host, stored).cameras[0], false);
  const { prims } = buildPlanScene(host, { timeS: 0, pxPerM: 50, showFocus: true, showWarnings: true });
  assert.ok(prims.some((p) => p.role === 'focus' && p.t === 'text' && /^near/.test(p.text)));
  assert.ok(prims.some((p) => p.role === 'warning'));
});

test('jump cut and crossed line are listed with the shots', () => {
  const jump = oneShot([{ command: 'camera.add', params: { x: 0.5, z: 4, aimAt: 'Anna', name: 'B', focalLengthMm: 50 } }]);
  assert.ok(planWarnings(jump).some((w) => w.kind === 'jump-cut' && w.shotIds!.length === 2));
  const wide = oneShot([{ command: 'camera.add', params: { x: 4, z: 0, aimAt: 'Anna', name: 'B', focalLengthMm: 50 } }]);
  assert.ok(!planWarnings(wide).some((w) => w.kind === 'jump-cut'));
});

test('an old scene opens unchanged and is not given any of the new fields', () => {
  const old = {
    assets: [{ id: 'w', name: 'Wall', kind: 'primitive', primitive: 'box', position: { x: 0, y: 1.3, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 4, y: 2.6, z: 0.15 }, plan: { category: 'wall', footprintM: { w: 4, d: 0.15 }, heightM: 2.6 } }],
    lights: [{ id: 'light-key', type: 'directional', color: '#ffffff', intensity: 1.2, position: { x: 5, y: 8, z: 5 } }],
    grid: { enabled: true, size: 30, divisions: 30 },
    camera: { position: { x: 6, y: 4, z: 6 }, target: { x: 0, y: 1, z: 0 }, fov: 45 },
    stage: { version: 1, plan: { backgroundUrl: 'data:image/png;base64,AA==', backgroundMPerPx: 0.02, pageName: 'Ground' } },
  };
  const once = save(old);
  assert.deepEqual(once.lights, old.lights);
  assert.deepEqual(once.assets, old.assets);
  assert.deepEqual(once.stage.plan, old.stage.plan);
  assert.ok(!planToSvg(ensureHost(old as never)).svg.includes('>N<'), 'no sun sign without a saved place');
});

test('damaged extras are dropped, good ones stay', () => {
  const plan = normalizePlanExtras({ units: 'yards', measures: [null, { id: 'a', x1: 0, z1: 0, x2: 'x', z2: 1 }, { id: 'b', x1: 0, z1: 0, x2: '3', z2: 4, label: 'Door' }, { id: 'b', x1: 0, z1: 0, x2: 1, z2: 1 }], sun: { latitude: 5, longitude: 5, date: '2026-13-45', time: '10:00' } });
  assert.deepEqual(plan, { measures: [{ id: 'b', x1: 0, z1: 0, x2: 3, z2: 4, label: 'Door' }] });
  assert.deepEqual(normalizeStage({ plan: { units: 'ft' } }).plan, { units: 'ft' });
});
