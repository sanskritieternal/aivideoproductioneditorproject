import test from 'node:test';
import assert from 'node:assert/strict';
import { SARVAM_VOICES, joinWavs, sarvamBody, sarvamLanguage, speakWithSarvam, splitForSarvam } from './sarvamVoice.ts';
import { dialogueParts, dialogueProblem, speakDialogue } from './elevenDialogue.ts';
import { speechModelFor } from './elevenLabsModels.ts';

/** A tiny WAV with an extra chunk before the sound. */
const wav = (samples: number[]) => {
  const bytes = new Uint8Array(12 + 24 + 12 + 8 + samples.length);
  const view = new DataView(bytes.buffer);
  const put = (at: number, text: string) => [...text].forEach((letter, index) => { bytes[at + index] = letter.charCodeAt(0); });
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVE');
  put(12, 'fmt '); view.setUint32(16, 16, true);
  put(36, 'LIST'); view.setUint32(40, 4, true);
  put(48, 'data'); view.setUint32(52, samples.length, true);
  bytes.set(samples, 56);
  return bytes;
};
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

test('the language comes from the letters of the text', () => {
  assert.equal(sarvamLanguage('કેમ છો? મજામાં.'), 'gu-IN');
  assert.equal(sarvamLanguage('आप कैसे हैं?'), 'hi-IN');
  assert.equal(sarvamLanguage('तू कसा आहे?'), 'mr-IN');
  assert.equal(sarvamLanguage('நலமா?'), 'ta-IN');
  assert.equal(sarvamLanguage('मेरा नया phone बहुत अच्छा है'), 'hi-IN');
  assert.equal(sarvamLanguage('Good morning, everyone.'), 'en-IN');
  assert.equal(sarvamLanguage('おはようございます、みなさん'), null);
});

test('a long text is cut at sentence ends and nothing is lost', () => {
  const text = Array.from({ length: 40 }, (_, i) => `यह वाक्य संख्या ${i} है।`).join(' ');
  const parts = splitForSarvam(text, 200);
  assert.ok(parts.length > 3 && parts.every((part) => part.length <= 200 && part.endsWith('।')));
  assert.equal(parts.join(' '), text);
  assert.ok(splitForSarvam('x'.repeat(500), 200).every((part) => part.length <= 200));
});

test('the request has the documented fields', () => {
  assert.deepEqual(sarvamBody('હા', 'gu-IN', { voice: 'Priya', rate: 100 }), {
    text: 'હા', language_code: 'gu-IN', speaker: 'priya', model: 'bulbul:v3', pace: 2, speech_sample_rate: 24000, output_audio_codec: 'wav',
  });
  assert.equal(new Set(SARVAM_VOICES).size, SARVAM_VOICES.length);
});

test('several answers become one WAV file', () => {
  const joined = joinWavs([wav([1, 2]), wav([3, 4, 5, 6])]);
  const view = new DataView(joined.buffer);
  assert.deepEqual([...joined.subarray(56)], [1, 2, 3, 4, 5, 6]);
  assert.equal(view.getUint32(52, true), 6);
  assert.equal(view.getUint32(4, true), joined.length - 8);
  assert.throws(() => joinWavs([new Uint8Array(60), new Uint8Array(60)]), /not a WAV/);
});

test('Sarvam is asked with the key in the header, and its refusal is passed on', async () => {
  const calls: RequestInit[] = [];
  const good = (async (_url: string, init: RequestInit) => { calls.push(init); return new Response(JSON.stringify({ audios: [base64(wav([7]))] })); }) as unknown as typeof fetch;
  const sound = await speakWithSarvam('કેમ છો?', { apiKey: ' key ', fetchImpl: good });
  assert.equal(sound.at(-1), 7);
  assert.equal((calls[0].headers as Record<string, string>)['api-subscription-key'], 'key');
  const bad = (async () => new Response(JSON.stringify({ error: { message: 'no credits' } }), { status: 402 })) as unknown as typeof fetch;
  await assert.rejects(speakWithSarvam('હા', { apiKey: 'abcd1234', fetchImpl: bad }), /402.*no credits.*ending …1234/);
  await assert.rejects(speakWithSarvam('હા', { apiKey: '' }), /No Sarvam key/);
  const empty = (async () => new Response('{}')) as unknown as typeof fetch;
  await assert.rejects(speakWithSarvam('હા', { apiKey: 'k', fetchImpl: empty }), /without any sound/);
});

test('a conversation is checked before anything is sent', () => {
  assert.match(dialogueProblem([{ text: 'Hi', voiceId: 'a' }, { text: 'Hello', voiceId: 'a' }])!, /two different/);
  assert.match(dialogueProblem([{ text: 'Hi', voiceId: 'a' }, { text: 'Hello', voiceId: '' }])!, /no ElevenLabs voice/);
  assert.match(dialogueProblem(Array.from({ length: 11 }, (_, i) => ({ text: 'Hi', voiceId: `v${i}` })))!, /at most 10/);
  assert.equal(dialogueProblem([{ text: 'Hi', voiceId: 'a' }, { text: 'Hello', voiceId: 'b' }]), null);
});

test('a long conversation is cut only between turns', async () => {
  const turns = Array.from({ length: 9 }, (_, i) => ({ text: `${i}`.repeat(500), voiceId: i % 2 ? 'a' : 'b' }));
  assert.deepEqual(dialogueParts(turns).map((part) => part.length), [4, 4, 1]);
  const bodies: Array<{ inputs: unknown[]; model_id: string }> = [];
  const fake = (async (_url: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response('sound'); }) as unknown as typeof fetch;
  assert.equal((await speakDialogue(turns, { apiKey: 'k', fetchImpl: fake })).length, 3);
  assert.equal(bodies[0].model_id, 'eleven_v3');
  assert.equal(bodies.reduce((sum, body) => sum + body.inputs.length, 0), 9);
});

test('Gujarati is not sent to the default ElevenLabs model, which does not speak it', () => {
  assert.equal(speechModelFor(undefined, 'કેમ છો?'), 'eleven_v3');
  assert.equal(speechModelFor('eleven_multilingual_v2', 'કેમ છો?'), 'eleven_v3');
  assert.equal(speechModelFor('eleven_v4', 'કેમ છો?'), 'eleven_v4');
  assert.equal(speechModelFor(undefined, 'नमस्ते'), 'eleven_multilingual_v2');
  assert.equal(speechModelFor(undefined, 'Hello'), 'eleven_multilingual_v2');
});
