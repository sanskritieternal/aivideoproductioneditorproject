import test from 'node:test';
import assert from 'node:assert/strict';
import { exportAuteurScript } from './exportRecipes.ts';
import type { AuteurParsedScript, InlineTag, MacroState, SubState } from './types.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE } from './types.ts';

// ---- fixtures: hand-built parsed scripts (grammarParser.ts is a teammate's module; this file
// never imports it, only the AuteurParsedScript shape, built here by hand) -----------------------

const sub = (rawLine: string, lineNumber: number, tags: InlineTag[] = []): SubState => ({ rawLine, lineNumber, tags });

const state = (index: number, firstLine: SubState, subStates: SubState[] = []): MacroState => ({
  index, firstLine, subStates, startIndex: 0, endIndex: 0,
});

// Matches EMPTY_AUTEUR_SCRIPT_STATE.scriptText in types.ts (the shipped example): an [EXECUTION]
// block with three macro-states, a [CAM 01] camera tag used twice, one dialogue line, one foley
// cue and one music cue.
const shippedParsed: AuteurParsedScript = {
  blocks: [],
  executionStates: [
    state(1,
      sub('S1 [CAM 01] Mara climbs the lighthouse stairs, lantern swaying. <wind howling>', 8, [
        { kind: 'camera', raw: '[CAM 01]', cameraSlot: '01' },
        { kind: 'foley', raw: '<wind howling>' },
      ]),
      [sub('-> She pauses at a landing, listening to the storm.', 9)]),
    state(2,
      sub("S2 Mara says (urgent) {Someone's out there, I know it.}", 11, [
        { kind: 'dialogue', raw: "Mara says (urgent) {Someone's out there, I know it.}", speaker: 'Mara', tone: 'urgent', text: "Someone's out there, I know it." },
      ]),
      [sub('-> She presses her hand against the cold glass.', 12)]),
    state(3,
      sub('S3 [CAM 01] The beam sweeps the water and catches a floating bottle. (distant foghorn)', 14, [
        { kind: 'camera', raw: '[CAM 01]', cameraSlot: '01' },
        { kind: 'music', raw: '(distant foghorn)' },
      ]),
      [sub("-> Mara's eyes widen as she spots it.", 15)]),
  ],
  errors: [],
};

// A small hand-built script with a different mix: a tagless beat, a camera + dialogue beat, and
// an on-screen-text beat.
const smallParsed: AuteurParsedScript = {
  blocks: [],
  executionStates: [
    state(1, sub('S1 A quiet street at dawn.', 2)),
    state(2,
      sub('S2 [CAM 02] Woman says (soft) {We should go now.}', 4, [
        { kind: 'camera', raw: '[CAM 02]', cameraSlot: '02' },
        { kind: 'dialogue', raw: 'Woman says (soft) {We should go now.}', speaker: 'Woman', tone: 'soft', text: 'We should go now.' },
      ]),
      [sub('-> She looks back once.', 5)]),
    state(3, sub('S3 [[on-screen: THREE YEARS LATER]]', 7, [
      { kind: 'onScreenText', raw: '[[on-screen: THREE YEARS LATER]]', text: 'THREE YEARS LATER' },
    ])),
  ],
  errors: [],
};

const emptyParsed: AuteurParsedScript = { blocks: [], executionStates: [], errors: [{ line: 1, message: 'No [EXECUTION] block found.' }] };

// ---- split-by-type ------------------------------------------------------------------------------------------------------------

test('split-by-type: the shipped example groups tags by kind with their macro-state', () => {
  const result = exportAuteurScript(shippedParsed, EMPTY_AUTEUR_SCRIPT_STATE.scriptText, 'split-by-type');
  assert.equal(result, [
    'CAMERA CUES',
    'S1: [CAM 01]',
    'S3: [CAM 01]',
    '',
    'DIALOGUE',
    "S2: Someone's out there, I know it.",
    '',
    'FOLEY',
    'S1: <wind howling>',
    '',
    'MUSIC',
    'S3: (distant foghorn)',
  ].join('\n'));
});

test('split-by-type: a hand-built script with a different tag mix (camera, dialogue, on-screen text)', () => {
  const result = exportAuteurScript(smallParsed, '', 'split-by-type');
  assert.equal(result, [
    'CAMERA CUES',
    'S2: [CAM 02]',
    '',
    'DIALOGUE',
    'S2: We should go now.',
    '',
    'ON-SCREEN TEXT',
    'S3: THREE YEARS LATER',
  ].join('\n'));
});

test('split-by-type: an empty/parse-error-only script gives the placeholder string', () => {
  assert.equal(exportAuteurScript(emptyParsed, '', 'split-by-type'), 'Nothing to export.');
});

