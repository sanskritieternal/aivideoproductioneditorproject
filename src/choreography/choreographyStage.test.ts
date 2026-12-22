import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDofPlaneDistances,
  easeValue,
  findActiveShot,
  findPreviousShot,
  getScoreDurationSec,
  interpolateManeuver,
  lerpPoint,
} from './choreographyStage.ts';
import type { ChoreographyManeuver, ChoreographyShotScore } from './types.ts';

const baseShot = (overrides: Partial<ChoreographyShotScore> = {}): ChoreographyShotScore => ({
  id: 's',
  camPos: { x: 0, y: 2, z: 4 },
  lookAt: { x: 0, y: 1, z: 0 },
  focalLengthMm: 35,
  apertureStop: 4,
  startSec: 0,
  durationSec: 4,
  ...overrides,
});

const MANEUVERS: ChoreographyManeuver[] = ['cut', 'dolly', 'arc', 'swoop', 'orbit', 'sweep', 'spiral', 'dive', 'recoil', 'spline'];

const isFiniteVec3 = (v: { x: number; y: number; z: number }): boolean => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

// --- findActiveShot / findPreviousShot / getScoreDurationSec (pre-existing behavior, still exact) ---

test('findActiveShot returns null for an empty shot list', () => {
  assert.equal(findActiveShot([], 0), null);
});

test('findActiveShot picks the shot whose window contains t, by hard cut', () => {
  const shots = [baseShot({ id: 'a', startSec: 0, durationSec: 4 }), baseShot({ id: 'b', startSec: 4, durationSec: 3 })];
  assert.equal(findActiveShot(shots, 0)!.id, 'a');
  assert.equal(findActiveShot(shots, 3.9)!.id, 'a');
  assert.equal(findActiveShot(shots, 4)!.id, 'b');
  assert.equal(findActiveShot(shots, 100)!.id, 'b');
});

test('findPreviousShot returns null for the first shot and the prior shot otherwise', () => {
  const shots = [baseShot({ id: 'a', startSec: 0, durationSec: 4 }), baseShot({ id: 'b', startSec: 4, durationSec: 3 })];
  assert.equal(findPreviousShot(shots, shots[0]), null);
  assert.equal(findPreviousShot(shots, shots[1])!.id, 'a');
  assert.equal(findPreviousShot([], shots[0]), null);
});

test('getScoreDurationSec is 0 for no shots and the latest end otherwise', () => {
  assert.equal(getScoreDurationSec({ entities: [], shots: [] }), 0);
  assert.equal(getScoreDurationSec({ entities: [], shots: [baseShot({ startSec: 4, durationSec: 3 })] }), 7);
});

test('computeDofPlaneDistances never produces non-finite or negative distances', () => {
  const { nearDistance, farDistance } = computeDofPlaneDistances(Number.NaN, Number.NaN);
  assert.equal(Number.isFinite(nearDistance), true);
  assert.equal(Number.isFinite(farDistance), true);
  assert.ok(nearDistance > 0);
  assert.ok(farDistance > nearDistance);
});

test('lerpPoint clamps t to [0,1]', () => {
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 10, y: 10, z: 10 };
  assert.deepEqual(lerpPoint(a, b, -5), a);
  assert.deepEqual(lerpPoint(a, b, 5), b);
  assert.deepEqual(lerpPoint(a, b, 0.5), { x: 5, y: 5, z: 5 });
});

// --- easeValue ---------------------------------------------------------------------------

test('easeValue lands at/near 0 and 1 at the ends for every named curve', () => {
  const names = ['linear', 'smooth', 'easeIn', 'easeOut', 'cruise', 'accel', 'deccel', 'expo', 'pop'] as const;
  names.forEach((name) => {
    const at0 = easeValue(name, 0);
    const at1 = easeValue(name, 1);
    assert.ok(Number.isFinite(at0), `${name} at 0 is finite`);
    assert.ok(Number.isFinite(at1), `${name} at 1 is finite`);
    assert.ok(Math.abs(at0 - 0) < 0.05, `${name} at 0 is near 0, got ${at0}`);
    assert.ok(Math.abs(at1 - 1) < 0.05, `${name} at 1 is near 1, got ${at1}`);
  });
});

test('easeValue clamps t outside [0,1] and tolerates non-finite input', () => {
  assert.equal(easeValue('linear', -5), 0);
  assert.equal(easeValue('linear', 5), 1);
  assert.equal(easeValue('linear', Number.NaN), 0);
  assert.equal(easeValue(undefined, 0), 0);
  assert.ok(Math.abs(easeValue(undefined, 1) - 1) < 0.05);
});

