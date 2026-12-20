/**
 * Builder and animation commands of the set design workspace (APP-718): groups, rooms with doors
 * and windows, stairs, furniture, arrays, keyframe animation, and spatial checks. They are
 * ordinary commands on the bus (undo, agents and UI use the same ones); see sceneAnimation.ts,
 * sceneGroups.ts, sceneShapes.ts and sceneSpatial.ts for the pure logic.
 *
 * This file only imports types from commands.ts (commands.ts adds these commands to its list),
 * so the two files can load in either order.
 */
import type { SetDesignAsset, SetDesignCameraObject, SetDesignKeyframe, SetDesignState, SetDesignTransform } from '../types';
import type { CommandContext, ParamSpec, SetDesignCommand } from './commands.ts';
import { fromBlenderLocation, fromBlenderRotation, fromBlenderScale, toBlenderLocation, toBlenderRotation, type RotationKind } from './coords.ts';
import { KEY_EASINGS, allKeyTimes, applyAnimationAt, getAnimation, moveKeyframe, normalizeAnimation, removeKeyframes, sortKeys, upsertKeyframe, type KeyInput } from './sceneAnimation.ts';
import { editKeyChannels, type TimelineChannel } from './timelineMath.ts';
import { createGroup, dissolveGroup, findGroup, getGroups, groupCentre, groupMembers, groupOf, setGroupParent, transformGroup, uniqueGroupName } from './sceneGroups.ts';
import { ALIGN_MODES, LAYOUT_AXES, alignMoves, distributeMoves, intervalOf, restMove, type AlignMode, type LayoutAxis, type Move } from './sceneLayout.ts';
import { MAX_REPEAT, MIN_REPEAT, TEXTURE_PRESETS, isTexturePreset } from './sceneTextures.ts';
import { findSceneObject, getActiveCamera, replaceSceneObject, uniqueName, type SceneObjectRef } from './sceneModel.ts';
import { FURNITURE_TYPES, WALL_SIDES, arrayPlacements, buildFurniture, buildRoom, buildStairs, type Opening, type Part, type Shape } from './sceneShapes.ts';
import { camerasView, findCollisions, objectBox, relateObjects, type ModelBounds } from './sceneSpatial.ts';

const asString = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() && Number.isFinite(Number(value)) ? Number(value) : undefined);
const asBool = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

/** {x,y,z}, [x,y,z] or one number (all axes); undefined when nothing usable is given. */
const asVec = (value: unknown): SetDesignTransform | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return { x: value, y: value, z: value };
  if (Array.isArray(value)) {
    const [x, y, z] = value.map(asNumber);
    if (x === undefined && y === undefined && z === undefined) return undefined;
    return { x: x ?? 0, y: y ?? 0, z: z ?? 0 };
  }
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    const x = asNumber(v.x); const y = asNumber(v.y); const z = asNumber(v.z);
    if (x === undefined && y === undefined && z === undefined) return undefined;
    return { x: x ?? 0, y: y ?? 0, z: z ?? 0 };
  }
  return undefined;
};

const strings = (value: unknown): string[] => {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string' && !!entry.trim()).map((entry) => entry.trim());
  return [];
};

/** Map roles material.set understands (same set as src/setdesign/libraries/types.ts TextureMapRole). */
const MAP_ROLES = ['baseColor', 'normal', 'roughness', 'metalness', 'ao', 'displacement', 'emissive'] as const;

const vecParam = (description: string): ParamSpec => ({ type: 'array', description: `${description} [x, y, z]`, items: { type: 'number' } });
const OBJECT_PARAM: ParamSpec = { type: 'string', description: 'Object id or name (default: the active/selected object).' };

const rotationKind = (ref: SceneObjectRef): RotationKind => (ref.kind === 'asset' ? 'mesh' : ref.kind);

const requireObject = (ctx: CommandContext, key: unknown): SceneObjectRef => {
  const name = asString(key);
  const ref = name ? findSceneObject(ctx.scene, name) : (ctx.ui.activeId ? findSceneObject(ctx.scene, ctx.ui.activeId) : null);
  if (!ref) throw new Error(name ? `No object "${name}" in the set. Call setdesign_get_scene for ids and names.` : 'No object given and nothing is selected.');
  return ref;
};

/** Real model sizes from the mounted viewport, when there is one. */
const modelBoundsFrom = (ctx: CommandContext): ModelBounds | undefined => {
  const bounds = ctx.services.bounds;
  if (!bounds) return undefined;
  return (asset: SetDesignAsset) => {
    const b = bounds([asset.id]);
    return b ? { world: b } : null;
  };
};

const blenderVec = (v: SetDesignTransform) => toBlenderLocation(v);

/** The movable meshes and models of a layout command (given, or the selection). */
const layoutObjects = (ctx: CommandContext, given: unknown): Array<SceneObjectRef & { kind: 'asset' }> => {
  const keys = strings(given);
  const wanted = keys.length ? keys : ctx.ui.selectedIds;
  if (!wanted.length) throw new Error('Nothing to lay out: pass objects or select some.');
  const seen = new Set<string>();
  const out: Array<SceneObjectRef & { kind: 'asset' }> = [];
  for (const key of wanted) {
    const ref = findSceneObject(ctx.scene, key);
    if (!ref) throw new Error(`No object "${key}" in the set.`);
    if (ref.kind !== 'asset') continue;
    if (ref.object.locked) throw new Error(`${ref.object.name} is locked.`);
    if (seen.has(ref.object.id)) continue;
    seen.add(ref.object.id);
    out.push(ref as SceneObjectRef & { kind: 'asset' });
  }
  if (!out.length) throw new Error('Only meshes and models can be laid out; cameras and lights were left out.');
  return out;
};

const applyMoves = (scene: SetDesignState, moves: Move[]): SetDesignState => {
  const byId = new Map(moves.map((m) => [m.id, m.delta]));
  return {
    ...scene,
    assets: scene.assets.map((asset) => {
      const d = byId.get(asset.id);
      return d ? { ...asset, position: { x: asset.position.x + d.x, y: asset.position.y + d.y, z: asset.position.z + d.z } } : asset;
    }),
  };
};

// ---------------------------------------------------------------------------
// Parts → scene objects

