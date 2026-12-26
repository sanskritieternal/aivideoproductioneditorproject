import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSceneView } from './sceneView.ts';

test('a project opens on All scenes unless one scene was picked last time', () => {
  assert.equal(initialSceneView(undefined), 'all');
  assert.equal(initialSceneView(null), 'all');
  assert.equal(initialSceneView(NaN), 'all');
  assert.equal(initialSceneView(5), 'selected');
});
