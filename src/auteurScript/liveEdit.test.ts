import test from 'node:test';
import assert from 'node:assert/strict';
import { addBeat, addBlock, deleteStep, joinLines, mergeWithPrevious, moveBeat, moveStep, setBlockBody, setStepText, splitLines, splitStep } from './liveEdit.ts';
import { parseAuteurScript, parseInlineTags } from './grammarParser.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE } from './types.ts';

const HINDI = [
  'A note before the first section. (keep me)',
  '[INTENT]',
  '  मीरा को समुद्र किनारे एक बोतल मिलती है।  ',
  '',
  '[NOTES]',
  'टिप्पणी: बारिश असली होनी चाहिए।',
  'Second note line',
  '',
  '',
  '[EXECUTION]',
  '-> a step with no beat above it',
  'S1 [CAM 01] मीरा सीढ़ियाँ चढ़ती है। <तेज़ हवा>',
  '  -> वह रुकती है। (धीमा संगीत)',
  '->',
  '',
  'S2 मीरा says (घबराई हुई) {वहाँ कोई है!}   ',
  '-> She turns. [[on-screen: तीन साल बाद]]',
  '',
  '',
  'S3 The beam finds the bottle.',
].join('\n');

const samples: [string, string][] = [
  ['the shipped example', EMPTY_AUTEUR_SCRIPT_STATE.scriptText],
  ['Hindi and notes', HINDI],
  ['Hindi and notes, Windows line ends', HINDI.replace(/\n/g, '\r\n')],
];

/** What Live shows, read back from the text Source shows. */
const shown = (text: string) => {
  const parsed = parseAuteurScript(text);
  return {
    beats: parsed.executionStates.map((s) => [s.firstLine.rawLine, ...s.subStates.map((x) => x.rawLine)]),
    blocks: parsed.blocks.filter((b) => b.kind !== 'EXECUTION').map((b) => [b.customName ?? b.kind, b.bodyText]),
  };
};
const lineOf = (text: string, beat: number, step = 0) => {
  const state = parseAuteurScript(text).executionStates[beat - 1];
  return step ? state.subStates[step - 1].lineNumber : state.firstLine.lineNumber;
};
const sameLinesExcept = (before: string, after: string, changed: number[]) => {
  const a = splitLines(before); const b = splitLines(after);
  assert.equal(a.length, b.length);
  a.forEach((line, i) => { if (!changed.includes(i + 1)) assert.deepEqual(b[i], line, `line ${i + 1}`); });
};

for (const [name, text] of samples) {
  test(`${name}: splitting into lines and joining gives the same text`, () => assert.equal(joinLines(splitLines(text)), text));

  test(`${name}: writing the shown words back changes nothing`, () => {
    const parsed = parseAuteurScript(text);
    for (const state of parsed.executionStates) for (const entry of [state.firstLine, ...state.subStates]) {
      assert.equal(setStepText(text, entry.lineNumber, entry.rawLine).text, text, `line ${entry.lineNumber}`);
    }
    parsed.blocks.forEach((block, i) => { if (block.kind !== 'EXECUTION' && !/^\s/.test(splitLines(text)[2].text)) assert.equal(setBlockBody(text, i, block.bodyText).text, text); });
  });

  test(`${name}: an edit of a beat changes one line, and Live shows exactly the new words`, () => {
    const line = lineOf(text, 2);
    const out = setStepText(text, line, 'S2 राम says (शांत) {चलो घर चलें।} <दरवाज़ा>');
    assert.equal(out.error, undefined);
    sameLinesExcept(text, out.text, [line]);
    const want = shown(text);
    want.beats[1][0] = 'S2 राम says (शांत) {चलो घर चलें।} <दरवाज़ा>';
    assert.deepEqual(shown(out.text), want);
    assert.equal(setStepText(out.text, line, shown(text).beats[1][0]).text, text, 'the old words bring the old text back');
  });

  test(`${name}: cut and join are each other's opposite`, () => {
    const line = lineOf(text, 1);
    const words = shown(text).beats[0][0];
    const at = words.indexOf(' ', words.indexOf(']') + 3);
    const cut = splitStep(text, line, at, 'step');
    assert.equal(cut.error, undefined);
    assert.deepEqual(shown(cut.text).beats[0].slice(0, 2), [words.slice(0, at).trim(), words.slice(at).trim()]);
    assert.equal(mergeWithPrevious(cut.text, cut.focusLine!).text, text);
    const beat = splitStep(text, line, at, 'beat');
    assert.equal(shown(beat.text).beats.length, 4);
    assert.deepEqual(shown(beat.text).beats.map((b) => b[0].split(' ')[0]), ['S1', 'S2', 'S3', 'S4']);
    assert.equal(mergeWithPrevious(beat.text, beat.focusLine!).text, text);
  });

  test(`${name}: moving a beat there and back gives the same text; its steps move with it`, () => {
    const out = moveBeat(text, 3, 1);
    const names = shown(text).beats.map((b) => b[0].replace(/^S\d /, ''));
    assert.deepEqual(shown(out.text).beats.map((b) => b[0].replace(/^S\d /, '')), [names[2], names[0], names[1]]);
    assert.deepEqual(shown(out.text).beats.map((b) => b.length), [2, 0, 1].map((i) => shown(text).beats[i].length));
    assert.deepEqual(shown(out.text).beats.map((b) => b[0].slice(0, 2)), ['S1', 'S2', 'S3']);
    assert.deepEqual(shown(out.text).blocks, shown(text).blocks);
    assert.equal(moveBeat(out.text, 1, 3).text, text);
  });

  test(`${name}: moving a step to another beat and back gives the same text`, () => {
    const steps = shown(text).beats.map((b) => b.length - 1);
    const out = moveStep(text, lineOf(text, 1, 1), 2, 1);
    assert.deepEqual(shown(out.text).beats.map((b) => b.length - 1), [steps[0] - 1, steps[1] + 1, steps[2]]);
    assert.equal(moveStep(out.text, out.focusLine!, 1, 1).text, text);
    const end = moveStep(text, lineOf(text, 1, 1), 3, 99);
    assert.equal(shown(end.text).beats[2].length, steps[2] + 2);
    assert.equal(moveStep(end.text, end.focusLine!, 1, 1).text, text);
  });

  test(`${name}: a new beat can be added and deleted again`, () => {
    for (const after of [0, 1, 3]) {
      const out = addBeat(text, after, 'नया दृश्य');
      assert.equal(shown(out.text).beats[after][0], `S${after + 1} नया दृश्य`);
      assert.equal(lineOf(out.text, after + 1), out.focusLine);
      const back = deleteStep(out.text, out.focusLine!).text;
      assert.deepEqual(shown(back), shown(text));
    }
  });

  test(`${name}: a section keeps the blank lines around it`, () => {
    const block = parseAuteurScript(text).blocks.findIndex((b) => b.kind !== 'EXECUTION' && b.kind !== 'INTENT');
    const old = parseAuteurScript(text).blocks[block].bodyText;
    const out = setBlockBody(text, block, 'पहली पंक्ति\n\nLast line');
    assert.equal(shown(out.text).blocks[block][1], 'पहली पंक्ति\n\nLast line');
    assert.deepEqual(shown(out.text).beats, shown(text).beats);
    assert.equal(setBlockBody(out.text, block, old).text, text);
    if (text.includes('\r\n')) assert.ok(!/(?<!\r)\n/.test(out.text), 'only Windows line ends');
  });
}

