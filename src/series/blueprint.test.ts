// Plan 108, stage 7: the Blueprint (Auteur Script) of an episode, its stale mark, the continuity block and changes carried back to the plain script.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeProposal } from '../auteurScript/changeCards.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { lintAuteurScript } from '../auteurScript/linter.ts';
import {
  applyToPlain, askApplied, auditDeadSpeaker, auditWithStory, blueprintStale, buildApplyCardQuestion, buildBlueprintQuestion, continuityProtocolBlock, makeBlueprint, readApplied, readBlueprint, saveBlueprint, scriptHash, withContinuityBlock,
} from './blueprint.ts';
import { newEpisode, newMember, newSeason, newSeries } from './series.ts';
import type { Series } from './types.ts';

const NOW = '2026-12-26T00:00:00.000Z';
const SCRIPT = 'INT. SHOP - DAY\nMEERA: I will never sell this shop.\nShe wraps a bandage on her left wrist.\n';
const GOOD = '[INTENT]\nMeera refuses to sell. Meera speaks.\n\n[EXECUTION]\nS1 [CAM 01] Close on Meera.\nMeera says (firm) {I will never sell this shop.}\n';

const meera = { ...newMember('character', 'Meera'), id: 'meera', looks: [{ id: 'day', name: 'Everyday', clothes: 'red saree', hair: 'long braid' }, { id: 'hurt', name: 'Injured', clothes: 'torn red saree', hair: 'long braid' }] };
const build = (episodes: Array<Partial<ReturnType<typeof newEpisode>>>): Series => newSeries('S', { cast: [meera], seasons: [newSeason(1, episodes.map((over, index) => newEpisode({ id: `e${index + 1}`, ...over })))] }, NOW);

test('scriptHash ignores line ends, a BOM and trailing blanks, and sees every other change', () => {
  assert.equal(scriptHash('a\r\nb\r\n'), scriptHash('a\nb'));
  assert.equal(scriptHash('\uFEFFa\nb\n\n'), scriptHash('a\nb'));
  assert.equal(scriptHash('a\r\nb'), scriptHash('a\rb'));
  assert.notEqual(scriptHash('a\nb'), scriptHash('a\n b'));
  assert.notEqual(scriptHash('a'), scriptHash('A'));
  assert.equal(scriptHash(''), scriptHash('  \n'));
});

test('blueprintStale: no blueprint is not stale; a changed script is; a re-saved line end is not', () => {
  const s = saveBlueprint(build([{ script: SCRIPT }]), 'e1', GOOD, NOW);
  const episode = s.seasons[0].episodes[0];
  assert.equal(episode.blueprint!.fromHash, scriptHash(SCRIPT));
  assert.equal(blueprintStale(episode), false);
  assert.equal(blueprintStale({ ...episode, script: SCRIPT.replace(/\n/g, '\r\n') }), false);
  assert.equal(blueprintStale({ ...episode, script: `${SCRIPT}More.` }), true);
  assert.equal(blueprintStale({ script: 'x', blueprint: undefined }), false);
});

test('continuityProtocolBlock: the locks of the episode with carried looks, and the story so far; it is a block the Auteur parser reads', () => {
  const s = build([
    { looks: [{ castId: 'meera', lookId: 'hurt' }], after: { at: NOW, by: 'owner', checked: true, endLooks: [], facts: [{ id: 'f', subject: { castId: 'meera', label: 'Meera' }, kind: 'injury', text: 'bandage on the left wrist' }] } },
    { script: SCRIPT },
  ]);
  const block = continuityProtocolBlock(s, 'e2');
  assert.match(block, /^\[CONTINUITY PROTOCOL\]\nLOCK Meera \(Injured\): torn red saree; long braid/);
  assert.match(block, /STORY SO FAR\n- Meera \(injury\): bandage on the left wrist \[episode 1\]/);
  const parsed = parseAuteurScript(block);
  assert.equal(parsed.blocks[0].kind, 'CONTINUITY_PROTOCOL');
  assert.equal(continuityProtocolBlock({ ...build([{}]), cast: [] }, 'e1'), '', 'nothing to say: no block');
  assert.equal(continuityProtocolBlock(s, 'nope'), '');
});

