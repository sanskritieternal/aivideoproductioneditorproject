// The one renderer for promo templates (APP-156, slice B1): a template, what the user typed and a time in, a picture out. The preview draws it on a
// canvas on the page, the export draws it on a canvas in the main process (electron/studio-render.js), so there is one path and no drift.
import { counterText, growth, layerPose, layerWindow, letterPart, letterPieces, maskOpen, steppedTime } from './promoMotion.ts';
import { type MakeCanvas, drawChart, drawCutoutEdge, drawGrain, drawPaper, paperOutline, tracePoints } from './promoPieces.ts';
import type { PromoCounterLayer, PromoImageLayer, PromoLayer, PromoScene, PromoShapeLayer, PromoTemplate, PromoTextLayer, PromoValues } from './promoTypes.ts';

const FIELD = /\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g;

/** Puts what the user typed where a template says {{id}}. A field the user left empty, or that does not exist, gives nothing. */
export const fillFields = (text: string, values: PromoValues): string => text.replace(FIELD, (_all, id: string) => values[id] ?? '');

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** How visible a layer is at time t: 0 outside its scene, 1 in the middle, ramping over the fade times at the ends. */
export const layerAlpha = (layer: PromoLayer, whole: Pick<PromoScene, 'start' | 'end'>, t: number): number => {
  const scene = layerWindow(layer, whole);
  if (!(t >= scene.start && t < scene.end)) return 0;
  const fade = layer.animation;
  if (!fade || fade.type !== 'fade') return 1;
  const length = scene.end - scene.start;
  // The fades share the scene: together they never take more than the scene is long.
  const enter = Math.max(0, Math.min(fade.enter ?? 0, length));
  const exit = Math.max(0, Math.min(fade.exit ?? 0, length - enter));
  const inAlpha = enter > 0 ? clamp01((t - scene.start) / enter) : 1;
  const outAlpha = exit > 0 ? clamp01((scene.end - t) / exit) : 1;
  return Math.min(inAlpha, outAlpha);
};

/**
 * The moment a video that runs longer than its template (a long voice-over) is frozen at: the last moment of the template when its last scene is fully
 * visible, so the layers that fade out at the very end stay on screen instead of fading and popping back.
 */
export const holdTime = (template: Pick<PromoTemplate, 'durationSec' | 'scenes'>): number => {
  let longestExit = 0;
  for (const scene of template.scenes) {
    if (scene.end < template.durationSec - 0.001) continue;
    for (const layer of scene.layers) {
      if (layerWindow(layer, scene).end < scene.end - 0.001) continue;
      longestExit = Math.max(longestExit, layer.animation?.type === 'fade' ? layer.animation.exit ?? 0 : 0, layer.exit?.seconds ?? 0, ...(layer.keys ?? []).map((key) => (key.at < 0 ? -key.at : 0)));
    }
  }
  return Math.max(0, template.durationSec - Math.min(longestExit, template.durationSec) - 0.001);
};

export type ActiveLayer = { layer: PromoLayer; alpha: number; scene: PromoScene };

/** The layers on screen at time t, bottom to top, with how visible each is. Scenes may overlap; the later scene draws over the earlier one. */
export const activeLayers = (template: PromoTemplate, t: number): ActiveLayer[] => {
  const result: ActiveLayer[] = [];
  for (const scene of template.scenes) {
    for (const layer of scene.layers) {
      const alpha = layerAlpha(layer, scene, t);
      if (alpha > 0) result.push({ layer, alpha, scene });
    }
  }
  return result;
};

/** The background at time t: the one of the latest scene that is on screen and has its own, else the template's. */
export const backgroundAt = (template: PromoTemplate, t: number): string => {
  let background = template.background;
  for (const scene of template.scenes) if (scene.background && t >= scene.start && t < scene.end) background = scene.background;
  return background;
};

/** A picture that is ready to draw (an image element on the page, a loaded image in the main process), with its size. */
export type PromoPicture = { width: number; height: number };
export type PromoImages = Record<string, PromoPicture | undefined>;

export type PromoFrameOptions = { template: PromoTemplate; values: PromoValues; t: number; width: number; height: number; /** The pictures the user added, by field id, already decoded. */ images?: PromoImages; /** Makes a canvas for work beside the frame; the page has its own, the export gives the canvas module's. */ makeCanvas?: MakeCanvas };

