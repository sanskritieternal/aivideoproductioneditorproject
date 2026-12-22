/**
 * Beats and sections of a song, on this computer. The beats come from the Sound page (beats.ts). A section begins where the sound changes for a
 * longer time: every beat gets a picture of its tones and its loudness, and a border is a place where the bars before are alike, the bars after are
 * alike, and the two are not (J. Foote, "Automatic audio segmentation using a measure of audio novelty", 2000).
 */
import { fft } from '../multicam/align.ts';
import { findBeats } from '../workspaces/sound-pro/beats.ts';

export type SongSection = {
  id: string;
  from: number;
  to: number;
  name: string;
  /** 0 (the quietest part of the song) to 1 (the loudest). */
  energy: number;
  /** Sections with the same letter sound alike. */
  group: string;
};
export type SongAnalysis = {
  seconds: number;
  bpm: number | null;
  /** The beats, from the start of the song to its end. When no beat was found: every half second. */
  beats: number[];
  beatFound: boolean;
  sections: SongSection[];
};

const RATE = 11025;
const FRAME = 2048;
const HOP = 1024;
const BANDS = [60, 150, 300, 600, 1200, 2400, 5000];

const monoAt = (source: { channels: Float32Array[]; sampleRate: number }): Float32Array => {
  const step = source.sampleRate / RATE;
  const length = source.channels[0]?.length ?? 0;
  const out = new Float32Array(Math.floor(length / step));
  for (let i = 0; i < out.length; i += 1) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (const channel of source.channels) for (let j = a; j < b; j += 1) sum += channel[j];
    out[i] = sum / ((b - a) * source.channels.length);
  }
  return out;
};

/** For each stretch between two times: 12 tones, 6 loudness bands, and the loudness as a whole (dB). */
const describe = (mono: Float32Array, times: number[], end: number): { features: number[][]; loud: number[] } => {
  const window = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME));
  const tone = Array.from({ length: FRAME / 2 }, (_, k) => { const hz = (k * RATE) / FRAME; return hz >= 100 && hz <= 2500 ? ((Math.round(12 * Math.log2(hz / 440)) % 12) + 12) % 12 : -1; });
  const band = Array.from({ length: FRAME / 2 }, (_, k) => { const hz = (k * RATE) / FRAME; return BANDS.findIndex((top, i) => i > 0 && hz < top && hz >= BANDS[i - 1]) - 1; });
  const frames = Math.max(0, Math.floor((mono.length - FRAME) / HOP) + 1);
  const rows: number[][] = [];
  for (let f = 0; f < frames; f += 1) {
    const re = new Float64Array(FRAME);
    const im = new Float64Array(FRAME);
    for (let i = 0; i < FRAME; i += 1) re[i] = mono[f * HOP + i] * window[i];
    fft(re, im, false);
    const row = new Array<number>(18).fill(0);
    for (let k = 1; k < FRAME / 2; k += 1) {
      const power = re[k] * re[k] + im[k] * im[k];
      if (tone[k] >= 0) row[tone[k]] += Math.sqrt(power);
      if (band[k] >= 0) row[12 + band[k]] += power;
    }
    rows.push(row);
  }
  const features: number[][] = [];
  const loud: number[] = [];
  times.forEach((from, i) => {
    const to = times[i + 1] ?? end;
    const a = Math.min(Math.max(0, frames - 1), Math.max(0, Math.round((from * RATE - FRAME / 2) / HOP)));
    const b = Math.min(frames, Math.max(a + 1, Math.round((to * RATE - FRAME / 2) / HOP)));
    const sum = new Array<number>(18).fill(0);
    for (let f = a; f < b; f += 1) for (let n = 0; n < 18; n += 1) sum[n] += (rows[f]?.[n] ?? 0) / (b - a);
    const tones = sum.slice(0, 12);
    const size = Math.hypot(...tones) || 1;
    features.push([...tones.map((value) => value / size), ...sum.slice(12).map((value) => Math.log10(value + 1e-6))]);
    let power = 0;
    const x = Math.max(0, Math.round(from * RATE));
    const y = Math.min(mono.length, Math.round(to * RATE));
    for (let n = x; n < y; n += 1) power += mono[n] * mono[n];
    loud.push(10 * Math.log10(power / Math.max(1, y - x) + 1e-8));
  });
  // Loudness bands on one scale with the tones.
  for (let n = 12; n < 18; n += 1) {
    const mean = features.reduce((sum, row) => sum + row[n], 0) / Math.max(1, features.length);
    const spread = Math.sqrt(features.reduce((sum, row) => sum + (row[n] - mean) ** 2, 0) / Math.max(1, features.length)) || 1;
    for (const row of features) row[n] = (0.35 * (row[n] - mean)) / Math.max(spread, 0.15);
  }
  return { features, loud };
};

const apart = (a: number[], b: number[]) => Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0));
const meanOf = (rows: number[][]): number[] => rows[0].map((_, n) => rows.reduce((sum, row) => sum + row[n], 0) / rows.length);

/** Beats from the first moment to the last: the row is carried on into a quiet start and end. */
const fullRow = (beats: number[], seconds: number): number[] => {
  const gap = (beats[beats.length - 1] - beats[0]) / (beats.length - 1);
  const row = [...beats];
  while (row[0] - gap > 0.05) row.unshift(row[0] - gap);
  while (row[row.length - 1] + gap < seconds - 0.05) row.push(row[row.length - 1] + gap);
  return row;
};

