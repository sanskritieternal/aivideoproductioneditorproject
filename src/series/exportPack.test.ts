// WP-28, audit F-0080: an export job of a series episode is as long as the cut with its intro and end card.
import assert from 'node:assert/strict';
import test from 'node:test';
import '../mcp/modules/exportTools.ts';
import { createMcpHarness, createTestContext } from '../mcp/mcpHarness.ts';
import { registerLiveCommand } from '../mcp/liveCommands.ts';
import { renderFinalForRun, type FinishDeps } from '../services/autonomousFinish.ts';
import { getExportState, resetExportStoreForTests, setExportState } from '../workspaces/export-pro/exportStore.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import { exportLength, packPending, packSource } from './timelineBridge.ts';

const NOW = '2026-12-30T10:00:00.000Z';
const series = { ...newSeries('S', { id: 'S1', seasons: [newSeason(1, [newEpisode({ id: 'e1', script: 'x' })])] }, NOW), packaging: { introUrl: 'intro.mp4', introSeconds: 8, endCardUrl: 'end.png', endCardSeconds: 5 } };
packSource.get = async () => series;
const link = { seriesId: series.id, episodeId: 'e1', episodeSeconds: 90 };
const cut = [{ id: 'c1', mediaId: 'm1', trackId: 'v1', start: 0, end: 90, duration: 90, speed: 1, effect: null }];

test('the length of an episode export holds the intro and end card', async () => {
  assert.equal(await exportLength(link, cut, []), 103);
  assert.equal(await exportLength(undefined, cut, []), 90);
});

test('the export waits until the series of the open episode is read', () => {
  assert.equal(packPending(link, ''), true);
  assert.equal(packPending(link, 'other|e1'), true);
  assert.equal(packPending(link, `${series.id}|e1`), false);
  assert.equal(packPending(undefined, ''), false);
});

test('the agent export tool queues the whole episode', async () => {
  resetExportStoreForTests();
  const { ctx } = createTestContext({ timelineClips: cut, extras: { storyBible: { seriesEpisode: link } } });
  const mcp = await createMcpHarness(ctx);
  try {
    assert.equal((await mcp.call('export_queue_add', { kinds: ['media'] })).ok, true);
    assert.equal(getExportState().queue[0].range?.duration, 103);
  } finally { mcp.dispose(); }
});

test('a run that cannot reach the Export page still queues the whole episode', async () => {
  resetExportStoreForTests();
  const context = { getState: () => ({ timelineClips: cut, mediaItems: [], timelineTracks: [], projectPath: 'C:/films/Ep', playheadPosition: 0 }), actions: { setActiveWorkspace: () => {} } } as unknown as FinishDeps['context'];
  const off = registerLiveCommand('export.queue.renderJob', (args) => {
    setExportState((state) => ({ ...state, queue: state.queue.map((job) => (job.id === args.jobId ? { ...job, status: 'done' as const } : job)) }));
    return {};
  });
  const deps: FinishDeps = { shots: [], references: [], storyBible: { seriesEpisode: link } as FinishDeps['storyBible'], setShotPrompts: () => {}, setMediaItems: () => {}, setStoryBible: () => {}, context };
  await renderFinalForRun(deps, { wait: async () => {}, pageTimeoutMs: 20 });
  assert.equal(getExportState().queue[0].range?.duration, 103);
  off();
});
