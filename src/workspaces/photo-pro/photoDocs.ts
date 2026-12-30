// Photo documents live in the project folder (audit F-0044): photo/documents.json describes them and
// photo/layers/<hash>.png holds the pixels. A layer picture is never rewritten or deleted.
// Kept are the layers of each open document as they are now, not its undo history or selection.

import { photoEditor, type PhotoEditorStore, type PhotoSession } from './editorStore.ts';
import { createHistory, currentState } from './history.ts';
import type { PhotoDoc } from './layers.ts';

export const PHOTO_DOCS_FILE = 'photo/documents.json';
const SAVE_DELAY_MS = 1500;

export type PhotoDocsDeps = {
  store: PhotoEditorStore;
  read: (folder: string, relativePath: string) => Promise<Uint8Array | null>;
  write: (folder: string, relativePath: string, data: string, encoding: 'utf8' | 'base64') => Promise<unknown>;
  encode: (canvas: HTMLCanvasElement) => Promise<{ base64: string; hash: string }>;
  decode: (bytes: Uint8Array) => Promise<HTMLCanvasElement>;
  onProblem: (message: string) => void;
};

type SavedDoc = { id: string; doc: PhotoDoc };

const withFiles = (doc: PhotoDoc, fileOf: (key: string) => string): PhotoDoc => ({
  ...doc,
  selection: null,
  lastSelection: null,
  layers: doc.layers.map((layer) => (layer.kind !== 'raster' ? layer : {
    ...layer, pixelKey: fileOf(layer.pixelKey), ...(layer.mask ? { mask: { ...layer.mask, pixelKey: fileOf(layer.mask.pixelKey) } } : {}),
  })),
});

const pixelKeysOf = (doc: PhotoDoc): string[] => doc.layers.flatMap((layer) => (layer.kind !== 'raster' ? [] : [layer.pixelKey, ...(layer.mask ? [layer.mask.pixelKey] : [])]));

export const createPhotoDocs = (deps: PhotoDocsDeps) => {
  const { store } = deps;
  let folder: string | null = null;
  /** False while the saved documents are being read, or when they could not be read: then nothing is written over them. */
  let ready = false;
  let onDisk = '';
  /** Pixel key → the file that holds those pixels in the current folder. */
  const files = new Map<string, string>();
  let chain: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const queue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = chain.then(task, task);
    chain = next.catch(() => undefined);
    return next;
  };

  const save = async () => {
    const target = folder;
    if (!target || !ready) return;
    const sessions: PhotoSession[] = store.getSnapshot().sessions;
    if (!sessions.length && !onDisk) return;
    const documents: SavedDoc[] = [];
    for (const session of sessions) {
      const doc = currentState(session.history);
      for (const key of pixelKeysOf(doc)) {
        const canvas = store.pixels.get(key);
        if (files.has(key) || !canvas) continue;
        const { base64, hash } = await deps.encode(canvas);
        const file = `photo/layers/${hash}.png`;
        await deps.write(target, file, base64, 'base64');
        files.set(key, file);
      }
      documents.push({ id: session.id, doc: withFiles(doc, (key) => files.get(key) ?? '') });
    }
    const text = JSON.stringify({ version: 1, documents });
    if (text === onDisk) return;
    await deps.write(target, PHOTO_DOCS_FILE, text, 'utf8');
    onDisk = text;
  };

  const flush = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    return queue(save).catch((error) => deps.onProblem(`The Photo documents could not be saved: ${error instanceof Error ? error.message : String(error)}`));
  };

  store.subscribe(() => {
    if (!folder) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void flush(); }, SAVE_DELAY_MS);
  });

  const load = async (target: string) => {
    const bytes = await deps.read(target, PHOTO_DOCS_FILE);
    if (bytes) {
      const text = new TextDecoder().decode(bytes);
      const saved = (JSON.parse(text) as { documents: SavedDoc[] }).documents;
      const open = new Set(store.getSnapshot().sessions.map((session) => session.id));
      const added: PhotoSession[] = [];
      for (const entry of saved) {
        if (open.has(entry.id)) continue;
        const keys = new Map<string, string>();
        for (const file of pixelKeysOf(entry.doc)) {
          if (keys.has(file)) continue;
          const png = await deps.read(target, file);
          if (!png) throw new Error(`a layer picture is missing (${file})`);
          const key = store.pixels.put(await deps.decode(png));
          keys.set(file, key);
          files.set(key, file);
          store.pinned.add(key);
        }
        const doc = withFiles(entry.doc, (file) => keys.get(file)!);
        added.push({ id: entry.id, history: createHistory(doc, 'Open') });
      }
      if (folder !== target) return;
      store.restore(added);
      for (const session of added) for (const key of pixelKeysOf(currentState(session.history))) store.pinned.delete(key);
      onDisk = text;
    }
    ready = true;
  };

  /** The project folder the documents belong to now. A save-as keeps the open documents and writes them there too. */
  const useFolder = (next: string | null) => queue(async () => {
    if (next === folder) return;
    folder = next;
    ready = false;
    onDisk = '';
    files.clear();
    if (!next) return;
    try {
      await load(next);
    } catch (error) {
      deps.onProblem(`The Photo documents of this project could not be opened, and they are left as they are on disk: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
  }).then(() => { if (folder === next && ready) return flush(); return undefined; });

  /** Closes every document: the project is being left. Call `flush` first to keep the last change. */
  const drop = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    folder = null;
    ready = false;
    onDisk = '';
    files.clear();
    store.reset();
  };

  return { useFolder, flush, drop };
};

const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

const browserDeps = (): PhotoDocsDeps => ({
  store: photoEditor,
  read: async (folderPath, relativePath) => {
    const data = await (window.electron?.project as any)?.readProjectFile?.({ folderPath, relativePath });
    return data ? new Uint8Array(data) : null;
  },
  write: async (folderPath, relativePath, data, encoding) => (window.electron?.project as any)?.writeProjectFile?.({ folderPath, relativePath, data, encoding }),
  encode: async (canvas) => {
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('A layer could not be turned into a picture.'))), 'image/png'));
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(binary), hash: hex(await crypto.subtle.digest('SHA-256', buffer)).slice(0, 24) };
  },
  decode: async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas;
  },
  onProblem: (message) => { void import('../../services/appDialogs.ts').then(({ notify }) => notify(message, { tone: 'warning' })); },
});

export const photoDocs = createPhotoDocs(browserDeps());
