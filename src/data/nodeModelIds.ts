// Node Space stores the model of a node as a stable id (data.selected). The label is what the UI shows and what the run
// code dispatches on; the model registry knows the model by its id (its 'nodes' alias), which is the id the pages use for the same
// model (APP-457), so a label can be reworded here
// without breaking saved graphs. Graphs saved before ids hold labels; they are migrated when they are read.
// A value that is neither a known id nor a known label is kept exactly as it is and reported as unknown: never dropped.

import { findEndpointChoice, listEndpointChoices } from '../services/customEndpoints.ts';
import { FAL_VIDEO_CATALOG } from '../services/falVideoCatalog.ts';
import { MACHGEN_VIDEO_MODELS } from '../services/machgenModels.ts';
import type { MachgenVideoModelId } from '../services/machgenModels.ts';
import { BYTEPLUS_VIDEO_MODELS, isByteplusVideoModelId } from '../services/byteplusModels.ts';
import type { ByteplusVideoModelId } from '../services/byteplusModels.ts';

export type NodeModelKind = 'image' | 'video' | 'image-upscale' | 'video-upscale' | 'music' | 'sfx';

/** `provider` is the key service the model registry is told about. `hidden` models open and run, but the picker does not offer them. */
export type NodeModel = { id: string; label: string; provider: string; kind: NodeModelKind; hidden?: boolean };

const model = (kind: NodeModelKind, provider: string, id: string, label: string, hidden?: boolean): NodeModel =>
  ({ id, label, provider, kind, ...(hidden ? { hidden } : {}) });

/** In picker order. An id must never change or be reused once released. */
export const NODE_MODELS: readonly NodeModel[] = [
  model('image', 'VEO Studio', 'veo-studio-image', 'VEO Studio Image'),
  model('image', 'gemini', 'imagen', 'Nano Banana 3'),
  model('image', 'gemini', 'gemini-pro', 'Gemini 3 Pro'),
  model('image', 'gemini', 'gemini-flash', 'Nano Banana 2 (fast)'),
  model('image', 'replicate', 'gemini-3-pro-image-replicate', 'Gemini 3 Pro (Replicate)'),
  model('image', 'replicate', 'seedream', 'Seedream'),
  model('image', 'replicate', 'flux-pro', 'Flux'),
  model('image', 'replicate', 'flux-2-klein', 'Flux 2 Klein'),
  model('image', 'replicate', 'flux-2-turbo', 'Flux 2 Turbo'),
  model('image', 'replicate', 'z-image', 'Z-Image'),
  model('image', 'replicate', 'z-turbo', 'Z-Turbo'),
  model('image', 'replicate', 'qwen-image', 'Qwen'),
  model('image', 'replicate', 'nano-banana-pro', 'Nano Banana Pro'),
  model('image', 'fal', 'qwen-max-fal-t2i', 'Qwen Image Max (FAL)'),
  model('image', 'fal', 'grok-image-fal', 'Grok Imagine (FAL)'),
  model('image', 'replicate', 'gpt-image-1-5', 'GPT Image 1.5'),
  model('image', 'replicate', 'gen4-turbo', 'Runway Gen-4 Turbo'),
  model('image', 'replicate', 'controlnet', 'ControlNet'),
  model('image', 'replicate', 'controlnet-scribble', 'ControlNet Scribble'),
  model('image', 'replicate', 'controlnet-normal', 'ControlNet Normal'),
  model('image', 'replicate', 'rodin-3d', 'Rodin 3D'),
  model('video', 'VEO Studio', 'veo-studio-video-8s', 'VEO Studio Video (8s)'),
  model('video', 'gemini', 'veo-3.1-fast', 'Veo 3.1 Fast'),
  model('video', 'gemini', 'veo-3.1', 'Veo 3.1'),
  model('video', 'replicate', 'seedance-1.5', 'Seedance 1.5'),
  model('video', 'replicate', 'kling-26', 'Kling 2.6'),
  model('video', 'replicate', 'wan-i2v', 'Wan I2V'),
  // The built-in fal catalog models (APP-876): id and label are the catalog's own, so the catalog stays the one list and a model
  // added there appears here. They run through the same generateCatalogVideo call as the Make Video page.
  ...FAL_VIDEO_CATALOG.filter((entry) => !entry.userAdded).map((entry) => model('video', 'fal', entry.id, entry.label)),
  // MachGen has no label in its typed catalog; the labels are the ones the Make Video page and the Project hub show (modelIdParity.test.ts
  // reads these lines), and the ids are machgenNodeId(model) (a test checks every MachGen video model has one).
  model('video', 'machgen', 'machgen-minimax-h3-turbo', 'MiniMax H3 Turbo (MachGen, fast, audio)'),
  model('video', 'machgen', 'machgen-minimax-h3', 'MiniMax H3 (MachGen, audio)'),
  model('video', 'machgen', 'machgen-ltx-23-pro', 'LTX-2.3 Pro 1080p (MachGen, audio)'),
  model('video', 'machgen', 'machgen-vidu-q3-turbo', 'Vidu Q3 Turbo (MachGen, audio)'),
  model('video', 'machgen', 'machgen-wan22-a14b', 'Wan 2.2 A14B (MachGen)'),
  // BytePlus ModelArk Seedance (APP-898): the id is BytePlus's own model id (the one the model registry already holds for it) and the label is
  // the one in byteplusModels.ts, so neither is typed twice.
  ...Object.values(BYTEPLUS_VIDEO_MODELS).map((spec) => model('video', 'byteplus', spec.id, spec.label)),
  model('image-upscale', 'replicate', 'crystal-upscaler', 'Crystal Upscaler'),
  model('image-upscale', 'replicate', 'clarity-upscaler', 'Clarity Upscaler'),
  model('image-upscale', 'replicate', 'topaz-upscale', 'Topaz Upscale'),
  model('image-upscale', 'replicate', 'real-esrgan-4x', 'Real-ESRGAN 4x'),
  model('video-upscale', 'replicate', 'crystal-video-upscaler', 'Crystal Video Upscaler'),
  model('video-upscale', 'replicate', 'topaz-video-upscale', 'Topaz Video Upscale'),
  model('music', 'Sonilo', 'sonilo-video-to-music', 'Sonilo Video-to-Music'),
  model('sfx', 'Sonilo', 'sonilo-video-to-sfx', 'Sonilo Video-to-SFX'),
];

