// Plan 108, stage 9: fidelity of the footage to the script, verified facts, the season trend and YouTube chapters.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { MatchPart, MatchReport, ScriptCue } from '../cueTimeline/types.ts';
import { chapterParts, chapterStarts, chaptersFromParts, fidelityByScene, formatChapters, formatTime, markVerified, sceneResolver, seasonTrend, toEpisodeFidelity, totalFidelity } from './fidelity.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import type { StateFact } from './types.ts';

const SCRIPT = 'Title line\nINT. SHOP - DAY\nMeera counts money.\nMEERA: Open the door.\nINT. STREET - DAY\nRain falls on the road.\nA dog barks loudly.\nINT. PALACE - NIGHT\nThe king waits.';
const at = (quote: string) => SCRIPT.indexOf(quote);
const part = (quote: string, status: MatchPart['status'], over: Partial<MatchPart> = {}): MatchPart => ({ id: `p-${quote.slice(0, 5)}`, quote, startIndex: at(quote), endIndex: at(quote) + quote.length, status, ...over });
const report = (parts: MatchPart[]): MatchReport => ({ createdAt: '2026-12-26T01:00:00.000Z', model: 'veo-judge', videoName: 'clip.mp4', durationSec: 60, parts, extra: [] });

const R = report([
  part('Title line', 'shown'),
  part('Meera counts money.', 'shown'),
  part('MEERA: Open the door.', 'partly'),
  part('Rain falls on the road.', 'missing'),
  part('A dog barks loudly.', 'unchecked'),
  part('The king waits.', 'unchecked'),
]);

test('sceneResolver follows the heading rules of the app: text before the first heading has no scene; no heading means scene 1', () => {
  const sceneOf = sceneResolver(SCRIPT);
  assert.deepEqual(R.parts.map(sceneOf), [undefined, 1, 1, 2, 2, 3]);
  assert.equal(sceneResolver('no headings at all')({ id: 'x', quote: 'q', startIndex: 3, status: 'shown' }), 1);
  assert.equal(sceneResolver(SCRIPT)({ id: 'x', quote: 'q', status: 'shown' }), undefined, 'a part with no place in the script');
});

test('fidelityByScene: (shown + half of partly) over the checked parts; unchecked parts are left out; a scene with nothing checked is null', () => {
  const rows = fidelityByScene(R, SCRIPT);
  assert.deepEqual(rows.map((row) => [row.scene, row.score, row.checked]), [[1, 75, 2], [2, 0, 1], [3, null, 0]]);
  assert.deepEqual([rows[1].missing, rows[1].unchecked, rows[2].unchecked], [1, 1, 1]);
  assert.deepEqual(fidelityByScene(report([]), SCRIPT), []);
  const byShot = fidelityByScene(report([{ id: 'a', quote: 'x', status: 'shown' }, { id: 'b', quote: 'y', status: 'missing' }]), () => 4);
  assert.deepEqual(byShot.map((row) => [row.scene, row.score]), [[4, 50]], 'a function can name the scene of each part');
  assert.equal(fidelityByScene(report([part('Meera counts money.', 'partly')]), SCRIPT)[0].score, 50);
  assert.equal(fidelityByScene(report([part('Meera counts money.', 'shown'), part('MEERA: Open the door.', 'missing'), part('Rain falls on the road.', 'missing')]), 'x')[0].score, 33.3);
});

test('totalFidelity counts every checked part, also those of no scene; null when nothing was checked', () => {
  assert.equal(totalFidelity(R), 62.5, '(2 shown + 0.5) / 4 checked');
  assert.equal(totalFidelity(report([part('Title line', 'unchecked')])), null);
  assert.equal(totalFidelity(report([])), null);
  assert.equal(totalFidelity(report([part('Title line', 'missing')])), 0);
});

test('toEpisodeFidelity has the shape the episode stores; the cost is kept only when given', () => {
  const fidelity = toEpisodeFidelity(R, SCRIPT);
  assert.deepEqual(fidelity, { at: R.createdAt, model: 'veo-judge', scenes: [{ scene: 1, score: 75 }, { scene: 2, score: 0 }, { scene: 3, score: null }], total: 62.5 });
  assert.equal(toEpisodeFidelity(R, SCRIPT, 0.4, 'now').cost, 0.4);
  assert.equal(toEpisodeFidelity(R, SCRIPT, 0.4, 'now').at, 'now');
});

