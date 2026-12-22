import test from 'node:test';
import assert from 'node:assert/strict';

import { parseTransition, planSoundItems, planTransitions, TRANSITION_NAMES as TransitionType } from './cuePlan.ts';

test('transition words become a type and a length', () => {
  assert.deepEqual(parseTransition('cross fade, 1 s'), { type: TransitionType.CROSS_FADE, duration: 1 });
  assert.deepEqual(parseTransition('CROSS_FADE 0.5'), { type: TransitionType.CROSS_FADE, duration: 0.5 });
  assert.deepEqual(parseTransition('dip to white 2s'), { type: TransitionType.DIP_TO_WHITE, duration: 2 });
  assert.deepEqual(parseTransition('fade to black'), { type: TransitionType.FADE_TO_BLACK, duration: 1 });
  assert.equal(parseTransition('hard cut'), null);
  assert.equal(parseTransition('something odd'), null);
  assert.equal(parseTransition(''), null);
});

test('the same music cue on neighbouring shots is one track across them', () => {
  const spans = new Map([[1, { start: 0, end: 8 }], [2, { start: 8, end: 16 }], [3, { start: 16, end: 24 }], [4, { start: 24, end: 32 }]]);
  const { items } = planSoundItems([
    { shot: 1, musicCue: 'Calm acoustic strings, slow tempo; 16 s' },
    { shot: 2, musicCue: 'Calm acoustic strings, slow tempo; 8 s' },
    { shot: 3, musicCue: '' },
    { shot: 4, musicCue: 'Soft pads' },
  ], spans);
  const music = items.filter((item) => item.kind === 'music');
  assert.equal(music.length, 2);
  assert.deepEqual({ prompt: music[0].prompt, start: music[0].start, duration: music[0].duration, shots: music[0].shots }, { prompt: 'Calm acoustic strings, slow tempo', start: 0, duration: 16, shots: [1, 2] });
  assert.deepEqual({ start: music[1].start, duration: music[1].duration }, { start: 24, duration: 8 });
});

test('long music is one piece for the whole stretch (it is repeated when it is placed)', () => {
  const spans = new Map<number, { start: number; end: number }>();
  const shots = [];
  for (let n = 1; n <= 20; n += 1) { spans.set(n, { start: (n - 1) * 8, end: n * 8 }); shots.push({ shot: n, musicCue: 'Slow strings' }); }
  const { items } = planSoundItems(shots, spans);
  assert.deepEqual(items.map((item) => item.duration), [160]);
  assert.deepEqual(items.map((item) => item.start), [0]);
});

test('sound effects are made per shot and shots without a clip are reported', () => {
  const spans = new Map([[1, { start: 0, end: 7.85 }]]);
  const { items, skipped } = planSoundItems([
    { shot: 1, sfxCue: 'Light wind throughout, distant birdsong from 2 s' },
    { shot: 2, sfxCue: 'Rain on glass', musicCue: 'Piano' },
  ], spans);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'sfx');
  assert.equal(items[0].prompt, 'Light wind throughout, distant birdsong from 2 s'.replace(/ from 2 s/, ' from 2 s'));
  assert.equal(items[0].duration, 7.9);
  assert.equal(skipped.length, 2);
});

test('planned transitions skip the last shot and report words it cannot read', () => {
  const { assignments, unreadable } = planTransitions([
    { shot: 1, plannedTransition: 'cross fade, 1 s' },
    { shot: 2, plannedTransition: 'wobble' },
    { shot: 3, plannedTransition: 'cross fade, 1 s' },
  ]);
  assert.deepEqual(assignments, [{ shot: 1, type: TransitionType.CROSS_FADE, duration: 1 }]);
  assert.deepEqual(unreadable, ['Shot 2: "wobble"']);
});

test('directional transition words read as the new Whip Pan and Push types', () => {
  assert.deepEqual(parseTransition('WHIP_PAN_LEFT 0.5'), { type: TransitionType.WHIP_PAN_LEFT, duration: 0.5 });
  assert.deepEqual(parseTransition('whip pan right, 0.4 s'), { type: TransitionType.WHIP_PAN_RIGHT, duration: 0.4 });
  assert.equal(parseTransition('push up')?.type, TransitionType.PUSH_UP);
  assert.equal(parseTransition('PUSH_DOWN 1')?.type, TransitionType.PUSH_DOWN);
  assert.equal(parseTransition('whip pan')?.type, TransitionType.WHIP_PAN);
  assert.equal(parseTransition('swipe left')?.type, TransitionType.SWIPE_LEFT);
});
