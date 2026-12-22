/**
 * The looks of a motion graphic (plan 103, ADD-04). A look turns a beat into layers: the same beat in another look needs no new plan and no model.
 * Pure and steady: the same beat always gives the same layers.
 */
import type { PromoLayer, PromoMove, PromoPaper } from '../promo/promoTypes.ts';
import { fitTextSize } from './textFit.ts';
import { isChart, type Beat, type MotionLookId } from './motionTypes.ts';

export type MotionLook = {
  id: MotionLookId;
  name: string;
  bestFor: string;
  background: string;
  ink: string;
  main: string;
  second: string;
  /** Behind charts and lists; empty: none. */
  panel: string;
  /** What is drawn on the panel, or on the background when there is none. */
  panelInk: string;
  paper: boolean;
  stepFps?: number;
  grain?: boolean;
  /** Put before what a picture shows. */
  picture: string;
  captionStyleId: string;
};

const PLAIN = 'alone in the middle on a plain pure white background with a wide empty margin, nothing cut off. No text, no letters, no logo, no watermark, no border and no shadow on the ground.';
export const MOTION_LOOKS: readonly MotionLook[] = [
  { id: 'clean', name: 'Clean', bestFor: 'Reports, lessons and product facts.', background: '#F8FAFC', ink: '#0F172A', main: '#1D4ED8', second: '#0F766E', panel: '', panelInk: '#0F172A', paper: false, picture: `A clean flat vector illustration with simple shapes and few colours (blue, teal and warm grey), ${PLAIN} It shows:`, captionStyleId: 'dark-box' },
  { id: 'collage', name: 'Paper collage', bestFor: 'Stories and explainers: cut paper that moves in small steps.', background: '#D9B98A', ink: '#2B2118', main: '#B3261E', second: '#1F5F5B', panel: '#FFFDF6', panelInk: '#2B2118', paper: true, stepFps: 10, grain: true, picture: `A cut-out for a paper collage: a vintage halftone print picture with slightly faded inks, ${PLAIN} It shows:`, captionStyleId: 'dark-box' },
  { id: 'bold', name: 'Bold', bestFor: 'Short videos and ads: big words, strong colours.', background: '#FFD60A', ink: '#111111', main: '#B80F46', second: '#1B1BB3', panel: '', panelInk: '#111111', paper: false, picture: `A bold pop-art illustration with thick black outlines and flat bright colours, ${PLAIN} It shows:`, captionStyleId: 'dark-box' },
  { id: 'night', name: 'Night', bestFor: 'Technology and money: light on dark.', background: '#0B1020', ink: '#F8FAFC', main: '#5EEAD4', second: '#FBBF24', panel: '#16203A', panelInk: '#F8FAFC', paper: false, picture: `A smooth 3D render with soft studio light in teal and amber, ${PLAIN} It shows:`, captionStyleId: 'clean-white' },
];
export const lookOf = (id: string): MotionLook => MOTION_LOOKS.find((look) => look.id === id) ?? MOTION_LOOKS[0];

