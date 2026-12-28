/** Makes the picture of one cast member with the picture model of the series Setup (APP-1140). Kept apart from the prompt so the prompt tests need no services. */
import type { CastMember, Series } from './types';
import { castPictureAspect, castPicturePrompt } from './castPicture';
import { findEndpointChoice } from '../services/customEndpoints';
import { generateWithEndpoint } from '../services/endpointGenerate';
import { generateImageWithNano } from '../services/geminiService';

/** The picture as a data address, so it stays with the series when the folder of a project moves. */
export const makeCastPicture = async (series: Series, member: CastMember): Promise<string> => {
  const prompt = castPicturePrompt(series, member);
  const aspectRatio = castPictureAspect(member.kind);
  const model = series.setup?.imageModel?.trim();
  const item = model && findEndpointChoice(model, 'image')
    ? await generateWithEndpoint(model, 'image', { prompt, aspectRatio })
    : await generateImageWithNano(prompt, { aspectRatio, imageSize: series.setup?.imageResolution });
  if (!item.url) throw new Error('The picture model sent nothing back.');
  return item.url;
};
