// The voice each engine starts with on the Voice page (an ElevenLabs, MiniMax or custom voice has no default: it is the user's own id).
// Pure data, so the agent tools can read it without the browser; voiceStudio.ts builds its table from it.
export const DEFAULT_VOICES = {
  edge: 'en-US-AriaNeural', azure: 'en-US-AriaNeural', windows: 'Microsoft Zira Desktop', local: 'af_heart', gemini: 'Kore', sarvam: 'shubh', elevenlabs: '', minimax: '', custom: '',
} as const;

/** An engine of the Voice page. */
export type VoiceEngineId = keyof typeof DEFAULT_VOICES;

/**
 * The engines that can be the Settings default voice, in the order the Defaults tab lists them. It holds every engine of the Voice page
 * (a test checks it against voiceStudio.ts), so an engine added there shows up as a default choice too. `key` is the Settings key that
 * engine needs, '' when it needs none; `check` says what this page cannot tell (installed on this computer, an endpoint of yours).
 */
export const VOICE_DEFAULT_CHOICES: ReadonlyArray<{ id: VoiceEngineId; label: string; key: '' | 'elevenlabs' | 'replicate' | 'gemini' | 'azure' | 'sarvam'; note?: string }> = [
  { id: 'elevenlabs', label: 'ElevenLabs', key: 'elevenlabs' },
  { id: 'minimax', label: 'MiniMax (Replicate)', key: 'replicate' },
  { id: 'edge', label: 'Edge neural voices (free)', key: '', note: 'Free, no key. Desktop app only; needs an internet connection.' },
  { id: 'azure', label: 'Azure neural voices', key: 'azure', note: 'Needs your Azure Speech key and region, set on the Voice page.' },
  { id: 'windows', label: 'Windows voices', key: '', note: 'Voices installed on this computer. This page cannot tell which are.' },
  { id: 'local', label: 'Local voices (offline)', key: '', note: 'Installed on the Voice page; this page cannot tell if it is.' },
  { id: 'gemini', label: 'Gemini voices', key: 'gemini' },
  { id: 'sarvam', label: 'Sarvam (Indian languages)', key: 'sarvam' },
  { id: 'custom', label: 'Your voice endpoint', key: '' },
];
