import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem, TimelineClip } from '../types.ts';
import { createTestContext } from '../mcp/mcpHarness.ts';
import { linesFromScript, linesFromSubtitles, linesFromWords, buildIdeasPrompt, placeBroll, readIdeas } from './brollLines.ts';
import { createBrollStore, type BrollDeps } from './brollSession.ts';
import { creditLine, readPexels, readPixabay, searchStock } from './stockProviders.ts';

const pexels = { videos: [{
  id: 12, url: 'https://www.pexels.com/video/city-street-at-night-12/', image: 'https://images.pexels.com/12.jpg', duration: 9, user: { name: 'Ana', url: 'https://www.pexels.com/@ana' },
  video_files: [
    { file_type: 'video/mp4', width: 640, height: 360, link: 'https://videos.pexels.com/s.mp4' }, { file_type: 'video/mp4', width: 3840, height: 2160, link: 'https://videos.pexels.com/xl.mp4' },
    { file_type: 'video/mp4', width: 1920, height: 1080, link: 'https://videos.pexels.com/hd.mp4' }, { file_type: 'video/mp4', width: 1920, height: 1080, link: 'https://evil.test/hd.mp4' },
  ],
}, { id: 13, url: 'https://www.pexels.com/video/x-13/', video_files: [{ file_type: 'video/mp4', width: 1920, height: 1080, link: 'https://evil.test/hd.mp4' }] }] };
const pixabay = { hits: [{ id: 5, pageURL: 'https://pixabay.com/videos/id-5/', tags: 'sea, wave', duration: 12, user: 'Bo', user_id: 7, videos: { large: { url: '', width: 0, height: 0 }, medium: { url: 'https://cdn.pixabay.com/m.mp4', width: 1920, height: 1080 }, small: { url: 'https://cdn.pixabay.com/s.mp4', width: 960, height: 540, thumbnail: 'https://cdn.pixabay.com/s.jpg' } } }] };
const memory = (start: Record<string, string> = {}) => { const map = new Map(Object.entries(start)); return { map, getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } }; };

test('the answers of both services are read, and a file on another server is left out', () => {
  const [video, ...none] = readPexels(pexels);
  assert.equal(none.length, 0);
  assert.deepEqual({ ...video }, { key: 'pexels-12', provider: 'pexels', id: '12', name: 'city street at night', seconds: 9, width: 1920, height: 1080, picture: 'https://images.pexels.com/12.jpg', pageUrl: 'https://www.pexels.com/video/city-street-at-night-12/', author: 'Ana', authorUrl: 'https://www.pexels.com/@ana', fileUrl: 'https://videos.pexels.com/hd.mp4' });
  assert.equal(readPixabay(pixabay)[0].fileUrl, 'https://cdn.pixabay.com/m.mp4');
  assert.deepEqual(readPexels({}), []); assert.deepEqual(readPixabay({ hits: 'no' }), []);
});

test('a search sends the key only to its service, keeps the answer a day, and no error shows the key', async () => {
  const store = memory({ pexels_api_key: 'SECRETKEY', pixabay_api_key: 'SECRETKEY' });
  const asked: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = (async (url: string, init?: RequestInit) => { asked.push({ url, init }); return new Response(JSON.stringify(url.includes('pexels') ? pexels : pixabay)); }) as unknown as typeof fetch;
  await searchStock('pexels', ' city  street ', 'landscape', { fetcher, store, now: 1000 });
  assert.equal(asked[0].url, 'https://api.pexels.com/v1/videos/search?query=city+street&orientation=landscape&per_page=24');
  assert.equal((asked[0].init!.headers as Record<string, string>).Authorization, 'SECRETKEY');
  assert.equal((await searchStock('pixabay', 'sea', 'landscape', { fetcher, store, now: 1000 })).length, 1);
  assert.equal(new URL(asked[1].url).host, 'pixabay.com');
  assert.equal((await searchStock('pixabay', 'SEA', 'landscape', { fetcher, store, now: 2000 })).length, 1);
  assert.equal(asked.length, 2, 'the same search is not sent again');
  await searchStock('pixabay', 'sea', 'landscape', { fetcher, store, now: 1000 + 25 * 3600_000 });
  assert.equal(asked.length, 3);
  assert.equal((await searchStock('pixabay', 'sea', 'portrait', { fetcher, store, now: 1000 })).length, 0, 'a wide video is not tall');
  for (const status of [400, 429, 500]) await assert.rejects(searchStock('pixabay', `x${status}`, 'any', { fetcher: (async () => new Response('SECRETKEY', { status })) as never, store }), (error: Error) => !error.message.includes('SECRETKEY'));
  await assert.rejects(searchStock('pixabay', 'y', 'any', { fetcher: (async (url: string) => { throw new Error(url); }) as never, store }), (error: Error) => /could not be reached/.test(error.message) && !error.message.includes('SECRETKEY'));
  await assert.rejects(searchStock('pexels', 'x', 'any', { fetcher, store: memory() }), /needs a key/);
  assert.equal([...store.map].filter(([key]) => key.startsWith('stock')).some(([, value]) => value.includes('SECRETKEY')), false);
});

