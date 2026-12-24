import { MediaItem } from '../types';
import { providerKeyHint } from './providerKeyHint.ts';
import { getVideoDuration } from '../utils/helpers';
import { registerBlobUrl } from '../utils/blobRegistry';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { byokProxyBinaryUrl, byokProxyJson, shouldUseByokProxy } from './byokProxyClient';
import { assertProviderOutputReady } from './providerOutputPreflight';
import { trackTask } from './taskCenter';
import { hasExpression, hasTuning, sanitizeTuning, voiceSettingsFor, type ElevenTuning } from './elevenLabsSettings';
import { fetchSpeechModels, speechModelFor } from './elevenLabsModels';
import type { Expression } from './voiceMood';
import { DIALOGUE_MODEL, dialogueParts, speakDialogue, type DialogueTurn } from './elevenDialogue';

const KEY_REJECTED = 'ElevenLabs rejected the key. Check it in Settings, AI providers.';

const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const DEFAULT_OUTPUT_FORMAT = 'mp3_44100_128';

const getElevenLabsKeyOptional = () => localStorage.getItem('elevenlabs_api_key');

export type ElevenLabsVoice = {
  voice_id: string;
  name: string;
  category?: string;
  description?: string;
  labels?: Record<string, string>;
  preview_url?: string;
};

export const fetchElevenLabsVoices = async (): Promise<ElevenLabsVoice[]> => {
  const key = getElevenLabsKeyOptional();
  const managedProxy = shouldUseByokProxy('elevenlabs');
  assertProviderOutputReady('elevenlabs', Boolean(key), managedProxy);
  if (!key && managedProxy) {
    const data = await byokProxyJson<{ voices?: ElevenLabsVoice[] }>({
      provider: 'elevenlabs',
      url: `${ELEVENLABS_API_BASE}/voices`,
      method: 'GET',
      usage: {
        kind: 'other',
        model: 'elevenlabs/voices',
        units: 1,
      },
      meta: {
        billable: false,
        note: 'ElevenLabs voice list',
      },
    });
    return (data?.voices || []) as ElevenLabsVoice[];
  }

  const response = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
    headers: {
      'xi-api-key': key,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    if (response.status === 401) throw new Error(KEY_REJECTED);
    const body = await response.text().catch(() => '');
    throw new Error(`ElevenLabs Voice List Error (${response.status}): ${body || response.statusText}${providerKeyHint('ElevenLabs', key, response.status)}`);
  }

  const data = await response.json();
  return (data?.voices || []) as ElevenLabsVoice[];
};

