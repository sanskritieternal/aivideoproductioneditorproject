import test from 'node:test';
import { writeLateResults } from './lateResultsWrite.ts';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadProjectFromFolder, saveProjectToFolder, toFileUrl } from './projectService.ts';

// Saving must never overwrite a file that holds other work, never stop because one file is gone,
// and never bring back media the user removed (audit F-0014, F-0091 to F-0094). The files here are
// real, written by the same writer the desktop app uses.

const { writeProjectAssetIfChanged } = createRequire(import.meta.url)('../../electron/project-asset-writer.js');

const diskPath = (url: string) => decodeURIComponent(new URL(url).pathname).replace(/^\/([A-Za-z]:)/, '$1');

const withDisk = async (run: (folder: string, project: () => any) => Promise<void>) => {
  const folder = (await fs.mkdtemp(path.join(os.tmpdir(), 'save-safety-'))).replace(/\\/g, '/');
  let projectFile: any = null;
  const exists = (relativePath: string) => fs.stat(path.join(folder, relativePath)).then(() => true, () => false);
  const api = {
    saveProject: async ({ project, assets, expect }: any) => {
      for (const asset of assets) await writeProjectAssetIfChanged(path.join(folder, asset.relativePath), asset.data, asset.encoding || 'utf8');
      projectFile = JSON.parse(JSON.stringify(project));
      const missing: string[] = [];
      for (const relativePath of expect || []) if (!(await exists(relativePath))) missing.push(relativePath);
      return { ok: true, missing };
    },
    loadProject: async () => ({ project: JSON.parse(JSON.stringify(projectFile)) }),
    readFile: async ({ filePath }: { filePath: string }) => new Uint8Array(await fs.readFile(filePath)),
  };
  const windowBefore = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const fetchBefore = globalThis.fetch;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: api } } });
  // Node's fetch cannot read file: addresses; the app's can.
  globalThis.fetch = (async (input: string) => {
    if (input.startsWith('file:')) return new Response(new Uint8Array(await fs.readFile(diskPath(input))));
    return fetchBefore(input);
  }) as typeof fetch;
  try {
    await run(folder, () => projectFile);
  } finally {
    globalThis.fetch = fetchBefore;
    if (windowBefore) Object.defineProperty(globalThis, 'window', windowBefore);
    else delete (globalThis as { window?: unknown }).window;
    await fs.rm(folder, { recursive: true, force: true });
  }
};

