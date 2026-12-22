/**
 * Movement for promo layers (plan 103, ADD-04): when a layer is on screen, how it comes in and leaves, key frames, masks, letters that arrive one after
 * the other, counters and charts. Pure maths: a layer and a time in, numbers out. promoRender.ts draws with them, on the page and in the export.
 * Nothing here is random: paper edges and small turns come from a seed, so the same data always gives the same picture.
 */
import type { PromoChartLayer, PromoCounterLayer, PromoEase, PromoLayer, PromoLetters, PromoMoveName, PromoScene } from './promoTypes.ts';

export const PROMO_EASES: PromoEase[] = ['linear', 'in', 'out', 'inOut', 'back', 'bounce'];
export const PROMO_MOVES: PromoMoveName[] = ['fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'zoom', 'pop', 'spin', 'drop'];

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export const ease = (name: PromoEase | undefined, at: number): number => {
  const t = clamp01(at);
  switch (name) {
    case 'linear': return t;
    case 'in': return t * t * t;
    case 'inOut': return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    case 'back': return t === 0 || t === 1 ? t : 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
    case 'bounce': {
      const n = 7.5625, d = 2.75;
      if (t < 1 / d) return n * t * t;
      if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75;
      if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375;
      return n * (t - 2.625 / d) ** 2 + 0.984375;
    }
    default: return 1 - (1 - t) ** 3;
  }
};

/** The time a layer is on screen, in seconds of the whole video. `start` and `end` of a layer count from the start of its scene. */
export const layerWindow = (layer: Pick<PromoLayer, 'start' | 'end'>, scene: Pick<PromoScene, 'start' | 'end'>): { start: number; end: number } => ({
  start: Math.min(scene.end, scene.start + (layer.start ?? 0)),
  end: layer.end === undefined ? scene.end : Math.min(scene.end, scene.start + layer.end),
});

/** x and y in percent of the picture, scale 1 = as drawn, rotate in degrees, alpha 0 to 1. */
export type PromoPose = { x: number; y: number; scale: number; rotate: number; alpha: number };
export const REST: PromoPose = { x: 0, y: 0, scale: 1, rotate: 0, alpha: 1 };

/** Where a layer is before it comes in (or after it has left) for each named move. */
const AWAY: Record<PromoMoveName, Partial<PromoPose>> = {
  fade: { alpha: 0 },
  // Named by the way the layer travels when it comes in.
  'slide-left': { x: 30, alpha: 0 }, 'slide-right': { x: -30, alpha: 0 }, 'slide-up': { y: 18, alpha: 0 }, 'slide-down': { y: -18, alpha: 0 },
  zoom: { scale: 0.6, alpha: 0 }, pop: { scale: 0 }, spin: { rotate: -120, scale: 0.3, alpha: 0 }, drop: { y: -110 },
};
const DEFAULT_EASE: Partial<Record<PromoMoveName, PromoEase>> = { pop: 'back', drop: 'bounce' };

const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const between = (from: PromoPose, to: PromoPose, part: number): PromoPose => ({
  x: mix(from.x, to.x, part), y: mix(from.y, to.y, part), scale: Math.max(0, mix(from.scale, to.scale, part)), rotate: mix(from.rotate, to.rotate, part), alpha: clamp01(mix(from.alpha, to.alpha, part)),
});

/** The pose from the key frames. A key with a time below 0 counts back from the end of the layer. A value left out of a key stays as it was. */
const poseFromKeys = (layer: PromoLayer, at: number, length: number): PromoPose => {
  if (!layer.keys?.length) return REST;
  const keys = layer.keys.map((key) => ({ ...key, at: Math.max(0, key.at < 0 ? length + key.at : key.at) })).sort((a, b) => a.at - b.at);
  let pose = REST;
  const poses = keys.map((key) => { pose = { x: key.x ?? pose.x, y: key.y ?? pose.y, scale: key.scale ?? pose.scale, rotate: key.rotate ?? pose.rotate, alpha: key.alpha ?? pose.alpha }; return pose; });
  const next = keys.findIndex((key) => key.at > at);
  if (next === 0) return poses[0];
  if (next < 0) return poses[poses.length - 1];
  const span = keys[next].at - keys[next - 1].at;
  return between(poses[next - 1], poses[next], span > 0 ? ease(keys[next].ease ?? 'inOut', (at - keys[next - 1].at) / span) : 1);
};

/** Where a layer is at time t: its own turn, its key frames, and its way in and out. */
export const layerPose = (layer: PromoLayer, scene: Pick<PromoScene, 'start' | 'end'>, t: number): PromoPose => {
  const { start, end } = layerWindow(layer, scene);
  const length = Math.max(0, end - start);
  const base = poseFromKeys(layer, t - start, length);
  let pose: PromoPose = { ...base, rotate: base.rotate + (layer.rotate ?? 0) };
  const enter = layer.enter ? Math.min(layer.enter.seconds, length) : 0;
  const exit = layer.exit ? Math.min(layer.exit.seconds, length - enter) : 0;
  const add = (move: PromoMoveName, part: number) => {
    const away = AWAY[move];
    const left = 1 - part;
    pose = { x: pose.x + (away.x ?? 0) * left, y: pose.y + (away.y ?? 0) * left, scale: Math.max(0, pose.scale * mix(away.scale ?? 1, 1, part)), rotate: pose.rotate + (away.rotate ?? 0) * left, alpha: clamp01(pose.alpha * mix(away.alpha ?? 1, 1, part)) };
  };
  if (layer.enter && enter > 0 && t < start + enter) add(layer.enter.move, ease(layer.enter.ease ?? DEFAULT_EASE[layer.enter.move], (t - start) / enter));
  if (layer.exit && exit > 0 && t > end - exit) add(layer.exit.move, 1 - ease(layer.exit.ease ?? 'in', (t - (end - exit)) / exit));
  return pose;
};

/** How much of a mask is open at time t: 0 closed, 1 open. */
export const maskOpen = (layer: PromoLayer, scene: Pick<PromoScene, 'start' | 'end'>, t: number): number => {
  const reveal = layer.mask?.reveal;
  if (!reveal) return 1;
  return ease(reveal.ease, (t - layerWindow(layer, scene).start - (reveal.delay ?? 0)) / Math.max(0.001, reveal.seconds));
};

/** Seconds a growing layer (chart, counter) needs, and how far it is at time t. */
export const growth = (layer: PromoChartLayer | PromoCounterLayer, scene: Pick<PromoScene, 'start' | 'end'>, t: number): number => {
  const seconds = layer.seconds ?? 1.2;
  return seconds <= 0 ? 1 : ease(layer.ease, (t - layerWindow(layer, scene).start) / seconds);
};

/** A number as people write it: 1,234,567 or, in India, 12,34,567. */
export const groupDigits = (value: number, decimals = 0, grouping: PromoCounterLayer['grouping'] = 'western'): string => {
  const sign = value < 0 ? '-' : '';
  const [whole, part] = Math.abs(value).toFixed(decimals).split('.');
  let grouped = whole;
  if (grouping === 'western') grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  else if (grouping === 'indian' && whole.length > 3) grouped = `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`;
  return `${Number(value.toFixed(decimals)) === 0 ? '' : sign}${grouped}${part ? `.${part}` : ''}`;
};
export const counterText = (layer: PromoCounterLayer, part: number): string =>
  `${layer.prefix ?? ''}${groupDigits(mix(layer.from ?? 0, layer.to, part), layer.decimals ?? 0, layer.grouping)}${layer.suffix ?? ''}`;

/**
 * The letters a person sees. In Hindi and Gujarati a letter with its vowel sign, and letters joined by a virama, are one piece: cut inside, they would
 * change their shape while the text arrives.
 */
export const splitLetters = (text: string): string[] => {
  const Segmenter = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  const raw = Segmenter ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (piece) => piece.segment) : Array.from(text);
  const out: string[] = [];
  for (const piece of raw) {
    const last = out[out.length - 1];
    if (last && (/[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u200D]$/.test(last) || /^[\u0900-\u0903\u093A-\u094F\u0962\u0963\u0A81-\u0A83\u0ABC\u0ABE-\u0ACD\u200C\u200D]/.test(piece)) && !/^\s/.test(piece)) out[out.length - 1] = last + piece;
    else out.push(piece);
  }
  return out;
};

