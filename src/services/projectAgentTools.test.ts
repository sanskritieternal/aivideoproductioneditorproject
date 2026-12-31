import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectAgentExecutor, waitForNewFrame, describeMediaUrl, summarizeReference, dropContextOfReference, mergeWorld, upsertOutfits, upsertReference, upsertShots, withImageVersion, type ProjectAgentState } from './projectAgentTools.ts';

const ids = () => { let n = 0; return () => `ref-${++n}`; };

test('a voice-only character is taken out of the context saved on shots', () => {
  const narrator = { id: 'ref-narrator', name: 'Narrator' };
  const shots = [
    { shot: 4, prompt: '', description: '', characters: [], environment: null, contextReferences: [
      { id: 'ctx-4-ref-narrator-wardrobe', name: 'Narrator', purpose: 'Match character identity/wardrobe.', tag: 'wardrobe' as const, imageUrl: 'file:///x/shot_04_context_1_narrator.jpg' },
      { id: 'ctx-4-ref-kitchen-lighting', name: 'Kitchen', purpose: 'Match location.', tag: 'lighting' as const },
    ] },
    // Renamed since it was matched: still recognised by the id the editor generated for it.
    { shot: 5, prompt: '', description: '', characters: [], environment: null, contextReferences: [
      { id: 'ctx-5-ref-narrator-wardrobe', name: 'Storyteller', purpose: 'x', tag: 'wardrobe' as const },
    ] },
    { shot: 6, prompt: '', description: '', characters: [], environment: null },
  ];
  const cleaned = dropContextOfReference(shots, narrator);
  assert.deepEqual(cleaned[0].contextReferences?.map((entry) => entry.name), ['Kitchen']);
  assert.deepEqual(cleaned[1].contextReferences, []);
  assert.equal(cleaned[2], shots[2], 'untouched shots keep their identity');
  // Nothing to remove: the very same array comes back, so no state update or undo step is created.
  assert.equal(dropContextOfReference(cleaned, narrator), cleaned);
});

test('project_upsert_reference can mark a character voice only and reports the shots it cleaned', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [{ id: 'ref-narrator', type: 'character', name: 'Narrator', description: 'Unseen', prompt: '', imageUrl: 'https://x/n.png' }],
    shotPrompts: [
      { shot: 1, prompt: '', description: '', characters: [], environment: null, contextReferences: [{ id: 'ctx-1-ref-narrator-wardrobe', name: 'Narrator', purpose: 'x', tag: 'wardrobe' }] },
      { shot: 2, prompt: '', description: '', characters: [], environment: null },
    ],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: (update) => { state.references = update(state.references); },
    setShotPrompts: (update) => { state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({} as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const result = await executor.project_upsert_reference({ id: 'ref-narrator', voiceOnly: true }) as any;
  assert.equal(result.reference.voiceOnly, true);
  assert.deepEqual(result.removedFromShotContext, [1]);
  assert.equal(state.references[0].voiceOnly, true);
  assert.deepEqual(state.shotPrompts[0].contextReferences, []);
  // Turning it off again is stored too (false must not be dropped as "not given").
  await executor.project_upsert_reference({ id: 'ref-narrator', voiceOnly: false });
  assert.equal(state.references[0].voiceOnly, false);
});

test('upsertReference creates a new character and requires name and type', () => {
  const result = upsertReference([], { type: 'character', name: 'Elena', description: 'Detective, 40s' }, ids());
  assert.equal(result.created, true);
  assert.equal(result.reference.id, 'ref-1');
  assert.equal(result.reference.prompt, 'Detective, 40s');
  assert.throws(() => upsertReference([], { type: 'character' }, ids()), /needs a name/);
  assert.throws(() => upsertReference([], { name: 'X' }, ids()), /needs a type/);
  assert.throws(() => upsertReference([], { name: 'X', type: 'monster' }, ids()), /type must be one of/);
});

test('upsertReference matches by type + name and appends an image version', () => {
  const first = upsertReference([], { type: 'environment', name: 'Rooftop', imageUrl: 'https://a/1.png' }, ids());
  const second = upsertReference(first.references, { type: 'environment', name: 'rooftop ', description: 'Night, rain', imageUrl: 'https://a/2.png' }, ids());
  assert.equal(second.created, false);
  assert.equal(second.references.length, 1);
  assert.equal(second.reference.description, 'Night, rain');
  assert.deepEqual(second.reference.imageVersions, ['https://a/1.png', 'https://a/2.png']);
  assert.equal(second.reference.imageUrl, 'https://a/2.png');
  assert.equal(second.reference.selectedVersionIndex, 1);
});

test('upsertReference sets personality/voice/continuity fields and environment/time-of-day', () => {
  const char = upsertReference([], {
    type: 'character', name: 'Dadi', backstory: 'Village elder', characterGoals: 'Pass on tradition',
    voiceNotes: 'Warm, measured', consistencyLocks: ['silver bangle'], baseAge: 65, elevenLabsVoiceId: 'voice-123',
  }, ids());
  assert.equal(char.reference.backstory, 'Village elder');
  assert.equal(char.reference.characterGoals, 'Pass on tradition');
  assert.deepEqual(char.reference.consistencyLocks, ['silver bangle']);
  assert.equal(char.reference.baseAge, 65);
  assert.equal(char.reference.elevenLabsVoiceId, 'voice-123');

  const env = upsertReference([], { type: 'environment', name: 'Rooftop', environmentTimeOfDay: 'sunrise' }, ids());
  assert.equal(env.reference.environmentTimeOfDay, 'sunrise');
  const envInvalid = upsertReference([], { type: 'environment', name: 'Rooftop 2', environmentTimeOfDay: 'noon' }, ids());
  assert.equal(envInvalid.reference.environmentTimeOfDay, undefined);
});

test('mergeWorld adds map regions and resolves faction/environment region links by name', () => {
  let n = 0;
  const id = (prefix: string) => `${prefix}-${++n}`;
  const world = mergeWorld(undefined, {
    mapRegions: [{ name: 'Mewar', kind: 'kingdom', climate: 'Semi-arid', terrain: 'Hills' }],
    factions: [{ name: 'Mewar resistance', baseRegionId: 'Mewar' }],
    environments: [{ name: 'Gogunda Hall', containerType: 'city', linkedRegionId: 'mewar' }],
  }, id);
  assert.equal(world.mapRegions.length, 1);
  assert.equal(world.mapRegions[0].kind, 'kingdom');
  assert.equal(world.factions[0].baseRegionId, world.mapRegions[0].id);
  assert.equal(world.environments[0].linkedRegionId, world.mapRegions[0].id);
});

test('upsertShots sets motion/voiceover/preset fields, merges creativeDNAOverride, and appends analysisNotes', () => {
  const base = [{ shot: 1, prompt: 'a', description: 'a', characters: [], environment: null, analysisNotes: ['existing note'] }];
  const { shots } = upsertShots(base, [{
    shot: 1, motionPrompt: 'Push in slowly', cameraMovementPreset: 'slow-push-in', voiceoverText: 'Hello there',
    voiceCharacterId: 'CH-DADI', voiceChangerEnabled: true, cameraPresetId: 'ARRI Alexa 35', lensPresetId: '35mm',
    creativeDNAOverride: { lightingIntent: 'golden' }, analysisNotes: ['new note'],
  }]);
  assert.equal(shots[0].motionPrompt, 'Push in slowly');
  assert.equal(shots[0].cameraMovementPreset, 'slow-push-in');
  assert.equal(shots[0].voiceoverText, 'Hello there');
  assert.equal(shots[0].voiceCharacterId, 'CH-DADI');
  assert.equal(shots[0].voiceChangerEnabled, true);
  assert.equal(shots[0].cameraPresetId, 'arri-alexa35'); // the displayed name is stored as its id
  assert.deepEqual(shots[0].creativeDNAOverride, { lightingIntent: 'golden' });
  assert.deepEqual(shots[0].analysisNotes, ['existing note', 'new note']);
  assert.throws(() => upsertShots(base, [{ shot: 1, creativeDNAOverride: { lightingIntent: 'spooky' } }]), /lightingIntent must be one of/);
});

test('upsertShots merges by number, adds new shots in order, and fills prompt/description', () => {
  const base = [{ shot: 1, prompt: 'Wide city', description: 'Wide city', characters: [], environment: 'City' }];
  const { shots, touched } = upsertShots(base, [
    { shot: 1, cameraAngle: 'low_angle' },
    { description: 'Elena enters', characters: ['Elena'] },
    { shot: 5, prompt: 'Close on the badge', imagePath: 'file:///tmp/s5.png' },
  ]);
  assert.deepEqual(touched, [1, 2, 5]);
  assert.deepEqual(shots.map((shot) => shot.shot), [1, 2, 5]);
  assert.equal(shots[0].prompt, 'Wide city');
  assert.equal(shots[0].cameraAngle, 'low_angle');
  assert.equal(shots[1].prompt, 'Elena enters');
  assert.deepEqual(shots[1].characters, ['Elena']);
  assert.equal(shots[2].description, 'Close on the badge');
  assert.equal(shots[2].imageUrl, 'file:///tmp/s5.png');
});

test('upsertShots re-pointing videoPath at a file already stored for the shot does not add a duplicate version', () => {
  const existingUrl = 'file:///C:/Projects/QA/media/videos/storyboards/shot_28_video.mp4';
  const base = [{ shot: 28, prompt: 'Golden light', description: 'Golden light', characters: [], environment: null, videoUrl: existingUrl, videoVersions: [existingUrl] }];
  const { shots } = upsertShots(base, [
    { shot: 28, videoPath: 'C:\\Projects\\QA\\media\\videos\\storyboards\\shot_28_video.mp4' },
  ]);
  assert.equal(shots[0].videoUrl, existingUrl);
  assert.deepEqual(shots[0].videoVersions, [existingUrl]);
});

test('upsertShots replace swaps the whole list', () => {
  const base = [{ shot: 1, prompt: 'a', description: 'a', characters: [], environment: null }];
  const { shots } = upsertShots(base, [{ shot: 3, prompt: 'b' }], true);
  assert.deepEqual(shots.map((shot) => shot.shot), [3]);
});

test('withImageVersion keeps the legacy single image as the first version', () => {
  const next = withImageVersion<{ imageUrl?: string | null; imageVersions?: string[]; selectedVersionIndex?: number }>({ imageUrl: 'https://old.png' }, 'https://new.png');
  assert.deepEqual(next.imageVersions, ['https://old.png', 'https://new.png']);
  assert.equal(next.selectedVersionIndex, 1);
});

test('describeMediaUrl hides inline data URLs', () => {
  assert.match(describeMediaUrl('data:image/png;base64,AAAA') || '', /embedded/);
  assert.equal(describeMediaUrl('https://x/y.png'), 'https://x/y.png');
  assert.equal(describeMediaUrl(null), null);
});

test('executor writes through the setters and reads its own writes before React re-renders', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: 'Old draft', productionGuidelines: '' },
    references: [],
    shotPrompts: [],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const opened: string[] = [];
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update) => { state.storyBible = update(state.storyBible); },
    setReferences: () => undefined, // simulate a render that has not happened yet
    setShotPrompts: () => undefined,
    setSceneWall: (update) => { state.sceneWall = update(state.sceneWall); },
    openPhase: async (phase) => { opened.push(phase); },
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  await executor.project_update_story({ script: 'New draft', title: 'Night Shift' });
  assert.equal(state.storyBible.script, 'New draft');
  assert.equal(state.storyBible.scriptRevisions?.[0].script, 'Old draft');
  await executor.project_upsert_reference({ type: 'character', name: 'Elena' });
  await executor.project_upsert_shots({ shots: [{ prompt: 'Opening' }, { prompt: 'Second' }] });
  const overview = await executor.project_get_overview({}) as any;
  assert.equal(overview.references.length, 1);
  assert.equal(overview.shots.length, 2);
  await executor.project_open_phase({ phase: 'storyboard' });
  assert.deepEqual(opened, ['storyboard']);
  await assert.rejects(() => executor.project_open_phase({ phase: 'timeline' }), /phase must be one of/);
  await assert.rejects(() => executor.project_update_story({}), /at least one/);

  await executor.project_update_creative_dna({ directorMode: 'kinetic', pacingMode: 'urgent' });
  assert.equal(state.storyBible.creativeDNA?.directorMode, 'kinetic');
  assert.equal(state.storyBible.creativeDNA?.pacingMode, 'urgent');
  assert.equal(state.storyBible.creativeDNA?.lightingIntent, 'natural');
  await assert.rejects(() => executor.project_update_creative_dna({ directorMode: 'noir' }), /directorMode must be one of/);

  await executor.project_upsert_research_sources({ sources: [{ url: 'https://x/a', title: 'Source A', tags: ['history'] }] });
  await executor.project_upsert_research_sources({ sources: [{ url: 'https://x/a', tags: ['history', 'costume'] }] });
  assert.equal(state.storyBible.researchSources?.length, 1);
  assert.deepEqual(state.storyBible.researchSources?.[0].tags, ['history', 'costume']);

  await executor.project_upsert_extra_assets({ assets: [{ category: 'poster', name: 'Main poster' }] });
  assert.equal(state.storyBible.extraAssets?.assets.length, 1);
  await assert.rejects(() => executor.project_upsert_extra_assets({ assets: [{ category: 'flyer', name: 'X' }] }), /category must be one of/);

  await executor.project_upsert_reels({ reels: [{ name: 'Batch 01', sceneStart: 1, sceneEnd: 25 }] });
  assert.equal(state.sceneWall?.reels.length, 1);
  assert.deepEqual(state.sceneWall?.reels[0].sceneRange, { start: 1, end: 25 });
});

