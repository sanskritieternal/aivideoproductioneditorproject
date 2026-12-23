import test from 'node:test';
import assert from 'node:assert/strict';

import { guessLines, linesFromFile, linesFromHeard, linesIn, lyricClips, readLyrics, setLineTime, tapLine } from './lyrics.ts';
import { buildShotPrompt, clock, cutShots, joinShot, parseShotReply, splitShot, videoClips, SHORTEST_SHOT } from './shotPlan.ts';
import { analyseSong, joinWithNext, splitSection } from './songSections.ts';

const RATE = 22050;
/** A made-up song: a kick on every beat, chords of its own for every part, and louder choruses. */
const song = (parts: Array<{ bars: number; notes: number[]; level: number; bass?: boolean }>, bpm = 120) => {
  const beat = 60 / bpm;
  const total = parts.reduce((sum, part) => sum + part.bars * 4, 0) * beat;
  const data = new Float32Array(Math.round(total * RATE));
  let start = 0;
  const borders: number[] = [];
  let seed = 7;
  const noise = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 1073741824 - 1; };
  for (const part of parts) {
    const length = part.bars * 4 * beat;
    for (let i = Math.round(start * RATE); i < Math.min(data.length, Math.round((start + length) * RATE)); i += 1) {
      const t = i / RATE;
      const inBeat = (t % beat);
      let value = 0;
      for (const hz of part.notes) value += Math.sin(2 * Math.PI * hz * t) / part.notes.length;
      value = value * 0.35 + Math.exp(-inBeat * 30) * Math.sin(2 * Math.PI * 70 * inBeat) * 0.7 + Math.exp(-inBeat * 60) * noise() * 0.3;
      if (part.bass) value += 0.4 * Math.sin(2 * Math.PI * 110 * t) + 0.12 * noise();
      data[i] = value * part.level;
    }
    start += length;
    borders.push(start);
  }
  return { channels: [data], sampleRate: RATE, borders: borders.slice(0, -1), seconds: total, beat };
};
const VERSE = { notes: [262, 330, 392], level: 0.35 };
const CHORUS = { notes: [349, 440, 523], level: 0.9, bass: true };

test('beats and sections: the borders are where the music changes, on a beat, and alike parts get one letter', () => {
  const made = song([{ bars: 8, ...VERSE }, { bars: 8, ...CHORUS }, { bars: 8, ...VERSE }, { bars: 8, ...CHORUS }]);
  const found = analyseSong(made);
  assert.ok(found.beatFound);
  assert.ok(Math.abs((found.bpm ?? 0) - 120) < 1, `bpm ${found.bpm}`);
  assert.equal(found.sections.length, 4, JSON.stringify(found.sections));
  made.borders.forEach((border, i) => assert.ok(Math.abs(found.sections[i + 1].from - border) <= 0.55, `${found.sections[i + 1].from} for ${border}`));
  assert.equal(found.sections[0].group, found.sections[2].group);
  assert.equal(found.sections[1].group, found.sections[3].group);
  assert.notEqual(found.sections[0].group, found.sections[1].group);
  assert.ok(found.sections[1].energy > 0.8 && found.sections[0].energy < 0.4);
  assert.equal(found.sections[3].to, found.seconds);
  assert.ok(found.beats[0] < 0.55 && found.seconds - found.beats[found.beats.length - 1] < 0.6);
});

test('a song with no beat and no change is one section on half seconds; a very short one is refused', () => {
  const data = Float32Array.from({ length: RATE * 20 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE));
  const found = analyseSong({ channels: [data], sampleRate: RATE });
  assert.equal(found.sections.length, 1);
  if (!found.beatFound) assert.equal(found.bpm, null);
  assert.throws(() => analyseSong({ channels: [new Float32Array(RATE)], sampleRate: RATE }), /too short/);
});