test('easeValue is monotonic non-decreasing for the simple curves', () => {
  const names = ['linear', 'easeIn', 'easeOut', 'smooth', 'accel', 'deccel'] as const;
  const samples = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1];
  names.forEach((name) => {
    let prev = -Infinity;
    samples.forEach((t) => {
      const v = easeValue(name, t);
      assert.ok(v >= prev - 1e-9, `${name} should be non-decreasing at t=${t} (prev ${prev}, now ${v})`);
      prev = v;
    });
  });
});

test('easeValue "expo" is exactly 0 at t=0 and exactly 1 at t=1', () => {
  assert.equal(easeValue('expo', 0), 0);
  assert.equal(easeValue('expo', 1), 1);
});

test('easeValue "pop" overshoots a little near the end but stays bounded', () => {
  const samples = [0, 0.25, 0.5, 0.75, 0.9, 1];
  samples.forEach((t) => {
    const v = easeValue('pop', t);
    assert.ok(Number.isFinite(v));
    assert.ok(v > -1 && v < 2, `pop(${t}) = ${v} should stay roughly bounded`);
  });
});

test('easeValue "cruise" is flat-rate (slope ~1) through the middle 60%', () => {
  const a = easeValue('cruise', 0.4);
  const b = easeValue('cruise', 0.6);
  assert.ok(Math.abs((b - a) - 0.2) < 0.01, `cruise should move linearly in the middle, got delta ${b - a}`);
});

// --- interpolateManeuver -------------------------------------------------------------------

test('cut never moves: position/lookAt/roll are the shot pose at every progress', () => {
  const shot = baseShot({ maneuver: 'cut', roll: 7 });
  [0, 0.25, 0.5, 0.75, 1].forEach((p) => {
    const pose = interpolateManeuver(shot, p);
    assert.deepEqual(pose.position, shot.camPos);
    assert.deepEqual(pose.lookAt, shot.lookAt);
    assert.equal(pose.roll, 7);
  });
});

test('an absent maneuver behaves exactly like "cut" (today\'s default)', () => {
  const shot = baseShot();
  const pose = interpolateManeuver(shot, 0.5);
  assert.deepEqual(pose.position, shot.camPos);
  assert.deepEqual(pose.lookAt, shot.lookAt);
});

test('dolly with no previous shot behaves like cut', () => {
  const shot = baseShot({ maneuver: 'dolly' });
  const pose = interpolateManeuver(shot, 0.5, null);
  assert.deepEqual(pose.position, shot.camPos);
});

test('dolly with a previous shot moves linearly from its end pose to this shot\'s pose', () => {
  const prev = baseShot({ id: 'prev', camPos: { x: -4, y: 1, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } });
  const shot = baseShot({ maneuver: 'dolly', camPos: { x: 4, y: 1, z: 0 }, lookAt: { x: 0, y: 2, z: 0 } });
  const at0 = interpolateManeuver(shot, 0, prev);
  const at1 = interpolateManeuver(shot, 1, prev);
  const atHalf = interpolateManeuver(shot, 0.5, prev);
  assert.deepEqual(at0.position, prev.camPos);
  assert.deepEqual(at1.position, shot.camPos);
  assert.deepEqual(atHalf.position, { x: 0, y: 1, z: 0 });
});

test('arc lands exactly on camPos at progress 1', () => {
  const shot = baseShot({ maneuver: 'arc' });
  const pose = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(pose.position.x - shot.camPos.x) < 1e-9);
  assert.ok(Math.abs(pose.position.y - shot.camPos.y) < 1e-9);
  assert.ok(Math.abs(pose.position.z - shot.camPos.z) < 1e-9);
});

test('swoop lands exactly on camPos at progress 1 and lookAt settles back to the nominal lookAt', () => {
  const shot = baseShot({ maneuver: 'swoop' });
  const pose = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(pose.position.x - shot.camPos.x) < 1e-9);
  assert.ok(Math.abs(pose.lookAt.y - shot.lookAt.y) < 1e-6);
});

test('orbit with revolutions 1 returns to (approximately) its start position at progress 1', () => {
  const shot = baseShot({ maneuver: 'orbit', revolutions: 1 });
  const at0 = interpolateManeuver(shot, 0);
  const at1 = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(at0.position.x - at1.position.x) < 1e-6);
  assert.ok(Math.abs(at0.position.y - at1.position.y) < 1e-6);
  assert.ok(Math.abs(at0.position.z - at1.position.z) < 1e-6);
  assert.ok(Math.abs(at0.position.x - shot.camPos.x) < 1e-6);
});

test('orbit direction flips the sweep: cw and ccw move opposite ways at progress 0.25', () => {
  const cw = interpolateManeuver(baseShot({ maneuver: 'orbit', direction: 'cw' }), 0.25);
  const ccw = interpolateManeuver(baseShot({ maneuver: 'orbit', direction: 'ccw' }), 0.25);
  assert.notEqual(cw.position.x, ccw.position.x);
});