test('mergeWorld fills fields and merges factions, places and glossary by name', () => {
  let n = 0;
  const id = (prefix: string) => `${prefix}-${++n}`;
  const first = mergeWorld(undefined, { universeName: 'OWNED', factions: [{ name: 'House Ashcroft', leader: 'Victor' }], glossary: [{ term: 'The Trust', meaning: '51%' }] }, id);
  assert.equal(first.universeName, 'OWNED');
  assert.equal(first.factions[0].leader, 'Victor');
  const second = mergeWorld(first, { tone: 'Glossy revenge', factions: [{ name: 'house ashcroft', agenda: 'Keep the shares' }, { name: 'The Vales' }], environments: [{ name: 'Ashcroft Tower', containerType: 'city' }], glossary: [{ term: 'the trust', meaning: '51% of Ashcroft Global' }] }, id);
  assert.equal(second.universeName, 'OWNED');
  assert.equal(second.tone, 'Glossy revenge');
  assert.equal(second.factions.length, 2);
  assert.equal(second.factions[0].leader, 'Victor');
  assert.equal(second.factions[0].agenda, 'Keep the shares');
  assert.equal(second.environments[0].containerType, 'city');
  assert.equal(second.glossary.length, 1);
  assert.equal(second.glossary[0].meaning, '51% of Ashcroft Global');
});

test('mergeWorld fills lore details later and adds, edits and selects custom looks by label', () => {
  let n = 0;
  const id = (prefix: string) => `${prefix}-${++n}`;
  const first = mergeWorld(undefined, { glossary: [{ term: 'The Tithe', meaning: 'Cost of a spell', category: 'Magic' }, { term: 'No meaning yet', details: 'skipped' }] }, id);
  assert.equal(first.glossary.length, 1);
  assert.equal(first.glossary[0].category, 'power');
  assert.equal(first.customLooks, undefined);
  const second = mergeWorld(first, {
    glossary: [{ term: 'the tithe', visualCue: 'Hair whitening', category: 'nonsense' }],
    customLooks: [{ label: 'Dust and brass', prompt: 'sun-bleached dust', avoid: 'chrome' }, { label: 'No prompt' }],
    lookStyleIds: ['noir-bw', 'dust and brass'],
  }, id);
  assert.equal(second.glossary[0].meaning, 'Cost of a spell');
  assert.equal(second.glossary[0].category, 'power');
  assert.equal(second.glossary[0].visualCue, 'Hair whitening');
  assert.equal(second.customLooks?.length, 1);
  const lookId = second.customLooks?.[0].id || '';
  assert.match(lookId, /^custom:look-/);
  assert.deepEqual(second.lookStyleIds, ['noir-bw', lookId]);
  const third = mergeWorld(second, { customLooks: [{ label: 'DUST AND BRASS', avoid: 'chrome, plastic' }] }, id);
  assert.equal(third.customLooks?.[0].id, lookId);
  assert.equal(third.customLooks?.[0].prompt, 'sun-bleached dust');
  assert.equal(third.customLooks?.[0].avoid, 'chrome, plastic');
  assert.deepEqual(third.lookStyleIds, ['noir-bw', lookId]);
});

test('upsertOutfits adds by name, updates in place and can replace the wardrobe', () => {
  let n = 0;
  const id = () => `o-${++n}`;
  const nora = { id: 'n', type: 'character' as const, name: 'Nora Vale', description: '', prompt: '', imageUrl: 'x', isGenerating: false };
  const first = upsertOutfits(nora, [{ name: 'Night uniform', prompt: 'grey uniform' }, { name: 'Black dress' }], id);
  assert.deepEqual(first.outfits.map((o) => o.name), ['Night uniform', 'Black dress']);
  assert.equal(first.outfits[1].prompt, 'Black dress');
  const second = upsertOutfits({ ...nora, outfits: first.outfits }, [{ name: 'night UNIFORM', description: 'E1–E9' }], id);
  assert.equal(second.outfits.length, 2);
  assert.equal(second.outfits[0].prompt, 'grey uniform');
  assert.equal(second.outfits[0].description, 'E1–E9');
  assert.deepEqual(second.touched, ['o-1']);
  const replaced = upsertOutfits({ ...nora, outfits: second.outfits }, [{ name: 'Red dress', prompt: 'blood-red gown' }], id, true);
  assert.deepEqual(replaced.outfits.map((o) => o.name), ['Red dress']);
});

