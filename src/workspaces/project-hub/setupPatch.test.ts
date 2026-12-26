import test from 'node:test';
import assert from 'node:assert/strict';
import { setupPrefsPatchFromPackage } from './setupPatch.ts';

test('a package fills the Setup choices a project never saved, and keeps the ones it did', () => {
  assert.deepEqual(setupPrefsPatchFromPackage({}, { videoSeconds: 8, imageSize: '2K', aspectRatio: '9:16' }), { videoSeconds: 8, imageSize: '2K', aspectRatio: '9:16' });
  assert.deepEqual(setupPrefsPatchFromPackage({ videoSeconds: 6, aspectRatio: '16:9' }, { videoSeconds: 8, imageSize: '2K', aspectRatio: '9:16' }), { imageSize: '2K' });
});

test('a value the page cannot hold is left out', () => {
  assert.deepEqual(setupPrefsPatchFromPackage({}, { aspectRatio: '7:3' }), {});
  assert.deepEqual(setupPrefsPatchFromPackage({}, {}), {});
});
