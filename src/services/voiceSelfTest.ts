// A self-test for the voices: one short line is spoken by each engine that is set up, and what comes back is measured, so "does this
// engine really work here, and does it sound sane" is a button and not a guess (the self-test the research's A4 and A6 ask for).
// What is measured is facts a person would otherwise have to hear: how long the engine took, how long the audio is, its sample rate,
// where the speech starts and ends, how loud and how clipped it is, whether the voice gave word times, and, if asked, what a
// transcription hears when the clip is played back to it. A verdict says working, to check, or failed, and why.
// The engine, the decoder and the transcription are passed in, so this runs under node's test runner.
import { analyzeSpeechRuns, type SpeechRun } from './voiceSpeechMap.ts';
import { SAMPLE_LINES } from './voiceHear.ts';
import { compareSpoken } from './voiceQc.ts';
import { speechLevelDb } from './voiceSample.ts';

export type TestEngineId = 'edge' | 'azure' | 'windows' | 'local' | 'gemini' | 'sarvam' | 'elevenlabs' | 'minimax' | 'custom';
export const TEST_ENGINES: TestEngineId[] = ['edge', 'azure', 'windows', 'local', 'gemini', 'sarvam', 'elevenlabs', 'minimax', 'custom'];
export const TEST_ENGINE_LABELS: Record<TestEngineId, string> = {
  edge: 'Edge neural voices (free)', azure: 'Azure neural voices', windows: 'Windows voices', local: 'Local voices (offline)', gemini: 'Gemini voices',
  sarvam: 'Sarvam (Indian languages)', elevenlabs: 'ElevenLabs', minimax: 'MiniMax', custom: 'Custom server',
};
export const TEST_LANGUAGES = [{ code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'gu', name: 'Gujarati' }] as const;
export type TestLanguage = typeof TEST_LANGUAGES[number]['code'];

/** The line each engine speaks: the sample sentence of the language (written for this editor, not yet read by a native speaker). */
export const testLineFor = (language: string): string => SAMPLE_LINES[language] || SAMPLE_LINES.en;

// ---- Which engines can be tried -----------------------------------------------------------------------------------------------

export type EngineEnv = {
  /** Whether the desktop app's bridge for Edge, Azure and Windows voices is there. */
  desktop: Partial<Record<TestEngineId, boolean>>;
  azureCredentials: boolean;
  /** False when the offline voice's model is known not to be installed yet (unknown counts as possible). */
  localInstalled?: boolean;
  /** Why the custom server cannot be used yet (see voiceServerProblem), or null. */
  serverProblem: string | null;
  /** A custom server outside the network is a paid service. */
  serverMetered: boolean;
  keys: { gemini: boolean; elevenlabs: boolean; replicate: boolean; sarvam?: boolean };
};
export type EngineProbe = { engine: TestEngineId; label: string; ready: boolean; why?: string; paid: boolean };

/** Which engines have what they need (a key, the desktop app, a server) and which would spend credits. No engine is called. */
export const probeEngines = (env: EngineEnv): EngineProbe[] => TEST_ENGINES.map((engine) => {
  const label = TEST_ENGINE_LABELS[engine];
  const probe = (ready: boolean, why: string | undefined, paid: boolean): EngineProbe => ({ engine, label, ready, ...(ready ? {} : { why }), paid });
  if (engine === 'edge' || engine === 'windows') return probe(Boolean(env.desktop[engine]), `${label} need the desktop app.`, false);
  if (engine === 'local') return probe(Boolean(env.desktop.local) && env.localInstalled !== false, env.desktop.local ? 'Install the local voice model on the Voice page first.' : `${label} need the desktop app.`, false);
  if (engine === 'azure') {
    if (!env.desktop.azure) return probe(false, `${label} need the desktop app.`, true);
    return probe(env.azureCredentials, 'Add your Azure Speech key and region first.', true);
  }
  if (engine === 'gemini') return probe(env.keys.gemini, 'Add your Gemini key in Settings.', true);
  if (engine === 'elevenlabs') return probe(env.keys.elevenlabs, 'Add your ElevenLabs key in Settings.', true);
  if (engine === 'sarvam') return probe(Boolean(env.keys.sarvam), 'Add your Sarvam key in Settings.', true);
  if (engine === 'minimax') return probe(env.keys.replicate, 'MiniMax speaks through Replicate: add your Replicate key in Settings.', true);
  return probe(!env.serverProblem, env.serverProblem || 'Set up the custom server first.', env.serverMetered);
});