test('spiral ramps outward: its radius at progress 1 is larger than at progress 0', () => {
  const shot = baseShot({ maneuver: 'spiral', revolutions: 1 });
  const at0 = interpolateManeuver(shot, 0);
  const at1 = interpolateManeuver(shot, 1);
  const r0 = Math.hypot(at0.position.x - shot.lookAt.x, at0.position.z - shot.lookAt.z);
  const r1 = Math.hypot(at1.position.x - shot.lookAt.x, at1.position.z - shot.lookAt.z);
  assert.ok(r1 > r0);
});

test('dive dips below camPos at the midpoint and returns to camPos at the ends', () => {
  const shot = baseShot({ maneuver: 'dive' });
  const at0 = interpolateManeuver(shot, 0);
  const atHalf = interpolateManeuver(shot, 0.5);
  const at1 = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(at0.position.y - shot.camPos.y) < 1e-9);
  assert.ok(Math.abs(at1.position.y - shot.camPos.y) < 1e-9);
  assert.ok(atHalf.position.y < shot.camPos.y);
});

test('recoil decays back to (approximately) camPos by progress 1', () => {
  const shot = baseShot({ maneuver: 'recoil' });
  const at1 = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(at1.position.x - shot.camPos.x) < 0.05);
  assert.ok(Math.abs(at1.position.y - shot.camPos.y) < 0.05);
  assert.ok(Math.abs(at1.position.z - shot.camPos.z) < 0.05);
});

test('sweep keeps position fixed at camPos and only moves lookAt', () => {
  const shot = baseShot({ maneuver: 'sweep' });
  const at0 = interpolateManeuver(shot, 0);
  const at1 = interpolateManeuver(shot, 1);
  assert.deepEqual(at0.position, shot.camPos);
  assert.deepEqual(at1.position, shot.camPos);
  assert.notDeepEqual(at0.lookAt, at1.lookAt);
});

test('spline with fewer than 2 waypoints falls back to the fixed camPos/lookAt pose', () => {
  const noWaypoints = interpolateManeuver(baseShot({ maneuver: 'spline' }), 0.5);
  const oneWaypoint = interpolateManeuver(baseShot({ maneuver: 'spline', waypoints: [{ x: 1, y: 1, z: 1 }] }), 0.5);
  assert.deepEqual(noWaypoints.position, { x: 0, y: 2, z: 4 });
  assert.deepEqual(oneWaypoint.position, { x: 0, y: 2, z: 4 });
});

test('spline with waypoints starts at/near the first waypoint and ends at/near the last', () => {
  const shot = baseShot({
    maneuver: 'spline',
    waypoints: [{ x: 0, y: 0, z: 0 }, { x: 2, y: 1, z: 0 }, { x: 4, y: 0, z: 0 }],
  });
  const at0 = interpolateManeuver(shot, 0);
  const at1 = interpolateManeuver(shot, 1);
  assert.ok(Math.abs(at0.position.x - 0) < 1e-6);
  assert.ok(Math.abs(at1.position.x - 4) < 1e-6);
});

test('every maneuver produces finite position/lookAt/roll across a spread of progress and shot configs', () => {
  const configs: ChoreographyShotScore[] = [
    baseShot(),
    baseShot({ camPos: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } }), // degenerate: camPos === lookAt
    baseShot({ waypoints: [] }),
    baseShot({ waypoints: [{ x: 1, y: 1, z: 1 }, { x: -1, y: 2, z: 3 }, { x: 0, y: 0, z: 0 }] }),
    baseShot({ roll: 45, revolutions: 3, direction: 'ccw' }),
  ];
  MANEUVERS.forEach((maneuver) => {
    configs.forEach((config) => {
      const shot = { ...config, maneuver };
      [0, 0.1, 0.33, 0.5, 0.75, 1].forEach((p) => {
        const pose = interpolateManeuver(shot, p, null);
        assert.ok(isFiniteVec3(pose.position), `${maneuver} position finite at p=${p}`);
        assert.ok(isFiniteVec3(pose.lookAt), `${maneuver} lookAt finite at p=${p}`);
        assert.ok(Number.isFinite(pose.roll), `${maneuver} roll finite at p=${p}`);
      });
    });
  });
});

test('interpolateManeuver tolerates a shot with no camPos/lookAt/roll (defensive defaults, never throws)', () => {
  const shot = { id: 's', focalLengthMm: 35, apertureStop: 4, startSec: 0, durationSec: 4 } as unknown as ChoreographyShotScore;
  assert.doesNotThrow(() => {
    MANEUVERS.forEach((maneuver) => interpolateManeuver({ ...shot, maneuver }, 0.5));
  });
});
