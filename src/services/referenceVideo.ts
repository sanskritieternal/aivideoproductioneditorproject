/**
 * One clip from words and reference pictures (product, person, place), with speech, for pages outside Project work. Only models that take several pictures and
 * speak are listed. The spending limit is asked before each clip.
 */
import type { MediaItem } from '../types';
import type { PriceAsk } from './priceLine';
import { checkSpend, recordSpend } from './spendGuard';
import { findEndpointChoice } from './customEndpoints';
import { endpointOptions } from './endpointPages';
import { endpointPictureSupport, endpointVideoShape } from './endpointRunner';
import { hasFalAudioAccess } from './falAudioService';
import { getBase64FromUrl } from '../utils/helpers';

export type ReferenceVideoModel = {
  id: string;
  label: string;
  /** How many pictures it takes. */
  references: number;
  lengths: number[];
  price: (seconds: number) => PriceAsk;
  ready: boolean;
  reason: string;
  /** How its prompt names picture `index` (from 0). */
  nameOf: (index: number, name: string) => string;
};

const NO_FAL = 'Add your fal.ai key in Settings first.';
const fal = (id: string, label: string, model: string, references: number, lengths: number[]): ReferenceVideoModel => {
  const ready = hasFalAudioAccess();
  return { id, label, references, lengths, price: (seconds) => ({ provider: 'fal', kind: 'video', model, units: seconds }), ready, reason: ready ? '' : NO_FAL, nameOf: (index) => `@Image${index + 1}` };
};

export const referenceVideoModels = (): ReferenceVideoModel[] => [
  fal('seedance-2-omni-fal', 'Seedance 2.0 (fal)', 'bytedance/seedance-2.0/reference-to-video', 9, [5, 8, 10, 12, 15]),
  fal('seedance-25-ref-fal', 'Seedance 2.5 (fal)', 'bytedance/seedance-2.5/reference-to-video', 30, [5, 8, 10, 15, 20, 30]),
  ...endpointOptions('video').flatMap((option): ReferenceVideoModel[] => {
    const choice = findEndpointChoice(option.id, 'video');
    if (!choice) return [];
    const { references } = endpointPictureSupport(choice.endpoint, choice.modelId);
    if (references < 2) return [];
    return [{ id: option.id, label: option.label, references, lengths: endpointVideoShape(choice.endpoint, choice.modelId, true).durations, price: () => ({ free: 'Your own endpoint: the app does not know its price' }), ready: true, reason: '', nameOf: (_index, name) => name }];
  }),
];

const MODEL_KEY = 'reference_video_model_v1';
export const loadReferenceVideoModel = (): string => {
  let saved = '';
  try { saved = window.localStorage.getItem(MODEL_KEY) ?? ''; } catch { /* the first ready model is used */ }
  const models = referenceVideoModels();
  return (models.find((model) => model.id === saved) ?? models.find((model) => model.ready) ?? models[0]).id;
};
export const saveReferenceVideoModel = (id: string): void => { try { window.localStorage.setItem(MODEL_KEY, id); } catch { /* not remembered */ } };

export type ReferenceVideoRequest = { model: string; prompt: string; seconds: number; aspectRatio: '9:16' | '16:9'; pictures: Array<{ name: string; url: string }> };
export const makeReferenceVideo = async (request: ReferenceVideoRequest, runItems = 0): Promise<MediaItem> => {
  const model = referenceVideoModels().find((entry) => entry.id === request.model);
  if (!model) throw new Error('Choose a video model first.');
  if (!model.ready) throw new Error(model.reason);
  if (request.pictures.length > model.references) throw new Error(`${model.label} takes at most ${model.references} pictures.`);
  if (!model.lengths.includes(request.seconds)) throw new Error(`${model.label} does not make clips of ${request.seconds} s.`);
  const images = await Promise.all(request.pictures.map(async (picture) => ({ ...(await getBase64FromUrl(picture.url)), name: picture.name })));
  const provider = model.id.endsWith('-fal') ? 'fal' : model.id;
  const gate = checkSpend({ provider, runItems });
  if (!gate.ok) throw new Error(gate.reason || 'The spending limit stops this clip.');
  recordSpend({ provider });
  if (model.id === 'seedance-2-omni-fal') return (await import('./falAiService')).generateVideoWithFalSeedanceReference(request.prompt, { images, duration: request.seconds, aspectRatio: request.aspectRatio, generateAudio: true });
  if (model.id === 'seedance-25-ref-fal') return (await import('./falAiService')).generateVideoWithFalSeedance25Reference(request.prompt, { images, duration: request.seconds, aspectRatio: request.aspectRatio, generateAudio: true });
  const { generateWithEndpoint } = await import('./endpointGenerate');
  return generateWithEndpoint(model.id, 'video', { prompt: request.prompt, aspectRatio: request.aspectRatio, durationSeconds: request.seconds, references: images });
};
