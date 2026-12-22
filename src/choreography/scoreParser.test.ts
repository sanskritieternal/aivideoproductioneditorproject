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

// --- plan 102: entity kind / style / color -----------------------------------------------

test('entity line parses kind=/style=/color= in any order, any subset', () => {
  const { score, errors } = parseScore(`entity a 0 0 0 kind=character style=mannequin color=#4da6ff
entity b 1 0 0 color=#ff0000 kind=prop
entity c 2 0 0 style=edges
entity d 3 0 0 Door kind=marker
`);
  assert.deepEqual(errors, []);
  assert.equal(score.entities.length, 4);
  assert.deepEqual(score.entities[0], { id: 'a', label: 'a', x: 0, y: 0, z: 0, kind: 'character', style: 'mannequin', color: '#4da6ff' });
  assert.deepEqual(score.entities[1], { id: 'b', label: 'b', x: 1, y: 0, z: 0, kind: 'prop', color: '#ff0000' });
  assert.deepEqual(score.entities[2], { id: 'c', label: 'c', x: 2, y: 0, z: 0, style: 'edges' });
  assert.equal(score.entities[3].label, 'Door');
  assert.equal(score.entities[3].kind, 'marker');
});

test('entity with an unrecognized kind= value is a recorded error and the entity is skipped', () => {
  const { score, errors } = parseScore('entity a 0 0 0 kind=robot\n');
  assert.equal(score.entities.length, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Line 1:/);
  assert.match(errors[0], /kind=robot/);
});

test('entity with no kind/style/color still parses exactly as before (sphere default, no keys)', () => {
  const { score, errors } = parseScore('entity hero 0 0 0\n');
  assert.deepEqual(errors, []);
  assert.deepEqual(score.entities[0], { id: 'hero', label: 'hero', x: 0, y: 0, z: 0 });
  assert.equal('kind' in score.entities[0], false);
  assert.equal('style' in score.entities[0], false);
  assert.equal('color' in score.entities[0], false);
});

test('entity kind/style/color round-trips through parse -> serialize -> parse', () => {
  const text = 'entity a 0 0 0 kind=character style=mannequin color=#4da6ff\n';
  const { score: first, errors: firstErrors } = parseScore(text);
  assert.deepEqual(firstErrors, []);
  const { score: second, errors: secondErrors } = parseScore(serializeScore(first));
  assert.deepEqual(secondErrors, []);
  assert.deepEqual(second, first);
});

// --- plan 102: maneuver / easing / roll / revolutions / direction / waypoint / rig --------

test('shot parses maneuver, easing, roll, revolutions, direction, rig and repeatable waypoints', () => {
  const text = `shot orbiting
  cam 0 2 4
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 5
  maneuver orbit
  easing cruise
  roll 5
  revolutions 2
  direction ccw
  rig tripod
  waypoint 0 1 0
  waypoint 1 1 1
  waypoint 2 1 0
`;
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  const shot = score.shots[0];
  assert.equal(shot.maneuver, 'orbit');
  assert.equal(shot.easing, 'cruise');
  assert.equal(shot.roll, 5);
  assert.equal(shot.revolutions, 2);
  assert.equal(shot.direction, 'ccw');
  assert.equal(shot.rig, 'tripod');
  assert.deepEqual(shot.waypoints, [{ x: 0, y: 1, z: 0 }, { x: 1, y: 1, z: 1 }, { x: 2, y: 1, z: 0 }]);
});

test('an unrecognized maneuver word is a recorded error, not a silent default', () => {
  const text = `shot s
  cam 0 1 0
  lookAt 0 0 0
  focal 35
  aperture 4
  time 0 1
  maneuver teleport
`;
  const { score, errors } = parseScore(text);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Line 7:/);
  assert.equal(score.shots[0].maneuver, undefined);
});

test('an unrecognized easing word is a recorded error', () => {
  const { errors } = parseScore('shot s\n  cam 0 1 0\n  lookAt 0 0 0\n  focal 35\n  aperture 4\n  time 0 1\n  easing bouncy\n');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"easing" needs one of/);
});

test('an unrecognized direction word is a recorded error', () => {
  const { errors } = parseScore('shot s\n  cam 0 1 0\n  lookAt 0 0 0\n  focal 35\n  aperture 4\n  time 0 1\n  direction sideways\n');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"direction" needs one of/);
});

test('an unrecognized rig word is a recorded error', () => {
  const { errors } = parseScore('shot s\n  cam 0 1 0\n  lookAt 0 0 0\n  focal 35\n  aperture 4\n  time 0 1\n  rig drone\n');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"rig" needs one of/);
});

test('maneuver/easing/roll/revolutions/direction/rig/waypoint with no shot above are recorded errors and skipped', () => {
  const text = `maneuver orbit
easing smooth
roll 1
revolutions 1
direction cw
rig tripod
waypoint 0 0 0
`;
  const { score, errors } = parseScore(text);
  assert.equal(score.shots.length, 0);
  assert.equal(errors.length, 7);
  errors.forEach((err, i) => assert.match(err, new RegExp(`^Line ${i + 1}:`)));
});

