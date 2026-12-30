import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProjectFromFolder, saveProjectToFolder } from './projectService.ts';
import { resetEmbeddedAssetLedger } from './embeddedAssetLedger.ts';

// A web picture the page can show but the request bridge cannot fetch must not stop the save and is
// kept as a project file (audit F-0001); Moodboard arrows are saved (F-0038).

const withApp = async (run: (saved: { project: any; assets: any[] }, asked: string[]) => Promise<void>) => {
  const saved: { project: any; assets: any[] } = { project: null, assets: [] };
  const asked: string[] = [];
  const windowBefore = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const fetchBefore = globalThis.fetch;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: {
    saveProject: async ({ project, assets }: any) => { saved.project = JSON.parse(JSON.stringify(project)); saved.assets = assets; return { ok: true }; },
    loadProject: async () => ({ project: JSON.parse(JSON.stringify(saved.project)) }),
    readFile: async () => { throw new Error('not used'); },
    downloadPicture: async ({ url }: { url: string }) => { asked.push(url); return { data: new Uint8Array([0xff, 0xd8, 0xff, 1]), mime: 'image/jpeg' }; },
  } } } });
  // As in the app: the request bridge answers 502 for a host it does not know.
  globalThis.fetch = (async () => new Response('', { status: 502 })) as typeof fetch;
  resetEmbeddedAssetLedger();
  try { await run(saved, asked); } finally {
    globalThis.fetch = fetchBefore;
    if (windowBefore) Object.defineProperty(globalThis, 'window', windowBefore);
    else delete (globalThis as { window?: unknown }).window;
  }
};

const snapshot = (storyBible: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '', ...storyBible },
  references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {}, ...extra,
}) as any;

test('a web picture is downloaded into the project once, and the save finishes', async () => {
  await withApp(async (saved, asked) => {
    const url = 'https://i.pinimg.com/x.jpg';
    const work = snapshot({ categorizedMoodboard: { categories: [], items: [{ id: 'w', kind: 'image', url, label: 'Lamp' }] } });
    const first = await saveProjectToFolder('/tmp/web', work);
    assert.deepEqual(first.missing, []);
    const path = saved.project.storyBible.categorizedMoodboard.items[0].url;
    assert.match(path, /^media\/images\/moodboard\/.+\.jpg$/);
    assert.equal(saved.assets.filter((asset) => asset.relativePath === path).length, 1);
    await saveProjectToFolder('/tmp/web', work);
    assert.deepEqual(asked, [url], 'not downloaded a second time');
    assert.equal(saved.project.storyBible.categorizedMoodboard.items[0].url, path);
  });
});

test('arrows between Moodboard items are saved; one whose item is gone is dropped (F-0038)', async () => {
  await withApp(async (saved) => {
    const note = (id: string) => ({ id, kind: 'text', text: id });
    const arrow = (id: string, from: string, to: string) => ({ id, from, to, categoryId: 'c', style: 'arrow' });
    await saveProjectToFolder('/tmp/arrows', snapshot({ categorizedMoodboard: {
      categories: [], items: [note('a'), note('b')], connectors: [arrow('1', 'a', 'b'), arrow('2', 'a', 'gone')],
    } }));
    const loaded = await loadProjectFromFolder('/tmp/arrows') as any;
    assert.deepEqual(loaded.storyBible.categorizedMoodboard.connectors, [arrow('1', 'a', 'b')]);
  });
});
