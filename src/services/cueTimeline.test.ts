import test from 'node:test';
import assert from 'node:assert/strict';

import { applyPlannedTransitions, clipForShot, placeSounds, shotSpans } from './cueTimeline.ts';

const makeCtx = () => {
  const state: any = {
    mediaItems: [
      { id: 'm1', type: 'video', name: 'shot_01_video.mp4', url: 'file:///p/media/videos/storyboards/shot_01_video.mp4', duration: 8 },
      { id: 'm2', type: 'video', name: 'shot_02_video.mp4', url: 'file:///p/media/videos/storyboards/shot_02_video.mp4', duration: 8 },
    ],
    timelineTracks: [{ id: 'v1', type: 'video', name: 'V1', isLocked: false }, { id: 'a1', type: 'audio', name: 'A1', isLocked: false }],
    timelineClips: [
      { id: 'c1', mediaId: 'm1', trackId: 'v1', start: 0, end: 8, duration: 8, speed: 1, effect: null },
      { id: 'c2', mediaId: 'm2', trackId: 'v1', start: 8, end: 16, duration: 8, speed: 1, effect: null },
    ],
    projectPath: null, playheadPosition: 0, selectedClipId: null, activeWorkspace: 'PROJECTS', extras: {},
  };
  const ctx: any = {
    getState: () => state,
    actions: {
      setTimelineClips: (clips: any) => { state.timelineClips = clips; },
      setTimelineTracks: (tracks: any) => { state.timelineTracks = tracks; },
      addMediaItem: (item: any) => { state.mediaItems = [...state.mediaItems, item]; },
    },
  };
  return { state, ctx };
};
const shots = [{ shot: 1, videoUrl: 'file:///p/media/videos/storyboards/shot_01_video.mp4' }, { shot: 2, videoUrl: 'https://cdn/x/shot_02_video.mp4?sig=1' }, { shot: 3 }];

test('a shot is found on the timeline by its video file', () => {
  const { state } = makeCtx();
  assert.equal(clipForShot(state, shots[0])?.id, 'c1');
  assert.equal(clipForShot(state, shots[1])?.id, 'c2');
  assert.equal(clipForShot(state, shots[2]), undefined);
  const spans = shotSpans(state, shots);
  assert.deepEqual([...spans.entries()], [[1, { start: 0, end: 8 }], [2, { start: 8, end: 16 }]]);
});

test('after a save and reopen the clip is found by the name of its media item', () => {
  const { state } = makeCtx();
  state.mediaItems = state.mediaItems.map((item: any, index: number) => ({ ...item, url: `file:///p/media/imported/${index}-copy.mp4`, name: `Shot ${index + 1}: 00${index + 1} / S01-0${index + 1} | planned 8s` }));
  const shots = [{ shot: 1, videoUrl: 'file:///p/media/videos/storyboards/shot_01_video.mp4' }, { shot: 2, videoUrl: 'file:///p/media/videos/storyboards/shot_02_video.mp4' }, { shot: 10, videoUrl: 'file:///p/media/videos/storyboards/shot_10_video.mp4' }];
  assert.equal(clipForShot(state, shots[0])?.id, 'c1');
  assert.equal(clipForShot(state, shots[1])?.id, 'c2');
  assert.equal(clipForShot(state, shots[2]), undefined, 'Shot 10 must not match Shot 1');
});

test('sounds go on a free audio track, and a new track is added when none is free', () => {
  const { state, ctx } = makeCtx();
  const music = { id: 'mu', type: 'audio', name: 'music', url: 'x', duration: 16 };
  const sfx = { id: 'sf', type: 'audio', name: 'sfx', url: 'y', duration: 6 };
  const result = placeSounds(ctx, [{ media: music as any, start: 0, kind: 'music' }, { media: sfx as any, start: 2, kind: 'sfx' }]);
  assert.deepEqual(result, { placed: 2, tracksAdded: 1 });
  const audioClips = state.timelineClips.filter((clip: any) => clip.id.startsWith('cue-'));
  assert.equal(audioClips.length, 2);
  assert.equal(audioClips[0].trackId, 'a1');
  assert.notEqual(audioClips[1].trackId, 'a1');
  assert.equal(audioClips[0].volume, 0.3);
  assert.equal(audioClips[1].volume, 0.6);
  assert.equal(state.timelineTracks.filter((track: any) => track.type === 'audio').length, 2);
  assert.ok(state.mediaItems.some((item: any) => item.id === 'mu'));
});

