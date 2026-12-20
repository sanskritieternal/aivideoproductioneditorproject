import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRenderSegments, cachedSegmentAt, segmentStatus, segmentsInRange, hashText, stableStringify, HEAVY_COST } from './renderSegments.ts';

const seq = { width: 1920, height: 1080, fps: 24 };
const tracks = [
    { id: 'v1', type: 'video' as const },
    { id: 'v2', type: 'video' as const },
    { id: 'a1', type: 'audio' as const },
];
const media = [{ id: 'm1', url: 'a.mp4', duration: 10, type: 'video' }, { id: 'm2', url: 'b.mp4', duration: 10, type: 'video' }];
const clip = (id: string, trackId: string, start: number, end: number, extra: Record<string, unknown> = {}) =>
    ({ id, mediaId: id === 'c2' ? 'm2' : 'm1', trackId, start, end, duration: end - start, speed: 1, effect: null, ...extra });
const build = (clips: ReturnType<typeof clip>[], over: Record<string, unknown> = {}) =>
    buildRenderSegments({ clips, tracks, media, sequence: seq, ...over } as never);

test('keys fit the file names of electron/playback-cache.js', () => {
    for (const segment of build([clip('c1', 'v1', 0, 4), clip('c2', 'v2', 2, 6)])) assert.match(segment.key, /^[0-9a-f]{14}-[0-9a-f]{6}$/);
});

test('hash and stable stringify are order independent', () => {
    assert.equal(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }] }), stableStringify({ a: [2, { c: 2, d: 1 }], b: 1 }));
    assert.equal(hashText('x'), hashText('x'));
    assert.notEqual(hashText('x'), hashText('y'));
});

test('cuts where layers change and leaves gaps out', () => {
    const segments = build([clip('c1', 'v1', 0, 4), clip('c2', 'v2', 2, 6), clip('c3', 'v1', 8, 9)]);
    assert.deepEqual(segments.map((s) => [s.start, s.end, s.clipIds.join('+')]), [[0, 2, 'c1'], [2, 4, 'c1+c2'], [4, 6, 'c2'], [8, 9, 'c3']]);
});

test('a single long clip is one section', () => {
    const segments = build([clip('c1', 'v1', 0, 10)]);
    assert.equal(segments.length, 1);
    assert.deepEqual([segments[0].start, segments[0].end], [0, 10]);
});

test('audio-only, disabled and muted-track clips do not make sections', () => {
    assert.equal(build([clip('c1', 'a1', 0, 4)]).length, 0);
    assert.equal(build([clip('c1', 'v1', 0, 4, { disabled: true })]).length, 0);
    const muted = buildRenderSegments({ clips: [clip('c1', 'v1', 0, 4)] as never, tracks: [{ id: 'v1', type: 'video', isMuted: true }], media, sequence: seq });
    assert.equal(muted.length, 0);
});

test('changing one clip changes only the keys of sections it touches', () => {
    const base = [clip('c1', 'v1', 0, 4), clip('c2', 'v2', 2, 6), clip('c3', 'v1', 8, 9)];
    const before = build(base);
    const after = build([base[0], { ...base[1], transform: { scale: 1, opacity: 0.5, position: { x: 0, y: 0 } } }, base[2]] as never);
    assert.equal(before[0].key, after[0].key); // c1 alone
    assert.notEqual(before[1].key, after[1].key); // c1+c2
    assert.notEqual(before[2].key, after[2].key); // c2 alone
    assert.equal(before[3].key, after[3].key); // c3 far away
});

test('moving a clip changes its section keys, the one after it stays', () => {
    const before = build([clip('c1', 'v1', 0, 4), clip('c3', 'v1', 8, 9)]);
    const after = build([clip('c1', 'v1', 0, 5), clip('c3', 'v1', 8, 9)]);
    assert.notEqual(before[0].key, after[0].key);
    assert.equal(before[1].key, after[1].key);
});

test('a new, unknown clip field changes the key by default', () => {
    const before = build([clip('c1', 'v1', 0, 4)]);
    const after = build([clip('c1', 'v1', 0, 4, { someFutureLook: { amount: 3 } })]);
    assert.notEqual(before[0].key, after[0].key);
});

test('volume does not change the picture key', () => {
    const before = build([clip('c1', 'v1', 0, 4)]);
    const after = build([clip('c1', 'v1', 0, 4, { volume: 0.2 })]);
    assert.equal(before[0].key, after[0].key);
});

