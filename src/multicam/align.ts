/**
 * Multicam: finds how far apart two recordings of the same event began, from their sound, on this computer.
 *
 * How: every recording becomes a curve of how loud it is, 100 times a second, with slow changes taken out, so a near and a far microphone look
 * alike. The two curves are laid over each other at every possible shift (cross-correlation with an FFT); the shift where they agree best is the
 * offset. How sure it is comes from two numbers: how much they agree there, and how much better that is than the next best place.
 */
export const CURVE_RATE = 100;

export type Curve = Float32Array;
export type Match = {
  /** Seconds from the start of the first recording to the start of the second. Negative: the second one began earlier. */
  offset: number;
  /** 0 to 1: how alike the two curves are at this offset. */
  likeness: number;
  /** How many times better than the next best place. */
  lead: number;
  sure: 'sure' | 'check' | 'unsure';
};

/** Collects the loudness of a recording that comes in parts. */
export const createLoudness = () => {
  const values: number[] = [];
  return {
    add: (source: { channels: Float32Array[]; sampleRate: number }, start: number) => {
      const hop = source.sampleRate / CURVE_RATE;
      const length = source.channels[0]?.length ?? 0;
      const first = Math.round(start * CURVE_RATE);
      for (let f = 0; f * hop < length; f += 1) {
        const from = Math.round(f * hop);
        const to = Math.min(length, Math.round((f + 1) * hop));
        let sum = 0;
        for (const channel of source.channels) for (let i = from; i < to; i += 1) sum += channel[i] * channel[i];
        values[first + f] = Math.log10(sum / Math.max(1, (to - from) * source.channels.length) + 1e-7);
      }
    },
    curve: (): Curve => toCurve(Float32Array.from(values, (value) => value ?? -7)),
  };
};

/** Takes out what changes slowly (distance, level) and brings the rest to one size. A recording without any change gives an empty curve. */
export const toCurve = (loudness: Float32Array): Curve => {
  const half = CURVE_RATE;
  const sums = new Float64Array(loudness.length + 1);
  for (let i = 0; i < loudness.length; i += 1) sums[i + 1] = sums[i] + loudness[i];
  const out = new Float32Array(loudness.length);
  let power = 0;
  for (let i = 0; i < loudness.length; i += 1) {
    const a = Math.max(0, i - half);
    const b = Math.min(loudness.length, i + half + 1);
    out[i] = loudness[i] - (sums[b] - sums[a]) / (b - a);
    power += out[i] * out[i];
  }
  const spread = Math.sqrt(power / Math.max(1, loudness.length));
  if (spread < 1e-3) return new Float32Array(0);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.max(-3, Math.min(3, out[i] / spread));
  return out;
};

export const fft = (re: Float64Array, im: Float64Array, inverse: boolean): void => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / size;
    const half = size >> 1;
    const cos = new Float64Array(half);
    const sin = new Float64Array(half);
    for (let k = 0; k < half; k += 1) { cos[k] = Math.cos(angle * k); sin[k] = Math.sin(angle * k); }
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const a = start + k;
        const b = a + half;
        const x = re[b] * cos[k] - im[b] * sin[k];
        const y = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i += 1) { re[i] /= n; im[i] /= n; }
};

/** The shortest shared part that counts: less than this can agree by chance. */
const LEAST_SHARED_SECONDS = 3;

export const matchCurves = (a: Curve, b: Curve): Match | null => {
  const least = LEAST_SHARED_SECONDS * CURVE_RATE;
  if (a.length < least || b.length < least) return null;
  let size = 1;
  while (size < a.length + b.length) size <<= 1;
  const ar = new Float64Array(size); const ai = new Float64Array(size);
  const br = new Float64Array(size); const bi = new Float64Array(size);
  ar.set(a); br.set(b);
  fft(ar, ai, false); fft(br, bi, false);
  for (let i = 0; i < size; i += 1) {
    const re = ar[i] * br[i] + ai[i] * bi[i];
    ai[i] = ai[i] * br[i] - ar[i] * bi[i];
    ar[i] = re;
  }
  fft(ar, ai, true);
  const powerOf = (curve: Curve) => { const sums = new Float64Array(curve.length + 1); for (let i = 0; i < curve.length; i += 1) sums[i + 1] = sums[i] + curve[i] * curve[i]; return sums; };
  const pa = powerOf(a); const pb = powerOf(b);
  const at = (lag: number) => {
    const from = Math.max(0, lag);
    const to = Math.min(a.length, b.length + lag);
    const shared = to - from;
    if (shared < least) return null;
    const power = Math.sqrt((pa[to] - pa[from]) * (pb[to - lag] - pb[from - lag]));
    const likeness = power > 1e-6 ? ar[lag < 0 ? lag + size : lag] / power : 0;
    // A long shared part that agrees says more than a short one.
    return { likeness, score: likeness * Math.sqrt(shared) };
  };
  let best = 0;
  let bestScore = -Infinity;
  for (let lag = -(b.length - least); lag <= a.length - least; lag += 1) { const here = at(lag); if (here && here.score > bestScore) { best = lag; bestScore = here.score; } }
  if (!(bestScore > 0)) return null;
  let second = 0;
  const apart = Math.round(0.4 * CURVE_RATE);
  for (let lag = -(b.length - least); lag <= a.length - least; lag += 1) { if (Math.abs(lag - best) <= apart) continue; const here = at(lag); if (here && here.score > second) second = here.score; }
  const left = at(best - 1)?.score ?? bestScore;
  const right = at(best + 1)?.score ?? bestScore;
  const bend = left - 2 * bestScore + right;
  const between = bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / bend)) : 0;
  const likeness = Math.max(0, Math.min(1, at(best)!.likeness));
  const lead = second > 0 ? bestScore / second : 99;
  return { offset: Math.round(((best + between) / CURVE_RATE) * 1000) / 1000, likeness, lead, sure: likeness >= 0.35 && lead >= 1.5 ? 'sure' : likeness >= 0.15 && lead >= 1.15 ? 'check' : 'unsure' };
};

export const SURE_TEXT: Record<Match['sure'], string> = {
  sure: 'Sure',
  check: 'Probably right. Listen to it.',
  unsure: 'Not sure. Set it by hand.',
};
