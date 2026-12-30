import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findUnknownNodeModels, isUnknownNodeModel, migrateNodeModels, NODE_MODELS, NODE_TYPE_MODEL_KINDS,
  machgenNodeId, nodeModelId, nodeModelLabel, nodeVideoRoute, resolveNodeModelInput, storedNodeSelection,
} from './nodeModelIds.ts';
import { FAL_VIDEO_CATALOG, buildCatalogRequestInput, getFalVideoCatalogEntry } from '../services/falVideoCatalog.ts';
import { MACHGEN_VIDEO_MODELS } from '../services/machgenModels.ts';
import { BYTEPLUS_HOST, BYTEPLUS_VIDEO_MODELS, buildByteplusVideoRequest, runByteplusVideo } from '../services/byteplusModels.ts';
import type { ByteplusFetch } from '../services/byteplusModels.ts';
import { NODE_GRAPH_FILE_VERSION, nodeRunFingerprint, sameGraph, parseNodeGraph, serializeNodeGraph } from './nodeGraphFile.ts';
import { buildNodeCapabilityAudit } from './nodeCapabilityAudit.ts';

test('every node model has a unique id and label, and no id is another model\'s label', () => {
  assert.equal(new Set(NODE_MODELS.map((entry) => entry.id)).size, NODE_MODELS.length);
  assert.equal(new Set(NODE_MODELS.map((entry) => entry.label)).size, NODE_MODELS.length);
  for (const entry of NODE_MODELS) {
    assert.match(entry.id, /^[a-z0-9.-]+$/);
    assert.ok(NODE_MODELS.every((other) => other === entry || other.label !== entry.id));
    assert.equal(nodeModelId(entry.label), entry.id);
    assert.equal(nodeModelId(entry.id), entry.id);
    assert.equal(nodeModelLabel(entry.id), entry.label);
    assert.ok(Object.values(NODE_TYPE_MODEL_KINDS).some((kinds) => kinds.includes(entry.kind)));
  }
});

test('ids released in graph file version 2 stay as they are', () => {
  const pairs: Array<[string, string]> = [
    ['imagen', 'Nano Banana 3'], ['veo-3.1-fast', 'Veo 3.1 Fast'], ['veo-studio-video-8s', 'VEO Studio Video (8s)'],
    ['crystal-upscaler', 'Crystal Upscaler'], ['sonilo-video-to-music', 'Sonilo Video-to-Music'], ['sonilo-video-to-sfx', 'Sonilo Video-to-SFX'],
  ];
  for (const [id, label] of pairs) assert.equal(nodeModelLabel(id), label);
});

test('an older graph is migrated; sampler presets and unknown models are kept, unknown ones flagged', () => {
  const nodes = [
    { id: 'm', type: 'model', data: { selected: 'Nano Banana 2 (fast)' } },
    { id: 's', type: 'sampler', data: { selected: 'Cinematic' } },
    { id: 'v', type: 'video', data: { selected: 'Retired Video 9' } },
    { id: 'u', type: 'upscale', data: { selected: 'Topaz Video Upscale' } },
    { id: 'p', type: 'prompt', data: {} },
  ];
  const next = migrateNodeModels(nodes);
  assert.deepEqual(next.map((node) => node.data.selected), ['gemini-flash', 'Cinematic', 'Retired Video 9', 'topaz-video-upscale', undefined]);
  assert.equal(next[1], nodes[1]);
  assert.equal(migrateNodeModels(next), next);
  assert.deepEqual(findUnknownNodeModels(next), [{ nodeId: 'v', value: 'Retired Video 9' }]);
  assert.equal(isUnknownNodeModel('sampler', 'Anything'), false);
  assert.equal(storedNodeSelection('sampler', 'Flux'), 'Flux');
});

test('the capability check graph names only known models', () => {
  const { nodes } = buildNodeCapabilityAudit('file:///a.jpg', 'file:///b.mp4');
  assert.deepEqual(findUnknownNodeModels(nodes), []);
});

