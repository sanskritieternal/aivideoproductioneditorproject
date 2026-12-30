import test from 'node:test';
import assert from 'node:assert/strict';
import { narrationStatus, roughCutStatus, type FinishDeps } from './autonomousFinish.ts';

const base = (over: Partial<FinishDeps> = {}): FinishDeps => ({
  shots: [{ shot: 1, voiceoverText: 'Hello' }, { shot: 2, voiceoverText: 'World', voiceoverUrl: 'a.mp3' }, { shot: 3 }] as FinishDeps['shots'],
  storyBible: {} as FinishDeps['storyBible'], references: [], setShotPrompts: () => {}, setMediaItems: () => {}, setStoryBible: () => {}, ...over,
});

test('narration: pending lines are counted; the Voice setting that records nothing leaves none pending, with the reason', () => {
  assert.deepEqual(narrationStatus(base()), { pending: 1 });
  assert.equal(narrationStatus(base({ storyBible: { voiceSource: 'model' } as FinishDeps['storyBible'] })).pending, 0);
  assert.match(narrationStatus(base({ storyBible: { voiceSource: 'none' } as FinishDeps['storyBible'] })).detail || '', /No voice/);
  assert.equal(narrationStatus(base({ shots: [{ shot: 1 }] as FinishDeps['shots'] })).pending, 0);
});

test('rough cut: no Timeline is a problem for the person; a filmed shot not on the Timeline is pending; all placed is done', () => {
  assert.match(roughCutStatus(base()).problem || '', /Timeline is not available/);
  const context = (clips: unknown[]) => ({ getState: () => ({ timelineClips: clips, mediaItems: [], timelineTracks: [] }) }) as unknown as FinishDeps['context'];
  const filmed = [{ shot: 1, videoUrl: 'v1' }] as FinishDeps['shots'];
  assert.equal(roughCutStatus(base({ shots: [{ shot: 1 }] as FinishDeps['shots'], context: context([]) })).pending, 0);
  assert.equal(roughCutStatus(base({ shots: filmed, context: context([]) })).pending, 1);
});

test('final render: pending until a finished Media job of this timeline exists; the run adds a job, has the page render it, and reports a failure as a problem', async () => {
  const { finalRenderStatus, renderFinalForRun } = await import('./autonomousFinish.ts');
  const { getExportState, setExportState, resetExportStoreForTests } = await import('../workspaces/export-pro/exportStore.ts');
  const { registerLiveCommand } = await import('../mcp/liveCommands.ts');
  resetExportStoreForTests();
  const clips = [{ id: 'c1', end: 12 }];
  const context = { getState: () => ({ timelineClips: clips, projectPath: 'C:/films/Audit', playheadPosition: 0, mediaItems: [], timelineTracks: [] }), actions: { setActiveWorkspace: () => {} } } as unknown as FinishDeps['context'];
  const deps = base({ context });
  assert.equal(finalRenderStatus(deps).pending, 1);
  assert.equal(finalRenderStatus(base({ context: { ...context!, getState: () => ({ timelineClips: [], projectPath: '', playheadPosition: 0 }) } as unknown as FinishDeps['context'] })).pending, 0, 'an empty Timeline has nothing to render');

  let outcome: 'done' | 'error' = 'done';
  const off = registerLiveCommand('export.queue.renderJob', (args) => {
    const jobId = String((args as { jobId: string }).jobId);
    setExportState((state) => ({ ...state, queue: state.queue.map((job) => (job.id === jobId ? { ...job, status: outcome, detail: outcome === 'error' ? 'disk full' : job.detail, outputPath: 'C:/films/Audit/Audit.mp4' } : job)) }));
    return { ok: true };
  });
  const quick = { wait: async () => {}, pageTimeoutMs: 20 };
  const first = await renderFinalForRun(deps, quick);
  assert.equal(first.problem, undefined);
  assert.match(first.detail, /Audit\.mp4/);
  assert.ok(getExportState().queue.some((job) => job.kind === 'media' && job.status === 'done'));
  assert.equal(finalRenderStatus(deps).pending, 0, 'a finished render of this timeline is not rendered again');
  const elsewhere = base({ context: { ...context!, getState: () => ({ timelineClips: clips.slice(0, 1), projectPath: 'D:/other/Audit', playheadPosition: 0, mediaItems: [], timelineTracks: [] }) } as unknown as FinishDeps['context'] });
  assert.equal(finalRenderStatus(elsewhere).pending, 1, 'a render of another project with the same folder name does not count');

  outcome = 'error';
  clips.push({ id: 'c2', end: 20 });
  const failed = await renderFinalForRun(deps, quick);
  assert.match(String(failed.problem), /disk full/);
  assert.equal(finalRenderStatus(deps).pending, 1, 'a longer timeline is not covered by the earlier render');
  off();
});

