import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, matchStoryboardShot, readCameraMove, sendMove, withMoveLine } from './cameraMove.ts';
import { focusAt, focusRange, horizontalFovDeg, verticalFovDeg } from './lens.ts';
import { addCut, scoreFromCuts, type LiveCut } from './liveCut.ts';
import { parseScore, serializeScore } from './scoreParser.ts';
import { sheetCaption, sheetLayout, sheetShots } from './contactSheet.ts';
import { buildStageMap } from './stageMap.ts';
import { addModel, glbProblem, MAX_MODEL_BYTES, modelBytes, modelWord } from './glbModel.ts';
import { saveScore } from './scoreLibrary.ts';
import { EMPTY_CHOREOGRAPHY_STATE } from './types.ts';
import { CAMERA_MOVEMENT_PRESETS } from '../data/shotPresetIds.ts';
import type { ShotPrompt } from '../types.ts';

const shotOf = (lines: string) => { const { score, errors } = parseScore(`entity hero 0 0 0\nshot a\n  cam 0 1.6 5\n  lookAt 0 1.6 0\n  focal 50\n  aperture 2.8\n  time 0 4\n${lines}`); assert.deepEqual(errors, []); return { score, shot: score.shots[score.shots.length - 1] }; };
const move = (lines: string) => { const { score, shot } = shotOf(lines); return readCameraMove(score, shot); };
const second = (cam: string, extra = 'maneuver dolly') => `shot b\n  cam ${cam}\n  lookAt 0 1.6 0\n  focal 50\n  aperture 2.8\n  time 4 4\n  ${extra}`;

// ---- focus against a published table ------------------------------------------------------------------------------------------

// "Depth of Field Tables ARRI/ZEISS Master Prime Lenses", metres, circle of confusion 0.025 mm, tables MP 50, MP 75 and MP 100:
// https://www.afcinema.com/IMG/pdf/8/c/3/depth-of-field-tables-arri-zeiss-master-prime-lenses.pdf
// The table counts from the film plane and uses T-stops, the thin-lens formula counts from the lens and uses f-stops, so small
// differences are expected. The far end moves fastest near the hyperfocal distance, so its margin is wider.
const TABLE: [mm: number, focusM: number, stop: number, nearM: number, farM: number][] = [
  [50, 2, 2.8, 1.92, 2.10], [50, 2, 5.6, 1.83, 2.19], [50, 3, 2.8, 2.81, 3.24], [50, 3, 4, 2.72, 3.33], [50, 3, 8, 2.48, 3.74],
  [35, 3, 2.8, 2.61, 3.45], [35, 3, 4, 2.47, 3.67],
  [50, 5, 2.8, 4.47, 5.74], [50, 5, 5.6, 3.97, 6.58], [50, 10, 2.8, 8.1, 13.6], [50, 10, 4, 7.3, 15.5],
  [75, 3, 2.8, 2.91, 3.11], [75, 3, 5.6, 2.81, 3.21], [75, 5, 5.6, 4.49, 5.63],
  [100, 3, 2.8, 2.95, 3.06], [100, 3, 8, 2.84, 3.18], [100, 5, 4, 4.78, 5.25], [100, 10, 2.8, 9.42, 10.75], [100, 10, 4, 9.17, 11.07],
];
test('focus distances match the published ARRI/ZEISS Master Prime tables: near within 4 percent, far within 8 percent', () => {
  for (const [mm, focusM, stop, nearM, farM] of TABLE) {
    const range = focusRange(mm, stop, focusM, 0.025);
    assert.ok(Math.abs(range.nearM - nearM) / nearM <= 0.04, `${mm} mm at ${focusM} m f/${stop}: near ${range.nearM.toFixed(2)}, table ${nearM}`);
    assert.ok(Math.abs(range.farM - farM) / farM <= 0.08, `${mm} mm at ${focusM} m f/${stop}: far ${range.farM.toFixed(2)}, table ${farM}`);
  }
});

test('past the hyperfocal distance there is no far end; bad numbers never break the stage', () => {
  assert.equal(focusRange(18, 11, 5).farM, Infinity);
  const odd = focusRange(Number.NaN, 0, -1);
  assert.ok(odd.nearM > 0 && odd.farM > odd.nearM);
});