test('music is repeated until the shots end, and an effect is cut at the end of its shot', () => {
  const { state, ctx } = makeCtx();
  const music = { id: 'mu', type: 'audio', name: 'music', url: 'x', duration: 30 };
  const sfx = { id: 'sf', type: 'audio', name: 'sfx', url: 'y', duration: 6 };
  placeSounds(ctx, [{ media: music as any, start: 2, kind: 'music', cover: 70 }, { media: sfx as any, start: 4, kind: 'sfx', cover: 5 }, { media: sfx as any, start: 20, kind: 'sfx', cover: 20 }]);
  const at = (id: string) => state.timelineClips.filter((clip: any) => clip.id.startsWith('cue-') && clip.mediaId === id).map((clip: any) => [clip.start, clip.end, clip.sourceOut]);
  assert.deepEqual(at('mu'), [[2, 32, 30], [32, 62, 30], [62, 72, 10]]);
  assert.deepEqual(at('sf'), [[4, 9, 5], [20, 26, 6]]);
  assert.equal(new Set(state.timelineClips.map((clip: any) => clip.id)).size, state.timelineClips.length, 'every clip has its own id');
});

test('a locked audio track is not used', () => {
  const { state, ctx } = makeCtx();
  state.timelineTracks = state.timelineTracks.map((track: any) => (track.id === 'a1' ? { ...track, isLocked: true } : track));
  const result = placeSounds(ctx, [{ media: { id: 'mu', type: 'audio', name: 'm', url: 'x', duration: 4 } as any, start: 0, kind: 'music' }]);
  assert.equal(result.tracksAdded, 1);
});

test('planned transitions are set on the clip of each shot and shots without a clip are reported', () => {
  const { state, ctx } = makeCtx();
  const result = applyPlannedTransitions(ctx, shots, [
    { shot: 1, type: 'Cross Fade', duration: 1 },
    { shot: 3, type: 'Cross Fade', duration: 1 },
  ]);
  assert.deepEqual(result, { applied: 1, noClip: [3] });
  assert.deepEqual(state.timelineClips.find((clip: any) => clip.id === 'c1').transitionOut, { type: 'Cross Fade', duration: 1 });
  assert.equal(state.timelineClips.find((clip: any) => clip.id === 'c2').transitionOut, undefined);
});

test('text cards become text clips held for the whole shot, above the picture', async () => {
  const { placeTextCards } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const result = placeTextCards(
    ctx,
    [{ text: 'Living in Rhythm', start: 0, duration: 8, style: { font: 'Georgia', size: 96, color: '#F6EEDD' } }],
    (name, duration) => ({ id: `t-${name}`, type: 'image', name, url: 'data:image/png;base64,AA', duration, source: 'generated' }) as any,
  );
  assert.deepEqual(result, { placed: 1, tracksAdded: 1 }, 'V1 is busy with the clip, so a new video track is added');
  const card = state.timelineClips.find((clip: any) => clip.id.startsWith('card-'));
  assert.equal(card.textConfig.content, 'Living in Rhythm');
  assert.equal(card.end - card.start, 8);
  assert.equal(state.timelineTracks.filter((track: any) => track.type === 'video').length, 2);
});

test('clips are appended in order after what is on the track', async () => {
  const { appendClipsInOrder } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const items: any[] = [
    { id: 'n1', type: 'video', name: 'a.mp4', url: 'data:a', duration: 8 },
    { id: 'n2', type: 'video', name: 'b.mp4', url: 'data:b' },
  ];
  const result = appendClipsInOrder(ctx, items, 6);
  assert.deepEqual(result, { placed: 2, start: 16, end: 30 });
  const added = state.timelineClips.slice(-2);
  assert.deepEqual(added.map((clip: any) => [clip.mediaId, clip.trackId, clip.start, clip.end]), [['n1', 'v1', 16, 24], ['n2', 'v1', 24, 30]]);
  assert.ok(state.mediaItems.some((item: any) => item.id === 'n2'));
  const voice = appendClipsInOrder(ctx, [{ id: 'v', type: 'audio', name: 'v.mp3', url: 'data:v', duration: 3 } as any]);
  assert.equal(voice.start, 0);
  assert.equal(state.timelineClips.at(-1).trackId, 'a1');
});

