import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PhotoEditorStore } from './editorStore.ts';
import { createHistory, currentState } from './history.ts';
import { createPhotoDocs, PHOTO_DOCS_FILE } from './photoDocs.ts';
import { createDoc, makeRasterLayer } from './layers.ts';

const disk = new Map<string, string>();
const canvas = (tag: string) => ({ width: 4, height: 4, tag }) as unknown as HTMLCanvasElement;
const problems: string[] = [];
const app = (store: PhotoEditorStore) => createPhotoDocs({
  store,
  read: async (folder, file) => { const data = disk.get(`${folder}/${file}`); return data === undefined ? null : new TextEncoder().encode(data); },
  write: async (folder, file, data) => { disk.set(`${folder}/${file}`, data); },
  encode: async (c) => { const tag = (c as unknown as { tag: string }).tag; return { base64: tag, hash: tag }; },
  decode: async (bytes) => canvas(new TextDecoder().decode(bytes)),
  onProblem: (message) => problems.push(message),
});

test('a two layer document is still there after a restart, and leaving a project does not wipe it', async () => {
  const store = new PhotoEditorStore();
  const docs = app(store);
  await docs.useFolder('A');
  assert.equal(disk.size, 0, 'nothing is written for a project without photo work');
  const a = store.pixels.put(canvas('sky'));
  const b = store.pixels.put(canvas('tree'));
  store.setSessions([{ id: 'one', history: createHistory(createDoc('Poster', 4, 4, [makeRasterLayer('L1', 'Sky', a, 4, 4), makeRasterLayer('L2', 'Tree', b, 4, 4)]), 'Open') }]);
  await docs.flush();
  docs.drop();
  await docs.useFolder('B');
  assert.equal(store.getSnapshot().sessions.length, 0);
  docs.drop();

  const again = new PhotoEditorStore();
  await app(again).useFolder('A');
  const restored = currentState(again.getSnapshot().sessions[0].history);
  assert.equal(restored.name, 'Poster');
  assert.deepEqual(restored.layers.map((l) => (again.pixels.get((l as { pixelKey: string }).pixelKey) as unknown as { tag: string }).tag), ['sky', 'tree']);
  assert.deepEqual(problems, []);
});

test('documents that cannot be read are left as they are on disk', async () => {
  disk.set(`C/${PHOTO_DOCS_FILE}`, JSON.stringify({ version: 1, documents: [{ id: 'x', doc: createDoc('Lost', 4, 4, [makeRasterLayer('L', 'L', 'photo/layers/gone.png', 4, 4)]) }] }));
  const before = disk.get(`C/${PHOTO_DOCS_FILE}`);
  const store = new PhotoEditorStore();
  const docs = app(store);
  await docs.useFolder('C');
  store.setSessions([]);
  await docs.flush();
  assert.equal(disk.get(`C/${PHOTO_DOCS_FILE}`), before);
  assert.match(problems.at(-1)!, /layer picture is missing/);
});

test('the app keeps them on closing, and Ctrl+W closes the document only', () => {
  const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /photoDocs\.useFolder\(/);
  assert.match(app, /await photoDocs\.flush\(\);\s*\n\s*if \(outcome === 'close'\) api\.confirmReadyToClose/);
  const page = readFileSync(new URL('../PhotoWorkspace.tsx', import.meta.url), 'utf8');
  assert.match(page, /lower === 'w'\) \{[^}]*closeSession/);
  assert.match(page, /closeSession = useCallback\(async[\s\S]{0,500}confirmAction/);
  assert.match(readFileSync(new URL('../../../electron/main.js', import.meta.url), 'utf8'), /Menu\.setApplicationMenu\(/);
});
