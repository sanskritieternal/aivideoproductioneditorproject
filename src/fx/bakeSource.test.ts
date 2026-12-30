// The effect bake never reads a proxy (audit F-0033).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types.ts';
import { videoSourceForBake } from './bakeSource.ts';

const proxied = { id: 'v', name: 'v', type: 'video', url: 'file:///cache/proxy.mp4', sourceUrl: 'file:///media/original.mov', proxyPreview: true } as MediaItem;
const copy = async () => ({ url: 'file:///project/renders/fx/copy.mp4', offset: 4 });

test('a proxied video is baked from its original, or from a full-size copy of it', async () => {
  assert.deepEqual(await videoSourceForBake(proxied, { canPlay: async () => true, makeCopy: copy }), { url: proxied.sourceUrl, offset: 0, copy: false });
  assert.deepEqual(await videoSourceForBake(proxied, { canPlay: async () => false, makeCopy: copy }), { url: 'file:///project/renders/fx/copy.mp4', offset: 4, copy: true });
  await assert.rejects(videoSourceForBake(proxied, { canPlay: async () => false, makeCopy: async () => { throw new Error('offline'); } }), /offline/);
});

test('a video without a proxy is read as it is', async () => {
  const plain = { ...proxied, proxyPreview: false, url: 'file:///media/a.mp4' };
  assert.deepEqual(await videoSourceForBake(plain, { canPlay: async () => { throw new Error('not asked'); }, makeCopy: copy }), { url: plain.url, offset: 0, copy: false });
});
