/** The small map: the stage from above, x to the right and z downwards, with the camera path and what the camera sees. */
import { findActiveShot } from './choreographyStage.ts';
import { poseAt } from './cameraMove.ts';
import { focusAt, focusRange, horizontalFovDeg } from './lens.ts';
import type { ChoreographyScore } from './types.ts';

type Point = { x: number; y: number };
export type StageMap = {
  viewBox: [number, number, number, number];
  /** One metre in map units is 1. */
  things: (Point & { id: string; label: string })[];
  cameras: (Point & { id: string; active: boolean })[];
  path: Point[];
  camera: (Point & { wedge: Point[]; sharp: Point[] }) | null;
};

const WEDGE_M = 4;

/** A band of the view cone between two distances. Near 0 it is the triangle at the camera. */
const cone = (at: Point, angle: number, half: number, near: number, far: number): Point[] => {
  const point = (distance: number, turn: number): Point => ({ x: at.x + Math.cos(angle + turn) * distance, y: at.y + Math.sin(angle + turn) * distance });
  const farEdge = [-1, -0.5, 0, 0.5, 1].map((share) => point(far, half * share));
  return near <= 0 ? [{ x: at.x, y: at.y }, ...farEdge] : [...farEdge, ...[1, 0.5, 0, -0.5, -1].map((share) => point(near, half * share))];
};

export const buildStageMap = (score: ChoreographyScore, timeSec: number): StageMap => {
  const active = findActiveShot(score.shots, timeSec);
  const things = score.entities.map((entity) => ({ id: entity.id, label: entity.label || entity.id, x: entity.x, y: entity.z }));
  const cameras = score.shots.map((shot) => ({ id: shot.id, x: shot.camPos.x, y: shot.camPos.z, active: shot === active }));
  let path: Point[] = [];
  let camera: StageMap['camera'] = null;
  if (active) {
    path = Array.from({ length: 33 }, (_v, i) => { const { position } = poseAt(score, active, i / 32); return { x: position.x, y: position.z }; });
    const progress = active.durationSec > 0 ? Math.max(0, Math.min(1, (timeSec - active.startSec) / active.durationSec)) : 1;
    const pose = poseAt(score, active, progress);
    const at = { x: pose.position.x, y: pose.position.z };
    const angle = Math.atan2(pose.lookAt.z - pose.position.z, pose.lookAt.x - pose.position.x);
    const half = (horizontalFovDeg(active.focalLengthMm) * Math.PI) / 360;
    const distance = Math.hypot(pose.lookAt.x - pose.position.x, pose.lookAt.y - pose.position.y, pose.lookAt.z - pose.position.z);
    const range = focusRange(active.focalLengthMm, active.apertureStop, focusAt(active, progress, distance));
    const reach = Math.max(WEDGE_M, Math.min(range.farM, distance * 1.5));
    camera = { ...at, wedge: cone(at, angle, half, 0, reach), sharp: cone(at, angle, half, Math.min(range.nearM, reach), Math.min(range.farM, reach)) };
  }
  const all = [...things, ...cameras, ...path, ...(camera?.wedge ?? []), { x: -2, y: -2 }, { x: 2, y: 2 }].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const minX = Math.min(...all.map((p) => p.x)) - 0.7; const maxX = Math.max(...all.map((p) => p.x)) + 0.7;
  const minY = Math.min(...all.map((p) => p.y)) - 0.7; const maxY = Math.max(...all.map((p) => p.y)) + 0.7;
  return { viewBox: [minX, minY, maxX - minX, maxY - minY], things, cameras, path, camera };
};
