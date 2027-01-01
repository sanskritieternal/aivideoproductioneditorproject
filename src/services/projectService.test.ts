import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeDataUrl } from './dataUrl.ts';
import { registerBlobUrl } from '../utils/blobRegistry.ts';
import { loadProjectFromFolder, saveProjectToFolder, toFileUrl } from './projectService.ts';

test('decodeDataUrl decodes base64 media without fetch', () => {
  const result = decodeDataUrl('data:image/jpeg;base64,AQIDBA==');
  assert.equal(result.mime, 'image/jpeg');
  assert.deepEqual([...new Uint8Array(result.buffer)], [1, 2, 3, 4]);
});

test('decodeDataUrl decodes percent-encoded media without fetch', () => {
  const result = decodeDataUrl('data:text/plain;charset=utf-8,hello%20world');
  assert.equal(result.mime, 'text/plain');
  assert.equal(new TextDecoder().decode(result.buffer), 'hello world');
});

test('saveProjectToFolder never writes a shot\'s raw imageVersions (only the converted paths) to project.json', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let savedProject: any = null;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          saveProject: async ({ project }: { project: any }) => { savedProject = project; return { ok: true }; },
        },
      },
    },
  });
  try {
    await saveProjectToFolder('/tmp/project', {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [],
      avatars: [],
      mediaItems: [],
      timelineClips: [],
      timelineTracks: [],
      waveformCache: {},
      projectHub: {
        shotPrompts: [{
          shot: 1,
          prompt: 'p',
          description: 'd',
          characters: [],
          environment: null,
          // A still-in-memory generated frame, not yet persisted to a file path - this is
          // exactly the shape a shot has mid-batch, before the next full save converts it.
          imageVersions: ['data:image/jpeg;base64,' + 'A'.repeat(1_200_000)],
        } as any],
      },
    } as any, 'Test project');
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
  const shot = savedProject.projectHub.shotPrompts[0];
  assert.equal('imageVersions' in shot, false, 'the raw data: URL array must not be written to disk');
  assert.ok(Array.isArray(shot.imageVersionPaths) && shot.imageVersionPaths.length === 1);
  assert.equal(shot.imagePath, shot.imageVersionPaths[0]);
});

test('saveProjectToFolder recognizes an already-saved .jpg shot image as unchanged instead of rewriting it as .png', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const folderPath = '/tmp/project';
  const existingRelativePath = 'media/images/storyboards/shot_01_image_v1.jpg';
  const existingUrl = toFileUrl(folderPath, existingRelativePath);
  let savedProject: any = null;
  let readFileCalled = false;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          saveProject: async ({ project }: { project: any }) => { savedProject = project; return { ok: true }; },
          // An unchanged asset must be recognized by its path/extension alone - if the save
          // code falls back to re-reading it, that's exactly the regression this guards.
          readFile: async () => { readFileCalled = true; throw new Error('should not re-read an unchanged asset'); },
        },
      },
    },
  });
  try {
    await saveProjectToFolder(folderPath, {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [],
      avatars: [],
      mediaItems: [],
      timelineClips: [],
      timelineTracks: [],
      waveformCache: {},
      projectHub: {
        shotPrompts: [{
          shot: 1,
          prompt: 'p',
          description: 'd',
          characters: [],
          environment: null,
          // Already saved from a previous run - exactly the shape a real project has on
          // every save after the first.
          imageVersions: [existingUrl],
        } as any],
      },
    } as any, 'Test project');
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
  assert.equal(readFileCalled, false, 'an unchanged .jpg must not be re-read/rewritten');
  const shot = savedProject.projectHub.shotPrompts[0];
  assert.deepEqual(shot.imageVersionPaths, [existingRelativePath]);
  assert.equal(shot.imagePath, existingRelativePath);
});

