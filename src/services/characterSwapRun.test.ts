import test from 'node:test';
import assert from 'node:assert/strict';
import { runCharacterSwap, type SwapDeps, type SwapRequest } from './characterSwapRun.ts';

const fake = (over: Partial<SwapDeps> = {}) => {
  const log: string[] = [];
  const inputs: Array<Record<string, unknown>> = [];
  const deps: SwapDeps = {
    load: async (url) => { log.push(`load ${url}`); return new Blob([url]); },
    toBytes: async (blob) => ({ data: await blob.text(), mimeType: 'video/mp4' }),
    toBlob: ({ data }) => new Blob([data]),
    upload: async (blob, name) => { log.push(`upload ${name}`); return `fal:${await blob.text()}`; },
    run: async (_endpoint, input) => { log.push('run'); inputs.push(input); return `made-${inputs.length}`; },
    cut: async ({ start, seconds }) => { log.push(`cut ${start} ${seconds}`); return { ok: true, data: `${start}+${seconds}` }; },
    join: async ({ clips, soundFrom }) => { log.push(`join ${clips.map((clip) => `${clip.data}:${clip.seconds}`).join(' ')} sound ${soundFrom.data}`); return { ok: true, data: 'joined' }; },
    keep: () => 'blob:result',
    record: ((entry: { units?: number }) => { log.push(`pay ${entry.units}`); }) as SwapDeps['record'],
    ...over,
  };
  return { deps, log, inputs };
};
const request = (over: Partial<SwapRequest> = {}): SwapRequest => ({
  source: { name: 'walk.mp4', url: 'film', start: 2, seconds: 20, mediaId: 'm1' }, people: [{ name: 'Mira', imageUrl: 'mira' }], modelId: 'h3-recast', resolution: '768P',
  prompt: '', pieces: [{ start: 0, seconds: 12 }, { start: 12, seconds: 8 }], cuts: [12], consent: { basis: 'synthetic', at: 'now' }, ...over,
});

test('a long clip is cut first, made part by part and joined with its own lengths and sound', async () => {
  const { deps, log, inputs } = fake();
  const item = await runCharacterSwap(request(), deps);
  assert.ok(log.indexOf('cut 14 8') < log.indexOf('upload character'), 'everything is cut before anything is sent');
  assert.ok(log.includes('join made-1:12 made-2:8 sound 2+20'));
  assert.deepEqual(log.filter((line) => line.startsWith('pay')), ['pay 12', 'pay 8']);
  assert.deepEqual(inputs[0].reference_image_urls, ['fal:mira']);
  assert.equal(item.duration, 20);
  assert.equal(item.name, 'walk (Mira).mp4');
  assert.equal(item.aiChange?.kind, 'character-swap');
  assert.equal(item.aiChange?.sourceMediaId, 'm1');
});

test('nothing is sent when a part cannot be cut, or when the app cannot cut or join', async () => {
  const broken = fake({ cut: async () => ({ ok: false, error: 'bad file' }) });
  await assert.rejects(runCharacterSwap(request(), broken.deps), /bad file/);
  assert.ok(!broken.log.some((line) => /upload|run/.test(line)));
  const web = fake({ cut: undefined, join: undefined });
  await assert.rejects(runCharacterSwap(request(), web.deps), /desktop app/);
  assert.equal(web.log.length, 0);
});

test('in a browser a whole short clip still works, with the sound the model returns', async () => {
  const { deps, log } = fake({ cut: undefined, join: undefined });
  await runCharacterSwap(request({ source: { name: 'a.mp4', url: 'film', start: 0, seconds: 8 }, pieces: [{ start: 0, seconds: 8 }], cuts: [] }), deps);
  assert.ok(!log.some((line) => /cut|join/.test(line)));
});

test('a later part that fails says what was already paid', async () => {
  let runs = 0;
  const { deps } = fake({ run: async () => { runs += 1; if (runs === 2) throw new Error('busy.'); return 'made'; } });
  await assert.rejects(runCharacterSwap(request(), deps), /Part 2 of 2 failed: busy\. The 1 part before it was already paid/);
});
