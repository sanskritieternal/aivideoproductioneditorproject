import { MediaItem } from '../types';
import { providerKeyHint } from './providerKeyHint.ts';
import { getVideoDuration } from '../utils/helpers';
import { registerBlobUrl } from '../utils/blobRegistry';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { byokProxyBinaryUrl, byokProxyJson, shouldUseByokProxy } from './byokProxyClient';
import { assertProviderOutputReady } from './providerOutputPreflight';
import { trackTask } from './taskCenter';
import { hasExpression, hasTuning, sanitizeTuning, voiceSettingsFor, type ElevenTuning } from './elevenLabsSettings';
import { fetchSpeechModels } from './elevenLabsModels';
import type { Expression } from './voiceMood';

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
  const modelId = opts?.modelId || DEFAULT_MODEL_ID;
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

export const generateSpeechWithElevenLabs = async (
  text: string,
  opts?: { voiceId?: string; modelId?: string; outputFormat?: string; expression?: Expression; tuning?: ElevenTuning; usage?: UsageTag },
): Promise<MediaItem> => trackTask({
  label: 'ElevenLabs voice', kind: 'audio', provider: 'elevenlabs', estimatedMs: 45_000, message: 'Generating voice…',
}, () => generateSpeechWithElevenLabsInner(text, opts));