test('saveProjectToFolder keeps a context reference\'s real extension instead of defaulting to .png', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalFetch = globalThis.fetch;
  const folderPath = '/tmp/project';
  const sourceUrl = toFileUrl(folderPath, 'media/images/references/dadi_image_v1.jpg');
  let savedProject: any = null;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          saveProject: async ({ project }: { project: any }) => { savedProject = project; return { ok: true }; },
          readFile: async () => new Uint8Array([1, 2, 3]),
        },
      },
    },
  });
  // In the real app, fetch() on a file:// URL for an already-recovered renderer throws and
  // falls back to the main-process readFile above - reproduce that here rather than relying
  // on Node's own fetch() behavior for file: URLs, which is not what production hits.
  (globalThis as any).fetch = async () => { throw new Error('simulated fetch failure'); };
  try {
    await saveProjectToFolder(folderPath, {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [],
      avatars: [],
      mediaItems: [],
      timelineClips: [],
      timelineTracks: [],
      waveformCache: {},
      projectHub: {
        shotPrompts: [{
          shot: 1,
          prompt: 'p',
          description: 'd',
          characters: [],
          environment: null,
          contextReferences: [{ id: 'ctx-1', name: 'dadi', tag: 'wardrobe', purpose: 'Match character identity/wardrobe.', imageUrl: sourceUrl }],
        } as any],
      },
    } as any, 'Test project');
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
    globalThis.fetch = originalFetch;
  }
  const ctx = savedProject.projectHub.shotPrompts[0].contextReferences[0];
  assert.match(ctx.imagePath, /\.jpg$/, `expected a .jpg path, got ${ctx.imagePath}`);
});