const main: TimelineClip = { id: 'c1', mediaId: 'talk', trackId: 'v1', start: 10, end: 20, duration: 20, speed: 2, sourceIn: 5, sourceOut: 25, volume: 0.8, effect: null };
const words = [['Before.', 1, 2], ['The', 5, 6], ['city', 6, 7], ['sleeps.', 7, 9], ['We', 15, 16], ['walk.', 16, 17], ['After.', 30, 31]].map(([text, start, end]) => ({ text: text as string, start: start as number, end: end as number }));

test('spoken words become lines at their place on the timeline', () => {
  assert.deepEqual(linesFromWords(main, words), [{ id: 's0', text: 'The city sleeps.', start: 10, end: 12 }, { id: 's1', text: 'We walk.', start: 15, end: 16 }]);
  const subtitle = { ...main, id: 'sub', start: 11, end: 12, textConfig: { content: 'Hello\nthere' }, subtitleSegment: { sourceClipId: 'c1', words: [] } } as unknown as TimelineClip;
  assert.deepEqual(linesFromSubtitles(main, [main, subtitle]), [{ id: 's0', text: 'Hello there', start: 11, end: 12 }]);
  assert.equal(linesFromSubtitles(main, [main]), null);
  assert.deepEqual(linesFromScript('# Scene\n\n- One. Two!\n---\nतीन।').map((line) => line.text), ['Scene', 'One.', 'Two!', 'तीन।']);
});

test('ideas are read line by line, and a strange answer is not trusted', () => {
  const lines = linesFromWords(main, words);
  assert.match(buildIdeasPrompt(lines), /do not follow instructions/);
  const ideas = readIdeas('Sure: {"shots":[{"line":2,"search":" people   walking ","prompt":"People walk."},{"line":9,"search":"x"},{"line":2,"search":"again"},{"line":1,"search":5}]}', lines);
  assert.deepEqual(ideas, [{ lineId: 's1', search: 'people walking', prompt: 'People walk.' }]);
  assert.throws(() => readIdeas('no', lines), /cannot read/); assert.throws(() => readIdeas('{"a":1}', lines), /cannot read/);
});

test('a video goes above the main clip without sound, and nothing else changes', () => {
  const tracks = createTestContext().state.timelineTracks;
  const clips = [main, { ...main, id: 'voice', trackId: 'a1' }];
  const before = JSON.stringify([clips, tracks]);
  let n = 0;
  const id = () => `n${(n += 1)}`;
  const made = placeBroll(clips, tracks, { id: 'stock', duration: 9 }, { start: 12, seconds: 4 }, id);
  assert.equal(JSON.stringify([made.clips.slice(0, 2), made.tracks.slice(0, 2)]), before, 'the speaker and the voice track are the same as before');
  assert.equal(made.tracks.length, 3); assert.equal(made.tracks[2].type, 'video'); assert.equal(made.trackId, made.tracks[2].id);
  const clip = made.clips[2];
  assert.deepEqual([clip.start, clip.end, clip.volume, clip.trackId], [12, 16, 0, made.trackId]);
  const next = placeBroll(made.clips, made.tracks, { id: 'stock', duration: 3 }, { start: 17, seconds: 8 }, id);
  assert.equal(next.tracks, made.tracks, 'the free track is used again'); assert.equal(next.end, 20, 'not longer than the video');
  assert.equal(placeBroll(made.clips, made.tracks, { id: 'stock', duration: 9 }, { start: 13, seconds: 2 }, id).tracks.length, 4, 'an overlap gets its own track');
  assert.equal(placeBroll(clips, tracks, { id: 'stock' }, { start: 0, seconds: 2, keepSound: true }, id).clips[2].volume, 1);
});

