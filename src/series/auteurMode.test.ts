// Plan 108, stage 16: Auteur-only mode.
import assert from 'node:assert/strict';
import test from 'node:test';
import { auteurWriteQuestion, convertEpisode, convertSeriesMode, isAuteurMode, writeAuteurEpisode } from './auteurMode.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const NOW = '2026-12-26T10:00:00.000Z';
const AUTEUR = '[INTENT]\nMaren waits at the gate. She says one line.\n\n[EXECUTION]\nS1 [CAM 01] Maren waits at the gate.\n-> Maren says (flat) {Open it.}\n';
const series = () => newSeries('S', { cast: [{ id: 'm', kind: 'character', name: 'Maren', description: 'a woman', looks: [] }], seasons: [newSeason(1, [newEpisode({ id: 'a', title: 'A', script: 'INT. GATE - DAY\nMaren waits.\nMAREN: Open it.' }), newEpisode({ id: 'b', title: 'B' })])] }, NOW);
const answer = (text: string) => async () => JSON.stringify({ blueprint: text });

test('the writer question asks for an Auteur Script, with the grammar and the beats of the episode', () => {
  const { prompt } = auteurWriteQuestion(series(), 'a');
  assert.match(prompt, /Auteur Script grammar/); assert.match(prompt, /not as a screenplay/); assert.doesNotMatch(prompt, /Answer with the field script only/);
  assert.equal(isAuteurMode({ scriptMode: 'auteur' }), true);
});

test('an episode written as Auteur must pass the linter, otherwise the messages come back', async () => {
  const good = await writeAuteurEpisode(series(), 'a', answer(AUTEUR));
  assert.equal(good.ok, true);
  const bad = await writeAuteurEpisode(series(), 'a', answer('Maren waits at the gate [open'));
  assert.equal(bad.ok, false);
});

test('to Auteur keeps the plain text; back to plain brings it back exactly', async () => {
  const to = await convertEpisode(series(), 'a', 'auteur', answer(AUTEUR), NOW);
  assert.ok(to.ok);
  const episode = to.ok ? to.series.seasons[0].episodes[0] : null;
  assert.match(episode!.script, /\[EXECUTION\]/); assert.equal(episode!.plainBackup?.text.startsWith('INT. GATE'), true);
  const back = await convertEpisode(to.ok ? to.series : series(), 'a', 'plain', answer(''), NOW);
  assert.ok(back.ok);
  assert.equal(back.ok && back.series.seasons[0].episodes[0].script, 'INT. GATE - DAY\nMaren waits.\nMAREN: Open it.');
  assert.equal(back.ok && back.series.seasons[0].episodes[0].plainBackup, undefined);
  const lost = await convertEpisode(series(), 'a', 'plain', answer(''), NOW);
  assert.equal(lost.ok, false);
});

test('a whole series changes mode all or nothing; between the plain modes only the mode changes', async () => {
  const plain = await convertSeriesMode(series(), 'plain', answer(''), NOW);
  assert.ok(plain.ok && plain.series.scriptMode === 'plain' && plain.converted === 0);
  const progress: string[] = [];
  const ok = await convertSeriesMode(series(), 'auteur', answer(AUTEUR), NOW, (done, total) => progress.push(`${done}/${total}`));
  assert.ok(ok.ok && ok.series.scriptMode === 'auteur' && ok.converted === 1);
  assert.deepEqual(progress, ['0/1', '1/1']);
  const fail = await convertSeriesMode(series(), 'auteur', answer('broken [line'), NOW);
  assert.equal(fail.ok, false);
  assert.equal(series().scriptMode, 'plain-blueprint');
  assert.ok((await convertSeriesMode(series(), 'plain-blueprint', answer(''), NOW)).ok);
});
