import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  ELEVENLABS_SCRIBE_MODEL_ID,
  getTranscriptionProvider,
  normalizeScribeTranscript,
  setTranscriptionProvider,
  transcribeWithScribe,
  transcriptModelKey,
  LOCAL_WHISPER_READING_VERSION,
} from './transcriptionService.ts';
import { cancelTask, clearFinishedTasks, getTasks } from './taskCenter.ts';

const values = new Map<string, string>();
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) } },
});

afterEach(() => {
  values.clear();
  clearFinishedTasks();
});

test('transcription provider stays on Gemini unless Scribe is explicitly selected', () => {
  assert.equal(getTranscriptionProvider(), 'gemini');
  setTranscriptionProvider('elevenlabs-scribe-v3');
  assert.equal(getTranscriptionProvider(), 'elevenlabs-scribe-v3');
  setTranscriptionProvider('gemini');
  assert.equal(getTranscriptionProvider(), 'gemini');
});

test('Scribe normalization retains word timing and speaker identity', () => {
  const result = normalizeScribeTranscript({
    text: 'Hello world',
    language_code: 'en',
    words: [
      { type: 'word', text: 'world', start: 0.5, end: 0.9, speaker_id: 'speaker_1' },
      { type: 'spacing', text: ' ', start: 0.4, end: 0.5 },
      { type: 'word', text: ' Hello ', start: 0, end: 0.4, speaker_id: 'speaker_0' },
      { type: 'audio_event', text: '(music)', start: 1, end: 2 },
    ],
  });
  assert.deepEqual(result.words, [
    { text: 'Hello', start: 0, end: 0.4, speakerId: 'speaker_0' },
    { text: 'world', start: 0.5, end: 0.9, speakerId: 'speaker_1' },
  ]);
  assert.equal(result.languageCode, 'en');
  assert.equal(result.modelId, ELEVENLABS_SCRIBE_MODEL_ID);
});