test('long batches run as background jobs with live shot progress', async () => {
  const { withBackgroundJobs } = await import('./projectAgentTools.ts');
  let shots = [1, 2, 3].map((shot) => ({ shot, prompt: '', description: '', characters: [], environment: null } as any));
  let finish: () => void = () => undefined;
  const tools = withBackgroundJobs({
    project_generate_shot_images: () => new Promise((resolve) => { finish = () => resolve({ results: 'done' }); }),
  }, () => shots);
  const small = tools.project_generate_shot_images({ shots: [1], wait: true });
  finish();
  assert.deepEqual(await small, { results: 'done' });
  const started = await tools.project_generate_shot_images({ shots: [1, 2, 3] }) as any;
  assert.equal(started.status, 'running');
  shots = shots.map((shot) => (shot.shot === 1 ? { ...shot, imageUrl: 'https://x/1.png' } : shot.shot === 2 ? { ...shot, isGenerating: true } : shot));
  let status = (await tools.project_job_status({ jobId: started.jobId }) as any).jobs[0];
  assert.deepEqual(status.progress, { total: 3, done: 1, rendering: [2] });
  finish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  status = (await tools.project_job_status({ jobId: started.jobId }) as any).jobs[0];
  assert.equal(status.status, 'done');
  assert.deepEqual(status.result, { results: 'done' });
});

test('project_generate_shot_images times out a stuck shot and still reports the rest', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [],
    shotPrompts: [
      { shot: 1, prompt: '', description: '', characters: [], environment: null },
      { shot: 2, prompt: '', description: '', characters: [], environment: null },
    ],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: () => undefined,
    setShotPrompts: () => undefined,
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({
      getModels: () => ({ image: { current: 'test-image-model', options: [{ id: 'test-image-model', label: 'Test Image Model', provider: 'test' }] } }),
      generateShotImage: async ({ shot }: { shot: number }) => {
        if (shot === 1) return new Promise<{ detail: string }>(() => undefined); // never resolves
        state.shotPrompts = state.shotPrompts.map((entry) => (entry.shot === shot ? { ...entry, imageUrl: 'https://x/2.png' } : entry));
        return { detail: 'rendered' };
      },
    } as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const pending = executor.project_generate_shot_images({ shots: [1, 2] });
  // Let the executor's own awaits (automation(), generateShotImage call) run on the
  // microtask queue before advancing the mocked clock, so withTimeout's setTimeout
  // for shot 1 is actually registered by the time we tick it.
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  t.mock.timers.tick(8 * 60 * 1000);
  const { results } = (await pending) as { results: Array<{ shot: number; ok: boolean; error?: string }> };
  assert.equal(results[0].ok, false);
  assert.match(results[0].error || '', /Timed out/);
  assert.equal(results[1].ok, true);
});

test('a failed shot render is reported without leaving an unhandled rejection', async () => {
  // The renderer treats every unhandled rejection as fatal and replaces the whole window with an
  // error screen, so a provider failure must end as a result row and nothing else.
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => { unhandled.push(reason); };
  process.on('unhandledRejection', onUnhandled);
  try {
    const state: ProjectAgentState = {
      storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
      references: [],
      shotPrompts: [{ shot: 1, prompt: '', description: '', characters: [], environment: null }],
      sceneWall: null,
      projectPath: null,
      projectName: 'Test',
      activePhase: 'script',
      activeWorkspace: 'PROJECT',
    };
    const failing = async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:38108'); };
    const executor = createProjectAgentExecutor({
      getState: () => state,
      setStoryBible: () => undefined,
      setReferences: () => undefined,
      setShotPrompts: () => undefined,
      setSceneWall: () => undefined,
      openPhase: async () => undefined,
      automation: async () => ({
        getModels: () => ({
          image: { current: 'test-image-model', options: [{ id: 'test-image-model', label: 'Test Image Model', provider: 'test' }] },
          video: { current: 'test-video-model', options: [{ id: 'test-video-model', label: 'Test Video Model', provider: 'test' }] },
        }),
        generateShotImage: failing,
        generateShotVideo: failing,
      } as any),
      settle: async () => undefined,
      saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
      saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
      newProject: async () => undefined,
      openProject: async () => undefined,
      loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    });
    const { results } = (await executor.project_generate_shot_images({ shots: [1] })) as { results: Array<{ shot: number; ok: boolean; error?: string }> };
    assert.equal(results[0].ok, false);
    assert.match(results[0].error || '', /ECONNREFUSED/);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('project_generate_shot_images and project_generate_shot_videos name the model used even when the render fails (APP-966)', async () => {
  // A failed render used to report only the provider error, with no clue which model was tried;
  // a silently wrong default model (e.g. credits depleted) gave the agent nothing to act on.
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
    references: [],
    shotPrompts: [{ shot: 1, prompt: '', description: '', characters: [], environment: null, imageUrl: 'data:image/png;base64,AAAA' } as any],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const failing = async () => { throw new Error('402 credits depleted'); };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: () => undefined,
    setShotPrompts: () => undefined,
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({
      getModels: () => ({
        image: { current: 'default-image-model', options: [{ id: 'default-image-model', label: 'Default Image Model', provider: 'test' }] },
        video: { current: 'default-video-model', options: [{ id: 'default-video-model', label: 'Default Video Model', provider: 'test' }] },
      }),
      generateShotImage: failing,
      generateShotVideo: failing,
    } as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const images = (await executor.project_generate_shot_images({ shots: [1] })) as { model: string; results: Array<{ model?: string; ok: boolean }> };
  assert.equal(images.model, 'Default Image Model');
  assert.equal(images.results[0].ok, false);
  assert.equal(images.results[0].model, 'Default Image Model');
  const videos = (await executor.project_generate_shot_videos({ shots: [1] })) as { model: string; results: Array<{ model?: string; ok: boolean }> };
  assert.equal(videos.model, 'Default Video Model');
  assert.equal(videos.results[0].ok, false);
  assert.equal(videos.results[0].model, 'Default Video Model');
});

test('upsertShots drops a stale continuity-refined prompt when the shot changes', () => {
  const base = [{ shot: 1, prompt: 'old', description: 'd', characters: [], environment: null, continuityRefinedPrompt: 'refined old', continuityRefinementPasses: 2 }];
  const edited = upsertShots(base, [{ shot: 1, prompt: 'new prompt' }]).shots[0];
  assert.equal(edited.prompt, 'new prompt');
  assert.equal(edited.continuityRefinedPrompt, undefined);
  const untouched = upsertShots(base, [{ shot: 1, characters: ['Nora'] }]).shots[0];
  assert.equal(untouched.continuityRefinedPrompt, 'refined old');
  const reversed = upsertShots(base, [{ shot: 1, cameraYaw: 180 }]).shots[0];
  assert.equal(reversed.continuityRefinedPrompt, undefined);
  assert.equal(upsertShots(base, [{ shot: 1, resetContinuity: true }]).shots[0].continuityRefinedPrompt, undefined);
});

test('a cancelled background job stops between shots and keeps finished work', async () => {
  const { withBackgroundJobs } = await import('./projectAgentTools.ts');
  const rendered: number[] = [];
  const tools = withBackgroundJobs({
    project_generate_shot_images: async (args: any) => {
      for (const shot of args.shots) {
        if (args.__isCancelled?.()) break;
        await new Promise((resolve) => setTimeout(resolve, 5));
        rendered.push(shot);
      }
      return { rendered };
    },
  }, () => []);
  const { jobId } = await tools.project_generate_shot_images({ shots: [1, 2, 3, 4, 5, 6] }) as { jobId: string };
  await new Promise((resolve) => setTimeout(resolve, 12));
  await tools.project_cancel_job({ jobId });
  await new Promise((resolve) => setTimeout(resolve, 30));
  const status = await tools.project_job_status({ jobId }) as { jobs: Array<{ status: string }> };
  assert.equal(status.jobs[0].status, 'cancelled');
  assert.ok(rendered.length > 0 && rendered.length < 6);
});

test('project_import_package previews first, applies only when asked, and reads from disk paths', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [],
    shotPrompts: [],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const disk: Record<string, string> = {
    '/pkg/02_Production_Bible.md': '# Production Bible — Harbour\n\n## 3. Project basics\n\n```\ntitle: Harbour\nlogline: A night at the docks.\n```\n',
    '/pkg/03_Script.txt': 'INT. HARBOUR OFFICE - NIGHT\n\nRain on the glass.\n',
    '/pkg/notes.png': 'not text',
  };
  const writes: string[] = [];
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update) => { writes.push('story'); state.storyBible = update(state.storyBible); },
    setReferences: (update) => { writes.push('references'); state.references = update(state.references); },
    setShotPrompts: (update) => { writes.push('shots'); state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: (update) => { writes.push('sceneWall'); state.sceneWall = update(state.sceneWall); },
    openPhase: async () => undefined,
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    readTextFile: async (filePath) => { if (!(filePath in disk)) throw new Error('ENOENT'); return disk[filePath]; },
    listFolder: async (folderPath) => Object.keys(disk).filter((path) => path.startsWith(`${folderPath}/`)).map((path) => ({ name: path.split('/').pop()!, path, isDir: false, size: disk[path].length })),
  });

  // Preview: reports what it found and changes nothing.
  const preview = await executor.project_import_package({ folderPath: '/pkg' }) as any;
  assert.equal(preview.applied, false);
  assert.deepEqual(preview.readAs, { bible: '02_Production_Bible.md', script: '03_Script.txt' });
  assert.equal(preview.summary.title, 'Harbour');
  assert.deepEqual(writes, []);
  assert.equal(state.storyBible.script, '');

  // Apply: the same files are written into the project.
  const applied = await executor.project_import_package({ folderPath: '/pkg', apply: true }) as any;
  assert.equal(applied.applied, true);
  assert.equal(state.storyBible.title, 'Harbour');
  assert.match(state.storyBible.script, /HARBOUR OFFICE/);
  const overview = await executor.project_get_overview({}) as any;
  assert.equal(overview.story?.title ?? overview.title ?? state.storyBible.title, 'Harbour');

  // Inline files work without disk access; an unreadable path is reported, not fatal.
  const mixed = await executor.project_import_package({ paths: ['/pkg/missing.md'], files: [{ name: 'script.txt', text: 'EXT. QUAY - DAWN\n\nGulls.\n' }] }) as any;
  assert.equal(mixed.readAs.script, 'script.txt');
  assert.ok(mixed.warnings.some((warning: string) => warning.includes('missing.md')));
  assert.equal(mixed.summary.replacesScript, true);

  // Nothing to read is an error, and so is applying files that are not a package.
  await assert.rejects(() => executor.project_import_package({}), /folderPath, paths or files/);
  await assert.rejects(() => executor.project_import_package({ files: [{ name: 'random.md', text: '# Shopping\n\nmilk' }], apply: true }), /Nothing was imported/);
});

test('project_import_package reads the finished extras of an Extras folder and keeps them for the Publishing tab (APP-263)', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], shotPrompts: [], sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'script', activeWorkspace: 'PROJECT',
  };
  const caption = '# Instagram caption — Harbour\n\n## Caption\n\n```\nA night at the docks\n```\n\n## Hook\n\n```\n1. One\n2. Two\n```\n\npicked: 2\n';
  const disk: Record<string, string> = {
    '/pkg/02_Production_Bible.md': '# Production Bible — Harbour\n\n## 3. Project basics\n\n```\ntitle: Harbour\nlogline: A night at the docks.\n```\n',
    '/pkg/Extras/Instagram_caption.md': caption,
    '/pkg/Extras/Shot_notes.md': '# Shot notes — Harbour\n\n## Notes\n\n```\nUse wide shots.\n```\n',
  };
  const dirs: Record<string, Array<{ name: string; path: string; isDir: boolean; size: number }>> = {
    '/pkg': [{ name: '02_Production_Bible.md', path: '/pkg/02_Production_Bible.md', isDir: false, size: 100 }, { name: 'Extras', path: '/pkg/Extras', isDir: true, size: 0 }],
    '/pkg/Extras': [{ name: 'Instagram_caption.md', path: '/pkg/Extras/Instagram_caption.md', isDir: false, size: 100 }, { name: 'Shot_notes.md', path: '/pkg/Extras/Shot_notes.md', isDir: false, size: 100 }],
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update) => { state.storyBible = update(state.storyBible); },
    setReferences: (update) => { state.references = update(state.references); },
    setShotPrompts: (update) => { state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: (update) => { state.sceneWall = update(state.sceneWall); },
    openPhase: async () => undefined,
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    readTextFile: async (filePath) => { if (!(filePath in disk)) throw new Error('ENOENT'); return disk[filePath]; },
    listFolder: async (folderPath) => dirs[folderPath] ?? [],
  });
  const preview = await executor.project_import_package({ folderPath: '/pkg' }) as any;
  assert.deepEqual(preview.summary.extras, ['Instagram caption', 'Shot notes']);
  assert.deepEqual(preview.warnings.filter((warning: string) => /Extras|Shot_notes|Instagram/.test(warning)), []);
  assert.equal(state.storyBible.extraDocuments, undefined, 'a preview changes nothing');
  await executor.project_import_package({ folderPath: '/pkg', apply: true });
  const stored = state.storyBible.extraDocuments!;
  assert.deepEqual(stored.map((doc) => [doc.id, doc.fileName, doc.sections.length]), [['instagram_caption', 'Extras/Instagram_caption.md', 2], ['shot_notes', 'Extras/Shot_notes.md', 1]]);
  assert.equal(stored[0].sections[1].picked, 2);
});