/** The id a MachGen video model has on the Make Video page, in the Project hub and in Node Space. */
export const machgenNodeId = (model: string): string => `machgen-${model.toLowerCase().replace(/\./g, '')}`;

const MACHGEN_BY_NODE_ID = new Map<string, MachgenVideoModelId>((Object.keys(MACHGEN_VIDEO_MODELS) as MachgenVideoModelId[]).map((entry) => [machgenNodeId(entry), entry]));

/** How a Video node runs a model it holds as a catalog entry: a fal catalog id, a MachGen model or a BytePlus model. Anything else is run by its label. */
export type NodeVideoRoute = { via: 'fal-catalog'; id: string } | { via: 'machgen'; model: MachgenVideoModelId } | { via: 'byteplus'; model: ByteplusVideoModelId };

export const nodeVideoRoute = (value: string | null | undefined): NodeVideoRoute | null => {
  const found = findNodeModel(value);
  if (!found || found.kind !== 'video') return null;
  if (found.provider === 'fal') return { via: 'fal-catalog', id: found.id };
  if (found.provider === 'byteplus' && isByteplusVideoModelId(found.id)) return { via: 'byteplus', model: found.id };
  const machgen = MACHGEN_BY_NODE_ID.get(found.id);
  return machgen ? { via: 'machgen', model: machgen } : null;
};

/** The node types whose data.selected is a model. A Sampler's value is a preset, not a model, and is left alone. */
export const NODE_TYPE_MODEL_KINDS: Readonly<Record<string, readonly NodeModelKind[]>> = {
  model: ['image'],
  video: ['video'],
  upscale: ['image-upscale', 'video-upscale'],
  music: ['music'],
  sfx: ['sfx'],
};

const byId = new Map(NODE_MODELS.map((entry) => [entry.id, entry]));
const byLabel = new Map(NODE_MODELS.map((entry) => [entry.label, entry]));
// Labels that were reworded after graphs had been saved with them.
byLabel.set('Imagen', byId.get('imagen')!);

/** The model a stored value means: an id, or the label an older graph holds. */
export const findNodeModel = (value: string | null | undefined): NodeModel | undefined => {
  const key = (value ?? '').trim();
  return key ? byId.get(key) ?? byLabel.get(key) : undefined;
};

