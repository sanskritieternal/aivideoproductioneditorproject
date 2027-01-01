/**
 * Pure DSP math primitives shared by dsp.ts and dialogue.ts (PKG-08).
 * Extracted to eliminate the dsp.ts <-> dialogue.ts module cycle.
 */

import { clamp, type CompressorParams, type EqBand } from '../model.ts';

export type BiquadCoefficients = { b0: number; b1: number; b2: number; a1: number; a2: number };

export const IDENTITY_BIQUAD: BiquadCoefficients = { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };

export const biquadCoefficients = (band: Pick<EqBand, 'type' | 'freq' | 'gainDb' | 'q'>, sampleRate: number): BiquadCoefficients => {
  const nyquist = sampleRate / 2;
  const freq = clamp(band.freq, 10, nyquist * 0.98);
  const q = Math.max(0.05, band.q);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * q);
  const A = Math.pow(10, band.gainDb / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (band.type) {
    case 'highpass':
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case 'lowpass':
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case 'peaking':
      b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
      break;
    case 'lowshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cos + s);
      b1 = 2 * A * ((A - 1) - (A + 1) * cos);
      b2 = A * ((A + 1) - (A - 1) * cos - s);
      a0 = (A + 1) + (A - 1) * cos + s;
      a1 = -2 * ((A - 1) + (A + 1) * cos);
      a2 = (A + 1) + (A - 1) * cos - s;
      break;
    }
    case 'highshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cos + s);
      b1 = -2 * A * ((A - 1) + (A + 1) * cos);
      b2 = A * ((A + 1) + (A - 1) * cos - s);
      a0 = (A + 1) - (A - 1) * cos + s;
      a1 = 2 * ((A - 1) - (A + 1) * cos);
      a2 = (A + 1) - (A - 1) * cos - s;
      break;
    }
    default:
      return IDENTITY_BIQUAD;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
};

/** Magnitude response in dB of a coefficient set at `freq` (used for the EQ curve display and tests). */
export const biquadMagnitudeDb = (c: BiquadCoefficients, freq: number, sampleRate: number): number => {
  const w = (2 * Math.PI * freq) / sampleRate;
  const cos1 = Math.cos(w), sin1 = Math.sin(w), cos2 = Math.cos(2 * w), sin2 = Math.sin(2 * w);
  const nr = c.b0 + c.b1 * cos1 + c.b2 * cos2;
  const ni = -(c.b1 * sin1 + c.b2 * sin2);
  const dr = 1 + c.a1 * cos1 + c.a2 * cos2;
  const di = -(c.a1 * sin1 + c.a2 * sin2);
  const mag = Math.sqrt((nr * nr + ni * ni) / Math.max(1e-30, dr * dr + di * di));
  return 20 * Math.log10(Math.max(1e-12, mag));
};

/** Transposed direct form II, one state pair per channel. */
export class Biquad {
  c: BiquadCoefficients = IDENTITY_BIQUAD;
  private z1 = [0, 0];
  private z2 = [0, 0];

  set(c: BiquadCoefficients): void {
    this.c = c;
  }

  processChannel(data: Float32Array, frames: number, ch: 0 | 1): void {
    const { b0, b1, b2, a1, a2 } = this.c;
    let z1 = this.z1[ch];
    let z2 = this.z2[ch];
    for (let i = 0; i < frames; i++) {
      const x = data[i];
      const y = b0 * x + z1;
      z1 = b1 * x - a1 * y + z2;
      z2 = b2 * x - a2 * y;
      data[i] = y;
    }
    // flush denormals / runaway state after bad input
    this.z1[ch] = Number.isFinite(z1) && Math.abs(z1) > 1e-20 ? z1 : 0;
    this.z2[ch] = Number.isFinite(z2) && Math.abs(z2) > 1e-20 ? z2 : 0;
  }

  reset(): void {
    this.z1 = [0, 0];
    this.z2 = [0, 0];
  }
}

/** Static compressor curve (soft knee), returns gain reduction in dB (≤ 0). */
export const compressorGainDb = (inputDb: number, p: Pick<CompressorParams, 'thresholdDb' | 'ratio' | 'kneeDb'>): number => {
  const over = inputDb - p.thresholdDb;
  const knee = Math.max(0, p.kneeDb);
  const slope = 1 / Math.max(1, p.ratio) - 1;
  if (knee > 0 && Math.abs(over) <= knee / 2) {
    const x = over + knee / 2;
    return (slope * x * x) / (2 * knee);
  }
  return over > 0 ? slope * over : 0;
};
