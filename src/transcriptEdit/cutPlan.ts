/**
 * Editing by words: which part of the timeline goes when words, filler words or long pauses are taken out of a clip, and how the timeline
 * closes up behind the cuts. Pure code: the dialog and the agent tools both use it, and one call gives one new list of clips (one undo step).
 *
 * Word times are in the time of the media file. A clip plays the part from `sourceIn` at `speed`, so the place of a word on the timeline is
 * clip.start + (word - sourceIn) / speed. That holds for trimmed, moved and speed-changed clips; a clip with a speed ramp is refused.
 */
import type { MediaItem, SubtitleWordTiming, TimelineClip, TimelineTrack } from '../types';
import { liftRange } from '../workspaces/edit-pro/editOps.ts';

export type Range = { from: number; to: number };
export type CutKind = 'filler' | 'maybe' | 'pause';
/** One thing the "clean up" list offers. Times are source times. */
export type CutSuggestion = Range & { id: string; kind: CutKind; text: string; on: boolean };

const EPS = 1e-6;
const speedOf = (clip: TimelineClip): number => Math.max(0.05, clip.speed || 1);
const inOf = (clip: TimelineClip): number => clip.sourceIn ?? 0;
export const sourceSpan = (clip: TimelineClip): Range => ({ from: inOf(clip), to: inOf(clip) + (clip.end - clip.start) * speedOf(clip) });

/** Why this clip cannot be edited by its words, in words. Empty when it can. */
export const clipProblem = (clip: TimelineClip | undefined, media: MediaItem | undefined, tracks: TimelineTrack[]): string => {
  if (!clip || !media) return 'Choose a clip on the timeline first.';
  if (clip.textConfig || (media.type !== 'video' && media.type !== 'audio')) return 'Only a video or audio clip has spoken words.';
  if (tracks.find((track) => track.id === clip.trackId)?.isLocked) return 'This track is locked. Unlock it first.';
  if (clip.speedRamp) return 'This clip has a speed ramp, so its sound is off and its words have no fixed place. Remove the ramp in the Inspector first.';
  return '';
};

/** Where in `words` the words are that this clip plays. A word that is half outside the clip counts when its middle is inside. */
export const wordsInClip = (words: SubtitleWordTiming[], clip: TimelineClip): { first: number; last: number } => {
  const { from, to } = sourceSpan(clip);
  const inside = (word: SubtitleWordTiming) => { const middle = (word.start + word.end) / 2; return middle >= from && middle < to; };
  const first = words.findIndex(inside);
  let last = first;
  while (first >= 0 && last + 1 < words.length && inside(words[last + 1])) last += 1;
  return { first, last };
};

/** A little air stays in front of the next word, so its first sound is not clipped. */
const LEAD = 0.06;

/**
 * Source ranges for the removed words (places in `words`). A cut runs from the first removed word to just before the next kept word, so the
 * pause in front of the removed words stays and the one behind them goes. A kept word is never cut into.
 */
export const rangesOfWords = (words: SubtitleWordTiming[], removed: Iterable<number>, span: Range): Range[] => {
  const out = new Set(removed);
  const ranges: Range[] = [];
  for (let i = 0; i < words.length; i += 1) {
    if (!out.has(i)) continue;
    let last = i;
    while (out.has(last + 1)) last += 1;
    const next = words[last + 1];
    const before = words[i - 1];
    const from = Math.max(span.from, before ? Math.max(before.end, words[i].start - 0.02) : words[i].start - 0.02);
    // The last words of the clip take the silence behind them along only when nothing is kept there anyway.
    const to = Math.min(span.to, next && next.start < span.to ? Math.max(words[last].end, next.start - LEAD) : words[last].end + 0.05);
    if (to - from > EPS) ranges.push({ from, to });
    i = last;
  }
  return ranges;
};

