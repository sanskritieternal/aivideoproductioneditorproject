// Songs with Eleven Music (plan 103, IMP-06).
// From ElevenLabs' API reference (read 2026-12-23): POST /v1/music with JSON `model_id` and either `prompt` + `music_length_ms` (3,000 to 600,000)
// or `composition_plan` { chunks: [{ text, duration_ms 3,000 to 120,000, positive_styles, negative_styles }] }, never both. `force_instrumental` goes
// only with a prompt. It answers with the audio file (MP3 when no format is asked). Left out, `model_id` means the old music_v1, so it is always sent.
import type { MediaItem } from '../types';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { ELEVENLABS_API_BASE, ELEVENLABS_KEY_STORAGE, extractElevenLabsMessage } from './elevenLabsClone.ts';
import { buildMusicInfo } from './musicInfo.ts';
import { providerKeyHint } from './providerKeyHint.ts';
import { trackTask } from './taskCenter.ts';

export const ELEVEN_MUSIC_MODEL = 'music_v2_5';
export const ELEVEN_MUSIC_SECONDS = { min: 3, max: 600 } as const;
export const ELEVEN_PART_SECONDS = { min: 3, max: 120 } as const;

/** One part of a song: a verse, a chorus, a quiet ending. */
export type ElevenMusicPart = { text: string; seconds: number; styles?: string[]; avoid?: string[] };
export type ElevenMusicOptions = { seconds?: number; instrumental?: boolean; parts?: ElevenMusicPart[]; usage?: UsageTag };

const clampMs = (seconds: number, range: { min: number; max: number }): number =>
  Math.round(Math.min(range.max, Math.max(range.min, Number.isFinite(seconds) ? seconds : range.min)) * 1000);
const clean = (list?: string[]): string[] => (list ?? []).map((entry) => entry.trim()).filter(Boolean);

export const buildElevenMusicBody = (prompt: string, opts: Pick<ElevenMusicOptions, 'seconds' | 'instrumental' | 'parts'> = {}) => {
  const words = String(prompt || '').trim();
  if (opts.parts?.length) {
    const chunks = opts.parts.map((part, index) => {
      const text = part.text.trim();
      if (!text) throw new Error(`Write the words or a description for part ${index + 1}.`);
      // the description of the whole song is a style of every part: a plan has no place for a general prompt
      return { text, duration_ms: clampMs(part.seconds, ELEVEN_PART_SECONDS), positive_styles: clean([words, ...(part.styles ?? [])]), negative_styles: clean(part.avoid) };
    });
    return { model_id: ELEVEN_MUSIC_MODEL, composition_plan: { chunks } };
  }
  if (!words) throw new Error('Describe the music first.');
  return {
    model_id: ELEVEN_MUSIC_MODEL,
    prompt: words,
    ...(opts.seconds !== undefined ? { music_length_ms: clampMs(opts.seconds, ELEVEN_MUSIC_SECONDS) } : {}),
    ...(opts.instrumental ? { force_instrumental: true } : {}),
  };
};

const storedKey = (): string => { try { return localStorage.getItem(ELEVENLABS_KEY_STORAGE) || ''; } catch { return ''; } };
export const hasElevenMusicKey = (): boolean => Boolean(storedKey().trim());

export type ElevenMusicDeps = {
  apiKey?: string;
  fetch?: typeof fetch;
  toUrl?: (blob: Blob) => string | Promise<string>;
  measure?: (url: string) => Promise<number>;
  record?: typeof recordUsage;
};

export const generateMusicWithElevenLabs = async (prompt: string, opts: ElevenMusicOptions = {}, deps: ElevenMusicDeps = {}): Promise<MediaItem> => {
  const body = buildElevenMusicBody(prompt, opts);
  const key = (deps.apiKey ?? storedKey()).trim();
  if (!key) throw new Error('Eleven Music needs your ElevenLabs key. Add it in Settings first.');
  const stop = new AbortController();
  return trackTask({ label: 'Eleven Music', kind: 'audio', provider: 'elevenlabs', modelId: ELEVEN_MUSIC_MODEL, estimatedMs: 60_000, message: 'Composing…', cancel: () => stop.abort() }, async () => {
    const response = await (deps.fetch ?? fetch)(`${ELEVENLABS_API_BASE}/music`, {
      method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal,
    });
    if (!response.ok) {
      const said = extractElevenLabsMessage(await response.text().catch(() => ''));
      throw new Error(`Eleven Music could not make this song (HTTP ${response.status}).${said ? ` ElevenLabs said: ${said}` : ''}${providerKeyHint('ElevenLabs', key, response.status)}`);
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error('Eleven Music answered with an empty file.');
    const url = await (deps.toUrl ?? (async (value: Blob) => (await import('../utils/blobRegistry')).registerBlobUrl(value)))(blob);
    const measured = await (deps.measure ?? (async (address: string) => (await import('../utils/helpers')).getVideoDuration(address)))(url).catch(() => 0);
    const chunks = 'composition_plan' in body ? body.composition_plan?.chunks : undefined;
    const askedMs = chunks ? chunks.reduce((sum, chunk) => sum + chunk.duration_ms, 0) : 'music_length_ms' in body ? body.music_length_ms : undefined;
    const duration = measured > 0 ? measured : askedMs ? askedMs / 1000 : undefined;
    (deps.record ?? recordUsage)({ provider: 'elevenlabs', model: ELEVEN_MUSIC_MODEL, kind: 'audio', units: (duration ?? 0) / 60, unitLabel: 'minute', note: 'Eleven Music', ...usageFields(opts.usage) });
    const lyrics = chunks?.map((chunk) => chunk.text).join('\n\n');
    const about = prompt.trim() || (lyrics ?? '');
    return {
      id: `eleven-music-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `eleven_music_${about.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'track'}.mp3`,
      type: 'audio', url, source: 'generated', generatedBy: 'Eleven Music', prompt: about, duration,
      musicInfo: buildMusicInfo({ provider: 'ElevenLabs', model: ELEVEN_MUSIC_MODEL, lyrics }),
    };
  });
};