test('an agent may give a label or an id, in any letter case', () => {
  assert.equal(resolveNodeModelInput('model', 'Flux'), 'flux-pro');
  assert.equal(resolveNodeModelInput('model', 'flux-pro'), 'flux-pro');
  assert.equal(resolveNodeModelInput('video', ' kling 2.6 '), 'kling-26');
  assert.equal(resolveNodeModelInput('model', 'Nothing Such'), 'Nothing Such');
  assert.equal(resolveNodeModelInput('sampler', 'Fast'), 'Fast');
});

test('a version 1 graph file opens with ids, keeps an unknown model and lists it; saving writes version 2', () => {
  const text = JSON.stringify({ kind: 'ai-video-studio-node-graph', version: 1, edges: [], nodes: [
    { id: 'a', type: 'video', data: { label: 'Video', selected: 'Veo 3.1', params: { shotId: 'shot_1' } } },
    { id: 'b', type: 'model', data: { label: 'Model', selected: 'Someone Else 5' } },
  ] });
  const back = parseNodeGraph(text);
  assert.equal(back.ok, true);
  assert.deepEqual(back.nodes.map((node) => node.data.selected), ['veo-3.1', 'Someone Else 5']);
  assert.deepEqual(back.nodes[0].data.params, { shotId: 'shot_1' });
  assert.ok(back.issues.some((issue) => /Someone Else 5/.test(issue)));
  const saved = JSON.parse(serializeNodeGraph([{ id: 'a', type: 'video', position: { x: 0, y: 0 }, data: { selected: 'Veo 3.1' } }], []));
  assert.equal(NODE_GRAPH_FILE_VERSION, 2);
  assert.equal(saved.version, 2);
  assert.equal(saved.nodes[0].data.selected, 'veo-3.1');
});

test('the run fingerprint matches the one jobs saved before model ids, and ignores the shot link', () => {
  const position = { x: 1, y: 2 };
  const legacy = JSON.stringify({
    nodes: [{ id: 'm', type: 'model', position, data: { label: 'Model', selected: 'Flux', params: { aspectRatio: '1:1' } } }, { id: 'p', type: 'prompt', position, data: { label: 'Prompt', value: 'x' } }],
    edges: [{ id: 'e', source: 'p', target: 'm', sourceHandle: 'prompt', targetHandle: 'prompt' }],
    executionMode: 'hybrid',
  });
  const now = nodeRunFingerprint([
    { id: 'm', type: 'model', position, data: { label: 'Model', selected: 'flux-pro', params: { aspectRatio: '1:1', shotId: 'shot_1' } } },
    { id: 'p', type: 'prompt', position, data: { label: 'Prompt', value: 'x', params: { shotId: 'shot_2' } } },
  ], [{ id: 'e', source: 'p', target: 'm', sourceHandle: 'prompt', targetHandle: 'prompt' }], 'hybrid');
  assert.ok(sameGraph(legacy, now));
  assert.ok(!sameGraph(legacy.replace('"value":"x"', '"value":"y"'), now));
});

test('a Video node runs a fal catalog model through the catalog and a MachGen model through MachGen (APP-876)', () => {
  const kling = FAL_VIDEO_CATALOG.find((entry) => !entry.userAdded)!;
  assert.deepEqual(nodeVideoRoute(kling.id), { via: 'fal-catalog', id: kling.id });
  assert.deepEqual(nodeVideoRoute(kling.label), { via: 'fal-catalog', id: kling.id });
  assert.deepEqual(nodeVideoRoute('machgen-ltx-23-pro'), { via: 'machgen', model: 'LTX-2.3-Pro' });
  assert.deepEqual(nodeVideoRoute('MiniMax H3 Turbo (MachGen, fast, audio)'), { via: 'machgen', model: 'MiniMax-H3-Turbo' });
  assert.equal(nodeVideoRoute('veo-3.1'), null);
  assert.equal(nodeVideoRoute('gemini-pro'), null);
  assert.equal(nodeVideoRoute('qwen-max-fal-t2i'), null, 'a fal image model is not a video route');
  assert.equal(nodeVideoRoute('nothing-such'), null);
});