const fact = (id: string, quote: string | undefined, verified?: StateFact['verified']): StateFact => ({ id, subject: { label: 'Meera' }, kind: 'world', text: 't', ...(quote ? { quote } : {}), ...(verified ? { verified } : {}) });

test('markVerified: missing is "not shown"; shown and partly are "shown"; a line no checked part holds keeps its old result', () => {
  const out = markVerified([
    fact('a', 'Meera counts money.'), fact('b', 'MEERA: Open the door.'), fact('c', 'Rain falls on the road.'), fact('d', 'A dog barks loudly.'),
    fact('e', undefined), fact('f', 'Nobody wrote this line'), fact('g', 'Nobody wrote this line', 'shown'), fact('h', "  meera counts   MONEY.  "),
  ], R);
  assert.deepEqual(out.map((entry) => entry.verified), ['shown', 'shown', 'not shown', 'unchecked', 'unchecked', 'unchecked', 'shown', 'shown']);
  const wide = markVerified([fact('w', 'Meera counts money. MEERA: Open the door.')], R);
  assert.equal(wide[0].verified, 'shown', 'a fact line that spans two parts is shown when one of them is');
  assert.equal(markVerified([fact('w', 'Rain falls on the road.', 'shown')], R)[0].verified, 'not shown', 'the new report wins when it knows the line');
  assert.equal(markVerified([], R).length, 0);
  const copy = [fact('a', 'Meera counts money.')];
  markVerified(copy, R);
  assert.equal(copy[0].verified, undefined, 'the old list was not changed');
});

test('seasonTrend: the checked episodes of one season in order, their average and the change', () => {
  const ep = (id: string, total: number | null | undefined) => newEpisode({ id, title: id, ...(total === undefined ? {} : { fidelity: { at: 'x', model: 'm', scenes: [], total } }) });
  const series = newSeries('S', { seasons: [newSeason(1, [ep('a', 50), ep('b', undefined), ep('c', 70.5)]), newSeason(2, [ep('d', 10)])] }, 'now');
  const trend = seasonTrend(series, series.seasons[0].id);
  assert.deepEqual(trend.points.map((point) => [point.episodeId, point.number, point.total]), [['a', 1, 50], ['c', 3, 70.5]]);
  assert.deepEqual([trend.average, trend.delta], [60.3, 20.5]);
  const one = seasonTrend(series, series.seasons[1].id);
  assert.deepEqual([one.points.length, one.average, one.delta], [1, 10, null]);
  assert.deepEqual(seasonTrend(series, 'nope'), { points: [], average: null, delta: null });
  const nulls = newSeries('S', { seasons: [newSeason(1, [ep('a', null)])] }, 'now');
  assert.deepEqual(seasonTrend(nulls, nulls.seasons[0].id).average, null);
});

// ---- chapters --------------------------------------------------------------------------------------------------------------------

const PARTS = [{ id: 'a', title: 'The shop' }, { id: 'b', title: 'The street' }, { id: 'c', title: 'The palace' }, { id: 'd', title: 'The end' }];
const starts = (...seconds: number[]) => seconds.map((value, index) => ({ partId: PARTS[index].id, seconds: value }));

test('chaptersFromParts: the first at 00:00, at least three, each at least ten seconds', () => {
  const ok = chaptersFromParts(PARTS, starts(0, 25, 61), 90);
  assert.deepEqual(ok, { chapters: [{ partId: 'a', seconds: 0 }, { partId: 'b', seconds: 25 }, { partId: 'c', seconds: 61 }] });
  assert.match(chaptersFromParts(PARTS, starts(0, 25)).reason!, /at least 3 chapters\. Only 2 parts have a time/);
  assert.match(chaptersFromParts(PARTS, starts(0)).reason!, /Only 1 part has a time/);
  assert.match(chaptersFromParts(PARTS, starts(12, 30, 60)).reason!, /first chapter must start at 00:00.*"The shop" starts at 00:12/);
  assert.match(chaptersFromParts(PARTS, starts(0, 25, 30)).reason!, /"The street" is 5 seconds long/);
  assert.match(chaptersFromParts(PARTS, starts(0, 25, 61), 65).reason!, /"The palace" is 4 seconds long/, 'the last chapter is checked with the length of the video');
  assert.equal(chaptersFromParts(PARTS, starts(0, 25, 61)).reason, undefined, 'without a length the last chapter is not checked');
  assert.deepEqual(chaptersFromParts(PARTS, starts(0, 10, 20)).chapters.length, 3, 'exactly ten seconds is allowed');
  assert.match(chaptersFromParts(PARTS, starts(0, 25, 25)).reason!, /0 seconds long/);
});

