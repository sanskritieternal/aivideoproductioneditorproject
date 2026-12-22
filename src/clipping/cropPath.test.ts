import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpeakerPrompt, cropAt, cropBox, cropExpression, cropSize, needsCropCheck, objectPosition, parseSpeakerReply, setCropPoint, setShotCrop, shotsInClip, shotsWithoutCrop } from './cropPath.ts';
import type { CropPoint, VideoClip } from './clipTypes.ts';

const point = (time: number, x: number, source: CropPoint['source'] = 'manual'): CropPoint => ({ time, x, y: 0.5, source });
const clip: VideoClip = { id: 'a', first: 0, last: 1, start: 100, end: 130, score: 1, title: '', reason: '', status: 'new', captions: true, crop: [], origin: 'model' };
const cuts = [50, 100, 110, 129.97, 200];
const shots = shotsInClip(clip, cuts);

/** Works the ffmpeg expression out in JavaScript, with the same meaning of gte, lt and *. */
const evaluate = (expression: string, t: number): number => new Function('t', 'gte', 'lt', `return ${expression}`)(t, (a: number, b: number) => (a >= b ? 1 : 0), (a: number, b: number) => (a < b ? 1 : 0));

test('the shots of a clip come from the cuts inside it; a cut on the edge makes no sliver', () => {
  assert.deepEqual(shots, [{ index: 0, start: 100, end: 110 }, { index: 1, start: 110, end: 130 }]);
});

test('the frame glides inside a shot, holds outside the points and jumps at a cut', () => {
  const points = [point(102, 0.2), point(106, 0.6), point(110, 0.9)];
  assert.equal(cropAt(points, shots, 100).x, 0.2);
  assert.equal(cropAt(points, shots, 104).x, 0.4);
  assert.ok(cropAt(points, shots, 102.4).x < 0.22, 'starts slowly');
  assert.equal(cropAt(points, shots, 109.9).x, 0.6);
  assert.equal(cropAt(points, shots, 110).x, 0.9);
  assert.equal(cropAt(points, shots, 129).x, 0.9);
  assert.equal(cropAt([point(102, 0.2)], shots, 120).x, 0.5, 'a shot without points stays in the middle');
});

test('the ffmpeg expression gives the same place as the page, at every moment', () => {
  for (const points of [[], [point(100, 0.3)], [point(102, 0.2), point(106, 0.6), point(110, 0.9)], [point(103, 0.8), point(105, 0.1), point(108, 0.1), point(115, 0.4), point(125, 0.7)]]) {
    const expression = cropExpression(points, shots, clip.start, 'x');
    for (let t = 0; t < 30; t += 0.13) {
      if (Math.abs(t - 10) < 0.02) continue;
      assert.ok(Math.abs(evaluate(expression, t) - cropAt(points, shots, clip.start + t).x) < 0.002, `${points.length} points at ${t}`);
    }
  }
  assert.ok(evaluate(cropExpression([point(110, 0.9)], shots, 100, 'x'), 9.995) > 0.85, 'a frame whose time rounds to just under the cut is already the new shot');
});

test('the size of the frame for every shape and picture', () => {
  assert.deepEqual(cropSize(1920, 1080, '16:9'), { w: 1, h: 1, axis: 'none' });
  const tall = cropSize(1920, 1080, '9:16');
  assert.equal(tall.axis, 'x');
  assert.ok(Math.abs(tall.w - 0.3164) < 0.001);
  assert.equal(cropSize(1080, 1920, '1:1').axis, 'y');
  assert.equal(cropSize(0, 0, '1:1').axis, 'none');
  assert.equal(cropBox({ x: 0, y: 0.5 }, tall).left, 0);
  assert.ok(Math.abs(cropBox({ x: 1, y: 0.5 }, tall).left - (1 - tall.w)) < 1e-9);
  assert.equal(objectPosition({ x: 0.5, y: 0.5 }, tall), '50% 50%');
  assert.equal(objectPosition({ x: 1, y: 0.5 }, tall), '100% 50%');
});

test('a point at the same moment is replaced, and one position for a shot leaves the other shots alone', () => {
  let points = setCropPoint([], shots, point(104, 0.2));
  points = setCropPoint(points, shots, point(104.05, 1.4));
  assert.deepEqual(points.map(({ time, x }) => [time, x]), [[104.05, 1]]);
  points = setCropPoint(points, shots, point(115, 0.7));
  points = setShotCrop(points, shots[0], { x: 0.33, y: 0.5 }, 'suggested');
  assert.deepEqual(points.map(({ time, x, source }) => [time, x, source]), [[100, 0.33, 'suggested'], [115, 0.7, 'manual']]);
  // A point just before the cut and one on the cut are two points.
  assert.equal(setCropPoint([point(109.95, 0.1)], shots, point(110, 0.9)).length, 2);
});

test('a clip asks for a look at the crop until every shot has a position', () => {
  assert.equal(needsCropCheck(clip, cuts, 'x'), true);
  assert.equal(needsCropCheck(clip, cuts, 'none'), false);
  const half = { ...clip, crop: [point(101, 0.5)] };
  assert.deepEqual(shotsWithoutCrop(half, cuts).map((shot) => shot.index), [1]);
  assert.equal(needsCropCheck({ ...clip, crop: [point(101, 0.5), point(112, 0.5, 'tracker')] }, cuts, 'x'), false);
});

test('the answer of the picture model: only places that are real are used', () => {
  assert.match(buildSpeakerPrompt(1), /1 picture,/);
  assert.deepEqual(parseSpeakerReply('Here: {"shots":[{"picture":1,"x":42,"y":35},{"picture":2,"x":null,"y":null},{"picture":3,"x":140,"y":2},{"picture":9,"x":4,"y":4},{"picture":4,"x":0}]}', 4), [{ x: 0.42, y: 0.35 }, null, null, { x: 0, y: 0.5 }]);
  assert.throws(() => parseSpeakerReply('no idea', 2), /could not be read/);
});
