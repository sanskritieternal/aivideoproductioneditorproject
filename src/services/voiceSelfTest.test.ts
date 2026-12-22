import test from 'node:test';
import assert from 'node:assert/strict';
import {
  audioSampleRate, describeResult, formatReport, judgeClip, plainError, measureClip, probeEngines, runEngineTest, runSelfTest, testLineFor, voiceForTest,
  type EngineEnv, type SelfTestDeps, type TestEngineId,
} from './voiceSelfTest.ts';

const RATE = 16000;
/** A test sound: seconds of quiet and seconds of a 200 Hz tone, one after the other. */
const sound = (parts: Array<['quiet' | 'tone', number, number?]>, rate = RATE): Float32Array => {
  const chunks = parts.map(([kind, seconds, amplitude]) => {
    const chunk = new Float32Array(Math.round(seconds * rate));
    if (kind === 'tone') for (let i = 0; i < chunk.length; i += 1) chunk[i] = (amplitude ?? 0.3) * Math.sin((2 * Math.PI * 200 * i) / rate);
    return chunk;
  });
  const out = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
};

const env = (over: Partial<EngineEnv> = {}): EngineEnv => ({
  desktop: { edge: true, azure: true, windows: true, local: true }, azureCredentials: true, serverProblem: null, serverMetered: false,
  keys: { gemini: true, elevenlabs: true, replicate: true, sarvam: true }, ...over,
});

test('each engine says whether it can be tried, why not, and whether it would spend credits', () => {
  const ready = probeEngines(env());
  assert.deepEqual(ready.map((probe) => [probe.engine, probe.ready, probe.paid]), [
    ['edge', true, false], ['azure', true, true], ['windows', true, false], ['local', true, false], ['gemini', true, true], ['sarvam', true, true], ['elevenlabs', true, true], ['minimax', true, true], ['custom', true, false],
  ]);
  const browser = probeEngines(env({ desktop: {}, azureCredentials: false, keys: { gemini: false, elevenlabs: false, replicate: false }, serverProblem: 'Enter the speech route.' }));
  const why = Object.fromEntries(browser.map((probe) => [probe.engine, probe.why]));
  assert.match(String(why.edge), /need the desktop app/);
  assert.match(String(why.azure), /need the desktop app/);
  assert.match(String(why.windows), /need the desktop app/);
  assert.match(String(why.local), /need the desktop app/);
  assert.match(String(why.gemini), /Gemini key/);
  assert.match(String(why.elevenlabs), /ElevenLabs key/);
  assert.match(String(why.minimax), /Replicate key/);
  assert.match(String(why.sarvam), /Sarvam key/);
  assert.equal(why.custom, 'Enter the speech route.');
  assert.ok(browser.every((probe) => !probe.ready));
  assert.match(String(probeEngines(env({ azureCredentials: false })).find((probe) => probe.engine === 'azure')!.why), /Azure Speech key and region/);
  assert.equal(probeEngines(env({ serverMetered: true })).find((probe) => probe.engine === 'custom')!.paid, true, 'a server outside the network is paid');
  assert.equal(probeEngines(env()).find((probe) => probe.engine === 'edge')!.why, undefined);
});

test('the voice and the language each engine is tried with', () => {
  const page = { engine: 'edge', voice: 'en-GB-RyanNeural' };
  assert.deepEqual(voiceForTest('edge', 'hi', page), { voice: 'hi-IN-SwaraNeural', language: 'hi' });
  assert.deepEqual(voiceForTest('azure', 'gu', page), { voice: 'gu-IN-DhwaniNeural', language: 'gu' });
  assert.deepEqual(voiceForTest('edge', 'xx', page), { voice: 'en-US-AriaNeural', language: 'en' }, 'a language without a test voice is tried in English');
  const windows = voiceForTest('windows', 'hi', { engine: 'windows', voice: 'Microsoft David Desktop' });
  assert.deepEqual([windows.voice, windows.language], ['Microsoft David Desktop', 'en']);
  assert.match(String(windows.note), /installed for/);
  assert.equal(voiceForTest('windows', 'en', page).voice, 'Microsoft Zira Desktop');
  assert.equal(voiceForTest('windows', 'en', page).note, undefined);
  assert.equal(voiceForTest('gemini', 'hi', page).voice, 'Kore');
  assert.equal(voiceForTest('gemini', 'hi', { engine: 'gemini', voice: 'Puck' }).voice, 'Puck');
  assert.match(String(voiceForTest('elevenlabs', 'en', page).skip), /Choose an ElevenLabs voice/);
  assert.deepEqual(voiceForTest('elevenlabs', 'gu', { engine: 'elevenlabs', voice: 'abc123' }), { voice: 'abc123', language: 'gu' });
  assert.deepEqual(voiceForTest('custom', 'en', page), { voice: '', language: 'en' });
  assert.equal(voiceForTest('minimax', 'en', { engine: 'minimax', voice: 'Wise_Woman' }).voice, 'Wise_Woman');
});

