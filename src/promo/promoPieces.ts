/**
 * The drawings promoRender.ts needs for the newer layers (plan 103, ADD-04): charts, paper edges, cut-out pictures and paper grain. Every size follows the
 * picture, so a small preview and the full video look the same.
 */
import { ease, groupDigits, layerWindow, paperEdge, seeded } from './promoMotion.ts';
import type { PromoChartLayer, PromoPaper, PromoScene } from './promoTypes.ts';

type Box = { x: number; y: number; w: number; h: number };

/** A colour mixed with white. A value that is not a hex colour comes back as it is. */
export const lighter = (colour: string, part: number): string => {
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})/i.exec(colour.trim())?.[1];
  if (!hex) return colour;
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  return `#${[0, 2, 4].map((i) => { const v = parseInt(full.slice(i, i + 2), 16); return Math.round(v + (255 - v) * part).toString(16).padStart(2, '0'); }).join('')}`;
};

const decimalsOf = (value: number): number => Math.min(2, (String(value).split('.')[1] ?? '').length);

export const drawChart = (ctx: CanvasRenderingContext2D, layer: PromoChartLayer, scene: PromoScene, t: number, box: Box, unit: number, font: string, fill: (text: string) => string): void => {
  const count = layer.values.length;
  if (!count) return;
  const seconds = layer.seconds ?? 1.2;
  const raw = seconds <= 0 ? 1 : Math.max(0, Math.min(1, (t - layerWindow(layer, scene).start) / seconds));
  // One value after the other: each starts a little later than the one before it.
  const SPREAD = 0.5;
  const part = (i: number) => ease(layer.ease, raw * (1 + SPREAD) - (count > 1 ? (SPREAD * i) / (count - 1) : 0));
  const colour = fill(layer.color) || '#888888';
  const colourOf = (i: number) => (layer.colors?.length ? fill(layer.colors[Math.min(i, layer.colors.length - 1)]) : layer.chart === 'pie' ? lighter(colour, count > 1 ? (0.65 * i) / (count - 1) : 0) : colour);
  const labelColour = fill(layer.labelColor ?? '#FFFFFF') || '#FFFFFF';
  const size = (layer.size ?? 3.4) * unit;
  const say = (value: number, at: number) => `${layer.prefix ?? ''}${groupDigits(value * at, decimalsOf(value), layer.grouping)}${layer.suffix ?? ''}`;
  const labels = layer.labels ?? [];
  const write = (text: string, x: number, y: number, maxWidth: number, align: CanvasTextAlign = 'center') => {
    if (!text) return;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = labelColour;
    ctx.font = `600 ${size}px ${font}`;
    const wide = ctx.measureText(text).width;
    if (wide > maxWidth) ctx.font = `600 ${(size * maxWidth) / wide}px ${font}`;
    ctx.fillText(text, x, y);
  };

  if (layer.chart === 'pie') {
    const total = layer.values.reduce((sum, value) => sum + Math.max(0, value), 0);
    if (total <= 0) return;
    const legend = labels.length > 0 || layer.showValues;
    const side = legend ? (box.w >= box.h ? Math.min(box.h, box.w * 0.55) : Math.min(box.w, box.h * 0.6)) : Math.min(box.w, box.h);
    const beside = box.w >= box.h;
    const cx = legend && beside ? box.x + side / 2 : box.x + box.w / 2;
    const cy = legend && !beside ? box.y + side / 2 : box.y + box.h / 2;
    const open = ease(layer.ease, raw);
    let from = -Math.PI / 2;
    layer.values.forEach((value, i) => {
      const to = from + (Math.max(0, value) / total) * Math.PI * 2 * open;
      ctx.beginPath();
      ctx.arc(cx, cy, side / 2, from, to);
      ctx.arc(cx, cy, side * 0.28, to, from, true);
      ctx.closePath();
      ctx.fillStyle = colourOf(i);
      ctx.fill();
      from = to;
    });
    if (!legend) return;
    const step = Math.min(size * 1.8, (beside ? box.h : box.h - side) / count);
    const x = beside ? box.x + side + size : box.x;
    const top = beside ? box.y + box.h / 2 - (step * count) / 2 : box.y + side + (box.h - side - step * count) / 2;
    layer.values.forEach((value, i) => {
      const y = top + step * (i + 0.5);
      ctx.fillStyle = colourOf(i);
      ctx.fillRect(x, y - size * 0.4, size * 0.8, size * 0.8);
      write([labels[i], layer.showValues ? say(value, open) : ''].filter(Boolean).join('  '), x + size * 1.3, y + size * 0.35, box.x + box.w - x - size * 1.3, 'left');
    });
    return;
  }

  const below = labels.length ? size * 1.7 : 0;
  const above = layer.showValues ? size * 1.5 : 0;
  const high = Math.max(0, ...layer.values);
  const low = Math.min(0, ...layer.values);
  const range = high - low || 1;
  const area = { top: box.y + above, height: Math.max(1, box.h - above - below) };
  const yOf = (value: number) => area.top + ((high - value) / range) * area.height;
  const zero = yOf(0);
  const slot = box.w / count;

  if (layer.chart === 'bars') {
    const wide = slot * 0.64;
    layer.values.forEach((value, i) => {
      const at = Math.max(0, part(i));
      const y = zero + (yOf(value) - zero) * at;
      const x = box.x + slot * i + (slot - wide) / 2;
      ctx.fillStyle = colourOf(i);
      ctx.fillRect(x, Math.min(y, zero), wide, Math.abs(zero - y));
      if (layer.showValues && at > 0) write(say(value, at), x + wide / 2, value >= 0 ? y - size * 0.45 : y + size * 1.1, slot * 0.96);
      write(labels[i] ?? '', x + wide / 2, box.y + box.h - size * 0.35, slot * 0.94);
    });
    return;
  }

  const points = layer.values.map((value, i) => ({ x: box.x + slot * (i + 0.5), y: yOf(value) }));
  const along = ease(layer.ease ?? 'inOut', raw) * (count - 1);
  ctx.beginPath();
  points.forEach((point, i) => {
    if (i === 0) { ctx.moveTo(point.x, point.y); return; }
    if (along <= i - 1) return;
    const share = Math.min(1, along - (i - 1));
    ctx.lineTo(points[i - 1].x + (point.x - points[i - 1].x) * share, points[i - 1].y + (point.y - points[i - 1].y) * share);
  });
  ctx.strokeStyle = colour;
  ctx.lineWidth = unit * 0.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  points.forEach((point, i) => {
    write(labels[i] ?? '', point.x, box.y + box.h - size * 0.35, slot * 0.94);
    if (raw <= 0 || along < i - 0.001) return;
    ctx.beginPath();
    ctx.arc(point.x, point.y, unit * 1.2, 0, Math.PI * 2);
    ctx.fillStyle = colourOf(i);
    ctx.fill();
    if (layer.showValues) write(say(layer.values[i], 1), point.x, point.y - size * 0.8, slot * 0.96);
  });
};

