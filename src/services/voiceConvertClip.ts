// Changes the voice of one audio item with the ElevenLabs voice changer and returns the new item (browser side: it reads the
// clip through the app's media reader and makes the new clip like every other voice clip). The request, the model choice and the
// failure sentences are in elevenLabsConvert.ts; the naming and the word-time rule are in voiceConvert.ts.
import { takeSpend } from './spendGuard.ts';
import type { MediaItem } from '../types';
import { getBase64FromUrl, getVideoDuration } from '../utils/helpers';
import { bytesToUrl } from './voiceStudio';
import { chooseConversionModel, conversionLanguageWarning, convertWithElevenLabs, fetchConversionModels, type ConversionModel } from './elevenLabsConvert';
import { convertedFileName, keepsWordTimings } from './voiceConvert';

export type ConvertClipOptions = {
  removeBackgroundNoise?: boolean;
  /** The language of the clip ("hi"), when known: it decides the model and a warning. */
  language?: string;
  /** Use this voice changer model instead of choosing one from the account's list. */
  modelId?: string;
};

export type ConvertClipResult = { item: MediaItem; model: ConversionModel; warning: string };

const base64ToBytes = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/** The clip with another voice: the same words, timing and delivery. The original item is not touched. Throws a sentence on failure. */
export const convertClipVoice = async (item: MediaItem, target: { voiceId: string; label: string }, options: ConvertClipOptions = {}): Promise<ConvertClipResult> => {
  const { base64, mimeType } = await getBase64FromUrl(item.url);
  // The model list is a help, not a need: when it cannot be read the default model is used and the warning says so.
  const models = await fetchConversionModels().catch(() => [] as ConversionModel[]);
  const model = options.modelId ? { id: options.modelId, name: options.modelId, languages: [], listed: true } : chooseConversionModel(models, options.language);
  const warning = conversionLanguageWarning(model, options.language);
  await takeSpend('voice');
  const result = await convertWithElevenLabs({
    voiceId: target.voiceId, audio: base64ToBytes(base64), mimeType: mimeType || 'audio/mpeg', fileName: item.name, modelId: model.id,
    removeBackgroundNoise: options.removeBackgroundNoise,
  });
  const url = bytesToUrl(result.bytes, result.mimeType);
  let duration: number | undefined;
  try { duration = await getVideoDuration(url); } catch { duration = undefined; }
  const sameLength = keepsWordTimings(item.duration, duration);
  const keepTimings = Boolean(item.wordTimings?.length) && sameLength;
  // A clip timed by its sound keeps where it speaks too: the voice changer says the same words in the same time.
  const keepRuns = !keepTimings && Boolean(item.speechRuns?.length) && sameLength;
  const changed: MediaItem = {
    id: `elevenlabs-vc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: convertedFileName(item.name, target.label),
    type: 'audio',
    url,
    source: 'generated',
    generatedBy: `ElevenLabs voice changer ${target.voiceId}`,
    prompt: item.prompt,
    duration,
    // The word times of the original still fit when the clip is about as long; otherwise captions are estimated or timed again.
    ...(keepTimings ? { wordTimings: item.wordTimings, wordTimingSource: item.wordTimingSource } : {}),
    ...(keepRuns ? { speechRuns: item.speechRuns } : {}),
  };
  return { item: changed, model, warning };
};
