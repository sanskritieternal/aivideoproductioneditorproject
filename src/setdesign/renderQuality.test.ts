/** Ambient occlusion has to work at the size of a room, whatever the camera's far plane is. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createQualityPasses } from './renderQuality.ts';

test('occlusion reaches centimetres to under a metre, for any clip range', () => {
  for (const [near, far] of [[0.1, 1000], [0.05, 2000], [0.1, 50]]) {
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, near, far);
    const passes = createQualityPasses(new THREE.Scene(), camera, 320, 180);
    for (const quality of ['cinematic', 'final'] as const) {
      passes.apply(quality, camera);
      const { ssao } = passes;
      assert.equal(ssao.enabled, true);
      assert.ok(ssao.kernelRadius > 0.05 && ssao.kernelRadius < 1, `radius ${ssao.kernelRadius} m`);
      const least = ssao.minDistance * (far - near);
      const most = ssao.maxDistance * (far - near);
      assert.ok(least < 0.05 && most > 0.1 && most < 1.5, `${least}..${most} m`);
    }
    passes.dispose();
  }
});