/**
 * The soft shadow under paper is laid down in thin layers, each a little wider. The canvas's own shadow is not used: the page and the export draw it with
 * a different strength.
 */
const SHADOW = { x: 0.5, y: 0.9, spread: [0.3, 0.7, 1.1, 1.6, 2.2], alpha: 0.075 };

export const paperOutline = (paper: PromoPaper, box: Box, unit: number): Array<[number, number]> => {
  const border = (paper.border ?? 1.4) * unit;
  return paperEdge({ x: box.x - border, y: box.y - border, w: box.w + border * 2, h: box.h + border * 2 }, paper.edge === 'torn' ? 'torn' : 'cut', paper.seed ?? 1, unit * (paper.edge === 'torn' ? 0.9 : 0.6));
};

export const tracePoints = (ctx: CanvasRenderingContext2D, points: Array<[number, number]>) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/** An outline moved away from the middle of its box, and to one side. */
const paperEdgeGrown = (points: Array<[number, number]>, box: Box, by: number, dx: number, dy: number): Array<[number, number]> => {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const [gx, gy] = [1 + by / Math.max(1, box.w / 2), 1 + by / Math.max(1, box.h / 2)];
  return points.map(([x, y]) => [cx + (x - cx) * gx + dx, cy + (y - cy) * gy + dy]);
};

