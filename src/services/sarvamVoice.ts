// Sarvam Bulbul v3: a speech service for Indian languages (plan 103, IMP-04). Request and answer as in Sarvam's API reference, read 2026-12-22:
// POST https://api.sarvam.ai/text-to-speech, header api-subscription-key, at most 2,500 characters a call, answer { audios: [base64] }.
// Pure code (fetch and the key are passed in), so it runs under node's test runner. Not run with a real key yet.
import { dominantScript } from './voiceTranslate.ts';
import { providerKeyHint } from './providerKeyHint.ts';

export const SARVAM_KEY_STORAGE = 'sarvam_api_key';
export const SARVAM_URL = 'https://api.sarvam.ai/text-to-speech';
export const SARVAM_MODEL = 'bulbul:v3';
export const SARVAM_LIMIT = 2_500;
export const SARVAM_RATE = 24_000;

export const SARVAM_VOICES = [
  'shubh', 'aditya', 'ritu', 'priya', 'neha', 'rahul', 'pooja', 'rohan', 'simran', 'kavya', 'amit', 'dev', 'ishita', 'shreya', 'ratan', 'varun', 'manan', 'sumit', 'roopa',
  'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tanya', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'shruti', 'suhani', 'mohit', 'kavitha', 'rehan', 'soham', 'rupali',
] as const;
export const sarvamVoiceLabel = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** Unicode block of each language's letters. Hindi and Marathi share one, so they are told apart by words. */
const SCRIPTS: Array<[RegExp, string]> = [
  [/[\u0980-\u09FF]/g, 'bn-IN'], [/[\u0A00-\u0A7F]/g, 'pa-IN'], [/[\u0A80-\u0AFF]/g, 'gu-IN'], [/[\u0B00-\u0B7F]/g, 'od-IN'], [/[\u0B80-\u0BFF]/g, 'ta-IN'],
  [/[\u0C00-\u0C7F]/g, 'te-IN'], [/[\u0C80-\u0CFF]/g, 'kn-IN'], [/[\u0D00-\u0D7F]/g, 'ml-IN'], [/[\u0900-\u097F]/g, 'hi-IN'],
];
const MARATHI = /\u0933|(?:^|\s)(?:\u0906\u0939\u0947|\u0906\u0923\u093F|\u0928\u093E\u0939\u0940|\u092E\u0940|\u0939\u094B\u0924\u0947)(?=$|[\s.,!?\u0964])/;

/** The language Sarvam is told, from the letters of the text. Latin letters are read as Indian English. Null: a script it does not speak. */
export const sarvamLanguage = (text: string): string | null => {
  const best = SCRIPTS.map(([letters, code]) => ({ code, count: (text.match(letters) || []).length })).sort((a, b) => b.count - a.count)[0];
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  // An Indian sentence with some English words is still that language.
  if (best.count > 0 && best.count * 3 >= latin) return best.code === 'hi-IN' && MARATHI.test(text) ? 'mr-IN' : best.code;
  if (latin > 0) return 'en-IN';
  const other = dominantScript(text)?.script;
  return other && other !== 'Latin' ? null : 'en-IN';
};

/** Cuts a long text at sentence ends, so no request is over the limit. */
export const splitForSarvam = (text: string, limit = SARVAM_LIMIT): string[] => {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit);
    const ends = [...head.matchAll(/[.!?\u0964\n]+\s*/g)].map((match) => match.index! + match[0].length).filter((end) => end > limit / 4);
    const cut = ends.at(-1) ?? (head.lastIndexOf(' ') > limit / 4 ? head.lastIndexOf(' ') + 1 : limit);
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
};

export const sarvamBody = (text: string, language: string, options: { voice?: string; rate?: number } = {}) => ({
  text,
  language_code: language,
  speaker: (options.voice || SARVAM_VOICES[0]).trim().toLowerCase(),
  model: SARVAM_MODEL,
  pace: Math.max(0.5, Math.min(2, 1 + (options.rate ?? 0) / 100)),
  speech_sample_rate: SARVAM_RATE,
  output_audio_codec: 'wav',
});

const fromBase64 = (value: string): Uint8Array => Uint8Array.from(atob(value), (letter) => letter.charCodeAt(0));

/** The header and the sound of a WAV file (the sound is the "data" chunk; other chunks may stand before it). */
const wavParts = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Sarvam answered with something that is not a WAV file.');
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === 'data') return { header: bytes.slice(0, at + 8), data: bytes.subarray(at + 8, Math.min(bytes.length, at + 8 + size)), sizeAt: at + 4 };
    at += 8 + size + (size % 2);
  }
  throw new Error('Sarvam answered with a WAV file that holds no sound.');
};

/** One WAV file out of several of the same format. */
export const joinWavs = (files: Uint8Array[]): Uint8Array => {
  if (files.length === 1) return files[0];
  const parts = files.map(wavParts);
  const { header, sizeAt } = parts[0];
  const length = parts.reduce((sum, part) => sum + part.data.length, 0);
  const out = new Uint8Array(header.length + length);
  out.set(header);
  let at = header.length;
  for (const part of parts) { out.set(part.data, at); at += part.data.length; }
  const view = new DataView(out.buffer);
  view.setUint32(4, out.length - 8, true);
  view.setUint32(sizeAt, length, true);
  return out;
};

export type SarvamOptions = { apiKey: string; voice?: string; rate?: number; fetchImpl?: typeof fetch; timeoutMs?: number };

/** Speaks a text and returns the WAV file. */
export const speakWithSarvam = async (text: string, options: SarvamOptions): Promise<Uint8Array> => {
  const key = options.apiKey.trim();
  if (!key) throw new Error('No Sarvam key is saved on this computer. Add it in Settings, AI providers.');
  const language = sarvamLanguage(text);
  if (!language) throw new Error('Sarvam speaks Indian languages and English. This text is written in another script; choose another engine.');
  const files: Uint8Array[] = [];
  for (const part of splitForSarvam(text)) {
    const response = await (options.fetchImpl ?? fetch)(SARVAM_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(sarvamBody(part, language, options)),
      signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
    });
    const answer = await response.text();
    let json: { audios?: unknown; error?: { message?: string } } = {};
    try { json = JSON.parse(answer); } catch { /* the status says what happened */ }
    if (!response.ok) throw new Error(`Sarvam error (${response.status}): ${json.error?.message || answer.slice(0, 300) || response.statusText}${providerKeyHint('Sarvam', key, response.status)}`);
    const audio = Array.isArray(json.audios) ? json.audios.find((entry): entry is string => typeof entry === 'string' && entry.length > 0) : undefined;
    if (!audio) throw new Error('Sarvam answered without any sound.');
    files.push(fromBase64(audio));
  }
  return joinWavs(files);
};