const NAMES = ['quiet', 'medium', 'strong'];
export const strengthOf = (energy: number): string => NAMES[energy < 0.4 ? 0 : energy < 0.75 ? 1 : 2];

/** Names the user can change: the first and the last quiet part, and a letter for parts that sound alike. */
const nameSections = (sections: SongSection[]): SongSection[] => sections.map((section, i) => ({
  ...section,
  name: i === 0 && sections.length > 2 && section.energy < 0.6 ? 'Start' : i === sections.length - 1 && sections.length > 2 && section.energy < 0.6 ? 'End' : `Part ${section.group}`,
}));

export const analyseSong = (source: { channels: Float32Array[]; sampleRate: number }): SongAnalysis => {
  const seconds = (source.channels[0]?.length ?? 0) / source.sampleRate;
  if (!(seconds >= 5)) throw new Error('The song is too short. It needs at least 5 seconds.');
  const mono = monoAt(source);
  const found = findBeats({ channels: [mono], sampleRate: RATE });
  const beatFound = found.beats.length > 3;
  const beats = beatFound ? fullRow(found.beats, seconds) : Array.from({ length: Math.floor(seconds * 2) }, (_, i) => i / 2);
  const { features, loud } = describe(mono, beats, seconds);

  // How well each beat works as a border, looking 16 beats to each side.
  const reach = 16;
  const shortest = 12;
  const novelty = beats.map((_, i) => {
    const a = Math.max(0, i - reach);
    const b = Math.min(beats.length, i + reach);
    if (i - a < 6 || b - i < 6) return 0;
    let inside = 0;
    let insideWeight = 0;
    let across = 0;
    let acrossWeight = 0;
    for (let x = a; x < b; x += 1) for (let y = x + 1; y < b; y += 1) {
      const weight = Math.exp(-(((x - i) ** 2 + (y - i) ** 2) / (2 * (reach / 2) ** 2)));
      const distance = apart(features[x], features[y]);
      if (x < i && y >= i) { across += weight * distance; acrossWeight += weight; } else { inside += weight * distance; insideWeight += weight; }
    }
    return across / acrossWeight - inside / insideWeight;
  });
  const mean = novelty.reduce((sum, value) => sum + value, 0) / Math.max(1, novelty.length);
  const spread = Math.sqrt(novelty.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, novelty.length));
  const picked: number[] = [];
  for (const i of novelty.map((_, n) => n).sort((a, b) => novelty[b] - novelty[a])) {
    if (novelty[i] < Math.max(0.12, mean + 0.6 * spread)) break;
    if (picked.every((other) => Math.abs(other - i) >= shortest) && beats[i] > 4 && seconds - beats[i] > 4) picked.push(i);
  }
  const borders = [0, ...picked.sort((a, b) => a - b)];

  const low = Math.min(...loud.map((value) => Math.max(value, -60)));
  const groups: Array<{ letter: string; mean: number[] }> = [];
  const levels = borders.map((from, n) => { const part = loud.slice(from, borders[n + 1] ?? beats.length); return part.reduce((sum, value) => sum + Math.max(value, -60), 0) / part.length; });
  const top = Math.max(...levels);
  const floor = Math.min(Math.max(low, top - 18), ...levels);
  const sections = borders.map((from, n): SongSection => {
    const to = borders[n + 1] ?? beats.length;
    const middle = meanOf(features.slice(from, to));
    let group = groups.find((entry) => apart(entry.mean, middle) < 0.38);
    if (!group) { group = { letter: String.fromCharCode(65 + Math.min(25, groups.length)), mean: middle }; groups.push(group); }
    return { id: `section-${n + 1}`, from: n === 0 ? 0 : beats[from], to: n === borders.length - 1 ? seconds : beats[to], name: '', energy: top - floor < 2 ? 0.6 : Math.round(((levels[n] - floor) / (top - floor)) * 100) / 100, group: group.letter };
  });
  return { seconds, bpm: beatFound ? found.bpm : null, beats, beatFound, sections: nameSections(sections) };
};

/** Two sections become one, or one becomes two at the beat nearest to `at`. */
export const joinWithNext = (sections: SongSection[], id: string): SongSection[] => {
  const i = sections.findIndex((section) => section.id === id);
  return i < 0 || i === sections.length - 1 ? sections : [...sections.slice(0, i), { ...sections[i], to: sections[i + 1].to, energy: Math.max(sections[i].energy, sections[i + 1].energy) }, ...sections.slice(i + 2)];
};
export const splitSection = (sections: SongSection[], at: number, beats: number[]): SongSection[] => {
  const cut = beats.reduce((best, beat) => (Math.abs(beat - at) < Math.abs(best - at) ? beat : best), beats[0]);
  const i = sections.findIndex((section) => cut > section.from + 1 && cut < section.to - 1);
  if (i < 0) return sections;
  const section = sections[i];
  return [...sections.slice(0, i), { ...section, to: cut }, { ...section, id: `${section.id}-${Math.round(cut * 100)}`, from: cut }, ...sections.slice(i + 1)];
};