test('a character’s locked voice is saved with the project and read back checked', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const profile = {
    engine: 'elevenlabs', voice: 'el_voice_123', rate: 0, pitch: 0, volume: 0, lockedAt: '2026-11-21T10:00:00.000Z',
    clone: { provider: 'elevenlabs', voiceId: 'el_voice_123', sampleCount: 2, sampleSeconds: 24, requiresVerification: false, libraryMatch: false },
    consent: { basis: 'agreed', person: 'Asha Patel', at: '2026-11-21T10:00:00.000Z' },
  };
  let savedProject: any = null;
  const api = {
    saveProject: async ({ project }: { project: any }) => { savedProject = project; return { ok: true }; },
    loadProject: async () => ({ project: savedProject }),
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: api } } });
  try {
    await saveProjectToFolder('/tmp/project', {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [
        { id: 'c1', type: 'character', name: 'Asha', description: '', prompt: '', imageUrl: null, isGenerating: false, voiceProfile: profile },
        { id: 'c2', type: 'character', name: 'Ravi', description: '', prompt: '', imageUrl: null, isGenerating: false },
      ] as any,
      avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
    } as any, 'Test project');
    // Saved as it is: the voice, who agreed and where a cloned voice came from travel with the character.
    assert.deepEqual(savedProject.references[0].voiceProfile, profile);
    assert.equal('voiceProfile' in savedProject.references[1], false);
    const loaded = await loadProjectFromFolder('/tmp/project');
    assert.deepEqual(loaded.references[0].voiceProfile, profile);
    assert.equal(loaded.references[1].voiceProfile, undefined);

    // A damaged or hand-edited file cannot break the Voice page: bad profiles are dropped, odd numbers clamped.
    savedProject.references[0].voiceProfile = { engine: 'nonsense', voice: 7 };
    savedProject.references[1].voiceProfile = { engine: 'edge', voice: 'en-US-AriaNeural', rate: 9000, pitch: 'x' };
    const damaged = await loadProjectFromFolder('/tmp/project');
    assert.equal(damaged.references[0].voiceProfile, undefined);
    assert.equal(damaged.references[1].voiceProfile?.rate, 100);
    assert.equal(damaged.references[1].voiceProfile?.pitch, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('a character sheet\'s Look tab pictures are saved as files, not inline in project.json, and read back', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const big = (letter: string) => `data:image/jpeg;base64,${letter.repeat(1_200_000)}`;
  let savedProject: any = null;
  let savedAssets: Array<{ relativePath: string }> = [];
  const api = {
    saveProject: async ({ project, assets }: { project: any; assets: Array<{ relativePath: string }> }) => { savedProject = project; savedAssets = assets; return { ok: true }; },
    loadProject: async () => ({ project: savedProject }),
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: api } } });
  try {
    await saveProjectToFolder('/tmp/project', {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [{
        id: 'c1', type: 'character', name: 'Mira', description: '', prompt: '', imageUrl: null, isGenerating: false,
        turnaroundUrls: { front: big('A'), back: big('B'), frontLeft: big('F'), sideRight: big('G') },
        expressionSet: [{ id: 'e1', label: 'Happy', url: big('C') }, { id: 'e2', label: 'Sad', url: '' }],
        materialSwatches: [{ id: 's1', label: 'leather', url: big('D') }],
        scaleReferenceUrl: big('E'),
      }] as any,
      avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
    } as any, 'Test project');

    const record = savedProject.references[0];
    assert.match(record.turnaroundUrls.front, /^media\/images\/references\/sheet\/.+\/turnaround_front_[0-9a-f]{10}\.jpg$/);
    assert.match(record.turnaroundUrls.back, /turnaround_back_[0-9a-f]{10}\.jpg$/);
    assert.match(record.turnaroundUrls.frontLeft, /turnaround_frontleft_[0-9a-f]{10}\.jpg$/, 'the 3/4 view is saved as its own file');
    assert.match(record.turnaroundUrls.sideRight, /turnaround_sideright_[0-9a-f]{10}\.jpg$/, 'the right side is saved as its own file');
    assert.equal('side' in record.turnaroundUrls, false);
    assert.match(record.expressionSet[0].url, /expression_e1_[0-9a-f]{10}\.jpg$/);
    assert.equal(record.expressionSet[0].label, 'Happy');
    assert.equal(record.expressionSet[1].url, '', 'an expression with no picture stays empty');
    assert.match(record.materialSwatches[0].url, /swatch_s1_[0-9a-f]{10}\.jpg$/);
    assert.match(record.scaleReferenceUrl, /scale_reference_[0-9a-f]{10}\.jpg$/);
    assert.ok(JSON.stringify(savedProject).length < 20_000, 'no picture is left inline in project.json');
    for (const path of [record.turnaroundUrls.front, record.turnaroundUrls.back, record.expressionSet[0].url, record.materialSwatches[0].url, record.scaleReferenceUrl]) {
      assert.ok(savedAssets.some((asset) => asset.relativePath === path), `${path} is written as a file`);
    }

    // Read back: the paths become file urls, and an older project that still holds an inline picture keeps it.
    savedProject.references[0].turnaroundUrls.side = 'data:image/png;base64,AQID';
    const loaded = await loadProjectFromFolder('/tmp/project');
    const back = loaded.references[0];
    assert.match(String(back.turnaroundUrls?.front), /^file:/);
    assert.match(String(back.turnaroundUrls?.frontLeft), /^file:/);
    assert.match(String(back.turnaroundUrls?.sideRight), /^file:/);
    assert.equal('frontRight' in (back.turnaroundUrls || {}), false, 'a view that was never made stays absent');
    assert.equal(back.turnaroundUrls?.side, 'data:image/png;base64,AQID');
    assert.match(String(back.expressionSet?.[0].url), /^file:.*expression_e1_[0-9a-f]{10}\.jpg$/);
    assert.equal(back.expressionSet?.[1].url, '');
    assert.match(String(back.materialSwatches?.[0].url), /^file:/);
    assert.match(String(back.scaleReferenceUrl), /^file:/);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
});

const withProjectApi = async (run: (api: { saved: any[] }) => Promise<void>) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const saved: any[] = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { electron: { project: { saveProject: async (call: any) => { saved.push(call); return { ok: true }; }, readFile: async () => new Uint8Array([1, 2, 3]) } } },
  });
  try { await run({ saved }); } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
};

const picture = (bytes: number[]) => `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`;
const snapshotWith = (shots: Array<{ shot: number; urls: string[] }>) => ({
  storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
  references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
  projectHub: {
    shotPrompts: shots.map(({ shot, urls }) => ({
      shot, prompt: 'p', description: 'd', characters: [], environment: null,
      contextReferences: urls.map((imageUrl, i) => ({ id: `ctx-${shot}-${i}`, name: `ref${i}`, tag: 'other', purpose: 'x', imageUrl })),
    }) as any),
  },
}) as any;