test('upsertShots stores preset ids for names, keeps and reports unknown ones', () => {
  const result = upsertShots([], [
    { shot: 1, prompt: 'Opening', cameraMovementPreset: 'Dolly In', cameraPresetId: 'ARRI Alexa 35', lensPresetId: '24mm Wide' },
    { shot: 2, prompt: 'Second', cameraMovementPreset: 'slow-push-in' },
  ]);
  assert.equal(result.shots[0].cameraMovementPreset, 'dolly-in');
  assert.equal(result.shots[0].cameraPresetId, 'arri-alexa35');
  assert.equal(result.shots[0].lensPresetId, '24mm');
  assert.equal(result.shots[1].cameraMovementPreset, 'slow-push-in');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /cameraMovementPreset "slow-push-in" matches no preset \(shot 2\)/);
});

test('project_set_scene_wall switches the wall, keeps imported chapters and reports the state', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], shotPrompts: [], sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'storyboard', activeWorkspace: 'PROJECT',
  };
  const switched: boolean[] = [];
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined, setReferences: () => undefined, setShotPrompts: () => undefined,
    setSceneWall: (update) => { state.sceneWall = update(state.sceneWall); },
    // What the editor does: on builds the wall and keeps existing reels; off keeps the data.
    setSceneWallEnabled: (enabled) => {
      switched.push(enabled);
      const reels = state.sceneWall?.reels || [];
      state.sceneWall = enabled
        ? { ...(state.sceneWall || {}), enabled: true, scenes: [{ id: 's1' }, { id: 's2' }], reels } as any
        : (state.sceneWall ? { ...state.sceneWall, enabled: false } : null);
    },
    openPhase: async () => undefined,
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  assert.deepEqual(((await executor.project_get_overview({})) as any).sceneWall, { enabled: false, scenes: 0, reels: 0 });
  await executor.project_upsert_reels({ reels: [{ name: 'Chapter 1: The Jar', sceneStart: 1, sceneEnd: 2 }] });
  const on = await executor.project_set_scene_wall({ enabled: true }) as any;
  assert.deepEqual(on, { ok: true, enabled: true, scenes: 2, reels: 1 });
  assert.deepEqual(((await executor.project_get_overview({})) as any).sceneWall, { enabled: true, scenes: 2, reels: 1 });
  const off = await executor.project_set_scene_wall({ enabled: false }) as any;
  assert.equal(off.enabled, false);
  assert.equal(off.reels, 1, 'switching off keeps the chapters');
  assert.deepEqual(switched, [true, false]);
  await assert.rejects(() => executor.project_set_scene_wall({}), /enabled: true or false/);
});

test('a character\'s voice type can be set by an agent and bad values are ignored', () => {
  const made = upsertReference([], { type: 'character', name: 'Narrator', voiceOnly: true, voiceType: 'Male' }, ids());
  assert.equal(made.reference.voiceType, 'man', '"male" is accepted as "man"');
  const kept = upsertReference(made.references, { name: 'Narrator', voiceType: 'robot' }, ids());
  assert.equal(kept.reference.voiceType, 'man', 'an unknown value does not clear the choice');
  const changed = upsertReference(kept.references, { name: 'Narrator', voiceType: 'girl' }, ids());
  assert.equal(changed.reference.voiceType, 'girl');
});

test('a character’s locked voice is shown to agents in words, never as a voice id', () => {
  const ref: any = {
    id: 'c1', type: 'character', name: 'Ravi', description: 'A farmer', prompt: '', imageUrl: null, isGenerating: false,
    voiceProfile: {
      engine: 'elevenlabs', voice: 'secret-voice-id', rate: 0, pitch: 0, volume: 0, lockedAt: '2026-11-21T10:00:00.000Z',
      clone: { provider: 'elevenlabs', voiceId: 'secret-voice-id', sampleCount: 2, sampleSeconds: 30, requiresVerification: false, libraryMatch: false },
      consent: { basis: 'agreed', person: 'Ravi', at: '2026-11-21T10:00:00.000Z' },
    },
  };
  const short: any = summarizeReference(ref);
  assert.equal(short.lockedVoice, 'ElevenLabs · cloned voice');
  const full: any = summarizeReference(ref, true);
  assert.equal(full.lockedVoice, 'ElevenLabs · cloned voice');
  assert.equal(full.voiceConsent, 'Ravi agreed');
  assert.ok(!JSON.stringify([short, full]).includes('secret-voice-id') || JSON.stringify(full).split('secret-voice-id').length === 1, 'no voice id in the summary');
  const bare: any = summarizeReference({ ...ref, voiceProfile: undefined, voiceType: undefined });
  assert.equal(bare.lockedVoice, undefined);
});

test('waitForNewFrame sees a frame whose URL is swapped in a moment after the render, and gives up when there is none', async () => {
  let url: string | undefined = 'file:///old.jpg';
  const settle = async () => undefined;
  setTimeout(() => { url = 'file:///new.jpg'; }, 120);
  assert.equal(await waitForNewFrame(() => url, 'file:///old.jpg', settle, 3000, 20), 'file:///new.jpg');
  // already new
  assert.equal(await waitForNewFrame(() => 'file:///a.jpg', undefined, settle, 50, 10), 'file:///a.jpg');
  // never changes: undefined after the wait, not before
  const started = Date.now();
  assert.equal(await waitForNewFrame(() => 'file:///same.jpg', 'file:///same.jpg', settle, 150, 20), undefined);
  assert.ok(Date.now() - started >= 140);
  assert.equal(await waitForNewFrame(() => undefined, undefined, settle, 40, 10), undefined);
});

