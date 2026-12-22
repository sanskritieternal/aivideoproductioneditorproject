/**
 * Which model does the vision review on the Filming page (APP-502 stage 1c). Two places can set it: a default for
 * all projects (kept in localStorage under its own key) and a choice for one project (kept with the Filming page's
 * per-project UI prefs, not in the project file). "Inherit" follows the default; "embeddings" keeps the current
 * Gemini embedding check only. Nothing here calls a provider.
 */
import { currentModelId } from '../data/modelLifecycle.ts';
import type { VisionProviderId } from './visionReview.ts';

export type VisionReviewModelOption = { provider: VisionProviderId; model: string; label: string };

/**
 * Image-capable models offered in the dropdown. Status follows plan 49: these are listed, not yet run live. Each
 * needs one live review before it is called verified (stage 1d). Only models that accept pictures belong here.
 */
export const VISION_REVIEW_MODELS: readonly VisionReviewModelOption[] = [
  { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
  { provider: 'gemini', model: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { provider: 'openai', model: 'gpt-5-nano', label: 'OpenAI gpt-5-nano' },
  { provider: 'anthropic', model: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { provider: 'anthropic', model: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  // Kimi and DeepSeek document image input as a base64 data URL; the ids are the ones their vision guides name (2026-12-08). Not run with a real key.
  { provider: 'moonshot', model: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro' },
  { provider: 'moonshot', model: 'kimi-k3', label: 'Kimi K3' },
  { provider: 'deepseek', model: 'deepseek-flash', label: 'DeepSeek Flash' },
];

/** The stored choice. 'inherit' follows the default, 'embeddings' is today's Gemini check only, or a model. */
export type VisionReviewSelection = 'inherit' | 'embeddings' | { provider: VisionProviderId; model: string };

/** What the review actually uses after the default is applied. 'embeddings' means no vision review. */
export type EffectiveVisionReview = { mode: 'vision'; provider: VisionProviderId; model: string } | { mode: 'embeddings' };

export const VISION_REVIEW_DEFAULT_KEY = 'vision-review-default';

export const isOfferedVisionModel = (provider: string, model: string): boolean =>
  VISION_REVIEW_MODELS.some((option) => option.provider === provider && option.model === model);

/** Validate a stored selection. Anything unknown is treated as 'inherit', so a bad value never blocks a batch. */
export const parseVisionReviewSelection = (raw: unknown): VisionReviewSelection => {
  if (raw === 'embeddings' || raw === 'inherit') return raw;
  if (raw && typeof raw === 'object') {
    const provider = (raw as { provider?: unknown }).provider;
    const saved = (raw as { model?: unknown }).model;
    // A choice saved for a model that has stopped follows it to its replacement (data/modelLifecycle.ts).
    const model = provider === 'gemini' && typeof saved === 'string' ? currentModelId(saved) : saved;
    if (typeof provider === 'string' && typeof model === 'string' && isOfferedVisionModel(provider, model)) {
      return { provider: provider as VisionProviderId, model };
    }
  }
  return 'inherit';
};

/** Apply the default to a project's selection. With nothing set anywhere, the review stays on embeddings (today's behaviour). */
export const resolveVisionReview = (projectSelection: VisionReviewSelection | undefined, defaultSelection: VisionReviewSelection | undefined): EffectiveVisionReview => {
  const chosen = projectSelection && projectSelection !== 'inherit' ? projectSelection : defaultSelection;
  if (!chosen || chosen === 'inherit' || chosen === 'embeddings') return { mode: 'embeddings' };
  return { mode: 'vision', provider: chosen.provider, model: chosen.model };
};

/** Read the default from localStorage. Missing or broken storage means 'inherit'. */
export const readVisionReviewDefault = (): VisionReviewSelection => {
  if (typeof localStorage === 'undefined') return 'inherit';
  try {
    const raw = localStorage.getItem(VISION_REVIEW_DEFAULT_KEY);
    return raw ? parseVisionReviewSelection(JSON.parse(raw)) : 'inherit';
  } catch {
    return 'inherit';
  }
};

export const writeVisionReviewDefault = (selection: VisionReviewSelection): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(VISION_REVIEW_DEFAULT_KEY, JSON.stringify(selection));
  } catch {
    // Storage full or blocked: the choice still applies for this session through the component state.
  }
};

/** The value a dropdown option stands for, and back. */
export const selectionToOptionValue = (selection: VisionReviewSelection): string =>
  typeof selection === 'string' ? selection : `${selection.provider}:${selection.model}`;

export const optionValueToSelection = (value: string): VisionReviewSelection => {
  if (value === 'inherit' || value === 'embeddings') return value;
  const [provider, ...rest] = value.split(':');
  return parseVisionReviewSelection({ provider, model: rest.join(':') });
};

/** A short label for the dropdown and the default note. */
export const describeVisionReviewSelection = (selection: VisionReviewSelection): string => {
  if (selection === 'inherit' || selection === 'embeddings') return 'Gemini embeddings only';
  return VISION_REVIEW_MODELS.find((option) => option.provider === selection.provider && option.model === selection.model)?.label ?? selection.model;
};
