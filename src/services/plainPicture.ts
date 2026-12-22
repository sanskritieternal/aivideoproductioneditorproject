/**
 * One picture from words (and up to a few of the user's own pictures), for pages outside Project work: brand campaigns, the Design page and ads.
 * Nothing of a project's look goes along. The user picks the model; the spending limit is asked first.
 */
import type { MediaItem } from '../types';
import type { PriceAsk } from './priceLine';
import { checkSpend, recordSpend } from './spendGuard';
import { CUSTOM_ENDPOINT_PREFIX } from './customEndpoints';
import { endpointImageInput, endpointOptions, endpointReferenceLimit } from './endpointPages';
import { getBase64FromUrl } from '../utils/helpers';

export type PlainAspect = '1:1' | '16:9' | '9:16' | '3:4';
export type PlainPictureModel = { id: string; label: string; price: PriceAsk; /** How many of the user's own pictures it can look at. */ references: number };

export const plainPictureModels = (): PlainPictureModel[] => [
  { id: 'imagen', label: 'Nano Banana 3 (Gemini)', price: { provider: 'gemini', kind: 'image', model: 'gemini-nano-banana-3', units: 1 }, references: 0 },
  { id: 'veo-studio-image', label: 'VEO Studio picture', price: { free: 'Counts against your VEO Studio plan' }, references: 3 },
  ...endpointOptions('image').map((option) => ({ id: option.id as string, label: option.label, price: { free: 'Your own endpoint: the app does not know its price' }, references: endpointReferenceLimit(option.id as string) })),
];

const MODEL_KEY = 'plain_picture_model_v1';
export const loadPlainPictureModel = (): string => {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(MODEL_KEY); } catch { /* the first model is used */ }
  const models = plainPictureModels();
  return models.some((model) => model.id === saved) ? saved as string : models[0].id;
};
export const savePlainPictureModel = (id: string): void => { try { window.localStorage.setItem(MODEL_KEY, id); } catch { /* not remembered */ } };

export const drawPlainPicture = async (request: { model: string; prompt: string; aspectRatio: PlainAspect; references?: string[] }): Promise<MediaItem> => {
  const model = plainPictureModels().find((entry) => entry.id === request.model);
  if (!model) throw new Error('Choose a picture model first.');
  const wanted = request.references ?? [];
  if (wanted.length && !model.references) throw new Error(`${model.label} cannot look at your own pictures. Choose VEO Studio or an endpoint that takes pictures.`);
  const gate = checkSpend({ provider: request.model });
  if (!gate.ok) throw new Error(gate.reason || 'The spending limit stops this picture.');
  const references = await Promise.all(wanted.slice(0, model.references).map((url) => getBase64FromUrl(url)));
  recordSpend({ provider: request.model });
  if (request.model.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
    const { generateWithEndpoint } = await import('./endpointGenerate');
    return generateWithEndpoint(request.model, 'image', endpointImageInput(request.model, { prompt: request.prompt, aspectRatio: request.aspectRatio, references }));
  }
  if (request.model === 'veo-studio-image') return (await import('./veoStudioImage')).generateVeoStudioImage({ prompt: request.prompt, aspectRatio: request.aspectRatio, images: references });
  return (await import('./geminiService')).generateImageWithNanoBanana3(request.prompt, request.aspectRatio);
};