test('project_update_world names look ids this editor does not have, and stays quiet when it cannot tell', async () => {
  const state: any = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], shotPrompts: [], sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'script', activeWorkspace: 'PROJECT',
  };
  const make = (knownLookIds?: () => Promise<string[]>) => createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update: any) => { state.storyBible = update(state.storyBible); },
    setReferences: (update: any) => { state.references = update(state.references); },
    setShotPrompts: (update: any) => { state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({} as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    knownLookIds,
  } as any);
  const withLibrary = make(async () => ['watercolor', 'ink-wash']);
  const bad = await withLibrary.project_update_world({ lookStyleIds: ['watercolor', 'gentle-pastoral-anime'] }) as any;
  assert.deepEqual(bad.unknownLookIds, ['gentle-pastoral-anime']);
  assert.match(bad.warning, /not in this version/);
  const own = await withLibrary.project_update_world({ lookStyleIds: ['My Look'], customLooks: [{ label: 'My Look', prompt: 'chalk on slate, dusty light' }] }) as any;
  assert.equal(own.unknownLookIds, undefined);
  const good = await withLibrary.project_update_world({ lookStyleIds: ['ink-wash'] }) as any;
  assert.equal(good.warning, undefined);
  // An older caller that does not give the library: no warning, no crash.
  const quiet = await make().project_update_world({ lookStyleIds: ['anything'] }) as any;
  assert.equal(quiet.warning, undefined);
});

test('the film look tools read the look, set it by id or name, refuse changes while locked, and report advice', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], shotPrompts: [], sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'script', activeWorkspace: 'PROJECT',
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update) => { state.storyBible = update(state.storyBible); },
    setReferences: () => undefined,
    setShotPrompts: () => undefined,
    setSceneWall: (update) => { state.sceneWall = update(state.sceneWall); },
    openPhase: async () => undefined,
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const empty = await executor.project_get_film_look({}) as any;
  assert.equal(empty.description, 'No film look');
  assert.equal(empty.prompt, '');
  assert.equal(empty.library.complete.length, 30);
  assert.equal(empty.library.optical.length, 8);
  await assert.rejects(() => executor.project_update_film_look({}), /at least one/);

  const set = await executor.project_update_film_look({ primary: 'Divine Gold', secondary: 'charcoal', layers: ['Mist', 'Fine Grain Cinema', 'film-fine-grain'], intensity: 70 }) as any;
  assert.deepEqual(state.storyBible.filmLook, { primaryId: 'divine-gold', secondaryId: 'charcoal', layerIds: ['atmosphere-mist', 'film-fine-grain'], intensity: 70 });
  assert.match(set.prompt, /^film look, a strong, dominant sacred golden cinematic look/);
  assert.equal(set.description, 'Divine Gold + Charcoal + Mist + Fine Grain Cinema (Strong)');

  // Only the fields passed change, and a clash is reported but allowed.
  const clash = await executor.project_update_film_look({ primary: 'amber', layers: ['Ice'] }) as any;
  assert.equal(state.storyBible.filmLook?.primaryId, 'amber');
  assert.equal(state.storyBible.filmLook?.secondaryId, 'charcoal');
  assert.equal(state.storyBible.filmLook?.intensity, 70);
  assert.equal(clash.warnings.length, 1);
  assert.deepEqual(state.storyBible.filmLook?.layerIds, ['palette-ice']);

  await assert.rejects(() => executor.project_update_film_look({ primary: 'Mist' }), /not a complete look/);
  await assert.rejects(() => executor.project_update_film_look({ layers: ['Amber'] }), /not a layer/);
  await assert.rejects(() => executor.project_update_film_look({ intensity: 150 }), /0 to 100/);
  await assert.rejects(() => executor.project_update_film_look({ primary: 'none', secondary: 'natural' }), /needs a primary/);
  assert.equal(state.storyBible.filmLook?.primaryId, 'amber', 'a refused call changes nothing');

  // Locked: every change is refused until the call carries locked: false.
  await executor.project_update_film_look({ locked: true });
  assert.equal(state.storyBible.filmLook?.locked, true);
  await assert.rejects(() => executor.project_update_film_look({ primary: 'noir' }), /locked/);
  assert.equal(state.storyBible.filmLook?.primaryId, 'amber');
  const read = await executor.project_get_film_look({}) as any;
  assert.match(read.prompt, /warm amber/, 'a locked look still goes into the prompts');
  // The scene switch is not part of the frozen text, so it can change while the look is locked, and nothing else with it (APP-150).
  await executor.project_update_film_look({ sceneAdapt: true });
  assert.equal(state.storyBible.filmLook?.sceneAdapt, true);
  assert.equal(state.storyBible.filmLook?.locked, true);
  await assert.rejects(() => executor.project_update_film_look({ sceneAdapt: false, primary: 'noir' }), /locked/);
  assert.equal(state.storyBible.filmLook?.sceneAdapt, true);
  await executor.project_update_film_look({ sceneAdapt: false });
  assert.equal(state.storyBible.filmLook?.sceneAdapt, undefined);
  await executor.project_update_film_look({ locked: false, primary: 'noir' });
  assert.equal(state.storyBible.filmLook?.primaryId, 'noir');
  assert.equal(state.storyBible.filmLook?.locked, undefined);

  // The secondary look's share of the blend (APP-150).
  const blended = await executor.project_update_film_look({ secondary: 'charcoal', secondaryShare: 35 }) as any;
  assert.equal(blended.filmLook.secondaryShare, 35);
  assert.match(blended.prompt, /blend of 65 percent/);
  await assert.rejects(() => executor.project_update_film_look({ secondaryShare: 5 }), /10 to 50/);
  await assert.rejects(() => executor.project_update_film_look({ secondary: 'none', secondaryShare: 30 }), /needs a secondary/);
  assert.equal(state.storyBible.filmLook?.secondaryShare, 35, 'a refused call changes nothing');
  const lighter = await executor.project_update_film_look({ secondaryShare: 0 }) as any;
  assert.equal(lighter.filmLook.secondaryShare, undefined);
  assert.match(lighter.prompt, /lighter secondary touch/);

  const cleared = await executor.project_update_film_look({ clear: true }) as any;
  assert.equal(cleared.empty, true);
  assert.equal(cleared.prompt, '');
});