test('dialogue lines go on a track named after each speaker, and a new track is added when none is free', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const media = (id: string, duration: number) => ({ id, type: 'audio', name: `${id}.wav`, url: `data:${id}`, duration }) as any;
  const result = placeDialogue(ctx, [
    { media: media('l1', 2), start: 0, track: 'Ravi' },
    { media: media('l2', 3), start: 2.35, track: 'Meera', volume: 0.5 },
    { media: media('l3', 1), start: 5.6, track: 'Ravi' },
  ]);
  assert.deepEqual({ placed: result.placed, tracksAdded: result.tracksAdded, tracks: result.tracks }, { placed: 3, tracksAdded: 2, tracks: ['Ravi', 'Meera'] });
  assert.equal(result.clipIds.length, 3);
  const named = state.timelineTracks.filter((track: any) => track.type === 'audio');
  assert.deepEqual(named.map((track: any) => track.name), ['A1', 'Ravi', 'Meera']);
  const added = state.timelineClips.filter((clip: any) => clip.id.startsWith('dlg-'));
  const nameOf = (clip: any) => state.timelineTracks.find((track: any) => track.id === clip.trackId).name;
  assert.deepEqual(added.map((clip: any) => [clip.mediaId, nameOf(clip), clip.start, clip.end, clip.volume]), [['l1', 'Ravi', 0, 2, 1], ['l2', 'Meera', 2.35, 5.35, 0.5], ['l3', 'Ravi', 5.6, 6.6, 1]]);
  assert.ok(state.mediaItems.some((item: any) => item.id === 'l3'));
  assert.equal(added.every((clip: any) => clip.trackId !== 'a1'), true, 'the existing A1 is left for music');
});

test('dialogue lines use the speaker\'s existing track when it is free, and "Ravi 2" when it is taken', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  state.timelineTracks = [...state.timelineTracks, { id: 'a-ravi', type: 'audio', name: 'Ravi', isLocked: false, isMuted: false }];
  state.timelineClips = [...state.timelineClips, { id: 'old', mediaId: 'x', trackId: 'a-ravi', start: 0, end: 4, duration: 4, speed: 1, effect: null }];
  const media = (id: string) => ({ id, type: 'audio', name: id, url: id, duration: 2 }) as any;
  placeDialogue(ctx, [{ media: media('free'), start: 5, track: 'Ravi' }, { media: media('busy'), start: 1, track: 'Ravi' }]);
  const nameOf = (id: string) => state.timelineTracks.find((track: any) => track.id === state.timelineClips.find((clip: any) => clip.mediaId === id).trackId).name;
  assert.equal(nameOf('free'), 'Ravi');
  assert.equal(nameOf('busy'), 'Ravi 2');
});

test('a locked track named after the speaker is never used', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  state.timelineTracks = [...state.timelineTracks, { id: 'a-ravi', type: 'audio', name: 'Ravi', isLocked: true, isMuted: false }];
  const result = placeDialogue(ctx, [{ media: { id: 'm', type: 'audio', name: 'm', url: 'm', duration: 1 } as any, start: 0, track: 'Ravi' }]);
  assert.equal(result.tracksAdded, 1);
  assert.deepEqual(result.tracks, ['Ravi 2']);
  assert.equal(placeDialogue(ctx, []).placed, 0);
});

