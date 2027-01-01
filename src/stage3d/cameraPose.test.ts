import assert from 'node:assert/strict';
import test from 'node:test';
import {
  focalLengthToFovDeg,
  fovDegToFocalLength,
  meters3DToPixel2D,
  normalizeCameraPose,
  pixel2DToMeters3D,
} from './cameraPose.ts';

test('focal length and vertical FOV round-trip within tolerance', () => {
  for (const mm of [24, 35, 50, 85]) {
    const fov = focalLengthToFovDeg(mm);
    const back = fovDegToFocalLength(fov);
    assert.ok(Math.abs(back - mm) < 0.01, `expected ${mm}, got ${back}`);
  }
});

test('2D pixel <-> 3D meter ground-plane mapping round-trips cleanly', () => {
  const opts = { widthPx: 1000, heightPx: 600, pixelsPerMeter: 50 };
  const world = pixel2DToMeters3D(750, 150, opts);
  assert.deepEqual(world, { x: 5, y: 0, z: -3 });
  assert.deepEqual(meters3DToPixel2D(world, opts), { x: 750, y: 150 });
});

test('normalizeCameraPose fills defaults and clamps FOV', () => {
  const pose = normalizeCameraPose({ fovDeg: 999 });
  assert.equal(pose.fovDeg, 140);
  assert.deepEqual(pose.position, { x: 0, y: 1.6, z: 5 });
});