/** Sounds that are never a word of the sentence. Letters are compared without marks and signs. */
const FILLERS = new Set(['um', 'umm', 'uhm', 'uh', 'uhh', 'erm', 'er', 'eh', 'hmm', 'hm', 'mhm', 'mm', 'mmm', 'ah', 'ahh', 'ähm', 'äh', 'öhm', 'euh',
  'अं', 'अम्म', 'उम्म', 'उम', 'हम्म', 'हम्', 'आं', 'अँ', 'અં', 'અમ્મ', 'ઉમ્મ', 'હમ્મ', 'આં']);
/** Often a filler, sometimes a real word: offered, but not ticked. */
const MAYBE = [['you', 'know'], ['i', 'mean'], ['sort', 'of'], ['kind', 'of'], ['like'], ['basically'], ['actually'], ['literally'], ['मतलब'], ['यानी'], ['वो', 'क्या'], ['મતલબ'], ['એટલે', 'કે']];

/** Marks of Hindi and Gujarati letters stay, signs and capitals go. */
const plain = (word: string): string => word.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

export type CleanOptions = { fillers?: boolean; pauses?: boolean; /** A pause longer than this is offered. */ pauseOver?: number; /** This much of a pause stays. */ pauseKeep?: number };

export const suggestCuts = (words: SubtitleWordTiming[], span: Range, options: CleanOptions = {}): CutSuggestion[] => {
  const { fillers = true, pauses = true, pauseOver = 0.8 } = options;
  const keep = Math.min(options.pauseKeep ?? 0.3, pauseOver);
  const inside = words.map((word, index) => ({ word, index })).filter(({ word }) => { const middle = (word.start + word.end) / 2; return middle >= span.from && middle < span.to; });
  const out: CutSuggestion[] = [];
  if (fillers) {
    for (let i = 0; i < inside.length; i += 1) {
      const { word, index } = inside[i];
      const phrase = FILLERS.has(plain(word.text)) ? 1 : MAYBE.filter((entry) => entry.every((part, n) => inside[i + n] && plain(inside[i + n].word.text) === part)).reduce((longest, entry) => Math.max(longest, entry.length), 0);
      if (!phrase) continue;
      const [range] = rangesOfWords(words, Array.from({ length: phrase }, (_, n) => index + n), span);
      if (range) out.push({ ...range, id: `word-${index}`, kind: FILLERS.has(plain(word.text)) ? 'filler' : 'maybe', on: FILLERS.has(plain(word.text)), text: inside.slice(i, i + phrase).map((entry) => entry.word.text).join(' ') });
      i += phrase - 1;
    }
  }
  if (pauses && inside.length) {
    for (let i = 0; i + 1 < inside.length; i += 1) {
      const from = inside[i].word.end;
      const to = inside[i + 1].word.start;
      if (to - from <= pauseOver) continue;
      // The kept part is shared by both sides of the cut.
      out.push({ from: from + keep / 2, to: to - keep / 2, id: `pause-${inside[i].index}`, kind: 'pause', on: true, text: `${inside[i].word.text} … ${inside[i + 1].word.text}` });
    }
  }
  return out.sort((a, b) => a.from - b.from);
};

/** Sorted, joined where they touch. */
export const joinRanges = (ranges: Range[], gap = 0): Range[] => {
  const out: Range[] = [];
  for (const range of ranges.filter((entry) => entry.to - entry.from > EPS).sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && range.from <= last.to + gap + EPS) last.to = Math.max(last.to, range.to);
    else out.push({ ...range });
  }
  return out;
};

/** The ranges on the timeline, on whole frames, inside the clip. A piece shorter than two frames between two cuts goes too. */
export const timelineRanges = (clip: TimelineClip, ranges: Range[], fps = 24): Range[] => {
  const speed = speedOf(clip);
  const frame = 1 / fps;
  const sliver = 2 * frame;
  const placed = joinRanges(ranges).map(({ from, to }) => {
    const a = clip.start + (from - inOf(clip)) / speed;
    const b = clip.start + (to - inOf(clip)) / speed;
    const start = Math.ceil(a * fps - 1e-4) / fps;
    const end = Math.floor(b * fps + 1e-4) / fps;
    return { from: start - clip.start < sliver ? clip.start : start, to: clip.end - end < sliver ? clip.end : end };
  }).filter(({ from, to }) => to - from >= frame - EPS);
  return joinRanges(placed.map(({ from, to }) => ({ from: Math.max(clip.start, from), to: Math.min(clip.end, to) })), sliver - EPS);
};