test('the test line is the sample sentence of the language, English for any other', () => {
  assert.match(testLineFor('en'), /^Hello!/);
  assert.match(testLineFor('hi'), /नमस्ते/);
  assert.match(testLineFor('gu'), /નમસ્તે/);
  assert.equal(testLineFor('xx'), testLineFor('en'));
});

const SAID = 'Hello! This is how I sound. I can narrate your story, your lesson or your next video.';

test('a clip of clear speech with a little silence around it has nothing wrong', () => {
  const facts = measureClip(sound([['quiet', 0.3], ['tone', 5], ['quiet', 0.4]]), RATE, SAID);
  assert.equal(facts.words, 17);
  assert.ok(Math.abs(facts.audioSeconds - 5.7) < 0.01);
  assert.equal(facts.runs.length, 1);
  assert.ok(facts.peak > 0.29 && facts.clippedRatio === 0 && facts.levelDb > -20);
  assert.deepEqual(judgeClip(facts), { problems: [], silent: false });
});

test('what is wrong with a clip is said in a sentence each', () => {
  const judge = (parts: Array<['quiet' | 'tone', number, number?]>, text = SAID, rate = RATE) => judgeClip(measureClip(sound(parts, rate), rate, text, rate));
  const silent = judge([['quiet', 3]]);
  assert.equal(silent.silent, true);
  assert.match(silent.problems[0], /no sound/);
  assert.equal(judge([['tone', 4, 0.001]]).silent, true, 'a hiss is not speech');
  assert.match(judge([['quiet', 1.6], ['tone', 5]]).problems.join(' '), /starts only after 1\.6 s of silence/);
  assert.match(judge([['tone', 5], ['quiet', 2.6]]).problems.join(' '), /ends with 2\.6 s of silence/);
  assert.match(judge([['tone', 0.8]]).problems.join(' '), /very short for 17 words/);
  assert.match(judge([['tone', 30]]).problems.join(' '), /very long for 17 words/);
  assert.match(judge([['tone', 5, 1]]).problems.join(' '), /clipped/);
  assert.match(judge([['tone', 5, 0.01]]).problems.join(' '), /very quiet/);
  assert.match(judge([['tone', 5]], SAID, 8000).problems.join(' '), /low sample rate \(8000 Hz\)/);
  assert.deepEqual(judge([['tone', 5]], '').problems, [], 'a text with no words has no pace to judge');
  // A file whose rate could not be read is not judged on it.
  assert.deepEqual(judgeClip(measureClip(sound([['tone', 5]], 8000), 8000, SAID)).problems, []);
});

test('samples that are not numbers are silence, never a crash', () => {
  const bad = new Float32Array(RATE * 2).fill(Number.NaN);
  assert.equal(judgeClip(measureClip(bad, RATE, SAID)).silent, true);
  assert.equal(judgeClip(measureClip(new Float32Array(0), RATE, SAID)).silent, true);
  assert.equal(judgeClip(measureClip(sound([['tone', 1]]), 0, SAID)).silent, true);
});

type Calls = { synth: Array<{ text: string; engine: string; voice: string }>; hear: number };
const makeDeps = (over: Partial<SelfTestDeps> = {}, audio: Float32Array = sound([['quiet', 0.3], ['tone', 5], ['quiet', 0.4]])): { deps: SelfTestDeps; calls: Calls } => {
  const calls: Calls = { synth: [], hear: 0 };
  let clock = 0;
  const deps: SelfTestDeps = {
    synth: async (text, settings) => { calls.synth.push({ text, engine: settings.engine, voice: settings.voice }); clock += 1200; return { name: 'x.wav', duration: 5.7 }; },
    decode: async () => ({ samples: audio, rate: RATE, sourceRate: RATE }),
    now: () => clock,
    ...over,
  };
  return { deps, calls };
};
const page = { engine: 'edge', voice: 'en-US-AriaNeural' };

