import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWordRules, cleanWordList, mergeRows, writingRuleLines, STARTER_ROWS } from './wordRules.ts';
import { gatePrompt, registerReviewWindow, reviewBatch, forgetApproval, wasChangedByWordRules } from './wordRulesGate.ts';

const row = (find: string, replace = '') => ({ find, replace, group: 'x' });

test('whole words only, any case, and the capital is kept', () => {
  const result = applyWordRules('Gunshot! The shot of a gunshot.', [row('shot', 'view'), row('gunshot', 'loud bang')]);
  assert.equal(result.text, 'Loud bang! The view of a loud bang.');
  assert.equal(applyWordRules('a gunshots', [row('gunshot', 'x')]).matches.length, 0);
});

test('the starter list leaves child-specific wording alone and preserves saved entries', () => {
  const phrases = ['crying child', 'scared child', 'abandoned child', 'injured child', 'desperate child'];
  const text = phrases.join(', ');
  assert.deepEqual(applyWordRules(text, STARTER_ROWS), { text, matches: [] });
  assert.ok(STARTER_ROWS.every(entry => entry.group !== 'Children'));
  const custom = row('crying child', 'tearful child');
  assert.deepEqual(mergeRows([custom], STARTER_ROWS), [custom, ...STARTER_ROWS]);
});

test('the longest phrase wins, Hindi works, and an empty replacement only reports', () => {
  assert.equal(applyWordRules('a crying  child', [row('child', 'kid'), row('crying child', 'hopeful child')]).text, 'a hopeful child');
  assert.equal(applyWordRules('यह खून है', [row('खून', 'लाल रंग'), row('खू', 'x')]).text, 'यह लाल रंग है');
  const warned = applyWordRules('about drugs', [row('drugs')]);
  assert.equal(warned.text, 'about drugs');
  assert.deepEqual(warned.matches, [{ find: 'drugs', replace: '' }]);
});

test('lists are cleaned, merged without doubles and written for the writer', () => {
  assert.equal(cleanWordList({ rows: [{ find: 'a' }, { replace: 'b' }] }).rows.length, 1);
  assert.equal(mergeRows([row('Sexy', 'x')], STARTER_ROWS).filter((entry) => entry.find.toLowerCase() === 'sexy').length, 1);
  assert.deepEqual(writingRuleLines([{ rows: [row('kill', 'confront')], writingRules: 'Danger is suspense.\n' }, undefined]), ['Do not use "kill"; write "confront" or another mild wording instead.', 'Danger is suspense.']);
});

test('the prompt is changed only after an answer, and an unattended job stops', async () => {
  const rows = [row('kill', 'confront')];
  const options = { modelId: 'm', key: 'video:1', label: 'Shot 1', mode: 'send' as const, rows };
  assert.equal(await gatePrompt('kill him', { ...options, mode: 'off' }), 'kill him');
  assert.equal(await gatePrompt('kill him', { ...options, mode: 'write' }), 'kill him');
  await assert.rejects(gatePrompt('kill him', { ...options, unattended: true }), /listed words \("kill"\)/);
  let asked = 0;
  let decision: 'changed' | 'original' | null = 'changed';
  const off = registerReviewWindow((request) => {
    asked += 1;
    if (request.kind !== 'one') return;
    request.answer(decision ? { decision, text: request.entry.changed } : null);
  });
  forgetApproval(options.key);
  assert.equal(await gatePrompt('kill him', options), 'confront him');
  assert.equal(wasChangedByWordRules(options.key), true);
  assert.equal(await gatePrompt('kill them now', options), 'confront them now', 'a retry of the same words is not asked again');
  assert.equal(asked, 1);
  forgetApproval(options.key);
  decision = 'original';
  assert.equal(await gatePrompt('kill him', options), 'kill him');
  forgetApproval(options.key);
  decision = null;
  await assert.rejects(gatePrompt('kill him', options), { name: 'ShotStoppedError' });
  off();
  assert.equal(await reviewBatch([{ key: 'video:2', label: 'Shot 2', prompt: 'kill', modelId: 'm' }]), true, 'with no window nothing is pre-approved');
});

test('the writer is given the chosen lists, and nothing when none is chosen', async () => {
  const { withWritingRules } = await import('./wordRulesStore.ts');
  assert.equal(withWritingRules('Write it.', []), 'Write it.');
  assert.match(withWritingRules('Write it.', ['veo-studio-image']), /Word rules for the picture and video models[\s\S]*Do not use "kill"/);
});
