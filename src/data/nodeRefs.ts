/** Image models of the Nodes page that have no place for a connected picture (audit F-0041): the picture would be dropped in silence. */
const TEXT_ONLY = new Set(['Nano Banana 3', 'Flux', 'Z-Image', 'Z-Turbo', 'Qwen', 'Qwen Image Max (FAL)', 'Grok Imagine (FAL)', 'Runway Gen-4 Turbo']);

/** Why this model cannot take the connected picture, or '' when it can. */
export const pictureProblem = (model: string, isSketch = false): string => {
  if (TEXT_ONLY.has(model)) return `${model} cannot take a connected picture, so nothing was sent. Disconnect the picture or choose a model that takes one (for example Nano Banana Pro or Seedream).`;
  if (isSketch && model === 'Gemini 3 Pro (Replicate)') return `${model} cannot take a sketch or pose picture, so nothing was sent. Choose Gemini 3 Pro or Nano Banana 2 (fast).`;
  return '';
};

/** Node types whose result is paid for, so it goes to the media bin the moment it arrives (audit F-0003). */
export const PAID_NODE_TYPES = new Set(['model', 'video', 'upscale', 'sketch', 'openpose', 'depth', 'faceRestore', 'bgRemove', 'rife', 'music', 'sfx']);
