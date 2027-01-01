/**
 * Canonical Unified 3D Stage CameraPose Contract (PKG-22).
 *
 * Right-handed Y-up coordinate system in meters, camera looking along -Z.
 * Provides lossless conversion helpers between focal length (35mm full-frame)
 * and vertical FOV degrees, plus 2D pixel <-> 3D meter ground-plane mapping.
 */

export type Vec3 = { x: number; y: number; z: number };

export type CameraPose = {
  /** World-space position in meters (Y-up). */
  position: Vec3;
  /** World-space look-at target in meters (Y-up). */
  target: Vec3;
  /** Vertical field of view in degrees (clamped to [5, 140]). */
  fovDeg: number;
  /** Camera roll in degrees around view axis. */
  rollDeg: number;
  /** Optional 35mm full-frame equivalent focal length in mm. */
  focalLengthMm?: number;
};

const FULL_FRAME_HEIGHT_MM = 24;

export const clampFovDeg = (fovDeg: number): number =>
  Math.max(5, Math.min(140, Number.isFinite(fovDeg) ? fovDeg : 45));

/** Converts 35mm full-frame focal length (mm) to vertical FOV degrees. */
export const focalLengthToFovDeg = (focalLengthMm: number): number => {
  const safe = Math.max(8, Math.min(400, Number.isFinite(focalLengthMm) ? focalLengthMm : 35));
  return (2 * Math.atan(FULL_FRAME_HEIGHT_MM / (2 * safe)) * 180) / Math.PI;
};

/** Converts vertical FOV degrees back to 35mm full-frame focal length (mm). */
export const fovDegToFocalLength = (fovDeg: number): number => {
  const clamped = clampFovDeg(fovDeg);
  return FULL_FRAME_HEIGHT_MM / (2 * Math.tan((clamped * Math.PI) / 360));
};

export const normalizeCameraPose = (pose: Partial<CameraPose>): CameraPose => {
  const position: Vec3 = {
    x: Number.isFinite(pose.position?.x) ? pose.position!.x : 0,
    y: Number.isFinite(pose.position?.y) ? pose.position!.y : 1.6,
    z: Number.isFinite(pose.position?.z) ? pose.position!.z : 5,
  };
  const target: Vec3 = {
    x: Number.isFinite(pose.target?.x) ? pose.target!.x : 0,
    y: Number.isFinite(pose.target?.y) ? pose.target!.y : 1.4,
    z: Number.isFinite(pose.target?.z) ? pose.target!.z : 0,
  };
  const fovDeg = pose.fovDeg !== undefined
    ? clampFovDeg(pose.fovDeg)
    : pose.focalLengthMm !== undefined
      ? clampFovDeg(focalLengthToFovDeg(pose.focalLengthMm))
      : clampFovDeg(focalLengthToFovDeg(35));
  const rollDeg = Number.isFinite(pose.rollDeg) ? pose.rollDeg! : 0;
  return {
    position,
    target,
    fovDeg,
    rollDeg,
    focalLengthMm: pose.focalLengthMm ?? Number(fovDegToFocalLength(fovDeg).toFixed(2)),
  };
};

/** Maps a 2D pixel coordinate (top-left origin) onto the Y=0 ground plane in meters. */
export const pixel2DToMeters3D = (
  px: number,
  py: number,
  options: { widthPx: number; heightPx: number; pixelsPerMeter: number },
): Vec3 => {
  const ppm = Math.max(1, options.pixelsPerMeter);
  return {
    x: (px - options.widthPx / 2) / ppm,
    y: 0,
    z: (py - options.heightPx / 2) / ppm,
  };
};

/** Inverse of pixel2DToMeters3D for lossless round-trip between 2D SceneMap and 3D Stage. */
export const meters3DToPixel2D = (
  pos: Pick<Vec3, 'x' | 'z'>,
  options: { widthPx: number; heightPx: number; pixelsPerMeter: number },
): { x: number; y: number } => {
  const ppm = Math.max(1, options.pixelsPerMeter);
  return {
    x: pos.x * ppm + options.widthPx / 2,
    y: pos.z * ppm + options.heightPx / 2,
  };
};