export type LetterPiece = { text: string; /** What stands before it on the line. */ before: string; line: number; order: number };
/** The lines of a text cut into the pieces that arrive one after the other. */
export const letterPieces = (lines: string[], by: PromoLetters['by']): LetterPiece[] => {
  const pieces: LetterPiece[] = [];
  let order = 0;
  lines.forEach((line, index) => {
    let before = '';
    for (const text of by === 'line' ? [line] : by === 'word' ? line.match(/\S+\s*/g) ?? [] : splitLetters(line)) {
      pieces.push({ text, before, line: index, order });
      before += text;
      if (text.trim()) order += 1;
    }
  });
  return pieces;
};
/** How far piece number `order` is at `at` seconds after the layer came on: 0 not there, 1 in its place. */
export const letterPart = (letters: PromoLetters, order: number, at: number): number => {
  const since = at - order * letters.each;
  if (letters.move === 'type') return since >= 0 ? 1 : 0;
  return ease(letters.move === 'pop' ? 'back' : 'out', since / 0.35);
};

/** A steady stream of numbers from 0 to 1 for a seed. */
export const seeded = (seed: number): (() => number) => {
  let state = (Math.imul(Math.floor(seed) || 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let z = state; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
};

/** The outline of a piece of paper around a box: straight cuts that are a little off, or a torn edge. Pixels. */
export const paperEdge = (box: { x: number; y: number; w: number; h: number }, edge: 'cut' | 'torn', seed: number, rough: number): Array<[number, number]> => {
  const next = seeded(seed);
  const off = () => (next() - 0.5) * 2 * rough;
  const corners: Array<[number, number]> = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]].map(([x, y]) => [x + off(), y + off()]);
  if (edge === 'cut') return corners;
  const points: Array<[number, number]> = [];
  corners.forEach(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % 4];
    // The number of teeth follows the shape, not the pixels, so a small preview and the full video have the same edge.
    const steps = Math.max(6, Math.round((Math.hypot(x2 - x, y2 - y) / Math.max(1, rough)) * 0.7));
    for (let k = 0; k < Math.min(steps, 160); k += 1) { const part = k / Math.min(steps, 160); points.push([mix(x, x2, part) + off() * 0.6, mix(y, y2, part) + off() * 0.6]); }
  });
  return points;
};

/** The time a stop-motion look draws: it holds each picture for a few frames. */
export const steppedTime = (t: number, stepFps?: number): number => (stepFps && stepFps > 0 ? Math.floor(t * stepFps + 1e-6) / stepFps : t);