/** A steady number for a scene, so its paper edges and small turns are its own. */
const seedOf = (id: string): number => { let hash = 7; for (const c of id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0; return hash % 100000; };

type Box = { x: number; y: number; w: number; h: number };
const inset = (box: Box, dx: number, dy: number): Box => ({ x: box.x + dx, y: box.y + dy, w: box.w - dx * 2, h: box.h - dy * 2 });

/** `pictureId`: the field of the picture this scene shows, when there is one. */
export const composeScene = (scene: { id: string; beat: Beat }, look: MotionLook, aspect: '16:9' | '9:16', pictureId = ''): PromoLayer[] => {
  const { beat } = scene;
  const wide = aspect === '16:9';
  const seed = seedOf(scene.id);
  const tilt = look.paper ? ((seed % 5) - 2) * 0.7 : 0;
  const paper = (n: number, edge: PromoPaper['edge'] = 'cut'): { paper?: PromoPaper } => (look.paper ? { paper: { edge, color: '#FFFDF6', seed: seed + n } } : {});
  const enter = (move: PromoMove['move'], seconds = 0.6): PromoMove => (look.paper ? { move: 'drop', seconds, ease: 'out' } : { move, seconds });
  const exit: PromoMove = { move: 'fade', seconds: 0.3 };
  const layers: PromoLayer[] = [];
  const picture = beat.show === 'picture';
  const alone = beat.show === 'words';

  // The lower 15 percent stays free for captions.
  const heading: Box = alone ? (wide ? { x: 8, y: 22, w: 84, h: 34 } : { x: 8, y: 26, w: 84, h: 26 }) : picture && wide ? { x: 6, y: 20, w: 42, h: 32 } : wide ? { x: 6, y: 7, w: 88, h: 16 } : { x: 7, y: 9, w: 86, h: 15 };
  const detail: Box = alone ? (wide ? { x: 14, y: 60, w: 72, h: 18 } : { x: 10, y: 55, w: 80, h: 18 }) : picture && wide ? { x: 6, y: 58, w: 42, h: 22 } : wide ? { x: 10, y: 76, w: 80, h: 9 } : { x: 9, y: 74, w: 82, h: 10 };
  const listed = beat.show === 'list';
  const under = !listed && beat.detail.trim();
  const visual: Box = picture && wide ? { x: 53, y: 9, w: 41, h: 74 } : wide ? { x: 10, y: 27, w: 80, h: under ? 46 : 56 } : { x: 8, y: 28, w: 84, h: under ? 43 : 54 };
  const align = picture && wide ? 'left' : 'center';

  if (!look.paper && look.id === 'bold') layers.push({ kind: 'shape', id: 'band', name: 'Colour band', x: 0, y: 0, w: 100, h: wide ? 3 : 2, color: look.main, enter: { move: 'slide-right', seconds: 0.4 } });

  if (picture) {
    if (pictureId) layers.push({ kind: 'image', id: 'picture', name: 'Picture', ...visual, src: `{{${pictureId}}}`, fit: 'contain', enter: enter('zoom', 0.7), exit, rotate: tilt, ...(look.paper ? { paper: { edge: 'cutout', color: '#FFFDF6', border: 1 } as PromoPaper } : {}), keys: [{ at: 0, scale: 1 }, { at: -0.01, scale: 1.04, ease: 'linear' }] });
    else layers.push({ kind: 'shape', id: 'picture', name: 'Picture to come', ...visual, radius: 3, color: look.panel || '#CBD5E1', enter: enter('zoom', 0.7), exit, rotate: tilt });
  }
  if ((isChart(beat.show) && beat.values.length) || listed) {
    if (look.panel) layers.push({ kind: 'shape', id: 'panel', name: 'Panel', ...visual, radius: 3, color: look.panel, enter: enter('fade', 0.5), exit, ...paper(2, 'torn') });
  }
  if (isChart(beat.show) && beat.values.length) {
    layers.push({
      kind: 'chart', id: 'chart', name: beat.show === 'bars' ? 'Bars' : beat.show === 'line' ? 'Line' : 'Pie', ...(look.panel ? inset(visual, 3, 3) : visual), chart: beat.show as 'bars' | 'line' | 'pie', values: beat.values,
      ...(beat.labels.length ? { labels: beat.labels } : {}), color: look.main, labelColor: look.panel ? look.panelInk : look.ink, size: wide ? 4 : 3.6, showValues: true,
      ...(beat.prefix ? { prefix: beat.prefix } : {}), ...(beat.suffix ? { suffix: beat.suffix } : {}), seconds: 1.4, ease: 'out', start: 0.3, exit,
    });
  }
  if (beat.show === 'number') layers.push({
    kind: 'counter', id: 'number', name: 'Number', ...visual, to: beat.values[0] ?? 0, ...(beat.prefix ? { prefix: beat.prefix } : {}), ...(beat.suffix ? { suffix: beat.suffix } : {}),
    decimals: Math.min(2, (String(beat.values[0] ?? 0).split('.')[1] ?? '').length), size: wide ? 34 : 26, color: look.main, seconds: 1.6, ease: 'out', enter: enter('pop', 0.5), exit, ...paper(2, 'torn'),
  });
  if (listed) {
    const lines = beat.detail.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 6);
    const area = look.panel ? inset(visual, 4, 4) : visual;
    const step = area.h / Math.max(3, lines.length);
    lines.forEach((text, i) => layers.push({
      kind: 'text', id: `item-${i + 1}`, name: `Line ${i + 1}`, x: area.x, y: area.y + step * i, w: area.w, h: step, text: `${i + 1}.  ${text}`, size: fitTextSize(text, { w: area.w, h: step }, aspect, wide ? 6.5 : 5.6),
      color: look.panel ? look.panelInk : look.ink, weight: 600, valign: 'middle', start: 0.4 + i * 0.5, enter: { move: 'slide-right', seconds: 0.4 }, exit,
    }));
  }
  if (beat.heading.trim()) layers.push({
    kind: 'text', id: 'heading', name: 'Title', ...(look.paper ? inset(heading, 2, 1) : heading), text: beat.heading.trim(), size: fitTextSize(beat.heading, look.paper ? inset(heading, 3, 2) : heading, aspect, alone ? 15 : wide ? 9.5 : 8.4), color: look.ink, weight: 800, align, valign: 'middle',
    ...(look.paper ? { enter: enter('fade', 0.5) } : { letters: { by: 'letter', each: 0.03, move: look.id === 'bold' ? 'pop' : 'rise' } }), exit, rotate: look.paper ? -tilt * 0.6 : 0, ...(look.paper ? { paper: { edge: 'cut', color: '#FFFDF6', seed: seed + 1, border: 2.6 } as PromoPaper } : {}),
  });
  if (under) layers.push({
    kind: 'text', id: 'detail', name: 'Second line', ...detail, text: beat.detail.trim(), size: fitTextSize(beat.detail, detail, aspect, wide ? 5.4 : 4.8), color: look.ink, weight: 600, align, valign: picture && wide ? 'top' : 'middle',
    start: 0.6, letters: { by: 'word', each: 0.06, move: 'fade' }, exit,
  });
  return layers;
};