test('roll/revolutions/waypoint need valid numbers or they are recorded errors', () => {
  const text = `shot s
  cam 0 1 0
  lookAt 0 0 0
  focal 35
  aperture 4
  time 0 1
  roll not-a-number
  revolutions not-a-number
  waypoint 1 2 not-a-number
`;
  const { score, errors } = parseScore(text);
  assert.equal(errors.length, 3);
  assert.equal(score.shots[0].roll, undefined);
  assert.equal(score.shots[0].revolutions, undefined);
  assert.equal(score.shots[0].waypoints, undefined);
});

test('shot fields round-trip through parse -> serialize -> parse', () => {
  const text = `shot s
  cam 0 2 4
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 5
  maneuver spline
  easing pop
  roll 3
  revolutions 2
  direction ccw
  rig spline
  waypoint 0 1 0
  waypoint 1 1 1
`;
  const { score: first, errors: firstErrors } = parseScore(text);
  assert.deepEqual(firstErrors, []);
  const { score: second, errors: secondErrors } = parseScore(serializeScore(first));
  assert.deepEqual(secondErrors, []);
  assert.deepEqual(second, first);
});

// --- plan 102: observer sub-block ----------------------------------------------------------

test('an observer sub-block sets up a second camera without touching the stage camera', () => {
  const text = `shot s
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
  observer
  cam 3 2 0
  lookAt 0 1 0
  focal 50
  aperture 2.8
`;
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  const shot = score.shots[0];
  assert.deepEqual(shot.camPos, { x: 0, y: 1.6, z: 5 });
  assert.equal(shot.focalLengthMm, 35);
  assert.ok(shot.observerCamera);
  assert.deepEqual(shot.observerCamera!.camPos, { x: 3, y: 2, z: 0 });
  assert.deepEqual(shot.observerCamera!.lookAt, { x: 0, y: 1, z: 0 });
  assert.equal(shot.observerCamera!.focalLengthMm, 50);
  assert.equal(shot.observerCamera!.apertureStop, 2.8);
});

test('a time line after an observer block still sets the shot-level time window', () => {
  const text = `shot s
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  observer
  cam 3 2 0
  lookAt 0 1 0
  focal 50
  aperture 2.8
  time 2 6
`;
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  const shot = score.shots[0];
  assert.equal(shot.startSec, 2);
  assert.equal(shot.durationSec, 6);
});

test('observer with no shot above it is a recorded error and is skipped', () => {
  const { score, errors } = parseScore('observer\n');
  assert.equal(score.shots.length, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Line 1:/);
});

test('observer takes no arguments; extra tokens are a recorded error', () => {
  const { errors } = parseScore('shot s\n  observer extra\n');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /takes no arguments/);
});

test('a new shot or entity line ends the observer sub-block', () => {
  const text = `shot s
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
  observer
  cam 3 2 0
  lookAt 0 1 0
  focal 50
  aperture 2.8
shot t
  cam 1 1 1
  lookAt 0 0 0
  focal 24
  aperture 2
  time 4 2
  cam 9 9 9
`;
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  assert.equal(score.shots.length, 2);
  // The lone "cam" line in shot t applies to the stage camera, not to a leftover observer block.
  assert.deepEqual(score.shots[1].camPos, { x: 9, y: 9, z: 9 });
  assert.equal(score.shots[1].observerCamera, undefined);
});

test('observerCamera round-trips through parse -> serialize -> parse', () => {
  const text = `shot s
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
  observer
  cam 3 2 0
  lookAt 0 1 0
  focal 50
  aperture 2.8
`;
  const { score: first, errors: firstErrors } = parseScore(text);
  assert.deepEqual(firstErrors, []);
  const { score: second, errors: secondErrors } = parseScore(serializeScore(first));
  assert.deepEqual(secondErrors, []);
  assert.deepEqual(second, first);
});

test('a full score using every plan-102 field round-trips to a fixed point', () => {
  const text = `entity hero 0 0 0 kind=character style=mannequin color=#4da6ff
entity door 2 0 -3 Front Door kind=prop

shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
  maneuver arc
  easing smooth
  roll 2
  rig tripod
  observer
  cam 4 2 4
  lookAt 0 1 0
  focal 85
  aperture 2
`;
  const { score: first, errors: firstErrors } = parseScore(text);
  assert.deepEqual(firstErrors, []);
  const serialized = serializeScore(first);
  const { score: second, errors: secondErrors } = parseScore(serialized);
  assert.deepEqual(secondErrors, []);
  assert.deepEqual(second, first);
  const serializedAgain = serializeScore(second);
  assert.equal(serializedAgain, serialized);
});

// The shipped example score has no plan-102 fields, so it still parses with none set and still
// round-trips exactly as it did before plan 102 (this re-asserts the file's own earlier
// "serializeScore round-trips the shipped example score" guarantee still holds unmodified).
test('the shipped example score still has none of the new optional shot/entity fields', () => {
  const { score } = parseScore(`entity hero 0 0 0
entity door 2 0 -3

shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4
`);
  assert.equal('kind' in score.entities[0], false);
  assert.equal('maneuver' in score.shots[0], false);
  assert.equal('observerCamera' in score.shots[0], false);
});
