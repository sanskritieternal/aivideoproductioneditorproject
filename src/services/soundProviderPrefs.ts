import { MUSIC_KEY_PROVIDER, getAiProviderDefaults, getDefaultVoiceModel, type MusicProviderDefault } from './aiProviderDefaults.ts';
import { getConfiguredProviderIds, resolveAppWideProvider } from './appWidePreferredProvider.ts';

/** What the Sound page can speak with. The Settings default may be a free or offline engine too, which is for narration. */
export type SoundVoiceProvider = 'elevenlabs' | 'minimax' | 'custom';
type SoundProviderPrefs = { voice?: SoundVoiceProvider; music?: MusicProviderDefault; voiceModelId?: string };
const STORAGE_KEY = 'sound_provider_prefs_v1';

export const soundProviderScope = (projectPath?: string | null, projectName?: string | null): string =>
  (projectPath || projectName || 'default').trim().toLowerCase();

export const readSoundProviderPrefs = (scope: string): SoundProviderPrefs => {
  if (typeof window === 'undefined') return {};
  try {
    const all = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, SoundProviderPrefs>;
    const stored = all?.[scope];
    if (!stored || typeof stored !== 'object') return {};
    return {
      ...(stored.voice === 'elevenlabs' || stored.voice === 'minimax' || stored.voice === 'custom' ? { voice: stored.voice } : {}),
      ...(stored.music && Object.hasOwn(MUSIC_KEY_PROVIDER, stored.music) ? { music: stored.music } : {}),
      ...(typeof stored.voiceModelId === 'string' && stored.voiceModelId.trim() && stored.voiceModelId.trim().length <= 100 ? { voiceModelId: stored.voiceModelId.trim() } : {}),
    };
  } catch { return {}; }
};

export const resolveSoundProviders = (scope: string): { voice: SoundVoiceProvider; music: MusicProviderDefault; voiceModelId: string } => {
  const defaults = getAiProviderDefaults();
  // The Sound page speaks through ElevenLabs, MiniMax or a voice endpoint; a free or offline engine chosen as the default is for narration.
  const soundVoiceDefault: 'elevenlabs' | 'minimax' | 'custom' = defaults.voice === 'minimax' || defaults.voice === 'custom' ? defaults.voice : 'elevenlabs';
  const voice = resolveAppWideProvider({
    workflow: 'voice',
    fallbackProvider: soundVoiceDefault === 'minimax' ? 'replicate' : soundVoiceDefault,
    fallbackModelId: getDefaultVoiceModel(),
    configuredProviders: getConfiguredProviderIds(),
  });
  const music = resolveAppWideProvider({
    workflow: 'music',
    fallbackProvider: MUSIC_KEY_PROVIDER[defaults.music],
    fallbackModelId: defaults.music,
    configuredProviders: getConfiguredProviderIds(),
  });
  const resolvedVoice: SoundVoiceProvider = voice.source === 'preferred-provider' && voice.provider === 'replicate' ? 'minimax' : soundVoiceDefault;
  const resolvedMusic: MusicProviderDefault = music.source === 'preferred-provider' && music.provider === 'replicate' ? 'lyria2' : music.source === 'preferred-provider' && music.provider === 'sonauto' ? 'sonauto-v3' : defaults.music;
  return { voice: resolvedVoice, music: resolvedMusic, voiceModelId: voice.modelId, ...readSoundProviderPrefs(scope) };
};

export const saveSoundProviderPref = (scope: string, patch: SoundProviderPrefs): void => {
  if (typeof window === 'undefined') return;
  try {
    const all = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, SoundProviderPrefs>;
    all[scope] = { ...readSoundProviderPrefs(scope), ...patch };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* storage unavailable */ }
};