test('every built-in fal catalog video model and every MachGen video model has a Node Space entry with a route', () => {
  for (const entry of FAL_VIDEO_CATALOG.filter((item) => !item.userAdded)) {
    assert.equal(nodeModelLabel(entry.id), entry.label);
    assert.deepEqual(nodeVideoRoute(entry.id), { via: 'fal-catalog', id: entry.id });
    assert.equal(resolveNodeModelInput('video', entry.label.toUpperCase()), entry.id);
  }
  for (const model of Object.keys(MACHGEN_VIDEO_MODELS)) {
    assert.deepEqual(nodeVideoRoute(machgenNodeId(model)), { via: 'machgen', model });
  }
  assert.equal(machgenNodeId('LTX-2.3-Pro'), 'machgen-ltx-23-pro');
});

test('a fal catalog node sends what Make Video sends for the same inputs (the body builder is shared)', () => {
  const entry = getFalVideoCatalogEntry('kling-v3-std-fal')!;
  const image = 'data:image/png;base64,AAAA';
  // The node passes the picture, the ratio and audio; the duration and resolution fall to the catalog's own defaults.
  const body = buildCatalogRequestInput(entry, 'a fox runs', { imageUri: image, aspectRatio: '16:9', audio: true });
  assert.equal(body.prompt, 'a fox runs');
  assert.equal(body[entry.imageField], image);
  assert.equal(body.duration, String(entry.defaultDuration));
  assert.equal(body.generate_audio, true);
  assert.equal('aspect_ratio' in body, false, 'image-to-video infers the ratio from the frame');
  assert.equal(buildCatalogRequestInput(entry, 'a fox runs', { aspectRatio: '9:16' }).aspect_ratio, '9:16');
});

test('a Video node runs the two BytePlus Seedance models through the BytePlus route, under the ids and labels BytePlus has (APP-898)', () => {
  for (const spec of Object.values(BYTEPLUS_VIDEO_MODELS)) {
    assert.equal(nodeModelLabel(spec.id), spec.label);
    assert.equal(nodeModelId(spec.label), spec.id);
    assert.deepEqual(nodeVideoRoute(spec.id), { via: 'byteplus', model: spec.id });
    assert.deepEqual(nodeVideoRoute(spec.label), { via: 'byteplus', model: spec.id });
    assert.equal(NODE_MODELS.find((entry) => entry.id === spec.id)?.provider, 'byteplus');
  }
  assert.deepEqual(Object.values(BYTEPLUS_VIDEO_MODELS).map((spec) => spec.label), ['Seedance 2.5 (BytePlus)', 'Seedance 2.5 Flash (BytePlus)']);
  assert.equal(resolveNodeModelInput('video', 'seedance 2.5 flash (byteplus)'), 'dreamina-seedance-2-5-flash-261115');
});

test('a BytePlus node sends the picture as the first frame, audio on, and one request goes to the BytePlus host (stubbed network)', async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const fetchImpl: ByteplusFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body });
    if (init.method === 'POST') return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'task-1' }) };
    return { ok: true, status: 200, text: async () => JSON.stringify({ status: 'succeeded', content: { video_url: 'https://example.invalid/v.mp4' } }) };
  };
  const picture = 'data:image/png;base64,AAAA';
  const address = await runByteplusVideo({ apiKey: 'test-key', model: 'dreamina-seedance-2-5-260628', prompt: 'a fox runs', options: { aspectRatio: '9:16', audio: true, imageUri: picture }, fetchImpl, sleep: async () => {} });
  assert.equal(address, 'https://example.invalid/v.mp4');
  const posts = calls.filter((call) => call.method === 'POST');
  assert.equal(posts.length, 1);
  assert.ok(posts[0].url.startsWith(`https://${BYTEPLUS_HOST}/`));
  const body = JSON.parse(posts[0].body!);
  assert.equal(body.model, 'dreamina-seedance-2-5-260628');
  assert.equal(body.generate_audio, true);
  assert.equal(body.ratio, 'adaptive', 'with a first frame BytePlus keeps the picture shape');
  assert.deepEqual(body.content[1], { type: 'image_url', image_url: { url: picture }, role: 'first_frame' });
  const textOnly = buildByteplusVideoRequest('dreamina-seedance-2-5-flash-261115', 'a fox runs', { aspectRatio: '9:16', audio: true });
  assert.equal(textOnly.ratio, '9:16');
  assert.equal((textOnly.content as unknown[]).length, 1);
});
