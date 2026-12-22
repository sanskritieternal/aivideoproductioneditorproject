// Sound effects from a description, with ElevenLabs (plan 103, FIX-11). A music model was offered for this before; it answers "rain on a roof" with music.
// From ElevenLabs' API reference (read 2026-12-23): POST /v1/sound-generation with JSON `text`, `duration_seconds` (0.5 to 30; left out = ElevenLabs decides),
// `prompt_influence` (0 to 1), `loop` (true = the end runs smoothly into the start) and `model_id`; it answers with the audio file. Model v2 is removed on 1 March 2027, so v3 is named here.
import type { MediaItem } from '../types';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { ELEVENLABS_API_BASE, ELEVENLABS_KEY_STORAGE, extractElevenLabsMessage } from './elevenLabsClone.ts';

export const SOUND_EFFECT_MODEL = 'eleven_text_to_sound_v3';
export const SOUND_EFFECT_SECONDS = { min: 0.5, max: 30 } as const;

export const clampEffectSeconds = (seconds: number): number => Math.min(SOUND_EFFECT_SECONDS.max, Math.max(SOUND_EFFECT_SECONDS.min, Math.round(seconds * 10) / 10));

const storedKey = (): string => { try { return localStorage.getItem(ELEVENLABS_KEY_STORAGE) || ''; } catch { return ''; } };
export const hasSoundEffectKey = (): boolean => Boolean(storedKey().trim());

export type SoundEffectDeps = {
  apiKey?: string;
  fetch?: typeof fetch;
  toUrl?: (blob: Blob) => string | Promise<string>;
  /** The real length of the audio; without it the asked length is used. */
  measure?: (url: string) => Promise<number>;
  record?: typeof recordUsage;
};

export const buildSoundEffectBody = (text: string, seconds?: number, loop?: boolean) => {
  const words = String(text || '').trim();
  if (!words) throw new Error('Describe the sound first.');
  return { text: words, model_id: SOUND_EFFECT_MODEL, ...(Number.isFinite(seconds) ? { duration_seconds: clampEffectSeconds(seconds as number) } : {}), ...(loop ? { loop: true } : {}) };
};

export const generateSoundEffect = async (text: string, opts: { duration?: number; loop?: boolean; usage?: UsageTag } = {}, deps: SoundEffectDeps = {}): Promise<MediaItem> => {
  const body = buildSoundEffectBody(text, opts.duration, opts.loop);
  const key = (deps.apiKey ?? storedKey()).trim();
  if (!key) throw new Error('Sound effects are made with ElevenLabs. Add your ElevenLabs key in Settings first.');
  const response = await (deps.fetch ?? fetch)(`${ELEVENLABS_API_BASE}/sound-generation?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const said = extractElevenLabsMessage(await response.text().catch(() => ''));
    throw new Error(`ElevenLabs could not make this sound (HTTP ${response.status}).${said ? ` ElevenLabs said: ${said}` : ''}`);
  }
  const blob = await response.blob();
  const url = await (deps.toUrl ?? (async (value: Blob) => (await import('../utils/blobRegistry')).registerBlobUrl(value)))(blob);
  const measured = await (deps.measure ?? (async (address: string) => (await import('../utils/helpers')).getVideoDuration(address)))(url).catch(() => 0);
  const duration = measured > 0 ? measured : body.duration_seconds ?? 5;
  (deps.record ?? recordUsage)({ provider: 'elevenlabs', model: SOUND_EFFECT_MODEL, kind: 'audio', units: duration / 60, unitLabel: 'minute', note: 'ElevenLabs sound effect', ...usageFields(opts.usage) });
  return { id: `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `sfx_${opts.loop ? 'loop_' : ''}${body.text.slice(0, 24)}.mp3`, type: 'audio', url, source: 'generated', duration, prompt: body.text, generatedBy: 'ElevenLabs SFX' };
};
