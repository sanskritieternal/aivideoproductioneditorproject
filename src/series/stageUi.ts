/** Plain-words helpers for the place stage panel. */
import { STAGE_LIMIT_BYTES } from './placeStage.ts';

export const sizeText = (bytes: number | undefined): string => {
  const value = Number.isFinite(bytes) ? Math.max(0, bytes as number) : 0;
  if (value < 1024) return `${value} bytes`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

/** "1.2 MB of 5.0 MB (24 %)" and whether it is close to the limit. */
export const sizeLine = (bytes: number | undefined): { text: string; near: boolean } => {
  const value = Number.isFinite(bytes) ? Math.max(0, bytes as number) : 0;
  const share = Math.round((value / STAGE_LIMIT_BYTES) * 100);
  return { text: `${sizeText(value)} of ${sizeText(STAGE_LIMIT_BYTES)} allowed (${share} %)`, near: share >= 80 };
};

/** Reads the text of a scene file. A Set Design export is the scene itself; a wrapper with a `scene` key is accepted too. */
export const sceneFromText = (text: string): unknown => {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('This file is not a 3D scene. It must be a .json file saved from the Set Design page.'); }
  if (value && typeof value === 'object' && 'scene' in (value as Record<string, unknown>) && typeof (value as { scene: unknown }).scene === 'object') return (value as { scene: unknown }).scene;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('This file is not a 3D scene. It must be a .json file saved from the Set Design page.');
  return value;
};
