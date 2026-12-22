import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSwapInput, planSwapPieces, swapModel, swapPrompt, swapProblem, swapUnits } from './characterSwap.ts';

const h3 = swapModel('h3-recast');
const total = (pieces: Array<{ seconds: number }>) => pieces.reduce((sum, piece) => sum + piece.seconds, 0);

test('a clip that fits goes in one part', () => {
  assert.deepEqual(planSwapPieces(12, [4, 8], h3), [{ start: 0, seconds: 12 }]);
  assert.equal(planSwapPieces(4, [], h3), null);
});

test('a long clip is divided at its cuts', () => {
  assert.deepEqual(planSwapPieces(40, [12, 25, 33], h3)!.map((piece) => piece.start), [0, 25].filter((at) => at === 0 || at === 25));
  const short = planSwapPieces(33, [14, 28, 30], h3)!;
  assert.ok(short.every((piece) => piece.seconds >= 5 && piece.seconds <= 30), 'the 3 s at the end does not stand alone');
});

test('a shot over 15 s is divided inside, and no part holds more than 15 s of one shot', () => {
  const pieces = planSwapPieces(20, [], h3)!;
  assert.deepEqual(pieces, [{ start: 0, seconds: 10 }, { start: 10, seconds: 10 }]);
});

test('every plan covers the whole clip and keeps the limits', () => {
  let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 400; round += 1) {
    const seconds = 5 + random() * 120;
    const cuts = Array.from({ length: Math.floor(random() * 20) }, () => random() * seconds);
    const pieces = planSwapPieces(seconds, cuts, h3)!;
    assert.ok(pieces, `no plan for ${seconds} with ${cuts}`);
    assert.ok(Math.abs(total(pieces) - seconds) < 0.001);
    let at = 0;
    for (const piece of pieces) { assert.ok(Math.abs(piece.start - at) < 0.001); assert.ok(piece.seconds > 4.99 && piece.seconds < 30.01); at += piece.seconds; }
  }
});

test('the price follows the page: 10 s at 768p is about 2.25 dollars, at 1080p about 3.10', () => {
  assert.ok(Math.abs(swapUnits([{ start: 0, seconds: 10 }], [], h3) * 0.2335 - 2.3) < 0.1);
  assert.ok(Math.abs(swapUnits([{ start: 0, seconds: 10 }], [], h3, '1080P') * 0.2335 - 3.15) < 0.1);
  assert.equal(swapUnits([{ start: 0, seconds: 10 }], [1], h3), 11.5, 'a 1 s shot counts as 2.5 s');
});

test('requests carry only the fields the model has', () => {
  const people = [{ name: 'Asha', imageUrl: 'a' }, { name: 'Ravi', imageUrl: 'b', replaces: 'the man in red' }];
  assert.equal(swapPrompt(people), 'Replace the man in red with the person in photo 2.');
  assert.deepEqual(buildSwapInput(h3, { videoUrl: 'v', people: people.slice(0, 1) }), { video_url: 'v', reference_image_urls: ['a'], resolution: '768P' });
  assert.deepEqual(buildSwapInput(swapModel('kling3-motion-pro'), { videoUrl: 'v', people }), { image_url: 'a', video_url: 'v', character_orientation: 'video', keep_original_sound: true });
});

test('problems are told before anything is sent', () => {
  const base = { seconds: 10, people: 1, model: h3, canJoin: true, pieces: [{ start: 0, seconds: 10 }] };
  assert.equal(swapProblem(base), null);
  assert.match(swapProblem({ ...base, people: 0 })!, /Choose the character/);
  assert.match(swapProblem({ ...base, people: 5 })!, /up to 4/);
  assert.match(swapProblem({ ...base, pieces: null })!, /at least 5/);
  assert.match(swapProblem({ ...base, canJoin: false, pieces: [base.pieces[0], base.pieces[0]] })!, /desktop app/);
});
