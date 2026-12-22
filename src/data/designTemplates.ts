/**
 * Design templates (plan 103, ADD-09). A template is data: boxes in percent of the canvas that take the brand's colours, fonts, words and picture.
 * One builder turns it into ordinary, editable layers, so everything a template makes can be changed on the Design page. The words are always real
 * text and never part of a generated picture. A text that stands on a picture has a panel behind it, so it can be read on any picture.
 */
import type { DesignCanvasElement, DesignCanvasPreset, DesignCanvasState } from '../types';
import { addDesignElement, createDefaultDesignState } from '../utils/designCanvas.ts';
import { brandFontStack, contrastRatio, readableOn, resolveBrandColours, type BrandColourRole, type BrandIdentity } from '../services/brandIdentity.ts';

export type DesignWords = { headline: string; line: string; button: string };
type Slot = keyof DesignWords;
type Box = { x: number; y: number; w: number; h: number; rotation?: number; opacity?: number };
type Layer =
  | (Box & { kind: 'shape'; colour: BrandColourRole; round?: number; ellipse?: boolean })
  /** `on` is the colour behind the text: the words take a colour that can be read on it. `size` is the largest size, in percent of the shorter side. */
  | (Box & { kind: 'text'; slot: Slot; on: BrandColourRole; want?: BrandColourRole; size: number; align?: 'left' | 'center' | 'right'; bold?: boolean; font?: 'heading' | 'body' })
  | (Box & { kind: 'picture' })
  | (Box & { kind: 'logo' });

export type DesignTemplateGroup = 'Titles' | 'Thumbnails' | 'Posts' | 'Stories' | 'Posters';
export type DesignTemplate = {
  id: string;
  name: string;
  group: DesignTemplateGroup;
  /** The canvas it was drawn for. It also works on the other shapes of the same direction. */
  preset: DesignCanvasPreset;
  /** Keep the canvas shape that is open instead of `preset`. */
  anyShape?: boolean;
  sample: DesignWords;
  layers: Layer[];
};

