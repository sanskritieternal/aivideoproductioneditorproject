/** What a question to the chosen text model costs, as one line beside the button. */
import { PIPELINE_TEXT_PROVIDERS, getResolvedPipelineTextSelection } from '../services/pipelineTextService';
import type { PriceAsk } from '../services/priceLine';

export const textModelName = (): string => {
  const { selection } = getResolvedPipelineTextSelection();
  return PIPELINE_TEXT_PROVIDERS.find((entry) => entry.id === selection.providerId)?.label ?? 'the text model';
};

/** Gemini by key is billed by the word and has no row in the price list, so the line says that; the others say whose limits they use. */
export const textModelPrice = (): PriceAsk => {
  const { selection } = getResolvedPipelineTextSelection();
  if (selection.providerId === 'gemini-api') return { provider: 'gemini', kind: 'other', model: selection.modelId || 'gemini-text' };
  return { free: selection.providerId === 'local-server' ? 'Cost: none. It runs on your own server.' : 'Cost: no charge for each question. It uses the limits of your signed-in account.' };
};