test('withContinuityBlock puts one block in front of [EXECUTION] and replaces an older one', () => {
  const once = withContinuityBlock(GOOD, '[CONTINUITY PROTOCOL]\nLOCK Meera (A): red');
  assert.ok(once.indexOf('[CONTINUITY PROTOCOL]') < once.indexOf('[EXECUTION]'));
  const twice = withContinuityBlock(once, '[CONTINUITY PROTOCOL]\nLOCK Meera (B): blue');
  assert.equal(twice.match(/\[CONTINUITY PROTOCOL\]/g)!.length, 1);
  assert.ok(twice.includes('(B): blue') && !twice.includes('(A): red'));
  assert.ok(twice.includes('[EXECUTION]\nS1'));
  assert.equal(withContinuityBlock(once, ''), withContinuityBlock(GOOD, ''));
  assert.equal(withContinuityBlock('[INTENT]\nx', '[CONTINUITY PROTOCOL]\ny').split('\n').pop(), '');
});

test('buildBlueprintQuestion: the screenplay without its part markers, the cast and the parts in order', () => {
  const s = build([{ script: `=== PART: Shop ===\n${SCRIPT}=== PART: Palace ===\nINT. PALACE - NIGHT\nThe king waits.` }]);
  const { prompt, schema } = buildBlueprintQuestion(s, 'e1');
  assert.ok(!prompt.includes('=== PART'));
  assert.match(prompt, /these parts, in order: Shop, Palace/);
  assert.match(prompt, /Cast: Meera\./);
  assert.match(prompt, /I will never sell this shop/);
  assert.ok(schema);
  assert.throws(() => buildBlueprintQuestion(build([{ script: ' ' }]), 'e1'), /script/);
  assert.throws(() => buildBlueprintQuestion(s, 'zz'), /not in the series/);
});

test('readBlueprint accepts a script that passes the linter, from JSON, a code block or plain text', () => {
  for (const answer of [JSON.stringify({ blueprint: GOOD }), `Here it is:\n\`\`\`\n${GOOD}\`\`\``, GOOD, GOOD.replace(/\n/g, '\r\n')]) {
    const result = readBlueprint(answer);
    assert.equal(result.ok, true, result.messages.join(';'));
    assert.equal(result.text, GOOD.trim());
    assert.deepEqual(result.errors, []);
  }
  const parsed = parseAuteurScript(readBlueprint(GOOD).text);
  assert.deepEqual(lintAuteurScript(parsed, GOOD).filter((issue) => issue.severity === 'error'), []);
});

test('readBlueprint returns the lint messages when the script does not pass; it also drops a model-written continuity block and part lines', () => {
  const noExecution = readBlueprint('[INTENT]\nMeera.');
  assert.equal(noExecution.ok, false);
  assert.deepEqual(noExecution.messages, ['Line 1: An [EXECUTION] block is required but is missing from this script.']);
  assert.equal(readBlueprint('').ok, false);
  assert.match(readBlueprint('   ').messages[0], /no Blueprint/);
  const cleaned = readBlueprint(`[CONTINUITY PROTOCOL]\nmade up\n\n${GOOD}[[part: Shop]]\n`);
  assert.equal(cleaned.ok, true);
  assert.ok(!cleaned.text.includes('made up') && !cleaned.text.includes('[[part'));
  // a warning is not an error
  const warn = readBlueprint('[INTENT]\nOnly this.\n[EXECUTION]\nS1 Rani says (sad) {Hello}\n');
  assert.equal(warn.ok, true);
  assert.equal(warn.warnings.some((issue) => issue.ruleId === 'dialogue-without-speaker-consistency'), true);
});

test('makeBlueprint asks once with the built question', async () => {
  const s = build([{ script: SCRIPT }]);
  let asked = 0;
  const result = await makeBlueprint(s, 'e1', async (prompt) => { asked += 1; assert.match(prompt, /SCREENPLAY/); return JSON.stringify({ blueprint: GOOD }); });
  assert.equal(asked, 1);
  assert.equal(result.ok, true);
});

