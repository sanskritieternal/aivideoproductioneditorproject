import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAssetGraph,
  findAssets,
  getAssetDependencies,
  getAssetDependents,
  linkAssets,
  removeAssetNode,
  upsertAssetNode,
} from './assetGraph.ts';

test('assetGraph links, queries, and cascades node removal cleanly', () => {
  let graph = createAssetGraph();
  graph = upsertAssetNode(graph, { id: 'char-1', kind: 'character', name: 'Mina', projectId: 'p1', tags: ['lead', 'lead'], createdAt: '2027-01-01T00:00:00Z' });
  graph = upsertAssetNode(graph, { id: 'out-1', kind: 'outfit', name: 'Raincoat', projectId: 'p1', tags: ['jacket'], createdAt: '2027-01-01T00:00:00Z' });
  graph = upsertAssetNode(graph, { id: 'img-1', kind: 'image', name: 'Shot 1 Still', projectId: 'p1', tags: ['hero'], createdAt: '2027-01-01T00:00:00Z' });

  graph = linkAssets(graph, 'img-1', 'char-1', 'uses');
  graph = linkAssets(graph, 'img-1', 'char-1', 'uses'); // duplicate ignored
  graph = linkAssets(graph, 'out-1', 'char-1', 'assigned_to');
  assert.equal(graph.edges.length, 2);

  assert.deepEqual(getAssetDependencies(graph, 'img-1').map((n) => n.id), ['char-1']);
  assert.deepEqual(getAssetDependents(graph, 'char-1').map((n) => n.id).sort(), ['img-1', 'out-1']);
  assert.deepEqual(findAssets(graph, { kind: 'character', tag: 'lead' }).map((n) => n.id), ['char-1']);

  graph = removeAssetNode(graph, 'char-1');
  assert.equal(graph.edges.length, 0);
  assert.equal(Object.keys(graph.nodes).length, 2);
});