test('sequence size, frame rate, media file and extra key change the key; solo drops other tracks', () => {
    const base = [clip('c1', 'v1', 0, 4)];
    const key = build(base)[0].key;
    assert.notEqual(key, build(base, { sequence: { ...seq, width: 1280, height: 720 } })[0].key);
    assert.notEqual(key, build(base, { sequence: { ...seq, fps: 30 } })[0].key);
    assert.notEqual(key, build(base, { media: [{ ...media[0], url: 'a-proxy.mp4' }, media[1]] })[0].key);
    assert.notEqual(key, build(base, { extraKey: 'look:warm' })[0].key);
    const solo = buildRenderSegments({
        clips: [clip('c1', 'v1', 0, 4), clip('c2', 'v2', 0, 4)] as never,
        tracks: [{ id: 'v1', type: 'video', isSolo: true }, { id: 'v2', type: 'video' }],
        media,
        sequence: seq,
    });
    assert.deepEqual(solo[0].clipIds, ['c1']);
});

test('a transition window pulls in the clip that starts where the first ends', () => {
    const segments = build([clip('c1', 'v1', 0, 4, { transitionOut: { type: 'crossfade', duration: 1 } }), clip('c2', 'v1', 4, 8)]);
    assert.deepEqual(segments.map((s) => [s.start, s.end, s.clipIds.join('+')]), [[0, 3, 'c1'], [3, 4, 'c1+c2'], [4, 8, 'c2']]);
});

test('a cached section spanning a transition is invalidated when the transition itself changes', () => {
    const base = [clip('c1', 'v1', 0, 4, { transitionOut: { type: 'crossfade', duration: 1 } }), clip('c2', 'v1', 4, 8), clip('c3', 'v1', 20, 24)];
    const before = build(base);
    // The crossing section is the window where both clips draw together.
    const crossing = before.find((s) => s.clipIds.join('+') === 'c1+c2');
    assert.ok(crossing, 'a section spans the transition');
    assert.equal(crossing!.start, 3);
    assert.equal(crossing!.end, 4);

    // Changing only the transition's type, same duration so the section boundaries do not move, still changes its key:
    // the cached render (a crossfade) would otherwise keep being played for what is now a wipe.
    const typeChanged = build([{ ...base[0], transitionOut: { type: 'wipe', duration: 1 } }, base[1], base[2]]);
    const crossingTypeChanged = typeChanged.find((s) => s.start === 3 && s.end === 4);
    assert.ok(crossingTypeChanged);
    assert.notEqual(crossing!.key, crossingTypeChanged!.key, 'a changed transition type must invalidate the crossing section');
    // A section untouched by the transition (c3, far away) keeps its key.
    const farBefore = before.find((s) => s.clipIds.join('+') === 'c3')!;
    const farAfter = typeChanged.find((s) => s.clipIds.join('+') === 'c3')!;
    assert.equal(farBefore.key, farAfter.key);

    // Changing only the transition's duration moves the section boundary, which also changes the crossing key.
    const durationChanged = build([{ ...base[0], transitionOut: { type: 'crossfade', duration: 2 } }, base[1], base[2]]);
    const crossingDurationChanged = durationChanged.find((s) => s.clipIds.join('+') === 'c1+c2');
    assert.ok(crossingDurationChanged);
    assert.notEqual(crossingDurationChanged!.start, crossing!.start, 'a longer transition widens the crossing window');
    assert.notEqual(crossing!.key, crossingDurationChanged!.key);
});

test('weight: effects make a section heavy', () => {
    const light = build([clip('c1', 'v1', 0, 4)])[0];
    assert.equal(light.weight, 'light');
    const heavy = build([clip('c1', 'v1', 0, 4, { fxStack: { effects: [{}, {}] }, chromaKey: { color: '#0f0', tolerance: 0.2 } })])[0];
    assert.equal(heavy.weight, 'heavy');
    assert.ok(heavy.cost >= HEAVY_COST);
});

test('status, range and cached lookup', () => {
    const segments = build([clip('c1', 'v1', 0, 4), clip('c3', 'v1', 8, 9)]);
    const cached = new Set([segments[1].key]);
    assert.equal(segmentStatus(segments[0], cached), 'light');
    assert.equal(segmentStatus(segments[1], cached), 'rendered');
    assert.deepEqual(segmentsInRange(segments, 3, 5).map((s) => s.clipIds[0]), ['c1']);
    assert.equal(segmentsInRange(segments, null, null).length, 2);
    assert.equal(cachedSegmentAt(segments, 8.5, cached)?.clipIds[0], 'c3');
    assert.equal(cachedSegmentAt(segments, 1, cached), null);
    assert.equal(cachedSegmentAt(segments, 9, cached), null);
});
