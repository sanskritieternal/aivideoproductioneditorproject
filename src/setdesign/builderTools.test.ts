/**
 * Agent tools for building and animating a set (APP-718), run against an in-memory project
 * through the same bus and executor the MCP server uses.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { SetDesignState } from '../types';
import { createSetDesignBus } from './bus.ts';
import { SET_DESIGN_TOOL_DECLARATIONS, createSetDesignAgentExecutor } from './agentTools.ts';
import { createDefaultSetDesignState } from './sceneModel.ts';

const setup = () => {
  let stored: SetDesignState | null = createDefaultSetDesignState();
  let n = 0;
  const bus = createSetDesignBus({ makeId: (prefix) => `${prefix}-${++n}` });
  bus.attachHost({ getScene: () => stored, setScene: (next) => { stored = next; } });
  const tools = createSetDesignAgentExecutor({ bus });
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = tools[name];
    assert.ok(tool, `tool ${name} exists`);
    return tool(args) as Promise<any>;
  };
  return { bus, call, scene: () => stored! };
};

const close = (actual: number, expected: number, eps = 1e-3) => assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

test('the new tools are declared with schemas', () => {
  const names = SET_DESIGN_TOOL_DECLARATIONS.map((tool) => tool.name);
  for (const name of ['setdesign_build_room', 'setdesign_build_stairs', 'setdesign_build_furniture', 'setdesign_array_object', 'setdesign_group_objects', 'setdesign_transform_group', 'setdesign_set_keyframe', 'setdesign_set_keyframes', 'setdesign_seek_animation', 'setdesign_get_animation', 'setdesign_check_collisions', 'setdesign_check_camera_view', 'setdesign_batch']) {
    assert.ok(names.includes(name), `${name} declared`);
  }
});

test('build a room with a door: one group, one undo step', async () => {
  const { call, scene, bus } = setup();
  const before = scene().assets.length;
  const result = await call('setdesign_build_room', { width: 5, depth: 4, openings: [{ wall: 'north', kind: 'door', offset: 1 }, { wall: 'east', kind: 'window' }], ceiling: true });
  assert.ok(result.parts >= 10);
  assert.equal(scene().assets.length, before + result.parts);
  assert.equal(scene().groups!.length, 1);
  assert.equal(bus.history().undo.length, 1);
  await call('setdesign_history', { action: 'undo' });
  assert.equal(scene().assets.length, before);
  assert.deepEqual(scene().groups ?? [], []);
});

test('a bad room is refused and changes nothing', async () => {
  const { call, scene } = setup();
  await assert.rejects(call('setdesign_build_room', { width: 3, depth: 3, openings: [{ wall: 'north', kind: 'door', offset: 3 }] }), /does not fit/);
  assert.equal(scene().assets.length, 0);
});

test('furniture in a room, then move the whole piece with its group', async () => {
  const { call, scene } = setup();
  await call('setdesign_build_room', { width: 5, depth: 4 });
  const table = await call('setdesign_build_furniture', { type: 'table', origin: [0, 0, 0], name: 'Dining table' });
  const before = scene().assets.filter((a) => a.name.startsWith('Dining table'));
  assert.ok(before.length >= 5);
  await call('setdesign_transform_group', { group: 'Dining table', location: [1, 0.5, 0] });
  const after = scene().assets.filter((a) => a.name.startsWith('Dining table'));
  close(after[0].position.x - before[0].position.x, 1);
  close(after[0].position.z - before[0].position.z, -0.5);
  assert.equal(table.group, 'Dining table');
  await assert.rejects(call('setdesign_transform_group', { group: 'Dining table' }), /Pass location, rotation or scale/);
});

test('array copies a chair around a table and the copies join its group', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Stool', location: [2, 0, 0.3] });
  const out = await call('setdesign_array_object', { object: 'Stool', count: 4, around: [0, 0, 0] });
  assert.equal(out.created.length, 3);
  assert.equal(scene().assets.filter((a) => a.name.startsWith('Stool')).length, 4);
});

test('keyframes: set, read, seek, undo', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Car', location: [0, 0, 0.5] });
  await call('setdesign_set_keyframe', { object: 'Car', time: 0, location: [0, 0, 0.5], easing: 'linear' });
  const second = await call('setdesign_set_keyframe', { object: 'Car', time: 2, location: [10, 0, 0.5] });
  assert.equal(second.durationS, 5);
  const anim = await call('setdesign_get_animation');
  assert.equal(anim.tracks.length, 1);
  assert.equal(anim.tracks[0].object, 'Car');
  assert.deepEqual(anim.tracks[0].keys[1].location, { x: 10, y: 0, z: 0.5 });
  await call('setdesign_seek_animation', { time: 1 });
  const car = scene().assets.find((a) => a.name === 'Car')!;
  close(car.position.x, 5);
  const overview = await call('setdesign_get_scene');
  assert.equal(overview.animation.animatedObjects, 1);
  await call('setdesign_history', { action: 'undo' });
  assert.equal(scene().animation!.tracks.Car, undefined);
});

test('seeking is not an undo step', async () => {
  const { call, bus } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Car' });
  await call('setdesign_set_keyframes', { object: 'Car', keys: [{ time: 0, location: [0, 0, 0.5] }, { time: 1, location: [4, 0, 0.5] }] });
  const steps = bus.history().undo.length;
  await call('setdesign_seek_animation', { time: 1 });
  assert.equal(bus.history().undo.length, steps);
});

test('key an object as it is now, a camera lens and a light power; wrong channels are refused', async () => {
  const { call } = setup();
  await call('setdesign_add_primitive', { primitive: 'sphere', name: 'Ball', location: [1, 2, 3] });
  const now = await call('setdesign_set_keyframe', { object: 'Ball', time: 0 });
  assert.deepEqual(now.key.location, { x: 1, y: 2, z: 3 });
  await call('setdesign_set_keyframe', { object: 'camera-main', time: 0, lensMm: 35 });
  await call('setdesign_set_keyframe', { object: 'light-key', time: 0, power: 3 });
  await assert.rejects(call('setdesign_set_keyframe', { object: 'Ball', time: 1, lensMm: 50 }), /only be keyed on a camera/);
  await assert.rejects(call('setdesign_set_keyframe', { object: 'camera-main', time: 1, scale: [2, 2, 2] }), /Only meshes/);
  await assert.rejects(call('setdesign_set_keyframe', { object: 'Ball', time: -1, location: [0, 0, 0] }), /0 seconds or more/);
});

test('remove keys by time, move a key, settings, clear all', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Car' });
  await call('setdesign_set_keyframes', { object: 'Car', keys: [{ time: 0, location: [0, 0, 0.5] }, { time: 2, location: [4, 0, 0.5] }, { time: 4, location: [8, 0, 0.5] }] });
  const anim = await call('setdesign_get_animation');
  const id = anim.tracks[0].keys[1].id;
  await call('setdesign_move_keyframe', { object: 'Car', id, time: 3 });
  assert.deepEqual(scene().animation!.tracks[scene().assets[0].id].map((k) => k.time), [0, 3, 4]);
  const removed = await call('setdesign_remove_keyframes', { object: 'Car', times: [4] });
  assert.equal(removed.removed, 1);
  await assert.rejects(call('setdesign_set_animation', { durationS: 1 }), /last keyframe/);
  const settings = await call('setdesign_set_animation', { durationS: 8, fps: 30, loop: true });
  assert.deepEqual(settings, { durationS: 8, fps: 30, loop: true });
  const cleared = await call('setdesign_remove_keyframes', { all: true });
  assert.equal(cleared.removed, 2);
  assert.deepEqual(scene().animation!.tracks, {});
  await assert.rejects(call('setdesign_remove_keyframes', { object: 'Car' }), /Pass ids, times or all/);
});

test('spatial checks through the tools', async () => {
  const { call } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'A', location: [0, 0, 0.5] });
  await call('setdesign_add_primitive', { primitive: 'box', name: 'B', location: [0.5, 0, 0.5] });
  await call('setdesign_add_primitive', { primitive: 'box', name: 'C', location: [0, 0, 1.5] });
  const rel = await call('setdesign_check_relation', { a: 'C', b: 'A' });
  assert.equal(rel.aOnTopOfB, true);
  const hits = await call('setdesign_check_collisions');
  assert.equal(hits.count, 1);
  assert.deepEqual([hits.collisions[0].a, hits.collisions[0].b], ['A', 'B']);
  const view = await call('setdesign_check_camera_view');
  assert.equal(view.objects.length, 3);
  await assert.rejects(call('setdesign_check_camera_view', { camera: 'A' }), /No camera/);
});

test('batch is one undo step and rolls back on an error', async () => {
  const { call, scene, bus } = setup();
  const out = await call('setdesign_batch', { commands: [
    { command: 'build.room', args: { width: 4, depth: 4 } },
    { command: 'build.furniture', args: { type: 'chair', origin: [0, 0, 0] } },
    { command: 'object.add_primitive', args: { primitive: 'sphere', name: 'Ball' } },
  ] });
  assert.equal(out.steps, 3);
  const count = scene().assets.length;
  assert.ok(count > 10);
  assert.equal(bus.history().undo.length, 1);
  await call('setdesign_history', { action: 'undo' });
  assert.equal(scene().assets.length, 0);
  await call('setdesign_history', { action: 'redo' });
  assert.equal(scene().assets.length, count);

  const stepsBefore = bus.history().undo.length;
  await assert.rejects(call('setdesign_batch', { commands: [
    { command: 'object.add_primitive', args: { primitive: 'box', name: 'Temp' } },
    { command: 'build.room', args: { width: 0.1, depth: 4 } },
  ] }), /Step 2 \(build\.room\) failed.*Nothing was changed/);
  assert.equal(scene().assets.length, count, 'the first step was rolled back');
  assert.equal(bus.history().undo.length, stepsBefore);
  await assert.rejects(call('setdesign_batch', { commands: [{ command: 'edit.undo' }] }), /cannot be part of a batch/);
  await assert.rejects(call('setdesign_batch', { commands: [] }), /Pass commands/);
  assert.equal(bus.inInteraction(), false);
});

test('deleting a grouped object keeps the rest of the group and drops its animation', async () => {
  const { call, scene } = setup();
  await call('setdesign_build_furniture', { type: 'chair', name: 'Chair' });
  const first = scene().assets[0];
  await call('setdesign_set_keyframe', { object: first.id, time: 0 });
  await call('setdesign_delete_objects', { objects: [first.id] });
  assert.equal(scene().groups![0].memberIds.includes(first.id), false);
  assert.equal(scene().animation!.tracks[first.id], undefined);
});

test('a texture goes on meshes, is validated, and can be taken off', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'plane', name: 'Floor', color: '#c0a080' });
  const floor = scene().assets[0];
  const done = await call('setdesign_set_texture', { objects: [floor.id], preset: 'planks', color2: '#503820', repeat: 6 });
  assert.equal(done.textured, 1);
  assert.deepEqual(scene().assets[0].material!.texture, { preset: 'planks', color2: '#503820', repeat: 6 });
  assert.equal(scene().assets[0].material!.color, '#c0a080', 'the colour stays');
  await call('setdesign_set_texture', { objects: [floor.id], preset: 'checker' });
  assert.deepEqual(scene().assets[0].material!.texture, { preset: 'checker', color2: '#503820', repeat: 6 }, 'earlier settings stay unless given');
  await assert.rejects(call('setdesign_set_texture', { objects: [floor.id], preset: 'lava' }), /preset must be/);
  await assert.rejects(call('setdesign_set_texture', { objects: [floor.id], preset: 'dots', color2: 'red' }), /#rrggbb/);
  await assert.rejects(call('setdesign_set_texture', { objects: [floor.id], preset: 'dots', repeat: 99 }), /repeat must be/);
  await assert.rejects(call('setdesign_set_texture', { objects: ['camera-main'], preset: 'dots' }), /only meshes/);
  await call('setdesign_select_objects', { objects: [] });
  await assert.rejects(call('setdesign_set_texture', { preset: 'dots' }), /Nothing to texture/);
  await call('setdesign_set_texture', { objects: [floor.id], preset: 'none' });
  assert.equal(scene().assets[0].material!.texture, undefined);
  await call('setdesign_history', { action: 'undo' });
  assert.equal(scene().assets[0].material!.texture!.preset, 'checker');
});

test('material.set applies real picture maps, clears a texture pattern, and validates its arguments', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'plane', name: 'Floor', color: '#c0a080' });
  const floor = scene().assets[0];
  await call('setdesign_set_texture', { objects: [floor.id], preset: 'planks' });
  assert.ok(scene().assets[0].material!.texture, 'has the procedural pattern before material.set');

  const done = await call('setdesign_set_material', {
    objects: [floor.id],
    maps: { baseColor: 'file:///wood/color.jpg', normal: 'file:///wood/normal.jpg', ao: 'file:///wood/ao.jpg' },
    repeat: [4, 4],
    name: 'Wood Floor 051',
    attribution: { author: 'ambientCG', license: 'CC0' },
  });
  assert.deepEqual(done, { objects: 1, maps: ['baseColor', 'normal', 'ao'] });
  const material = scene().assets[0].material!;
  assert.equal(material.texture, undefined, 'the procedural pattern is cleared');
  assert.deepEqual(material.maps, { baseColor: 'file:///wood/color.jpg', normal: 'file:///wood/normal.jpg', ao: 'file:///wood/ao.jpg' });
  assert.deepEqual(material.mapRepeat, [4, 4]);
  assert.equal(material.mapsName, 'Wood Floor 051');
  assert.deepEqual(material.mapsAttribution, { author: 'ambientCG', license: 'CC0' });
  assert.equal(material.color, '#c0a080', 'color stays unless given: pass color:#ffffff for a plain, untinted map');

  await assert.rejects(call('setdesign_set_material', { objects: [floor.id], maps: { normal: 'file:///wood/normal.jpg' } }), /baseColor is required/);
  await assert.rejects(call('setdesign_set_material', { objects: [floor.id], maps: { baseColor: 'file:///c.jpg' }, color: 'red' }), /#rrggbb/);
  await assert.rejects(call('setdesign_set_material', { objects: [floor.id], maps: { baseColor: 'file:///c.jpg' }, displacementScale: 0.02 }), /needs maps\.displacement/);
  await assert.rejects(call('setdesign_set_material', { objects: ['camera-main'], maps: { baseColor: 'file:///c.jpg' } }), /only meshes/);
  await call('setdesign_select_objects', { objects: [] });
  await assert.rejects(call('setdesign_set_material', { maps: { baseColor: 'file:///c.jpg' } }), /Nothing to apply/);

  await call('setdesign_set_material', { objects: [floor.id], maps: { baseColor: 'file:///tile.jpg' }, color: '#8899aa', roughness: 0.3, metalness: 0.1 });
  const next = scene().assets[0].material!;
  assert.deepEqual(next.maps, { baseColor: 'file:///tile.jpg' }, 'clearMaps defaults to true: the normal/ao maps from before are gone');
  assert.equal(next.mapsName, undefined, 'clearMaps also drops the previous label');
  assert.equal(next.color, '#8899aa');
  assert.equal(next.roughness, 0.3);
  assert.equal(next.metalness, 0.1);

  await call('setdesign_history', { action: 'undo' });
  assert.deepEqual(scene().assets[0].material!.maps, { baseColor: 'file:///wood/color.jpg', normal: 'file:///wood/normal.jpg', ao: 'file:///wood/ao.jpg' });
});

test('a group goes inside another group and out again, in the group list', async () => {
  const { call, scene } = setup();
  await call('setdesign_build_furniture', { type: 'chair', name: 'Chair' });
  await call('setdesign_build_furniture', { type: 'table', name: 'Table' });
  const groups = scene().groups!;
  assert.equal(groups.length, 2);
  const done = await call('setdesign_set_group_parent', { group: 'Table', parent: 'Chair' });
  assert.equal(done.parent, 'Chair');
  assert.equal(scene().groups!.find((g) => g.name === 'Table')!.parentId, groups.find((g) => g.name === 'Chair')!.id);
  await assert.rejects(call('setdesign_set_group_parent', { group: 'Chair', parent: 'Table' }), /inside itself/);
  const before = scene().assets.map((a) => a.position.y);
  await call('setdesign_transform_group', { group: 'Chair', location: [0, 0, 1] });
  scene().assets.forEach((a, i) => close(a.position.y, before[i] + 1));
  const listed = await call('setdesign_get_animation');
  assert.equal(listed.groups.find((g: { name: string }) => g.name === 'Table').parent, 'Chair');
  await call('setdesign_set_group_parent', { group: 'Table' });
  assert.equal(scene().groups!.find((g) => g.name === 'Table')!.parentId, undefined);
});

test('seeking remembers the playhead, and a key can change its easing', async () => {
  const { call, bus, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Crate' });
  const crate = scene().assets[0];
  await call('setdesign_set_keyframes', { object: crate.id, keys: [{ time: 0, location: [0, 0, 0] }, { time: 2, location: [4, 0, 0] }] });
  await call('setdesign_seek_animation', { time: 1.5 });
  assert.equal(bus.getUi().animationTime, 1.5);
  const key = scene().animation!.tracks[crate.id][0];
  await call('setdesign_set_keyframe_easing', { object: crate.id, id: key.id, easing: 'linear' });
  assert.equal(scene().animation!.tracks[crate.id][0].easing, 'linear');
  assert.deepEqual(scene().animation!.tracks[crate.id][0].position, key.position, 'values unchanged');
  await assert.rejects(call('setdesign_set_keyframe_easing', { object: crate.id, id: key.id, easing: 'bouncy' }), /easing must be/);
  await assert.rejects(call('setdesign_set_keyframe_easing', { object: crate.id, id: 'nope', easing: 'linear' }), /No keyframe/);
});

test('edit a key: values, channels taken out, a new time; nothing else changes', async () => {
  const { call, scene } = setup();
  await call('setdesign_add_primitive', { primitive: 'box', name: 'Crate' });
  const crate = scene().assets[0];
  await call('setdesign_set_keyframes', { object: crate.id, keys: [{ time: 0, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, { time: 2, location: [4, 0, 0] }] });
  const first = scene().animation!.tracks[crate.id][0];
  const second = scene().animation!.tracks[crate.id][1];
  await call('setdesign_edit_keyframe', { object: crate.id, id: first.id, location: [1, 2, 3] });
  let keys = scene().animation!.tracks[crate.id];
  assert.deepEqual(keys[0].position, { x: 1, y: 3, z: -2 }, 'Blender (1,2,3) is three.js (1,3,-2)');
  assert.deepEqual(keys[0].rotation, first.rotation, 'other channels stay');
  assert.deepEqual(keys[1], second, 'other keys stay');
  await call('setdesign_edit_keyframe', { object: crate.id, id: first.id, clear: ['rotation', 'scale'] });
  keys = scene().animation!.tracks[crate.id];
  assert.equal(keys[0].rotation, undefined);
  assert.equal(keys[0].scale, undefined);
  await assert.rejects(call('setdesign_edit_keyframe', { object: crate.id, id: first.id, clear: ['location'] }), /at least one channel/);
  await call('setdesign_edit_keyframe', { object: crate.id, id: first.id, time: 1 });
  assert.equal(scene().animation!.tracks[crate.id][0].time, 1);
  await assert.rejects(call('setdesign_edit_keyframe', { object: crate.id, id: 'nope', location: [0, 0, 0] }), /No keyframe/);
  await assert.rejects(call('setdesign_edit_keyframe', { object: crate.id, id: first.id, lensMm: 50 }), /camera/);
});
