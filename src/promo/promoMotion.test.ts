import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { counterText, ease, groupDigits, layerPose, letterPart, letterPieces, paperEdge, splitLetters, steppedTime } from './promoMotion.ts';
import { drawPromoFrame, holdTime, type PromoImages } from './promoRender.ts';
import { checkContrast } from './promoContrast.ts';
import { validatePromoTemplate } from './promoSchema.ts';
import type { PromoLayer, PromoTemplate } from './promoTypes.ts';

const film = (layers: PromoLayer[], more: Partial<PromoTemplate> = {}): PromoTemplate => ({ id: 'm', name: 'M', category: 'business', aspect: '16:9', durationSec: 4, background: '#000000', fields: [{ id: 'pic', kind: 'image', label: 'Picture' }], scenes: [{ start: 0, end: 4, layers }], ...more });
const W = 320, H = 180;
const paint = (template: PromoTemplate, t: number, w = W, h = H, images: PromoImages = {}) => {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  drawPromoFrame(ctx as unknown as CanvasRenderingContext2D, { template, values: {}, t, width: w, height: h, images, makeCanvas: createCanvas });
  const data = ctx.getImageData(0, 0, w, h).data;
  return { at: (x: number, y: number) => { const i = (Math.round(y) * w + Math.round(x)) * 4; return [data[i], data[i + 1], data[i + 2]]; }, hash: createHash('sha1').update(data).digest('hex'), lit: () => { let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] > 128) n += 1; return n / (w * h); } };
};
const box = { x: 40, y: 40, w: 20, h: 20 };
const shape = (more: object = {}): PromoLayer => ({ kind: 'shape', ...box, color: '#FFFFFF', ...more } as PromoLayer);

test('every way of moving starts at 0 and ends at 1', () => {
  for (const name of ['linear', 'in', 'out', 'inOut', 'back', 'bounce', undefined] as const) { assert.ok(Math.abs(ease(name, 0)) < 1e-9, String(name)); assert.ok(Math.abs(ease(name, 1) - 1) < 1e-9, String(name)); }
  assert.ok(ease('back', 0.7) > 1, 'back goes too far first');
});

test('a layer can come later than its scene, slide in, and leave', () => {
  const template = film([shape({ start: 1, end: 3, enter: { move: 'slide-right', seconds: 1, ease: 'linear' }, exit: { move: 'fade', seconds: 0.5, ease: 'linear' } })]);
  assert.deepEqual(paint(template, 0.9).at(160, 90), [0, 0, 0]);
  const half = layerPose(template.scenes[0].layers[0], template.scenes[0], 1.5);
  assert.ok(Math.abs(half.x + 15) < 1e-9 && Math.abs(half.alpha - 0.5) < 1e-9);
  assert.deepEqual(paint(template, 2.2).at(160, 90), [255, 255, 255]);
  assert.ok(Math.abs(paint(template, 2.75).at(160, 90)[0] - 128) < 4);
  assert.deepEqual(paint(template, 3.1).at(160, 90), [0, 0, 0]);
});

test('key frames move, turn and scale; a time below 0 counts from the end', () => {
  const layer = shape({ keys: [{ at: 0, x: 0 }, { at: 1, x: 20, ease: 'linear' }, { at: -1, x: 20 }, { at: 100, scale: 1 }] });
  const scene = { start: 0, end: 4 };
  assert.ok(Math.abs(layerPose(layer, scene, 0.5).x - 10) < 1e-9);
  assert.equal(layerPose(layer, scene, 3.5).x, 20);
  const big = paint(film([shape({ keys: [{ at: 0, scale: 2 }] })]), 1);
  assert.deepEqual(big.at(160, 60), [255, 255, 255]);
  const turned = paint(film([shape({ x: 30, w: 40, y: 47, h: 6, rotate: 90 })]), 1);
  assert.deepEqual(turned.at(160, 40), [255, 255, 255]);
  assert.deepEqual(turned.at(110, 90), [0, 0, 0]);
});

test('a mask opens from the left; a circle mask hides the corners', () => {
  const open = film([shape({ mask: { reveal: { from: 'left', seconds: 2, ease: 'linear' } } })]);
  const half = paint(open, 1);
  assert.deepEqual(half.at(135, 90), [255, 255, 255]);
  assert.deepEqual(half.at(185, 90), [0, 0, 0]);
  const round = paint(film([shape({ mask: { shape: 'circle' } })]), 1);
  assert.deepEqual(round.at(160, 90), [255, 255, 255]);
  assert.deepEqual(round.at(130, 74), [0, 0, 0]);
});

test('Hindi and Gujarati letters stay whole when text arrives letter by letter', () => {
  assert.deepEqual(splitLetters('स्त्री'), ['स्त्री']);
  assert.deepEqual(splitLetters('नमस्ते'), ['न', 'म', 'स्ते']);
  assert.deepEqual(splitLetters('ક્ષમા'), ['ક્ષ', 'મા']);
  assert.deepEqual(splitLetters('Hi!'), ['H', 'i', '!']);
  const pieces = letterPieces(['ab c', 'd'], 'letter');
  assert.deepEqual(pieces.map((piece) => [piece.text, piece.before, piece.line, piece.order]), [['a', '', 0, 0], ['b', 'a', 0, 1], [' ', 'ab', 0, 2], ['c', 'ab ', 0, 2], ['d', '', 1, 3]]);
  assert.equal(letterPart({ by: 'letter', each: 0.5, move: 'type' }, 2, 0.9), 0);
  assert.equal(letterPart({ by: 'letter', each: 0.5, move: 'type' }, 2, 1), 1);
});