test('an engine that answers with clear speech is working, with everything measured', async () => {
  const { deps, calls } = makeDeps();
  const result = await runEngineTest('gemini', page, 'en', deps);
  assert.equal(result.verdict, 'working');
  assert.deepEqual(calls.synth, [{ text: SAID, engine: 'gemini', voice: 'Kore' }]);
  assert.equal(result.latencySeconds, 1.2);
  assert.equal(result.audioSeconds, 5.7);
  assert.equal(result.sampleRate, RATE);
  assert.ok(Math.abs(result.speechStart! - 0.3) < 0.03 && Math.abs(result.speechEnd! - 5.3) < 0.03);
  assert.equal(result.wordTimes, false);
  assert.deepEqual(result.problems, []);
  assert.equal(result.heard, undefined);
  assert.match(describeResult(result), /^Gemini voices: working, 5 s of speech, answered in 1\.2 s\.$/);
  const timed = await runEngineTest('edge', page, 'hi', makeDeps({ synth: async () => ({ duration: 5.7, wordTimings: [{ text: 'x', start: 0, end: 1 }] }) }).deps);
  assert.equal(timed.wordTimes, true, 'Edge gives the time of every word');
  assert.equal(timed.voice, 'hi-IN-SwaraNeural');
  assert.match(timed.text, /नमस्ते/);
});

test('a failure is the result, in the engine\'s own words, and nothing throws', async () => {
  const failing = await runEngineTest('elevenlabs', { engine: 'elevenlabs', voice: 'abc' }, 'en', makeDeps({ synth: async () => { throw new Error('ElevenLabs rejected the API key (401)'); } }).deps);
  assert.equal(failing.verdict, 'failed');
  assert.equal(failing.error, 'ElevenLabs rejected the API key (401)');
  assert.match(describeResult(failing), /^ElevenLabs: failed\. ElevenLabs rejected the API key \(401\)$/);
  const unreadable = await runEngineTest('gemini', page, 'en', makeDeps({ decode: async () => { throw new Error('bad header'); } }).deps);
  assert.equal(unreadable.verdict, 'failed');
  assert.match(String(unreadable.error), /The audio could not be read: bad header/);
  const nothing = await runEngineTest('gemini', page, 'en', makeDeps({ synth: async () => { throw 'plain string'; } }).deps);
  assert.equal(nothing.error, 'plain string');
  const silent = await runEngineTest('gemini', page, 'en', makeDeps({}, sound([['quiet', 3]])).deps);
  assert.equal(silent.verdict, 'failed');
  assert.match(silent.problems[0], /no sound/);
});

test('an engine that cannot be tried says so without being called', async () => {
  const { deps, calls } = makeDeps();
  const result = await runEngineTest('elevenlabs', page, 'en', deps);
  assert.equal(result.verdict, 'skipped');
  assert.match(describeResult(result), /^ElevenLabs: not tried\. Choose an ElevenLabs voice/);
  assert.equal(calls.synth.length, 0);
});

test('a clip with something wrong is to check, and a transcription played back can confirm or doubt it', async () => {
  const quiet = await runEngineTest('gemini', page, 'en', makeDeps({}, sound([['tone', 5, 0.01]])).deps);
  assert.equal(quiet.verdict, 'check');
  assert.match(describeResult(quiet), /to check/);
  const heardAll = await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => SAID }).deps, { hearBack: true });
  assert.deepEqual([heardAll.verdict, heardAll.heard?.percent, heardAll.heard?.verdict], ['working', 100, 'ok']);
  assert.match(describeResult(heardAll), /heard 100%/);
  const heardNothing = await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => 'completely unrelated words here' }).deps, { hearBack: true });
  assert.equal(heardNothing.verdict, 'check');
  assert.match(heardNothing.problems.join(' '), /heard only \d+% of the words/);
  const halfway = await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => 'Hello this is how I sound I can narrate your story your lesson or' }).deps, { hearBack: true });
  assert.equal(halfway.heard?.verdict, 'check');
  assert.match(halfway.problems.join(' '), /worth listening to/);
  const brokenHearing = await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => { throw new Error('Scribe is down'); } }).deps, { hearBack: true });
  assert.equal(brokenHearing.verdict, 'working', 'the engine worked; only the playback failed');
  assert.match(brokenHearing.problems.join(' '), /could not be played back to a transcription: Scribe is down/);
  // Not asked for, not called; a silent clip is not played back.
  let called = 0;
  await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => { called += 1; return SAID; } }).deps);
  await runEngineTest('gemini', page, 'en', makeDeps({ hear: async () => { called += 1; return SAID; } }, sound([['quiet', 3]])).deps, { hearBack: true });
  assert.equal(called, 0);
});