/** Where a moment of the timeline is after the ranges were taken out. */
export const afterCuts = (time: number, ranges: Range[]): number => time - ranges.reduce((sum, range) => sum + Math.max(0, Math.min(time, range.to) - range.from), 0);

export type CutOptions = {
  tracks: TimelineTrack[];
  fps?: number;
  /** Titles, captions and later clips on the other tracks keep their place next to the picture. Default on. */
  moveOthers?: boolean;
  makeId: () => string;
};
export type CutResult = { clips: TimelineClip[]; ranges: Range[]; removedSeconds: number; /** The pieces that are left of the clip. */ pieces: string[]; notes: string[] };

const overlaps = (list: TimelineClip[]): number => {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  let count = 0;
  let end = -Infinity;
  for (const clip of sorted) { if (clip.start < end - 0.001) count += 1; end = Math.max(end, clip.end); }
  return count;
};

/** A caption clip that was made from the edited clip loses the words that were cut and moves with the rest. Null when no word is left. */
const cutCaption = (caption: TimelineClip, ranges: Range[]): TimelineClip | null => {
  const segment = caption.subtitleSegment!;
  const base = caption.start - segment.startOffset;
  const gone = (word: SubtitleWordTiming) => { const middle = base + (word.start + word.end) / 2; return ranges.some((range) => middle >= range.from && middle < range.to); };
  const kept = segment.words.filter((word) => !gone(word));
  if (segment.words.length && !kept.length) return null;
  const start = afterCuts(caption.start, ranges);
  if (kept.length === segment.words.length) {
    const end = Math.max(start + 0.1, afterCuts(caption.end, ranges));
    return { ...caption, start, end, sourceIn: 0, sourceOut: end - start, duration: end - start };
  }
  const place = (time: number) => afterCuts(base + time, ranges) - start;
  const words = kept.map((word) => ({ ...word, start: place(word.start), end: Math.max(place(word.start) + 0.02, place(word.end)) }));
  const length = Math.max(0.1, afterCuts(caption.end, ranges) - start);
  // The user may have corrected the text: when it still has one word for each time, the corrected words stay.
  const typed = (caption.textConfig?.content ?? '').split(/\s+/).filter(Boolean);
  const content = typed.length === segment.words.length ? typed.filter((_, i) => !gone(segment.words[i])).join(' ') : kept.map((word) => word.text).join(' ');
  return {
    ...caption, start, end: start + length, sourceIn: 0, sourceOut: length, duration: length,
    ...(caption.textConfig ? { textConfig: { ...caption.textConfig, content } } : {}),
    subtitleSegment: { ...segment, words, startOffset: 0, endOffset: length },
  };
};