test('upsertReference sets lock states and the recognition signature, drops states of locks that are gone, and refuses a bad state entry', () => {
  const nextId = ids();
  const created = upsertReference([], {
    type: 'character', name: 'Juno', consistencyLocks: ['red scarf', 'face', 'gold crown'],
    lockStates: 'red scarf = scene-dependent; face = flexible', recognitionSignature: 'a red scarf and a silver bun',
  }, nextId);
  assert.deepEqual(created.reference.consistencyLockStates, { 'red scarf': 'scene', face: 'flexible' });
  assert.equal(created.reference.recognitionSignature, 'a red scarf and a silver bun');
  // The text is read against the locks the reference will have; a lock that is not in the list is refused.
  assert.throws(() => upsertReference(created.references, { name: 'Juno', type: 'character', lockStates: 'a crown = flexible' }, nextId), /need the form "lock = locked/);
  assert.throws(() => upsertReference(created.references, { name: 'Juno', type: 'character', lockStates: 'face = maybe' }, nextId), /need the form "lock = locked/);
  assert.throws(() => upsertReference(created.references, { name: 'Juno', type: 'character', lockStates: 5 }, nextId), /must be text/);
  // Changing the locks drops the state of a lock that is no longer there; the others keep theirs.
  const fewer = upsertReference(created.references, { name: 'Juno', type: 'character', consistencyLocks: ['face', 'gold crown'] }, nextId);
  assert.deepEqual(fewer.reference.consistencyLockStates, { face: 'flexible' });
  // New locks and new states can arrive together, and an empty string makes every lock Locked.
  const together = upsertReference(fewer.references, { name: 'Juno', type: 'character', consistencyLocks: ['face', 'tattoo'], lockStates: 'tattoo = not applicable' }, nextId);
  assert.deepEqual(together.reference.consistencyLockStates, { tattoo: 'na' });
  const cleared = upsertReference(together.references, { name: 'Juno', type: 'character', lockStates: '' }, nextId);
  assert.equal(cleared.reference.consistencyLockStates, undefined);
  assert.equal(cleared.reference.recognitionSignature, 'a red scarf and a silver bun', 'other fields are left alone');
  const full = summarizeReference({ ...created.reference } as any, true) as any;
  assert.equal(full.lockStates, 'red scarf = scene-dependent; face = flexible');
  assert.equal(full.recognitionSignature, 'a red scarf and a silver bun');
});

test('upsertReference writes lock changes to the change history by itself, adds a change note on request, and refuses a bad note', () => {
  const nextId = ids();
  const created = upsertReference([], { type: 'character', name: 'Juno', consistencyLocks: ['red scarf', 'face'], changeNote: 'Created from the script | first draft | permanent' }, nextId);
  // A new reference has no lock changes to report, but a note is kept.
  assert.deepEqual(created.reference.changeHistory?.map((entry) => entry.what), ['Created from the script']);
  assert.equal(created.reference.changeHistory?.[0].reason, 'first draft');
  assert.equal(created.reference.changeHistory?.[0].auto, undefined);
  // A lock added, a lock removed and a state changed in one call: one automatic entry each, then the note.
  const changed = upsertReference(created.references, {
    name: 'Juno', type: 'character', consistencyLocks: ['red scarf', 'tattoo'], lockStates: 'red scarf = scene-dependent', changeNote: 'Scarf now varies | the story changes it | arc | Scene 4',
  }, nextId);
  const entries = changed.reference.changeHistory!.slice(1);
  // Even when the id factory of a call returns one id for everything, every history entry has its own id.
  const constantId = () => 'same-id';
  const sameFactory = upsertReference(created.references, { name: 'Juno', type: 'character', consistencyLocks: ['a', 'b', 'c'], changeNote: 'Three locks' }, constantId);
  const entryIds = sameFactory.reference.changeHistory!.map((entry) => entry.id);
  assert.equal(new Set(entryIds).size, entryIds.length);
  assert.deepEqual(entries.map((entry) => [entry.what, entry.auto === true]), [
    ['Lock added: tattoo', true], ['Lock removed: face', true], ['Lock state: red scarf', true], ['Scarf now varies', false],
  ]);
  assert.equal(entries[3].scope, 'arc');
  assert.equal(entries[3].scene, 'Scene 4');
  // A call that changes nothing about locks adds no automatic entry.
  const same = upsertReference(changed.references, { name: 'Juno', type: 'character', description: 'Small, brave' }, nextId);
  assert.equal(same.reference.changeHistory?.length, changed.reference.changeHistory?.length);
  assert.throws(() => upsertReference(same.references, { name: 'Juno', type: 'character', changeNote: 'x | y | someday' }, nextId), /not a scope/);
  assert.throws(() => upsertReference(same.references, { name: 'Juno', type: 'character', changeNote: ' | only a reason' }, nextId), /needs at least what changed/);
  assert.throws(() => upsertReference(same.references, { name: 'Juno', type: 'character', changeNote: 7 }, nextId), /must be text/);
  const full = (summarizeReference(changed.reference as any, true) as any).changeHistory as string[];
  assert.equal(full.length, 5);
  assert.match(full[4], /^Scarf now varies — the story changes it \[Story arc, Scene 4\]$/);
});

test('upsertReference writes relationships from the text form or a list, replaces them whole, clears them, and refuses a malformed entry', () => {
  const nextId = ids();
  const created = upsertReference([], { type: 'character', name: 'Juno', relationships: 'Bolt: best-friend (rides on her shoulder); Ana: student' }, nextId);
  assert.deepEqual(created.reference.relationships?.map(({ withName, kind, note }) => ({ withName, kind, note })), [
    { withName: 'Bolt', kind: 'Best friend', note: 'rides on her shoulder' },
    { withName: 'Ana', kind: 'Student', note: undefined },
  ]);
  // A list of objects works too and replaces the whole list; other fields are left alone.
  const replaced = upsertReference(created.references, { name: 'Juno', type: 'character', relationships: [{ withName: 'Mother Sparrow', kind: 'ally' }] }, nextId);
  assert.deepEqual(replaced.reference.relationships?.map((entry) => `${entry.withName}: ${entry.kind}`), ['Mother Sparrow: Ally']);
  const untouched = upsertReference(replaced.references, { name: 'Juno', type: 'character', description: 'Small, brave' }, nextId);
  assert.equal(untouched.reference.relationships?.length, 1);
  assert.equal(untouched.reference.description, 'Small, brave');
  // Every relationship has its own id even when the id factory of a call returns one id for everything.
  const sameId = upsertReference([], { type: 'character', name: 'Ana', relationships: 'Bolt: ally; Juno: student; Ravi: friend' }, () => 'same-id');
  const relationshipIds = sameId.reference.relationships!.map((entry) => entry.id);
  assert.equal(new Set(relationshipIds).size, 3);
  // An empty string clears them.
  const cleared = upsertReference(untouched.references, { name: 'Juno', type: 'character', relationships: '' }, nextId);
  assert.deepEqual(cleared.reference.relationships, []);
  assert.throws(() => upsertReference([], { type: 'character', name: 'X', relationships: 'Bolt best friend' }, nextId), /need the form "Name: kind/);
  assert.throws(() => upsertReference([], { type: 'character', name: 'X', relationships: [{ kind: 'ally' }] }, nextId), /needs a character name/);
  assert.throws(() => upsertReference([], { type: 'character', name: 'X', relationships: 42 }, nextId), /must be text/);
});

test('summarizeReference shows relationships in the full form only, as text', () => {
  const reference = { id: 'r1', type: 'character' as const, name: 'Juno', description: '', prompt: '', imageUrl: null, isGenerating: false,
    relationships: [{ id: 'a', withName: 'Bolt', kind: 'Best friend', note: 'rides on her shoulder' }, { id: 'b', withName: 'Ana', kind: 'Student' }] };
  assert.equal((summarizeReference(reference as any, true) as any).relationships, 'Bolt: Best friend (rides on her shoulder); Ana: Student');
  assert.equal((summarizeReference(reference as any, false) as any).relationships, undefined);
});

test('upsertShots: a new motion prompt or movement replaces the prompt an earlier filming refinement kept (APP-213)', () => {
  const refined = { shot: 1, prompt: 'p', description: 'd', characters: [], environment: null, motionPrompt: 'Old motion.', cameraMovementPreset: 'dolly-in', filmingContinuityRefinedPrompt: 'Refined text of the last render.', filmingContinuityRefinementSummary: 'Auto-Refine: 80%', filmingContinuityRefinementPasses: 3, continuityReview: { score: 80 } } as any;
  // A new motion prompt clears the refinement.
  const edited = upsertShots([refined], [{ shot: 1, motionPrompt: 'New motion.' }]).shots[0] as any;
  assert.equal(edited.motionPrompt, 'New motion.');
  assert.equal(edited.filmingContinuityRefinedPrompt, undefined);
  assert.equal(edited.filmingContinuityRefinementSummary, undefined);
  assert.equal(edited.filmingContinuityRefinementPasses, undefined);
  assert.equal(edited.continuityReview, undefined);
  // So does a different movement preset.
  const moved = upsertShots([refined], [{ shot: 1, cameraMovementPreset: 'pan-left' }]).shots[0] as any;
  assert.equal(moved.cameraMovementPreset, 'pan-left');
  assert.equal(moved.filmingContinuityRefinedPrompt, undefined);
  // The same motion prompt, or an edit of something else, keeps the refinement.
  const same = upsertShots([refined], [{ shot: 1, motionPrompt: 'Old motion.' }]).shots[0] as any;
  assert.equal(same.filmingContinuityRefinedPrompt, 'Refined text of the last render.');
  const other = upsertShots([refined], [{ shot: 1, description: 'A new description' }]).shots[0] as any;
  assert.equal(other.filmingContinuityRefinedPrompt, 'Refined text of the last render.');
  assert.equal(other.filmingContinuityRefinementPasses, 3);
});

test('project_generate_shot_videos: autoRefine changes the filming refinement for this call only and puts the editor setting back (APP-216)', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
    references: [],
    shotPrompts: [{ shot: 1, prompt: '', description: '', characters: [], environment: null, imageUrl: 'data:image/png;base64,AAAA' } as any],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const seen: boolean[] = [];
  const options = { autoRefine: true };
  let failNext = false;
  const make = () => createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: () => undefined,
    setShotPrompts: () => undefined,
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({
      getModels: () => ({ video: { current: 'test-video-model', options: [{ id: 'test-video-model', label: 'Test Video Model', provider: 'test' }] } }),
      getFilmingOptions: () => ({ ...options }),
      setFilmingOptions: ({ autoRefine }: { autoRefine?: boolean }) => { if (typeof autoRefine === 'boolean') options.autoRefine = autoRefine; },
      generateShotVideo: async () => {
        seen.push(options.autoRefine);
        if (failNext) throw new Error('provider failed');
        state.shotPrompts = [{ ...(state.shotPrompts[0] as any), videoUrl: `data:video/mp4;base64,${seen.length}` }];
        return { detail: 'filmed' };
      },
    } as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const executor = make();
  // Off for this call: the clip is rendered with the refinement off, and the editor's setting (on) is back afterwards.
  const off = (await executor.project_generate_shot_videos({ shots: [1], autoRefine: false })) as { results: Array<{ ok: boolean }>; autoRefine?: boolean };
  assert.equal(off.results[0].ok, true);
  assert.equal(off.autoRefine, false);
  assert.deepEqual(seen, [false]);
  assert.equal(options.autoRefine, true);
  // Left out: the editor's setting is used and nothing is changed.
  const plain = (await executor.project_generate_shot_videos({ shots: [1] })) as { autoRefine?: boolean };
  assert.deepEqual(seen, [false, true]);
  assert.equal(plain.autoRefine, undefined);
  assert.equal(options.autoRefine, true);
  // The setting is put back even when the render fails.
  failNext = true;
  const failed = (await executor.project_generate_shot_videos({ shots: [1], autoRefine: false })) as { results: Array<{ ok: boolean; error?: string }> };
  assert.equal(failed.results[0].ok, false);
  assert.equal(options.autoRefine, true);
  // Asking for what is already set changes nothing.
  failNext = false;
  options.autoRefine = false;
  await executor.project_generate_shot_videos({ shots: [1], autoRefine: false });
  assert.equal(options.autoRefine, false);
});

test('project_generate_shot_videos: a clip that lands in the project a moment after the render returns still counts (APP-732)', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as any,
    references: [],
    shotPrompts: [{ shot: 1, prompt: '', description: '', characters: [], environment: null, imageUrl: 'data:image/png;base64,AAAA' } as any],
    sceneWall: null,
    projectPath: null,
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  let settles = 0;
  let landAt = Number.POSITIVE_INFINITY;
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: () => undefined,
    setShotPrompts: () => undefined,
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({
      getModels: () => ({ video: { current: 'test-video-model', options: [{ id: 'test-video-model', label: 'Test Video Model', provider: 'test' }] } }),
      generateShotVideo: async () => { settles = 0; return { detail: 'filmed' }; },
    } as any),
    // The editor's state update shows up a few settles after the render returns.
    settle: async () => {
      settles += 1;
      if (settles === landAt) state.shotPrompts = [{ ...(state.shotPrompts[0] as any), videoUrl: 'data:video/mp4;base64,NEW' }];
    },
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  landAt = 6;
  const late = (await executor.project_generate_shot_videos({ shots: [1] })) as { results: Array<{ ok: boolean; error?: string }> };
  assert.equal(late.results[0].ok, true, late.results[0].error);
  // A clip that never lands is still reported, after a bounded wait.
  state.shotPrompts = [{ ...(state.shotPrompts[0] as any), videoUrl: undefined }];
  landAt = Number.POSITIVE_INFINITY;
  const never = (await executor.project_generate_shot_videos({ shots: [1] })) as { results: Array<{ ok: boolean; error?: string }> };
  assert.equal(never.results[0].ok, false);
  assert.match(never.results[0].error || '', /No new video/);
});

test('upsertShots sets, changes and clears a shot film look override (APP-150)', () => {
  const base = [{ shot: 1, prompt: 'p', description: 'd', characters: [], environment: null }];
  const off = upsertShots(base, [{ shot: 1, filmLookOverride: { mode: 'off', reason: '  flashback ' } }]).shots[0];
  assert.deepEqual(off.filmLookOverride, { mode: 'off', reason: 'flashback' });
  const strength = upsertShots([off], [{ shot: 1, filmLookOverride: { mode: 'strength', intensity: 90 } }]).shots[0];
  assert.deepEqual(strength.filmLookOverride, { mode: 'strength', intensity: 90 });
  assert.equal(upsertShots([strength], [{ shot: 1, prompt: 'new' }]).shots[0].filmLookOverride?.intensity, 90, 'an edit of something else keeps the override');
  assert.equal(upsertShots([strength], [{ shot: 1, filmLookOverride: { mode: 'project' } }]).shots[0].filmLookOverride, undefined);
  assert.equal(upsertShots([strength], [{ shot: 1, filmLookOverride: null }]).shots[0].filmLookOverride, undefined);
  assert.throws(() => upsertShots(base, [{ shot: 1, filmLookOverride: { mode: 'strength' } }]), /filmLookOverride needs mode/);
  assert.throws(() => upsertShots(base, [{ shot: 1, filmLookOverride: { mode: 'dim' } }]), /filmLookOverride needs mode/);
});

test('project_check_film_look_drift measures the shot pictures and names the shots that stand out (APP-150)', async () => {
  const stats = (warmth: number, saturation: number) => ({ luma: 80, contrast: 50, warmth, saturation, corners: 1 });
  const byUrl: Record<string, ReturnType<typeof stats>> = {
    'u1': stats(70, 0.55), 'u2': stats(66, 0.53), 'u3': stats(72, 0.56), 'u4': stats(68, 0.54), 'u5': stats(1, 0.05),
  };
  const shot = (n: number, imageUrl?: string) => ({ shot: n, prompt: '', description: '', characters: [], environment: null, imageUrl });
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '', filmLook: { primaryId: 'amber', intensity: 60 } },
    references: [], shotPrompts: [shot(1, 'u1'), shot(2, 'u2'), shot(3, 'u3'), shot(4, 'u4'), shot(5, 'u5'), shot(6), shot(7, 'broken')],
    sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'script', activeWorkspace: 'PROJECT',
  };
  const make = (measure?: (url: string) => Promise<any>) => createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined, setReferences: () => undefined, setShotPrompts: () => undefined, setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => { throw new Error('not used'); },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    ...(measure ? { measureFrame: measure } : {}),
  });
  await assert.rejects(() => make().project_check_film_look_drift({}), /not available/);
  const measure = async (url: string) => { if (!byUrl[url]) throw new Error('unreadable'); return byUrl[url]; };
  const report = await make(measure).project_check_film_look_drift({}) as any;
  assert.equal(report.checked, 5, 'shot 6 has no picture and shot 7 cannot be read');
  assert.deepEqual(report.unreadable, [7]);
  assert.deepEqual(report.findings.map((f: any) => f.shot), [5]);
  assert.match(report.summary, /Shot 5: .*much less colourful than the rest/);
  assert.match(report.filmLook, /Amber/);
  assert.equal(report.stats.length, 5);
  const few = await make(measure).project_check_film_look_drift({ shots: [1, 2] }) as any;
  assert.equal(few.enough, false);
  assert.match(few.summary, /at least 4 are needed/);
});

