/** Draws a design to a picture (PNG) or to an SVG file with real text and shapes. The Design page and brand campaigns both use it. */
import type { DesignCanvasElement, DesignCanvasState, MediaItem } from '../types';
import { designLineHeight } from '../data/designTemplates.ts';
import { getBase64FromUrl } from '../utils/helpers.ts';

export const DESIGN_TEXT_FONT = 'Inter, Arial, sans-serif';
type Media = Pick<MediaItem, 'id' | 'url'>;
export type LineMeasure = (text: string) => number;

/** Pictures are read as data first: a canvas that drew a file:// picture directly may not be saved. */
const asData = async (url: string): Promise<string> => {
  if (url.startsWith('data:')) return url;
  const { base64, mimeType } = await getBase64FromUrl(url);
  return `data:${mimeType || 'image/png'};base64,${base64}`;
};
const loadImage = async (url: string): Promise<HTMLImageElement> => { const source = await asData(url).catch(() => url); return loadSource(source); };
const loadSource = (url: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Could not load image layer.'));
  image.src = url;
});

export const wrapDesignText = (measure: LineMeasure, text: string, maxWidth: number): string[] => {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = words[0] ?? '';
    for (const word of words.slice(1)) {
      if (measure(`${current} ${word}`) <= maxWidth) current = `${current} ${word}`;
      else { lines.push(current); current = word; }
    }
    lines.push(current);
  }
  return lines;
};

export const designFont = (element: DesignCanvasElement): string => `${element.fontWeight || 'bold'} ${Math.max(8, element.fontSize || 72)}px ${element.fontFamily || DESIGN_TEXT_FONT}`;
/** Bottom to top, without the hidden ones. */
export const visibleLayers = (state: DesignCanvasState): DesignCanvasElement[] => [...state.elements].filter((element) => element.visible !== false).sort((a, b) => a.zIndex - b.zIndex);
const pictureUrl = (element: DesignCanvasElement, media: Media[]): string | undefined => media.find((item) => item.id === element.mediaId)?.url || element.imageUrl;
/** Where a picture is drawn in its box: 'cover' fills the box and is cut at its edges, 'contain' shows all of it. */
export const placePicture = (box: { width: number; height: number }, image: { width: number; height: number }, fit: DesignCanvasElement['fit']) => {
  const scale = (fit === 'contain' ? Math.min : Math.max)(box.width / image.width, box.height / image.height);
  return { width: image.width * scale, height: image.height * scale };
};

const path = (ctx: CanvasRenderingContext2D, element: DesignCanvasElement) => {
  const { width: w, height: h } = element;
  ctx.beginPath();
  if (element.type === 'shape' && element.shape === 'ellipse') { ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); return; }
  const r = Math.max(0, Math.min(element.borderRadius || 0, w / 2, h / 2));
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
};

export const renderDesignToPng = async (state: DesignCanvasState, mediaItems: Media[]): Promise<string> => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(state.width));
  canvas.height = Math.max(1, Math.round(state.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize export canvas.');
  ctx.fillStyle = state.background || '#111827';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const element of visibleLayers(state)) {
    // The picture is loaded before the canvas state is saved, so a picture that cannot be read leaves nothing half done.
    const url = element.type === 'image' ? pictureUrl(element, mediaItems) : undefined;
    const image = url ? await loadImage(url) : null;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, element.opacity ?? 1));
    ctx.translate(element.x + element.width / 2, element.y + element.height / 2);
    ctx.rotate(((element.rotation || 0) * Math.PI) / 180);
    if (element.type === 'shape') {
      ctx.fillStyle = element.fill || '#2563EB';
      path(ctx, element);
      ctx.fill();
      if ((element.strokeWidth || 0) > 0) { ctx.strokeStyle = element.stroke || 'transparent'; ctx.lineWidth = element.strokeWidth || 0; ctx.stroke(); }
    } else if (image) {
      const size = placePicture(element, image, element.fit);
      path(ctx, element);
      ctx.clip();
      ctx.drawImage(image, -size.width / 2, -size.height / 2, size.width, size.height);
    } else if (element.type === 'text') {
      const size = Math.max(8, element.fontSize || 72);
      ctx.font = designFont(element);
      ctx.fillStyle = element.color || '#FFFFFF';
      ctx.textAlign = element.textAlign || 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapDesignText((text) => ctx.measureText(text).width, element.text || '', element.width);
      const step = size * designLineHeight(element.text || '');
      const x = element.textAlign === 'left' ? -element.width / 2 : element.textAlign === 'right' ? element.width / 2 : 0;
      lines.forEach((line, index) => ctx.fillText(line, x, -(step * lines.length) / 2 + step * index + step / 2));
    }
    ctx.restore();
  }
  return canvas.toDataURL('image/png');
};