export type PageVoice = { engine: string; voice: string };
const EDGE_TEST_VOICES: Record<string, string> = { en: 'en-US-AriaNeural', hi: 'hi-IN-SwaraNeural', gu: 'gu-IN-DhwaniNeural' };

/**
 * The voice and the language a test uses for an engine. Edge and Azure have a neural voice for each language; a Windows voice speaks
 * only the language it was installed for, so it is tried in English; ElevenLabs needs a voice id, so it uses the one chosen on the
 * page; the others use their default voice, or the page's when it is the page's engine.
 */
export const voiceForTest = (engine: TestEngineId, language: string, page: PageVoice): { voice: string; language: string; note?: string; skip?: string } => {
  const own = page.engine === engine ? page.voice.trim() : '';
  if (engine === 'edge' || engine === 'azure') return { voice: EDGE_TEST_VOICES[language] || EDGE_TEST_VOICES.en, language: EDGE_TEST_VOICES[language] ? language : 'en' };
  if (engine === 'windows') return { voice: own || 'Microsoft Zira Desktop', language: 'en', ...(language !== 'en' ? { note: 'A Windows voice speaks the language it was installed for, so it was tried in English.' } : {}) };
  if (engine === 'local') {
    // The offline voices speak English and Hindi (Kokoro); a voice of the other language is not used for this one.
    if (language !== 'en' && language !== 'hi') return { voice: '', language, skip: 'The local voices speak English and Hindi only.' };
    const fits = /^h[fm]_/.test(own) === (language === 'hi');
    return { voice: own && fits ? own : language === 'hi' ? 'hf_alpha' : 'af_heart', language };
  }
  if (engine === 'gemini') return { voice: own || 'Kore', language };
  if (engine === 'elevenlabs') return own ? { voice: own, language } : { voice: '', language, skip: 'Choose an ElevenLabs voice on the Voice page first: the test speaks with the voice you have chosen.' };
  return { voice: own, language };
};

// ---- What the sound says --------------------------------------------------------------------------------------------------------

export const JUDGE = {
  /** Seconds of speech per word of text outside this range is not natural speech: cut off, rushed or dragged. */
  secondsPerWord: { low: 0.12, high: 1.0 },
  /** Silence before the speech or after it, beyond which the clip is worth a look. */
  longLeadingSilence: 1.0,
  longTrailingSilence: 2.0,
  clippedRatio: 0.005,
  quietDb: -32,
  lowSampleRate: 16000,
} as const;

/**
 * The sample rate written in the audio file itself (a WAV header, the first frame of an MP3, an Opus stream), or undefined when it cannot be
 * told. The browser decodes everything at its own rate, so the decoded rate says nothing about what the engine gave.
 */