/**
 * The font stack of a promo's text. The canvas module the export draws with does NOT look for another font when the first one lacks a letter: with
 * "Segoe UI" alone every Hindi letter drew as an empty box (seen 2026-12-03), so the stack names a font for Devanagari. First "Noto Sans Devanagari",
 * the open-licence font the app bundles (resources/fonts/promo; the export registers it with the canvas module, the preview loads it as a FontFace,
 * src/promo/promoFonts.ts), so Hindi looks the same on every computer and in the preview and the export; then the fonts of the system as a fallback
 * should the bundled file be missing: Nirmala UI on Windows, Kohinoor Devanagari and Devanagari Sangam MN on a Mac. A name that is not installed is
 * skipped. Latin letters still come from the first font that has them (Segoe UI, Helvetica Neue, Arial).
 */
export const PROMO_FONT = '"Segoe UI", "Noto Sans Devanagari", "Nirmala UI", "Helvetica Neue", "Kohinoor Devanagari", "Devanagari Sangam MN", Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
const FONT = PROMO_FONT;

/** Greedy line breaking by the width the canvas measures; words are never cut, a line break in the text is kept. */
export const wrapText = (ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxWidth: number): string[] => {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) { lines.push(''); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const next = `${line} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) line = next;
      else { lines.push(line); line = words[i]; }
    }
    lines.push(line);
  }
  return lines;
};

const roundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) => {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
};

const boxOf = (layer: PromoLayer, width: number, height: number) => ({ x: (layer.x / 100) * width, y: (layer.y / 100) * height, w: (layer.w / 100) * width, h: (layer.h / 100) * height });

const drawShape = (ctx: CanvasRenderingContext2D, layer: PromoShapeLayer, values: PromoValues, width: number, height: number) => {
  const unit = Math.min(width, height) / 100;
  ctx.fillStyle = fillFields(layer.color, values) || 'transparent';
  roundedRect(ctx, (layer.x / 100) * width, (layer.y / 100) * height, (layer.w / 100) * width, (layer.h / 100) * height, (layer.radius ?? 0) * unit);
  ctx.fill();
};

const DEVANAGARI = /[\u0900-\u097F]/;
/** The least line height (a multiple of the size) of a text that holds Devanagari letters. */
export const HINDI_MIN_LINE_HEIGHT = 1.4;

/** Where the lines of a text layer go: the same numbers the drawing uses, so a test can measure whether a text fits its box. All in pixels. */
export type TextLayout = { lines: string[]; size: number; step: number; block: number; top: number; x: number; box: { x: number; y: number; w: number; h: number } };

/** Sets the font on the canvas and breaks the layer's text into lines. Null when the text is empty. */
export const layoutText = (ctx: Pick<CanvasRenderingContext2D, 'measureText' | 'font' | 'textAlign' | 'textBaseline'>, layer: PromoTextLayer, values: PromoValues, width: number, height: number): TextLayout | null => {
  const text = fillFields(layer.text, values);
  if (!text.trim()) return null;
  const unit = Math.min(width, height) / 100;
  const size = layer.size * unit;
  const box = { x: (layer.x / 100) * width, y: (layer.y / 100) * height, w: (layer.w / 100) * width, h: (layer.h / 100) * height };
  ctx.font = `${layer.weight ?? 700} ${size}px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  const align = layer.align ?? 'left';
  ctx.textAlign = align;
  const lines = wrapText(ctx, text, box.w);
  // Devanagari letters rise above and hang below the line (the bar over the letters, the marks above and below): at the tight line height a template
  // sets for Latin letters the lines of a Hindi text touch, so a text with Devanagari letters gets at least HINDI_MIN_LINE_HEIGHT.
  const step = size * (DEVANAGARI.test(text) ? Math.max(layer.lineHeight ?? 1.2, HINDI_MIN_LINE_HEIGHT) : (layer.lineHeight ?? 1.2));
  const block = step * lines.length;
  const valign = layer.valign ?? 'top';
  const top = valign === 'middle' ? box.y + (box.h - block) / 2 : valign === 'bottom' ? box.y + box.h - block : box.y;
  const x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
  return { lines, size, step, block, top, x, box };
};