const analysis = { seconds: 32, bpm: 120, beatFound: true, beats: Array.from({ length: 64 }, (_, i) => i / 2), sections: [{ id: 'a', from: 0, to: 16, name: 'Verse', energy: 0.2, group: 'A' }, { id: 'b', from: 16, to: 32, name: 'Chorus', energy: 1, group: 'B' }] };

test('every cut is on a beat, there is no hole, sections begin with a cut, and strong music cuts faster', () => {
  for (const pace of ['calm', 'normal', 'fast'] as const) {
    const shots = cutShots(analysis, analysis.sections, pace);
    assert.equal(shots[0].from, 0);
    assert.equal(shots[shots.length - 1].to, 32);
    shots.forEach((shot, i) => { assert.ok(analysis.beats.includes(shot.from)); assert.ok(shot.to - shot.from >= SHORTEST_SHOT); if (i) assert.equal(shot.from, shots[i - 1].to); });
    assert.ok(shots.some((shot) => shot.from === 16));
  }
  const normal = cutShots(analysis, analysis.sections, 'normal');
  assert.ok(normal.filter((shot) => shot.from >= 16).length > normal.filter((shot) => shot.from < 16).length);
  const joined = joinShot(normal, normal[0].id);
  assert.equal(joined.length, normal.length - 1);
  assert.equal(joined[0].to, normal[1].to);
  const split = splitShot(joined, joined[0].id, analysis.beats);
  assert.equal(split.length, normal.length);
  assert.ok(analysis.beats.includes(split[1].from));
  assert.equal(new Set(split.map((shot) => shot.id)).size, split.length);
  assert.equal(splitSection(analysis.sections, 8.2, analysis.beats)[1].from, 8);
  assert.equal(joinWithNext(analysis.sections, 'a').length, 1);
});

test('lyrics: headings, LRC times, song facts, and Hindi and Gujarati words are kept as they are', () => {
  const plain = readLyrics('[Verse 1]\nपहली किरण आई\n\nChorus:\nગુજરાતી ગીત ગાઓ\n(Bridge)\nSing it');
  assert.deepEqual(plain, [{ text: 'पहली किरण आई', part: 'Verse 1' }, { text: 'ગુજરાતી ગીત ગાઓ', part: 'Chorus' }, { text: 'Sing it', part: 'Bridge' }]);
  const lrc = readLyrics('[ar:Someone]\n[ti:Song]\n[00:12.50]दूसरी पंक्ति\n[00:04.00][00:20.00]Again');
  assert.deepEqual(lrc.map((line) => [line.at, line.text]), [[4, 'Again'], [12.5, 'दूसरी पंक्ति'], [20, 'Again']]);
  const lines = linesFromFile(lrc, 30)!;
  assert.deepEqual(lines.map((line) => [line.from, line.to]), [[4, 12], [12.5, 20], [20, 28]]);
  assert.equal(linesFromFile(plain, 30), null);
});

test('heard words give the lines their times; without lyrics the heard words become lines; a guess says it is one', () => {
  const heard = ['पहली', 'किरण', 'आई', 'गाओ', 'मेरे', 'साथ'].map((text, i) => ({ text, start: 3 + i * 0.5 + (i > 2 ? 4 : 0), end: 3.4 + i * 0.5 + (i > 2 ? 4 : 0) }));
  const placed = linesFromHeard(readLyrics('पहली किरण आई\nगाओ मेरे साथ'), heard, 20);
  assert.equal(placed.matched, 6);
  assert.deepEqual(placed.lines.map((line) => [line.from, line.how]), [[3, 'heard'], [8.5, 'heard']]);
  assert.ok(placed.lines[0].to <= 8.5);
  assert.ok(linesFromHeard([], heard, 20).lines.length >= 1);
  const guess = guessLines(readLyrics('one two\nthree four five'), analysis.sections, 32);
  assert.ok(guess.every((line) => line.how === 'estimated' && line.to > line.from && line.to <= 32));
  assert.ok(guess[1].from >= guess[0].to);
  const moved = setLineTime(guess, guess[1].id, { from: 20 });
  assert.equal(moved[1].from, 20);
  assert.equal(moved[1].how, 'hand');
  assert.ok(moved[1].words[0].start >= 20);
  const tapped = tapLine(guess, guess[1].id, guess[0].from + 1);
  assert.equal(tapped[0].to, guess[0].from + 1);
  assert.equal(linesIn(guess, 0, 32).length, 2);
});

