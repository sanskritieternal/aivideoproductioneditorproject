import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetStatus, episodeCost, playlistOrder, renderDescription, renderTitle, seasonCost, seriesCost, thumbnailPlan, titlesFor, TITLE_LIMIT } from './publish.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import type { Series } from './types.ts';

const series = (): Series => {
  const s = newSeries('Hall');
  s.seasons = [
    newSeason(1, [newEpisode({ id: 'a', title: 'The Gate' }), newEpisode({ id: 'b', title: 'The Key', cost: { at: 't', total: 2.5 } })]),
    newSeason(2, [newEpisode({ id: 'c', title: 'Return' })]),
  ];
  return s;
};

test('titles use two digits and the pattern', () => {
  assert.equal(renderTitle('S{season}E{episode} - {title}', { season: 1, episode: 3, title: 'The Gate' }), 'S01E03 - The Gate');
  assert.equal(renderTitle('{title} (Part {episode})', { season: 2, episode: 12, title: ' Home ' }), 'Home (Part 12)');
  assert.equal(renderTitle('', { season: 1, episode: 1, title: 'X' }), 'S01E01 - X');
  assert.equal(renderTitle('S{season}E{episode} - {title}', { season: 1, episode: 2, title: '' }), 'S01E02');
  assert.equal(renderTitle('{unknown} {title}', { season: 1, episode: 1, title: 'A' }), '{unknown} A');
  assert.equal(renderTitle('E{episode}', { season: 1, episode: 123, title: '' }), 'E123');
});

test('a title is cut at 100 letters, not in the middle of a letter', () => {
  const long = renderTitle('{title}', { season: 1, episode: 1, title: 'x'.repeat(150) });
  assert.equal([...long].length, TITLE_LIMIT);
  assert.ok(long.endsWith('\u2026'));
  const emoji = renderTitle('{title}', { season: 1, episode: 1, title: '\u{1F600}'.repeat(150) });
  assert.equal([...emoji].length, TITLE_LIMIT);
});

test('description fills summary, chapters and next and drops empty lines', () => {
  const template = '{summary}\n\n{chapters}\n\nNext: {next}';
  assert.equal(renderDescription(template, { summary: 'Meera finds the key.', chapters: '0:00 Start\n0:40 Gate', next: 'The Key' }), 'Meera finds the key.\n\n0:00 Start\n0:40 Gate\n\nNext: The Key');
  assert.equal(renderDescription(template, { summary: 'Only this.' }), 'Only this.');
  assert.equal(renderDescription('', { summary: 'S', next: 'N' }), 'S\n\nNext: N');
  assert.equal(renderDescription('Watch {summary} then {next}', { summary: 'a', next: '' }), 'Watch a then');
  assert.equal(renderDescription('{summary}\r\nBy me', { summary: ' x ' }), 'x\nBy me');
});

test('playlist order runs across seasons', () => {
  const order = playlistOrder(series());
  assert.deepEqual(order.map((item) => [item.position, item.seasonNumber, item.episodeInSeason, item.episodeId]), [[1, 1, 1, 'a'], [2, 1, 2, 'b'], [3, 2, 1, 'c']]);
  const s = series();
  s.publish = { titlePattern: 'S{season}E{episode} {title}' };
  assert.deepEqual(titlesFor(s).map((item) => item.youtubeTitle), ['S01E01 The Gate', 'S01E02 The Key', 'S02E01 Return']);
  assert.deepEqual(playlistOrder(newSeries('Empty', { seasons: [] })), []);
});

test('thumbnail plans', () => {
  assert.equal(thumbnailPlan(undefined).style, 'frame-title');
  assert.equal(thumbnailPlan('close-up-number').automatic, true);
  assert.equal(thumbnailPlan('manual').automatic, false);
  assert.ok(thumbnailPlan('manual').steps.length >= 1);
});

test('cost sums ledger lines and keeps unknown prices as partial, never zero', () => {
  const s = series();
  const ledger = [{ episodeId: 'a', cost: 1.25 }, { episodeId: 'a', cost: 0.5 }, { episodeId: 'c', cost: null }, { episodeId: 'c', cost: 2 }, { episodeId: 'zzz', cost: 99 }];
  assert.deepEqual(episodeCost(s, 'a', ledger), { total: 1.75, partial: false, lines: 2 });
  assert.deepEqual(episodeCost(s, 'c', ledger), { total: 2, partial: true, lines: 2 });
  assert.deepEqual(episodeCost(s, 'b', ledger), { total: 2.5, partial: false, lines: 0 }); // saved cost when no lines
  assert.deepEqual(episodeCost(s, 'nobody', []), { total: 0, partial: false, lines: 0 });
  assert.deepEqual(seasonCost(s, s.seasons[0].id, ledger), { total: 4.25, partial: false, lines: 2 });
  assert.deepEqual(seasonCost(s, 'missing', ledger), { total: 0, partial: false, lines: 0 });
  assert.deepEqual(seriesCost(s, ledger), { total: 6.25, partial: true, lines: 4 });
  assert.equal(seriesCost(s, [{ episodeId: 'a', cost: 0.1 }, { episodeId: 'a', cost: 0.2 }]).total, 2.8); // 0.3 + saved 2.5, no float noise
});

test('budget status: ok, warn at 80 percent, over', () => {
  const budget = { limit: 100, currency: 'USD' };
  assert.equal(budgetStatus(79.99, budget).state, 'ok');
  assert.equal(budgetStatus(80, budget).state, 'warn80');
  assert.equal(budgetStatus(100, budget).state, 'warn80');
  assert.equal(budgetStatus(100.01, budget).state, 'over');
  assert.match(budgetStatus(120, budget).text, /Over the budget: 120 USD of 100 USD/);
  assert.match(budgetStatus(85, budget).text, /85 %/);
  assert.equal(budgetStatus(50, budget).share, 0.5);
  assert.match(budgetStatus(50, budget, true).text, /at least/);
  assert.equal(budgetStatus(5000, undefined).state, 'ok');
  assert.equal(budgetStatus(5000, { currency: 'USD' }).share, null);
  assert.equal(budgetStatus(5, { limit: 0, currency: 'USD' }).state, 'ok');
});
