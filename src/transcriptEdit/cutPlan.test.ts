import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem, SubtitleWordTiming, TimelineClip, TimelineTrack } from '../types';
import { afterCuts, clipProblem, cutRanges, rangesOfWords, sourceSpan, suggestCuts, timelineRanges, wordsInClip } from './cutPlan.ts';

const track = (id: string, type: 'video' | 'audio' = 'video', isLocked = false) => ({ id, name: id, type, isLocked }) as TimelineTrack;
const tracks = [track('V1'), track('V2'), track('A1', 'audio'), track('A2', 'audio')];
const clip = (id: string, trackId: string, start: number, end: number, extra: Partial<TimelineClip> = {}): TimelineClip => {
  const speed = extra.speed ?? 1;
  const sourceIn = extra.sourceIn ?? 0;
  return { id, mediaId: 'talk', trackId, start, end, speed, sourceIn, sourceOut: sourceIn + (end - start) * speed, duration: (end - start) * speed, effect: null, ...extra } as TimelineClip;
};
const say = (text: string, start = 0, each = 0.5): SubtitleWordTiming[] => text.split(' ').map((word, i) => ({ text: word, start: start + i * each, end: start + i * each + each - 0.1 }));
let n = 0;
const options = { tracks, fps: 25, makeId: () => `new-${(n += 1)}` };
const near = (a: number, b: number, by = 0.041) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);
const noGapOrOverlap = (clips: TimelineClip[], trackId: string) => {
  const list = clips.filter((entry) => entry.trackId === trackId).sort((a, b) => a.start - b.start);
  for (let i = 1; i < list.length; i += 1) assert.ok(Math.abs(list[i].start - list[i - 1].end) < 1e-6, `gap or overlap before ${list[i].id}`);
};

test('deleting words cuts from the first removed word to just before the next kept word, and never into a kept word', () => {
  const words = say('we need more more time today');
  const [range] = rangesOfWords(words, [2], { from: 0, to: 10 });
  assert.ok(range.from >= words[1].end && range.from <= words[2].start);
  assert.ok(range.to >= words[2].end && range.to <= words[3].start);
  assert.equal(rangesOfWords(words, [1, 2, 4], { from: 0, to: 10 }).length, 2);
  assert.deepEqual(rangesOfWords(words, [], { from: 0, to: 10 }), []);
});

test('video and its sound are cut together and the timeline closes up behind them', () => {
  const words = say('one two three four five six seven eight nine ten');
  const list = [clip('v', 'V1', 10, 15), clip('a', 'A1', 10, 15), clip('next', 'V1', 15, 20, { mediaId: 'other' })];
  const result = cutRanges(list, 'v', rangesOfWords(words, [2, 3, 7], sourceSpan(list[0])), options);
  assert.equal(result.ranges.length, 2);
  assert.equal(result.pieces.length, 3);
  noGapOrOverlap(result.clips, 'V1');
  const video = result.clips.filter((entry) => entry.trackId === 'V1' && entry.mediaId === 'talk').sort((a, b) => a.start - b.start);
  const sound = result.clips.filter((entry) => entry.trackId === 'A1').sort((a, b) => a.start - b.start);
  assert.deepEqual(video.map(({ start, end, sourceIn, sourceOut }) => [start, end, sourceIn, sourceOut]), sound.map(({ start, end, sourceIn, sourceOut }) => [start, end, sourceIn, sourceOut]));
  near(result.clips.find((entry) => entry.id === 'next')!.start, 15 - result.removedSeconds, 1e-6);
  assert.equal(list[0].end, 15, 'the given list is not changed');
  assert.equal(new Set(result.clips.map((entry) => entry.id)).size, result.clips.length);
});

test('a trimmed clip that is played at double speed and stands later is cut at the right place', () => {
  const words = say('a b c d e f g h i j k l m n o p', 20, 0.5);
  const v = clip('v', 'V1', 100, 103, { sourceIn: 21, speed: 2 });
  assert.deepEqual(wordsInClip(words, v), { first: 2, last: 13 });
  const result = cutRanges([v], 'v', rangesOfWords(words, [6, 7], sourceSpan(v)), options);
  const [left, right] = result.clips.sort((a, b) => a.start - b.start);
  near(left.sourceOut!, 23, 0.13);
  near(right.sourceIn!, 24, 0.13);
  assert.ok(left.sourceOut! >= words[5].end - 1e-6 && right.sourceIn! <= words[8].start + 1e-6, 'kept words stay whole');
  near(result.removedSeconds, 0.5, 0.081);
  for (const piece of result.clips) near(piece.end - piece.start, (piece.sourceOut! - piece.sourceIn!) / 2, 1e-6);
});

