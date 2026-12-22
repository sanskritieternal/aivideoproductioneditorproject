import test from 'node:test';
import assert from 'node:assert/strict';
import { axisDepthM, blurLimitMm, cameraFocus, depthOfField, focusOf } from './depthOfField.ts';
import { createCamera, createCharacter } from './stageModel.ts';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

test('50 mm, f/2.8, 3 m, blur 0.03 mm: the textbook numbers', () => {
  const d = depthOfField({ focalLengthMm: 50, fStop: 2.8, focusM: 3, blurMm: 0.03 });
  near(d.hyperfocalM, 29.812, 0.001);
  near(d.nearM, 2.729, 0.001);
  near(d.farM, 3.330, 0.001);
});

test('at the hyperfocal distance everything from half of it to the horizon is sharp', () => {
  const h = depthOfField({ focalLengthMm: 35, fStop: 8, focusM: 3, blurMm: 0.029 }).hyperfocalM;
  const d = depthOfField({ focalLengthMm: 35, fStop: 8, focusM: h, blurMm: 0.029 });
  assert.equal(d.farM, Infinity);
  near(d.nearM, h / 2, 1e-6);
});

test('a wider f-stop and a longer lens make it shallower; the limit follows the sensor', () => {
  const depth = (focalLengthMm: number, fStop: number) => { const d = depthOfField({ focalLengthMm, fStop, focusM: 3, blurMm: 0.02 }); return d.farM - d.nearM; };
  assert.ok(depth(50, 1.4) < depth(50, 5.6));
  assert.ok(depth(100, 2.8) < depth(35, 2.8));
  near(blurLimitMm(36, 24), 0.0288, 0.0001);
});

test('distances run along the lens axis, and a figure out of the sharp range is named', () => {
  const cam = createCamera({ position: { x: 0, y: 1.6, z: 5 }, yawDeg: 0, focalLengthMm: 85, fStop: 1.4 });
  near(axisDepthM(cam, { x: 2, y: 1.6, z: 1 }), 4, 1e-9);
  const lead = createCharacter({ position: { x: 0, y: 0, z: 1 } });
  const behind = createCharacter({ position: { x: 0.8, y: 0, z: -3 } });
  const front = createCharacter({ position: { x: 0.3, y: 0, z: 3 } });
  const focus = cameraFocus(cam, lead);
  assert.equal(focus.auto, true);
  assert.equal(focusOf(cam, focus, lead), 'sharp');
  assert.equal(focusOf(cam, focus, behind), 'too-far');
  assert.equal(focusOf(cam, focus, front), 'too-near');
  const fixed = cameraFocus({ ...cam, focusDistanceM: 8 }, lead);
  assert.equal(fixed.auto, false);
  assert.equal(focusOf({ ...cam, focusDistanceM: 8 }, fixed, behind), 'sharp');
});
