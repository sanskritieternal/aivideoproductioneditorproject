import test from 'node:test';
import assert from 'node:assert/strict';
import { importFromShotPrompts, parseScore, serializeScore } from './scoreParser.ts';
import type { ChoreographyScore } from './types.ts';
import type { ShotPrompt } from '../types.ts';

test('parses a valid score into entities and shots', () => {
  const text = `entity hero 0 0 0
entity door 2 0 -3 Front Door

shot wide establishing
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
`;
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  assert.equal(score.entities.length, 2);
  assert.equal(score.entities[0].id, 'hero');
  assert.equal(score.entities[0].label, 'hero');
  assert.equal(score.entities[1].id, 'door');
  assert.equal(score.entities[1].label, 'Front Door');
  assert.equal(score.shots.length, 1);
  const shot = score.shots[0];
  assert.equal(shot.id, 'wide');
  assert.equal(shot.label, 'establishing');
  assert.deepEqual(shot.camPos, { x: 0, y: 1.6, z: 5 });
  assert.deepEqual(shot.lookAt, { x: 0, y: 1, z: 0 });
  assert.equal(shot.focalLengthMm, 35);
  assert.equal(shot.apertureStop, 4);
  assert.equal(shot.startSec, 0);
  assert.equal(shot.durationSec, 4);
});

test('a bad line is recorded with its line number and the rest still parses', () => {
  const text = `entity hero 0 0 0
entity broken not-a-number 0 0
shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
`;
  const { score, errors } = parseScore(text);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Line 2:/);
  assert.equal(score.entities.length, 1);
  assert.equal(score.entities[0].id, 'hero');
  assert.equal(score.shots.length, 1);
  assert.equal(score.shots[0].id, 'wide');
});

test('a cam/lookAt/focal/aperture/time line with no shot above it is a recorded error and is skipped', () => {
  const text = `entity hero 0 0 0
cam 0 1 0
focal 35
`;
  const { score, errors } = parseScore(text);
  assert.equal(score.shots.length, 0);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^Line 2:/);
  assert.match(errors[1], /^Line 3:/);
});

test('an unrecognized line is a recorded error with its line number, and parsing continues', () => {
  const text = `entity hero 0 0 0
this is nonsense
shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
`;
  const { score, errors } = parseScore(text);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Line 2:/);
  assert.equal(score.shots.length, 1);
});

test('parseScore never throws on garbage input', () => {
  assert.doesNotThrow(() => parseScore(''));
  assert.doesNotThrow(() => parseScore('\n\n\n'));
  assert.doesNotThrow(() => parseScore('shot\ncam\nfocal\naperture\ntime\n'));
  assert.doesNotThrow(() => parseScore('entity\n'));
  assert.doesNotThrow(() => parseScore('# just a comment\n'));
});

test('serializeScore round-trips through parseScore', () => {
  const score: ChoreographyScore = {
    entities: [
      { id: 'hero', label: 'hero', x: 0, y: 0, z: 0 },
      { id: 'door', label: 'Front Door', x: 2, y: 0, z: -3 },
    ],
    shots: [
      {
        id: 'wide',
        label: 'establishing',
        camPos: { x: 0, y: 1.6, z: 5 },
        lookAt: { x: 0, y: 1, z: 0 },
        focalLengthMm: 35,
        apertureStop: 4,
        startSec: 0,
        durationSec: 4,
      },
      {
        id: 'close',
        label: undefined,
        camPos: { x: 1, y: 1.5, z: 1.5 },
        lookAt: { x: 0, y: 1, z: 0 },
        focalLengthMm: 85,
        apertureStop: 1.8,
        startSec: 4,
        durationSec: 3,
      },
    ],
  };

  const text = serializeScore(score);
  const { score: reparsed, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  assert.deepEqual(reparsed, score);

  // Round-tripping a second time should be a fixed point.
  const text2 = serializeScore(reparsed);
  assert.equal(text2, text);
});

test('serializeScore round-trips the shipped example score', () => {
  const { score: first, errors: firstErrors } = parseScore(`entity hero 0 0 0
entity door 2 0 -3

shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4

shot close
  cam 1 1.5 1.5
  lookAt 0 1 0
  focal 85
  aperture 1.8
  time 4 3
`);
  assert.deepEqual(firstErrors, []);
  const { score: second, errors: secondErrors } = parseScore(serializeScore(first));
  assert.deepEqual(secondErrors, []);
  assert.deepEqual(second, first);
});

test('importFromShotPrompts never throws and produces one shot per input shot', () => {
  const shotPrompts: ShotPrompt[] = [
    {
      shot: 1,
      shotLabel: 'Opening',
      prompt: '',
      description: '',
      characters: [],
      environment: null,
      cameraAngle: 'low angle',
      cameraYaw: 45,
      cameraPitch: 10,
      focalLengthMm: 24,
      apertureStop: 2.8,
      clipSeconds: 5,
    } as ShotPrompt,
    {
      shot: 2,
      prompt: '',
      description: '',
      characters: [],
      environment: null,
      // All optional fields missing on purpose.
    } as ShotPrompt,
    {
      shot: 3,
      prompt: '',
      description: '',
      characters: [],
      environment: null,
      cameraYaw: Number.NaN,
      focalLengthMm: Number.POSITIVE_INFINITY,
      clipSeconds: -5,
    } as ShotPrompt,
  ];

  let score: ChoreographyScore | undefined;
  assert.doesNotThrow(() => {
    score = importFromShotPrompts(shotPrompts);
  });
  assert.ok(score);
  assert.equal(score!.shots.length, 3);
  score!.shots.forEach((shot) => {
    assert.equal(Number.isFinite(shot.camPos.x), true);
    assert.equal(Number.isFinite(shot.camPos.y), true);
    assert.equal(Number.isFinite(shot.camPos.z), true);
    assert.equal(Number.isFinite(shot.focalLengthMm), true);
    assert.equal(Number.isFinite(shot.apertureStop), true);
    assert.equal(Number.isFinite(shot.startSec), true);
    assert.equal(Number.isFinite(shot.durationSec), true);
  });

  // The imported score always round-trips cleanly through the parser too.
  const { errors } = parseScore(serializeScore(score!));
  assert.deepEqual(errors, []);
});

test('importFromShotPrompts handles an empty list', () => {
  const score = importFromShotPrompts([]);
  assert.equal(score.shots.length, 0);
});
