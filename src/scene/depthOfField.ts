/**
 * Depth of field from the standard thin-lens formulas.
 *
 * H = f*f / (N*c) + f          hyperfocal distance
 * near = s(H - f) / (H + s - 2f)     far = s(H - f) / (H - s), endless when s >= H
 *
 * f focal length, N f-stop, s focus distance, c the largest blur spot that still looks sharp
 * (sensor diagonal / 1500). All distances are measured along the lens axis.
 */
import type { StageCamera, StageCharacter } from './stageModel.ts';
import { eyeHeightM, forwardVector } from './stageModel.ts';

export const DEFAULT_F_STOP = 2.8;
export const DEFAULT_FOCUS_M = 3;

export const blurLimitMm = (sensorWidthMm: number, sensorHeightMm: number): number => Math.hypot(sensorWidthMm, sensorHeightMm) / 1500;

export type DepthOfField = { nearM: number; farM: number; focusM: number; hyperfocalM: number };

export const depthOfField = (input: { focalLengthMm: number; fStop: number; focusM: number; blurMm: number }): DepthOfField => {
  const f = Math.max(0.1, input.focalLengthMm);
  const n = Math.max(0.1, input.fStop);
  const c = Math.max(1e-5, input.blurMm);
  const s = Math.max(f * 1.001, input.focusM * 1000);
  const h = (f * f) / (n * c) + f;
  const near = (s * (h - f)) / (h + s - 2 * f);
  const far = s >= h ? Infinity : (s * (h - f)) / (h - s);
  return { nearM: near / 1000, farM: far / 1000, focusM: s / 1000, hyperfocalM: h / 1000 };
};

/** Distance of a point along the lens axis (negative = behind the camera). */
export const axisDepthM = (cam: Pick<StageCamera, 'position' | 'yawDeg' | 'pitchDeg'>, p: { x: number; y: number; z: number }): number => {
  const f = forwardVector(cam.yawDeg, cam.pitchDeg);
  return (p.x - cam.position.x) * f.x + (p.y - cam.position.y) * f.y + (p.z - cam.position.z) * f.z;
};

const eyeOf = (chr: StageCharacter) => ({ x: chr.position.x, y: eyeHeightM(chr), z: chr.position.z });

export type CameraFocus = DepthOfField & { fStop: number; auto: boolean; onId?: string };

/**
 * Focus of a stage camera. Without a saved focus distance the focus sits on `lead` (the figure nearest the
 * middle of the picture), so an unset camera still gives useful lines; `auto` says so.
 */
export const cameraFocus = (cam: StageCamera, lead?: StageCharacter | null): CameraFocus => {
  const fStop = cam.fStop ?? DEFAULT_F_STOP;
  const auto = cam.focusDistanceM === undefined;
  const leadDepth = lead ? axisDepthM(cam, eyeOf(lead)) : 0;
  const focusM = cam.focusDistanceM ?? (leadDepth > 0.05 ? leadDepth : DEFAULT_FOCUS_M);
  return {
    ...depthOfField({ focalLengthMm: cam.focalLengthMm, fStop, focusM, blurMm: blurLimitMm(cam.sensorWidthMm, cam.sensorHeightMm) }),
    fStop,
    auto,
    ...(auto && lead && leadDepth > 0.05 ? { onId: lead.id } : {}),
  };
};

/** 'sharp', or on which side the figure's eyes fall out of focus. */
export const focusOf = (cam: StageCamera, focus: DepthOfField, chr: StageCharacter): 'sharp' | 'too-near' | 'too-far' => {
  const d = axisDepthM(cam, eyeOf(chr));
  if (d < focus.nearM - 1e-6) return 'too-near';
  return d > focus.farM + 1e-6 ? 'too-far' : 'sharp';
};