test('applyToPlain: exact once; clear errors for missing, repeated and empty; line ends of the script are kept', () => {
  const done = applyToPlain(SCRIPT, 'MEERA: I will never sell this shop.', 'MEERA: Never.');
  assert.deepEqual(done, { ok: true, script: 'INT. SHOP - DAY\nMEERA: Never.\nShe wraps a bandage on her left wrist.\n' });
  const crlf = applyToPlain('A\r\nB\r\nC', 'A\nB', 'X\nY\nZ');
  assert.deepEqual(crlf, { ok: true, script: 'X\r\nY\r\nZ\r\nC' });
  const missing = applyToPlain(SCRIPT, 'MEERA: I will sell it.', 'x');
  assert.equal(missing.ok, false);
  assert.match((missing as { error: string }).error, /not in the screenplay/);
  assert.match((applyToPlain('a b a', 'a', 'c') as { error: string }).error, /more than once/);
  assert.match((applyToPlain(SCRIPT, '  ', 'c') as { error: string }).error, /does not say/);
  assert.deepEqual(applyToPlain('abc', 'b', ''), { ok: true, script: 'ac' });
});

test('an accepted change card becomes a question and then one exact change of the plain script', async () => {
  const proposal = makeProposal(GOOD, GOOD.replace('{I will never sell this shop.}', '{Never.}'), 'AI', 'Shorter');
  const card = proposal.cards[0];
  const { prompt } = buildApplyCardQuestion(SCRIPT, card);
  assert.match(prompt, /Lines removed from the shot plan:\n- Meera says \(firm\) \{I will never sell this shop\.\}/);
  assert.match(prompt, /Lines added to the shot plan:\n- Meera says \(firm\) \{Never\.\}/);
  const answer = JSON.stringify({ before: 'MEERA: I will never sell this shop.', after: 'MEERA: Never.' });
  const applied = readApplied(SCRIPT, answer);
  assert.deepEqual(applied, { ok: true, before: 'MEERA: I will never sell this shop.', after: 'MEERA: Never.' });
  const changed = applyToPlain(SCRIPT, (applied as { before: string }).before, (applied as { after: string }).after);
  assert.equal(changed.ok, true);
  // the text model changed the quotes or the case: the real text is found
  const loose = readApplied(SCRIPT, JSON.stringify({ before: 'meera: i will never sell this   shop.', after: 'x', note: 'camera only' }));
  assert.deepEqual(loose, { ok: true, before: 'MEERA: I will never sell this shop.', after: 'x', note: 'camera only' });
  assert.equal(readApplied(SCRIPT, JSON.stringify({ before: 'A line nobody wrote at all', after: 'x' })).ok, false);
  assert.match((readApplied(SCRIPT, JSON.stringify({ before: '', after: 'x' })) as { error: string }).error, /did not say/);
  assert.match((readApplied(SCRIPT, 'no json here') as { error: string }).error, /did not answer/);
  assert.equal((await askApplied(SCRIPT, card, async () => answer)).ok, true);
});

test('auditDeadSpeaker: a speaker who is gone in the story so far gets a warning in the shape of the Auteur audit; a flashback part makes it information', () => {
  const dead = { at: NOW, by: 'owner' as const, checked: true, endLooks: [], facts: [{ id: 'd', subject: { castId: 'meera', label: 'Meera' }, kind: 'status' as const, text: 'died in the fire', ends: true }] };
  const s = build([{ after: dead }, { script: SCRIPT }]);
  const notes = auditDeadSpeaker(s, 'e2', GOOD);
  assert.equal(notes.length, 1);
  assert.deepEqual([notes[0].lensNumber, notes[0].lensName, notes[0].severity, notes[0].line], [4, 'Acoustics & Voice', 'warn', 6]);
  assert.match(notes[0].message, /Meera is gone for good.*died in the fire/);
  const flash = build([{ after: dead }, { script: SCRIPT, parts: [{ id: 'm', title: 'Memory', kind: 'chapter', flashback: true }] }]);
  assert.equal(auditDeadSpeaker(flash, 'e2', GOOD)[0].severity, 'info');
  assert.deepEqual(auditDeadSpeaker(build([{}, { script: SCRIPT }]), 'e2', GOOD), []);
  assert.deepEqual(auditDeadSpeaker(s, 'e1', GOOD), [], 'the first episode has no story before it');
  assert.deepEqual(auditDeadSpeaker(s, 'e2', '[EXECUTION]\nS1 Raja says (calm) {Hello}'), []);
  assert.ok(auditWithStory(s, 'e2', GOOD).some((note) => note.lensNumber === 4 && note.severity === 'warn'));
});
