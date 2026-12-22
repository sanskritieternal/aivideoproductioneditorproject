import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENE_LIGHTING_TOOL_MODULE } from './sceneLightingTools.ts';
import { bindSceneMapBridge, dispatch, resetSession } from '../../shotdesigner/session.ts';
import type { ShotPrompt } from '../../types.ts';

test('an agent can read, send and export the light', async () => {
  resetSession();
  const project = { setDesign: null as unknown, shots: [{ shot: 1, prompt: 'Meera cooks.', characters: [], environment: null }] as unknown as ShotPrompt[] };
  bindSceneMapBridge({
    getSetDesign: () => project.setDesign as never, setSetDesign: (next) => { project.setDesign = next; },
    getShotPrompts: () => project.shots, setShotPrompts: (next) => { project.shots = next; }, getReferences: () => [], getProjectName: () => 'Kitchen',
  } as Parameters<typeof bindSceneMapBridge>[0]);
  const call = (name: string, args: Record<string, unknown> = {}) => SCENE_LIGHTING_TOOL_MODULE.tools.find((tool) => tool.name === `scene_map_lighting_${name}`)!.handler(args, {} as never) as Promise<Record<string, any>>;
  try {
    assert.ok(dispatch('character.add', { name: 'Meera', x: 0, z: 0 }).ok);
    assert.ok(dispatch('camera.add', { name: 'A', x: 0, z: -3 }).ok);
    assert.ok(dispatch('light.add', { model: 'arri-300-plus', x: 2, z: -2 }).ok);
    assert.ok((await call('list_gear')).lights.length >= 20);
    const read = await call('get', { shotId: '1A' });
    assert.ok(read.faceLux > 0);
    assert.match(read.power.note, /electrician/);
    assert.match((await call('frame', { shotId: '1A' })).svg, /^<svg/);
    await assert.rejects(async () => call('to_storyboard', { withFrames: false }), /not in the Storyboard/);
    assert.ok(dispatch('shot.link', { id: read.shotId, storyboardShot: 1 }).ok);
    assert.equal((await call('to_storyboard', { withFrames: false })).sent.length, 1);
    assert.match(project.shots[0].prompt, /^Meera cooks\.\nLight:/);
    assert.match((await call('export', { format: 'csv' })).text, /ARRI 300 Plus/);
    assert.match((await call('export', { format: 'pdf' })).base64, /^JVBER/);
    await assert.rejects(async () => call('get', { shotId: '9Z' }), /No shot/);
  } finally { bindSceneMapBridge(null); resetSession(); }
  assert.deepEqual(SCENE_LIGHTING_TOOL_MODULE.tools.filter((tool) => tool.writes).map((tool) => tool.name), ['scene_map_lighting_to_storyboard']);
});