export const audioSampleRate = (bytes: Uint8Array): number | undefined => {
  const text = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
  const u32 = (at: number) => (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
  if (bytes.length >= 28 && text(0, 4) === 'RIFF' && text(8, 4) === 'WAVE') {
    for (let at = 12; at + 8 <= bytes.length;) {
      const size = u32(at + 4);
      if (text(at, 4) === 'fmt ' && at + 16 <= bytes.length) { const rate = u32(at + 12); return rate > 0 ? rate : undefined; }
      at += 8 + size + (size % 2);
    }
    return undefined;
  }
  if (bytes.length >= 4 && text(0, 4) === 'OggS') {
    const head = Array.from(bytes.subarray(0, Math.min(bytes.length, 256))).map((byte) => String.fromCharCode(byte)).join('').indexOf('OpusHead');
    return head >= 0 ? 48000 : undefined;
  }
  let start = 0;
  if (bytes.length >= 10 && text(0, 3) === 'ID3') start = 10 + (((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f));
  for (let at = start; at + 4 <= Math.min(bytes.length, start + 4096); at += 1) {
    if (bytes[at] !== 0xff || (bytes[at + 1] & 0xe0) !== 0xe0) continue;
    const version = (bytes[at + 1] >> 3) & 3;
    const layer = (bytes[at + 1] >> 1) & 3;
    const index = (bytes[at + 2] >> 2) & 3;
    if (version === 1 || layer === 0 || index === 3) continue;
    return ([[11025, 12000, 8000], undefined, [22050, 24000, 16000], [44100, 48000, 32000]][version] as number[])[index];
  }
  return undefined;
};

export type ClipFacts = {
  words: number;
  audioSeconds: number;
  /** The sample rate of the file the engine gave, when it could be read (not the rate the browser decodes at). */
  sampleRate?: number;
  runs: SpeechRun[];
  peak: number;
  clippedRatio: number;
  levelDb: number;
};

/** Measures decoded audio. Non-numbers in the samples count as silence. */
export const measureClip = (samples: Float32Array, rate: number, text: string, sourceRate?: number): ClipFacts => {
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.abs(samples[i]);
    if (!Number.isFinite(value)) continue;
    if (value > peak) peak = value;
    if (value >= 0.999) clipped += 1;
  }
  return {
    words: String(text || '').split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length,
    audioSeconds: rate > 0 ? samples.length / rate : 0,
    ...(sourceRate && sourceRate > 0 ? { sampleRate: sourceRate } : {}),
    runs: analyzeSpeechRuns(samples, rate),
    peak,
    clippedRatio: samples.length ? clipped / samples.length : 0,
    levelDb: speechLevelDb(samples, rate),
  };
};

const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;
const db = (value: number) => (value > 0 ? round(20 * Math.log10(value), 1) : -120);

/** What is wrong with a clip, in sentences, and whether it is silent (nothing was said at all). */
export const judgeClip = (facts: ClipFacts): { problems: string[]; silent: boolean } => {
  const problems: string[] = [];
  if (!facts.runs.length || facts.peak < 0.003) return { problems: ['There is no sound in what came back: the engine answered, but the clip is silent.'], silent: true };
  const start = facts.runs[0].start;
  const end = facts.runs[facts.runs.length - 1].end;
  const speech = facts.runs.reduce((sum, run) => sum + (run.end - run.start), 0);
  if (start > JUDGE.longLeadingSilence) problems.push(`The speech starts only after ${start.toFixed(1)} s of silence.`);
  if (facts.audioSeconds - end > JUDGE.longTrailingSilence) problems.push(`The clip ends with ${(facts.audioSeconds - end).toFixed(1)} s of silence.`);
  if (facts.words > 0) {
    const perWord = speech / facts.words;
    if (perWord < JUDGE.secondsPerWord.low) problems.push(`The speech is very short for ${facts.words} words (${speech.toFixed(1)} s): it may be cut off or rushed.`);
    else if (perWord > JUDGE.secondsPerWord.high) problems.push(`The speech is very long for ${facts.words} words (${speech.toFixed(1)} s): it may be dragged out or hold long pauses.`);
  }
  if (facts.clippedRatio > JUDGE.clippedRatio) problems.push(`The sound is clipped (${round(facts.clippedRatio * 100, 1)}% of it at full level), so it will crackle.`);
  if (facts.levelDb < JUDGE.quietDb) problems.push(`The voice is very quiet (${round(facts.levelDb, 1)} dB).`);
  if (facts.sampleRate !== undefined && facts.sampleRate < JUDGE.lowSampleRate) problems.push(`A low sample rate (${facts.sampleRate} Hz): speech will sound thin.`);
  return { problems, silent: false };
};

// ---- Running a test --------------------------------------------------------------------------------------------------------------

export type SelfTestDeps = {
  /** One call to the engine: the line exactly as it should be spoken. */
  synth: (text: string, settings: { engine: TestEngineId; voice: string; rate: number; pitch: number; volume: number }) => Promise<{ name?: string; duration?: number; wordTimings?: unknown[] } & Record<string, unknown>>;
  decode: (item: Record<string, unknown>) => Promise<{ samples: Float32Array; rate: number; /** The rate written in the audio file, when known. */ sourceRate?: number }>;
  /** Plays the clip back to a transcription and returns the words it heard; optional, and it can spend credits. */
  hear?: (item: Record<string, unknown>) => Promise<string>;
  now?: () => number;
};

export type EngineTestResult = {
  engine: TestEngineId;
  label: string;
  voice: string;
  language: string;
  text: string;
  /** working: nothing wrong was found; check: it works but something is worth a look; failed: no usable sound; skipped: not tried. */
  verdict: 'working' | 'check' | 'failed' | 'skipped';
  note?: string;
  error?: string;
  latencySeconds?: number;
  audioSeconds?: number;
  sampleRate?: number;
  speechStart?: number;
  speechEnd?: number;
  speechSeconds?: number;
  peakDb?: number;
  levelDb?: number;
  clippedPercent?: number;
  /** True when the engine gave the time of every word with its audio. */
  wordTimes?: boolean;
  heard?: { text: string; percent: number; verdict: string };
  problems: string[];
};

/** An engine's error as a sentence: Google's {"error":{"message":…}} body is shown as its message and status; anything else as it is. */
export const plainError = (message: string): string => {
  const text = String(message || '').trim();
  if (!text.startsWith('{')) return text;
  try {
    const inner = (JSON.parse(text) as { error?: { message?: unknown; code?: unknown; status?: unknown } }).error;
    if (inner && typeof inner.message === 'string' && inner.message.trim()) {
      const detail = [inner.code, inner.status].filter((part) => typeof part === 'string' || typeof part === 'number').join(' ');
      return `${inner.message.trim()}${detail ? ` (${detail})` : ''}`;
    }
  } catch { /* not JSON: shown as it is */ }
  return text;
};

const errorText = (error: unknown) => plainError(error instanceof Error ? error.message : String(error));

/** Speaks the test line with one engine and measures what came back. It never throws: a failure is the result. */
export const runEngineTest = async (
  engine: TestEngineId,
  page: PageVoice,
  language: string,
  deps: SelfTestDeps,
  options: { hearBack?: boolean } = {},
): Promise<EngineTestResult> => {
  const now = deps.now ?? (() => Date.now());
  const plan = voiceForTest(engine, language, page);
  const text = testLineFor(plan.language);
  const base = { engine, label: TEST_ENGINE_LABELS[engine], voice: plan.voice, language: plan.language, text, ...(plan.note ? { note: plan.note } : {}) };
  if (plan.skip) return { ...base, verdict: 'skipped', note: plan.skip, problems: [] };
  const started = now();
  let item: Awaited<ReturnType<SelfTestDeps['synth']>>;
  try {
    item = await deps.synth(text, { engine, voice: plan.voice, rate: 0, pitch: 0, volume: 0 });
  } catch (error) {
    return { ...base, verdict: 'failed', error: errorText(error), latencySeconds: round((now() - started) / 1000, 1), problems: [] };
  }
  const latencySeconds = round((now() - started) / 1000, 1);
  let decoded: Awaited<ReturnType<SelfTestDeps['decode']>>;
  try {
    decoded = await deps.decode(item);
  } catch (error) {
    return { ...base, verdict: 'failed', error: `The audio could not be read: ${errorText(error)}`, latencySeconds, problems: [] };
  }
  const facts = measureClip(decoded.samples, decoded.rate, text, decoded.sourceRate);
  const judged = judgeClip(facts);
  const first = facts.runs[0];
  const last = facts.runs[facts.runs.length - 1];
  const problems = judged.problems.slice();
  let heard: EngineTestResult['heard'];
  let verdict: EngineTestResult['verdict'] = judged.silent ? 'failed' : problems.length ? 'check' : 'working';
  if (options.hearBack && deps.hear && !judged.silent) {
    try {
      const said = await deps.hear(item);
      const compared = compareSpoken(text, said);
      heard = { text: compared.heard, percent: Math.round(compared.score * 100), verdict: compared.verdict };
      if (compared.verdict === 'bad') problems.push(`A transcription heard only ${heard.percent}% of the words: what the engine says does not match the line.`);
      else if (compared.verdict === 'check') problems.push(`A transcription heard ${heard.percent}% of the words: worth listening to.`);
      if (compared.verdict !== 'ok' && verdict === 'working') verdict = 'check';
    } catch (error) {
      problems.push(`The clip could not be played back to a transcription: ${errorText(error)}`);
    }
  }
  return {
    ...base, verdict, latencySeconds, audioSeconds: round(facts.audioSeconds), ...(facts.sampleRate ? { sampleRate: facts.sampleRate } : {}),
    ...(first ? { speechStart: first.start, speechEnd: last.end, speechSeconds: round(facts.runs.reduce((sum, run) => sum + (run.end - run.start), 0)) } : {}),
    peakDb: db(facts.peak), levelDb: round(facts.levelDb, 1), clippedPercent: round(facts.clippedRatio * 100, 2),
    wordTimes: Array.isArray(item.wordTimings) && item.wordTimings.length > 0,
    ...(heard ? { heard } : {}), problems,
  };
};

/** Tests the given engines one after the other (an engine that fails does not stop the next). */
export const runSelfTest = async (
  engines: TestEngineId[],
  page: PageVoice,
  language: string,
  deps: SelfTestDeps,
  options: { hearBack?: boolean; onProgress?: (done: number, total: number, engine: TestEngineId) => void; cancelled?: () => boolean } = {},
): Promise<EngineTestResult[]> => {
  const results: EngineTestResult[] = [];
  for (const [index, engine] of engines.entries()) {
    if (options.cancelled?.()) break;
    options.onProgress?.(index, engines.length, engine);
    results.push(await runEngineTest(engine, page, language, deps, options));
  }
  return results;
};

/** One sentence per engine for people: "Gemini voices: working, 3.1 s of speech in 1.2 s". */
export const describeResult = (result: EngineTestResult): string => {
  if (result.verdict === 'skipped') return `${result.label}: not tried. ${result.note || ''}`.trim();
  if (result.verdict === 'failed') return `${result.label}: failed. ${result.error || result.problems[0] || ''}`.trim();
  const parts = [`${result.speechSeconds ?? result.audioSeconds ?? 0} s of speech, answered in ${result.latencySeconds ?? 0} s`];
  if (result.heard) parts.push(`heard ${result.heard.percent}%`);
  return `${result.label}: ${result.verdict === 'working' ? 'working' : 'to check'}, ${parts.join(', ')}.${result.problems.length ? ` ${result.problems.join(' ')}` : ''}`;
};

/** A report to paste into a message: what was tried, with which voice and language, and every measurement. */
export const formatReport = (results: EngineTestResult[], meta: { language: string; hearBack: boolean; when: string }): string => {
  const lines = [`Voice self-test, ${meta.when}`, `Language: ${TEST_LANGUAGES.find((entry) => entry.code === meta.language)?.name || meta.language}; played back to a transcription: ${meta.hearBack ? 'yes' : 'no'}`, ''];
  for (const result of results) {
    lines.push(`${result.label} (${result.voice || 'default voice'}, ${result.language}): ${result.verdict.toUpperCase()}`);
    if (result.verdict === 'skipped') { lines.push(`  ${result.note || 'not tried'}`); continue; }
    if (result.error) lines.push(`  error: ${result.error}`);
    if (result.audioSeconds !== undefined) {
      lines.push(`  answered in ${result.latencySeconds} s; audio ${result.audioSeconds} s${result.sampleRate ? ` at ${result.sampleRate} Hz` : ''}; speech ${result.speechStart ?? '-'} to ${result.speechEnd ?? '-'} s (${result.speechSeconds ?? 0} s)`);
      lines.push(`  peak ${result.peakDb} dB, voice level ${result.levelDb} dB, clipped ${result.clippedPercent}%; word times from the voice: ${result.wordTimes ? 'yes' : 'no'}`);
    }
    if (result.heard) lines.push(`  heard ${result.heard.percent}% (${result.heard.verdict}): ${result.heard.text}`);
    if (result.note) lines.push(`  note: ${result.note}`);
    for (const problem of result.problems) lines.push(`  - ${problem}`);
  }
  return lines.join('\n');
};
