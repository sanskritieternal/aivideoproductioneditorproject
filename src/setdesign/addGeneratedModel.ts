// A 3D or world job takes minutes. Its result goes into the set as it is then, as one step that Undo
// takes back, and only into the project that asked for it (audit F-0081).

import type { ElectronProjectApi, MediaItem } from '../types';
import { notify } from '../services/appDialogs.ts';
import { setDesignBus, type SetDesignBus } from './bus.ts';

export type GeneratedModel = {
  /** bus.projectKey() when the job was started. */
  startedFor: string | null;
  /** New Media items of this result. */
  media: MediaItem[];
  addMedia?: (item: MediaItem) => void;
  /** object.add_model arguments. */
  object: Record<string, unknown>;
};

type Deps = {
  bus?: SetDesignBus;
  writeFile?: (payload: { folderPath: string; relativePath: string; data: string; encoding: 'base64' }) => Promise<unknown>;
  tell?: (message: string) => void;
};

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  return btoa(binary);
};

const writeToProject: Deps['writeFile'] = async (payload) => {
  const api = window.electron?.project as ElectronProjectApi | undefined;
  if (!api?.writeProjectFile) throw new Error('Saving files needs the desktop app.');
  return api.writeProjectFile(payload);
};

/** Returns true when the model went into the open set. */
export const addGeneratedModel = async (result: GeneratedModel, deps: Deps = {}): Promise<boolean> => {
  const bus = deps.bus ?? setDesignBus;
  const tell = deps.tell ?? notify;
  if (bus.projectKey() === result.startedFor) {
    result.media.forEach((item) => result.addMedia?.(item));
    bus.run('object.add_model', result.object);
    return true;
  }
  // Another project is open. It is left alone; the files of this result go into the folder of the one that asked.
  const folder = result.startedFor;
  const kept: string[] = [];
  const lost: string[] = [];
  for (const item of result.media) {
    try {
      if (!folder) throw new Error('The project that asked for it was never saved.');
      const response = await fetch(item.url);
      if (!response.ok) throw new Error(`Download failed (${response.status}).`);
      const relativePath = `media/late-results/${item.id}_${item.name.replace(/[^a-z0-9._-]+/gi, '_')}`;
      await (deps.writeFile ?? writeToProject)!({ folderPath: folder, relativePath, data: toBase64(new Uint8Array(await response.arrayBuffer())), encoding: 'base64' });
      kept.push(relativePath);
    } catch (error) {
      console.warn('[set design] a finished result could not be kept', error);
      lost.push(item.url.startsWith('blob:') ? item.name : `${item.name} (${item.url})`);
    }
  }
  if (kept.length) tell(`A 3D result for "${folder}" finished after you opened another project. It was not added to this one. It is saved in that project's folder: ${kept.join(', ')}.`);
  if (lost.length) tell(`A 3D result finished after you opened another project and could not be saved: ${lost.join(', ')}.`);
  return false;
};
