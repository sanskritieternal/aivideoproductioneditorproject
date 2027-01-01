/**
 * Typed UUID Asset Graph (PKG-23).
 *
 * Pure in-memory graph model tracking asset nodes, provenance/license metadata,
 * and directed relationships (`uses`, `derived_from`, `variant_of`, `assigned_to`)
 * across projects without coupling to React or IndexedDB.
 */

export type AssetKind = 'image' | 'video' | 'audio' | 'model3d' | 'splat' | 'character' | 'outfit' | 'lut' | 'script' | 'other';
export type AssetRelation = 'uses' | 'derived_from' | 'variant_of' | 'assigned_to';

export type AssetNode = {
  id: string;
  kind: AssetKind;
  name: string;
  projectId?: string;
  source?: string;
  license?: string;
  tags: string[];
  createdAt: string;
};

export type AssetEdge = {
  fromId: string;
  toId: string;
  relation: AssetRelation;
};

export type AssetGraph = {
  version: 1;
  nodes: Record<string, AssetNode>;
  edges: AssetEdge[];
};

export const createAssetGraph = (): AssetGraph => ({ version: 1, nodes: {}, edges: [] });

export function upsertAssetNode(graph: AssetGraph, node: AssetNode): AssetGraph {
  return {
    ...graph,
    nodes: { ...graph.nodes, [node.id]: { ...node, tags: [...new Set(node.tags)] } },
  };
}

export function linkAssets(graph: AssetGraph, fromId: string, toId: string, relation: AssetRelation): AssetGraph {
  if (!graph.nodes[fromId] || !graph.nodes[toId] || fromId === toId) return graph;
  const exists = graph.edges.some((e) => e.fromId === fromId && e.toId === toId && e.relation === relation);
  if (exists) return graph;
  return { ...graph, edges: [...graph.edges, { fromId, toId, relation }] };
}

export function removeAssetNode(graph: AssetGraph, id: string): AssetGraph {
  if (!graph.nodes[id]) return graph;
  const nextNodes = { ...graph.nodes };
  delete nextNodes[id];
  return {
    ...graph,
    nodes: nextNodes,
    edges: graph.edges.filter((e) => e.fromId !== id && e.toId !== id),
  };
}

export const getAssetDependencies = (graph: AssetGraph, id: string): AssetNode[] =>
  graph.edges
    .filter((e) => e.fromId === id)
    .map((e) => graph.nodes[e.toId])
    .filter((n): n is AssetNode => Boolean(n));

export const getAssetDependents = (graph: AssetGraph, id: string): AssetNode[] =>
  graph.edges
    .filter((e) => e.toId === id)
    .map((e) => graph.nodes[e.fromId])
    .filter((n): n is AssetNode => Boolean(n));

export function findAssets(graph: AssetGraph, query: { kind?: AssetKind; tag?: string; projectId?: string; text?: string }): AssetNode[] {
  const needle = query.text?.trim().toLowerCase() ?? '';
  return Object.values(graph.nodes).filter((node) => {
    if (query.kind && node.kind !== query.kind) return false;
    if (query.projectId && node.projectId !== query.projectId) return false;
    if (query.tag && !node.tags.includes(query.tag)) return false;
    if (needle && !node.name.toLowerCase().includes(needle) && !node.tags.some((t) => t.toLowerCase().includes(needle))) return false;
    return true;
  });
}
