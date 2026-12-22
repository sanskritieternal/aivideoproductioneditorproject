/**
 * Beat markers for the Sound page (plan 103, IMP-06). Runs on this computer, no provider.
 *
 * How: loudness jumps in the low and the high band give an onset curve; its autocorrelation gives the tempo; dynamic
 * programming then picks the row of beats that best fits both (D. Ellis, "Beat Tracking by Dynamic Programming", 2007).
 */
import { addMarker, type SequenceMarker } from '../edit-pro/markers.ts';

const FRAMES_PER_SECOND = 100;
const MIN_BPM = 60;
const MAX_BPM = 180;
/** Below this the onsets do not repeat (speech, rain, a drone): no beats are better than invented ones. */
const MIN_REPEAT = 0.15;

const onsetCurve = (channels: Float32Array[], sampleRate: number, from: number, to: number): Float64Array => {
  const hop = sampleRate / FRAMES_PER_SECOND;
  const frames = Math.max(0, Math.floor((to - from) / hop));
  const raw = new Float64Array(frames);
  const smooth = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate);
  let low = 0;
  // before the file there is silence; before a trimmed part, the moment just ahead of it: so a beat right at the start counts
  let before: [number, number] = [0, 0];
  for (let f = from >= hop ? -1 : 0; f < frames; f++) {
    const start = from + Math.round(f * hop);
    const end = Math.min(to, from + Math.round((f + 1) * hop));
    let lowSum = 0;
    let highSum = 0;
    for (let i = start; i < end; i++) {
      let x = 0;
      for (const channel of channels) x += channel[i] ?? 0;
      x /= channels.length;
      low += smooth * (x - low);
      lowSum += low * low;
      highSum += (x - low) * (x - low);
    }
    const n = Math.max(1, end - start);
    const now: [number, number] = [Math.log1p((1000 * lowSum) / n), Math.log1p((1000 * highSum) / n)];
    if (f >= 0) raw[f] = Math.max(0, now[0] - before[0]) + Math.max(0, now[1] - before[1]);
    before = now;
  }
  const curve = new Float64Array(frames);
  let mean = 0;
  for (let f = 0; f < frames; f++) { curve[f] = ((raw[f - 1] ?? 0) + 2 * raw[f] + (raw[f + 1] ?? 0)) / 4; mean += curve[f] / frames; }
  let power = 0;
  for (let f = 0; f < frames; f++) { curve[f] -= mean; power += (curve[f] * curve[f]) / frames; }
  const spread = Math.sqrt(power);
  if (spread < 1e-6) return new Float64Array(0);
  for (let f = 0; f < frames; f++) curve[f] /= spread;
  return curve;
};

export type BeatResult = { bpm: number | null; /** Seconds from the start of the audio. */ beats: number[] };

/** Finds the beats of decoded audio, or of its part [fromSec, toSec). */
export const findBeats = (source: { channels: Float32Array[]; sampleRate: number }, fromSec = 0, toSec = Infinity): BeatResult => {
  const none: BeatResult = { bpm: null, beats: [] };
  const length = source.channels[0]?.length ?? 0;
  const from = Math.max(0, Math.round(fromSec * source.sampleRate));
  const to = Math.min(length, Number.isFinite(toSec) ? Math.round(toSec * source.sampleRate) : length);
  const curve = onsetCurve(source.channels, source.sampleRate, from, to);
  const longest = Math.round((60 * FRAMES_PER_SECOND) / MIN_BPM);
  if (curve.length < longest * 3) return none;

  let period = 0;
  let bestScore = 0;
  let repeat = 0;
  for (let lag = Math.round((60 * FRAMES_PER_SECOND) / MAX_BPM); lag <= longest; lag++) {
    let sum = 0;
    for (let f = lag; f < curve.length; f++) sum += curve[f] * curve[f - lag];
    sum /= curve.length - lag;
    // a beat, its half and its double all repeat; people tap near 120
    const score = sum * Math.exp(-0.5 * (Math.log2((60 * FRAMES_PER_SECOND) / lag / 120) / 0.9) ** 2);
    if (score > bestScore) { bestScore = score; period = lag; repeat = sum; }
  }
  if (!period || repeat < MIN_REPEAT) return none;

  const total = Float64Array.from(curve);
  const back = new Int32Array(curve.length).fill(-1);
  for (let f = 0; f < curve.length; f++) {
    let best = 0;
    for (let gap = Math.round(period / 2); gap <= period * 2 && gap <= f; gap++) {
      const score = total[f - gap] - 100 * Math.log(gap / period) ** 2;
      if (score > best) { best = score; back[f] = f - gap; }
    }
    total[f] += best;
  }
  let at = curve.length - 1;
  for (let f = Math.max(0, curve.length - period); f < curve.length; f++) if (total[f] > total[at]) at = f;
  const frames: number[] = [];
  for (; at >= 0; at = back[at]) frames.unshift(at);
  // the row runs on through a silent start or end: cut it there
  const heard = (f: number) => Math.max(...[-2, -1, 0, 1, 2].map((d) => curve[f + d] ?? -1)) > 0.5;
  while (frames.length && !heard(frames[0])) frames.shift();
  while (frames.length && !heard(frames[frames.length - 1])) frames.pop();
  if (frames.length < 3) return none;
  const bpm = (60 * FRAMES_PER_SECOND * (frames.length - 1)) / (frames[frames.length - 1] - frames[0]);
  return { bpm: Math.round(bpm * 10) / 10, beats: frames.map((f) => from / source.sampleRate + f / FRAMES_PER_SECOND) };
};

export type BeatClip = { start: number; end: number; speed?: number; sourceIn?: number; sourceOut?: number; duration?: number };

/** The part of the audio file that the clip plays. */
export const clipSourceRange = (clip: BeatClip): [number, number] => {
  const from = clip.sourceIn ?? 0;
  return [from, clip.sourceOut ?? from + (clip.end - clip.start) * (clip.speed || 1)];
};

/** Audio-file times to timeline times, only those inside the clip; `every` 4 keeps each fourth beat. */
export const beatsOnTimeline = (clip: BeatClip, beats: number[], every = 1): number[] =>
  beats.filter((_, index) => index % Math.max(1, every) === 0)
    .map((time) => clip.start + (time - (clip.sourceIn ?? 0)) / (clip.speed || 1))
    .filter((time) => time >= clip.start && time < clip.end);

export const BEAT_MARKER_NAME = 'Beat';
const BEAT_MARKER_COLOR = 'cyan';
export const isBeatMarker = (marker: SequenceMarker): boolean => marker.name === BEAT_MARKER_NAME && marker.color === BEAT_MARKER_COLOR;

/** Adds one marker per time; a frame that already has a marker keeps it. */
export const addBeatMarkers = (markers: SequenceMarker[], times: number[], fps: number): { markers: SequenceMarker[]; added: number } => {
  let added = 0;
  let next = markers;
  for (const time of times) {
    const result = addMarker(next, time, { fps, name: BEAT_MARKER_NAME, color: BEAT_MARKER_COLOR });
    next = result.markers;
    if (result.created) added += 1;
  }
  return { markers: next, added };
};

/** Takes away beat markers only. A marker that was renamed or recoloured stays. */
export const removeBeatMarkers = (markers: SequenceMarker[]): SequenceMarker[] => markers.filter((marker) => !isBeatMarker(marker));
