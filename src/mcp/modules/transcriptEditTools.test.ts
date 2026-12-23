import test from 'node:test';
import assert from 'node:assert/strict';

import { transcriptEditServices } from './transcriptEditTools.ts';
import { multicamServices } from './multicamTools.ts';
import { placeMulticam, alignAll } from '../../multicam/multicamRun.ts';
import { forgetWords, hearClip } from '../../transcriptEdit/hearClip.ts';
import type { MediaItem, TimelineClip } from '../../types';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';

const clip = (id: string, trackId: string, start: number, end: number, mediaId = 'talk') => ({ id, mediaId, trackId, start, end, speed: 1, duration: end - start, sourceIn: 0, sourceOut: end - start, effect: null }) as TimelineClip;
const video = (id: string, seconds: number) => ({ id, name: `${id}.mp4`, type: 'video', url: `blob:${id}`, source: 'upload', duration: seconds }) as MediaItem;

test('words of a clip: listening needs confirm, the rest is free, and one cut is one change of the timeline', async () => {
  forgetWords();
  const { ctx, state } = createTestContext({ mediaItems: [video('talk', 10)], timelineClips: [clip('v', 'v1', 0, 10), clip('a', 'a1', 0, 10)] });
  let sent = 0;
  transcriptEditServices.override({ hear: (media, span) => hearClip(media, span, { sound: async () => ({ base64: 'AA', mimeType: 'audio/wav' }), spend: () => undefined, transcribe: async () => { sent += 1; return { transcript: '', modelId: 'fake', words: ['We', 'um', 'start', 'now.', 'It', 'works.'].map((text, i) => ({ text, start: i + (i > 3 ? 3 : 0), end: i + 0.8 + (i > 3 ? 3 : 0) })) }; } }) });
  let writes = 0;
  const write = ctx.actions.setTimelineClips;
  ctx.actions.setTimelineClips = (clips) => { writes += 1; write(clips); };
  const mcp = await createMcpHarness(ctx);
  try {
    assert.match(JSON.stringify(await mcp.call('transcript_get', { clipId: 'v' })), /transcript_listen first/);
    assert.match(JSON.stringify(await mcp.call('transcript_listen', { clipId: 'v' })), /confirm/);
    assert.equal(sent, 0);
    const heard = JSON.stringify(await mcp.call('transcript_listen', { clipId: 'v', confirm: true }));
    assert.equal(sent, 1);
    assert.match(heard, /We um start now\./);
    const fillers = JSON.stringify(await mcp.call('transcript_find_fillers', { clipId: 'v' }));
    assert.match(fillers, /word-1/);
    assert.match(fillers, /pause-3/);
    assert.match(JSON.stringify(await mcp.call('transcript_cut', { clipId: 'v', words: [{ from: 40, to: 41 }] })), /is not in this clip/);
    assert.equal(writes, 0);
    await mcp.call('transcript_cut', { clipId: 'v', words: [{ from: 5, to: 5 }], ids: ['word-1', 'pause-3'] });
    assert.equal(writes, 1);
    assert.equal(state.timelineClips.filter((entry) => entry.trackId === 'v1').length, 4);
    assert.equal(state.timelineClips.filter((entry) => entry.trackId === 'a1').length, 4);
    await mcp.call('transcript_get', { clipId: 'v' });
    assert.equal(sent, 1, 'the pieces keep their words');
  } finally { mcp.dispose(); transcriptEditServices.override(null); }
});

test('multicam: offsets come back with how sure they are, and the cut lands on free tracks in one change', async () => {
  const { ctx, state } = createTestContext({ mediaItems: [video('one', 30), video('two', 30)], timelineClips: [clip('busy', 'v1', 0, 100, 'one')] });
  let seed = 5;
  const noise = Float32Array.from({ length: 3000 }, () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; });
  multicamServices.override({
    seconds: async (media) => media.duration!,
    align: (items) => alignAll(items, undefined, async (media) => (media.id === 'one' ? noise.subarray(0, 2500) : noise.subarray(400))),
    place: (plan, host) => placeMulticam(plan, () => ({ ...host(), makeSound: async (_media, camera, stretch) => ({ item: { id: 'snd', name: 's', type: 'audio', url: 'blob:s', source: 'generated' }, source: { mediaId: '', offset: Math.max(camera.offset, stretch.from), seconds: 20 } }) })),
  });
  let writes = 0;
  const write = ctx.actions.setTimelineClips;
  ctx.actions.setTimelineClips = (clips) => { writes += 1; write(clips); };
  const mcp = await createMcpHarness(ctx);
  try {
    assert.match(JSON.stringify(await mcp.call('multicam_align', { mediaIds: ['one'] })), /at least 2/);
    const lined = JSON.stringify(await mcp.call('multicam_align', { mediaIds: ['one', 'two'] }));
    assert.match(lined, /\\?"offset\\?": ?4[,.]/);
    assert.match(lined, /sure/);
    const placed = JSON.stringify(await mcp.call('multicam_place', { mediaIds: ['one', 'two'], offsets: [0, 4], switches: [{ at: 4, camera: 1 }, { at: 10, camera: 2 }], startTime: 2 }));
    assert.doesNotMatch(placed, /"ok":false/);
    assert.equal(writes, 1);
    const added = state.timelineClips.filter((entry) => entry.id !== 'busy');
    assert.deepEqual(added.map((entry) => [entry.mediaId, entry.start, entry.sourceIn, entry.volume]), [['one', 2, 4, 0], ['two', 8, 6, 0], ['snd', 2, 0, 1]]);
    assert.notEqual(added[0].trackId, 'v1');
    assert.equal(state.timelineTracks.length, 3);
  } finally { mcp.dispose(); multicamServices.override(null); }
});
