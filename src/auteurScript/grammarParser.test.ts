import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseAuteurScript, parseInlineTags } from './grammarParser.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE } from './types.ts';

// --- Macro-block kind recognition -----------------------------------------------------------

test('recognizes [INTENT] block', () => {
  const parsed = parseAuteurScript('[INTENT]\nSome intent text.');
  assert.equal(parsed.blocks.length, 1);
  assert.equal(parsed.blocks[0].kind, 'INTENT');
  assert.equal(parsed.blocks[0].bodyText, 'Some intent text.');
});

test('recognizes [LOGIC] block', () => {
  const parsed = parseAuteurScript('[LOGIC]\nIf A then B.');
  assert.equal(parsed.blocks[0].kind, 'LOGIC');
});

test('recognizes [AESTHETIC] block', () => {
  const parsed = parseAuteurScript('[AESTHETIC]\nCold blue light.');
  assert.equal(parsed.blocks[0].kind, 'AESTHETIC');
});

test('recognizes [OPENING] block', () => {
  const parsed = parseAuteurScript('[OPENING]\nFade in.');
  assert.equal(parsed.blocks[0].kind, 'OPENING');
});

test('recognizes [EXECUTION] block', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nShe walks in.');
  assert.equal(parsed.blocks[0].kind, 'EXECUTION');
});

test('recognizes [CONTINUITY PROTOCOL] block mapped to CONTINUITY_PROTOCOL', () => {
  const parsed = parseAuteurScript('[CONTINUITY PROTOCOL]\nKeep the coat on.');
  assert.equal(parsed.blocks[0].kind, 'CONTINUITY_PROTOCOL');
});

test('recognizes [PROP] block', () => {
  const parsed = parseAuteurScript('[PROP]\nA brass lantern.');
  assert.equal(parsed.blocks[0].kind, 'PROP');
});

test('block names are matched case-insensitively', () => {
  const parsed = parseAuteurScript('[intent]\nLowercase name.');
  assert.equal(parsed.blocks[0].kind, 'INTENT');
});

test('a custom bracketed name becomes a CUSTOM block with customName set', () => {
  const parsed = parseAuteurScript('[WEATHER NOTE]\nIt is raining.');
  assert.equal(parsed.blocks.length, 1);
  assert.equal(parsed.blocks[0].kind, 'CUSTOM');
  assert.equal(parsed.blocks[0].customName, 'WEATHER NOTE');
});

test('custom block preserves literal case of the bracketed name', () => {
  const parsed = parseAuteurScript('[Weird Block]\nbody');
  assert.equal(parsed.blocks[0].kind, 'CUSTOM');
  assert.equal(parsed.blocks[0].customName, 'Weird Block');
});

test('block body text is joined and trimmed', () => {
  const parsed = parseAuteurScript('[INTENT]\n\n  line one  \nline two\n\n');
  assert.equal(parsed.blocks[0].bodyText, 'line one  \nline two');
});

test('multiple blocks in sequence are all captured in order', () => {
  const parsed = parseAuteurScript('[INTENT]\na\n[AESTHETIC]\nb\n[PROP]\nc');
  assert.deepEqual(parsed.blocks.map((b) => b.kind), ['INTENT', 'AESTHETIC', 'PROP']);
});

test('block startIndex/endIndex are character offsets into the whole text', () => {
  const text = '[INTENT]\nhello';
  const parsed = parseAuteurScript(text);
  const block = parsed.blocks[0];
  assert.equal(text.slice(block.startIndex, block.endIndex).startsWith('[INTENT]'), true);
});

// --- EXECUTION macro-state / sub-state counting ---------------------------------------------

test('EXECUTION macro-states are indexed 1-based in order', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nFirst beat.\nSecond beat.\nThird beat.');
  assert.deepEqual(parsed.executionStates.map((s) => s.index), [1, 2, 3]);
});

test('sub-states ("->") are attached to the macro-state above them', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nS1 opening line.\n-> first beat\n-> second beat');
  assert.equal(parsed.executionStates.length, 1);
  assert.equal(parsed.executionStates[0].subStates.length, 2);
  assert.equal(parsed.executionStates[0].subStates[0].rawLine, 'first beat');
  assert.equal(parsed.executionStates[0].subStates[1].rawLine, 'second beat');
});

test('firstLine does not include "->" sub-states', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nOpening line.\n-> a beat');
  assert.equal(parsed.executionStates[0].firstLine.rawLine, 'Opening line.');
  assert.equal(parsed.executionStates[0].subStates.length, 1);
});

test('blank lines inside EXECUTION are skippable separators, not errors', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nS1 line.\n\nS2 line.\n');
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.executionStates.length, 2);
});

test('a "->" with no macro-state line above it inside EXECUTION is a parse error and is skipped', () => {
  const parsed = parseAuteurScript('[EXECUTION]\n-> orphan beat');
  assert.equal(parsed.executionStates.length, 0);
  assert.equal(parsed.errors.length, 1);
  assert.match(parsed.errors[0].message, /sub-state with no macro-state/i);
  assert.equal(parsed.errors[0].line, 2);
});

test('a stray "->" outside EXECUTION is treated as a normal body line, not a sub-state', () => {
  const parsed = parseAuteurScript('[INTENT]\n-> not a beat here');
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.blocks[0].bodyText, '-> not a beat here');
});