test('shots that used the same reference picture share one saved copy of it', async () => {
  const lamp = picture([1, 2, 3, 4]);
  const kitchen = picture([9, 8, 7, 6]);
  await withProjectApi(async ({ saved }) => {
    await saveProjectToFolder('/tmp/shared-context', snapshotWith([
      { shot: 1, urls: [lamp, kitchen] },
      { shot: 2, urls: [lamp, kitchen] },
      { shot: 3, urls: [lamp] },
    ]), 'Test project');
    const call = saved[0];
    const paths = call.project.projectHub.shotPrompts.flatMap((shot: any) => shot.contextReferences.map((ctx: any) => ctx.imagePath));
    assert.equal(paths.length, 5);
    assert.equal(new Set(paths).size, 2, `expected 2 distinct files, got ${[...new Set(paths)].join(', ')}`);
    assert.ok(paths.every((path: string) => /^media\/images\/storyboards\/context_[0-9a-f]{16}\.jpg$/.test(path)), paths.join(', '));
    const written = call.assets.map((asset: any) => asset.relativePath).filter((path: string) => path.includes('/context_'));
    assert.equal(written.length, 2, 'each distinct picture is sent once, not once per shot');
  });
});

test('a changed reference picture gets its own file, so older shots keep the picture they were made with', async () => {
  await withProjectApi(async ({ saved }) => {
    await saveProjectToFolder('/tmp/changed-context', snapshotWith([
      { shot: 1, urls: [picture([1, 1, 1])] },
      { shot: 2, urls: [picture([2, 2, 2])] },
    ]), 'Test project');
    const [first, second] = saved[0].project.projectHub.shotPrompts.map((shot: any) => shot.contextReferences[0].imagePath);
    assert.notEqual(first, second);
  });
});

test('a context picture the project already holds keeps its path and is not copied again', async () => {
  const folder = '/tmp/legacy-context';
  const legacy = 'media/images/storyboards/shot_04_context_2_the_hearth_keeper.jpg';
  const shared = 'media/images/storyboards/context_0123456789abcdef.jpg';
  await withProjectApi(async ({ saved }) => {
    await saveProjectToFolder(folder, snapshotWith([{ shot: 4, urls: [toFileUrl(folder, legacy), toFileUrl(folder, shared)] }]), 'Test project');
    const paths = saved[0].project.projectHub.shotPrompts[0].contextReferences.map((ctx: any) => ctx.imagePath);
    assert.deepEqual(paths, [legacy, shared]);
    assert.equal(saved[0].assets.filter((asset: any) => asset.relativePath.includes('context')).length, 0);
  });
});

const withWindowProject = async <T>(project: Record<string, unknown>, run: (saved: { project: any }) => Promise<T>): Promise<T> => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const saved: { project: any } = { project: null };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          loadProject: async () => ({ project }),
          saveProject: async ({ project: out }: { project: any }) => { saved.project = out; return { ok: true }; },
        },
      },
    },
  });
  try {
    return await run(saved);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
};

const emptySnapshot = () => ({
  storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
  references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
  projectHub: { shotPrompts: [] },
}) as any;

test('a top-level key this build does not know survives load then save unchanged', async () => {
  const laterFeature = { scenes: [{ id: 'a', camera: [1, 2, 3] }], nested: { deep: true } };
  await withWindowProject({ version: 2, name: 'P', storyBible: {}, references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], laterFeature, futureFlag: 'x' }, async (saved) => {
    await loadProjectFromFolder('/tmp/keep-unknown');
    await saveProjectToFolder('/tmp/keep-unknown', emptySnapshot(), 'P');
    assert.equal(JSON.stringify(saved.project.laterFeature), JSON.stringify(laterFeature));
    assert.equal(saved.project.futureFlag, 'x');
    assert.equal(saved.project.version, 2);
  });
});

test('a project file with a higher version than this build reads is reported as newer', async () => {
  await withWindowProject({ version: 99, name: 'P', storyBible: {}, references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [] }, async () => {
    const loaded = await loadProjectFromFolder('/tmp/newer');
    assert.equal(loaded.schemaStatus?.state, 'newer');
    assert.equal((loaded.schemaStatus as { fileVersion: number }).fileVersion, 99);
  });
});