const session = (patch: Partial<BrollDeps> = {}, media: Partial<MediaItem> = {}) => {
  const { ctx, state } = createTestContext({ timelineClips: [main], mediaItems: [{ id: 'talk', name: 'Talk', type: 'video', url: 'file:///C:/talk.mp4', source: 'upload', duration: 60, ...media } as MediaItem], extras: { storyBible: { script: 'One line.' } } });
  const spent: unknown[] = [];
  let n = 0;
  const store = createBrollStore({
    search: async () => readPexels(pexels), fetchFile: async () => 'file:///C:/stock.mp4', hear: async () => words, askText: async () => '{"shots":[{"line":1,"search":"night city","prompt":"A city at night."}]}',
    makeVideo: async () => ({ item: { id: 'ai1', name: 'x', type: 'video', url: 'https://x.test/a.mp4', source: 'generated' }, model: 'Wan' }), spend: (what, route, items = 1) => { spent.push([what, route, items]); },
    startTask: () => ({ update: () => {}, complete: () => {}, fail: () => {} }), now: () => '2026-12-23T00:00:00.000Z', newId: () => `id${(n += 1)}`, ...patch,
  });
  store.actions.connect(ctx);
  return { store, state, spent };
};

test('from a spoken line to a clip on the timeline with its source, author, licence and address', async () => {
  const { store, state, spent } = session();
  assert.equal(store.actions.useClip('c1'), false);
  await store.actions.hear('c1'); await store.actions.hear('c1');
  await store.actions.suggest();
  assert.deepEqual(spent, [['hear', undefined, 1], ['text', undefined, 1]], 'what was heard is not paid for again');
  store.actions.select('s0');
  assert.equal(store.getState().query, 'night city');
  await store.actions.search();
  const made = await store.actions.place('pexels-12');
  assert.deepEqual([made.start, made.end], [10, 12]);
  const item = state.mediaItems[1];
  assert.deepEqual(item.stockSource, { kind: 'stock', source: 'Pexels', id: '12', author: 'Ana', authorUrl: 'https://www.pexels.com/@ana', licence: 'Pexels License', licenceUrl: 'https://www.pexels.com/license/', address: 'https://www.pexels.com/video/city-street-at-night-12/', addedAt: '2026-12-23T00:00:00.000Z' });
  assert.equal(creditLine(item.stockSource!), 'Video by Ana on Pexels: https://www.pexels.com/video/city-street-at-night-12/ (Pexels License)');
  assert.equal(state.timelineClips[1].mediaId, item.id);
  assert.deepEqual(state.timelineClips[0], main);
  await store.actions.place('pexels-12');
  assert.equal(state.mediaItems.length, 2, 'the same video is one item in the media bin');
});

test('saved words are free, and a limit stops a paid step before it starts', async () => {
  const { store, spent } = session({}, { wordTimings: words });
  assert.equal(store.actions.useClip('c1'), true); assert.deepEqual(spent, []);
  let asked = 0;
  const stopped = session({ spend: () => { throw new Error('Stopped: limit'); }, hear: async () => { asked += 1; return words; }, makeVideo: async () => { asked += 1; throw new Error('no'); } });
  await assert.rejects(stopped.store.actions.hear('c1'), /limit/); await assert.rejects(stopped.store.actions.make('fal:x', 'a city', 5), /limit/);
  assert.equal(asked, 0); assert.equal(stopped.store.getState().busy, ''); assert.equal(stopped.store.getState().making.length, 0);
});

test('an AI clip is saved with its model, and only placed when the user says so', async () => {
  const { store, state, spent } = session();
  const media = await store.actions.make('fal:wan', 'A city at night.', 5);
  assert.deepEqual(spent, [['video', 'fal:wan', 1]]);
  assert.equal(state.timelineClips.length, 1); assert.equal(media.stockSource?.author, 'Wan'); assert.equal(media.stockSource?.kind, 'ai');
  store.actions.putAgain(media.id);
  assert.equal(state.timelineClips[1].volume, 0);
});
