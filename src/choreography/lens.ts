/**
 * Lens maths of the sketchbook: field of view and focus.
 *
 * The sketch camera is a full-frame camera with a 16:9 picture: a sensor area of 36 x 20.25 mm. Focus uses the shared
 * depth-of-field formulas of Scene Map (src/scene/depthOfField.ts), with the same limit for "sharp" (sensor diagonal / 1500).
 */
import { blurLimitMm, depthOfField, type DepthOfField } from '../scene/depthOfField.ts';
import type { ChoreographyObserverCamera, ChoreographyShotScore } from './types.ts';

export const SENSOR = { widthMm: 36, heightMm: 20.25 };
const DEG = 180 / Math.PI;
const lensMm = (focalLengthMm: number): number => (Number.isFinite(focalLengthMm) && focalLengthMm > 0 ? focalLengthMm : 35);
const stopOf = (fStop: number): number => (Number.isFinite(fStop) && fStop > 0 ? fStop : 4);

export const verticalFovDeg = (focalLengthMm: number): number => 2 * Math.atan(SENSOR.heightMm / 2 / lensMm(focalLengthMm)) * DEG;
export const horizontalFovDeg = (focalLengthMm: number): number => 2 * Math.atan(SENSOR.widthMm / 2 / lensMm(focalLengthMm)) * DEG;

/** Nearest and farthest sharp distance. `farM` is Infinity when everything behind the focus is sharp. */
export const focusRange = (focalLengthMm: number, fStop: number, focusM: number, blurMm = blurLimitMm(SENSOR.widthMm, SENSOR.heightMm)): DepthOfField =>
  depthOfField({ focalLengthMm: lensMm(focalLengthMm), fStop: stopOf(fStop), focusM: Number.isFinite(focusM) && focusM > 0 ? focusM : 4, blurMm });

type Focusable = Pick<ChoreographyShotScore & ChoreographyObserverCamera, 'focusM' | 'focusToM'>;
/** Focus distance at `progress` (0 to 1) of the shot. Without a `focus` line the focus follows the look-at point. */
export const focusAt = (cam: Focusable, progress: number, lookAtDistanceM: number): number => {
  if (cam.focusM === undefined) return lookAtDistanceM > 0 ? lookAtDistanceM : 4;
  if (cam.focusToM === undefined) return cam.focusM;
  return cam.focusM + (cam.focusToM - cam.focusM) * Math.max(0, Math.min(1, progress));
};

export const metres = (value: number): string => (Number.isFinite(value) ? `${value < 10 ? value.toFixed(2) : value.toFixed(1)} m` : 'no end');