const xml = (value: string): string => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (value: number): string => String(Number(value.toFixed(2)));

/** The design as SVG: shapes and text stay sharp at any print size. Pictures come in as data (`pictures`, by layer id), so the file stands alone. */
export const designToSvg = (state: DesignCanvasState, pictures: Record<string, string>, measure: (element: DesignCanvasElement, text: string) => number): string => {
  const out: string[] = [];
  for (const element of visibleLayers(state)) {
    const turn = element.rotation ? ` transform="rotate(${num(element.rotation)} ${num(element.x + element.width / 2)} ${num(element.y + element.height / 2)})"` : '';
    const common = `${turn}${(element.opacity ?? 1) < 1 ? ` opacity="${num(element.opacity ?? 1)}"` : ''}`;
    const box = `x="${num(element.x)}" y="${num(element.y)}" width="${num(element.width)}" height="${num(element.height)}"`;
    if (element.type === 'shape') {
      const paint = `fill="${xml(element.fill || '#2563EB')}"${element.strokeWidth ? ` stroke="${xml(element.stroke || 'none')}" stroke-width="${num(element.strokeWidth)}"` : ''}`;
      out.push(element.shape === 'ellipse'
        ? `<ellipse cx="${num(element.x + element.width / 2)}" cy="${num(element.y + element.height / 2)}" rx="${num(element.width / 2)}" ry="${num(element.height / 2)}" ${paint}${common}/>`
        : `<rect ${box} rx="${num(Math.min(element.borderRadius || 0, element.width / 2, element.height / 2))}" ${paint}${common}/>`);
    } else if (element.type === 'image') {
      if (pictures[element.id]) out.push(`<svg ${box}${(element.opacity ?? 1) < 1 ? ` opacity="${num(element.opacity ?? 1)}"` : ''}><image href="${xml(pictures[element.id])}" width="100%" height="100%" preserveAspectRatio="xMidYMid ${element.fit === 'contain' ? 'meet' : 'slice'}"/></svg>`.replace(/^/, turn ? `<g${turn}>` : '').replace(/$/, turn ? '</g>' : ''));
    } else {
      const size = Math.max(8, element.fontSize || 72);
      const step = size * designLineHeight(element.text || '');
      const lines = wrapDesignText((text) => measure(element, text), element.text || '', element.width);
      const x = element.textAlign === 'left' ? element.x : element.textAlign === 'right' ? element.x + element.width : element.x + element.width / 2;
      const anchor = element.textAlign === 'left' ? 'start' : element.textAlign === 'right' ? 'end' : 'middle';
      const top = element.y + element.height / 2 - (step * lines.length) / 2;
      out.push(`<text font-family="${xml(element.fontFamily || DESIGN_TEXT_FONT)}" font-size="${num(size)}" font-weight="${element.fontWeight || 'bold'}" fill="${xml(element.color || '#FFFFFF')}" text-anchor="${anchor}" dominant-baseline="central"${common}>${lines.map((line, index) => `<tspan x="${num(x)}" y="${num(top + step * index + step / 2)}">${xml(line)}</tspan>`).join('')}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(state.width)}" height="${num(state.height)}" viewBox="0 0 ${num(state.width)} ${num(state.height)}"><rect width="100%" height="100%" fill="${xml(state.background || '#111827')}"/>${out.join('')}</svg>`;
};

export const renderDesignToSvg = async (state: DesignCanvasState, mediaItems: Media[]): Promise<string> => {
  const pictures: Record<string, string> = {};
  for (const element of visibleLayers(state)) { const url = element.type === 'image' ? pictureUrl(element, mediaItems) : undefined; if (url) pictures[element.id] = await asData(url); }
  const ctx = document.createElement('canvas').getContext('2d');
  return designToSvg(state, pictures, (element, text) => { if (!ctx) return text.length * (element.fontSize || 72) * 0.56; ctx.font = designFont(element); return ctx.measureText(text).width; });
};