test('lyric clips are ordinary caption clips: never over each other, words unchanged', () => {
  const lines = linesFromFile(readLyrics('[00:01.00]एक\n[00:02.00]બે\n[00:03.00]three'), 10)!;
  let n = 0;
  const clips = lyricClips(lines, { at: 5, trackId: 't', mediaId: 'm', songClipId: 's', fps: 25, makeId: () => `c${(n += 1)}` });
  assert.deepEqual(clips.map((clip) => [clip.start, clip.textConfig?.content]), [[6, 'एक'], [7, 'બે'], [8, 'three']]);
  clips.slice(1).forEach((clip, i) => assert.ok(clips[i].end <= clip.start));
  assert.ok(clips.every((clip) => clip.subtitleSegment?.sourceClipId === 's'));
});

test('the request holds the lyrics of each shot and the cast; the answer is read safely', () => {
  const shots = cutShots(analysis, analysis.sections, 'normal');
  const lines = linesFromFile(readLyrics('[00:01.00]पहली किरण'), 32)!;
  const prompt = buildShotPrompt(shots, shots, { songName: 'Dawn', wish: 'A village by the river', cast: ['Meera'], sections: analysis.sections, lines, bpm: 120 });
  assert.match(prompt, /पहली किरण/);
  assert.match(prompt, /village by the river/);
  assert.match(prompt, /"Meera"/);
  const reply = parseShotReply('Here you go: {"shots":[{"id":"shot-1","prompt":"Wide shot of a river","characters":["meera","Stranger"]},{"id":"nope","prompt":"x"},{"id":"shot-2"}]}', shots, ['Meera']);
  assert.deepEqual([...reply.keys()], ['shot-1']);
  assert.deepEqual(reply.get('shot-1')?.characters, ['Meera']);
  assert.throws(() => parseShotReply('Sorry', shots, []), /right form/);
  assert.throws(() => parseShotReply('{"shots":[]}', shots, []), /no shots/);
  assert.equal(clock(65.25), '1:05.2');
});

test('the film: picture clips edge to edge on the beat, the song once, model sound off, short films slowed down and never more than half speed', () => {
  const shots = cutShots(analysis, analysis.sections, 'normal');
  const files = shots.map((shot, i) => ({ ...shot, file: i === 2 ? undefined : { mediaId: `m${i}`, type: (i === 1 ? 'image' : 'video') as 'image' | 'video', seconds: i === 0 ? (shot.to - shot.from) * 0.75 : i === 3 ? 0.5 : 20 } }));
  let n = 0;
  const film = videoClips(files, { mediaId: 'song', seconds: 32 }, { at: 10, videoTrackId: 'v', audioTrackId: 'a', fps: 25, makeId: () => `c${(n += 1)}` });
  assert.deepEqual([film.missing, film.slowed, film.short], [1, 2, 1]);
  assert.deepEqual([film.clips[0].trackId, film.clips[0].start, film.clips[0].end, film.clips[0].volume], ['a', 10, 42, 1]);
  assert.equal(film.clips[1].speed, 0.75);
  assert.equal(film.clips[1].volume, 0);
  assert.equal(film.clips[2].start, film.clips[1].end);
  for (const clip of film.clips.slice(1)) assert.ok(Math.abs(clip.start * 25 - Math.round(clip.start * 25)) < 1e-6 && clip.speed >= 0.5);
});
