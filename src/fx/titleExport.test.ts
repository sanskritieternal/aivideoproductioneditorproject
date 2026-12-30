// Titles in the export are the monitor's titles: same size at every picture height (F-0028), with motion, fade, blur and auto
// contrast (F-0030).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { TimelineClip } from '../types.ts';
import { drawTitle, type TitleContrast } from '../playback/titleDraw.ts';
import { buildTitleLayer, titleClipsInRange, type TitleInFrame } from './titleBake.ts';

const recorder = (width: number, height: number, lum = 0) => {
  const log: Record<string, unknown[]> = {};
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (target, name: string) => {
      if (name === 'canvas') return { width, height };
      if (name === 'measureText') return (text: string) => ({ width: text.length * parseFloat(String(target.font)) * 0.5 });
      if (name === 'getImageData') return () => ({ data: new Uint8ClampedArray([lum, lum, lum, 255]) });
      if (name in target) return target[name];
      return (...args: unknown[]) => { (log[name] ??= []).push(args); };
    },
    set: (target, name: string, value) => { target[name] = value; (log[`=${name}`] ??= []).push(value); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log };
};

const title = (extra: Partial<TimelineClip> = {}, text: Record<string, unknown> = {}) => ({
  id: 't', mediaId: 'm', trackId: 'v1', start: 1, end: 3, duration: 2, speed: 1,
  textConfig: { content: 'Name', font: 'Arial', size: 72, color: '#ffffff', position: 'bottom-center', background: { enabled: true, color: '#000000', opacity: 0.5, paddingX: 20, paddingY: 10, radius: 8 }, ...text },
  ...extra,
}) as unknown as TimelineClip;

test('a title takes the same share of the frame at 720, 1080 and 1280 lines (F-0028)', () => {
  const shares = [[1280, 720], [1920, 1080], [720, 1280]].map(([width, height]) => {
    const { ctx, log } = recorder(width, height);
    drawTitle(ctx, title(), 0, width, height);
    const size = parseFloat(String(log['=font'][0]));
    const [, centreY] = log.translate[0] as number[];
    const [, top] = log.moveTo[0] as number[];
    return [size / height, centreY / height, top / height].map((value) => Math.round(value * 10000) / 10000);
  });
  assert.deepEqual(shares[0], shares[1]);
  assert.deepEqual(shares[2], shares[1]);
  assert.equal(shares[1][0], Math.round((72 / 1080) * 10000) / 10000);
});

const project = (clips: TimelineClip[]) => ({
  timelineClips: clips,
  timelineTracks: [{ id: 'v1', type: 'video', name: 'V1' }],
  mediaItems: [{ id: 'm', name: 'title', type: 'image', url: 'data:,', source: 'generated', duration: 2 }],
}) as never;

const layerFor = async (clips: TimelineClip[], contrast: (time: number) => TitleContrast = () => null) => {
  const painted: TitleInFrame[][] = [];
  const sampled: number[] = [];
  const layer = await buildTitleLayer(clips, { from: 0, to: 10, fps: 10, width: 1920, height: 1080 }, {
    paint: async (titles) => { painted.push(titles); return new Uint8Array(); },
    save: async (name) => `${name}.png`,
    contrastAt: async (time) => { sampled.push(time); return new Map([['t', contrast(time)]]); },
  });
  return { layer: layer!, painted, sampled };
};

test('a title that slides and fades gets its own picture while it moves, then one picture for the rest (F-0030)', async () => {
  const moving = title({ keyframes: [
    { id: 'a', property: 'x', time: 0, value: 40 }, { id: 'b', property: 'x', time: 0.5, value: 50 },
    { id: 'c', property: 'opacity', time: 0, value: 0 }, { id: 'd', property: 'opacity', time: 0.5, value: 1 },
  ] } as Partial<TimelineClip>);
  const { layer, painted } = await layerFor([moving]);
  assert.equal(layer.startFrame, 10);
  assert.deepEqual(layer.runs, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 15]]);
  assert.equal(painted.length, 6);
  assert.deepEqual(painted.map((titles) => titles[0].keyframeTime.toFixed(1)), ['0.0', '0.1', '0.2', '0.3', '0.4', '0.5']);
  assert.deepEqual(layer.clipIds, ['t']);
});

test('auto contrast follows the picture under the title (F-0030)', async () => {
  const { layer, painted, sampled } = await layerFor([title({}, { autoContrast: true })], (time) => (time < 2 ? 'light-text' : 'dark-text'));
  assert.deepEqual(painted.map((titles) => titles[0].contrast), ['light-text', 'dark-text']);
  assert.deepEqual(layer.runs, [[0, 10], [1, 10]]);
  assert.equal(sampled.length, 8); // every quarter second, not every frame
  const { ctx, log } = recorder(1920, 1080);
  drawTitle(ctx, title({}, { autoContrast: true }), 0, 1920, 1080, 'dark-text');
  assert.ok(log['=fillStyle'].includes('#0f172a'), 'dark words on a light picture, without reading the transparent canvas');
});

test('muted, disabled, empty and out-of-range titles stay out, and subtitles too when a caption look draws them', () => {
  const clips = [
    title(), title({ id: 'off', disabled: true } as Partial<TimelineClip>), title({ id: 'late', start: 20, end: 22 }), title({ id: 'empty' }, { content: ' ' }),
    title({ id: 'sub', subtitleSegment: { groupId: 'g' } } as unknown as Partial<TimelineClip>),
  ];
  assert.deepEqual(titleClipsInRange(project(clips), 0, 10).map((clip) => clip.id), ['sub', 't']);
  assert.deepEqual(titleClipsInRange(project(clips), 0, 10, true).map((clip) => clip.id), ['t']);
});