const drawText = (ctx: CanvasRenderingContext2D, layer: PromoTextLayer, values: PromoValues, width: number, height: number, since = Infinity) => {
  const layout = layoutText(ctx, layer, values, width, height);
  if (!layout) return;
  ctx.fillStyle = fillFields(layer.color, values) || '#000000';
  const yOf = (i: number) => layout.top + layout.step * i + layout.size * 0.92;
  const { letters } = layer;
  if (!letters) { layout.lines.forEach((line, i) => ctx.fillText(line, layout.x, yOf(i))); return; }
  const pieces = letterPieces(layout.lines, letters.by);
  const alpha = ctx.globalAlpha;
  const align = layer.align ?? 'left';
  layout.lines.forEach((line, i) => {
    const own = pieces.filter((piece) => piece.line === i);
    // A line that has arrived is written in one go, exactly as a text without movement.
    if (own.every((piece) => letterPart(letters, piece.order, since) >= 1 && since - piece.order * letters.each >= 0.35)) { ctx.fillText(line, layout.x, yOf(i)); return; }
    const wide = ctx.measureText(line).width;
    const left = align === 'center' ? layout.x - wide / 2 : align === 'right' ? layout.x - wide : layout.x;
    ctx.textAlign = 'left';
    for (const piece of own) {
      const part = letterPart(letters, piece.order, since);
      if (part <= 0) continue;
      const x = left + ctx.measureText(piece.before).width;
      ctx.save();
      ctx.globalAlpha = alpha * (letters.move === 'type' || letters.move === 'pop' ? 1 : Math.min(1, part));
      if (letters.move === 'rise') ctx.translate(0, (1 - part) * layout.size * 0.6);
      if (letters.move === 'pop') { const cx = x + ctx.measureText(piece.text).width / 2; const cy = yOf(i) - layout.size * 0.35; ctx.translate(cx, cy); ctx.scale(part, part); ctx.translate(-cx, -cy); }
      ctx.fillText(piece.text, x, yOf(i));
      ctx.restore();
    }
    ctx.textAlign = align;
  });
};

const drawCounter = (ctx: CanvasRenderingContext2D, layer: PromoCounterLayer, scene: PromoScene, t: number, values: PromoValues, width: number, height: number) => {
  // A text that never wraps: the number keeps its place while it grows.
  const size = (layer.size * Math.min(width, height)) / 100;
  const box = boxOf(layer, width, height);
  const align = layer.align ?? 'center';
  const weight = layer.weight ?? 800;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fillFields(layer.color, values) || '#000000';
  ctx.font = `${weight} ${size}px ${FONT}`;
  // The widest the number gets decides the size, so it does not jump while it counts.
  const wide = Math.max(ctx.measureText(counterText(layer, 1)).width, ctx.measureText(counterText(layer, 0)).width);
  const fit = wide > box.w ? box.w / wide : 1;
  if (fit < 1) ctx.font = `${weight} ${size * fit}px ${FONT}`;
  ctx.fillText(counterText(layer, growth(layer, scene, t)), align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x, box.y + box.h / 2 + size * fit * 0.36);
};

