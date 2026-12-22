import test from 'node:test';
import assert from 'node:assert/strict';

import { createMcpHarness, createTestContext } from '../mcp/mcpHarness.ts';
import { musicVideoServices } from '../mcp/modules/musicVideoTools.ts';
import type { MediaItem, ReferenceItem, ShotPrompt } from '../types';
import { createMusicVideoStore, type MusicVideoDeps } from './musicVideoStore.ts';

const RATE = 11025;
/** 24 seconds with a click on every half second. */
const clicks = () => ({ sampleRate: RATE, channels: [Float32Array.from({ length: RATE * 24 }, (_, i) => { const t = (i / RATE) % 0.5; return Math.exp(-t * 50) * Math.sin(2 * Math.PI * 200 * t) + 0.02 * Math.sin((2 * Math.PI * 330 * i) / RATE); })] });
const song = { id: 'song', name: 'Dawn.mp3', type: 'audio', url: 'blob:song', source: 'upload', musicInfo: { provider: 'x', model: 'y', lyrics: 'पहली किरण आई\nગાઓ મારી સાથે' } } as MediaItem;

const setup = (more: Partial<MusicVideoDeps> = {}) => {
  let n = 0;
  let draft: string | null = null;
  const asked: string[] = [];
  const { ctx, state } = createTestContext({ mediaItems: [song], extras: { shotPrompts: [{ shot: 4, prompt: 'Old shot', description: 'old', characters: [], environment: null }] as ShotPrompt[], references: [{ id: 'r', type: 'character', name: 'Meera' }] as ReferenceItem[] } });
  const deps: MusicVideoDeps = {
    decode: async () => clicks(),
    hear: async () => ({ estimated: false, words: ['पहली', 'किरण', 'आई', 'ગાઓ', 'મારી', 'સાથે'].map((text, i) => ({ text, start: 4 + i, end: 4.6 + i })) }),
    ask: async (prompt) => { asked.push(prompt); return JSON.stringify({ shots: [...prompt.matchAll(/"id":"(shot-\d+)","start"/g)].map((match) => ({ id: match[1], prompt: `Picture ${match[1]}`, motion: 'slow push in', description: `D ${match[1]}`, characters: ['Meera'] })) }); },
    spendProblem: () => '', videoSeconds: async () => 20,
    titleMedia: (name, seconds) => ({ id: `title${(n += 1)}`, name, type: 'image', url: 'data:', source: 'generated', duration: seconds }),
    startTask: () => ({ update: () => {}, complete: () => {}, fail: () => {} }),
    drafts: { read: () => draft, write: (text) => { draft = text; } }, fps: () => 25, newId: () => `n${(n += 1)}`, ...more,
  };
  const calls: string[] = [];
  const shots = () => state.extras.shotPrompts as ShotPrompt[];
  let failing = false;
  const make = (key: 'imageUrl' | 'videoUrl') => async ({ shots: [number] }: { shots: number[] }) => {
    calls.push(`${key}:${number}`);
    if (failing) return { results: [{ shot: number, ok: false, error: 'No credits' }] };
    ctx.actions.setExtra('shotPrompts', shots().map((shot) => (shot.shot === number ? { ...shot, [key]: `blob:${key}${number}` } : shot)));
    return { results: [{ shot: number, ok: true }] };
  };
  const models = { image: { selected: 'i', options: [{ id: 'i', label: 'Picture model' }] }, video: { selected: 'v', options: [{ id: 'v', label: 'Film model' }] } };
  const studio = { context: ctx, tools: { project_list_models: async () => models, project_generate_shot_images: make('imageUrl'), project_generate_shot_videos: make('videoUrl') } };
  return { store: createMusicVideoStore(deps), again: () => createMusicVideoStore(deps), studio, ctx, state, asked, calls, shots, fail: (value: boolean) => { failing = value; } };
};