test('the lens shows a full-frame 16:9 picture', () => {
  assert.ok(Math.abs(horizontalFovDeg(50) - 39.6) < 0.1); // 36 mm wide sensor
  assert.ok(Math.abs(Math.tan((horizontalFovDeg(35) * Math.PI) / 360) / Math.tan((verticalFovDeg(35) * Math.PI) / 360) - 16 / 9) < 1e-9);
});

test('focus follows the look-at point without a focus line, stays with one number and moves with two', () => {
  assert.equal(focusAt({}, 0.5, 5), 5);
  assert.equal(focusAt({ focusM: 2 }, 1, 5), 2);
  assert.equal(focusAt({ focusM: 2, focusToM: 4 }, 0.5, 5), 3);
});

// ---- old scores ---------------------------------------------------------------------------------------------------------------

test('a score saved before this version opens and is written back letter by letter', () => {
  // Saved by version 4.0.3: only words that existed then.
  const old = {
    scoreText: EMPTY_CHOREOGRAPHY_STATE.scoreText,
    savedScores: [{ id: 'score-1', name: 'Lighthouse', updatedAt: '2026-12-22T10:00:00.000Z', scoreText: 'entity hero 0 0 0 The keeper kind=character style=glow color=#ffaa00\nentity lamp 1 2 -3\n\nshot wide Big view\n  cam 0 1.6 5\n  lookAt 0 1 0\n  focal 35\n  aperture 4\n  time 0 4\n  maneuver orbit\n  easing cruise\n  roll 5\n  revolutions 0.5\n  direction ccw\n  rig track\n  waypoint 1 1 1\n  waypoint 2 1 1\n  observer\n  cam 3 2 3\n  lookAt 0 1 0\n  focal 50\n  aperture 2.8\n' }],
  };
  for (const text of [old.scoreText, old.savedScores[0].scoreText]) {
    const { score, errors } = parseScore(text);
    assert.deepEqual(errors, []);
    assert.equal(serializeScore(score), text);
    for (const shot of score.shots) assert.equal(shot.focusM, undefined);
    for (const entity of score.entities) assert.equal(entity.model, undefined);
  }
  assert.equal(saveScore({ ...old, scoreText: 'entity x 0 0 0' }, 'New', 'entity x 0 0 0').savedScores!.length, 2);
});

test('the new words go through the score text and back', () => {
  const text = 'entity seat 1 0 2 Chair kind=prop model=chair size=0.9 turn=90\n\nshot a\n  cam 0 1.6 5\n  lookAt 0 1 0\n  focal 35\n  aperture 4\n  focus 2 4.5\n  time 0 4\n  observer\n  cam 3 2 3\n  lookAt 0 1 0\n  focal 50\n  aperture 2.8\n  focus 3\n';
  const { score, errors } = parseScore(text);
  assert.deepEqual(errors, []);
  assert.equal(serializeScore(score), text);
  assert.deepEqual([score.shots[0].focusM, score.shots[0].focusToM, score.shots[0].observerCamera!.focusM], [2, 4.5, 3]);
  assert.equal(parseScore('shot a\n focus -1\n focus x').errors.length, 2);
  assert.equal(parseScore('entity a 0 0 0 model=x size=big').errors.length, 1);
});

// ---- the move into the storyboard -----------------------------------------------------------------------------------------------

test('the move is read from the way the camera travels', () => {
  assert.equal(move('').presetId, 'none');
  assert.equal(move(second('0 1.6 2')).presetId, 'dolly-in');
  assert.match(move(second('0 1.6 2')).words, /moves in 3\.0 m, in 4 seconds/);
  assert.equal(move(second('0 1.6 9')).presetId, 'dolly-out');
  assert.equal(move(second('0 5 5')).presetId, 'crane-up');
  assert.equal(move(second('0 1.6 5\n  maneuver orbit').replace('maneuver dolly', '')).presetId === 'none', false);
  assert.equal(move(second('0 1.6 5', 'maneuver spiral')).presetId, 'spiral-up');
  assert.equal(move(second('0 1.6 5', 'maneuver orbit\n  revolutions 0.25')).presetId, 'orbit-quarter');
  assert.equal(move(second('0 1.6 5', 'maneuver sweep')).presetId.startsWith('pan-'), true);
  const known = new Set(CAMERA_MOVEMENT_PRESETS.map((entry) => entry.id));
  for (const name of ['cut', 'dolly', 'arc', 'swoop', 'orbit', 'sweep', 'spiral', 'dive', 'recoil', 'spline']) {
    const got = move(second('1 2 4', `maneuver ${name}\n  waypoint 0 1 5\n  waypoint 2 1 3\n  waypoint 3 2 1`));
    assert.ok(known.has(got.presetId), `${name}: ${got.presetId}`);
    assert.match(got.words, /^The .* seconds\.$/);
  }
});