const shape = (colour: BrandColourRole, x: number, y: number, w: number, h: number, more: Partial<Extract<Layer, { kind: 'shape' }>> = {}): Layer => ({ kind: 'shape', colour, x, y, w, h, ...more });
const words = (slot: Slot, on: BrandColourRole, x: number, y: number, w: number, h: number, size: number, more: Partial<Extract<Layer, { kind: 'text' }>> = {}): Layer => ({ kind: 'text', slot, on, x, y, w, h, size, bold: slot !== 'line', font: slot === 'line' ? 'body' : 'heading', ...more });
const picture = (x: number, y: number, w: number, h: number): Layer => ({ kind: 'picture', x, y, w, h });
const logo = (x: number, y: number, w: number, h: number): Layer => ({ kind: 'logo', x, y, w, h });

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  { id: 'title', name: 'Title card', group: 'Titles', preset: '16:9', anyShape: true, sample: { headline: 'Title card', line: '', button: '' },
    layers: [words('headline', 'background', 12, 36, 76, 22, 10)] },
  { id: 'lower-third', name: 'Lower third', group: 'Titles', preset: '16:9', anyShape: true, sample: { headline: 'Speaker name', line: 'What they do', button: '' },
    layers: [shape('main', 8, 72, 58, 16, { round: 1.5 }), words('headline', 'main', 11, 73.5, 52, 7.5, 6, { align: 'left' }), words('line', 'main', 11, 81, 52, 5.5, 3.6, { align: 'left' })] },
  { id: 'quote-card', name: 'Quote card', group: 'Titles', preset: '16:9', anyShape: true, sample: { headline: 'Small steps still move you forward.', line: 'Who said it', button: '' },
    layers: [shape('accent', 10, 20, 1.2, 60), words('headline', 'background', 15, 22, 74, 42, 9, { align: 'left' }), words('line', 'background', 15, 68, 74, 9, 4, { align: 'left' })] },

  { id: 'thumbnail', name: 'Big idea', group: 'Thumbnails', preset: '16:9', sample: { headline: 'BIG IDEA', line: 'explained in 3 minutes', button: '' },
    layers: [picture(0, 0, 100, 100), shape('main', 5, 12, 50, 76, { round: 3 }), words('headline', 'main', 8, 18, 44, 46, 17, { align: 'left' }), words('line', 'main', 8, 68, 44, 13, 5.5, { align: 'left' }), logo(84, 5, 11, 14)] },
  { id: 'thumbnail-bar', name: 'Bottom bar', group: 'Thumbnails', preset: '16:9', sample: { headline: 'What nobody tells you', line: '', button: 'NEW' },
    layers: [picture(0, 0, 100, 100), shape('background', 0, 68, 100, 32), words('headline', 'background', 4, 70, 92, 27, 14, { align: 'left' }), shape('accent', 4, 5, 18, 14, { round: 1.5 }), words('button', 'accent', 5, 6, 16, 12, 7), logo(85, 5, 11, 14)] },
  { id: 'thumbnail-split', name: 'Half and half', group: 'Thumbnails', preset: '16:9', sample: { headline: 'Before you start', line: 'watch this first', button: '' },
    layers: [picture(50, 0, 50, 100), shape('background', 0, 0, 50, 100), shape('accent', 49, 0, 1.6, 100), words('headline', 'background', 4, 20, 42, 42, 15, { align: 'left' }), words('line', 'background', 4, 66, 42, 14, 6, { align: 'left' }), logo(4, 5, 11, 12)] },
  { id: 'thumbnail-hindi', name: 'हिंदी थंबनेल', group: 'Thumbnails', preset: '16:9', sample: { headline: 'यह गलती मत करना', line: 'पूरी बात जानिए', button: 'नया' },
    layers: [picture(0, 0, 100, 100), shape('main', 0, 62, 100, 38), words('headline', 'main', 4, 63, 92, 23, 14), words('line', 'main', 4, 86, 92, 11, 6), shape('accent', 80, 5, 16, 15, { round: 1.5 }), words('button', 'accent', 81, 6, 14, 13, 7)] },

  { id: 'post-product', name: 'Product post', group: 'Posts', preset: '1:1', sample: { headline: 'Meet your new favourite', line: 'One clear reason to want it', button: 'See more' },
    layers: [picture(0, 0, 100, 62), shape('background', 0, 62, 100, 38), words('headline', 'background', 6, 65, 88, 15, 8, { align: 'left' }), words('line', 'background', 6, 80, 56, 13, 3.8, { align: 'left' }), shape('main', 66, 82, 28, 10, { round: 5 }), words('button', 'main', 67, 83, 26, 8, 3.8), logo(5, 5, 14, 14)] },
  { id: 'post-offer', name: 'Offer', group: 'Posts', preset: '1:1', sample: { headline: 'This week only', line: 'Write the offer and its last day here', button: 'Shop now' },
    layers: [shape('main', 0, 0, 100, 100), shape('second', 62, -18, 60, 60, { ellipse: true, opacity: 0.35 }), words('headline', 'main', 8, 22, 84, 34, 14, { align: 'left' }), words('line', 'main', 8, 58, 84, 14, 5, { align: 'left' }), shape('accent', 8, 78, 40, 12, { round: 6 }), words('button', 'accent', 9, 79, 38, 10, 5), logo(80, 80, 13, 13)] },
  { id: 'post-tip', name: 'Tip', group: 'Posts', preset: '4:5', sample: { headline: 'One thing to try today', line: 'Say the tip in one or two short sentences, so it can be read at a glance.', button: '1' },
    layers: [shape('background', 0, 0, 100, 100), shape('accent', 8, 8, 20, 16, { ellipse: true }), words('button', 'accent', 8, 9, 20, 14, 9), words('headline', 'background', 8, 30, 84, 26, 11, { align: 'left' }), words('line', 'background', 8, 58, 84, 26, 5, { align: 'left' }), logo(80, 87, 12, 9)] },
  { id: 'post-hindi', name: 'हिंदी पोस्ट', group: 'Posts', preset: '1:1', sample: { headline: 'आज का विचार', line: 'छोटे कदम भी आगे ले जाते हैं', button: 'और जानें' },
    layers: [picture(0, 0, 100, 100), shape('background', 7, 48, 86, 45, { round: 3 }), words('headline', 'background', 11, 51, 78, 17, 9), words('line', 'background', 11, 68, 78, 11, 4.6), shape('main', 32, 80, 36, 10, { round: 5 }), words('button', 'main', 33, 81, 34, 8, 4.2)] },
  { id: 'carousel-page', name: 'Swipe post page', group: 'Posts', preset: '4:5', sample: { headline: 'One point on each page', line: 'Short words that explain the point.', button: '1 / 5' },
    layers: [picture(0, 0, 100, 48), shape('background', 0, 48, 100, 52), shape('main', 7, 44, 24, 8, { round: 4 }), words('button', 'main', 8, 45, 22, 6, 3.8), words('headline', 'background', 7, 55, 86, 19, 9, { align: 'left' }), words('line', 'background', 7, 75, 86, 16, 4.6, { align: 'left' })] },

  { id: 'story-full', name: 'Full picture story', group: 'Stories', preset: '9:16', sample: { headline: 'Look what is new', line: 'One line that makes people curious', button: 'Tap to see' },
    layers: [picture(0, 0, 100, 100), shape('background', 6, 60, 88, 26, { round: 4 }), words('headline', 'background', 11, 62, 78, 10, 10), words('line', 'background', 11, 72, 78, 5, 4.4), shape('main', 26, 78.5, 48, 5.5, { round: 5 }), words('button', 'main', 27, 79, 46, 4.5, 4.6), logo(40, 13, 20, 8)] },
  { id: 'story-split', name: 'Top and bottom story', group: 'Stories', preset: '9:16', sample: { headline: 'Three days left', line: 'Say what ends and when', button: 'Order today' },
    layers: [shape('main', 0, 0, 100, 100), picture(0, 38, 100, 42), words('headline', 'main', 8, 13, 84, 16, 13), words('line', 'main', 8, 29, 84, 7, 4.8), shape('accent', 22, 77, 56, 6.5, { round: 6 }), words('button', 'accent', 23, 77.5, 54, 5.5, 5)] },
  { id: 'story-hindi', name: 'हिंदी स्टोरी', group: 'Stories', preset: '9:16', sample: { headline: 'शुभ शुरुआत', line: 'आज ही अपने परिवार के साथ देखिए', button: 'अभी देखें' },
    layers: [picture(0, 0, 100, 60), shape('background', 0, 60, 100, 40), shape('accent', 0, 59.4, 100, 0.8), words('headline', 'background', 7, 62, 86, 10, 11), words('line', 'background', 7, 72, 86, 6, 4.8), shape('main', 24, 79, 52, 6, { round: 6 }), words('button', 'main', 25, 79.5, 50, 5, 5)] },

  { id: 'poster-event', name: 'Event poster', group: 'Posters', preset: '4:5', sample: { headline: 'Name of the event', line: 'Day, time and place', button: 'Free entry' },
    layers: [picture(0, 0, 100, 100), shape('background', 0, 0, 100, 34), words('headline', 'background', 6, 5, 88, 20, 13), words('line', 'background', 6, 25, 88, 7, 4.8), shape('accent', 28, 86, 44, 8, { round: 4 }), words('button', 'accent', 29, 86.5, 42, 7, 5)] },
  { id: 'poster-film', name: 'Film poster', group: 'Posters', preset: '4:5', sample: { headline: 'THE LAST LIGHT', line: 'Some doors open only once', button: 'Coming soon' },
    layers: [picture(0, 0, 100, 100), shape('background', 0, 70, 100, 30, { opacity: 0.94 }), words('headline', 'background', 5, 72, 90, 13, 13), words('line', 'background', 5, 85, 90, 5, 4), words('button', 'background', 5, 91, 90, 5, 3.4)] },
  { id: 'poster-hindi', name: 'हिंदी पोस्टर', group: 'Posters', preset: '4:5', sample: { headline: 'दीपों का उत्सव', line: 'दिन, समय और जगह लिखें', button: 'सभी का स्वागत है' },
    layers: [shape('main', 0, 0, 100, 100), picture(6, 30, 88, 48), words('headline', 'main', 6, 5, 88, 15, 12), words('line', 'main', 6, 20, 88, 7, 5), shape('accent', 20, 82, 60, 10, { round: 5 }), words('button', 'accent', 21, 83, 58, 8, 5)] },
];
export const getDesignTemplate = (id: string): DesignTemplate | undefined => DESIGN_TEMPLATES.find((template) => template.id === id);
/** The canvas of an open design draws its lines this far apart, on the page and in the file. */
export const DESIGN_LINE_HEIGHT = 1.12;
const DEVANAGARI = /[\u0900-\u097F]/;
export const designLineHeight = (value: string): number => (DEVANAGARI.test(value) ? 1.4 : DESIGN_LINE_HEIGHT);

