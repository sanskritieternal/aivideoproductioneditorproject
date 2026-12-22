import assert from 'node:assert/strict';
import test from 'node:test';
import { SOUND_EFFECT_MODEL, buildSoundEffectBody, generateSoundEffect } from './elevenLabsSoundEffects.ts';

test('the length is kept between 0.5 and 30 seconds, and left out when it is not known', () => {
  assert.equal(buildSoundEffectBody('rain', 90).duration_seconds, 30);
  assert.equal(buildSoundEffectBody('rain', 0.1).duration_seconds, 0.5);
  assert.equal('duration_seconds' in buildSoundEffectBody('rain'), false);
  assert.equal(buildSoundEffectBody('rain', 20, true).loop, true);
  assert.equal('loop' in buildSoundEffectBody('rain', 20, false), false);
  assert.throws(() => buildSoundEffectBody('  '), /Describe the sound/);
});

test('one request goes to the sound effect model, and the real length is saved and counted', async () => {
  const calls: Array<{ url: string; body: any; headers: any }> = []; const used: any[] = [];
  const item = await generateSoundEffect('door slam', { duration: 6 }, {
    apiKey: 'test', toUrl: () => 'blob:x', measure: async () => 5.5, record: (entry) => { used.push(entry); },
    fetch: (async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers }); return new Response(new Blob(['x']), { status: 200 }); }) as unknown as typeof fetch,
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/v1\/sound-generation\?/);
  assert.deepEqual(calls[0].body, { text: 'door slam', model_id: SOUND_EFFECT_MODEL, duration_seconds: 6 });
  assert.equal(item.duration, 5.5);
  assert.equal(item.prompt, 'door slam', 'saved, so the sound can be found by its description');
  assert.equal(used[0].units, 5.5 / 60);
});

test('no key and a refusal are said in plain words, and nothing is counted', async () => {
  await assert.rejects(generateSoundEffect('x', {}, { apiKey: '' }), /Add your ElevenLabs key/);
  const used: any[] = [];
  await assert.rejects(generateSoundEffect('x', {}, { apiKey: 'k', record: (entry) => { used.push(entry); }, fetch: (async () => new Response('{"detail":{"message":"quota"}}', { status: 401 })) as unknown as typeof fetch }), /HTTP 401.*quota/);
  assert.equal(used.length, 0);
});
