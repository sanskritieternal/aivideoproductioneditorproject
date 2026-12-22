// The voice self-test wired to the app: the real engines, the browser's audio decoder and the transcription chosen in Settings (see
// voiceSelfTest.ts for what it measures). Browser only.
import type { MediaItem } from '../types';
import { customVoiceProblem, engineIsPaid, hasAzureCredentials, isDesktopEngineAvailable, synthesizeVoice, type VoiceSettings } from './voiceStudio';
import { decodeMediaItem } from './voiceSampleDecode';
import { transcribeClipWordTimings } from './voiceCaptions';
import { getBase64FromUrl } from '../utils/helpers';
import { knownLocalInstalled } from './localVoice';
import { audioSampleRate, probeEngines, runSelfTest, type EngineEnv, type EngineProbe, type EngineTestResult, type PageVoice, type SelfTestDeps, type TestEngineId } from './voiceSelfTest';

const hasKey = (name: string): boolean => {
  try { return Boolean(localStorage.getItem(name)?.trim()); } catch { return false; }
};
const hasGeminiKey = (): boolean => {
  if (hasKey('gemini_api_key')) return true;
  try { return Boolean(process.env.API_KEY); } catch { return false; }
};

/** What this computer has set up for each engine right now. */
export const currentEngineEnv = (): EngineEnv => {
  return {
    desktop: { edge: isDesktopEngineAvailable('edge'), azure: isDesktopEngineAvailable('azure'), windows: isDesktopEngineAvailable('windows'), local: isDesktopEngineAvailable('local') },
    localInstalled: knownLocalInstalled(),
    azureCredentials: hasAzureCredentials(),
    serverProblem: customVoiceProblem(),
    serverMetered: engineIsPaid('custom'),
    keys: { gemini: hasGeminiKey(), elevenlabs: hasKey('elevenlabs_api_key'), replicate: hasKey('replicate_api_key'), sarvam: hasKey('sarvam_api_key') },
  };
};

export const probeNow = (): EngineProbe[] => probeEngines(currentEngineEnv());

const realDeps: SelfTestDeps = {
  synth: (text, settings) => synthesizeVoice(text, settings as VoiceSettings) as unknown as ReturnType<SelfTestDeps['synth']>,
  decode: async (item) => {
    const clip = item as unknown as MediaItem;
    const decoded = await decodeMediaItem(clip);
    // The browser decodes everything at its own rate; the rate the engine gave is written in the file.
    let sourceRate: number | undefined;
    try {
      const { base64 } = await getBase64FromUrl(clip.url);
      const binary = atob(base64.slice(0, 20000));
      sourceRate = audioSampleRate(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
    } catch { sourceRate = undefined; }
    return { ...decoded, sourceRate };
  },
  // Played back without key terms: a self-test should cost one transcription, no more.
  hear: async (item) => {
    const timed = await transcribeClipWordTimings(item as unknown as MediaItem, { keyTerms: [] });
    return (timed.wordTimings || []).map((word) => word.text).join(' ');
  },
};

/** Tries the given engines with the real services, one after the other. */
export const testNow = (
  engines: TestEngineId[],
  page: PageVoice,
  language: string,
  options: { hearBack?: boolean; onProgress?: (done: number, total: number, engine: TestEngineId) => void; cancelled?: () => boolean } = {},
): Promise<EngineTestResult[]> => runSelfTest(engines, page, language, realDeps, options);

/** What the agent tool uses: the same two calls, behind one object so tests can replace it. */
export const appSelfTestRunner = {
  probe: probeNow,
  run: (engines: TestEngineId[], language: string, hearBack: boolean, page: PageVoice) => testNow(engines, page, language, { hearBack }),
};