test('engines are tried one after the other, a failure does not stop the next, and the run can be cancelled', async () => {
  const { deps } = makeDeps({ synth: async (_text, settings) => { if (settings.engine === 'azure') throw new Error('no key'); return { duration: 5.7 }; } });
  const seen: Array<[number, number, TestEngineId]> = [];
  const results = await runSelfTest(['edge', 'azure', 'gemini'], page, 'en', deps, { onProgress: (done, total, engine) => seen.push([done, total, engine]) });
  assert.deepEqual(results.map((result) => [result.engine, result.verdict]), [['edge', 'working'], ['azure', 'failed'], ['gemini', 'working']]);
  assert.deepEqual(seen, [[0, 3, 'edge'], [1, 3, 'azure'], [2, 3, 'gemini']]);
  let stop = false;
  const cancelled = await runSelfTest(['edge', 'azure', 'gemini'], page, 'en', makeDeps({ synth: async () => { stop = true; return { duration: 5.7 }; } }).deps, { cancelled: () => stop });
  assert.equal(cancelled.length, 1);
});

test('the report names every engine with its voice, its verdict and every measurement', async () => {
  const { deps } = makeDeps({ hear: async () => SAID });
  const results = await runSelfTest(['gemini', 'elevenlabs', 'azure'], page, 'en', { ...deps, synth: async (_t, settings) => { if (settings.engine === 'azure') throw new Error('Azure refused'); return { duration: 5.7 }; } }, { hearBack: true });
  const report = formatReport(results, { language: 'en', hearBack: true, when: '2026-11-22 10:00' });
  assert.match(report, /^Voice self-test, 2026-11-22 10:00\nLanguage: English; played back to a transcription: yes/);
  assert.match(report, /Gemini voices \(Kore, en\): WORKING\n  answered in .* s; audio 5\.7 s at 16000 Hz; speech .* to .* s/);
  assert.match(report, /word times from the voice: no/);
  assert.match(report, /heard 100% \(ok\)/);
  assert.match(report, /ElevenLabs \(default voice, en\): SKIPPED\n  Choose an ElevenLabs voice/);
  assert.match(report, /Azure neural voices \(en-US-AriaNeural, en\): FAILED\n  error: Azure refused/);
});

const wav = (rate: number, extraChunk = false): Uint8Array => {
  const bytes = new Uint8Array(extraChunk ? 56 : 44);
  const put = (at: number, text: string) => text.split('').forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
  put(0, 'RIFF'); put(8, 'WAVE');
  let at = 12;
  if (extraChunk) { put(at, 'LIST'); bytes[at + 4] = 4; at += 12; }
  put(at, 'fmt '); bytes[at + 4] = 16;
  bytes[at + 12] = rate & 255; bytes[at + 13] = (rate >> 8) & 255; bytes[at + 14] = (rate >> 16) & 255;
  return bytes;
};

test('the sample rate of the file the engine gave is read from the file, not from what the browser decodes it to', () => {
  assert.equal(audioSampleRate(wav(24000)), 24000);
  assert.equal(audioSampleRate(wav(8000)), 8000);
  assert.equal(audioSampleRate(wav(44100, true)), 44100, 'a WAV with another chunk before fmt');
  // MP3: the first frame header says it (MPEG1 Layer III, 44.1 kHz, then MPEG2 24 kHz), also after an ID3 tag.
  assert.equal(audioSampleRate(Uint8Array.from([0xff, 0xfb, 0x90, 0x00, 0, 0, 0, 0])), 44100);
  assert.equal(audioSampleRate(Uint8Array.from([0xff, 0xf3, 0x94, 0x00, 0, 0, 0, 0])), 24000);
  assert.equal(audioSampleRate(Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 3, 7, 7, 7, 0xff, 0xfb, 0x94, 0x00])), 48000);
  // Opus always plays at 48 kHz.
  const ogg = new Uint8Array(40); 'OggS'.split('').forEach((c, i) => { ogg[i] = c.charCodeAt(0); }); 'OpusHead'.split('').forEach((c, i) => { ogg[28 + i] = c.charCodeAt(0); });
  assert.equal(audioSampleRate(ogg), 48000);
  // Anything else, and broken files, are not guessed at.
  assert.equal(audioSampleRate(new Uint8Array(0)), undefined);
  assert.equal(audioSampleRate(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])), undefined);
  assert.equal(audioSampleRate(wav(0)), undefined);
  assert.equal(audioSampleRate(Uint8Array.from([0xff, 0xfb, 0xfc, 0x00])), undefined, 'a reserved rate is not a rate');
  assert.equal(audioSampleRate(new Uint8Array(30).fill(255)), undefined);
});

