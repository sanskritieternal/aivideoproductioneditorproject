/**
 * Node recipes: a graph as a small data file that can be given to another person. A recipe holds a name, a picture, the steps, their
 * settings and the names of the keys they need. It never holds a key, an address, a file or a link to a shot.
 *
 * A recipe file comes from somebody else, so nothing in it is trusted: sizes are limited, only settings named below are read, unknown
 * steps are left out with a message, the needed keys are worked out here, and nothing is run or fetched. Pure.
 */
import { NODE_PROVIDER_KINDS } from '../services/nodeRunPolicy.ts';
import { listedBatchCost } from '../services/batchEstimate.ts';
import { checkConnection, findGraphPortIssues } from './nodePortTypes.ts';
import { findNodeModel, nodeModelLabel, NODE_TYPE_MODEL_KINDS, resolveNodeModelInput } from './nodeModelIds.ts';
import { NODE_PORTS, paletteItems, type NodeKind } from './nodeSpaceBlueprints.ts';

export const NODE_RECIPE_KIND = 'ai-video-studio-node-recipe';
export const NODE_RECIPE_VERSION = 1;
export const RECIPE_LIMITS = { fileChars: 2_000_000, pictureChars: 1_000_000, nodes: 120, edges: 300, name: 80, description: 600, label: 80, text: 8000 } as const;

export type RecipeNode = { id: string; type: NodeKind; position: { x: number; y: number }; data: { label?: string; value?: string; selected?: string; params?: Record<string, string | number | boolean> } };
export type RecipeEdge = { source: string; target: string; sourceHandle: string; targetHandle: string };
export type RecipeInput = { nodeId: string; label: string; needs: 'picture or video' | 'text' };
export type NodeRecipe = {
  kind: typeof NODE_RECIPE_KIND; version: number; name: string; description: string; picture?: string;
  inputs: RecipeInput[]; needs: string[]; nodes: RecipeNode[]; edges: RecipeEdge[];
};