test('a version 2 file loads as ok and unchanged', async () => {
  await withWindowProject({ version: 2, name: 'P', storyBible: {}, references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [] }, async () => {
    const loaded = await loadProjectFromFolder('/tmp/v2');
    assert.equal(loaded.schemaStatus?.state, 'ok');
    assert.equal(loaded.name, 'P');
  });
});

test('Save As carries the keys this build does not know to the new folder, and the new folder keeps them on its next save (L-11)', async () => {
  const { rememberPassthrough, recalledPassthrough, forgetPassthroughForTests } = await import('./projectSchema.ts');
  forgetPassthroughForTests();
  rememberPassthrough('/tmp/source-project', { futureThing: { from: 'a newer editor' } });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const saved: any[] = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: { saveProject: async ({ project }: { project: any }) => { saved.push(project); return { ok: true }; } } } } });
  const snapshot = { storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' }, references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {} } as any;
  try {
    await saveProjectToFolder('/tmp/copy-project', snapshot, 'Copy', '/tmp/source-project');
    assert.deepEqual(saved[0].futureThing, { from: 'a newer editor' }, 'the copy has the unknown key');
    assert.deepEqual(recalledPassthrough('/tmp/copy-project'), { futureThing: { from: 'a newer editor' } });
    // the next plain save of the copy needs no source any more
    await saveProjectToFolder('/tmp/copy-project', snapshot, 'Copy');
    assert.deepEqual(saved[1].futureThing, { from: 'a newer editor' });
    // a plain save to some other folder never picks them up
    await saveProjectToFolder('/tmp/unrelated-project', snapshot, 'Other');
    assert.equal('futureThing' in saved[2], false);
  } finally {
    forgetPassthroughForTests();
    if (original) Object.defineProperty(globalThis, 'window', original); else delete (globalThis as { window?: unknown }).window;
  }
});

test('a proxy-backed video saves the original and the preview apart, and loads them back (APP-391)', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const folderPath = '/tmp/project-proxy';
  let saved: any = null;
  let assets: any[] = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          saveProject: async (payload: any) => { saved = payload.project; assets = payload.assets; return { ok: true }; },
          loadProject: async () => ({ project: JSON.parse(JSON.stringify(saved)) }),
        },
      },
    },
  });
  const snapshot = (mediaItems: any[]) => ({
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
    references: [], avatars: [], timelineClips: [], timelineTracks: [], waveformCache: {}, mediaItems,
  }) as any;
  try {
    await saveProjectToFolder(folderPath, snapshot([{ id: 'v1', name: 'take.mov', type: 'video', source: 'upload', proxyPreview: true, url: 'file:///tmp/cache/take-abc.mp4', sourceUrl: 'file:///tmp/footage/take.mov' }]), 'Proxy');
    const record = saved.mediaItems[0];
    assert.match(record.path, /^media\/videos\/.*\.mov$/);
    assert.match(record.previewPath, /^media\/proxies\/.*\.mp4$/);
    assert.equal(record.proxyPreview, true);
    assert.equal('sourceUrl' in record, false);
    assert.deepEqual(assets.filter((a) => a.copyFrom).map((a) => [a.relativePath, a.copyFrom, a.data]), [
      [record.path, '/tmp/footage/take.mov', undefined],
      [record.previewPath, '/tmp/cache/take-abc.mp4', undefined],
    ]);
    const loaded = await loadProjectFromFolder(folderPath);
    const item = (loaded as any).snapshot?.mediaItems?.[0] ?? (loaded as any).mediaItems?.[0] ?? (loaded as any).project.mediaItems[0];
    assert.equal(item.url, toFileUrl(folderPath, record.previewPath));
    assert.equal(item.sourceUrl, toFileUrl(folderPath, record.path));
    // Saving the opened project again copies nothing: both files are already where they belong.
    await saveProjectToFolder(folderPath, snapshot([item]), 'Proxy');
    assert.equal(assets.filter((a) => a.relativePath.startsWith('media/')).length, 0);
    assert.equal(saved.mediaItems[0].path, record.path);
    assert.equal(saved.mediaItems[0].previewPath, record.previewPath);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('earlier takes filmed in this session are saved, once; a take that can no longer be read is left out (APP-594)', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const saves: any[] = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { electron: { project: { saveProject: async (payload: any) => { saves.push(payload); return { ok: true }; } } } },
  });
  const first = registerBlobUrl(new Blob([new Uint8Array([1, 1, 1])], { type: 'video/mp4' }));
  const second = registerBlobUrl(new Blob([new Uint8Array([2, 2])], { type: 'video/mp4' }));
  const snapshot = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [], waveformCache: {},
    projectHub: { shotPrompts: [{ shot: 1, prompt: 'p', description: 'd', characters: [], environment: null, videoUrl: second, videoVersions: ['blob:null/gone', first, second], selectedVideoIndex: 2 }] },
  } as any;
  try {
    await saveProjectToFolder('/tmp/takes', snapshot, 'Takes');
    await saveProjectToFolder('/tmp/takes', snapshot, 'Takes');
  } finally {
    URL.revokeObjectURL(first);
    URL.revokeObjectURL(second);
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
  const shot = saves[0].project.projectHub.shotPrompts[0];
  assert.match(shot.videoVersionPaths.join(' '), /^media\/videos\/storyboards\/shot_01_video_v1_[0-9a-f]{10}\.mp4 media\/videos\/storyboards\/shot_01_video_v2_[0-9a-f]{10}\.mp4$/);
  assert.equal(shot.videoPath, shot.videoVersionPaths[1]);
  assert.equal(shot.selectedVideoIndex, 1);
  const written = (save: any) => (save.assets || []).filter((asset: any) => asset.relativePath.includes('videos')).map((asset: any) => asset.data.byteLength);
  assert.deepEqual(written(saves[0]), [3, 2]);
  assert.deepEqual(written(saves[1]), []);
});