test('song to timeline: lyrics timed, shots planned, approved, made one by one, and laid down as one change', async () => {
  const { store, again, studio, state, asked, calls, shots } = setup();
  const { actions } = store;
  await actions.chooseSong(studio, 'song');
  assert.equal(store.getState().lines.length, 2);
  assert.equal(store.getState().lines[0].how, 'estimated');
  await actions.hearLines(studio);
  assert.deepEqual(store.getState().lines.map((line) => [line.from, line.how]), [[4, 'heard'], [7, 'heard']]);
  await actions.plan(studio);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /પ?ગાઓ મારી સાથે/);
  assert.ok(store.getState().shots.every((shot) => shot.prompt && !shot.approved && shot.characters[0] === 'Meera'));
  assert.throws(() => actions.toStoryboard(studio), /Approve/);

  const [first, second] = store.getState().shots;
  actions.editShot(first.id, { prompt: 'My own picture', approved: true });
  actions.editShot(second.id, { approved: true });
  assert.deepEqual(await actions.generate(studio, 'image', async () => false), { made: 0, failed: [] });
  assert.deepEqual([calls.length, shots().length], [0, 1], 'a no spends nothing and writes nothing');
  let said = '';
  await actions.generate(studio, 'image', async (model, list) => { said = `${model.label} ${list.length}`; return true; });
  assert.equal(said, 'Picture model 2');
  assert.deepEqual(calls, ['imageUrl:5', 'imageUrl:6']);
  assert.equal(shots()[0].prompt, 'Old shot');
  assert.deepEqual([shots()[1].prompt, shots()[1].audioPolicy, shots()[1].motionPrompt, shots()[1].voiceoverText], ['My own picture', 'silent', 'slow push in', undefined]);
  await actions.generate(studio, 'video', async () => true);
  assert.deepEqual(calls.slice(2), ['videoUrl:5', 'videoUrl:6']);

  let changes = 0;
  const setClips = studio.context.actions.setTimelineClips;
  studio.context.actions.setTimelineClips = (clips) => { changes += 1; setClips(clips); };
  const placed = await actions.toTimeline(studio, { at: 2, lyrics: true });
  assert.equal(changes, 1);
  assert.equal(placed.missing, store.getState().shots.length - 2);
  const lyric = state.timelineClips.filter((clip) => clip.textConfig);
  assert.deepEqual(lyric.map((clip) => [clip.start, clip.textConfig?.content]), [[6, 'पहली किरण आई'], [9, 'ગાઓ મારી સાથે']]);
  assert.ok(lyric.every((clip) => clip.trackId !== 'v1'));
  assert.equal(state.timelineClips.find((clip) => clip.mediaId === 'song')?.trackId, 'a1');

  const later = again();
  later.actions.restore(studio);
  assert.equal(later.getState().shots[0].prompt, 'My own picture');
  const other = again();
  other.actions.restore({ ...studio, context: createTestContext().ctx });
  assert.equal(other.getState().songId, '', 'the work of another project is not opened');
});

test('limits, failures and a storyboard of another project', async () => {
  const { store, studio, calls, ctx, fail } = setup();
  await store.actions.chooseSong(studio, 'song');
  await store.actions.plan(studio);
  store.actions.approveAll();
  fail(true);
  const result = await store.actions.generate(studio, 'image', async () => true);
  assert.equal(result.failed.length, 2, 'two failures in a row end the run');
  assert.equal(calls.length, 2);
  assert.match(store.getState().error, /No credits/);
  ctx.actions.setExtra('shotPrompts', [{ shot: 5, prompt: 'Somebody else', description: '', characters: [], environment: null, imageUrl: 'x' }]);
  assert.equal(store.boardShot(studio, store.getState().shots[0]), undefined);
  const limited = setup({ spendProblem: () => 'Stopped: the limit is 1.' });
  await limited.store.actions.chooseSong(limited.studio, 'song');
  await limited.store.actions.plan(limited.studio);
  limited.store.actions.approveAll();
  await assert.rejects(limited.store.actions.generate(limited.studio, 'image', async () => true), /limit is 1/);
  assert.equal(limited.calls.length, 0);
  assert.equal(limited.store.getState().busy, null);
  const silent = setup({ decode: async () => { throw new Error('No sound was found'); } });
  await assert.rejects(silent.store.actions.chooseSong(silent.studio, 'song'), /No sound/);
  assert.deepEqual([silent.store.getState().songId, silent.store.getState().error, silent.store.getState().busy], ['', 'No sound was found', null]);
});

test('the agent tools: paid steps need confirm, the rest is free', async () => {
  const { store, ctx, asked, state } = setup();
  musicVideoServices.override({ store: () => store });
  const mcp = await createMcpHarness(ctx);
  const call = async (name: string, args: Record<string, unknown> = {}) => JSON.stringify(await mcp.call(name, args));
  try {
    assert.match(await call('music_video_analyse', { mediaId: 'song', wish: 'A river', pace: 'fast' }), /"beatFound":true/);
    assert.match(await call('music_video_plan'), /confirm/);
    assert.match(await call('music_video_time_lyrics'), /confirm/);
    assert.equal(asked.length, 0);
    assert.match(await call('music_video_plan', { confirm: true }), /Picture shot-1/);
    assert.match(asked[0], /A river/);
    assert.match(await call('music_video_edit', { shotId: 'shot-1', prompt: 'Changed', approved: true }), /Changed/);
    assert.match(await call('music_video_edit', { shotId: 'nope' }), /Unknown shotId/);
    assert.match(await call('music_video_to_storyboard'), /"shots":\[5\]/);
    assert.match(await call('music_video_to_timeline', { startTime: 0 }), /on the timeline/);
    assert.ok(state.timelineClips.some((clip) => clip.textConfig));
  } finally { mcp.dispose(); musicVideoServices.override(null); }
});
