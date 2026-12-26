// Plan 108, stage 11: reading the progress of episode projects.
import assert from 'node:assert/strict';
import test from 'node:test';
import { needsProgressRead, projectPathOf, readProgress, withProgress } from './progressRead.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const sent = (path: string) => [{ at: 'x', stage: 'draft' as const, projectPath: path, projectName: 'p', fingerprint: '' }];
const NOW = Date.parse('2026-12-26T10:00:00Z');

test('only a sent episode with no or an old reading needs one', () => {
  assert.equal(needsProgressRead(newEpisode(), NOW), false);
  assert.equal(needsProgressRead(newEpisode({ sends: sent('F:/a') }), NOW), true);
  assert.equal(needsProgressRead(newEpisode({ sends: sent('F:/a'), progress: { at: '2026-12-26T09:55:00Z', steps: {} as never } }), NOW), false);
  assert.equal(needsProgressRead(newEpisode({ sends: sent('F:/a'), progress: { at: '2026-12-26T09:00:00Z', steps: {} as never } }), NOW), true);
  assert.equal(projectPathOf(newEpisode({ sends: [...sent('F:/old'), ...sent('F:/new')] })), 'F:/new');
});

test('projects are read a few at a time; an unreadable folder gives unknown, never not started', async () => {
  const episodes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => newEpisode({ id, sends: sent(`F:/${id}`) }));
  let live = 0; let most = 0;
  const read = async (path: string) => {
    live += 1; most = Math.max(most, live);
    await new Promise((resolve) => setTimeout(resolve, 5));
    live -= 1;
    if (path.endsWith('c')) return null;
    if (path.endsWith('d')) throw new Error('moved');
    return { shotsTotal: 4, shotsFramed: 4, shotsFilmed: 2, referencesTotal: 2, referencesWithImage: 2 };
  };
  const readings = await readProgress([...episodes, newEpisode({ id: 'never' })], read, '2026-12-26T10:00:00Z', 3);
  assert.ok(most <= 3);
  assert.equal(readings.has('never'), false);
  assert.equal(readings.get('a')!.steps.filming, 'part');
  assert.equal(readings.get('a')!.steps.storyboard, 'done');
  assert.ok(Object.values(readings.get('c')!.steps).every((state) => state === 'unknown'));
  assert.ok(Object.values(readings.get('d')!.steps).every((state) => state === 'unknown'));
});

test('readings are put on the right episodes and the rest stay as they are', () => {
  const series = newSeries('S', { seasons: [newSeason(1, [newEpisode({ id: 'a' }), newEpisode({ id: 'b' })]), newSeason(2, [newEpisode({ id: 'c' })])] }, '2026-12-26T00:00:00Z');
  const next = withProgress(series, new Map([['b', { at: 'now', steps: { setup: 'done' } as never }]]));
  assert.equal(next.seasons[0].episodes[1].progress?.at, 'now');
  assert.equal(next.seasons[0].episodes[0].progress, undefined);
  assert.equal(next.seasons[1], series.seasons[1], 'a season without a reading is the same object');
});