export const drawPaper = (ctx: CanvasRenderingContext2D, paper: PromoPaper, box: Box, unit: number, colour: string): void => {
  const outline = paperOutline(paper, box, unit);
  if (paper.shadow !== false) {
    ctx.save();
    ctx.globalAlpha *= SHADOW.alpha;
    ctx.fillStyle = '#000000';
    ctx.lineJoin = 'round';
    for (const spread of SHADOW.spread) {
      tracePoints(ctx, paperEdgeGrown(outline, box, spread * unit * 0.5, SHADOW.x * unit, SHADOW.y * unit));
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = colour;
  tracePoints(ctx, outline);
  ctx.fill();
};

export type MakeCanvas = (width: number, height: number) => { getContext(kind: '2d'): unknown };
const pageCanvas: MakeCanvas = (width, height) => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas; };
/** The outline of a picture filled with one colour. Kept with its picture, for it is needed for every frame. */
const outlines = new WeakMap<object, Map<string, CanvasImageSource>>();
const outlineOf = (picture: { width: number; height: number }, colour: string, make: MakeCanvas): CanvasImageSource => {
  const known = outlines.get(picture) ?? new Map<string, CanvasImageSource>();
  outlines.set(picture, known);
  const found = known.get(colour);
  if (found) return found;
  const scale = Math.min(1, 1024 / Math.max(picture.width, picture.height));
  const [w, h] = [Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale))];
  const canvas = make(w, h);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(picture as unknown as CanvasImageSource, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, h);
  known.set(colour, canvas as unknown as CanvasImageSource);
  return canvas as unknown as CanvasImageSource;
};

/** An edge of paper around the outline of a cut-out picture (one with a clear background): its outline, laid down in a ring. */
export const drawCutoutEdge = (ctx: CanvasRenderingContext2D, picture: { width: number; height: number }, box: Box, unit: number, border: number, colour: string, shadow: boolean, make: MakeCanvas = pageCanvas): void => {
  const outline = outlineOf(picture, colour, make);
  const lay = (dx: number, dy: number) => ctx.drawImage(outline, box.x + dx, box.y + dy, box.w, box.h);
  if (shadow) {
    const dark = outlineOf(picture, '#000000', make);
    ctx.save();
    ctx.globalAlpha *= 0.035;
    for (const spread of [0.4, 1.1]) for (let i = 0; i < 8; i += 1) { const angle = (i / 8) * Math.PI * 2; const far = border + spread * unit; ctx.drawImage(dark, box.x + SHADOW.x * unit + Math.cos(angle) * far, box.y + SHADOW.y * unit + Math.sin(angle) * far, box.w, box.h); }
    ctx.restore();
  }
  for (let i = 0; i < 20; i += 1) { const angle = (i / 20) * Math.PI * 2; lay(Math.cos(angle) * border, Math.sin(angle) * border); }
};

/** Paper grain: small light and dark specks that do not move. */
export const drawGrain = (ctx: CanvasRenderingContext2D, width: number, height: number): void => {
  const next = seeded(7);
  const unit = Math.min(width, height) / 100;
  ctx.save();
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = next() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)';
    const long = unit * (0.15 + next() * 0.75);
    ctx.fillRect(next() * width, next() * height, long, unit * 0.13);
  }
  ctx.restore();
};
