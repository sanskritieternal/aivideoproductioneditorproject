/** AI Director, AI blockout, grid settings: tools moved from Set Design's Classic tab (plan 110). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import type { SetDesignState } from '../types';
import { createSetDesignBus } from './bus.ts';
import { buildBlockout } from './blockout.ts';
import { applyDirectorMutations, runDirector } from './director.ts';
import { createDefaultSetDesignState } from './sceneModel.ts';

const scene = (): SetDesignState => ({
  ...createDefaultSetDesignState(),
  assets: [{ id: 'a1', name: 'Red Crate', kind: 'primitive', primitive: 'box', position: { x: 1, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, xAsset: 'asset' } as SetDesignState['assets'][number]],
});

const deps = { makeId: (() => { let n = 0; return () => `new-${++n}`; })(), status: () => undefined };

test('the director changes the set and keeps what else is saved', async () => {
  const next = await applyDirectorMutations(scene(), [
    { type: 'update_transform', nameOrId: 'crate', position: { x: 2, y: 0, z: 0 }, relative: true },
    { type: 'update_material', nameOrId: 'a1', material: { color: '#00ff00' } },
    { type: 'create_asset', asset: { name: 'Ball', primitive: 'sphere' } },
    { type: 'create_light', light: { type: 'point', intensity: 2 } },
    { type: 'camera_look_at', target: { x: 9, y: 0, z: 0 } },
  ], deps);
  const crate = next.assets.find((a) => a.id === 'a1') as unknown as { position: { x: number }; material: { color: string }; xAsset: string };
  assert.deepEqual([crate.position.x, crate.material.color, crate.xAsset], [3, '#00ff00', 'asset']);
  assert.equal(next.assets.length, 2);
  assert.equal(next.lights.length, scene().lights.length + 1);
  assert.equal(next.camera.target.x, 9);
});

test('what was changed while the director was thinking stays, and another project gets nothing', async () => {
  let saved = scene();
  let project = 'one';
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; }, getProjectKey: () => project });
  const ask = async () => {
    bus.run('object.add_primitive', { primitive: 'box', name: 'Added meanwhile' });
    return { reply: 'Gone.', mutations: [{ type: 'remove_asset' as const, nameOrId: 'a1' }] };
  };
  assert.equal(await runDirector('remove the crate', [], { ...deps, bus, ask }), 'Gone.');
  assert.deepEqual(saved.assets.map((a) => a.name), ['Added meanwhile']);
  const switched = async () => { project = 'two'; return { reply: 'Late.', mutations: [{ type: 'remove_asset' as const, nameOrId: 'Added meanwhile' }] }; };
  await runDirector('remove it', [], { ...deps, bus, ask: switched });
  assert.equal(saved.assets.length, 1);
});

test('a blockout uses the chosen engine and gives the mesh back', async () => {
  const calls: string[] = [];
  const engines = {
    hunyuan: async (_image: unknown, options: { lowPoly?: boolean }) => { calls.push(`hunyuan ${options.lowPoly}`); return { id: 'm1', name: 'crate', meshUrl: 'https://x/c.glb' }; },
    trellis: async () => { calls.push('trellis'); return { id: 'm2', name: 'crate', meshUrl: 'https://x/t.glb' }; },
    rodinFal: async () => ({ id: 'm3', name: 'crate', meshUrl: 'https://x/r.glb' }),
    rodinReplicate: async () => ({ id: 'm4', name: 'crate.glb', url: 'https://x/l.glb' }),
  };
  const made = await buildBlockout({ image: 'data:image/png;base64,AA==', engine: 'hunyuan3d-v3', lowPoly: false }, engines as never);
  assert.deepEqual([made.meshUrl, made.media.id, calls[0]], ['https://x/c.glb', 'm1', 'hunyuan false']);
  assert.equal((await buildBlockout({ image: 'data:image/png;base64,AA==', engine: 'rodin-replicate' }, engines as never)).meshUrl, 'https://x/l.glb');
  await assert.rejects(buildBlockout({ image: 'data:image/png;base64,AA==', engine: 'nope' }, engines as never), /engine must be/);
});

test('the grid of the set can be set and keeps what else is saved on it', () => {
  let saved = scene();
  saved.grid = { ...saved.grid, xGrid: 'grid' } as SetDesignState['grid'];
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; } });
  bus.run('scene.grid', { size: 12, divisions: 6, snap: 0.25, enabled: false });
  const grid = saved.grid as unknown as Record<string, unknown>;
  assert.deepEqual([grid.size, grid.divisions, grid.snap, grid.enabled, grid.xGrid], [12, 6, 0.25, false, 'grid']);
  bus.run('scene.grid', { size: 9999, divisions: 0 });
  assert.deepEqual([saved.grid.size, saved.grid.divisions], [200, 1]);
});

test('the Classic tab is gone: every tool it had is in a newer tab', () => {
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: scene, setScene: () => undefined });
  assert.throws(() => bus.run('workspace.tab', { tab: 'classic' }), /tab must be/);
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.doesNotMatch(read('../workspaces/SetDesignWorkspace.tsx'), /classic=|from 'three/);
  assert.doesNotMatch(read('../workspaces/set-pro/SetProWorkspace.tsx'), /classic/i);
});

test('one Undo takes back what the director did', async () => {
  let saved = scene();
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; }, getProjectKey: () => 'one' });
  await runDirector('remove the crate', [], { ...deps, bus, ask: async () => ({ reply: 'Gone.', mutations: [{ type: 'remove_asset' as const, nameOrId: 'a1' }] }) });
  assert.equal(saved.assets.length, 0);
  bus.run('edit.undo');
  assert.deepEqual(saved.assets.map((a) => a.name), ['Red Crate']);
});

// APP-1307: the Director uses the chosen text model (Claude Code, Codex, a local model), which needs no API key.
// The panel must not ask for one first; the text service itself says what is missing.
test('the panel does not ask for an API key before the director runs', () => {
  const panel = readFileSync(new URL('../workspaces/set-pro/AiToolsPanel.tsx', import.meta.url), 'utf8');
  const direct = panel.slice(panel.indexOf('const direct = '), panel.indexOf('const build = '));
  assert.ok(direct.includes('directFromAgent'));
  assert.ok(!direct.includes('apiKeyReady'));
});

test('the agent tool path does not ask for a Gemini or Replicate key either', () => {
  const panel = readFileSync(new URL('../workspaces/set-pro/AiToolsPanel.tsx', import.meta.url), 'utf8');
  assert.ok(!panel.includes('gemini_api_key'));
  assert.ok(!panel.includes('replicate_api_key'));
});

test('the reply says which part the director could not do', async () => {
  let saved = scene();
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; }, getProjectKey: () => 'one' });
  const reply = await runDirector('add a table', [], { ...deps, bus, ask: async () => ({ reply: 'Looking for a table.', mutations: [{ type: 'search_sketchfab' as const, query: 'table' }] }) });
  assert.match(reply, /Looking for a table\./);
  assert.match(reply, /Sketchfab needs your API token/);
});