test('placing a dialogue can change the clips already on the Timeline in the same write', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const result = placeDialogue(
    ctx,
    [{ media: { id: 'd1', type: 'audio', name: 'd1', url: 'd1', duration: 2 } as any, start: 1, track: 'Ravi' }],
    { adjust: (clips) => clips.map((clip) => (clip.id === 'c1' ? { ...clip, volume: 0.2 } : clip)) },
  );
  assert.equal(result.placed, 1);
  assert.equal(result.clipIds.length, 1);
  assert.ok(state.timelineClips.some((clip: any) => clip.id === result.clipIds[0]));
  assert.equal(state.timelineClips.find((clip: any) => clip.id === 'c1').volume, 0.2);
  assert.equal(state.timelineClips.find((clip: any) => clip.id === 'c2').volume, undefined);
  assert.ok(state.timelineClips.some((clip: any) => clip.mediaId === 'd1'));
});

test('lines that replace earlier lines reuse the speaker\'s track instead of adding a second one', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const media = (id: string) => ({ id, type: 'audio', name: id, url: id, duration: 3 }) as any;
  const first = placeDialogue(ctx, [{ media: media('a'), start: 2, track: 'Ravi' }]);
  const earlier = new Set(first.clipIds);
  const second = placeDialogue(ctx, [{ media: media('b'), start: 2, track: 'Ravi' }], { adjust: (clips) => clips.filter((clip) => !earlier.has(clip.id)) });
  assert.equal(second.tracksAdded, 0);
  assert.deepEqual(second.tracks, ['Ravi']);
  assert.equal(state.timelineTracks.filter((track: any) => /^Ravi/.test(track.name || '')).length, 1);
  assert.deepEqual(state.timelineClips.filter((clip: any) => clip.id.startsWith('dlg-')).map((clip: any) => clip.mediaId), ['b']);
});

test('a dialogue line played faster takes less room on the Timeline and keeps its own length as the source', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const media = (id: string, duration: number) => ({ id, type: 'audio', name: id, url: id, duration }) as any;
  placeDialogue(ctx, [
    { media: media('fast', 4.6), start: 1, track: 'Ravi', speed: 1.15 },
    { media: media('normal', 2), start: 5, track: 'Ravi' },
    { media: media('bad', 2), start: 8, track: 'Ravi', speed: 0 },
  ]);
  const clip = (id: string) => state.timelineClips.find((entry: any) => entry.mediaId === id);
  assert.deepEqual([clip('fast').speed, clip('fast').duration, clip('fast').sourceIn, clip('fast').sourceOut, clip('fast').start, Math.round(clip('fast').end * 1000) / 1000], [1.15, 4.6, 0, 4.6, 1, 5]);
  assert.deepEqual([clip('normal').speed, clip('normal').end], [1, 7]);
  assert.equal(clip('bad').speed, 1, 'a speed that is not a speed is 1');
  // The sped-up clip ends at 5.0, so the next line at 5.0 shares its track.
  const nameOf = (id: string) => state.timelineTracks.find((track: any) => track.id === clip(id).trackId).name;
  assert.equal(nameOf('normal'), nameOf('fast'));
});

test('a dialogue line that starts after its quiet start begins that far into its media and takes only what stays', async () => {
  const { placeDialogue } = await import('./cueTimeline.ts');
  const { state, ctx } = makeCtx();
  const media = (id: string, duration: number) => ({ id, type: 'audio', name: `${id}.wav`, url: `data:${id}`, duration }) as any;
  placeDialogue(ctx, [
    { media: media('l1', 3), start: 1, track: 'Ravi', length: 1.86, sourceIn: 0.32 },
    { media: media('l2', 3), start: 3.4, track: 'Ravi', length: 3 },
    { media: media('l3', 2), start: 7, track: 'Ravi', length: 1, sourceIn: Number.NaN },
    { media: media('l4', 2), start: 9, track: 'Ravi', length: 1, sourceIn: -2 },
  ]);
  const added = state.timelineClips.filter((clip: any) => clip.id.startsWith('dlg-'));
  const ms = (value: number) => Math.round(value * 1000) / 1000;
  assert.deepEqual(added.map((clip: any) => [clip.start, ms(clip.end), clip.duration, clip.sourceIn, ms(clip.sourceOut)]), [
    [1, 2.86, 1.86, 0.32, 2.18],
    [3.4, 6.4, 3, 0, 3],
    [7, 8, 1, 0, 1],
    [9, 10, 1, 0, 1],
  ]);
});
