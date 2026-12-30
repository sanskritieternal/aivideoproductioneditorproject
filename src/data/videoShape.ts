/** The frame shapes each fal video model takes (from the request types in falAiService). The project's shape is sent when the model has it (audit F-0104). */
export const WAN_SHAPES = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const;
export const SEEDANCE_SHAPES = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const;
export const PIXVERSE_SHAPES = ['16:9', '4:3', '1:1', '3:4', '9:16', '2:3', '3:2', '21:9'] as const;
export const GROK_SHAPES = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'] as const;

/** The wanted shape when the model takes it, else the upright or wide one that is closest. */
export const shapeFor = <T extends string>(wanted: string | undefined, takes: readonly T[]): T => {
  if (wanted && (takes as readonly string[]).includes(wanted)) return wanted as T;
  const [w, h] = String(wanted || '16:9').split(':').map(Number);
  const upright = h > w && (takes as readonly string[]).includes('9:16');
  return (upright ? '9:16' : '16:9') as T;
};

/** What a later part of a long shot is told, so the line is not spoken again and the action is not restarted (audit F-0059). */
export const LATER_PART_NOTE = 'This clip carries on the same movement from its first picture. Do not start the action again. Nobody speaks.';

/** Kept paid parts of a long shot are reused only while the shot would be filmed the same way (audit F-0060). */
export const chainKey = (model: string, seconds: readonly number[], prompt: string, startFrame: string): string => {
  let hash = 0;
  for (const char of `${prompt}|${startFrame}`) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return `${model}:${seconds.join('+')}:${hash}`;
};