test('left and right, and the direction of a circle, are true on the stage', () => {
  // The camera looks towards -z, so +x is on its right.
  const side = parseScore('shot a\n cam 0 1.6 5\n lookAt 0 1.6 0\n time 0 1\nshot b\n cam 3 1.6 5\n lookAt 3 1.6 0\n time 1 4\n maneuver dolly').score;
  assert.equal(readCameraMove(side, side.shots[1]).presetId, 'truck-right');
  for (const direction of ['cw', 'ccw']) {
    const { score, shot } = shotOf(second('0 1.6 5', `maneuver orbit\n  direction ${direction}`));
    const { measured, presetId } = readCameraMove(score, shot);
    const map = buildStageMap(score, 5).path; // seen from above, y down
    const cross = map[0].x * map[4].y - map[0].y * map[4].x;
    assert.equal(cross > 0, measured.orbitDeg > 0);
    assert.equal(presetId, cross > 0 ? 'orbit-clockwise' : 'orbit-counter-clockwise');
  }
});

const board: ShotPrompt[] = [
  { shot: 1, prompt: 'p1', description: 'one', characters: [], environment: null },
  { shot: 2, shotId: 'b', prompt: 'p2', description: 'two', characters: ['Mara'], environment: null, motionPrompt: 'Mara turns.\nCamera move: old line', cameraMovementPreset2: 'zoom-in', lensPresetId: 'x', imageUrl: 'keep.png' },
] as ShotPrompt[];

test('a move reaches the storyboard shot, and only the camera fields change', () => {
  const { score, shot } = shotOf(`${second('0 1.6 2')}\n  focus 5 2`);
  assert.equal(matchStoryboardShot(score, shot, board)!.shot, 2);
  const out = sendMove(board, 2, score, shot, { frameUrl: 'data:image/png;base64,AA' });
  const next = out.shotPrompts[1];
  assert.equal(out.shotPrompts[0], board[0]);
  assert.deepEqual([next.cameraMovementPreset, next.cameraMovementPreset2, next.focalLengthMm, next.apertureStop, next.focusDistanceM, next.focusStyle, next.sketchUrl], ['dolly-in', undefined, 50, 2.8, 5, 'pull-between', 'data:image/png;base64,AA']);
  assert.match(next.motionPrompt!, /^Mara turns\.\nCamera move: The camera moves in 3\.0 m, the focus goes from 5\.0 m to 2\.0 m, in 4 seconds\.$/);
  assert.deepEqual([next.prompt, next.description, next.characters, next.imageUrl, next.clipSeconds], ['p2', 'two', ['Mara'], 'keep.png', undefined]);
  assert.ok(out.changes.some((entry) => entry.label === 'Movement' && entry.after === 'Dolly In'));
  assert.deepEqual(applyMove(next, score, shot).changes, [], 'sending again changes nothing');
  assert.throws(() => sendMove(board, 9, score, shot), /does not exist/);
});

test('a move can make a new storyboard shot', () => {
  const { score, shot } = shotOf(second('0 1.6 2'));
  const out = sendMove(board, null, score, shot);
  assert.equal(out.shotPrompts.length, 3);
  assert.deepEqual([out.shotNumber, out.shotPrompts[2].shot, out.shotPrompts[2].clipSeconds], [3, 3, 4]);
  assert.equal(withMoveLine(undefined, 'x'), 'Camera move: x');
});

// ---- live cutting, sheet, map ---------------------------------------------------------------------------------------------------