/** The names people know for the services a step can use. */
const SERVICE_NAMES: Record<string, string> = { 'veo studio': 'VEO Studio', gemini: 'Gemini', replicate: 'Replicate', fal: 'fal', machgen: 'MachGen', byteplus: 'BytePlus', sonilo: 'Sonilo', codex: 'Codex sign-in' };
export const serviceName = (id: string): string => SERVICE_NAMES[id.toLowerCase().replace(/-/g, ' ')] ?? id;

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const own = (record: Record<string, unknown>, key: string): unknown => (Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined);
const isKind = (type: unknown): type is NodeKind => typeof type === 'string' && Object.prototype.hasOwnProperty.call(NODE_PORTS, type);
const SECRET = /\b(?:sk-[\w-]{16,}|AIza[\w-]{20,}|r8_\w{20,}|gh[pousr]_\w{20,}|xai-\w{20,}|key[-_]\w{20,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:\w{16,})\b|\bBearer\s+\S{16,}/gi;

const text = (value: unknown, max: number, lines = false): string => {
  if (typeof value !== 'string') return '';
  // Control characters are dropped; line breaks stay in prompts only.
  const clean = [...value.slice(0, max * 2)].filter((c) => { const n = c.codePointAt(0)!; return n === 10 || n === 9 || (n >= 32 && n !== 127); }).join('');
  return (lines ? clean : clean.replace(/\s+/g, ' ')).trim().slice(0, max);
};

type ParamKind = 'number' | 'boolean' | 'word' | 'text';
const RATIO: Record<string, ParamKind> = { aspectRatio: 'word', aspectRatioMode: 'word', customAspectRatio: 'word' };
/** Every setting a recipe may carry. What is not here (addresses, LUT files, previews, shot links) is left out. */
const PARAMS: Partial<Record<NodeKind, Record<string, ParamKind>>> = {
  camera: { movementId: 'word', movement2Id: 'word', lensId: 'word', shotTypeId: 'word' },
  model: { ...RATIO, imageSize: 'word' },
  video: { ...RATIO, duration: 'number', resolution: 'word' },
  upscale: { scale: 'number', resolution: 'word' },
  filter: { brightness: 'number', contrast: 'number', saturate: 'number', hueRotate: 'number', blur: 'number', grain: 'number', halation: 'number', bloom: 'number', vignette: 'number', lut: 'word', lutIntensity: 'number' },
  chroma: { keyColor: 'word', tolerance: 'number' },
  blend: { mode: 'word', opacity: 'number' },
  sketch: { strength: 'number' },
  openpose: { includeFace: 'boolean', includeHands: 'boolean' },
  depth: { model: 'word' },
  faceRestore: { model: 'word' },
  llm: { systemPrompt: 'text', model: 'word' },
};
const TEXT_NODES = new Set<NodeKind>(['prompt', 'llm', 'music', 'sfx']);
const DROPPED: Record<string, string> = { loraUrl: 'the address of its LoRA', lutText: 'its LUT file' };
/** What the page sets when a step names no usable model. */
const USUAL_MODEL: Partial<Record<NodeKind, string>> = { model: 'imagen', video: 'veo-3.1-fast', upscale: 'crystal-upscaler', music: 'sonilo-video-to-music', sfx: 'sonilo-video-to-sfx' };
const nodeName = (type: NodeKind) => paletteItems.find((item) => item.type === type)?.label ?? type;

export type CleanGraph = { nodes: RecipeNode[]; edges: RecipeEdge[]; notes: string[] };

/** The one gate every recipe and every planned graph goes through, when it is made and when it is opened. */
export const cleanGraph = (rawNodes: unknown, rawEdges: unknown): CleanGraph => {
  const notes: string[] = [];
  const nodes = new Map<string, RecipeNode>();
  const listed = Array.isArray(rawNodes) ? rawNodes : [];
  const links = Array.isArray(rawEdges) ? rawEdges : [];
  if (listed.length > RECIPE_LIMITS.nodes) notes.push(`Only the first ${RECIPE_LIMITS.nodes} of ${listed.length} steps were read.`);
  let secrets = false;
  const words = (value: unknown, max: number) => text(value, max, true).replace(SECRET, () => { secrets = true; return '[removed]'; });
  for (const entry of listed.slice(0, RECIPE_LIMITS.nodes)) {
    if (!isRecord(entry)) { notes.push('A step without content was left out.'); continue; }
    const type = own(entry, 'type');
    const id = text(own(entry, 'id'), 80);
    if (!isKind(type)) { notes.push(`A step of the kind "${text(type, 40) || 'unknown'}" was left out: this editor does not know it.`); continue; }
    if (!id || nodes.has(id)) { notes.push(`A ${nodeName(type)} step was left out: it has no id of its own.`); continue; }
    const position = isRecord(entry.position) ? entry.position : {};
    const at = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(-50000, Math.min(50000, v))) : 0);
    const data = isRecord(entry.data) ? entry.data : {};
    const label = words(data.label, RECIPE_LIMITS.label).replace(/\s+/g, ' ') || nodeName(type);
    const node: RecipeNode = { id, type, position: { x: at(position.x), y: at(position.y) }, data: { label } };
    if (type === 'imageInput') {
      node.data.value = '';
    } else if (TEXT_NODES.has(type)) {
      node.data.value = words(data.value, RECIPE_LIMITS.text);
    }
    const selected = text(data.selected, 120);
    if (selected && NODE_TYPE_MODEL_KINDS[type]) {
      const model = findNodeModel(resolveNodeModelInput(type, selected));
      if (model && NODE_TYPE_MODEL_KINDS[type].includes(model.kind)) node.data.selected = model.id;
      else notes.push(`${label}: the model "${selected.replace(SECRET, '[removed]')}" is not known here, so the usual model is set. Check it before you run.`);
    } else if (selected && type === 'sampler' && /^[\w .-]{1,40}$/.test(selected)) node.data.selected = selected;
    if (!node.data.selected && USUAL_MODEL[type]) node.data.selected = USUAL_MODEL[type];
    const given = isRecord(data.params) ? data.params : {};
    const params: Record<string, string | number | boolean> = {};
    for (const [key, kind] of Object.entries(PARAMS[type] ?? {})) {
      const value = own(given, key);
      if (kind === 'number' && typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 10000) params[key] = value;
      else if (kind === 'boolean' && typeof value === 'boolean') params[key] = value;
      else if (kind === 'word' && typeof value === 'string' && /^[\w .:#%/-]{1,60}$/.test(value) && !value.includes('//') && !value.match(SECRET)) params[key] = value;
      else if (kind === 'text' && typeof value === 'string') params[key] = words(value, RECIPE_LIMITS.text);
    }
    for (const [key, what] of Object.entries(DROPPED)) if (own(given, key)) notes.push(`${label}: ${what} is not part of a recipe.`);
    if (type === 'filter' && own(given, 'lutText')) params.lut = 'none';
    if (Object.keys(params).length) node.data.params = params;
    nodes.set(id, node);
  }
  if (secrets) notes.push('Something that looks like a key was removed from a text.');
  const edges: RecipeEdge[] = [];
  const taken = new Set<string>();
  let lost = 0;
  for (const entry of links.slice(0, RECIPE_LIMITS.edges)) {
    const source = isRecord(entry) && typeof entry.source === 'string' ? nodes.get(entry.source) : undefined;
    const target = isRecord(entry) && typeof entry.target === 'string' ? nodes.get(entry.target) : undefined;
    if (!source || !target) { lost += 1; continue; }
    const output = NODE_PORTS[source.type].output;
    const targetHandle = text((entry as Record<string, unknown>).targetHandle, 40);
    const check = checkConnection(source.type, target.type, targetHandle);
    const key = `${target.id}\n${targetHandle}`;
    if (!output || !check.ok || taken.has(key)) { lost += 1; if (check.reason) notes.push(`${source.data.label} to ${target.data.label}: ${check.reason}`); continue; }
    taken.add(key);
    edges.push({ source: source.id, target: target.id, sourceHandle: output, targetHandle });
  }
  if (links.length > RECIPE_LIMITS.edges) notes.push(`Only the first ${RECIPE_LIMITS.edges} connections were read.`);
  if (lost) notes.push(`${lost} connection${lost === 1 ? ' was' : 's were'} left out because ${lost === 1 ? 'it does' : 'they do'} not fit.`);
  return { nodes: [...nodes.values()], edges, notes: [...new Set(notes)] };
};

/** The services whose key a graph needs. Worked out from its steps, never read from a file. */
export const neededKeys = (nodes: ReadonlyArray<{ type?: string; data: { selected?: string; params?: Record<string, unknown> } }>): string[] => {
  const found = nodes.flatMap((node): string[] => {
    if (!NODE_PROVIDER_KINDS.has(node.type ?? '')) return [];
    if (NODE_TYPE_MODEL_KINDS[node.type!]) {
      const model = findNodeModel(node.data.selected);
      return model ? [serviceName(model.provider)] : node.data.selected ? ['Your own endpoint'] : [];
    }
    return [node.type === 'llm' && node.data.params?.model === 'codex' ? serviceName('codex') : 'Replicate'];
  });
  return [...new Set(found)].sort();
};

export const recipeInputs = (nodes: RecipeNode[], edges: RecipeEdge[]): RecipeInput[] => nodes.flatMap((node): RecipeInput[] => {
  const label = node.data.label || node.id;
  if (node.type === 'imageInput') return [{ nodeId: node.id, label, needs: 'picture or video' }];
  if (node.type === 'prompt' && !edges.some((edge) => edge.target === node.id)) return [{ nodeId: node.id, label, needs: 'text' }];
  return [];
});

export type GraphCost = { steps: number; total: number; priced: number; unpriced: number; text: string };

/** What one run costs by the price list. Steps the list does not know are counted, not guessed. */
export const graphCost = (nodes: ReadonlyArray<{ type?: string; data: { selected?: string; params?: Record<string, unknown> } }>): GraphCost => {
  const paid = nodes.filter((node) => NODE_PROVIDER_KINDS.has(node.type ?? ''));
  const media = paid.filter((node) => node.type === 'model' || node.type === 'video');
  const { total, priced } = listedBatchCost(media.map((node) => ({ label: nodeModelLabel(node.data.selected), kind: node.type === 'video' ? 'video' as const : 'image' as const, seconds: Number(node.data.params?.duration) || undefined })));
  const unpriced = paid.length - priced;
  const line = !paid.length ? 'Free: every step runs on this computer.'
    : `Cost of one run: ${priced ? `about $${total.toFixed(2)}` : 'not in the price list'}${priced && unpriced ? `, and ${unpriced} step${unpriced === 1 ? '' : 's'} without a known price` : ''}.`;
  return { steps: paid.length, total, priced, unpriced, text: line };
};

const cleanPicture = (value: unknown): string | undefined => (typeof value === 'string' && value.length <= RECIPE_LIMITS.pictureChars
  && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : undefined);

export const makeRecipe = (input: { name: string; description?: string; picture?: string; nodes: unknown; edges: unknown }): { recipe: NodeRecipe; notes: string[] } => {
  const name = text(input.name, RECIPE_LIMITS.name);
  if (!name) throw new Error('Give the recipe a name.');
  const graph = cleanGraph(input.nodes, input.edges);
  if (!graph.nodes.length) throw new Error('There are no steps to save.');
  const picture = cleanPicture(input.picture);
  if (input.picture && !picture) throw new Error('The picture must be a PNG, JPEG or WebP smaller than 700 KB.');
  return {
    recipe: {
      kind: NODE_RECIPE_KIND, version: NODE_RECIPE_VERSION, name, description: text(input.description, RECIPE_LIMITS.description).replace(SECRET, '[removed]'), ...(picture ? { picture } : {}),
      inputs: recipeInputs(graph.nodes, graph.edges), needs: neededKeys(graph.nodes), nodes: graph.nodes, edges: graph.edges,
    },
    notes: graph.notes,
  };
};

export type OpenedRecipe = { ok: true; recipe: NodeRecipe; notes: string[] } | { ok: false; error: string };

export const openRecipe = (file: string): OpenedRecipe => {
  if (typeof file !== 'string' || !file.trim()) return { ok: false, error: 'The file is empty.' };
  if (file.length > RECIPE_LIMITS.fileChars) return { ok: false, error: 'The file is too large for a recipe (at most 2 MB).' };
  let raw: unknown;
  try { raw = JSON.parse(file); } catch { return { ok: false, error: 'The file is not a recipe: it cannot be read as JSON.' }; }
  if (!isRecord(raw) || raw.kind !== NODE_RECIPE_KIND) return { ok: false, error: isRecord(raw) && raw.kind === 'ai-video-studio-node-graph' ? 'This is a graph file, not a recipe. Use "Open graph file".' : 'This file is not a node recipe.' };
  if (typeof raw.version !== 'number' || raw.version > NODE_RECIPE_VERSION) return { ok: false, error: 'This recipe was made with a newer version of the editor. Update the editor to open it.' };
  const graph = cleanGraph(raw.nodes, raw.edges);
  if (!graph.nodes.length) return { ok: false, error: 'No step of this recipe can be used here.' };
  const picture = cleanPicture(raw.picture);
  const notes = [...graph.notes, ...(raw.picture && !picture ? ['The picture of the recipe could not be used and was left out.'] : [])];
  return {
    ok: true, notes,
    recipe: {
      kind: NODE_RECIPE_KIND, version: NODE_RECIPE_VERSION, name: text(raw.name, RECIPE_LIMITS.name) || 'Recipe without a name', description: text(raw.description, RECIPE_LIMITS.description),
      ...(picture ? { picture } : {}), inputs: recipeInputs(graph.nodes, graph.edges), needs: neededKeys(graph.nodes), nodes: graph.nodes, edges: graph.edges,
    },
  };
};

/** What still has to be done before the graph can run, in plain words. */
export const recipeProblems = (nodes: RecipeNode[], edges: RecipeEdge[]): string[] => findGraphPortIssues(nodes, edges);

/** New ids and a free place on the canvas, so a recipe never replaces what is there. */
export const placeRecipe = <T extends { position: { x: number; y: number } }>(recipe: Pick<NodeRecipe, 'nodes' | 'edges'>, existing: readonly T[], nextId: (type: NodeKind) => string): { nodes: RecipeNode[]; edges: Array<RecipeEdge & { id: string }> } => {
  const minX = Math.min(...recipe.nodes.map((n) => n.position.x));
  const minY = Math.min(...recipe.nodes.map((n) => n.position.y));
  const left = existing.length ? Math.min(...existing.map((n) => n.position.x)) : 80;
  const top = existing.length ? Math.max(...existing.map((n) => n.position.y)) + 420 : 80;
  const ids = new Map(recipe.nodes.map((node) => [node.id, nextId(node.type)]));
  return {
    nodes: recipe.nodes.map((node) => ({ ...node, id: ids.get(node.id)!, position: { x: node.position.x - minX + left, y: node.position.y - minY + top } })),
    edges: recipe.edges.map((edge) => ({ ...edge, source: ids.get(edge.source)!, target: ids.get(edge.target)!, id: `e-${ids.get(edge.source)}-${ids.get(edge.target)}-${edge.targetHandle}` })),
  };
};