const extraAssetsWindow = async (loadedProject: Record<string, unknown> | null, run: (saved: { project: any; assets: any[] }) => Promise<void>) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const saved: { project: any; assets: any[] } = { project: null, assets: [] };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { electron: { project: {
      loadProject: async () => ({ project: loadedProject }),
      saveProject: async ({ project, assets }: { project: any; assets: any[] }) => { saved.project = project; saved.assets = assets; return { ok: true }; },
    } } },
  });
  try { await run(saved); } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
};

test('extra asset pictures are saved as files and project.json keeps only paths (APP-929)', async () => {
  const big = 'data:image/png;base64,' + 'A'.repeat(1_200_000);
  const other = 'data:image/jpeg;base64,' + 'B'.repeat(1_200_000);
  const snapshot = emptySnapshot();
  snapshot.storyBible.extraAssets = { assets: [{ id: 'a1', category: 'poster', name: 'Poster', createdAt: 'x', imageUrl: other, imageVersions: [big, other] }] };
  const warn = console.warn; const warnings: string[] = [];
  console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')); };
  try {
    await extraAssetsWindow(null, async (saved) => {
      const result = await saveProjectToFolder('/tmp/extra-assets', snapshot, 'P');
      const asset = saved.project.storyBible.extraAssets.assets[0];
      assert.equal(asset.imageVersions.length, 2);
      assert.ok(asset.imageVersions.every((p: string) => p.startsWith('media/images/extra_assets/')));
      assert.equal(asset.imageUrl, asset.imageVersions[1], 'the selected picture shares its version file');
      assert.ok(!JSON.stringify(saved.project).includes('data:image'));
      const written = saved.assets.map((a) => a.relativePath).filter((p: string) => p.startsWith('media/images/extra_assets/'));
      assert.deepEqual([...written].sort(), [...asset.imageVersions].sort());
      assert.equal(result.inlineData, null);
      assert.equal(warnings.some((w) => w.includes('stored inside project.json')), false);
      // Load: the paths come back as usable file urls.
      const projectOnDisk = JSON.parse(JSON.stringify(saved.project));
      await extraAssetsWindow(projectOnDisk, async () => {
        const loaded = await loadProjectFromFolder('/tmp/extra-assets');
        const back = (loaded.storyBible as any).extraAssets.assets[0];
        assert.equal(back.imageUrl, toFileUrl('/tmp/extra-assets', asset.imageUrl));
        assert.deepEqual(back.imageVersions, asset.imageVersions.map((p: string) => toFileUrl('/tmp/extra-assets', p)));
      });
    });
  } finally { console.warn = warn; }
});

