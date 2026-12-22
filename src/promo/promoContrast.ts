// Promo templates (APP-156, slice B3): the 4.5:1 contrast rule (DESIGN.md) for the text of a template, checked with what the user chose, before an export.
import { fillFields } from './promoRender.ts';
import { counterText } from './promoMotion.ts';
import type { PromoTemplate, PromoValues } from './promoTypes.ts';

const channel = (value: number): number => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

/** #rgb, #rrggbb or #rrggbbaa as [r, g, b], or null when it is not a colour. */
export const parseHex = (value: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1].slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
};

/** WCAG contrast ratio, 1 to 21; null when either colour cannot be read. */
export const contrastRatio = (a: string, b: string): number | null => {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return null;
  const la = 0.2126 * channel(ca[0]) + 0.7152 * channel(ca[1]) + 0.0722 * channel(ca[2]);
  const lb = 0.2126 * channel(cb[0]) + 0.7152 * channel(cb[1]) + 0.0722 * channel(cb[2]);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

export const MIN_CONTRAST = 4.5;

export type ContrastProblem = { scene: number; text: string; foreground: string; background: string; ratio: number };

const contains = (outer: { x: number; y: number; w: number; h: number }, inner: { x: number; y: number; w: number; h: number }) =>
  outer.x <= inner.x + 0.001 && outer.y <= inner.y + 0.001 && outer.x + outer.w >= inner.x + inner.w - 0.001 && outer.y + outer.h >= inner.y + inner.h - 0.001;

/**
 * Every text layer against what it sits on: the nearest shape below it in its scene that holds the whole text box, else the background of its scene
 * (or the template's). Text over a picture cannot be judged from the colours, so a text box that meets an image layer is not checked.
 */
export const checkContrast = (template: PromoTemplate, values: PromoValues): ContrastProblem[] => {
  const problems: ContrastProblem[] = [];
  template.scenes.forEach((scene, sceneIndex) => {
    scene.layers.forEach((layer, index) => {
      if (layer.kind !== 'text' && layer.kind !== 'counter' && !(layer.kind === 'chart' && (layer.labels?.length || layer.showValues))) return;
      const text = layer;
      const words = (layer.kind === 'counter' ? counterText(layer, 1) : layer.kind === 'chart' ? layer.labels?.join(', ') || 'Values of the chart' : fillFields(layer.text, values)).trim();
      if (!words) return;
      const below = scene.layers.slice(0, index);
      const shape = [...below].reverse().find((other) => other.kind === 'shape' && contains(other, text));
      if (!layer.paper && !shape && below.some((other) => other.kind === 'image' && !(other.x >= text.x + text.w || other.x + other.w <= text.x || other.y >= text.y + text.h || other.y + other.h <= text.y))) return;
      const background = fillFields(layer.paper ? layer.paper.color ?? '#FFFFFF' : shape && shape.kind === 'shape' ? shape.color : scene.background ?? template.background, values);
      const foreground = fillFields(layer.kind === 'chart' ? layer.labelColor ?? '#FFFFFF' : layer.color, values);
      const ratio = contrastRatio(foreground, background);
      if (ratio !== null && ratio < MIN_CONTRAST) problems.push({ scene: sceneIndex, text: words.slice(0, 40), foreground, background, ratio: Math.round(ratio * 100) / 100 });
    });
  });
  return problems;
};

/** One plain sentence per problem, for the page. */
export const describeContrast = (problems: ContrastProblem[]): string[] =>
  problems.map((p) => `"${p.text}" is ${p.foreground} on ${p.background}: contrast ${p.ratio}:1, it needs ${MIN_CONTRAST}:1. Choose a lighter or darker colour.`);