/** Roughly how wide a letter is, as a share of the size: capitals and wide fonts take more. It is a little generous, so a text never runs over. */
const letterWidth = (value: string, stack: string): number => {
  const letters = Array.from(value.replace(/\p{M}/gu, ''));
  if (!letters.length) return 0.6;
  const capitals = letters.filter((c) => /\p{Lu}/u.test(c)).length / letters.length;
  return (0.56 + capitals * 0.14) * (/Arial Black|Courier/.test(stack.split(',')[0]) ? 1.22 : 1);
};
/** The largest size at which the text fits its box, never over `most`. Words are not cut. */
export const fitTextSize = (value: string, width: number, height: number, most: number, stack: string): number => {
  const each = letterWidth(value, stack);
  const long = Math.max(1, ...value.split(/\s+/).map((word) => Array.from(word.replace(/\p{M}/gu, '')).length));
  for (let size = Math.floor(most); size > 10; size -= 1) {
    if (long * each * size > width) continue;
    let lines = 0;
    for (const paragraph of value.split('\n')) {
      let used = 0; lines += 1;
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const need = Array.from(word.replace(/\p{M}/gu, '')).length * each * size;
        if (used && used + size * 0.3 + need > width) { lines += 1; used = need; } else used += (used ? size * 0.3 : 0) + need;
      }
    }
    if (lines * size * designLineHeight(value) <= height) return size;
  }
  return 10;
};

