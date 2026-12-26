/**
 * Which text models can also read pictures, for the Picture checks choice (plan 107). A model is offered for picture checks only when it is
 * known to take pictures; a saved custom endpoint is offered when the person ticked "can read pictures". The match is by the model id the
 * provider documents, so an unknown id is not offered: better one choice missing than a check that fails on the first picture.
 */

/** Model-id patterns per provider id (the registry's provider ids). */
const PICTURE_MODEL_PATTERNS: Readonly<Record<string, readonly RegExp[]>> = {
  'openai-api': [/^gpt-4o/, /^gpt-4\.1/, /^gpt-5/, /^o[34]/],
  anthropic: [/^claude-/],
  moonshot: [/^kimi-k3/, /vision/],
  deepseek: [/vl/, /vision/, /^deepseek-flash/],
  zai: [/^glm-.*v/, /vision/],
  dashscope: [/^qwen.*vl/, /^qvq/],
  mistral: [/pixtral/, /^mistral-(medium|small)-latest/, /^mistral-small-3/],
  xai: [/^grok-4/, /vision/, /^grok-2-vision/],
  openrouter: [/gpt-(4o|4\.1|5)/, /claude/, /gemini/, /vision/, /vl\b/, /pixtral/, /llama-3\.2-.*vision/, /llama-4/, /grok-4/, /kimi-k3/, /qwen.*vl/],
};

/** The models of saved endpoints the person marked as able to read pictures, by endpoint (provider) id. */
export const CUSTOM_PICTURE_MODELS_KEY = 'custom_picture_models_v1';

type StoreLike = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): StoreLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export const readSavedPictureModels = (store: StoreLike | null = defaultStore()): Record<string, string[]> => {
  try {
    const parsed = JSON.parse(store?.getItem(CUSTOM_PICTURE_MODELS_KEY) || '{}');
    const result: Record<string, string[]> = {};
    for (const [provider, ids] of Object.entries(parsed || {})) if (Array.isArray(ids)) result[provider] = ids.filter((id): id is string => typeof id === 'string');
    return result;
  } catch { return {}; }
};

export const setSavedPictureModel = (providerId: string, modelId: string, takes: boolean, store: StoreLike | null = defaultStore()): void => {
  const all = readSavedPictureModels(store);
  const next = new Set(all[providerId] || []);
  if (takes) next.add(modelId); else next.delete(modelId);
  if (next.size) all[providerId] = [...next]; else delete all[providerId];
  try { store?.setItem(CUSTOM_PICTURE_MODELS_KEY, JSON.stringify(all)); } catch { /* the mark just does not persist */ }
};

export const modelReadsPictures = (providerId: string, modelId: string, saved?: { takesPictures?: boolean }, store: StoreLike | null = defaultStore()): boolean => {
  if (saved?.takesPictures) return true;
  const id = modelId.trim();
  if (!id) return false;
  if ((readSavedPictureModels(store)[providerId] || []).includes(id)) return true;
  return (PICTURE_MODEL_PATTERNS[providerId] || []).some((pattern) => pattern.test(id.toLowerCase()));
};