test('an old project with extra asset pictures inline still opens, and moves to files on the next save (APP-929)', async () => {
  const inline = 'data:image/png;base64,' + 'C'.repeat(1_200_000);
  const old = { version: 2, name: 'Old', storyBible: { extraAssets: { assets: [{ id: 'o1', category: 'thumbnail', name: 'Thumb', createdAt: 'x', imageUrl: inline, imageVersions: [inline] }] } }, references: [], avatars: [], mediaItems: [], timelineClips: [], timelineTracks: [] };
  await extraAssetsWindow(old, async (saved) => {
    const loaded = await loadProjectFromFolder('/tmp/old-extra');
    const asset = (loaded.storyBible as any).extraAssets.assets[0];
    assert.equal(asset.imageUrl, inline);
    assert.deepEqual(asset.imageVersions, [inline]);
    const snapshot = emptySnapshot();
    snapshot.storyBible.extraAssets = (loaded.storyBible as any).extraAssets;
    await saveProjectToFolder('/tmp/old-extra', snapshot, 'Old');
    const next = saved.project.storyBible.extraAssets.assets[0];
    assert.ok(next.imageUrl.startsWith('media/images/extra_assets/'));
    assert.equal(next.imageVersions[0], next.imageUrl);
    assert.equal(saved.assets.filter((a) => a.relativePath === next.imageUrl).length, 1);
  });
});

test('an extra asset picture that is already a saved file is not written again (APP-929)', async () => {
  const folder = '/tmp/extra-unchanged';
  const snapshot = emptySnapshot();
  snapshot.storyBible.extraAssets = { assets: [{ id: 'u1', category: 'poster', name: 'Poster', createdAt: 'x', imageUrl: toFileUrl(folder, 'media/images/extra_assets/poster_u1_main.png') }] };
  await extraAssetsWindow(null, async (saved) => {
    await saveProjectToFolder(folder, snapshot, 'P');
    assert.equal(saved.project.storyBible.extraAssets.assets[0].imageUrl, 'media/images/extra_assets/poster_u1_main.png');
    assert.equal(saved.assets.some((a) => a.relativePath.startsWith('media/images/extra_assets/')), false);
  });
});

test('a video already on disk is copied by the desktop app when a save renames it, never read into the page', async () => {
  let assets: any[] = [];
  let saved: any = null;
  let read = 0;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      electron: {
        project: {
          saveProject: async (payload: any) => { assets = payload.assets; saved = payload.project; return { ok: true }; },
          readFileBase64: async () => { read++; return ''; },
        },
      },
    },
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => { read++; return new Response(new Uint8Array([1])); }) as typeof fetch;
  try {
    await saveProjectToFolder('/tmp/project-big', {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
      references: [], avatars: [], timelineClips: [], timelineTracks: [], waveformCache: {},
      mediaItems: [
        { id: 'library-2', name: 'long take', type: 'video', source: 'upload', url: 'file:///tmp/project-big/media/videos/long_take_library_collect_1.mp4' },
        { id: 'out-1', name: 'drone', type: 'video', source: 'upload', url: 'file:///tmp/footage/drone.mp4' },
      ],
    } as any, 'Big');
    assert.equal(read, 0);
    assert.deepEqual(assets.filter((a) => a.copyFrom).map((a) => [a.relativePath, a.copyFrom]), [
      ['media/videos/drone_out_1.mp4', '/tmp/footage/drone.mp4'],
    ]);
    // The one already inside keeps its file: no second copy.
    assert.deepEqual(saved.mediaItems.map((m: any) => m.path), ['media/videos/long_take_library_collect_1.mp4', 'media/videos/drone_out_1.mp4']);
  } finally {
    globalThis.fetch = realFetch;
    delete (globalThis as any).window;
  }
});