export type DesignTemplateInput = {
  words?: Partial<DesignWords>;
  identity?: BrandIdentity;
  /** The picture; without one the picture boxes are left out and the brand's background shows. */
  picture?: { mediaId?: string; url: string };
  logo?: { url: string; name?: string };
  /** The canvas that is open, for templates that fit any shape. */
  preset?: DesignCanvasPreset;
  name?: string;
};

/** Makes the design. `words` that are left out take the sample; an empty one leaves the text (and nothing else) out. */
export const buildDesignFromTemplate = (template: DesignTemplate, input: DesignTemplateInput = {}): DesignCanvasState => {
  let design = createDefaultDesignState(template.anyShape && input.preset ? input.preset : template.preset);
  const colours = resolveBrandColours(input.identity?.colours);
  design = { ...design, name: input.name || template.name, background: colours.background };
  const { width, height } = design;
  const unit = Math.min(width, height) / 100;
  const box = (layer: Box) => ({ x: Math.round((layer.x / 100) * width), y: Math.round((layer.y / 100) * height), width: Math.round((layer.w / 100) * width), height: Math.round((layer.h / 100) * height), rotation: layer.rotation ?? 0, opacity: layer.opacity ?? 1 });
  const NAMES: Record<Slot, string> = { headline: 'Headline', line: 'Line', button: 'Button' };
  const add = (element: Partial<DesignCanvasElement> & Pick<DesignCanvasElement, 'type'>) => { design = addDesignElement(design, element); };
  for (const layer of template.layers) {
    if (layer.kind === 'shape') {
      add({ type: 'shape', name: layer.colour === 'accent' ? 'Accent' : 'Panel', shape: layer.ellipse ? 'ellipse' : 'rect', fill: colours[layer.colour], borderRadius: Math.round((layer.round ?? 0) * unit), ...box(layer) });
    } else if (layer.kind === 'picture') {
      if (input.picture) add({ type: 'image', name: 'Picture', mediaId: input.picture.mediaId, imageUrl: input.picture.url, ...box(layer) });
    } else if (layer.kind === 'logo') {
      if (input.logo) add({ type: 'image', name: input.logo.name || 'Logo', imageUrl: input.logo.url, fit: 'contain', ...box(layer) });
    } else {
      const value = (input.words?.[layer.slot] ?? template.sample[layer.slot]).trim();
      if (!value) continue;
      const stack = brandFontStack(layer.font === 'heading' ? input.identity?.headingFont : input.identity?.bodyFont);
      const place = box(layer);
      const behind = colours[layer.on];
      const wanted = layer.on === 'background' ? colours.text : layer.want ? colours[layer.want] : colours.text;
      add({ type: 'text', name: NAMES[layer.slot], text: value, ...place, fontFamily: stack, fontSize: fitTextSize(value, place.width, place.height, layer.size * unit, stack), fontWeight: layer.bold ? 'bold' : 'normal', textAlign: layer.align ?? 'center', color: contrastRatio(behind, wanted) >= 4.5 ? wanted : readableOn(behind) });
    }
  }
  return { ...design, selectedElementId: null };
};
