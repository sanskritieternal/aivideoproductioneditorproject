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

export const modelReadsPictures = (providerId: string, modelId: string, saved?: { takesPictures?: boolean }): boolean => {
  if (saved?.takesPictures) return true;
  const id = modelId.trim().toLowerCase();
  if (!id) return false;
  return (PICTURE_MODEL_PATTERNS[providerId] || []).some((pattern) => pattern.test(id));
};
