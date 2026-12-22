/**
 * Audio provider services used by the Sound browser and the MCP sound tools:
 * voice (ElevenLabs, MiniMax Speech 02 HD), music (Lyria 2, Sonauto v3, Eleven Music), SFX
 * (ElevenLabs, Mirelo), stem separation (Demucs) and the local mastering pipeline.
 *
 * Defaults load the real provider modules lazily (they need the browser /
 * Electron runtime); tests install fakes with `setSoundAudioServices`, so no
 * credits are spent while testing.
 */
import type { MediaItem } from '../../types';
import type { ElevenMusicOptions } from '../../services/elevenMusicService';
import type { AudioMasteringRequest, AudioMasteringResult, AudioMasteringStatus } from '../../services/audioMastering/types';

export type SamAudioServiceOptions = {
  includeResidual?: boolean;
  predictSpans?: boolean;
  rerankingCandidates?: number;
  acceleration?: 'fast' | 'balanced' | 'quality';
  outputFormat?: 'wav' | 'mp3';
  sourceName?: string;
  onStatus?: (message: string) => void;
};

export type MireloSfxServiceOptions = {
  textPrompt?: string;
  startOffset?: number;
  duration?: number;
  numSamples?: number;
  seed?: number;
  sourceName?: string;
  onStatus?: (message: string) => void;
};

export type AudioPayload = { base64: string; mimeType: string };

export type SoundAudioServices = {
  elevenLabsSpeech: (text: string, opts: { voiceId?: string; modelId?: string; outputFormat?: string }) => Promise<MediaItem>;
  minimaxSpeech: (text: string, opts: { voice?: string; speed?: number }) => Promise<MediaItem>;
  /** Always about 30 s. */
  lyriaMusic: (prompt: string) => Promise<MediaItem>;
  soundEffect: (prompt: string, opts: { duration?: number; loop?: boolean }) => Promise<MediaItem>;
  sonautoMusic: (prompt: string, opts: { instrumental?: boolean; seconds?: number }) => Promise<MediaItem>;
  sonautoAvailable: () => Promise<boolean>;
  elevenMusic: (prompt: string, opts: Pick<ElevenMusicOptions, 'seconds' | 'instrumental' | 'parts'>) => Promise<MediaItem>;
  demucs: (audio: AudioPayload) => Promise<MediaItem[]>;
  /** SAM Audio: the isolated sound first, then the residual. Source: payload or URL (audio or video). */
  samAudio: (source: AudioPayload | string, prompt: string, opts: SamAudioServiceOptions) => Promise<MediaItem[]>;
  /** Mirelo SFX 2.0: one item per candidate. Source: video payload or URL. */
  mireloSfx: (video: AudioPayload | string, opts: MireloSfxServiceOptions) => Promise<MediaItem[]>;
  /** True when the very same request is already running at fal (running it again only fetches its result). */
  samAudioRunning: (source: AudioPayload | string, prompt: string, opts: SamAudioServiceOptions) => Promise<boolean>;
  mireloSfxRunning: (video: AudioPayload | string, opts: MireloSfxServiceOptions) => Promise<boolean>;
  /** True when a fal call can run (own key, or the team proxy in the browser). */
  falAvailable: () => Promise<boolean>;
  urlToPayload: (url: string) => Promise<AudioPayload>;
  masteringStatus: () => Promise<AudioMasteringStatus>;
  masteringSetup: () => Promise<AudioMasteringStatus>;
  masteringRun: (request: AudioMasteringRequest) => Promise<AudioMasteringResult>;
};

const defaults: SoundAudioServices = {
  elevenLabsSpeech: async (text, opts) => (await import('../../services/elevenLabsService')).generateSpeechWithElevenLabs(text, opts),
  minimaxSpeech: async (text, opts) => (await import('../../services/replicateService')).generateSpeechWithMinimax(text, opts),
  lyriaMusic: async (prompt) => (await import('../../services/replicateService')).generateMusicWithLyria2(prompt),
  soundEffect: async (prompt, opts) => (await import('../../services/elevenLabsSoundEffects.ts')).generateSoundEffect(prompt, opts),
  sonautoMusic: async (prompt, opts) => (await import('../../services/sonautoService')).generateMusicWithSonauto(prompt, opts),
  sonautoAvailable: async () => (await import('../../services/sonautoService')).hasSonautoApiKey(),
  elevenMusic: async (prompt, opts) => (await import('../../services/elevenMusicService.ts')).generateMusicWithElevenLabs(prompt, opts),
  demucs: async (audio) => (await import('../../services/replicateService')).separateAudioWithDemucs(audio),
  samAudio: async (source, prompt, opts) => (await import('../../services/falAudioService')).separateAudioWithSamAudio(source, prompt, opts),
  mireloSfx: async (video, opts) => (await import('../../services/falAudioService')).generateSfxWithMirelo(video, opts),
  samAudioRunning: async (source, prompt, opts) => (await import('../../services/falAudioService')).hasPendingSamAudioRun(source, prompt, opts),
  mireloSfxRunning: async (video, opts) => (await import('../../services/falAudioService')).hasPendingMireloRun(video, opts),
  falAvailable: async () => (await import('../../services/falAudioService')).hasFalAudioAccess(),
  urlToPayload: async (url) => (await import('../../utils/helpers')).getBase64FromUrl(url),
  masteringStatus: async () => (await import('../../services/audioMastering/audioMasteringService')).getAudioMasteringStatus('local'),
  masteringSetup: async () => (await import('../../services/audioMastering/audioMasteringService')).setupAudioMasteringEnvironment('local'),
  masteringRun: async (request) => (await import('../../services/audioMastering/audioMasteringService')).runAudioMasteringJob(request),
};

let services: SoundAudioServices = defaults;

export const getSoundAudioServices = (): SoundAudioServices => services;
export const setSoundAudioServices = (next: Partial<SoundAudioServices>): void => {
  services = { ...services, ...next };
};
export const resetSoundAudioServices = (): void => {
  services = defaults;
};

/** One piece of a cue plan: music from Lyria 2, an effect from ElevenLabs. */
export const makeCueSound = (prompt: string, kind: 'music' | 'sfx', seconds: number): Promise<MediaItem> => (
  kind === 'music' ? getSoundAudioServices().lyriaMusic(prompt) : getSoundAudioServices().soundEffect(prompt, { duration: seconds }));
