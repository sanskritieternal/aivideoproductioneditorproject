import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampMireloVariants,
  mireloQuestion,
  mireloRangeForClip,
  pickedFileMimeType,
  runPaidFalSound,
  samAudioQuestion,
  toFalSource,
  type PaidFalDeps,
} from './falSoundRuns.ts';

test('the Mirelo range follows the clip trim and stays within 1-10 s', () => {
  assert.deepEqual(mireloRangeForClip({ start: 4, end: 10, sourceIn: 2, sourceOut: 8 }), { startOffset: 2, clipSeconds: 6, duration: 6 });
  assert.deepEqual(mireloRangeForClip({ start: 0, end: 30 }), { startOffset: 0, clipSeconds: 30, duration: 10 });
  assert.equal(mireloRangeForClip({ start: 0, end: 0.4 }).duration, 1);
  assert.equal(clampMireloVariants(0), 1);
  assert.equal(clampMireloVariants(99), 4);
  assert.equal(clampMireloVariants(Number.NaN), 2);
});

test('public addresses go as they are; local sources are read, and a video keeps a video type', async () => {
  const read = async () => ({ base64: 'AA==', mimeType: 'application/octet-stream' });
  assert.equal(await toFalSource('https://example.com/a.mp4', read, 'video'), 'https://example.com/a.mp4');
  assert.deepEqual(await toFalSource('file:///c/a.mp4', read, 'video'), { base64: 'AA==', mimeType: 'video/mp4' });
  assert.deepEqual(await toFalSource('blob:app/1', read, 'audio-or-video'), { base64: 'AA==', mimeType: 'application/octet-stream' });
  assert.equal(pickedFileMimeType({ type: '', name: 'take.mkv' }), 'video/mp4');
  assert.equal(pickedFileMimeType({ type: '', name: 'take.bin' }), 'audio/wav');
  assert.equal(pickedFileMimeType({ type: 'audio/flac', name: 'x' }), 'audio/flac');
});

test('the questions name the source and say that credits are spent', () => {
  assert.match(mireloQuestion({ clipName: 'shot.mp4', startOffset: 1, duration: 5, variants: 3 }).message, /shot\.mp4.*3 variants of 5 s[\s\S]*credits/);
  assert.match(samAudioQuestion({ sourceName: 'mix.wav', prompt: 'music', includeResidual: true }).message, /mix\.wav.*music.*second track[\s\S]*credits/);
});

const deps = (log: string[], patch: Partial<PaidFalDeps> = {}): PaidFalDeps => ({
  hasAccess: async () => true,
  checkSpend: () => ({ ok: true }),
  confirm: async () => { log.push('confirm'); return true; },
  recordSpend: () => { log.push('record'); },
  ...patch,
});
const question = { title: 't', message: 'm' };

test('no key, a reached limit or a no each stop before the run', async () => {
  const cases: Array<[Partial<PaidFalDeps>, RegExp]> = [
    [{ hasAccess: async () => false }, /fal API key/],
    [{ checkSpend: () => ({ ok: false, reason: 'limit reached' }) }, /limit reached/],
    [{ confirm: async () => false }, /Cancelled/],
  ];
  for (const [patch, expected] of cases) {
    const log: string[] = [];
    const outcome = await runPaidFalSound(deps(log, patch), question, async () => { log.push('run'); return 1; });
    assert.match(outcome.stopped ?? '', expected);
    assert.ok(!log.includes('run') && !log.includes('record'));
  }
});

test('a job already running at fal is fetched without asking or counting again (APP-412)', async () => {
  const log: string[] = [];
  const pickUp = { isRunning: async () => true, announce: () => { log.push('announce'); } };
  const outcome = await runPaidFalSound(deps(log, { checkSpend: () => ({ ok: false, reason: 'limit reached' }) }), question, async () => { log.push('run'); return 3; }, pickUp);
  assert.equal(outcome.value, 3);
  assert.deepEqual(log, ['announce', 'run']);
  for (const isRunning of [async () => false, async () => { throw new Error('unreadable'); }]) {
    const fresh: string[] = [];
    await runPaidFalSound(deps(fresh), question, async () => { fresh.push('run'); return 1; }, { isRunning, announce: () => { fresh.push('announce'); } });
    assert.deepEqual(fresh, ['confirm', 'run', 'record']);
  }
});

test('a confirmed run is counted once, after it, also when it fails', async () => {
  const log: string[] = [];
  const outcome = await runPaidFalSound(deps(log), question, async () => { log.push('run'); return 7; });
  assert.equal(outcome.value, 7);
  assert.deepEqual(log, ['confirm', 'run', 'record']);
  const failed: string[] = [];
  await assert.rejects(runPaidFalSound(deps(failed), question, async () => { throw new Error('boom'); }), /boom/);
  assert.deepEqual(failed, ['confirm', 'record']);
});