test('a clip whose rate is low is said to be thin, and a report leaves out a rate it does not know', async () => {
  const thin = await runEngineTest('gemini', page, 'en', { ...makeDeps().deps, decode: async () => ({ samples: sound([['quiet', 0.3], ['tone', 5], ['quiet', 0.4]]), rate: 48000 * 0 + RATE, sourceRate: 8000 }) });
  assert.equal(thin.verdict, 'check');
  assert.match(thin.problems.join(' '), /low sample rate \(8000 Hz\)/);
  const unknown = await runEngineTest('gemini', page, 'en', { ...makeDeps().deps, decode: async () => ({ samples: sound([['quiet', 0.3], ['tone', 5], ['quiet', 0.4]]), rate: RATE }) });
  assert.equal(unknown.verdict, 'working');
  assert.equal(unknown.sampleRate, undefined);
  assert.doesNotMatch(formatReport([unknown], { language: 'en', hearBack: false, when: 'now' }), / Hz/);
});

test('an error that is a JSON body from the engine is shown as its message, and any other error as it is', async () => {
  assert.equal(plainError('{"error":{"code":403,"message":"API key not valid. Please pass a valid API key.","status":"PERMISSION_DENIED"}}'), 'API key not valid. Please pass a valid API key. (403 PERMISSION_DENIED)');
  assert.equal(plainError('{"error":{"message":"Quota exceeded"}}'), 'Quota exceeded');
  assert.equal(plainError('ElevenLabs rejected the API key (401)'), 'ElevenLabs rejected the API key (401)');
  assert.equal(plainError('{"detail":"nope"}'), '{"detail":"nope"}');
  assert.equal(plainError('{not json'), '{not json');
  assert.equal(plainError(''), '');
  const failed = await runEngineTest('gemini', page, 'en', makeDeps({ synth: async () => { throw new Error('{"error":{"code":403,"message":"API key not valid.","status":"PERMISSION_DENIED"}}'); } }).deps);
  assert.equal(failed.error, 'API key not valid. (403 PERMISSION_DENIED)');
});

test('the local engine is ready with the desktop app and a model, never paid', () => {
  const env = { desktop: { local: true }, azureCredentials: false, serverProblem: null, serverMetered: false, keys: { gemini: false, elevenlabs: false, replicate: false } };
  const find = (e: typeof env & { localInstalled?: boolean }) => probeEngines(e).find((entry) => entry.engine === 'local')!;
  assert.deepEqual([find(env).ready, find(env).paid], [true, false], 'unknown install state counts as possible');
  assert.equal(find({ ...env, localInstalled: true }).ready, true);
  const missing = find({ ...env, localInstalled: false });
  assert.equal(missing.ready, false);
  assert.match(missing.why || '', /Install the local voice model/);
  const browser = find({ ...env, desktop: { local: false } });
  assert.equal(browser.ready, false);
  assert.match(browser.why || '', /need the desktop app/);
});

test('the local test speaks English or Hindi in a voice of that language and skips the others', () => {
  assert.deepEqual(voiceForTest('local', 'en', { engine: 'edge', voice: 'x' }), { voice: 'af_heart', language: 'en' });
  assert.deepEqual(voiceForTest('local', 'hi', { engine: 'edge', voice: 'x' }), { voice: 'hf_alpha', language: 'hi' });
  assert.equal(voiceForTest('local', 'hi', { engine: 'local', voice: 'hm_omega' }).voice, 'hm_omega', 'the voice of the page is used when it fits');
  assert.equal(voiceForTest('local', 'hi', { engine: 'local', voice: 'af_heart' }).voice, 'hf_alpha', 'an English page voice is not used for Hindi');
  assert.equal(voiceForTest('local', 'en', { engine: 'local', voice: 'hf_alpha' }).voice, 'af_heart');
  assert.match(voiceForTest('local', 'gu', { engine: 'local', voice: 'af_heart' }).skip || '', /English and Hindi only/);
});