test('split-by-type: sections always appear in a fixed order (camera, dialogue, foley, music, on-screen)', () => {
  const result = exportAuteurScript(shippedParsed, '', 'split-by-type');
  const order = ['CAMERA CUES', 'DIALOGUE', 'FOLEY', 'MUSIC', 'ON-SCREEN TEXT'].filter((label) => result.includes(label));
  assert.deepEqual(order, ['CAMERA CUES', 'DIALOGUE', 'FOLEY', 'MUSIC']);
  assert.equal(result.indexOf('CAMERA CUES') < result.indexOf('DIALOGUE'), true);
  assert.equal(result.indexOf('DIALOGUE') < result.indexOf('FOLEY'), true);
  assert.equal(result.indexOf('FOLEY') < result.indexOf('MUSIC'), true);
});

// ---- shot-list -----------------------------------------------------------------------------------------------------------------

test('shot-list: the shipped example lists camera slots and a stripped first-line summary per shot', () => {
  const result = exportAuteurScript(shippedParsed, '', 'shot-list');
  assert.equal(result, [
    'S1: 01 — Mara climbs the lighthouse stairs, lantern swaying.',
    "S2: — — Someone's out there, I know it.",
    'S3: 01 — The beam sweeps the water and catches a floating bottle.',
  ].join('\n'));
});

test('shot-list: a hand-built script, including a shot with no camera tag at all', () => {
  const result = exportAuteurScript(smallParsed, '', 'shot-list');
  assert.equal(result, [
    'S1: — — A quiet street at dawn.',
    'S2: 02 — We should go now.',
    'S3: — — THREE YEARS LATER',
  ].join('\n'));
});

test('shot-list: an empty/parse-error-only script gives the placeholder string', () => {
  assert.equal(exportAuteurScript(emptyParsed, '', 'shot-list'), 'Nothing to export.');
});

test('shot-list: a long first line is truncated to about 80 characters with an ellipsis', () => {
  const longText = 'A very long establishing description of the harbour at dawn that goes on and on well past eighty characters total.';
  const parsed: AuteurParsedScript = { blocks: [], executionStates: [state(1, sub(`S1 ${longText}`, 2))], errors: [] };
  const result = exportAuteurScript(parsed, '', 'shot-list');
  assert.match(result, /^S1: — — .{1,80}…$/);
  assert.ok(result.length < longText.length + 10);
});

test('shot-list: repeated use of the same camera slot in one shot is listed only once', () => {
  const parsed: AuteurParsedScript = {
    blocks: [],
    executionStates: [state(1, sub('S1 [CAM 01] She turns. [CAM 01] again.', 2, [
      { kind: 'camera', raw: '[CAM 01]', cameraSlot: '01' },
      { kind: 'camera', raw: '[CAM 01]', cameraSlot: '01' },
    ]))],
    errors: [],
  };
  const result = exportAuteurScript(parsed, '', 'shot-list');
  assert.equal(result, 'S1: 01 — She turns. again.');
});

// ---- chronological ---------------------------------------------------------------------------------------------------------------

test('chronological: the shipped example reads through first line then sub-states, blank line between states', () => {
  const result = exportAuteurScript(shippedParsed, '', 'chronological');
  assert.equal(result, [
    'S1 [CAM 01] Mara climbs the lighthouse stairs, lantern swaying. <wind howling>',
    '-> She pauses at a landing, listening to the storm.',
    '',
    "S2 Mara says (urgent) {Someone's out there, I know it.}",
    '-> She presses her hand against the cold glass.',
    '',
    'S3 [CAM 01] The beam sweeps the water and catches a floating bottle. (distant foghorn)',
    "-> Mara's eyes widen as she spots it.",
  ].join('\n'));
});

test('chronological: a hand-built script, including a state with no sub-states', () => {
  const result = exportAuteurScript(smallParsed, '', 'chronological');
  assert.equal(result, [
    'S1 A quiet street at dawn.',
    '',
    'S2 [CAM 02] Woman says (soft) {We should go now.}',
    '-> She looks back once.',
    '',
    'S3 [[on-screen: THREE YEARS LATER]]',
  ].join('\n'));
});

test('chronological: an empty/parse-error-only script gives the placeholder string', () => {
  assert.equal(exportAuteurScript(emptyParsed, '', 'chronological'), 'Nothing to export.');
});

test('chronological: blank lines appear only between states, never within one', () => {
  const result = exportAuteurScript(shippedParsed, '', 'chronological');
  assert.equal(result.includes('\n\n\n'), false);
});

// ---- never throws ---------------------------------------------------------------------------------------------------------------

test('exportAuteurScript never throws on a malformed/missing parsed script', () => {
  assert.doesNotThrow(() => {
    assert.equal(exportAuteurScript(null as unknown as AuteurParsedScript, '', 'shot-list'), 'Nothing to export.');
    assert.equal(exportAuteurScript({} as unknown as AuteurParsedScript, '', 'chronological'), 'Nothing to export.');
    assert.equal(exportAuteurScript(undefined as unknown as AuteurParsedScript, '', 'split-by-type'), 'Nothing to export.');
  });
});