/** Add the parts of a shape as objects, put them in one group, and select them. */
const addShape = (ctx: CommandContext, shape: Shape, name?: string) => {
  let scene = ctx.scene;
  const created: string[] = [];
  for (const part of shape.parts as Part[]) {
    const asset: SetDesignAsset = {
      id: ctx.makeId('obj'),
      name: uniqueName(scene, `${name || shape.name} ${part.name}`),
      kind: 'primitive',
      primitive: part.primitive,
      position: part.position,
      rotation: part.rotation,
      scale: part.scale,
      material: { roughness: 0.85, metalness: 0, ...(part.material || {}) },
    };
    scene = { ...scene, assets: [...scene.assets, asset] };
    created.push(asset.id);
  }
  const grouped = createGroup(scene, name || shape.name, created, ctx.makeId);
  return { scene: grouped.scene, group: grouped.group, created };
};

const originArg = (value: unknown): { x: number; y: number; z: number } => asVec(value) || { x: 0, y: 0, z: 0 };

const openingsArg = (value: unknown): Opening[] => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('openings must be a list like [{ wall: "north", kind: "door", offset: 1 }].');
  return value.map((entry, index) => {
    const o = (entry || {}) as Record<string, unknown>;
    const wall = asString(o.wall);
    const kind = asString(o.kind);
    if (!wall || !WALL_SIDES.includes(wall as never)) throw new Error(`openings[${index}].wall must be ${WALL_SIDES.join(', ')}.`);
    if (kind !== 'door' && kind !== 'window') throw new Error(`openings[${index}].kind must be door or window.`);
    return { wall: wall as Opening['wall'], kind, offset: asNumber(o.offset), width: asNumber(o.width), height: asNumber(o.height), sill: asNumber(o.sill) };
  });
};

// ---------------------------------------------------------------------------
// Animation helpers

/** Values an object has right now, as the channels a key can hold. */
const currentChannels = (ref: SceneObjectRef): Partial<SetDesignKeyframe> => {
  if (ref.kind === 'asset') return { position: { ...ref.object.position }, rotation: { ...ref.object.rotation }, scale: { ...ref.object.scale } };
  if (ref.kind === 'camera') return { position: { ...ref.object.position }, rotation: { ...ref.object.rotation }, lensMm: ref.object.lensMm };
  const light = ref.object;
  return {
    ...(light.position ? { position: { ...light.position } } : {}),
    ...(light.rotation ? { rotation: { ...light.rotation } } : {}),
    ...(light.power !== undefined ? { power: light.power } : {}),
  };
};

/** Key values from command arguments (Blender convention in, scene space out). */
const keyFromArgs = (ref: SceneObjectRef, args: Record<string, unknown>, time: number): KeyInput => {
  const kind = rotationKind(ref);
  const location = asVec(args.location);
  const rotation = asVec(args.rotation);
  const scale = asVec(args.scale);
  const key: KeyInput = { time };
  if (location) key.position = fromBlenderLocation(location);
  if (rotation) key.rotation = fromBlenderRotation(rotation, kind);
  if (scale) {
    if (ref.kind !== 'asset') throw new Error('Only meshes and models have a scale. Key lensMm (cameras) or power (lights) instead.');
    key.scale = fromBlenderScale(scale);
  }
  const lensMm = asNumber(args.lensMm);
  if (lensMm !== undefined) {
    if (ref.kind !== 'camera') throw new Error('lensMm can only be keyed on a camera.');
    key.lensMm = lensMm;
  }
  const power = asNumber(args.power);
  if (power !== undefined) {
    if (ref.kind !== 'light') throw new Error('power can only be keyed on a light.');
    key.power = power;
  }
  const easing = asString(args.easing);
  if (easing) key.easing = easing as KeyInput['easing'];
  return key;
};

const describeKey = (ref: SceneObjectRef, key: SetDesignKeyframe) => {
  const kind = rotationKind(ref);
  return {
    id: key.id,
    time: key.time,
    ...(key.position ? { location: blenderVec(key.position) } : {}),
    ...(key.rotation ? { rotation: toBlenderRotation(key.rotation, kind) } : {}),
    ...(key.scale ? { scale: { x: key.scale.x, y: key.scale.z, z: key.scale.y } } : {}),
    ...(key.lensMm !== undefined ? { lensMm: key.lensMm } : {}),
    ...(key.power !== undefined ? { power: key.power } : {}),
    easing: key.easing || 'smooth',
  };
};

/** Summary of the animation for agents and the UI (Blender convention). */
export const describeAnimation = (scene: SetDesignState) => {
  const animation = getAnimation(scene);
  const tracks = Object.entries(animation.tracks).map(([id, keys]) => {
    const ref = findSceneObject(scene, id);
    return {
      object: ref ? ref.object.name || id : id,
      id,
      ...(ref ? {} : { missing: true }),
      keys: ref ? sortKeys(keys).map((key) => describeKey(ref, key)) : sortKeys(keys).map((key) => ({ id: key.id, time: key.time })),
    };
  });
  return {
    durationS: animation.durationS,
    fps: animation.fps,
    loop: !!animation.loop,
    keyTimes: allKeyTimes(animation),
    tracks,
  };
};

export const describeGroups = (scene: SetDesignState) => getGroups(scene).map((group) => ({
  id: group.id,
  name: group.name,
  ...(group.parentId ? { parent: getGroups(scene).find((g) => g.id === group.parentId)?.name } : {}),
  members: groupMembers(scene, group).map((ref) => ref.object.name || ref.object.id),
  centre: blenderVec(groupCentre(scene, group)),
}));

const KEY_PARAMS: Record<string, ParamSpec> = {
  location: vecParam('Location at that moment, metres (Blender: Z up).'),
  rotation: vecParam('Rotation at that moment, degrees, Blender Euler XYZ.'),
  scale: vecParam('Scale (meshes and models only).'),
  lensMm: { type: 'number', description: 'Focal length in mm (cameras only).' },
  power: { type: 'number', description: 'Light power (lights only).' },
  easing: { type: 'string', description: 'How the values travel on to the next key.', enum: [...KEY_EASINGS] },
};