const drawImage = (ctx: CanvasRenderingContext2D, layer: PromoImageLayer, images: PromoImages, width: number, height: number, paperColour = '#FFFFFF', makeCanvas?: MakeCanvas) => {
  const unit = Math.min(width, height) / 100;
  const x = (layer.x / 100) * width;
  const y = (layer.y / 100) * height;
  const w = (layer.w / 100) * width;
  const h = (layer.h / 100) * height;
  const id = (/\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/.exec(layer.src) ?? [])[1];
  const picture = id ? images[id] : undefined;
  ctx.save();
  const cutout = layer.paper?.edge === 'cutout';
  // A cut-out stands free: its edge runs around the picture, not around the box.
  if (!cutout) { if (layer.paper) tracePoints(ctx, paperOutline({ ...layer.paper, border: 0 }, { x, y, w, h }, unit)); else roundedRect(ctx, x, y, w, h, (layer.radius ?? 0) * unit); ctx.clip(); }
  if (!picture || !(picture.width > 0 && picture.height > 0)) {
    // No picture yet: a quiet stand-in, so the preview shows where it will go.
    ctx.fillStyle = '#3A4350';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }
  const scale = layer.fit === 'contain' || cutout ? Math.min(w / picture.width, h / picture.height) : Math.max(w / picture.width, h / picture.height);
  const dw = picture.width * scale;
  const dh = picture.height * scale;
  if (cutout) drawCutoutEdge(ctx, picture, { x: x + (w - dw) / 2, y: y + (h - dh) / 2, w: dw, h: dh }, unit, (layer.paper?.border ?? 0.9) * unit, paperColour, layer.paper?.shadow !== false, makeCanvas);
  ctx.drawImage(picture as unknown as CanvasImageSource, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
};

/** Lets only the open part of a layer through. A layer on paper keeps its paper edge. */
const clipToMask = (ctx: CanvasRenderingContext2D, layer: PromoLayer, inner: { x: number; y: number; w: number; h: number }, unit: number, open: number) => {
  const pad = layer.paper ? ((layer.paper.border ?? 1.4) + 4) * unit : layer.kind === 'text' ? unit * 2 : 0;
  const box = { x: inner.x - pad, y: inner.y - pad, w: inner.w + pad * 2, h: inner.h + pad * 2 };
  const from = layer.mask?.reveal?.from;
  if (layer.mask?.shape === 'circle') {
    // From the middle the circle grows; from a side it is a full circle that a straight edge opens.
    ctx.beginPath();
    ctx.ellipse(box.x + box.w / 2, box.y + box.h / 2, (box.w / 2) * (from === 'middle' ? open : 1), (box.h / 2) * (from === 'middle' ? open : 1), 0, 0, Math.PI * 2);
    ctx.clip();
    if (!from || from === 'middle') return;
  }
  const w = from === 'left' || from === 'right' || from === 'middle' ? box.w * open : box.w;
  const h = from === 'top' || from === 'bottom' || from === 'middle' ? box.h * open : box.h;
  ctx.beginPath();
  ctx.rect(from === 'right' ? box.x + box.w - w : from === 'middle' ? box.x + (box.w - w) / 2 : box.x, from === 'bottom' ? box.y + box.h - h : from === 'middle' ? box.y + (box.h - h) / 2 : box.y, w, h);
  ctx.clip();
};

/** Draws one frame. The canvas is cleared to the background first, so the same input always gives the same picture. */
export const drawPromoFrame = (ctx: CanvasRenderingContext2D, { template, values, t: asked, width, height, images = {}, makeCanvas }: PromoFrameOptions): void => {
  const t = steppedTime(asked, template.stepFps);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = fillFields(backgroundAt(template, t), values) || '#000000';
  ctx.fillRect(0, 0, width, height);
  if (template.grain) drawGrain(ctx, width, height);
  const unit = Math.min(width, height) / 100;
  for (const { layer, alpha, scene } of activeLayers(template, t)) {
    const pose = layerPose(layer, scene, t);
    const open = maskOpen(layer, scene, t);
    if (pose.alpha <= 0 || pose.scale <= 0 || open <= 0) continue;
    const box = boxOf(layer, width, height);
    ctx.save();
    ctx.globalAlpha = alpha * pose.alpha;
    if (pose.x || pose.y || pose.rotate || pose.scale !== 1) {
      const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
      ctx.translate(cx + (pose.x / 100) * width, cy + (pose.y / 100) * height);
      ctx.rotate((pose.rotate * Math.PI) / 180);
      ctx.scale(pose.scale, pose.scale);
      ctx.translate(-cx, -cy);
    }
    if (layer.mask) clipToMask(ctx, layer, box, unit, open);
    const paperColour = layer.paper ? fillFields(layer.paper.color ?? '#FFFFFF', values) || '#FFFFFF' : '#FFFFFF';
    if (layer.paper && (layer.paper.edge !== 'cutout' || layer.kind !== 'image')) drawPaper(ctx, layer.paper, box, unit, paperColour);
    if (layer.kind === 'shape') drawShape(ctx, layer, values, width, height);
    else if (layer.kind === 'image') drawImage(ctx, layer, images, width, height, paperColour, makeCanvas);
    else if (layer.kind === 'counter') drawCounter(ctx, layer, scene, t, values, width, height);
    else if (layer.kind === 'chart') drawChart(ctx, layer, scene, t, box, unit, FONT, (text) => fillFields(text, values));
    else drawText(ctx, layer, values, width, height, t - layerWindow(layer, scene).start);
    ctx.restore();
  }
  ctx.restore();
};