test('the project agent can list the looks and choose a Script Generator Library style or one of its variations (APP-246)', async () => {
  const state: any = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [], shotPrompts: [], sceneWall: null, projectPath: null, projectName: 'Test', activePhase: 'script', activeWorkspace: 'PROJECT',
  };
  const library = {
    styles: [
      { id: 'VS-02', name: 'Two Style', group: 'Painted', summary: 'wet paint', line: 'wet paint look, thick strokes', avoid: 'neon, text', variationIds: ['dawn-pastel'], variationLines: { 'dawn-pastel': 'wet paint at dawn, pale pink sky' }, details: {}, suitsNiches: [], watchOut: '' },
      { id: 'VS-10', name: 'Ten Style', group: 'Night', summary: 'neon streets', line: 'neon night look', avoid: '', variationIds: [], details: {}, suitsNiches: [], watchOut: '' },
    ],
    variations: [{ id: 'dawn-pastel', name: 'Dawn Pastel', changes: 'Colours and light', words: 'pale dawn palette' }],
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: (update: any) => { state.storyBible = update(state.storyBible); },
    setReferences: (update: any) => { state.references = update(state.references); },
    setShotPrompts: (update: any) => { state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({} as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
    knownLookIds: async () => ['ink-wash', 'watercolor'],
    builtInLooks: async () => [{ id: 'ink-wash', label: 'Ink Wash', group: 'Painted' }, { id: 'watercolor', label: 'Watercolor', group: 'Painted' }],
    libraryLooks: async () => library,
  } as any);

  // The agent can see what it may choose from.
  const all = await executor.project_list_looks({}) as any;
  assert.deepEqual(all.builtIn.map((look: any) => look.id), ['ink-wash', 'watercolor']);
  assert.deepEqual(all.scriptGenerator.map((look: any) => look.id), ['sg-vs-02', 'sg-vs-10']);
  assert.equal(all.scriptGenerator[0].variations, 1);
  assert.deepEqual((await executor.project_list_looks({ query: 'wash' }) as any).builtIn, [{ id: 'ink-wash', name: 'Ink Wash', group: 'Painted' }]);
  assert.deepEqual((await executor.project_list_looks({ query: 'wash' }) as any).scriptGenerator, []);
  const detail = await executor.project_list_looks({ style: 'VS-02' }) as any;
  assert.deepEqual(detail.variationsOf.variations, [{ id: 'sg-vs-02--dawn-pastel', name: 'Dawn Pastel', changes: 'Colours and light' }]);

  // A built-in look stays as it is; a Library style by Library id and a variation by id become looks of the project.
  const first = await executor.project_update_world({ lookStyleIds: ['ink-wash', 'VS-02', 'sg-vs-02--dawn-pastel'] }) as any;
  assert.equal(first.warning, undefined, 'nothing left unknown');
  assert.deepEqual(first.libraryLooksAdded, ['Two Style', 'Two Style - Dawn Pastel']);
  const world = state.storyBible.worldbuilding;
  assert.deepEqual(world.lookStyleIds, ['ink-wash', 'sg-vs-02', 'sg-vs-02--dawn-pastel']);
  assert.deepEqual(world.customLooks.map((look: any) => look.id), ['sg-vs-02', 'sg-vs-02--dawn-pastel']);
  assert.equal(world.customLooks[0].prompt, 'wet paint look, thick strokes');
  assert.equal(world.customLooks[0].avoid, 'neon, text', 'the style\'s keep-out line travels with the copy');
  assert.equal(world.customLooks[1].prompt, 'wet paint at dawn, pale pink sky');
  assert.equal(world.customLooks[1].avoid, 'neon, text');

  // Naming the same style again (by name) uses the copy already in the project and adds nothing.
  const again = await executor.project_update_world({ lookStyleIds: ['Two Style'] }) as any;
  assert.equal(again.libraryLooksAdded, undefined);
  assert.deepEqual(state.storyBible.worldbuilding.lookStyleIds, ['sg-vs-02']);
  assert.equal(state.storyBible.worldbuilding.customLooks.length, 2);

  // A name that is neither built in nor in the Library is still reported.
  const bad = await executor.project_update_world({ lookStyleIds: ['sg-vs-02', 'no-such-look'] }) as any;
  assert.deepEqual(bad.unknownLookIds, ['no-such-look']);
});