test('edits that would change the shape of the script are refused and leave the text alone', () => {
  const text = EMPTY_AUTEUR_SCRIPT_STATE.scriptText;
  const cases = [
    setStepText(text, lineOf(text, 1), '[LOGIC]'), setStepText(text, lineOf(text, 1), '-> no'), setStepText(text, lineOf(text, 1), '  '),
    setStepText(text, 999, 'x'), setBlockBody(text, 0, 'a\n[LOGIC]\nb'), splitStep(text, lineOf(text, 2), 20, 'step'),
    splitStep(text, lineOf(text, 1), 2, 'step'), mergeWithPrevious(text, lineOf(text, 1)), addBlock(text, 'Intent'), addBlock(text, 'नोट'), addBeat(text, 1, '[PROP]'),
  ];
  cases.forEach((out, i) => { assert.ok(out.error, `case ${i}`); assert.equal(out.text, text); });
});

test('pasted lines become one line, so a step never breaks into other parts', () => {
  const text = EMPTY_AUTEUR_SCRIPT_STATE.scriptText;
  const out = setStepText(text, lineOf(text, 1, 1), 'one\r\n[LOGIC]\ntwo');
  assert.equal(shown(out.text).beats[0][1], 'one [LOGIC] two');
  assert.equal(shown(out.text).blocks.length, shown(text).blocks.length);
});

test("a writer's own numbers are left alone", () => {
  const text = '[EXECUTION]\nS10 One\nS20 Two\nThree';
  assert.equal(moveBeat(text, 2, 1).text, '[EXECUTION]\nS20 Two\nS10 One\nThree');
});

test('an empty script and a script without EXECUTION can be started in Live', () => {
  assert.equal(addBeat('', 0, 'Rain').text, '[EXECUTION]\nS1 Rain\n');
  assert.equal(addBeat('[INTENT]\nx', 0, 'Rain').text, '[INTENT]\nx\n\n[EXECUTION]\nS1 Rain\n');
  assert.equal(addBeat('[EXECUTION]', 0, 'Rain').text, '[EXECUTION]\nS1 Rain');
  assert.equal(addBlock('', 'intent').text, '[INTENT]\n');
  const added = addBlock(EMPTY_AUTEUR_SCRIPT_STATE.scriptText, 'logic').text;
  const at = parseAuteurScript(added).blocks.findIndex((b) => b.kind === 'LOGIC');
  assert.equal(shown(setBlockBody(added, at, 'Because.').text).blocks[at][1], 'Because.');
});

test('a Hindi speaker is a speaker, with or without the beat number and a camera', () => {
  for (const line of ['मीरा says (डरी हुई) {चलो}', 'S2 मीरा says (डरी हुई) {चलो}', 'S2 [CAM 03] मीरा says (डरी हुई) {चलो}']) {
    const tag = parseInlineTags(line).find((t) => t.kind === 'dialogue');
    assert.deepEqual([tag?.speaker, tag?.tone, tag?.text], ['मीरा', 'डरी हुई', 'चलो']);
    assert.ok(!parseInlineTags(line).some((t) => t.kind === 'music'));
  }
  assert.equal(parseInlineTags('S2 Mara says (urgent) {Go}')[0].speaker, 'Mara');
});