test('titles, captions and later clips move along; a song under everything stays and is not cut', () => {
  const words = say('one two three four five six seven eight nine ten');
  const caption = clip('cap', 'V2', 10, 15, { mediaId: 'text', textConfig: { content: 'one two three four five six seven eight nine ten' } as TimelineClip['textConfig'], subtitleSegment: { groupId: 'g', sourceClipId: 'v', segmentIndex: 0, startOffset: 0, endOffset: 5, words } });
  const list = [clip('v', 'V1', 10, 15), caption, clip('title', 'V2', 16, 18, { mediaId: 'text2' }), clip('song', 'A2', 0, 60, { mediaId: 'song' })];
  const result = cutRanges(list, 'v', rangesOfWords(words, [2, 3], sourceSpan(list[0])), options);
  const by = (id: string) => result.clips.find((entry) => entry.id === id)!;
  assert.equal(by('cap').textConfig!.content, 'one two five six seven eight nine ten');
  assert.equal(by('cap').subtitleSegment!.words.length, 8);
  near(by('cap').subtitleSegment!.words[2].start, 2 - result.removedSeconds, 1e-3);
  near(by('title').start, 16 - result.removedSeconds, 1e-6);
  assert.deepEqual([by('song').start, by('song').end], [0, 60]);
  assert.deepEqual(result.notes, []);
});

test('a track whose clips would run into each other is left alone, and that is said', () => {
  const list = [clip('v', 'V1', 0, 10), clip('long', 'A2', 0, 8, { mediaId: 'x' }), clip('after', 'A2', 8, 12, { mediaId: 'y' })];
  const result = cutRanges(list, 'v', [{ from: 2, to: 4 }], options);
  assert.equal(result.clips.find((entry) => entry.id === 'after')!.start, 8);
  assert.match(result.notes.join(' '), /A2 was not moved/);
});

test('a longer sound half (J cut) stays in step; a locked half stops the cut before anything changes', () => {
  const list = [clip('v', 'V1', 10, 15, { sourceIn: 2 }), clip('a', 'A1', 9, 15, { sourceIn: 1 })];
  const result = cutRanges(list, 'v', [{ from: 4, to: 5 }], options);
  const sound = result.clips.filter((entry) => entry.trackId === 'A1').sort((a, b) => a.start - b.start);
  assert.deepEqual(sound.map(({ start, end, sourceIn }) => [start, end, sourceIn]), [[9, 12, 1], [12, 14, 5]]);
  assert.throws(() => cutRanges(list, 'v', [{ from: 4, to: 5 }], { ...options, tracks: [track('V1'), track('A1', 'audio', true)] }), /locked/);
});

test('a transition stays only at the end of the last piece, and a cut at the very start keeps the clip id', () => {
  const v = clip('v', 'V1', 0, 10, { transitionOut: { type: 'fade' as never, duration: 1 } });
  const parts = cutRanges([v], 'v', [{ from: 3, to: 4 }], options).clips.sort((a, b) => a.start - b.start);
  assert.equal(parts[0].transitionOut, undefined);
  assert.ok(parts[1].transitionOut);
  const start = cutRanges([v], 'v', [{ from: 0, to: 1 }], options);
  assert.deepEqual(start.pieces, ['v']);
  assert.equal(start.clips[0].start, 0);
  assert.equal(start.clips[0].sourceIn, 1);
});

test('fillers and long pauses are listed; doubtful words are offered but not ticked', () => {
  const words: SubtitleWordTiming[] = [
    { text: 'So,', start: 0, end: 0.3 }, { text: 'Um,', start: 0.5, end: 0.8 }, { text: 'you', start: 1, end: 1.1 }, { text: 'know', start: 1.1, end: 1.4 },
    { text: 'हम्म', start: 1.6, end: 1.9 }, { text: 'नमस्ते', start: 2, end: 2.5 }, { text: 'again', start: 5, end: 5.4 }, { text: 'uh', start: 30, end: 30.3 },
  ];
  const list = suggestCuts(words, { from: 0, to: 10 });
  assert.deepEqual(list.map(({ kind, text, on }) => [kind, text, on]), [['filler', 'Um,', true], ['maybe', 'you know', false], ['filler', 'हम्म', true], ['pause', 'नमस्ते … again', true]]);
  const pause = list[3];
  near(pause.to - pause.from, 2.5 - 0.3, 1e-6);
  assert.equal(suggestCuts(words, { from: 0, to: 10 }, { pauses: false, fillers: false }).length, 0);
});

test('a sliver shorter than two frames is not left behind', () => {
  const v = clip('v', 'V1', 0, 4);
  assert.deepEqual(timelineRanges(v, [{ from: 0.03, to: 1 }, { from: 1.03, to: 3.98 }], 25), [{ from: 0, to: 4 }]);
  assert.equal(cutRanges([v], 'v', [{ from: 0, to: 4 }], options).clips.length, 0);
  assert.equal(afterCuts(3, [{ from: 1, to: 2 }]), 2);
});

test('clips that cannot be edited by words say why', () => {
  const media = { id: 'talk', type: 'video' } as MediaItem;
  assert.equal(clipProblem(clip('v', 'V1', 0, 4), media, tracks), '');
  assert.match(clipProblem(clip('v', 'V1', 0, 4, { speedRamp: { from: 1, to: 2, ease: 'linear' } }), media, tracks), /ramp/);
  assert.match(clipProblem(clip('v', 'V1', 0, 4), { ...media, type: 'image' }, tracks), /spoken words/);
  assert.match(clipProblem(clip('v', 'V1', 0, 4), media, [track('V1', 'video', true)]), /locked/);
});