test('upsertShots accepts composition, weather and numeric lens fields; words are snapped to ids; conflicts and unknown words are reported (Release 2)', () => {
  const result = upsertShots([], [
    { shot: 1, prompt: 'A face', shotTypePresetId: 'closeup', lensPresetId: '8mm Fisheye', compositionPresetId: 'Thirds', weatherPresetId: 'drizzle', focalLengthMm: 5000, apertureStop: 1.8 },
    { shot: 2, prompt: 'A pan', weatherPresetId: 'rain-ish', compositionPresetId: 'symmetrical', shotTypePresetId: 'dutch' },
  ]);
  const [one, two] = result.shots;
  assert.equal(one.compositionPresetId, 'rule_of_thirds', 'an alias becomes the id');
  assert.equal(one.weatherPresetId, 'light_rain');
  assert.equal(one.focalLengthMm, 800, 'a too-large focal length is clamped');
  assert.equal(one.apertureStop, 1.8);
  assert.equal(two.weatherPresetId, undefined, 'an unknown word is not stored as if it were an id');
  assert.ok(result.warnings.some((w) => /weatherPresetId "rain-ish" matches no preset/.test(w)));
  assert.ok(result.warnings.some((w) => /Shot 1: A fisheye lens stretches a face/.test(w)), 'a conflict is reported');
  assert.ok(result.warnings.some((w) => /Shot 2: A tilted \(Dutch\) frame breaks symmetry/.test(w)));
});

test('project_delete_shots still deletes when the restore point cannot be made (no desktop app here) (audit D-026)', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [],
    shotPrompts: [
      { shot: 1, prompt: '', description: '', characters: [], environment: null },
      { shot: 2, prompt: '', description: '', characters: [], environment: null },
    ],
    sceneWall: null,
    projectPath: '/tmp/some-project',
    projectName: 'Test',
    activePhase: 'script',
    activeWorkspace: 'PROJECT',
  };
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined,
    setReferences: (update) => { state.references = update(state.references); },
    setShotPrompts: (update) => { state.shotPrompts = update(state.shotPrompts); },
    setSceneWall: () => undefined,
    openPhase: async () => undefined,
    automation: async () => ({} as any),
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined,
    openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const result = await executor.project_delete_shots({ shots: [1] }) as any;
  assert.equal(result.ok, true);
  assert.deepEqual(state.shotPrompts.map((shot) => shot.shot), [2]);
});

test('upsertShots sets, clears and refuses a shot videoResolution (plan 54)', () => {
  const base: ShotPrompt[] = [{ shot: 1, prompt: 'a lamp', description: 'a lamp' } as ShotPrompt];
  const set = upsertShots(base, [{ shot: 1, videoResolution: '1080p' }]);
  assert.equal(set.shots[0].videoResolution, '1080p');
  assert.deepEqual(set.warnings, []);
  assert.equal(upsertShots(set.shots, [{ shot: 1, videoResolution: '' }]).shots[0].videoResolution, undefined, 'empty follows the project');
  assert.equal(upsertShots(set.shots, [{ shot: 1, videoResolution: null }]).shots[0].videoResolution, undefined, 'null follows the project');
  const bad = upsertShots(set.shots, [{ shot: 1, videoResolution: '8K' }]);
  assert.equal(bad.shots[0].videoResolution, '1080p', 'a wrong size leaves the old one');
  assert.ok(bad.warnings.some((line) => /videoResolution "8K"/.test(line)));
  assert.equal(upsertShots(set.shots, [{ shot: 1, prompt: 'a lamp at night' }]).shots[0].videoResolution, '1080p', 'an edit that does not mention the size keeps it');
});

test('project_review_videos reports takes as 1-based versions and the best take with its reason', async () => {
  const state: ProjectAgentState = {
    storyBible: { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
    references: [],
    shotPrompts: [{ shot: 4, prompt: 'Gala', description: 'Nora crosses the gala', characters: ['Nora'], environment: null, videoUrl: 'v1.mp4', videoVersions: ['v1.mp4', 'v2.mp4'] }],
    projectPath: null, projectName: 'Test', activePhase: 'filming', activeWorkspace: 'PROJECT',
  };
  const calls: unknown[] = [];
  const takeReview = (videoUrl: string, score: number) => ({
    videoUrl, score, verdict: score >= 8 ? 'keep' as const : 'reshoot' as const, frozenBackground: score < 6, summary: `take ${videoUrl}`,
    scores: { visualQuality: score, animation: score, cameraMotion: null, backgroundMotion: score, consistency: score, lipSync: null, audio: null },
    issues: score < 6 ? [{ category: 'background' as const, severity: 'high' as const, message: 'Guests frozen.', timestamp: '00:02' }] : [],
    reviewedAt: 'now',
  });
  const executor = createProjectAgentExecutor({
    getState: () => state,
    setStoryBible: () => undefined, setReferences: () => undefined, setShotPrompts: () => undefined,
    openPhase: async () => undefined,
    automation: async (phase) => {
      assert.equal(phase, 'filming');
      return { reviewVideos: async (payload: unknown) => {
        calls.push(payload);
        return [{
          shot: 4, takes: ['v1.mp4', 'v2.mp4'], reviews: [takeReview('v1.mp4', 4.5), takeReview('v2.mp4', 8.6)], selectedVideoUrl: 'v1.mp4',
          comparison: { bestVideoUrl: 'v2.mp4', reason: 'The crowd moves.', decidedBy: 'comparison' as const, comparedAt: 'now', ranking: [{ videoUrl: 'v2.mp4', rank: 1, reason: 'alive' }, { videoUrl: 'v1.mp4', rank: 2, reason: 'frozen' }] },
        }, { shot: 9, error: 'No shot 9.' }];
      } } as any;
    },
    settle: async () => undefined,
    saveProject: async () => ({ folderPath: '/tmp/x', savedAt: 'now', name: 'Test' }),
    saveProjectAs: async () => ({ folderPath: '/tmp/y', savedAt: 'now', name: 'Test' }),
    newProject: async () => undefined, openProject: async () => undefined,
    loadImage: async () => ({ base64: '', mimeType: 'image/jpeg' }),
  });
  const result = await executor.project_review_videos({ shots: [4, 9], compareVersions: true, wait: true }) as any;
  assert.equal((calls[0] as any).compareVersions, true);
  assert.equal((calls[0] as any).selectBest, false);
  const [shot4, shot9] = result.reviews;
  assert.equal(shot4.selectedTake, 1);
  assert.deepEqual(shot4.takes.map((take: any) => [take.take, take.score]), [[1, 4.5], [2, 8.6]]);
  assert.equal(shot4.takes[0].frozenBackground, true);
  assert.deepEqual(shot4.takes[0].issues, ['[high] 00:02 background: Guests frozen.']);
  assert.equal(shot4.takes[1].scores.lipSync, null);
  assert.deepEqual(shot4.best, { take: 2, reason: 'The crowd moves.', decidedBy: 'comparison', ranking: ['v2: alive', 'v1: frozen'] });
  assert.deepEqual(shot9, { shot: 9, error: 'No shot 9.' });
});

test('the finishing tools answer a check at once and run as a job only when asked without wait (so the Autonomous run reads real answers)', async () => {
  const { withBackgroundJobs } = await import('./projectAgentTools.ts');
  const calls: unknown[] = [];
  const tools = withBackgroundJobs({
    project_record_narration: async (args: any) => { calls.push(args); return { pending: args.check ? 2 : 0, detail: 'ok' }; },
  }, () => []);
  assert.deepEqual(await tools.project_record_narration({ check: true }), { pending: 2, detail: 'ok' }, 'a check is never a background job');
  assert.deepEqual(await tools.project_record_narration({ wait: true }), { pending: 0, detail: 'ok' }, 'wait: true returns the result');
  const background = await tools.project_record_narration({}) as any;
  assert.equal(background.status, 'running', 'an agent that does not wait gets a job to poll');
});

test('"most items per batch" counts the shots of one request, and what the caller already made', async () => {
  const settings = JSON.stringify({ maxItemsPerRun: 2, maxItemsPerSession: 0, maxCost: 0 });
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => (key === 'spend_guard_v1' ? settings : null), setItem: () => {} } });
  try {
    const made: number[] = [];
    const shots = [1, 2, 3].map((shot) => ({ shot }) as { shot: number; imageUrl?: string });
    const tools = createProjectAgentExecutor({
      getState: () => ({ shotPrompts: shots }) as unknown as ProjectAgentState,
      settle: async () => {},
      automation: async () => ({
        getModels: () => ({ image: { current: 'm', options: [] } }),
        generateShotImage: async ({ shot }: { shot: number }) => { made.push(shot); shots[shot - 1] = { shot, imageUrl: `f${shot}` }; return { detail: '' }; },
      }),
    } as unknown as Parameters<typeof createProjectAgentExecutor>[0]);
    const first = await tools.project_generate_shot_images({ shots: [1, 2, 3], wait: true }) as { results: Array<{ ok: boolean; error?: string }>; submitted: number };
    assert.deepEqual(made, [1, 2]);
    assert.equal(first.submitted, 2);
    assert.match(first.results[2].error || '', /limit of 2 paid items/);
    await tools.project_generate_shot_images({ shots: [3], wait: true, __runItems: 2 });
    assert.deepEqual(made, [1, 2]);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