test('text that has arrived is drawn exactly like text without movement', () => {
  const text = (letters?: object): PromoLayer => ({ kind: 'text', x: 5, y: 30, w: 90, h: 40, text: 'बिक्री दोगुनी AVATAR', size: 12, color: '#FFFFFF', align: 'center', letters } as PromoLayer);
  const letters = { by: 'letter', each: 0.05, move: 'rise' };
  assert.equal(paint(film([text(letters)]), 3.5).hash, paint(film([text()]), 3.5).hash);
  const early = paint(film([text(letters)]), 0.3).lit();
  assert.ok(early > 0 && early < paint(film([text()]), 0.3).lit());
});

test('counters write numbers as people do', () => {
  assert.equal(groupDigits(1234567), '1,234,567');
  assert.equal(groupDigits(1234567, 0, 'indian'), '12,34,567');
  assert.equal(groupDigits(-0.2), '0');
  assert.equal(groupDigits(1500.5, 1, 'none'), '1500.5');
  const counter = { kind: 'counter', ...box, to: 200000, size: 10, color: '#FFF', prefix: '₹', grouping: 'indian' } as const;
  assert.equal(counterText(counter, 0.5), '₹1,00,000');
});

test('bars grow to heights in proportion to their values', () => {
  const chart = { kind: 'chart', chart: 'bars', x: 0, y: 0, w: 100, h: 100, values: [50, 100], color: '#FFFFFF', seconds: 1 } as PromoLayer;
  const done = paint(film([chart]), 2);
  const height = (x: number) => { let n = 0; for (let y = 0; y < H; y += 1) if (done.at(x, y)[0] > 128) n += 1; return n; };
  assert.ok(Math.abs(height(80) - 90) <= 1 && Math.abs(height(240) - 180) <= 1);
  assert.ok(paint(film([chart]), 0.3).lit() < done.lit());
  for (const kind of ['line', 'pie'] as const) { const other = { ...chart, chart: kind, labels: ['A', 'B'], showValues: true } as PromoLayer; assert.ok(paint(film([other]), 2).lit() > 0.005, kind); }
});

test('paper edges come from the seed, and are the same shape at every size', async () => {
  const edge = (size: number, seed = 3) => paperEdge({ x: 0, y: 0, w: 100 * size, h: 50 * size }, 'torn', seed, size);
  assert.deepEqual(edge(1), edge(1));
  assert.notDeepEqual(edge(1), edge(1, 4));
  const [small, large] = [edge(1), edge(4)];
  assert.equal(small.length, large.length);
  assert.ok(small.every(([x, y], i) => Math.abs(x * 4 - large[i][0]) < 1e-6 && Math.abs(y * 4 - large[i][1]) < 1e-6));
});

test('a cut-out picture has a white edge around its outline', async () => {
  const canvas = createCanvas(100, 100);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FF0000';
  ctx.beginPath(); ctx.arc(50, 50, 30, 0, Math.PI * 2); ctx.fill();
  const picture = await loadImage(canvas.toBuffer('image/png'));
  const layer = { kind: 'image', x: 30, y: 0, w: 40, h: 100, src: '{{pic}}', paper: { edge: 'cutout', border: 4, shadow: false } } as PromoLayer;
  const drawn = paint(film([layer], { background: '#0000FF' }), 1, W, H, { pic: picture });
  assert.deepEqual(drawn.at(160, 90), [255, 0, 0]);
  const radius = 0.3 * Math.min(128, 180);
  assert.deepEqual(drawn.at(160 + radius + 4, 90), [255, 255, 255]);
  assert.deepEqual(drawn.at(160 + radius + 14, 90), [0, 0, 255]);
  // The edge stays around the picture when the layer grows.
  const grown = paint(film([{ ...layer, keys: [{ at: 0, scale: 1.2 }] } as PromoLayer], { background: '#0000FF' }), 1, W, H, { pic: picture });
  for (const side of [-1, 1]) assert.deepEqual(grown.at(160 + side * (radius * 1.2 + 4), 90), [255, 255, 255]);
});

test('stop motion holds a picture; the same time always gives the same frame', () => {
  assert.equal(steppedTime(0.24, 8), 0.125);
  const template = film([shape({ enter: { move: 'spin', seconds: 2 }, paper: { edge: 'torn', seed: 5 } })], { stepFps: 8, grain: true });
  assert.equal(paint(template, 0.26).hash, paint(template, 0.37).hash);
  assert.notEqual(paint(template, 0.26).hash, paint(template, 0.38).hash);
  assert.equal(paint(template, 1).hash, paint(template, 1).hash);
});

test('the still at the end of a long voice waits for exits too', () => {
  assert.ok(Math.abs(holdTime(film([shape({ exit: { move: 'fade', seconds: 0.5 } })])) - 3.499) < 1e-6);
});

test('mistakes in movement are named with their place; unreadable numbers are found', () => {
  const bad = film([shape({ enter: { move: 'explode', seconds: 1 }, start: 3, end: 2, letters: 1 }), { kind: 'chart', chart: 'pie', ...box, values: [-1], color: 'red' } as PromoLayer]);
  const checked = validatePromoTemplate(bad);
  assert.ok(!checked.ok);
  assert.deepEqual(checked.problems.map((problem) => problem.path), ['scenes[0].layers[0].end', 'scenes[0].layers[0].enter.move', 'scenes[0].layers[1].color', 'scenes[0].layers[1].values']);
  assert.ok(validatePromoTemplate(film([shape({ enter: { move: 'pop', seconds: 0.4 }, keys: [{ at: -1, alpha: 0 }], mask: { shape: 'circle' }, paper: { edge: 'cut' } })])).ok);
  assert.equal(checkContrast(film([{ kind: 'counter', ...box, to: 5, size: 5, color: '#111111' } as PromoLayer]), {}).length, 1);
});