/** The id to store for a value; an unknown value is returned unchanged. */
export const nodeModelId = (value: string): string => findNodeModel(value)?.id ?? value;

/** The label to show (and to look a model up by in the registry) for a value; an unknown value is returned unchanged. */
export const nodeModelLabel = (value: string | null | undefined): string => findNodeModel(value)?.label ?? (value ?? '').trim();

export const nodeModelsOfKind = (...kinds: NodeModelKind[]): NodeModel[] => NODE_MODELS.filter((entry) => kinds.includes(entry.kind));

export const nodeModelsForType = (nodeType: string): NodeModel[] => nodeModelsOfKind(...(NODE_TYPE_MODEL_KINDS[nodeType] ?? []));

export const nodeModelLabels = (...kinds: NodeModelKind[]): string[] => nodeModelsOfKind(...kinds).map((entry) => entry.label);

/** What the model registry is told about the models of a kind: the same id the pages use, the label for people. */
export const nodeModelCatalog = (...kinds: NodeModelKind[]): Array<{ id: string; label: string; provider: string }> =>
  nodeModelsOfKind(...kinds).map(({ id, label, provider }) => ({ id, label, provider }));

export const nodeModelProvider = (value: string): string => findNodeModel(value)?.provider ?? 'Node provider';

// Model and Video nodes also run the models of the user's own endpoints (Settings > AI providers). Such a node stores the
// endpoint model id, which is also what the model registry and the run code know it by.
const ENDPOINT_NODE_TYPES: Readonly<Record<string, 'image' | 'video'>> = { model: 'image', video: 'video' };

export const endpointNodeModels = (nodeType: string | undefined): Array<{ id: string; label: string }> => {
  const media = ENDPOINT_NODE_TYPES[nodeType ?? ''];
  return media ? listEndpointChoices(media).map(({ id, label }) => ({ id, label })) : [];
};

export const findEndpointNodeModel = (nodeType: string | undefined, value: string | null | undefined) => {
  const media = ENDPOINT_NODE_TYPES[nodeType ?? ''];
  return media ? findEndpointChoice((value ?? '').trim(), media) : undefined;
};

export const isUnknownNodeModel = (nodeType: string | undefined, selected: string | null | undefined): boolean =>
  Boolean(NODE_TYPE_MODEL_KINDS[nodeType ?? ''] && (selected ?? '').trim() && !findNodeModel(selected) && !findEndpointNodeModel(nodeType, selected));

/** What data.selected should hold for a node of this type. */
export const storedNodeSelection = (nodeType: string | undefined, selected: string): string =>
  (NODE_TYPE_MODEL_KINDS[nodeType ?? ''] ? nodeModelId(selected) : selected);

/** A value given by an agent: a label or an id, forgiving about letter case. Unknown values are returned unchanged. */
export const resolveNodeModelInput = (nodeType: string | undefined, value: string): string => {
  if (!NODE_TYPE_MODEL_KINDS[nodeType ?? '']) return value;
  const exact = findNodeModel(value);
  if (exact) return exact.id;
  const wanted = value.trim().toLowerCase();
  return [...nodeModelsForType(nodeType!), ...endpointNodeModels(nodeType)].find((entry) => entry.label.toLowerCase() === wanted || entry.id.toLowerCase() === wanted)?.id ?? value;
};

type ModelNodeLike = { id: string; type?: string; data?: { selected?: unknown } };
export type UnknownNodeModel = { nodeId: string; value: string };

export const findUnknownNodeModels = (nodes: readonly ModelNodeLike[]): UnknownNodeModel[] => nodes.flatMap((node) => {
  const selected = node.data?.selected;
  return typeof selected === 'string' && isUnknownNodeModel(node.type, selected) ? [{ nodeId: node.id, value: selected }] : [];
});

/** Turns the labels in a list of nodes into ids. Nodes that need no change are returned as they were, and so is the list. */
export const migrateNodeModels = <T extends ModelNodeLike>(nodes: T[]): T[] => {
  let changed = false;
  const next = nodes.map((node) => {
    const selected = node.data?.selected;
    if (typeof selected !== 'string') return node;
    const stored = storedNodeSelection(node.type, selected);
    if (stored === selected) return node;
    changed = true;
    return { ...node, data: { ...node.data, selected: stored } };
  });
  return changed ? next : nodes;
};