test('rough cut: clips already on the Timeline but a recording made afterwards is still pending, and the target size reaches the Export page (leftovers of APP-961)', async () => {
  const context = (clips: unknown[], media: unknown[]) => ({ getState: () => ({ timelineClips: clips, mediaItems: media, timelineTracks: [{ id: 'v1', type: 'video' }] }) }) as unknown as FinishDeps['context'];
  const shots = [{ shot: 1, videoUrl: 'v1.mp4', voiceoverUrl: 'a.mp3' }] as FinishDeps['shots'];
  const clips = [{ id: 'c1', mediaId: 'm1', trackId: 'v1', start: 0, end: 4 }];
  const withoutVoice = context(clips, [{ id: 'm1', type: 'video', url: 'v1.mp4' }]);
  assert.equal(roughCutStatus(base({ shots, context: withoutVoice })).pending, 1, 'the narration is not on the Timeline');
  const withVoice = context([...clips, { id: 'c2', mediaId: 'm2', trackId: 'a1', start: 0, end: 3 }], [{ id: 'm1', type: 'video', url: 'v1.mp4' }, { id: 'm2', type: 'audio', url: 'a.mp3' }]);
  assert.equal(roughCutStatus(base({ shots, context: withVoice })).pending, 0);
  const { exportTargetSize } = await import('./projectSetup.ts');
  assert.deepEqual(exportTargetSize('shorts'), { width: 1080, height: 1920 });
  assert.equal(exportTargetSize('custom'), null);
});

test('final render: the video is named after this project, not the project the Export page was last used with (APP-1151)', async () => {
  const { renderFinalForRun } = await import('./autonomousFinish.ts');
  const { getExportState, setExportState, resetExportStoreForTests } = await import('../workspaces/export-pro/exportStore.ts');
  const { registerLiveCommand } = await import('../mcp/liveCommands.ts');
  resetExportStoreForTests();
  setExportState((state) => ({ ...state, settings: { ...state.settings, filename: 'Old film', outputDirectory: 'D:/somewhere', range: { mode: 'custom', inPoint: 2, outPoint: 9 } } }));
  const context = { getState: () => ({ timelineClips: [{ id: 'c1', end: 12 }], projectPath: 'C:/films/S01E02 - The Brass Bell', playheadPosition: 0, mediaItems: [], timelineTracks: [] }), actions: { setActiveWorkspace: () => {} } } as unknown as FinishDeps['context'];
  const off = registerLiveCommand('export.queue.renderJob', (args) => {
    const jobId = String((args as { jobId: string }).jobId);
    setExportState((state) => ({ ...state, queue: state.queue.map((job) => (job.id === jobId ? { ...job, status: 'done' as const, outputPath: `C:/films/${job.fileName}` } : job)) }));
    return { ok: true };
  });
  const done = await renderFinalForRun(base({ context, storyBible: { title: 'Lantern Quay - Episode 2' } as FinishDeps['storyBible'] }), { wait: async () => {}, pageTimeoutMs: 20 });
  off();
  assert.equal(done.problem, undefined);
  const settings = getExportState().settings;
  assert.equal(settings.filename, 'Lantern Quay - Episode 2');
  assert.equal(settings.outputDirectory, null);
  assert.equal(settings.range.mode, 'full');
  assert.match(String(getExportState().queue[0]?.fileName), /Lantern Quay - Episode 2/);
  assert.doesNotMatch(String(getExportState().queue[0]?.fileName), /Old film/);
});

test('final render: the Export page adds the job, so its length includes the series intro and end card; the old direct add is the fallback (APP-1152)', async () => {
  const { renderFinalForRun, finalRenderStatus, isRenderOfLength } = await import('./autonomousFinish.ts');
  const { getExportState, setExportState, dispatchExportCommand, resetExportStoreForTests } = await import('../workspaces/export-pro/exportStore.ts');
  const { registerLiveCommand } = await import('../mcp/liveCommands.ts');
  resetExportStoreForTests();
  const context = { getState: () => ({ timelineClips: [{ id: 'c1', end: 40 }], projectPath: 'C:/films/Episode', playheadPosition: 0, mediaItems: [], timelineTracks: [] }), actions: { setActiveWorkspace: () => {} } } as unknown as FinishDeps['context'];
  // The page knows the packaged length: 40 s of film, a 2 s intro and a 3 s end card.
  const offAdd = registerLiveCommand('export.queue.add', (args) => { dispatchExportCommand('export.queue.add', args as { kinds?: never }, { timelineDuration: 45, stillTime: 0, timelineName: 'Episode' }); return { ok: true }; });
  const offRender = registerLiveCommand('export.queue.renderJob', (args) => {
    const jobId = String((args as { jobId: string }).jobId);
    setExportState((state) => ({ ...state, queue: state.queue.map((job) => (job.id === jobId ? { ...job, status: 'done' as const, outputPath: `C:/films/Episode/${job.fileName}` } : job)) }));
    return { ok: true };
  });
  const deps = base({ context, storyBible: { title: 'Episode' } as FinishDeps['storyBible'] });
  const done = await renderFinalForRun(deps, { wait: async () => {} });
  offAdd(); offRender();
  assert.equal(done.problem, undefined);
  const jobs = getExportState().queue.filter((job) => job.kind === 'media');
  assert.equal(jobs.length, 1, 'one job, added by the page');
  assert.equal(jobs[0].range?.duration, 45, 'the job has the packaged length, not the 40 s of the saved timeline');
  assert.equal(finalRenderStatus(deps).pending, 0, 'a render of 45 s covers a saved timeline of 40 s');
  assert.equal(isRenderOfLength(40, 40), true);
  assert.equal(isRenderOfLength(45, 40), true);
  assert.equal(isRenderOfLength(39, 40), false, 'a shorter render does not cover it');
  assert.equal(isRenderOfLength(400, 40), false, 'a much longer render is another film');
  assert.equal(isRenderOfLength(undefined, 40), false);
});
