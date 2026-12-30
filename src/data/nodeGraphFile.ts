// Node Space graph files (audit D-021): a graph can be written to a file and read back, so it can be kept, shared or moved to another project.
// The file holds the nodes (type, position, label, value, chosen model, settings) and the connections. Pictures and clips are not inside it:
// an Image In node keeps only the name of its media, which is looked up again in the project that opens the file.
// Version 2 holds a node's model as a stable id (data/nodeModelIds); version 1 held its label and is converted when read.
import { NODE_SHOT_PARAM } from '../utils/nodeShotLink.ts';
import { findUnknownNodeModels, nodeModelLabel, NODE_TYPE_MODEL_KINDS, storedNodeSelection } from './nodeModelIds.ts';
import { findGraphPortIssues } from './nodePortTypes.ts';
import { NODE_PORTS } from './nodeSpaceBlueprints.ts';

export const NODE_GRAPH_FILE_KIND = 'ai-video-studio-node-graph';
export const NODE_GRAPH_FILE_VERSION = 2;

type FileNode = { id: string; type: string; position: { x: number; y: number }; data: { label?: string; value?: string; selected?: string; params?: Record<string, unknown> } };
type FileEdge = { id?: string; source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null };
export type NodeGraphFile = { kind: typeof NODE_GRAPH_FILE_KIND; version: number; nodes: FileNode[]; edges: FileEdge[] };

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

/** The text of a graph file for the given nodes and edges. Only what is listed above is written. */
export const serializeNodeGraph = (nodes: Array<{ id: string; type?: string; position: { x: number; y: number }; data?: Record<string, unknown> }>, edges: FileEdge[]): string => {
  const file: NodeGraphFile = {
    kind: NODE_GRAPH_FILE_KIND,
    version: NODE_GRAPH_FILE_VERSION,
    nodes: nodes.map((node) => {
      const data = node.data ?? {};
      return {
        id: node.id,
        type: String(node.type ?? ''),
        position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
        data: {
          ...(typeof data.label === 'string' ? { label: data.label } : {}),
          ...(typeof data.value === 'string' ? { value: data.value } : {}),
          ...(typeof data.selected === 'string' ? { selected: storedNodeSelection(node.type, data.selected) } : {}),
          ...(isRecord(data.params) ? { params: data.params } : {}),
        },
      };
    }),
    edges: edges.map(({ id, source, target, sourceHandle, targetHandle }) => ({ id, source, target, sourceHandle, targetHandle })),
  };
  return JSON.stringify(file, null, 2);
};

export type ParsedNodeGraph = { ok: boolean; error?: string; nodes: FileNode[]; edges: FileEdge[]; issues: string[] };

/** Reads a graph file. A file that is not a graph, from a newer version, or with unknown node types is refused with a reason; type problems are listed, not hidden. */
export const parseNodeGraph = (text: string): ParsedNodeGraph => {
  const fail = (error: string): ParsedNodeGraph => ({ ok: false, error, nodes: [], edges: [], issues: [] });
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return fail('The file is not valid JSON.'); }
  if (!isRecord(raw) || raw.kind !== NODE_GRAPH_FILE_KIND) return fail('This is not a Node Space graph file.');
  if (finite(raw.version, 0) > NODE_GRAPH_FILE_VERSION) return fail('This graph file is from a newer version of the editor. Update the editor to open it.');
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return fail('The file has no nodes or no connections list.');
  const nodes: FileNode[] = [];
  const ids = new Set<string>();
  for (const entry of raw.nodes) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.type !== 'string') return fail('A node in the file has no id or type.');
    if (!(entry.type in NODE_PORTS)) return fail(`The file has a node type this editor does not know: "${entry.type}".`);
    if (ids.has(entry.id)) return fail(`The node id "${entry.id}" appears twice.`);
    ids.add(entry.id);
    const position = isRecord(entry.position) ? entry.position : {};
    const data = isRecord(entry.data) ? entry.data : {};
    nodes.push({
      id: entry.id, type: entry.type, position: { x: finite(position.x, 0), y: finite(position.y, 0) },
      data: {
        ...(typeof data.label === 'string' ? { label: data.label } : {}),
        ...(typeof data.value === 'string' ? { value: data.value } : {}),
        ...(typeof data.selected === 'string' ? { selected: storedNodeSelection(entry.type, data.selected) } : {}),
        ...(isRecord(data.params) ? { params: data.params } : {}),
      },
    });
  }
  const edges: FileEdge[] = [];
  for (const entry of raw.edges) {
    if (!isRecord(entry) || typeof entry.source !== 'string' || typeof entry.target !== 'string') return fail('A connection in the file has no source or target.');
    if (!ids.has(entry.source) || !ids.has(entry.target)) return fail('A connection points to a node that is not in the file.');
    edges.push({
      id: typeof entry.id === 'string' ? entry.id : `e-${entry.source}-${entry.target}-${edges.length}`,
      source: entry.source, target: entry.target,
      sourceHandle: typeof entry.sourceHandle === 'string' ? entry.sourceHandle : null,
      targetHandle: typeof entry.targetHandle === 'string' ? entry.targetHandle : null,
    });
  }
  const unknown = findUnknownNodeModels(nodes).map(({ nodeId, value }) => `Node ${nodeId} uses a model this editor does not know: "${value}". It is kept; choose another model before running.`);
  return { ok: true, nodes, edges, issues: [...findGraphPortIssues(nodes, edges), ...unknown] };
};

type RunNode = { id: string; type?: string; position: { x: number; y: number }; data: { label?: string; value?: string; selected?: string; params?: Record<string, unknown> } };

/**
 * The identity of a graph for review and for resuming a saved job. It names models by label, as jobs saved before model ids
 * did, so those can still be resumed; a node's link to a storyboard shot changes nothing about what runs and is left out.
 */
export const nodeRunFingerprint = (nodes: readonly RunNode[], edges: readonly FileEdge[], executionMode: string): string => JSON.stringify({
  nodes: nodes.map((node) => {
    const { label, value, selected, params } = node.data;
    let runParams = params;
    if (params) {
      // A shot link, and the preview a run writes on a box, change nothing about what runs; neither does where the box sits (audit F-0039).
      const { [NODE_SHOT_PARAM]: _link, previewUrl: _url, previewType: _type, ...rest } = params as Record<string, unknown>;
      runParams = Object.keys(rest).length ? rest as typeof params : undefined;
    }
    const model = typeof selected === 'string' && NODE_TYPE_MODEL_KINDS[node.type ?? ''] ? nodeModelLabel(selected) : selected;
    return { id: node.id, type: node.type, data: { label, value, selected: model, params: runParams } };
  }),
  edges: edges.map(({ id, source, target, sourceHandle, targetHandle }) => ({ id, source, target, sourceHandle, targetHandle })),
  executionMode,
});

/** Whether a saved job's fingerprint is this graph's. Jobs saved earlier also held where each box sat and its preview. */
export const sameGraph = (stored: string, current: string): boolean => {
  if (stored === current) return true;
  try {
    const graph = JSON.parse(stored) as { nodes: Array<{ position?: unknown; data: { params?: Record<string, unknown> } }> };
    graph.nodes.forEach((node) => {
      delete node.position;
      if (!node.data.params) return;
      delete node.data.params.previewUrl;
      delete node.data.params.previewType;
      if (!Object.keys(node.data.params).length) delete node.data.params;
    });
    return JSON.stringify(graph) === current;
  } catch { return false; }
};