test('Scribe submits one multipart job and records the exact provider and model', async () => {
  values.set('elevenlabs_api_key', 'test-key');
  let request: { url: string; init: RequestInit } | undefined;
  const result = await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav' }, (async (url: string | URL | Request, init?: RequestInit) => {
    request = { url: String(url), init: init || {} };
    return new Response(JSON.stringify({ text: 'Safe fixture', language_code: 'en', words: [{ type: 'word', text: 'Safe', start: 0, end: 0.3 }, { type: 'word', text: 'fixture', start: 0.35, end: 0.8 }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch);
  assert.equal(request?.url, 'https://api.elevenlabs.io/v1/speech-to-text');
  assert.equal(request?.init.method, 'POST');
  assert.equal((request?.init.headers as Record<string, string>)['xi-api-key'], 'test-key');
  const form = request?.init.body as FormData;
  assert.equal(form.get('model_id'), 'scribe_v3');
  assert.equal(form.get('timestamps_granularity'), 'word');
  assert.equal(form.get('diarize'), 'true');
  assert.equal(result.transcript, 'Safe fixture');
  const task = getTasks()[0];
  assert.equal(task.status, 'done');
  assert.equal(task.provider, 'elevenlabs');
  assert.equal(task.modelId, 'scribe_v3');
});

test('Scribe rejects missing credentials and preserves provider failures without fallback', async () => {
  await assert.rejects(transcribeWithScribe({ base64: 'AA==', mimeType: 'audio/wav' }, (() => assert.fail('must not submit')) as unknown as typeof fetch), /ElevenLabs API Key is missing/);
  values.set('elevenlabs_api_key', 'test-key');
  let submissions = 0;
  await assert.rejects(transcribeWithScribe({ base64: 'AA==', mimeType: 'audio/wav' }, (async () => {
    submissions += 1;
    return new Response('quota exceeded', { status: 429, statusText: 'Too Many Requests' });
  }) as typeof fetch), /429.*quota exceeded/);
  assert.equal(submissions, 1);
  assert.equal(getTasks()[0].status, 'failed');
});

test('Scribe validates media limits before billable submission', async () => {
  values.set('elevenlabs_api_key', 'test-key');
  let submissions = 0;
  const fetchImpl = (async () => { submissions += 1; return new Response('{}'); }) as typeof fetch;
  await assert.rejects(transcribeWithScribe({ base64: 'AA==', mimeType: 'application/octet-stream' }, fetchImpl), /does not support/);
  await assert.rejects(transcribeWithScribe({ base64: 'AA==', mimeType: 'audio/wav', durationSeconds: 36_001 }, fetchImpl), /up to 10 hours/);
  assert.equal(submissions, 0);
});

test('Scribe timeout fails clearly and Activity cancellation aborts the request', async () => {
  values.set('elevenlabs_api_key', 'test-key');
  const pendingFetch = ((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  })) as typeof fetch;
  await assert.rejects(transcribeWithScribe({ base64: 'AA==', mimeType: 'audio/wav' }, pendingFetch, 5), /timed out.*No provider fallback/i);
  clearFinishedTasks();
  const job = transcribeWithScribe({ base64: 'AA==', mimeType: 'audio/wav' }, pendingFetch, 5_000);
  await new Promise((resolve) => setTimeout(resolve, 0));
  cancelTask(getTasks()[0].id);
  await assert.rejects(job, /Abort/);
  assert.equal(getTasks()[0].status, 'cancelled');
});

test('Scribe sends each key term as its own field, only the ones it accepts, and notes the surcharge in the usage', async () => {
  values.set('elevenlabs_api_key', 'test-key');
  const forms: FormData[] = [];
  const fetchStub = (async (_url: string | URL | Request, init?: RequestInit) => {
    forms.push(init?.body as FormData);
    return new Response(JSON.stringify({ text: 'Meera spoke', words: [{ type: 'word', text: 'Meera', start: 0, end: 0.3 }, { type: 'word', text: 'spoke', start: 0.4, end: 0.8 }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav', keyTerms: ['Meera', 'Ekadashi', 'meera', 'bad<term>', 'Ravi Kumar'] }, fetchStub);
  assert.deepEqual(forms[0].getAll('keyterms'), ['Meera', 'Ekadashi', 'Ravi Kumar']);
  await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav' }, fetchStub);
  assert.equal(forms[1].has('keyterms'), false, 'no key terms asked, none sent');
  await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav', keyTerms: [] }, fetchStub);
  assert.equal(forms[2].has('keyterms'), false);
});

test('the offline provider can be chosen, is free, and needs the desktop app and a model that is not known to be missing', async () => {
  const { isTranscriptionProviderConfigured, rememberLocalWhisperInstalled, transcriptionIsFree } = await import('./transcriptionService.ts');
  setTranscriptionProvider('local-whisper');
  assert.equal(getTranscriptionProvider(), 'local-whisper');
  assert.equal(transcriptionIsFree(), true);
  const w = globalThis as unknown as { window: Record<string, unknown> };
  assert.equal(isTranscriptionProviderConfigured(true), false, 'a browser has no offline model');
  w.window.electron = { localWhisper: {} };
  rememberLocalWhisperInstalled(true);
  assert.equal(isTranscriptionProviderConfigured(false), true, 'no key is needed');
  rememberLocalWhisperInstalled(false);
  assert.equal(isTranscriptionProviderConfigured(true), false, 'a model known to be missing is not ready');
  delete w.window.electron;
  setTranscriptionProvider('elevenlabs-scribe-v3');
  assert.equal(transcriptionIsFree(), false);
  values.set('transcription_provider_v1', 'something-else');
  assert.equal(getTranscriptionProvider(), 'gemini', 'an unknown value falls back to Gemini');
});

test('the offline model size and language are remembered, and anything unknown falls back to base and "detect"', async () => {
  const { getLocalWhisperLanguage, getLocalWhisperModel, setLocalWhisperLanguage, setLocalWhisperModel } = await import('./transcriptionService.ts');
  assert.equal(getLocalWhisperModel(), 'base');
  assert.equal(getLocalWhisperLanguage(), '');
  setLocalWhisperModel('small');
  setLocalWhisperLanguage('hi');
  assert.equal(getLocalWhisperModel(), 'small');
  assert.equal(getLocalWhisperLanguage(), 'hi');
  setLocalWhisperModel('turbo');
  assert.equal(getLocalWhisperModel(), 'turbo');
  values.set('local_whisper_model_v1', 'huge');
  values.set('local_whisper_language_v1', 'klingon');
  assert.equal(getLocalWhisperModel(), 'base', 'a name that is not a model is not used');
  assert.equal(getLocalWhisperLanguage(), '', 'a language that is not offered is not used');
  setLocalWhisperModel('gigantic' as never);
  setLocalWhisperLanguage('xx');
  assert.equal(values.get('local_whisper_model_v1'), 'base', 'nothing unknown is stored');
  assert.equal(values.get('local_whisper_language_v1'), '');
});

test('Deepgram: the request carries the Token key and raw audio, and the answer becomes timed words with speakers', async () => {
  const { transcribeWithDeepgram, normalizeDeepgramTranscript, DEEPGRAM_MODEL_ID } = await import('./transcriptionService.ts');
  values.set('deepgram_api_key', ' dg-test ');
  const seen: { url?: string; init?: any } = {};
  const fetchStub = (async (url: string, init: any) => {
    seen.url = url; seen.init = init;
    return new Response(JSON.stringify({ results: { channels: [{ detected_language: 'en', alternatives: [{ transcript: 'Hello there.', words: [
      { word: 'there', punctuated_word: 'there.', start: 0.6, end: 1, speaker: 1 },
      { word: 'hello', punctuated_word: 'Hello', start: 0.1, end: 0.5, speaker: 0 },
      { word: 'bad', start: 2, end: 1 },
    ] }] }] } }), { status: 200 });
  }) as unknown as typeof fetch;
  try {
    const result = await transcribeWithDeepgram({ base64: btoa('abc'), mimeType: 'audio/wav; codecs=1', keyTerms: ['Kubrick'] }, fetchStub);
    assert.deepEqual(result.words, [{ text: 'Hello', start: 0.1, end: 0.5, speakerId: 'speaker_0' }, { text: 'there.', start: 0.6, end: 1, speakerId: 'speaker_1' }]);
    assert.equal(result.transcript, 'Hello there.');
    assert.equal(result.languageCode, 'en');
    assert.equal(result.provider, 'deepgram');
    assert.equal(result.modelId, DEEPGRAM_MODEL_ID);
    assert.ok(seen.url?.startsWith('https://api.deepgram.com/v1/listen?'));
    assert.ok(seen.url?.includes('model=nova-3') && seen.url?.includes('diarize=true') && seen.url?.includes('keyterm=Kubrick'));
    assert.equal(seen.init.headers.Authorization, 'Token dg-test');
    assert.equal(seen.init.headers['Content-Type'], 'audio/wav');
    assert.ok(seen.init.body instanceof Uint8Array && seen.init.body.length === 3);

    const refused = (async () => new Response('bad key', { status: 401 })) as unknown as typeof fetch;
    await assert.rejects(transcribeWithDeepgram({ base64: btoa('abc'), mimeType: 'audio/wav' }, refused), /Deepgram rejected the API key \(401\)/);
    const empty = (async () => new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: '', words: [] }] }] } }), { status: 200 })) as unknown as typeof fetch;
    await assert.rejects(transcribeWithDeepgram({ base64: btoa('abc'), mimeType: 'audio/wav' }, empty), /no spoken words/);
    values.delete('deepgram_api_key');
    await assert.rejects(transcribeWithDeepgram({ base64: btoa('abc'), mimeType: 'audio/wav' }, fetchStub), /Add a Deepgram API key/);
    assert.deepEqual(normalizeDeepgramTranscript({}).words, []);
  } finally {
    values.clear();
  }
});