const data = (mime: string, text: string) => `data:${mime};base64,${Buffer.from(text).toString('base64')}`;
const png = (text: string) => data('image/png', text);
const snapshot = (parts: Record<string, unknown> = {}) => ({
  storyBible: { title: 'Safety', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
  references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
  ...parts,
}) as any;
const shot = (number: number, extra: Record<string, unknown> = {}) => ({ shot: number, shotId: `id${number}`, prompt: 'p', description: 'd', characters: [], environment: null, ...extra });
const textOf = async (url: string | null | undefined) => (url ? (await fs.readFile(diskPath(url))).toString() : '');
const reload = async (folder: string) => await loadProjectFromFolder(folder) as any;

test('renumbering shots then saving twice keeps every picture, clip, frame and voice (F-0014)', async () => {
  await withDisk(async (folder) => {
    const media = (name: string) => ({
      imageUrl: png(`picture ${name}`), videoUrl: data('video/mp4', `clip ${name}`),
      sketchUrl: png(`sketch ${name}`), startFrameUrl: png(`start ${name}`), voiceoverUrl: data('audio/mpeg', `voice ${name}`),
    });
    await saveProjectToFolder(folder, snapshot({ projectHub: { shotPrompts: [shot(1, media('A')), shot(2, media('B'))] } }));
    // As after a reopen: the addresses are files. A new shot goes in front and the rest are renumbered.
    const [a, b] = (await reload(folder)).projectHub.shotPrompts;
    const next = snapshot({ projectHub: { shotPrompts: [shot(1, { shotId: 'new' }), { ...a, shot: 2 }, { ...b, shot: 3 }] } });
    await saveProjectToFolder(folder, next);
    await saveProjectToFolder(folder, next);
    const after = (await reload(folder)).projectHub.shotPrompts;
    for (const [index, name] of [[1, 'A'], [2, 'B']] as const) {
      assert.equal(await textOf(after[index].imageUrl), `picture ${name}`);
      assert.equal(await textOf(after[index].videoUrl), `clip ${name}`);
      assert.equal(await textOf(after[index].sketchUrl), `sketch ${name}`);
      assert.equal(await textOf(after[index].startFrameUrl), `start ${name}`);
      assert.equal(await textOf(after[index].voiceoverUrl), `voice ${name}`);
    }
  });
});

test('removing a photo from a numbered list then saving twice keeps the others (F-0092)', async () => {
  await withDisk(async (folder) => {
    const character = (urls: string[]) => snapshot({ references: [{ id: 'c1', name: 'Meena', type: 'character', outfits: [{ id: 'o1', name: 'Sari', clothingReferenceUrls: urls }] }] });
    await saveProjectToFolder(folder, character([png('one'), png('two'), png('three')]));
    const [, second, third] = (await reload(folder)).references[0].outfits[0].clothingReferenceUrls;
    await saveProjectToFolder(folder, character([second, third]));
    await saveProjectToFolder(folder, character([second, third]));
    const kept = (await reload(folder)).references[0].outfits[0].clothingReferenceUrls;
    assert.deepEqual(await Promise.all(kept.map(textOf)), ['two', 'three']);
  });
});

test('media removed from a shot stays removed after a reopen (F-0093)', async () => {
  await withDisk(async (folder) => {
    await saveProjectToFolder(folder, snapshot({ projectHub: { shotPrompts: [shot(1, {
      imageUrl: png('picture'), videoUrl: data('video/mp4', 'clip'), voiceoverUrl: data('audio/mpeg', 'voice'), sketchUrl: png('sketch'), motionReferenceUrl: data('video/mp4', 'motion'),
    })] } }));
    const [loaded] = (await reload(folder)).projectHub.shotPrompts;
    await saveProjectToFolder(folder, snapshot({ projectHub: { shotPrompts: [{
      ...loaded, imageUrl: undefined, imageVersions: undefined, videoUrl: undefined, videoVersions: undefined,
      voiceoverUrl: undefined, sketchUrl: undefined, motionReferenceUrl: undefined,
    }] } }));
    const [after] = (await reload(folder)).projectHub.shotPrompts;
    for (const key of ['imageUrl', 'imageVersions', 'videoUrl', 'videoVersions', 'voiceoverUrl', 'sketchUrl', 'motionReferenceUrl']) assert.equal(after[key], undefined, key);
  });
});

test('a missing file is reported and keeps its path; the save still finishes (F-0091)', async () => {
  await withDisk(async (folder, project) => {
    const clip = { id: 'm1', name: 'Holiday', type: 'video', url: data('video/mp4', 'holiday') };
    await saveProjectToFolder(folder, snapshot({ mediaItems: [clip], projectHub: { shotPrompts: [shot(1, { imageUrl: png('picture'), sketchUrl: png('sketch') })] } }));
    const loaded = await reload(folder);
    const savedPath = project().mediaItems[0].path;
    await fs.rm(path.join(folder, savedPath));
    await fs.rm(diskPath(loaded.projectHub.shotPrompts[0].sketchUrl));
    // Renumbered, so the sketch has to be read again - and cannot be.
    const result = await saveProjectToFolder(folder, snapshot({
      mediaItems: loaded.mediaItems, projectHub: { shotPrompts: [{ ...loaded.projectHub.shotPrompts[0], shot: 2 }] },
    }));
    assert.equal(project().mediaItems[0].path, savedPath);
    assert.ok(project().projectHub.shotPrompts[0].sketchPath, 'the sketch keeps its old path');
    assert.equal(project().projectHub.shotPrompts[0].shot, 2, 'the rest of the change was written');
    assert.equal(result.missing.length, 2, result.missing.join(', '));
    assert.ok(result.missing.some((entry) => entry.includes('Holiday')));
  });
});

test('one unreadable web or temporary address does not stop the save', async () => {
  await withDisk(async (folder, project) => {
    const result = await saveProjectToFolder(folder, snapshot({
      mediaItems: [
        { id: 'w', name: 'Gone', type: 'image', url: 'blob:null/gone' },
        { id: 'k', name: 'Kept', type: 'image', url: png('kept') },
      ],
    }));
    assert.equal(project().mediaItems.length, 2);
    assert.ok(project().mediaItems[1].path);
    assert.equal(result.missing.length, 1);
    const after = await reload(folder);
    assert.equal(after.mediaItems[0].url, '', 'no made-up folder address for an item without a file');
    assert.equal((await saveProjectToFolder(folder, snapshot({ mediaItems: after.mediaItems }))).missing.length, 1);
  });
});

test('a recording is stored once, so it can still be matched to its shot after a reopen (F-0094)', async () => {
  await withDisk(async (folder) => {
    const voice = data('audio/mpeg', 'narration');
    await saveProjectToFolder(folder, snapshot({
      mediaItems: [{ id: 'n1', name: 'Shot 1 narrator', type: 'audio', url: voice }],
      projectHub: { shotPrompts: [shot(1, { voiceoverUrl: voice })] },
    }));
    const loaded = await reload(folder);
    assert.equal(loaded.projectHub.shotPrompts[0].voiceoverUrl, loaded.mediaItems[0].url);
  });
});

test('a file saved under the old numbered name is left alone while nothing changes', async () => {
  await withDisk(async (folder, project) => {
    const legacy = 'media/images/storyboards/shot_01_image_v1.png';
    await fs.mkdir(path.join(folder, 'media/images/storyboards'), { recursive: true });
    await fs.writeFile(path.join(folder, legacy), 'old picture');
    const url = toFileUrl(folder, legacy);
    await saveProjectToFolder(folder, snapshot({ projectHub: { shotPrompts: [shot(1, { imageUrl: url, imageVersions: [url] })] } }));
    assert.deepEqual(project().projectHub.shotPrompts[0].imageVersionPaths, [legacy]);
  });
});

test('a result that arrives after its project was closed is saved into that project (F-0011)', async () => {
  await withDisk(async (folder) => {
    await saveProjectToFolder(folder, snapshot({ projectHub: { shotPrompts: [shot(1, { imageUrl: png('first') }), shot(2)] } }), 'Film A');
    await writeLateResults(folder, [{ field: 'shotPrompts', value: (previous: any[]) => previous.map((item) => (item.shot === 2 ? { ...item, videoUrl: data('video/mp4', 'late clip') } : item)) }], (shots) => shots);
    const after = await reload(folder);
    assert.equal(await textOf(after.projectHub.shotPrompts[1].videoUrl), 'late clip');
    assert.equal(await textOf(after.projectHub.shotPrompts[0].imageUrl), 'first');
    assert.equal(after.name, 'Film A');
  });
});