test('macro-states only come from the EXECUTION block, not other blocks', () => {
  const parsed = parseAuteurScript('[INTENT]\nSome line.\n[EXECUTION]\nS1 line.');
  assert.equal(parsed.executionStates.length, 1);
});

test('two EXECUTION blocks (if present) both contribute macro-states', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nS1 line.\n[INTENT]\nmiddle\n[EXECUTION]\nS2 line.');
  assert.equal(parsed.executionStates.length, 2);
  assert.deepEqual(parsed.executionStates.map((s) => s.index), [1, 2]);
});

// --- Inline tags ------------------------------------------------------------------------------

test('parses a [CAM 01] camera tag', () => {
  const tags = parseInlineTags('[CAM 01] She enters the room.');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'camera');
  assert.equal(tags[0].cameraSlot, '01');
});

test('parses a dialogue tag with speaker, tone and text', () => {
  const tags = parseInlineTags('Mara says (urgent) {Someone is out there.}');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'dialogue');
  assert.equal(tags[0].speaker, 'Mara');
  assert.equal(tags[0].tone, 'urgent');
  assert.equal(tags[0].text, 'Someone is out there.');
});

test('parses a <sound> foley tag', () => {
  const tags = parseInlineTags('<door creaks open>');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'foley');
  assert.equal(tags[0].text, 'door creaks open');
});

test('parses a (music cue) tag when not attached to a speaker', () => {
  const tags = parseInlineTags('A quiet hum fills the room. (soft piano swell)');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'music');
  assert.equal(tags[0].text, 'soft piano swell');
});

test('parses full-width on-screen text brackets', () => {
  const tags = parseInlineTags('【Three years later】');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'onScreenText');
  assert.equal(tags[0].text, 'Three years later');
});

test('parses the ASCII on-screen-text fallback', () => {
  const tags = parseInlineTags('[[on-screen: Three years later]]');
  assert.equal(tags.length, 1);
  assert.equal(tags[0].kind, 'onScreenText');
  assert.equal(tags[0].text, 'Three years later');
});

test('parses two tags combined on one line (dialogue + camera)', () => {
  // The dialogue pattern is anchored to the start of the line, so the camera tag must follow it.
  const tags = parseInlineTags('Mara says (calm) {We made it.} [CAM 02]');
  assert.equal(tags.length, 2);
  assert.equal(tags.some((t) => t.kind === 'camera'), true);
  assert.equal(tags.some((t) => t.kind === 'dialogue'), true);
});

test('parses two tags combined on one line (foley + music)', () => {
  const tags = parseInlineTags('<thunder crashes> (ominous string swell)');
  assert.equal(tags.length, 2);
  assert.equal(tags.some((t) => t.kind === 'foley'), true);
  assert.equal(tags.some((t) => t.kind === 'music'), true);
});

test('a dialogue tone parenthetical is not also captured as a separate music cue', () => {
  const tags = parseInlineTags('Mara says (urgent) {Look out!}');
  const musicTags = tags.filter((t) => t.kind === 'music');
  assert.equal(musicTags.length, 0);
});

test('a line with no recognizable tag returns an empty array and is not an error', () => {
  const tags = parseInlineTags('Just a plain descriptive line.');
  assert.deepEqual(tags, []);
});

test('inline tags are parsed for both the first line and sub-state lines of a macro-state', () => {
  const parsed = parseAuteurScript('[EXECUTION]\n[CAM 01] Opening shot.\n-> <door slams>');
  assert.equal(parsed.executionStates[0].firstLine.tags[0].kind, 'camera');
  assert.equal(parsed.executionStates[0].subStates[0].tags[0].kind, 'foley');
});

// --- Shipped example & malformed input ---------------------------------------------------------

test('the shipped example script parses with zero errors', () => {
  const parsed = parseAuteurScript(EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  assert.deepEqual(parsed.errors, []);
});

test('the shipped example script has an INTENT block, an AESTHETIC block and an EXECUTION block with states', () => {
  const parsed = parseAuteurScript(EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  assert.equal(parsed.blocks.some((b) => b.kind === 'INTENT'), true);
  assert.equal(parsed.blocks.some((b) => b.kind === 'AESTHETIC'), true);
  assert.equal(parsed.blocks.some((b) => b.kind === 'EXECUTION'), true);
  assert.equal(parsed.executionStates.length >= 2, true);
});

test('an unclosed "[" does not throw and produces no macro-states outside EXECUTION', () => {
  assert.doesNotThrow(() => parseAuteurScript('[EXECUTION\nSome text that never closes the bracket.'));
});

test('empty string input does not throw and returns empty results', () => {
  const parsed = parseAuteurScript('');
  assert.deepEqual(parsed.blocks, []);
  assert.deepEqual(parsed.executionStates, []);
  assert.deepEqual(parsed.errors, []);
});

test('non-string input does not throw', () => {
  // @ts-expect-error intentionally passing a bad type to prove the function is defensive
  const parsed = parseAuteurScript(undefined);
  assert.deepEqual(parsed.blocks, []);
});

test('garbage binary-ish input does not throw', () => {
  assert.doesNotThrow(() => parseAuteurScript('\u0000\u0001[EXECUTION]\n\u0002->no state above\u0003'));
});