test('number keys write the shot list: cuts have no gaps and keep the lens of their camera', () => {
  const { score } = shotOf(second('0 1.6 2'));
  let cuts: LiveCut[] = [];
  for (const cut of [{ atSec: 0, cameraId: 'a' }, { atSec: 1.5, cameraId: 'b' }, { atSec: 2, cameraId: 'b' }, { atSec: 3, cameraId: 'a' }, { atSec: 3.05, cameraId: 'b' }]) cuts = addCut(cuts, cut);
  assert.deepEqual(cuts, [{ atSec: 0, cameraId: 'a' }, { atSec: 1.5, cameraId: 'b' }], 'a press that changes nothing and a slip are not cuts');
  cuts = addCut(cuts, { atSec: 4, cameraId: 'a' });
  const made = scoreFromCuts(score, cuts, 6);
  assert.deepEqual(made.shots.map((s) => [s.startSec, s.durationSec, s.label]), [[0, 1.5, 'a'], [1.5, 2.5, 'b'], [4, 2, 'a']]);
  assert.equal(made.shots[1].maneuver, undefined);
  const { score: back, errors } = parseScore(serializeScore(made));
  assert.deepEqual(errors, []);
  assert.equal(back.shots.length, 3);
});

test('the contact sheet has one cell for each shot, inside the page and without overlap', () => {
  const { score } = shotOf(second('0 1.6 2'));
  assert.equal(sheetShots(score).length, 2);
  assert.match(sheetCaption(score, score.shots[1], 2).join('|'), /^2\. b\|4\.0 s, 4\.0 s long, 50 mm, f\/2\.8\|The camera moves in/);
  for (const count of [1, 2, 5, 10, 60]) {
    const layout = sheetLayout(count);
    assert.equal(layout.cells.length, count);
    for (const a of layout.cells) {
      assert.ok(a.x >= 0 && a.x + a.width <= layout.width && a.y + a.height <= layout.height);
      for (const b of layout.cells) if (a !== b) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    }
  }
});

test('the small map holds everything on the stage', () => {
  const { score } = shotOf(second('0 1.6 2'));
  const map = buildStageMap(score, 6);
  const [x, y, w, h] = map.viewBox;
  for (const point of [...map.things, ...map.cameras, ...map.path, ...map.camera!.wedge]) assert.ok(point.x >= x && point.x <= x + w && point.y >= y && point.y <= y + h);
  assert.equal(map.camera!.x, 0);
  assert.ok(map.camera!.y < 5 && map.camera!.y > 2);
  assert.equal(buildStageMap({ entities: [], shots: [] }, 0).camera, null);
});

// ---- GLB ------------------------------------------------------------------------------------------------------------------------

const glb = (doc: unknown): Uint8Array => {
  let json = JSON.stringify(doc);
  while (new TextEncoder().encode(json).length % 4) json += ' ';
  const body = new TextEncoder().encode(json);
  const out = new Uint8Array(20 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.length, true); view.setUint32(12, body.length, true); view.setUint32(16, 0x4e4f534a, true);
  out.set(body, 20);
  return out;
};

test('only a closed GLB file is taken: no address inside, no size over the limit, no unknown packing', () => {
  const good = { asset: { version: '2.0' }, meshes: [{}], buffers: [{ byteLength: 4 }], images: [{ uri: 'data:image/png;base64,AA' }] };
  assert.equal(glbProblem(glb(good)), '');
  for (const uri of ['https://example.com/a.bin', '//example.com/a.png', 'textures/a.png', 'file:///c:/a.png', '']) {
    assert.match(glbProblem(glb({ ...good, buffers: [{ uri }] })), /internet address/, uri);
    assert.match(glbProblem(glb({ ...good, extensions: { X: { deep: [{ URI: uri }] } } })), /internet address/, uri);
  }
  assert.match(glbProblem(glb({ ...good, extensionsRequired: ['KHR_draco_mesh_compression'] })), /compression/);
  assert.match(glbProblem(glb({ asset: {} })), /no 3D shape/);
  assert.match(glbProblem(new TextEncoder().encode('<html>this is a web page</html>')), /not a GLB/);
  assert.match(glbProblem(new Uint8Array(MAX_MODEL_BYTES + 1)), /limit/);
  assert.match(glbProblem(glb(good).subarray(0, 40)), /damaged/);
});

test('a model is kept in the project and gets a word for the score', () => {
  const bytes = glb({ meshes: [{}] });
  const one = addModel(undefined, 'Old Chair.glb', bytes);
  const two = addModel(one, 'old-chair.GLB', bytes);
  assert.deepEqual(two.map((entry) => entry.id), ['old_chair', 'old_chair_2']);
  assert.deepEqual(modelBytes(two[0]), bytes);
  assert.equal(modelWord('कुर्सी.glb', []), 'कुर्सी');
  assert.throws(() => addModel(Array.from({ length: 6 }, () => one[0]), 'x.glb', bytes), /6 models/);
});