test('chaptersFromParts: a first part within the first ten seconds is moved to 00:00; unknown parts, bad times and doubles are ignored; the order is by time', () => {
  const result = chaptersFromParts(PARTS, [{ partId: 'c', seconds: 70.9 }, { partId: 'a', seconds: 4 }, { partId: 'zz', seconds: 1 }, { partId: 'b', seconds: 30 }, { partId: 'd', seconds: Number.NaN }, { partId: 'b', seconds: 99 }]);
  assert.deepEqual(result.chapters, [{ partId: 'a', seconds: 0 }, { partId: 'b', seconds: 99 }, { partId: 'c', seconds: 70 }].sort((x, y) => x.seconds - y.seconds));
  assert.deepEqual(chaptersFromParts([], []).chapters, []);
});

test('formatChapters: mm:ss lines, hh:mm:ss from one hour; a missing part gets a plain name', () => {
  const chapters = [{ partId: 'a', seconds: 0 }, { partId: 'b', seconds: 65 }, { partId: 'c', seconds: 3600 }, { partId: 'x', seconds: 7325 }];
  assert.equal(formatChapters(chapters, [...PARTS.slice(0, 3), { id: 'y', title: ' Two\n lines ' }]), '00:00 The shop\n01:05 The street\n01:00:00 The palace\n02:02:05 Part 4');
  assert.equal(formatChapters([{ partId: 'y', seconds: 3 }], [{ id: 'y', title: ' Two\n lines ' }]), '00:03 Two lines');
  assert.equal(formatChapters([], PARTS), '');
  assert.equal(formatTime(59.9), '00:59');
  assert.equal(formatTime(-4), '00:00');
});

test('chapterStarts: the earliest cue with a time inside each part; cues without a time or place do not count', () => {
  const script = '=== PART: Shop ===\nINT. SHOP - DAY\nMeera counts money.\n=== PART: Street ===\nRain falls on the road.\nA dog barks loudly.\n=== PART: Palace ===\nThe king waits.';
  const cue = (id: string, startSec: number, endSec: number, over: Partial<ScriptCue>): ScriptCue => ({ id, label: id, startSec, endSec, ...over });
  const episode = newEpisode({ script, parts: [{ id: 'own-street', title: 'street', kind: 'chapter' }] });
  const starts2 = chapterStarts(episode, [
    cue('1', 3.7, 6, { startIndex: script.indexOf('Meera counts') }),
    cue('2', 20, 25, { startIndex: script.indexOf('A dog') }),
    cue('3', 15.2, 18, { startIndex: script.indexOf('Rain') }),
    cue('4', 30, 30, { startIndex: script.indexOf('The king') }),
    cue('5', 41, 50, { quote: 'The king waits.' }),
  ]);
  assert.deepEqual(starts2.map((entry) => [entry.partId.startsWith('part-'), entry.seconds]).slice(0, 1), [[true, 3]]);
  assert.deepEqual(starts2.map((entry) => entry.seconds), [3, 15, 41]);
  assert.equal(starts2[1].partId, 'own-street', 'the id the owner gave to the part is used');
  assert.deepEqual(chapterStarts(newEpisode({ script: 'plain' }), [cue('1', 1, 2, {})]), []);
  assert.deepEqual(chapterParts(episode).map((entry) => entry.title), ['Shop', 'Street', 'Palace']);
  assert.equal(chaptersFromParts(chapterParts(episode), starts2, 60).reason, undefined);
});