export const BUILDER_COMMANDS: SetDesignCommand[] = [
  // ---- groups
  {
    id: 'group.create',
    label: 'Group objects',
    menu: ['Object', 'Group'],
    shortcut: 'Ctrl+G',
    description: 'Make a group of objects (default: the selection). A group moves, turns and scales as one with group.transform. An object is in one group at most.',
    params: { objects: { type: 'array', description: 'Object ids or names.', items: { type: 'string' } }, name: { type: 'string', description: 'Group name.' } },
    run: (ctx, args) => {
      const given = strings(args.objects);
      const members = given.length ? given : ctx.ui.selectedIds;
      if (!members.length) throw new Error('Nothing to group: pass objects or select something.');
      const made = createGroup(ctx.scene, asString(args.name) || 'Group', members, ctx.makeId);
      return { scene: made.scene, result: { id: made.group.id, name: made.group.name, members: made.group.memberIds.length } };
    },
  },
  {
    id: 'group.ungroup',
    label: 'Ungroup',
    menu: ['Object', 'Group'],
    shortcut: 'Ctrl+Alt+G',
    description: 'Dissolve a group. The objects stay where they are.',
    params: { group: { type: 'string', description: 'Group id or name.' } },
    required: ['group'],
    run: (ctx, args) => {
      const done = dissolveGroup(ctx.scene, String(args.group));
      return { scene: done.scene, result: { ungrouped: done.group.name } };
    },
  },
  {
    id: 'group.set_parent',
    label: 'Put group inside a group',
    menu: ['Object', 'Group'],
    description: 'Put a group inside another group, so the outliner shows a tree and moving the outer group moves the inner one too. Leave parent out (or pass none) to take the group out again. A group cannot go inside itself or below itself.',
    params: {
      group: { type: 'string', description: 'Group id or name.' },
      parent: { type: 'string', description: 'The outer group id or name; omit or "none" for no parent.' },
    },
    required: ['group'],
    run: (ctx, args) => {
      const parent = asString(args.parent);
      const done = setGroupParent(ctx.scene, String(args.group), !parent || parent.toLowerCase() === 'none' ? null : parent);
      return { scene: done.scene, result: { group: done.group.name, parent: done.group.parentId ? getGroups(done.scene).find((g) => g.id === done.group.parentId)?.name : null } };
    },
  },
  {
    id: 'material.texture',
    label: 'Set texture',
    menu: ['Object', 'Material'],
    description: `Give meshes a simple pattern over their colour (default: the selection): ${TEXTURE_PRESETS.map((p) => p.id).join(', ')}, or none to remove it. The pattern is drawn from the base colour and an optional second colour, so it needs no picture file. It shows in Material Preview, Rendered and in reference frames (not in Solid or Clay).`,
    params: {
      preset: { type: 'string', description: 'Pattern name, or none.', enum: [...TEXTURE_PRESETS.map((p) => p.id), 'none'] },
      objects: { type: 'array', description: 'Object ids or names (default: the selection).', items: { type: 'string' } },
      color: { type: 'string', description: 'Base colour #rrggbb (optional; also changes the material colour).' },
      color2: { type: 'string', description: 'Second pattern colour #rrggbb (default: a darker or lighter shade of the base).' },
      repeat: { type: 'number', description: `How many times the pattern repeats across the surface, ${MIN_REPEAT} to ${MAX_REPEAT} (default 4).` },
    },
    required: ['preset'],
    run: (ctx, args) => {
      const preset = asString(args.preset)?.toLowerCase();
      if (!preset || (preset !== 'none' && !isTexturePreset(preset))) throw new Error(`preset must be ${TEXTURE_PRESETS.map((p) => p.id).join(', ')} or none.`);
      const given = strings(args.objects);
      const keys = given.length ? given : ctx.ui.selectedIds;
      if (!keys.length) throw new Error('Nothing to texture: pass objects or select a mesh.');
      const ids = keys.map((key) => {
        const ref = findSceneObject(ctx.scene, key);
        if (!ref) throw new Error(`No object "${key}" in the set.`);
        if (ref.kind !== 'asset') throw new Error(`${ref.object.name || key} is a ${ref.kind}; only meshes and models have a surface.`);
        return ref.object.id;
      });
      const color = asString(args.color);
      const color2 = asString(args.color2);
      for (const c of [color, color2]) if (c && !/^#[0-9a-fA-F]{6}$/.test(c)) throw new Error('Colours are written #rrggbb, e.g. #8a5a3c.');
      const repeat = asNumber(args.repeat);
      if (repeat !== undefined && (repeat < MIN_REPEAT || repeat > MAX_REPEAT)) throw new Error(`repeat must be between ${MIN_REPEAT} and ${MAX_REPEAT}.`);
      const assets = ctx.scene.assets.map((asset): SetDesignAsset => {
        if (!ids.includes(asset.id)) return asset;
        const material = { ...(asset.material || {}) };
        if (color) material.color = color;
        if (preset === 'none') delete material.texture;
        else material.texture = { preset, ...(color2 ? { color2: color2.toLowerCase() } : material.texture?.color2 ? { color2: material.texture.color2 } : {}), repeat: repeat ?? material.texture?.repeat ?? 4 };
        return { ...asset, material };
      });
      return { scene: { ...ctx.scene, assets }, result: { textured: ids.length, preset } };
    },
  },
  {
    id: 'material.set',
    label: 'Set material maps',
    menu: ['Object', 'Material'],
    description: `Give meshes a real picture-based material from file:// or https:// map URLs (baseColor, normal, roughness, metalness, ao, displacement, emissive), default the selection. Used by the Library (setdesign_set_material, library_apply_texture) to apply a downloaded material; a human can also call it directly with their own maps. Replaces any procedural texture pattern (material.texture) on the same meshes.`,
    params: {
      objects: { type: 'array', description: 'Object ids or names (default: the selection).', items: { type: 'string' } },
      maps: { type: 'object', description: `Map role → file:// or https:// URL. Roles: ${MAP_ROLES.join(', ')}. At least baseColor is required.` },
      color: { type: 'string', description: 'Base colour #rrggbb, tints the base colour map (default: the mesh\'s current colour; pass #ffffff for a plain, untinted map).' },
      roughness: { type: 'number', description: 'Roughness 0..1, used where the roughness map leaves off (default 1).' },
      metalness: { type: 'number', description: 'Metalness 0..1, used where the metalness map leaves off (default 0).' },
      opacity: { type: 'number', description: 'Opacity 0..1 (default 1).' },
      repeat: { type: 'array', description: 'How many times the maps repeat across the surface, [x, y] (default [1, 1]).', items: { type: 'number' } },
      displacementScale: { type: 'number', description: 'Bump depth in metres for the displacement map (default: not used).' },
      clearMaps: { type: 'boolean', description: 'Remove the previous maps and procedural texture before applying these (default true).' },
      name: { type: 'string', description: 'Label of the material, for the Properties editor (e.g. "Wood Floor 051").' },
      attribution: { type: 'object', description: 'Credit for the maps: { author, license, url }.' },
    },
    required: ['maps'],
    run: (ctx, args) => {
      const given = strings(args.objects);
      const keys = given.length ? given : ctx.ui.selectedIds;
      if (!keys.length) throw new Error('Nothing to apply the material to: pass objects or select a mesh.');
      const ids = keys.map((key) => {
        const ref = findSceneObject(ctx.scene, key);
        if (!ref) throw new Error(`No object "${key}" in the set.`);
        if (ref.kind !== 'asset') throw new Error(`${ref.object.name || key} is a ${ref.kind}; only meshes and models have a surface.`);
        return ref.object.id;
      });
      const rawMaps = args.maps && typeof args.maps === 'object' ? (args.maps as Record<string, unknown>) : undefined;
      if (!rawMaps) throw new Error('Pass maps: a role → URL map.');
      const maps: Partial<Record<(typeof MAP_ROLES)[number], string>> = {};
      for (const role of MAP_ROLES) {
        const url = asString(rawMaps[role]);
        if (url) maps[role] = url;
      }
      if (!maps.baseColor) throw new Error(`maps.baseColor is required. Roles: ${MAP_ROLES.join(', ')}.`);
      const color = asString(args.color);
      if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('color is written #rrggbb, e.g. #8a5a3c.');
      const roughness = asNumber(args.roughness); if (roughness !== undefined && (roughness < 0 || roughness > 1)) throw new Error('roughness must be 0..1.');
      const metalness = asNumber(args.metalness); if (metalness !== undefined && (metalness < 0 || metalness > 1)) throw new Error('metalness must be 0..1.');
      const opacity = asNumber(args.opacity); if (opacity !== undefined && (opacity < 0 || opacity > 1)) throw new Error('opacity must be 0..1.');
      const repeatArg = Array.isArray(args.repeat) ? args.repeat.map((entry) => asNumber(entry)) : undefined;
      const repeat: [number, number] | undefined = repeatArg && repeatArg[0] !== undefined && repeatArg[1] !== undefined ? [repeatArg[0]!, repeatArg[1]!] : undefined;
      const displacementScale = asNumber(args.displacementScale);
      if (displacementScale !== undefined && !maps.displacement) throw new Error('displacementScale needs maps.displacement.');
      const clearMaps = asBool(args.clearMaps) ?? true;
      const name = asString(args.name);
      const attributionArg = args.attribution && typeof args.attribution === 'object' ? (args.attribution as Record<string, unknown>) : undefined;
      const attribution = attributionArg && asString(attributionArg.author) ? { author: String(attributionArg.author), license: String(attributionArg.license || ''), ...(asString(attributionArg.url) ? { url: String(attributionArg.url) } : {}) } : undefined;
      const assets = ctx.scene.assets.map((asset): SetDesignAsset => {
        if (!ids.includes(asset.id)) return asset;
        const material: NonNullable<SetDesignAsset['material']> = clearMaps ? { color: asset.material?.color } : { ...(asset.material || {}) };
        delete material.texture;
        material.color = color || material.color || '#ffffff';
        material.roughness = roughness ?? material.roughness ?? 1;
        material.metalness = metalness ?? material.metalness ?? 0;
        if (opacity !== undefined) { material.opacity = opacity; material.transparent = opacity < 1; }
        material.maps = maps;
        material.mapRepeat = repeat || material.mapRepeat;
        if (displacementScale !== undefined) material.displacementScale = displacementScale; else if (!maps.displacement) delete material.displacementScale;
        if (name) material.mapsName = name; else if (clearMaps) delete material.mapsName;
        if (attribution) material.mapsAttribution = attribution; else if (clearMaps) delete material.mapsAttribution;
        return { ...asset, material };
      });
      return { scene: { ...ctx.scene, assets }, result: { objects: ids.length, maps: Object.keys(maps) } };
    },
  },
  {
    id: 'group.transform',
    label: 'Move group',
    menu: ['Object', 'Group'],
    description: 'Move, turn and/or scale all members of a group together (Blender convention: Z up, degrees). rotation is a turn about the pivot, scale a uniform factor about the pivot; pivot defaults to the centre of the members. With absolute=true, location is where the centre goes; otherwise it is added.',
    params: {
      group: { type: 'string', description: 'Group id or name.' },
      location: vecParam('Move by this much (or to this centre with absolute=true), metres.'),
      rotation: vecParam('Turn by this much about the pivot, degrees, Blender Euler XYZ.'),
      scale: { type: 'number', description: 'Uniform scale factor about the pivot.' },
      pivot: vecParam('Pivot point in metres (default: centre of the members).'),
      absolute: { type: 'boolean', description: 'location is the new centre instead of a move.' },
    },
    required: ['group'],
    run: (ctx, args) => {
      const group = findGroup(ctx.scene, String(args.group));
      if (!group) throw new Error(`No group "${String(args.group)}". Call setdesign_get_scene for the groups.`);
      const location = asVec(args.location);
      const rotation = asVec(args.rotation);
      const scale = asNumber(args.scale);
      if (!location && !rotation && scale === undefined) throw new Error('Pass location, rotation or scale.');
      const centre = groupCentre(ctx.scene, group);
      let translate: SetDesignTransform | undefined;
      if (location) {
        const delta = fromBlenderLocation(location);
        translate = asBool(args.absolute) ? { x: delta.x - centre.x, y: delta.y - centre.y, z: delta.z - centre.z } : delta;
      }
      const scene = transformGroup(ctx.scene, group.id, {
        translate,
        rotate: rotation ? fromBlenderRotation(rotation, 'mesh') : undefined,
        scale,
        pivot: asVec(args.pivot) ? fromBlenderLocation(asVec(args.pivot)!) : undefined,
      });
      return { scene, result: { group: group.name, centre: blenderVec(groupCentre(scene, findGroup(scene, group.id)!)) } };
    },
  },
  // ---- builders
  {
    id: 'build.room',
    label: 'Build room',
    menu: ['Add', 'Build'],
    description: 'Build a room as one group: floor, four walls (north = +Y, south = -Y, east = +X, west = -X) with doors and windows cut into them, and optionally a ceiling. width is X, depth is Y, height is Z, all inside measures in metres.',
    params: {
      width: { type: 'number', description: 'Inside width along X, metres.' },
      depth: { type: 'number', description: 'Inside depth along Y, metres.' },
      height: { type: 'number', description: 'Wall height, metres (default 2.6).' },
      wallThickness: { type: 'number', description: 'Wall thickness, metres (default 0.12).' },
      origin: vecParam('Centre of the floor, metres.'),
      openings: {
        type: 'array',
        description: 'Doors and windows: [{ wall: "north"|"south"|"east"|"west", kind: "door"|"window", offset: metres from the wall middle (+X on north/south walls, +Y on east/west walls), width, height, sill }]. Doors default to 0.9 x 2.1 m, windows to 1.2 x 1.2 m at 0.9 m.',
        items: { type: 'object' },
      },
      ceiling: { type: 'boolean', description: 'Add a ceiling.' },
      floorColor: { type: 'string', description: 'Floor colour, e.g. #8a7a68.' },
      wallColor: { type: 'string', description: 'Wall colour.' },
      name: { type: 'string', description: 'Group name (default Room).' },
    },
    required: ['width', 'depth'],
    run: (ctx, args) => {
      const shape = buildRoom({
        width: asNumber(args.width) as number,
        depth: asNumber(args.depth) as number,
        height: asNumber(args.height),
        wallThickness: asNumber(args.wallThickness),
        origin: originArg(args.origin),
        openings: openingsArg(args.openings),
        ceiling: asBool(args.ceiling),
        floorColor: asString(args.floorColor),
        wallColor: asString(args.wallColor),
        name: asString(args.name),
      });
      const done = addShape(ctx, shape);
      return { scene: done.scene, ui: { selectedIds: done.created, activeId: done.created[0] }, result: { group: done.group.name, groupId: done.group.id, parts: done.created.length } };
    },
  },
  {
    id: 'build.stairs',
    label: 'Build stairs',
    menu: ['Add', 'Build'],
    description: 'Build a straight staircase as one group. It starts at the origin and climbs towards +Y (yaw 0); yaw turns it counter-clockwise seen from above.',
    params: {
      steps: { type: 'number', description: 'Number of steps.' },
      rise: { type: 'number', description: 'Height of one step, metres (default 0.18).' },
      run: { type: 'number', description: 'Depth of one step, metres (default 0.28).' },
      width: { type: 'number', description: 'Width, metres (default 1).' },
      origin: vecParam('Foot of the stairs, metres.'),
      yaw: { type: 'number', description: 'Direction in degrees about Z.' },
      color: { type: 'string', description: 'Colour.' },
      name: { type: 'string', description: 'Group name (default Stairs).' },
    },
    required: ['steps'],
    run: (ctx, args) => {
      const shape = buildStairs({ steps: asNumber(args.steps) as number, rise: asNumber(args.rise), run: asNumber(args.run), width: asNumber(args.width), origin: originArg(args.origin), yaw: asNumber(args.yaw), color: asString(args.color), name: asString(args.name) });
      const done = addShape(ctx, shape);
      return { scene: done.scene, ui: { selectedIds: done.created, activeId: done.created[0] }, result: { group: done.group.name, groupId: done.group.id, parts: done.created.length } };
    },
  },
  {
    id: 'build.furniture',
    label: 'Build furniture',
    menu: ['Add', 'Build'],
    description: `Build a piece of furniture from boxes as one group: ${FURNITURE_TYPES.join(', ')}. It stands on the floor at origin. A chair, bed and sofa face +Y at yaw 0 (the back is on the -Y side).`,
    params: {
      type: { type: 'string', description: 'Kind of furniture.', enum: [...FURNITURE_TYPES] },
      width: { type: 'number', description: 'Width along X, metres (default depends on type).' },
      depth: { type: 'number', description: 'Depth along Y, metres.' },
      height: { type: 'number', description: 'Height along Z, metres.' },
      origin: vecParam('Centre of the footprint on the floor, metres.'),
      yaw: { type: 'number', description: 'Turn in degrees about Z, counter-clockwise from above.' },
      color: { type: 'string', description: 'Main colour.' },
      name: { type: 'string', description: 'Group name (default: the type).' },
    },
    required: ['type'],
    run: (ctx, args) => {
      const shape = buildFurniture({ type: asString(args.type) as never, width: asNumber(args.width), depth: asNumber(args.depth), height: asNumber(args.height), origin: originArg(args.origin), yaw: asNumber(args.yaw), color: asString(args.color), name: asString(args.name) });
      const done = addShape(ctx, shape);
      return { scene: done.scene, ui: { selectedIds: done.created, activeId: done.created[0] }, result: { group: done.group.name, groupId: done.group.id, parts: done.created.length } };
    },
  },
  {
    id: 'build.array',
    label: 'Array copies',
    menu: ['Object'],
    description: 'Make copies of an object in a line (offset per copy) or in a circle (around a point, turning each copy). count includes the original. Copies of a mesh in a group join that group.',
    params: {
      object: OBJECT_PARAM,
      count: { type: 'number', description: 'Total number of objects including the original (2 to 500).' },
      offset: vecParam('Straight array: step between two copies, metres.'),
      around: vecParam('Circular array: centre point, metres.'),
      angle: { type: 'number', description: 'Circular array: total angle in degrees (default 360).' },
    },
    required: ['count'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      if (ref.kind !== 'asset') throw new Error('Only meshes and models can be arrayed.');
      const placements = arrayPlacements(ref.object, { count: asNumber(args.count) as number, offset: asVec(args.offset), around: asVec(args.around), angle: asNumber(args.angle) });
      let scene = ctx.scene;
      const created: Array<{ id: string; name: string }> = [];
      for (const place of placements) {
        const copy: SetDesignAsset = { ...ref.object, id: ctx.makeId('obj'), name: uniqueName(scene, ref.object.name), position: place.position, rotation: place.rotation };
        scene = { ...scene, assets: [...scene.assets, copy] };
        created.push({ id: copy.id, name: copy.name });
      }
      const group = groupOf(scene, ref.object.id);
      if (group) scene = { ...scene, groups: getGroups(scene).map((g) => (g.id === group.id ? { ...g, memberIds: [...g.memberIds, ...created.map((c) => c.id)] } : g)) };
      return { scene, ui: { selectedIds: created.map((c) => c.id), activeId: created[created.length - 1].id }, result: { created } };
    },
  },
  // ---- layout
  {
    id: 'object.place_on',
    label: 'Rest on floor or object',
    menu: ['Object'],
    description: 'Move a mesh or model straight down or up so it rests on the floor (default) or on top of another object. With on set, it is also centred over that object. Uses boxes around the objects; a model with unknown size counts as 1 m (approximate=true).',
    params: {
      object: OBJECT_PARAM,
      on: { type: 'string', description: 'Object id or name to rest on; omit for the floor (Z = 0).' },
      center: { type: 'boolean', description: 'With on: also centre over it (default true).' },
    },
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      if (ref.kind !== 'asset') throw new Error('Only meshes and models can be rested on something.');
      if (ref.object.locked) throw new Error(`${ref.object.name} is locked.`);
      const bounds = modelBoundsFrom(ctx);
      const box = objectBox(ref, bounds);
      const onKey = asString(args.on);
      const target = onKey ? findSceneObject(ctx.scene, onKey) : null;
      if (onKey && !target) throw new Error(`No object "${onKey}" in the set.`);
      if (target && target.object.id === ref.object.id) throw new Error('An object cannot rest on itself.');
      const targetBox = target ? objectBox(target, bounds) : undefined;
      const delta = restMove(box, targetBox ? targetBox.max.y : 0, targetBox && (asBool(args.center) ?? true) ? targetBox : undefined);
      const asset = { ...ref.object, position: { x: ref.object.position.x + delta.x, y: ref.object.position.y + delta.y, z: ref.object.position.z + delta.z } };
      const scene = replaceSceneObject(ctx.scene, ref, asset);
      return { scene, result: { object: asset.name, on: target ? (target.object.name || target.object.id) : 'floor', moved: blenderVec(delta), location: blenderVec(asset.position), approximate: box.approximate || !!(targetBox && targetBox.approximate) } };
    },
  },
  {
    id: 'object.align',
    label: 'Align objects',
    menu: ['Object'],
    description: 'Line up meshes and models on one axis (Blender axes, Z up): their lowest side (min), middle (center) or highest side (max) go to the same value, by default the extreme or middle of all of them, or to a value you give in metres, or to the same place as a reference object. Only the chosen axis changes. Objects in a group move alone; use group.transform to move a whole group.',
    params: {
      objects: { type: 'array', description: 'Object ids or names (default: the selection).', items: { type: 'string' } },
      axis: { type: 'string', description: 'x, y or z.', enum: [...LAYOUT_AXES] },
      mode: { type: 'string', description: 'min, center or max (default center).', enum: [...ALIGN_MODES] },
      to: { type: 'string', description: 'Reference object id or name: the others go to its min/center/max. It does not move.' },
      value: { type: 'number', description: 'Metres on that axis to go to (instead of to).' },
    },
    required: ['axis'],
    run: (ctx, args) => {
      const axis = asString(args.axis)?.toLowerCase() as LayoutAxis | undefined;
      if (!axis || !LAYOUT_AXES.includes(axis)) throw new Error('axis must be x, y or z.');
      const mode = (asString(args.mode)?.toLowerCase() || 'center') as AlignMode;
      if (!ALIGN_MODES.includes(mode)) throw new Error('mode must be min, center or max.');
      const refs = layoutObjects(ctx, args.objects);
      const bounds = modelBoundsFrom(ctx);
      const toKey = asString(args.to);
      const value = asNumber(args.value);
      if (toKey && value !== undefined) throw new Error('Pass to or value, not both.');
      let target: number | null = null;
      if (value !== undefined) target = value;
      if (toKey) {
        const reference = findSceneObject(ctx.scene, toKey);
        if (!reference) throw new Error(`No object "${toKey}" in the set.`);
        const range = intervalOf(objectBox(reference, bounds), axis);
        target = mode === 'min' ? range.lo : mode === 'max' ? range.hi : (range.lo + range.hi) / 2;
      }
      const moves = alignMoves(refs.map((ref) => ({ id: ref.object.id, box: objectBox(ref, bounds) })), axis, mode, target);
      const scene = applyMoves(ctx.scene, moves);
      return { scene, result: { aligned: moves.length, axis, mode, moves: moves.map((m) => ({ id: m.id, by: blenderVec(m.delta) })) } };
    },
  },
  {
    id: 'object.distribute',
    label: 'Spread objects evenly',
    menu: ['Object'],
    description: 'Spread three or more meshes and models along one axis (Blender axes, Z up) so the gaps between neighbours are equal. The two outermost objects stay where they are.',
    params: {
      objects: { type: 'array', description: 'Object ids or names (default: the selection).', items: { type: 'string' } },
      axis: { type: 'string', description: 'x, y or z.', enum: [...LAYOUT_AXES] },
    },
    required: ['axis'],
    run: (ctx, args) => {
      const axis = asString(args.axis)?.toLowerCase() as LayoutAxis | undefined;
      if (!axis || !LAYOUT_AXES.includes(axis)) throw new Error('axis must be x, y or z.');
      const refs = layoutObjects(ctx, args.objects);
      const bounds = modelBoundsFrom(ctx);
      const moves = distributeMoves(refs.map((ref) => ({ id: ref.object.id, box: objectBox(ref, bounds) })), axis);
      const scene = applyMoves(ctx.scene, moves);
      return { scene, result: { distributed: moves.length, axis, moves: moves.map((m) => ({ id: m.id, by: blenderVec(m.delta) })) } };
    },
  },
  {
    id: 'group.rename',
    label: 'Rename group',
    menu: ['Object', 'Group'],
    description: 'Give a group a new name (made unique among the groups).',
    params: { group: { type: 'string', description: 'Group id or name.' }, name: { type: 'string', description: 'New name.' } },
    required: ['group', 'name'],
    run: (ctx, args) => {
      const group = findGroup(ctx.scene, String(args.group));
      if (!group) throw new Error(`No group "${String(args.group)}". Call setdesign_get_scene for the groups.`);
      const wanted = asString(args.name);
      if (!wanted) throw new Error('name must not be empty.');
      const others = { ...ctx.scene, groups: getGroups(ctx.scene).filter((g) => g.id !== group.id) };
      const name = uniqueGroupName(others, wanted);
      return { scene: { ...ctx.scene, groups: getGroups(ctx.scene).map((g) => (g.id === group.id ? { ...g, name } : g)) }, result: { id: group.id, was: group.name, name } };
    },
  },
  // ---- animation
  {
    id: 'animation.set_key',
    label: 'Set keyframe',
    menu: ['Animation'],
    shortcut: 'I',
    description: 'Set a keyframe on an object at a time (seconds). Give the values to key (location, rotation, scale, lensMm for a camera, power for a light), or give none to key the object as it is now. A key within half a frame of an existing one is merged into it.',
    params: { object: OBJECT_PARAM, time: { type: 'number', description: 'Seconds from the start.' }, ...KEY_PARAMS },
    required: ['time'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      const time = asNumber(args.time);
      if (time === undefined) throw new Error('time must be a number of seconds.');
      const given = keyFromArgs(ref, args, time);
      const hasValues = given.position || given.rotation || given.scale || given.lensMm !== undefined || given.power !== undefined;
      const input: KeyInput = hasValues ? given : { ...currentChannels(ref), time, easing: given.easing };
      const done = upsertKeyframe(getAnimation(ctx.scene), ref.object.id, input, ctx.makeId);
      return { scene: { ...ctx.scene, animation: done.animation }, result: { object: ref.object.name, key: describeKey(ref, done.key), replaced: done.replaced, durationS: done.animation.durationS } };
    },
  },
  {
    id: 'animation.set_keys',
    label: 'Set several keyframes',
    menu: ['Animation'],
    description: 'Set many keyframes on one object in one step, e.g. a path: keys = [{ time: 0, location: [0,0,0] }, { time: 2, location: [4,0,0], easing: "linear" }].',
    params: {
      object: OBJECT_PARAM,
      keys: { type: 'array', description: 'List of keys: { time, location?, rotation?, scale?, lensMm?, power?, easing? }.', items: { type: 'object' } },
    },
    required: ['keys'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      if (!Array.isArray(args.keys) || !args.keys.length) throw new Error('keys must be a list with at least one key.');
      if (args.keys.length > 500) throw new Error('At most 500 keys per call.');
      let animation = getAnimation(ctx.scene);
      const done: Array<ReturnType<typeof describeKey>> = [];
      args.keys.forEach((entry, index) => {
        const k = (entry || {}) as Record<string, unknown>;
        const time = asNumber(k.time);
        if (time === undefined) throw new Error(`keys[${index}].time must be a number of seconds.`);
        const result = upsertKeyframe(animation, ref.object.id, keyFromArgs(ref, k, time), ctx.makeId);
        animation = result.animation;
        done.push(describeKey(ref, result.key));
      });
      return { scene: { ...ctx.scene, animation }, result: { object: ref.object.name, keys: done, durationS: animation.durationS } };
    },
  },
  {
    id: 'animation.remove_keys',
    label: 'Delete keyframes',
    menu: ['Animation'],
    description: 'Delete keyframes of an object by id or time, or all of them (all=true). Without an object, with all=true, the whole animation is cleared.',
    params: {
      object: OBJECT_PARAM,
      ids: { type: 'array', description: 'Key ids.', items: { type: 'string' } },
      times: { type: 'array', description: 'Key times in seconds.', items: { type: 'number' } },
      all: { type: 'boolean', description: 'Delete every key of the object (or of the whole set if no object is given).' },
    },
    run: (ctx, args) => {
      const all = asBool(args.all) ?? false;
      const objectKey = asString(args.object);
      if (all && !objectKey) {
        const count = Object.values(getAnimation(ctx.scene).tracks).reduce((sum, keys) => sum + keys.length, 0);
        return { scene: { ...ctx.scene, animation: { ...getAnimation(ctx.scene), tracks: {} } }, result: { removed: count } };
      }
      const ref = requireObject(ctx, objectKey);
      const times = Array.isArray(args.times) ? args.times.map(asNumber).filter((t): t is number => t !== undefined) : [];
      const ids = strings(args.ids);
      if (!all && !ids.length && !times.length) throw new Error('Pass ids, times or all=true.');
      const done = removeKeyframes(getAnimation(ctx.scene), ref.object.id, { ids, times, all });
      return { scene: { ...ctx.scene, animation: done.animation }, result: { object: ref.object.name, removed: done.removed } };
    },
  },
  {
    id: 'animation.move_key',
    label: 'Move keyframe',
    menu: ['Animation'],
    description: 'Move one keyframe to another time.',
    params: { object: OBJECT_PARAM, id: { type: 'string', description: 'Key id (see setdesign_get_animation).' }, time: { type: 'number', description: 'New time in seconds.' } },
    required: ['id', 'time'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      const animation = moveKeyframe(getAnimation(ctx.scene), ref.object.id, String(args.id), asNumber(args.time) as number);
      return { scene: { ...ctx.scene, animation }, result: { object: ref.object.name, id: args.id, time: asNumber(args.time) } };
    },
  },
  {
    id: 'animation.edit_key',
    label: 'Edit keyframe values',
    menu: ['Animation'],
    description: 'Change the values of one existing keyframe (location, rotation, scale, lensMm for a camera, power for a light), take channels out of it with clear (location, rotation, scale, lens, power; a key keeps at least one), and/or move it to a new time. The object does not have to be at the key.',
    params: {
      object: OBJECT_PARAM,
      id: { type: 'string', description: 'Key id (see setdesign_get_animation).' },
      time: { type: 'number', description: 'New time in seconds (optional).' },
      ...KEY_PARAMS,
      clear: { type: 'array', description: 'Channels to take out of the key.', items: { type: 'string' } },
    },
    required: ['id'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      const id = String(args.id);
      const current = (getAnimation(ctx.scene).tracks[ref.object.id] || []).find((key) => key.id === id);
      if (!current) throw new Error(`No keyframe ${id} on that object. Call setdesign_get_animation for the key ids.`);
      const given = keyFromArgs(ref, args, current.time);
      const clear = strings(args.clear) as TimelineChannel[];
      const time = asNumber(args.time);
      const edited = editKeyChannels(getAnimation(ctx.scene), ref.object.id, id, { position: given.position, rotation: given.rotation, scale: given.scale, lensMm: given.lensMm, power: given.power, easing: given.easing, clear });
      const animation = time !== undefined && Math.abs(time - current.time) > 1e-6 ? moveKeyframe(edited, ref.object.id, id, time) : edited;
      const key = animation.tracks[ref.object.id].find((entry) => entry.id === id)!;
      return { scene: { ...ctx.scene, animation }, result: { object: ref.object.name, key: describeKey(ref, key) } };
    },
  },
  {
    id: 'animation.set_easing',
    label: 'Change easing',
    menu: ['Animation'],
    description: 'Change how the values travel from one keyframe to the next one (linear, smooth or step) without changing the key values.',
    params: { object: OBJECT_PARAM, id: { type: 'string', description: 'Key id (see setdesign_get_animation).' }, easing: { type: 'string', description: 'linear, smooth or step.', enum: [...KEY_EASINGS] } },
    required: ['id', 'easing'],
    run: (ctx, args) => {
      const ref = requireObject(ctx, args.object);
      const easing = asString(args.easing);
      if (!easing || !KEY_EASINGS.includes(easing as never)) throw new Error(`easing must be ${KEY_EASINGS.join(', ')}.`);
      const animation = getAnimation(ctx.scene);
      const keys = animation.tracks[ref.object.id] || [];
      if (!keys.some((key) => key.id === String(args.id))) throw new Error(`No keyframe ${String(args.id)} on that object.`);
      const next = { ...animation, tracks: { ...animation.tracks, [ref.object.id]: keys.map((key) => (key.id === String(args.id) ? { ...key, easing: easing as SetDesignKeyframe['easing'] } : key)) } };
      return { scene: { ...ctx.scene, animation: next }, result: { object: ref.object.name, id: args.id, easing } };
    },
  },
  {
    id: 'animation.settings',
    label: 'Animation settings',
    menu: ['Animation'],
    description: 'Length in seconds, frames per second and loop of the set animation.',
    params: {
      durationS: { type: 'number', description: 'Length in seconds (not shorter than the last key).' },
      fps: { type: 'number', description: 'Frames per second (1 to 240).' },
      loop: { type: 'boolean', description: 'Wrap time around the length.' },
    },
    run: (ctx, args) => {
      const current = getAnimation(ctx.scene);
      const durationS = asNumber(args.durationS);
      const fps = asNumber(args.fps);
      const loop = asBool(args.loop);
      if (durationS === undefined && fps === undefined && loop === undefined) throw new Error('Pass durationS, fps or loop.');
      const lastKey = allKeyTimes(current).slice(-1)[0] || 0;
      if (durationS !== undefined && (durationS <= 0 || durationS > 3600)) throw new Error('durationS must be between 0 and 3600 seconds.');
      if (durationS !== undefined && durationS < lastKey) throw new Error(`The last keyframe is at ${lastKey} s; delete it first or pick a longer duration.`);
      if (fps !== undefined && (fps < 1 || fps > 240)) throw new Error('fps must be between 1 and 240.');
      const next = normalizeAnimation({ ...current, ...(durationS !== undefined ? { durationS } : {}), ...(fps !== undefined ? { fps } : {}), ...(loop !== undefined ? { loop } : {}) });
      if (loop === false) delete next.loop;
      return { scene: { ...ctx.scene, animation: next }, result: { durationS: next.durationS, fps: next.fps, loop: !!next.loop } };
    },
  },
  {
    id: 'animation.seek',
    label: 'Go to time',
    menu: ['Animation'],
    description: 'Put every animated object where the animation says at a time (seconds). Objects with keys are overwritten with the animated values; others stay. Not an undo step.',
    params: { time: { type: 'number', description: 'Seconds from the start.' } },
    required: ['time'],
    run: (ctx, args) => {
      const time = asNumber(args.time);
      if (time === undefined || time < 0) throw new Error('time must be 0 seconds or more.');
      const animation = getAnimation(ctx.scene);
      const scene = applyAnimationAt(ctx.scene, time);
      const moved = Object.keys(animation.tracks).length;
      return { scene: scene === ctx.scene ? undefined : scene, ui: { animationTime: time }, undoable: false, result: { time, animatedObjects: moved, durationS: animation.durationS } };
    },
  },
  // ---- spatial checks (read only)
  {
    id: 'check.relation',
    label: 'Check two objects',
    menu: ['Object', 'Check'],
    description: 'How two objects relate: touching, overlapping (and how deep), the gap between them, distance of centres, and whether the first rests on top of the second. Uses boxes around the objects; a model with unknown size counts as 1 m (approximate=true).',
    params: { a: { type: 'string', description: 'First object id or name.' }, b: { type: 'string', description: 'Second object id or name.' }, tolerance: { type: 'number', description: 'Metres counted as touching (default 0.01).' } },
    required: ['a', 'b'],
    run: (ctx, args) => ({ result: relateObjects(ctx.scene, String(args.a), String(args.b), modelBoundsFrom(ctx), asNumber(args.tolerance) ?? 0.01) }),
  },
  {
    id: 'check.collisions',
    label: 'Find objects cutting into each other',
    menu: ['Object', 'Check'],
    description: 'List pairs of visible meshes whose boxes cut into each other deeper than minPenetration (default 0.02 m), deepest first. Objects that only touch are fine and not listed.',
    params: { minPenetration: { type: 'number', description: 'Metres (default 0.02).' } },
    run: (ctx, args) => {
      const found = findCollisions(ctx.scene, modelBoundsFrom(ctx), asNumber(args.minPenetration) ?? 0.02);
      return { result: { count: found.length, collisions: found.slice(0, 100).map((c) => ({ a: c.a, b: c.b, penetration: c.penetration, approximate: c.approximate })), truncated: found.length > 100 } };
    },
  },
  {
    id: 'check.camera_view',
    label: 'What the camera sees',
    menu: ['Camera', 'Check'],
    description: 'For a camera (default: the active one) list every visible mesh as in-frame, partly, outside or behind, with its distance and its place in the frame (frameX/frameY from -1 to 1, 0 = middle). It does not know about walls hiding things.',
    params: { camera: { type: 'string', description: 'Camera id or name (default: the active camera).' } },
    run: (ctx, args) => {
      const key = asString(args.camera);
      const ref = key ? findSceneObject(ctx.scene, key) : null;
      if (key && (!ref || ref.kind !== 'camera')) throw new Error(`No camera "${key}" in the set.`);
      const camera: SetDesignCameraObject | null = ref?.kind === 'camera' ? ref.object : getActiveCamera(ctx.scene);
      if (!camera) throw new Error('The set has no camera.');
      const output = ctx.scene.output || { width: 1920, height: 1080 };
      const aspect = output.width / output.height;
      const seen = camerasView(ctx.scene, camera, aspect, modelBoundsFrom(ctx));
      const order = { 'in-frame': 0, partly: 1, outside: 2, behind: 3 } as const;
      return { result: { camera: camera.name, objects: seen.sort((a, b) => order[a.visibility] - order[b.visibility] || a.distance - b.distance) } };
    },
  },
];