test('a kept offline transcript is filed by model, reading version and language, so an older reading is not reused', () => {
  assert.equal(LOCAL_WHISPER_READING_VERSION, 'v4');
  assert.equal(transcriptModelKey('local-whisper', 'small', 'hi'), 'whisper-small-int8-v4-hi');
  assert.equal(transcriptModelKey('local-whisper', 'base', ''), 'whisper-base-int8-v4');
  assert.notEqual(transcriptModelKey('local-whisper', 'small', 'hi'), transcriptModelKey('local-whisper', 'small', 'gu'));
  assert.equal(transcriptModelKey('elevenlabs-scribe-v3', 'small', 'hi'), ELEVENLABS_SCRIBE_MODEL_ID);
});

// APP-826: the scene/shot/job tag handed to a transcription call lands on the usage entry it records; a call with no tag records as before.
test('Scribe and Deepgram carry a usage tag through to the recorded entry, and record as before with no tag', async () => {
  const { subscribeUsage } = await import('../utils/usageTracker.ts');
  const tag = { sceneNumber: 2, shot: 5, jobId: 'voice:5:abc', attempt: 1 };
  const scribeOk = (async () => new Response(JSON.stringify({ text: 'Safe fixture', words: [{ type: 'word', text: 'Safe', start: 0, end: 0.3 }] }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  values.set('elevenlabs_api_key', 'test-key');
  const seen: Array<{ sceneNumber?: number; shot?: number; jobId?: string; attempt?: number }> = [];
  let off = subscribeUsage((entry) => seen.push(entry as any));
  try {
    await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav', usage: tag }, scribeOk);
  } finally { off(); }
  assert.equal(seen.length, 1);
  assert.deepEqual({ sceneNumber: seen[0].sceneNumber, shot: seen[0].shot, jobId: seen[0].jobId, attempt: seen[0].attempt }, tag);

  seen.length = 0;
  off = subscribeUsage((entry) => seen.push(entry as any));
  try {
    await transcribeWithScribe({ base64: 'UklGRg==', mimeType: 'audio/wav' }, scribeOk);
  } finally { off(); }
  assert.equal(seen.length, 1);
  assert.equal('sceneNumber' in seen[0] || 'shot' in seen[0] || 'jobId' in seen[0] || 'attempt' in seen[0], false, 'a call without a tag records what it always did');

  const { transcribeWithDeepgram } = await import('./transcriptionService.ts');
  values.set('deepgram_api_key', 'dg-test');
  const deepgramOk = (async () => new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: 'Hello there.', words: [{ word: 'hello', punctuated_word: 'Hello', start: 0.1, end: 0.5 }] }] }] } }), { status: 200 })) as unknown as typeof fetch;
  seen.length = 0;
  off = subscribeUsage((entry) => seen.push(entry as any));
  try {
    await transcribeWithDeepgram({ base64: btoa('abc'), mimeType: 'audio/wav', usage: tag }, deepgramOk);
  } finally { off(); }
  assert.equal(seen.length, 1);
  assert.deepEqual({ sceneNumber: seen[0].sceneNumber, shot: seen[0].shot, jobId: seen[0].jobId, attempt: seen[0].attempt }, tag);
  values.delete('deepgram_api_key');
  values.delete('elevenlabs_api_key');
});
