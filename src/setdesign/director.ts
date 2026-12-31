/**
 * AI Director (plan 110, moved from the Classic tab): changes the set from a plain-language instruction.
 * The answer arrives late, so only what the director changed goes into the set as it is then, and only
 * into the project that asked (audit F-0081, F-0371).
 */
import type { MediaItem, SetDesignAsset, SetDesignLight, SetDesignState } from '../types';
import type { SetDesignMutation } from '../services/setDesignAIMutationService';
import { mergeLate } from '../utils/mergeLate.ts';
import { setDesignBus, type SetDesignBus } from './bus.ts';

export type DirectorMessage = { id: string; role: 'user' | 'assistant'; text: string };

export type DirectorDeps = {
  bus?: SetDesignBus;
  ask?: (prompt: string, summary: unknown, history: DirectorMessage[]) => Promise<{ reply?: string; mutations?: SetDesignMutation[] }>;
  makeId?: () => string;
  status?: (message: string) => void;
  /** A part of the answer that could not be done; goes into the reply. */
  problem?: (message: string) => void;
  addMedia?: (item: MediaItem) => void;
};

const newId = () => `set-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

type Vec = { x: number; y: number; z: number };
const move = (now: Vec, by: Vec | undefined, relative: boolean | undefined, multiply = false): Vec => {
  if (!by) return now;
  if (!relative) return by;
  return multiply ? { x: now.x * by.x, y: now.y * by.y, z: now.z * by.z } : { x: now.x + by.x, y: now.y + by.y, z: now.z + by.z };
};

const sketchfabModel = async (query: string, status: (m: string) => void, problem: (m: string) => void) => {
  const token = (() => { try { return localStorage.getItem('sketchfab_token') || ''; } catch { return ''; } })();
  if (!token) { problem('Sketchfab needs your API token: Settings › 3D libraries › Sketchfab.'); return null; }
  const { searchSketchfabModels, getSketchfabDownloadUrl } = await import('../services/sketchfabService.ts');
  const [best] = await searchSketchfabModels(query, token);
  if (!best) { problem('No models found on Sketchfab.'); return null; }
  status(`Downloading "${best.name}"…`);
  const url = await getSketchfabDownloadUrl(best.uid, token);
  if (!url) { problem('Could not get a download address (check the licence and your token).'); return null; }
  return { url, name: best.name, attribution: { author: best.user?.displayName || best.user?.username || 'Unknown', license: best.license?.label || 'Unknown', url: best.uri } };
};

export const applyDirectorMutations = async (state: SetDesignState, mutations: SetDesignMutation[], deps: DirectorDeps = {}): Promise<SetDesignState> => {
  const makeId = deps.makeId || newId;
  const status = deps.status || (() => undefined);
  const problem = deps.problem || status;
  const next: SetDesignState = { ...state };
  const find = (key: string) => next.assets.find((a) => a.id === key || a.name.toLowerCase().includes(key.toLowerCase()));
  const patch = (key: string, change: (asset: SetDesignAsset) => Partial<SetDesignAsset>) => {
    const target = find(key);
    if (target) next.assets = next.assets.map((a) => (a.id === target.id ? { ...a, ...change(a) } : a));
  };
  const lightFor = (key: string) => next.lights.find((l) => l.id === key) || next.lights.find((l) => l.type === key);

  for (const mutation of mutations) {
    switch (mutation.type) {
      case 'create_asset': {
        const made = mutation.asset;
        // A model without an address cannot be drawn; only primitives are created this way.
        if (!made.primitive) break;
        next.assets = [...next.assets, { id: makeId(), name: made.name, kind: 'primitive', primitive: made.primitive, url: '', position: made.position || { x: 0, y: 0.5, z: 0 }, rotation: made.rotation || { x: 0, y: 0, z: 0 }, scale: made.scale || { x: 1, y: 1, z: 1 }, material: made.material }];
        break;
      }
      case 'generate_asset': {
        status(`Generating 3D asset: "${mutation.name}"…`);
        try {
          const { generateModelWithRodin } = await import('../services/replicateService');
          const item = await generateModelWithRodin(mutation.prompt);
          deps.addMedia?.(item);
          next.assets = [...next.assets, { id: makeId(), name: item.name || mutation.name, kind: 'model', format: 'glb', url: item.url, mediaId: item.id, position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }];
        } catch (error) {
          console.warn('AI Director: generation failed', error);
          problem('Generation failed.');
        }
        break;
      }
      case 'update_material':
        patch(mutation.nameOrId, (a) => ({ material: { ...a.material, ...mutation.material } }));
        break;
      case 'update_transform':
        patch(mutation.nameOrId, (a) => ({ position: move(a.position, mutation.position, mutation.relative), rotation: move(a.rotation, mutation.rotation, mutation.relative), scale: move(a.scale, mutation.scale, mutation.relative, true) }));
        break;
      case 'remove_asset': {
        const target = find(mutation.nameOrId);
        if (target) next.assets = next.assets.filter((a) => a.id !== target.id);
        break;
      }
      case 'create_light': {
        const light: SetDesignLight = { id: makeId(), type: mutation.light.type, color: mutation.light.color || '#ffffff', intensity: mutation.light.intensity || 1, position: mutation.light.position || { x: 0, y: 5, z: 0 } };
        next.lights = [...next.lights, light];
        break;
      }
      case 'update_light': {
        const target = lightFor(mutation.nameOrId);
        if (target) next.lights = next.lights.map((l) => (l.id === target.id ? { ...l, ...mutation.updates } : l));
        break;
      }
      case 'remove_light': {
        const target = lightFor(mutation.nameOrId);
        if (target) next.lights = next.lights.filter((l) => l.id !== target.id);
        break;
      }
      case 'camera_look_at':
        next.camera = { ...next.camera, target: mutation.target };
        break;
      case 'camera_position':
        next.camera = { ...next.camera, position: mutation.position };
        break;
      case 'search_sketchfab': {
        status(`Searching Sketchfab for "${mutation.query}"…`);
        try {
          const found = await sketchfabModel(mutation.query, status, problem);
          if (found) next.assets = [...next.assets, { id: makeId(), name: mutation.name_hint || found.name, kind: 'model', format: 'glb', url: found.url, position: mutation.position || { x: 0, y: 0, z: 0 }, rotation: mutation.rotation || { x: 0, y: 0, z: 0 }, scale: mutation.scale || { x: 1, y: 1, z: 1 }, attribution: found.attribution }];
        } catch (error) {
          problem(`Sketchfab error: ${error instanceof Error ? error.message : 'unknown'}`);
        }
        break;
      }
    }
  }
  return next;
};

const askDirector: NonNullable<DirectorDeps['ask']> = async (prompt, summary, history) => (await import('../services/setDesignAIMutationService')).generateSetMutations(prompt, summary as never, history);

/** Returns the director's reply. */
export const runDirector = async (prompt: string, history: DirectorMessage[], deps: DirectorDeps = {}): Promise<string> => {
  const bus = deps.bus ?? setDesignBus;
  const status = deps.status || (() => undefined);
  const startedFor = bus.projectKey();
  const before = bus.getScene();
  const summary = {
    assets: before.assets.map(({ id, name, kind, primitive, format, position, rotation, scale, material }) => ({ id, name, kind, primitive, format, position, rotation, scale, material })),
    lights: before.lights.map(({ id, type, intensity, color, position }) => ({ id, type, intensity, color, position })),
    camera: before.camera,
  };
  status('Director is thinking…');
  const asked: DirectorMessage = { id: newId(), role: 'user', text: prompt };
  const response = await (deps.ask || askDirector)(prompt, summary, [...history, asked].slice(-8));
  const reply = response.reply || 'Done.';
  const mutations = response.mutations || [];
  if (!mutations.length) { status(reply); return reply; }
  status(`Applying ${mutations.length} actions…`);
  const problems: string[] = [];
  const after = await applyDirectorMutations(before, mutations, { ...deps, problem: (message) => problems.push(message) });
  if (bus.projectKey() !== startedFor) return reply;
  bus.update(mergeLate(before, after, bus.getScene()), 'AI Director');
  const answer = [reply, ...problems].join(' ');
  status(answer);
  return answer;
};
