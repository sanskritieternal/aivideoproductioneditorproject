// Plan 108: helpers of the After the episode step.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { MatchReport } from '../cueTimeline/types.ts';
import { addFacts, chapterRules, confirmAfter, editFact, mergeStarts, newProposals, nextEpisodeId, parseClock, proofSummary, removeFact, reportCues, saveEndLooks } from './afterHelpers.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import type { StateFact } from './types.ts';

const fact = (id: string, text: string, over: Partial<StateFact> = {}): StateFact => ({ id, subject: { label: 'Meera' }, kind: 'injury', text, verified: 'unchecked', ...over });
const NOW = '2026-12-26T00:00:00.000Z';

test('addFacts saves new facts, skips duplicates, and takes a confirm back', () => {
  const first = addFacts(undefined, [fact('a', 'Hurt arm')], NOW);
  assert.equal(first.facts.length, 1);
  const done = confirmAfter(first, NOW);
  assert.equal(done.checked, true);
  assert.equal(addFacts(done, [fact('b', ' hurt  ARM ')], NOW).checked, true, 'a duplicate changes nothing');
  const more = addFacts(done, [fact('c', 'Lost the key', { kind: 'object' })], NOW);
  assert.equal(more.checked, false);
  assert.equal(more.facts.length, 2);
});

test('addFacts drops the "no matching line" flag of a model fact', () => {
  const saved = addFacts(undefined, [{ ...fact('a', 'x'), quoteMissing: true } as StateFact], NOW);
  assert.equal('quoteMissing' in saved.facts[0], false);
});

test('newProposals removes saved and repeated facts', () => {
  assert.equal(newProposals([fact('a', 'Hurt')], [fact('b', 'hurt'), fact('c', 'New'), fact('d', 'New')]).length, 1);
});

test('editFact, removeFact and saveEndLooks make the owner the author and clear the confirm', () => {
  const after = confirmAfter(addFacts(undefined, [fact('a', 'Hurt')], NOW), NOW);
  const edited = editFact(after, 'a', { text: 'Badly hurt', label: 'Meera K' }, NOW);
  assert.equal(edited.facts[0].text, 'Badly hurt');
  assert.equal(edited.facts[0].subject.label, 'Meera K');
  assert.equal(edited.checked, false);
  assert.equal(removeFact(edited, 'a', NOW).facts.length, 0);
  assert.deepEqual(saveEndLooks(after, [{ castId: 'c', lookId: 'l' }], NOW).endLooks, [{ castId: 'c', lookId: 'l' }]);
});

test('nextEpisodeId crosses seasons and is null at the end', () => {
  const s = newSeries('S');
  const a = newEpisode('A'); const b = newEpisode('B'); const c = newEpisode('C');
  s.seasons = [{ ...newSeason('1'), episodes: [a, b] }, { ...newSeason('2'), episodes: [c] }];
  assert.equal(nextEpisodeId(s, a.id), b.id);
  assert.equal(nextEpisodeId(s, b.id), c.id);
  assert.equal(nextEpisodeId(s, c.id), null);
  assert.equal(nextEpisodeId(s, 'nope'), null);
});

test('proofSummary counts the three states', () => {
  assert.equal(proofSummary([fact('a', 'x', { verified: 'shown' }), fact('b', 'y', { verified: 'not shown' }), fact('c', 'z')]), '1 shown, 1 not shown, 1 not checked');
});

test('reportCues keeps only parts with a real time', () => {
  const r: MatchReport = { createdAt: NOW, model: 'm', videoName: 'v', durationSec: 60, extra: [], parts: [
    { id: 'p1', quote: 'One', startIndex: 0, endIndex: 3, status: 'shown', startSec: 1, endSec: 4 },
    { id: 'p2', quote: 'Two', status: 'missing' },
    { id: 'p3', quote: 'Three', status: 'partly', startSec: 5, endSec: 5 },
    { id: 'p4', quote: 'Four', status: 'unchecked' }] };
  assert.deepEqual(reportCues(r).map((cue) => cue.id), ['p1']);
});

test('parseClock reads clock text and refuses the rest', () => {
  assert.equal(parseClock('1:05'), 65);
  assert.equal(parseClock('01:02:03'), 3723);
  assert.equal(parseClock('65'), 65);
  assert.equal(parseClock('1:75'), null);
  assert.equal(parseClock('abc'), null);
  assert.equal(parseClock(''), null);
});

test('mergeStarts: typed times win, bad text keeps the found time', () => {
  const merged = mergeStarts([{ partId: 'a', seconds: 3 }, { partId: 'b', seconds: 20 }], { a: '0:10', b: 'x', c: '1:00' });
  assert.deepEqual(merged.sort((x, y) => x.seconds - y.seconds), [{ partId: 'a', seconds: 10 }, { partId: 'b', seconds: 20 }, { partId: 'c', seconds: 60 }]);
});

test('chapterRules says OK or Not yet for each YouTube rule', () => {
  const ok = chapterRules([{ partId: 'a', seconds: 0 }, { partId: 'b', seconds: 30 }, { partId: 'c', seconds: 60 }], 90);
  assert.ok(ok.every((rule) => rule.ok));
  const bad = chapterRules([{ partId: 'a', seconds: 5 }, { partId: 'b', seconds: 9 }], 90);
  assert.deepEqual(bad.map((rule) => rule.ok), [false, false, false]);
  assert.equal(chapterRules([]).every((rule) => !rule.ok), true);
});

test('alreadyInSeries lists project things the cast has by name, and nothing else', async () => {
  const { alreadyInSeries } = await import('./afterHelpers.ts');
  const { takeCast } = await import('./series.ts');
  const ref = (type: string, name: string) => ({ id: name, type, name, description: 'd', prompt: '', imageUrl: null, isGenerating: false }) as never;
  const s = takeCast(newSeries('S'), [ref('character', 'Meera')]).series;
  const list = alreadyInSeries(s, [ref('character', ' meera '), ref('character', 'Ravi'), ref('environment', 'Meera')]);
  assert.deepEqual(list.map((entry) => entry.name), ['meera']);
});