/** Takes the source ranges out of the clip and its linked sound, and closes the timeline up. The given list is not changed. */
export const cutRanges = (clips: TimelineClip[], clipId: string, source: Range[], options: CutOptions): CutResult => {
  const clip = clips.find((entry) => entry.id === clipId);
  if (!clip) throw new Error('That clip is not on the timeline any more.');
  const { tracks, fps = 24, moveOthers = true, makeId } = options;
  const locked = new Set(tracks.filter((track) => track.isLocked).map((track) => track.id));
  if (locked.has(clip.trackId)) throw new Error('This track is locked. Unlock it first.');
  if (clip.speedRamp) throw new Error('This clip has a speed ramp. Remove the ramp first.');
  const ranges = timelineRanges(clip, source, fps);
  const notes: string[] = [];
  if (!ranges.length) return { clips, ranges, removedSeconds: 0, pieces: [clipId], notes };

  // The other half of the same recording: same file, on another track, in step with this clip. A longer or shorter half (a J or L cut) counts too.
  const lag = (entry: TimelineClip) => entry.start - inOf(entry) / speedOf(entry);
  const sameFile = clips.filter((entry) => entry.id !== clipId && entry.mediaId === clip.mediaId && entry.trackId !== clip.trackId && !entry.textConfig && entry.end > clip.start + EPS && entry.start < clip.end - EPS);
  const partners = sameFile.filter((entry) => !entry.speedRamp && Math.abs(speedOf(entry) - speedOf(clip)) < 0.001 && Math.abs(lag(entry) - lag(clip)) < 1 / 24);
  const trackName = (id: string) => tracks.find((track) => track.id === id)?.name || 'a track';
  const lockedPartner = partners.find((entry) => locked.has(entry.trackId));
  if (lockedPartner) throw new Error(`The sound or picture that belongs to this clip is on ${trackName(lockedPartner.trackId)}, which is locked. Unlock it first, or the two would go out of step.`);
  if (sameFile.length > partners.length) notes.push('Another piece of the same file lies out of step on another track. Its words were not cut.');

  const cutTracks = new Set([clip.trackId, ...partners.map((entry) => entry.trackId)]);
  const targets = new Set([clipId, ...partners.map((entry) => entry.id)]);
  const pieces: string[] = [];
  const out: TimelineClip[] = [];
  for (const entry of clips) {
    if (!targets.has(entry.id)) { out.push(entry); continue; }
    // From the back to the front, so the times of the parts in front stay right.
    let parts: TimelineClip[] = [entry];
    for (const range of [...ranges].reverse()) parts = liftRange(parts, [entry.trackId], range.from, range.to, { makeId, minLength: 1 / (2 * fps) }).clips;
    parts.sort((a, b) => a.start - b.start);
    parts.forEach((part, i) => {
      const start = afterCuts(part.start, ranges);
      // A transition belongs to the end of the clip, not to every cut inside it.
      out.push({ ...part, start, end: start + (part.end - part.start), ...(i < parts.length - 1 && part.transitionOut ? { transitionOut: undefined } : {}) });
      if (entry.id === clipId) pieces.push(part.id);
    });
  }

  let next: TimelineClip[] = [];
  const isOwnCaption = (entry: TimelineClip) => entry.subtitleSegment?.sourceClipId === clipId && entry.start < clip.end && entry.end > clip.start;
  const produced = new Set(out.filter((entry) => !clips.includes(entry)).map((entry) => entry.id));
  for (const entry of out) {
    if (produced.has(entry.id) || targets.has(entry.id)) next.push(entry);
    else if (cutTracks.has(entry.trackId)) next.push(entry.start >= clip.start - EPS ? shift(entry, ranges) : entry);
    else if (!moveOthers || locked.has(entry.trackId)) next.push(entry);
    else if (isOwnCaption(entry)) { const caption = cutCaption(entry, ranges); if (caption) next.push(caption); } else next.push(entry.start > clip.start + EPS ? shift(entry, ranges) : entry);
  }
  if (moveOthers) {
    for (const track of tracks) {
      if (cutTracks.has(track.id)) continue;
      const before = clips.filter((entry) => entry.trackId === track.id);
      const after = next.filter((entry) => entry.trackId === track.id);
      const moved = before.some((entry) => entry.start > clip.start + EPS);
      if (track.isLocked) { if (moved) notes.push(`${trackName(track.id)} is locked, so its clips did not move.`); continue; }
      // Moving would push a clip into one that runs on (a song under everything): then the whole track stays as it was.
      if (overlaps(after) > overlaps(before)) {
        next = [...next.filter((entry) => entry.trackId !== track.id), ...before];
        notes.push(`${trackName(track.id)} was not moved: its clips would lie on top of each other.`);
      }
    }
  }
  return { clips: next, ranges, removedSeconds: ranges.reduce((sum, range) => sum + range.to - range.from, 0), pieces, notes };
};

const shift = (clip: TimelineClip, ranges: Range[]): TimelineClip => {
  const start = afterCuts(clip.start, ranges);
  return start === clip.start ? clip : { ...clip, start, end: start + (clip.end - clip.start) };
};