const generateSpeechWithElevenLabsInner = async (
  text: string,
  opts?: { voiceId?: string; modelId?: string; outputFormat?: string; expression?: Expression; tuning?: ElevenTuning; usage?: UsageTag },
): Promise<MediaItem> => {
  const key = getElevenLabsKeyOptional();
  const managedProxy = shouldUseByokProxy('elevenlabs');
  assertProviderOutputReady('elevenlabs', Boolean(key), managedProxy);
  const voiceId = opts?.voiceId || DEFAULT_VOICE_ID;
  const modelId = speechModelFor(opts?.modelId, text);
  const outputFormat = opts?.outputFormat || DEFAULT_OUTPUT_FORMAT;
  // A mood or speed in the line changes the voice's own settings for this line; the managed proxy has no route for reading them, so there the line is spoken as usual.
  // A model that takes no style setting (the account's model list says which) gets no change of speed, stability and style.
  // The speed, stability, similarity and style the user set on the page follow the same rule: a model that takes none of them gets none.
  let expression = opts?.expression;
  let tuning = sanitizeTuning(opts?.tuning);
  if (key && (hasExpression(expression) || hasTuning(tuning)) && modelId !== DEFAULT_MODEL_ID) {
    const chosen = (await fetchSpeechModels({ apiKey: key })).find((entry) => entry.id === modelId);
    if (chosen?.canUseStyle === false) { expression = undefined; tuning = undefined; }
  }
  const voiceSettings = key && (hasExpression(expression) || hasTuning(tuning)) ? await voiceSettingsFor(voiceId, expression, { apiKey: key, tuning }) : undefined;
  const requestBody = {
    text,
    model_id: modelId,
    output_format: outputFormat,
    ...(voiceSettings ? { voice_settings: voiceSettings } : {}),
  };

  if (!key && managedProxy) {
    const audioUrl = await byokProxyBinaryUrl({
      provider: 'elevenlabs',
      url: `${ELEVENLABS_API_BASE}/text-to-speech/${voiceId}`,
      method: 'POST',
      headers: {
        Accept: 'audio/mpeg',
      },
      body: requestBody,
      usage: {
        kind: 'audio',
        model: modelId,
        units: Math.max(1, Math.ceil(text.length / 900)),
      },
      meta: {
        billable: true,
        note: 'ElevenLabs TTS generation',
      },
    });

    let duration: number | undefined;
    try {
      duration = await getVideoDuration(audioUrl);
    } catch (e) {
      duration = 5;
    }

    recordUsage({
      provider: 'elevenlabs',
      model: modelId,
      kind: 'audio',
      units: Math.max(0.01, (duration || 0) / 60),
      unitLabel: 'minute',
      note: 'ElevenLabs TTS',
      ...usageFields(opts?.usage),
    });

    return {
      id: `elevenlabs-${Date.now()}`,
      name: `elevenlabs_${text.slice(0, 15)}.mp3`,
      type: 'audio',
      url: audioUrl,
      source: 'generated',
      duration,
    };
  }

  const response = await fetch(`${ELEVENLABS_API_BASE}/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': key,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    if (response.status === 401) throw new Error(KEY_REJECTED);
    const body = await response.text().catch(() => '');
    throw new Error(`ElevenLabs API Error (${response.status}): ${body || response.statusText}${providerKeyHint('ElevenLabs', key, response.status)}`);
  }

  const audioBlob = await response.blob();
  const audioUrl = registerBlobUrl(audioBlob);

  let duration: number | undefined;
  try {
    duration = await getVideoDuration(audioUrl);
  } catch (e) {
    duration = 5;
  }

  recordUsage({
    provider: 'elevenlabs',
    model: modelId,
    kind: 'audio',
    units: Math.max(0.01, (duration || 0) / 60),
    unitLabel: 'minute',
    note: 'ElevenLabs TTS',
    ...usageFields(opts?.usage),
  });

  return {
    id: `elevenlabs-${Date.now()}`,
    name: `elevenlabs_${text.slice(0, 15)}.mp3`,
    type: 'audio',
    url: audioUrl,
    source: 'generated',
    duration,
  };
};

/** Several speakers in one recording. More than one item when the conversation is longer than one request may be. */
export const generateDialogue = (turns: Array<DialogueTurn & { shown?: string; speaker?: string | null }>, onPart?: (done: number, total: number) => void): Promise<MediaItem[]> => trackTask({
  label: 'ElevenLabs conversation', kind: 'audio', provider: 'elevenlabs', estimatedMs: 60_000, message: 'Speaking the conversation…',
}, async () => {
  const files = await speakDialogue(turns, { apiKey: getElevenLabsKeyOptional() || '', onPart });
  const parts = dialogueParts(turns) as Array<typeof turns>;
  return Promise.all(files.map(async (file, index): Promise<MediaItem> => {
    const url = registerBlobUrl(file);
    const duration = await getVideoDuration(url).catch(() => undefined);
    recordUsage({ provider: 'elevenlabs', model: DIALOGUE_MODEL, kind: 'audio', units: Math.max(0.01, (duration || 0) / 60), unitLabel: 'minute', note: 'ElevenLabs conversation' });
    return {
      id: `elevenlabs-dialogue-${Date.now()}-${index}`, name: `conversation${files.length > 1 ? `_${index + 1}` : ''}.mp3`, type: 'audio', url, source: 'generated', generatedBy: 'ElevenLabs conversation (Eleven v3)',
      prompt: parts[index].map((turn) => `${turn.speaker ? `${turn.speaker}: ` : ''}${turn.shown ?? turn.text}`).join('\n'), duration,
    };
  }));
});

export const generateSpeechWithElevenLabs = async (
  text: string,
  opts?: { voiceId?: string; modelId?: string; outputFormat?: string; expression?: Expression; tuning?: ElevenTuning; usage?: UsageTag },
): Promise<MediaItem> => trackTask({
  label: 'ElevenLabs voice', kind: 'audio', provider: 'elevenlabs', estimatedMs: 45_000, message: 'Generating voice…',
}, () => generateSpeechWithElevenLabsInner(text, opts));
