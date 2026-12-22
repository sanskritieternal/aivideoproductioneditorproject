import test from 'node:test';
import assert from 'node:assert/strict';
import { createClippingStore, type ClippingDeps } from './clippingStore.ts';
import { cleanDraft, clipsToCsv, summariseClipping, type ClippingDraft } from './clipDraft.ts';
import { checkClipJob, clipCaptions, clipFilter, exportKey, jobForClip, progressSeconds } from './clipExport.ts';
import { PLANTED, syntheticTalk } from './syntheticTalk.ts';

const HOUR = 3600;
const talk = syntheticTalk(HOUR);
const SOURCE = { path: 'C:/v/talk #1.mp4', name: 'talk #1.mp4', size: 10, duration: HOUR, width: 1920, height: 1080, fps: 25 };

const REPLY = (from: number, to: number) => JSON.stringify({ moments: PLANTED.filter((entry) => entry.at > from && entry.at < to).map((entry, i) => ({ start: entry.at + 40, end: entry.at + 60, opening: entry.text.split(' ').slice(0, 5).join(' '), closing: entry.text.split(' ').slice(-5).join(' '), score: 90 - i, title: entry.text.split('.')[0], reason: 'It opens strongly.' })) });

const setup = (patch: Partial<ClippingDeps> = {}) => {
  const disk = new Map<string, ClippingDraft>();
  const calls = { audio: [] as number[], text: 0, pictures: 0, spend: [] as string[], exported: [] as string[], cuts: 0, tasks: [] as string[] };
  let ids = 0;
  const deps: ClippingDeps = {
    audioPart: async ({ start }) => { calls.audio.push(start); return { base64: String(start), mimeType: 'audio/flac' }; },
    transcribe: async (audio) => {
      const start = Number(audio.base64);
      return { transcript: '', languageCode: 'en', provider: 'test', modelId: 'test-ears', words: talk.filter((word) => word.start >= start && word.end <= start + audio.durationSeconds).map((word) => ({ ...word, start: word.start - start, end: word.end - start })) };
    },
    transcribeAtOnce: () => 3,
    askText: async (prompt) => { calls.text += 1; const times = [...prompt.matchAll(/^\[(\d+\.\d)-/gm)].map((match) => Number(match[1])); return REPLY(times[0], times.at(-1)!); },
    readPictures: async (prompt, pictures) => { calls.pictures += 1; return JSON.stringify({ shots: pictures.map((_, i) => ({ picture: i + 1, x: 25, y: 40 })) }); },
    extractFrames: async (_path, times) => times.map((time) => ({ time, base64: 'AA', mimeType: 'image/jpeg' })),
    detectCuts: async () => { calls.cuts += 1; return [100, PLANTED[0].at + 6, 2000]; },
    cancelCuts: () => undefined,
    chooseFolder: async () => 'C:/out',
    exportClip: async ({ name, job }, onProgress) => { checkClipJob(job, HOUR); onProgress(1); calls.exported.push(name); return { path: `C:/out/${name}.mp4`, seconds: job.end - job.start }; },
    cancelExport: () => undefined,
    drafts: {
      list: async () => [...disk.values()].map(summariseClipping).sort((a, b) => b.savedAt - a.savedAt),
      save: async (draft) => { disk.set(draft.id, JSON.parse(JSON.stringify({ ...draft, savedAt: Date.now() }))); },
      read: async (id) => disk.get(id) ?? null,
      remove: async (id) => { disk.delete(id); },
    },
    spend: (what) => { calls.spend.push(what); },
    startTask: ({ label }) => { calls.tasks.push(label); return { update: () => undefined, complete: () => undefined, fail: () => undefined, cancel: () => undefined }; },
    newId: () => `job-${String(ids += 1).padStart(4, '0')}`,
    ...patch,
  };
  return { deps, calls, disk, store: createClippingStore(deps, { saveDelayMs: 1 }) };
};

test('an hour goes from the video to ranked clips, and to files', async () => {
  const { store, calls } = setup();
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  const state = store.getState();
  assert.equal(state.error, '');
  assert.equal(store.derive().words.length, talk.length);
  assert.equal(calls.audio.length, 13);
  assert.equal(calls.spend.filter((what) => what === 'transcription').length, 13);
  assert.equal(calls.spend.filter((what) => what === 'text').length, calls.text);
  assert.equal(state.clips.length, 3);
  assert.match(state.clips[0].title, /./);
  assert.deepEqual(state.languages, ['en']);
  assert.match(state.notice, /3 moments found/);
  await assert.rejects(store.actions.exportClips([]), /Approve a clip first/);
  store.actions.setStatus(state.clips[0].id, 'approved');
  store.actions.setStatus(state.clips[1].id, 'approved');
  const approved = store.getState().clips.filter((clip) => clip.status === 'approved').map((clip) => clip.id);
  const done = await store.actions.exportClips(approved);
  assert.equal(done.length, 2);
  assert.ok(store.actions.isExported(store.getState().clips[0]));
  assert.match(calls.exported[0], /^talk #1 01 /);
  // Unchanged clips are not written again; a changed one is.
  store.actions.setCaptions(approved[0], false);
  assert.equal(store.actions.isExported(store.getState().clips[0]), false);
  await store.actions.exportClips(approved);
  assert.equal(calls.exported.length, 3);
});

test('a failed part stops the run with its time, and the next press asks only for what is missing', async () => {
  let broken = true;
  const { store, calls } = setup({ transcribeAtOnce: () => 1 });
  const fine = setup().deps.transcribe;
  const { store: second, calls: secondCalls } = setup({ transcribeAtOnce: () => 1, transcribe: async (audio) => { if (broken && Number(audio.base64) > 800) throw new Error('quota reached'); return fine(audio); } });
  void store; void calls;
  await second.actions.openSource(SOURCE);
  assert.equal(await second.actions.find(), false);
  assert.match(second.getState().error, /from 14:36 .*quota reached/);
  assert.equal(second.getState().parts.filter(Boolean).length, 3);
  assert.equal(secondCalls.audio.length, 4);
  broken = false;
  assert.equal(await second.actions.find(), true);
  assert.equal(secondCalls.audio.length, 14, 'only the missing ten were asked for');
  assert.equal(second.getState().clips.length, 3);
});

test('a part without speech is an answer; a whole video without speech is said so', async () => {
  const { store } = setup({ transcribe: async () => { throw new Error('ElevenLabs transcription returned no spoken words.'); } });
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  assert.match(store.getState().error, /No speech was heard/);
  assert.equal(store.getState().parts.every(Boolean), true);
});

test('Stop keeps what was paid for and starts nothing new', async () => {
  const holder: { stop?: () => void } = {};
  let count = 0;
  const fine = setup().deps.transcribe;
  const { store, calls } = setup({ transcribeAtOnce: () => 1, transcribe: async (audio) => { count += 1; if (count === 2) holder.stop!(); return fine(audio); } });
  holder.stop = store.actions.stop;
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  assert.match(store.getState().notice, /Stopped/);
  assert.equal(store.getState().busy, null);
  assert.equal(calls.audio.length, 2);
  assert.equal(store.getState().parts.filter(Boolean).length, 2);
  assert.equal(calls.text, 0);
});

test('the spending limit stops the run before the request', async () => {
  let asked = 0;
  const { store } = setup({ spend: () => { throw new Error('The limit of 5 items is reached.'); }, transcribe: async () => { asked += 1; return { transcript: '', words: [], provider: '', modelId: '' }; } });
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  assert.match(store.getState().error, /limit of 5 items/);
  assert.equal(asked, 0);
});

test('times only: no cuts, no pictures; the clips can get them later', async () => {
  let frames = 0;
  const { store, calls } = setup({ extractFrames: async (_path, times) => { frames += 1; return times.map((time) => ({ time, base64: 'AA', mimeType: 'image/jpeg' })); } });
  await store.actions.openSource(SOURCE);
  store.actions.setSettings({ timesOnly: true });
  await store.actions.find();
  assert.equal(calls.cuts, 0);
  assert.equal(frames, 0);
  const csv = clipsToCsv(store.getState().clips).split('\r\n');
  assert.equal(csv.length, 4);
  assert.match(csv[1], /^00:\d\d:\d\d\.\d{3},00:/);
  await store.actions.addPictures();
  assert.equal(calls.cuts, 1);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(frames, 1);
  assert.equal(store.getState().settings.timesOnly, false);
});

test('work is there again after a restart, without a new request', async () => {
  const first = setup();
  await first.store.actions.openSource(SOURCE);
  await first.store.actions.find();
  first.store.actions.setStatus(first.store.getState().clips[0].id, 'approved');
  first.store.actions.setCrop(first.store.getState().clips[0].id, first.store.getState().clips[0].start + 1, { x: 0.3, y: 0.5 });
  await first.store.saveNow();
  const again = createClippingStore({ ...setup().deps, drafts: first.deps.drafts });
  await again.actions.start();
  assert.equal(again.getState().source?.name, SOURCE.name);
  assert.deepEqual(again.getState().clips, first.store.getState().clips);
  assert.deepEqual(again.derive().words, first.store.derive().words);
  // The same file, chosen by hand, opens the same work.
  await again.actions.close();
  assert.equal(again.getState().source, null);
  await again.actions.openSource(SOURCE);
  assert.equal(again.getState().clips.length, 3);
  await again.actions.removeSaved(again.getState().id);
  assert.equal(again.getState().saved.length, 0);
});

test('another run keeps approved clips and asks the model again', async () => {
  const { store, calls } = setup();
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  const text = calls.text;
  const id = store.getState().clips[1].id;
  store.actions.setStatus(id, 'approved');
  await store.actions.find();
  assert.equal(calls.audio.length, 13, 'the words are not paid for twice');
  assert.equal(calls.text, text * 2);
  assert.equal(store.getState().clips.find((clip) => clip.id === id)?.status, 'approved');
});

test('the speaker suggestion fills only shots without a position', async () => {
  const { store, calls } = setup();
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  const clip = store.getState().clips.find((entry) => entry.start < PLANTED[0].at + 6 && entry.end > PLANTED[0].at + 6)!;
  assert.equal(store.actions.shots(clip.id).length, 2);
  store.actions.setCrop(clip.id, clip.start, { x: 0.8, y: 0.5 });
  assert.equal(store.actions.openShots([clip.id]), 1);
  await store.actions.suggestCrop([clip.id]);
  const crop = store.getState().clips.find((entry) => entry.id === clip.id)!.crop;
  assert.deepEqual(crop.map(({ x, source }) => [x, source]), [[0.8, 'manual'], [0.25, 'suggested']]);
  assert.equal(calls.pictures, 1);
  await store.actions.suggestCrop([clip.id]);
  assert.equal(calls.pictures, 1, 'nothing left to ask');
});

test('a found place becomes a clip once', async () => {
  const { store } = setup();
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  const before = store.getState().clips.length;
  const found = store.actions.search('hammer music planet');
  assert.ok(found.length);
  store.actions.addFound(found[0]);
  store.actions.addFound(found[0]);
  assert.equal(store.getState().clips.length, before + 1);
  await store.actions.ask('she loses everything');
  assert.equal(store.getState().found!.length, 3);
});

test('damaged saved work is cleaned or refused', () => {
  assert.equal(cleanDraft(null), null);
  assert.equal(cleanDraft({ version: 1, id: '../x', source: SOURCE }), null);
  const draft = cleanDraft({ version: 1, id: 'abc-1', source: SOURCE, settings: { count: 900, shape: 'round', maxSeconds: 4, minSeconds: 2 }, parts: [[{ text: 'a', start: 0, end: 1 }, { text: 3 }]], clips: [{ id: 'c', first: 0, last: 0, start: 0, end: 20 }, { id: 'd', first: 0, last: 99, start: 0, end: 20 }, 5], proposals: [[{ start: 1 }], 'x'], cuts: [1, 'b'] })!;
  assert.deepEqual({ count: draft.settings.count, shape: draft.settings.shape, min: draft.settings.minSeconds, max: draft.settings.maxSeconds }, { count: 20, shape: '9:16', min: 15, max: 20 });
  assert.equal(draft.parts.length, 13);
  assert.equal(draft.parts[0]!.length, 1);
  assert.deepEqual(draft.clips.map((clip) => clip.id), ['c']);
  assert.deepEqual(draft.cuts, [1]);
  assert.equal(draft.proposals[0]![0].opening, '');
});

test('the export job: words of the clip on its own time, checked values only, and a key that changes with the look', async () => {
  const { store } = setup();
  await store.actions.openSource(SOURCE);
  await store.actions.find();
  const { clips, cuts, settings } = store.getState();
  const job = jobForClip(clips[0], store.derive().words, cuts ?? [], settings);
  assert.ok(job.captions!.words[0].start >= 0 && job.captions!.words.at(-1)!.end <= clips[0].end - clips[0].start);
  assert.match(clipCaptions(checkClipJob(job))!, /PlayResX: 1080[\s\S]*Dialogue:/);
  assert.notEqual(exportKey(job), exportKey({ ...job, shape: '1:1' }));
  assert.match(clipFilter(checkClipJob(job)), /^scale=.*crop=1080:1920:x='/);
  assert.throws(() => checkClipJob({ ...job, shape: '9:16;movie=x' }), /shape/);
  assert.throws(() => checkClipJob({ ...job, start: 5, end: 500 }), /at most 90/);
  assert.throws(() => checkClipJob({ ...job, start: 'x' }), /not valid/);
  assert.equal(progressSeconds('out_time_us=1500000'), 1.5);
  assert.equal(progressSeconds('speed=2x'), null);
});
