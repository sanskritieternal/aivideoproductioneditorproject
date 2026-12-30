// Which second of a video each view and the render ask for (audit F-0018, F-0019, F-0020).
// Runs the real renderComposition and createExportMedia on a stand-in <video> and canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createComposition } from '../fusion-shared/compModel.ts';
import type { Composition } from '../fusion-shared/compModel.ts';
import { createCompFromMedia } from '../fusion-shared/compModelExt.ts';
import * as compModelExt from '../fusion-shared/compModelExt.ts';
import { duplicateLayer, moveLayerTime, newMediaLayer, prepareForRender, splitLayer, trimLayerIn, trimLayerOut, aeLayers } from '../fusion-ae/aeOps.ts';

// The app's modules import each other without the ".ts"; Node needs it.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL) {
      const path = fileURLToPath(new URL(specifier, context.parentURL));
      for (const candidate of [`${path}.ts`, `${path}.tsx`]) if (existsSync(candidate)) return next(pathToFileURL(candidate).href, context);
    }
    return next(specifier, context);
  },
});

/** Seconds of video put on a canvas, in drawing order. */
let drawn: number[] = [];

const fakeVideo = () => {
  const target = new EventTarget() as EventTarget & Record<string, unknown>;
  let time = 0;
  Object.assign(target, { isVideo: true, readyState: 4, duration: 60, videoWidth: 1920, videoHeight: 1080, removeAttribute: () => undefined });
  Object.defineProperty(target, 'currentTime', {
    get: () => time,
    set: (value: number) => {
      time = value;
      queueMicrotask(() => target.dispatchEvent(new Event('seeked')));
    },
  });
  return target;
};
const fakeCanvas = () => {
  const context = new Proxy(
    { drawImage: (source: { isVideo?: boolean; currentTime: number }) => { if (source.isVideo) drawn.push(Math.round(source.currentTime * 1000) / 1000); } } as Record<string, unknown>,
    { get: (object, key) => (key in object ? object[key as string] : () => undefined), set: () => true },
  );
  return { width: 0, height: 0, getContext: () => context };
};
(globalThis as Record<string, unknown>).document = { createElement: (tag: string) => (tag === 'video' ? fakeVideo() : fakeCanvas()) };

const { renderComposition } = await import('../fusion-shared/renderComp.ts');
const { createExportMedia } = await import('./mediaResolver.ts');

const items = [{ id: 'm', name: 'Shot', type: 'video' as const, url: 'file:///shot.mp4', duration: 60 }];
const base = () => createComposition({ id: 'c', width: 1920, height: 1080, fps: 25, durationSeconds: 10 });

/** The video seconds the render draws for comp time `t`. */
const rendered = async (comp: Composition, times: number[]) => {
  const media = await createExportMedia(comp, items);
  const out: number[][] = [];
  for (const t of times) {
    await media.prepare(t);
    drawn = [];
    renderComposition(comp, t, media.resolve);
    out.push(drawn);
  }
  media.dispose();
  return out;
};

/** The video seconds a viewer asks its resolver for. */
const asked = (comp: Composition, t: number) => {
  const calls: [string, number][] = [];
  renderComposition(comp, t, (id, seconds) => { calls.push([id, seconds]); return null; });
  return calls;
};

const splitAt4 = () => {
  const layer = newMediaLayer(base(), items[0]);
  return splitLayer(layer.comp, layer.layerId, 4);
};

test('render: a split layer keeps running through the cut (F-0020)', async () => {
  assert.deepEqual(await rendered(splitAt4().comp, [1, 3, 5, 9]), [[1], [3], [5], [9]]);
});

test('render: a trimmed layer starts at the trimmed second (F-0020)', async () => {
  const layer = newMediaLayer(base(), items[0]);
  assert.deepEqual(await rendered(trimLayerIn(layer.comp, layer.layerId, 2), [2, 5]), [[2], [5]]);
});

test('render: two layers of one file at once show their own seconds (F-0020)', async () => {
  const layer = newMediaLayer(base(), items[0]);
  const copy = duplicateLayer(layer.comp, layer.layerId);
  const comp = moveLayerTime(copy.comp, copy.layerId!, 2);
  assert.deepEqual((await rendered(comp, [5]))[0].sort(), [3, 5]);
});

test('After Effects viewer asks for the same second as Fusion, Nuke and the render (F-0019)', () => {
  const { comp } = splitAt4();
  assert.deepEqual(asked(comp, 5), [['m', 5]]);
  assert.deepEqual(asked(prepareForRender(comp), 5), [['m', 5]]);
});

const clip = { start: 20, end: 23, duration: 3, sourceIn: 5, sourceOut: 11, speed: 2 };
const fromClip = () => createCompFromMedia(items[0], (compModelExt as any).clipCompOptions(clip));

test('new composition from a trimmed, double-speed clip shows the clip\'s frames (F-0018)', async () => {
  const comp = fromClip();
  assert.equal(comp.durationSeconds, 3);
  assert.deepEqual(asked(comp, 0), [['m', 5]]);
  assert.deepEqual(asked(prepareForRender(comp), 1), [['m', 7]]);
  assert.deepEqual(await rendered(comp, [0, 1, 2]), [[5], [7], [9]]);
});

test('trim and split of a double-speed layer keep the footage in place (F-0018)', async () => {
  const comp = fromClip();
  const id = comp.nodes.find((node) => node.type === 'media')!.id;
  assert.deepEqual(await rendered(trimLayerIn(comp, id, 1), [1, 2]), [[7], [9]]);
  const split = splitLayer(comp, id, 1);
  assert.deepEqual(await rendered(split.comp, [0, 2]), [[5], [9]]);
  // Footage frame 0 is 2.5 comp seconds before the in point, the last one 27.5 after it.
  assert.equal(aeLayers(trimLayerOut(comp, id, 40, 60))[0].outPoint, 27.5);
});

test('a speed-ramped clip starts at its trim and covers the same footage (F-0018)', () => {
  const options = (compModelExt as any).clipCompOptions({ start: 0, end: 3, duration: 3, sourceIn: 5, sourceOut: 11, speed: 1, speedRamp: { from: 2, to: 2, ease: 'linear' } });
  assert.equal(options.sourceIn, 5);
  assert.equal(Math.round(options.speed * 1000) / 1000, 2);
});
