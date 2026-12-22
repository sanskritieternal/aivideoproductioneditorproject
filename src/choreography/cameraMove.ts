/**
 * Reads the camera move of a score shot from the way the camera really travels on the stage, and writes it into a storyboard shot:
 * movement preset, pace, lens, focus and one plain line for the video model.
 */
import type { ShotPrompt } from '../types.ts';
import { CAMERA_MOVEMENT_PRESETS } from '../data/shotPresetIds.ts';
import { getCameraFeelOption } from '../data/cameraFeel.ts';
import { easeValue, findPreviousShot, interpolateManeuver, type ManeuverPose } from './choreographyStage.ts';
import { focusAt, focusRange } from './lens.ts';
import type { ChoreographyScore, ChoreographyShotScore } from './types.ts';

const STEPS = 48;
const DEG = 180 / Math.PI;
type Vec = { x: number; y: number; z: number };
const minus = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const length = (a: Vec): number => Math.hypot(a.x, a.y, a.z);
const turn = (from: number, to: number): number => { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export type CameraMove = {
  presetId: string;
  pace: string;
  focusStyle?: string;
  /** One plain sentence for the video model. */
  words: string;
  cameraAngle: string;
  focusM: number;
  /** Measured on the stage. Turns are seen from above; a positive orbit goes clockwise. */
  measured: { pathM: number; orbitDeg: number; inM: number; rightM: number; upM: number; panRightDeg: number; tiltUpDeg: number };
};

export const poseAt = (score: ChoreographyScore, shot: ChoreographyShotScore, progress: number): ManeuverPose =>
  interpolateManeuver(shot, easeValue(shot.easing, progress), findPreviousShot(score.shots, shot));

const m = (value: number): string => `${Math.abs(value) < 10 ? Math.abs(value).toFixed(1) : Math.round(Math.abs(value))} m`;

const measure = (poses: ManeuverPose[]): CameraMove['measured'] => {
  let pathM = 0; let orbit = 0; let yaw = 0;
  for (let i = 1; i < poses.length; i += 1) {
    const a = poses[i - 1]; const b = poses[i];
    pathM += length(minus(b.position, a.position));
    const ra = minus(a.position, a.lookAt); const rb = minus(b.position, b.lookAt);
    // x to the right and z towards the viewer: a growing atan2(z, x) goes clockwise when seen from above.
    if (Math.hypot(ra.x, ra.z) > 0.05 && Math.hypot(rb.x, rb.z) > 0.05) {
      const step = turn(Math.atan2(ra.z, ra.x), Math.atan2(rb.z, rb.x));
      yaw += step;
      orbit += turn(Math.atan2(a.position.z - b.lookAt.z, a.position.x - b.lookAt.x), Math.atan2(rb.z, rb.x));
    }
  }
  const first = poses[0]; const last = poses[poses.length - 1];
  const look = minus(first.lookAt, first.position);
  const flat = Math.hypot(look.x, look.z) || 1;
  const travel = minus(last.position, first.position);
  const pitch = (p: ManeuverPose) => { const d = minus(p.lookAt, p.position); return Math.atan2(d.y, Math.hypot(d.x, d.z)); };
  return {
    pathM, orbitDeg: orbit * DEG,
    inM: length(minus(first.position, first.lookAt)) - length(minus(last.position, last.lookAt)),
    rightM: (travel.x * -look.z + travel.z * look.x) / flat,
    upM: travel.y, panRightDeg: yaw * DEG, tiltUpDeg: (pitch(last) - pitch(first)) * DEG,
  };
};

const paceOf = (speed: number, limits: number[]): string => ['very-slow', 'slow', 'steady', 'brisk', 'fast', 'very-fast'][limits.filter((limit) => speed >= limit).length];

export const readCameraMove = (score: ChoreographyScore, shot: ChoreographyShotScore): CameraMove => {
  const poses = Array.from({ length: STEPS + 1 }, (_v, i) => poseAt(score, shot, i / STEPS));
  const now = measure(poses);
  const seconds = Math.max(0.1, shot.durationSec);
  const aimMoves = length(minus(poses[STEPS].lookAt, poses[0].lookAt));
  const parts: string[] = [];
  let presetId = 'none';
  let pace = '';
  const orbit = Math.abs(now.orbitDeg);

  if (now.pathM < 0.05) {
    const side = Math.abs(now.panRightDeg) >= Math.abs(now.tiltUpDeg);
    const degrees = side ? now.panRightDeg : now.tiltUpDeg;
    if (Math.abs(degrees) >= 2) {
      presetId = side ? (degrees > 0 ? 'pan-right' : 'pan-left') : degrees > 0 ? 'tilt-up' : 'tilt-down';
      parts.push(`the camera stays in its place and ${side ? `pans ${degrees > 0 ? 'right' : 'left'}` : `tilts ${degrees > 0 ? 'up' : 'down'}`} about ${Math.round(Math.abs(degrees))} degrees`);
      pace = paceOf(Math.abs(degrees) / seconds, [5, 12, 25, 50, 100]);
    } else parts.push('the camera does not move');
  } else {
    pace = paceOf(now.pathM / seconds, [0.15, 0.5, 1, 2, 4]);
    // On a circle the way from start to end says nothing; the angle does.
    const circles = orbit >= 20 && aimMoves < 0.5;
    const clockwise = now.orbitDeg > 0;
    if (shot.maneuver === 'recoil') { presetId = 'camera-shake'; pace = ''; parts.push('the camera gets a small kick backwards and settles at once'); }
    else if (shot.maneuver === 'dive') { presetId = 'jib-down'; parts.push('the camera dips down and comes back up'); }
    else if (circles) {
      if (now.upM > 0.3 && orbit >= 180) presetId = 'spiral-up';
      else if (orbit >= 300) presetId = clockwise ? 'orbit-clockwise' : 'orbit-counter-clockwise';
      else if (orbit >= 135) presetId = 'orbit-half';
      else if (orbit >= 60) presetId = 'orbit-quarter';
      else presetId = clockwise ? 'arc-left' : 'arc-right';
      parts.push(`the camera goes around the subject ${clockwise ? 'clockwise' : 'counter-clockwise'} (seen from above), about ${Math.round(orbit)} degrees`);
      if (Math.abs(now.inM) >= 0.2) parts.push(`it ends ${m(now.inM)} ${now.inM > 0 ? 'closer' : 'farther away'}`);
      if (Math.abs(now.upM) >= 0.2) parts.push(`it ends ${m(now.upM)} ${now.upM > 0 ? 'higher' : 'lower'}`);
    } else {
      const ways = [
        { size: Math.abs(now.inM), id: now.inM > 0 ? 'dolly-in' : 'dolly-out', words: `moves ${now.inM > 0 ? 'in' : 'back'} ${m(now.inM)}` },
        { size: Math.abs(now.rightM), id: now.rightM > 0 ? 'truck-right' : 'truck-left', words: `slides ${m(now.rightM)} to the ${now.rightM > 0 ? 'right' : 'left'}` },
        { size: Math.abs(now.upM), id: now.upM > 0 ? 'crane-up' : 'crane-down', words: `${now.upM > 0 ? 'rises' : 'comes down'} ${m(now.upM)}` },
      ].sort((a, b) => b.size - a.size);
      if (ways[0].size >= 0.05) {
        presetId = ways[0].id;
        parts.push(`the camera ${ways.filter((way, i) => i === 0 || way.size >= Math.max(0.2, ways[0].size * 0.25)).map((way) => way.words).join(' and ')}`);
      } else parts.push('the camera moves on a small path and comes back to its place');
    }
  }

  const distance = (pose: ManeuverPose) => length(minus(pose.lookAt, pose.position));
  const startFocus = focusAt(shot, 0, distance(poses[0]));
  const endFocus = focusAt(shot, 1, distance(poses[STEPS]));
  const range = focusRange(shot.focalLengthMm, shot.apertureStop, startFocus);
  const pull = shot.focusM !== undefined && shot.focusToM !== undefined && Math.abs(shot.focusToM - shot.focusM) > 0.05;
  if (pull) parts.push(`the focus goes from ${m(startFocus)} to ${m(endFocus)}`);
  const focusStyle = pull ? 'pull-between' : range.farM === Infinity ? 'deep' : range.farM - range.nearM < startFocus * 0.3 ? 'shallow' : undefined;

  const from = poses[0];
  const down = Math.atan2(from.position.y - from.lookAt.y, Math.hypot(from.position.x - from.lookAt.x, from.position.z - from.lookAt.z)) * DEG;
  const angle = down > 60 ? 'top view' : down > 15 ? 'high angle' : down < -15 ? 'low angle' : 'eye-level angle';
  const tilt = shot.roll && Math.abs(shot.roll) >= 3 ? `, camera tilted ${Math.round(Math.abs(shot.roll))} degrees` : '';
  const sentence = parts.join(', ');
  return {
    presetId, pace, ...(focusStyle ? { focusStyle } : {}),
    words: `${sentence[0].toUpperCase()}${sentence.slice(1)}, in ${Number(seconds.toFixed(1))} seconds.`,
    cameraAngle: `${angle}, ${Math.round(shot.focalLengthMm)}mm lens, camera height ${from.position.y.toFixed(1)} m, ${distance(from).toFixed(1)} m from the subject${tilt}`,
    focusM: Math.round(startFocus * 100) / 100, measured: now,
  };
};

// ---- into the storyboard ---------------------------------------------------------------------------------------------------------

export const MOVE_LINE = 'Camera move:';
/** Puts the move as its own line in the motion prompt. A line sent before is replaced; the user's own words stay. */
export const withMoveLine = (motionPrompt: string | undefined, words: string): string =>
  [...(motionPrompt ?? '').split(/\r?\n/).filter((line) => !line.trimStart().startsWith(MOVE_LINE)), `${MOVE_LINE} ${words}`].join('\n').trim();

export type SendOptions = { clipLength?: boolean; frameUrl?: string };
export type FieldChange = { label: string; before: string; after: string };

const presetLabel = (id: string | undefined): string => CAMERA_MOVEMENT_PRESETS.find((entry) => entry.id === id)?.label ?? (id || 'not set');
const feelLabel = (kind: 'focus' | 'pace', id: string | undefined): string => getCameraFeelOption(kind, id)?.label ?? (id || 'not set');
const text = (value: unknown, unit = ''): string => (value === undefined || value === null || value === '' ? 'not set' : `${value}${unit}`);

/** The storyboard shot with the move in it, and what is different, so the user sees it before sending. */
export const applyMove = (target: ShotPrompt, score: ChoreographyScore, shot: ChoreographyShotScore, options: SendOptions = {}): { shot: ShotPrompt; changes: FieldChange[] } => {
  const move = readCameraMove(score, shot);
  const next: ShotPrompt = {
    ...target, cameraMovementPreset: move.presetId, cameraMovementPreset2: undefined, cameraAngle: move.cameraAngle,
    focalLengthMm: shot.focalLengthMm, apertureStop: shot.apertureStop, focusDistanceM: move.focusM, motionPrompt: withMoveLine(target.motionPrompt, move.words),
    ...(move.pace ? { cameraPace: move.pace } : {}), ...(move.focusStyle ? { focusStyle: move.focusStyle } : {}),
    // A lens preset would win over the lens of the score.
    ...(target.lensPresetId ? { lensPresetId: undefined } : {}),
    ...(options.clipLength ? { clipSeconds: Math.max(1, Math.round(shot.durationSec)) } : {}), ...(options.frameUrl ? { sketchUrl: options.frameUrl } : {}),
  };
  const all: FieldChange[] = [
    { label: 'Movement', before: presetLabel(target.cameraMovementPreset), after: presetLabel(next.cameraMovementPreset) },
    { label: 'Second movement', before: target.cameraMovementPreset2 ? presetLabel(target.cameraMovementPreset2) : 'not set', after: 'not set' },
    { label: 'Pace', before: feelLabel('pace', target.cameraPace), after: feelLabel('pace', next.cameraPace) },
    { label: 'Focus style', before: feelLabel('focus', target.focusStyle), after: feelLabel('focus', next.focusStyle) },
    { label: 'Lens preset', before: text(target.lensPresetId), after: 'not set' },
    { label: 'Lens', before: text(target.focalLengthMm, ' mm'), after: text(next.focalLengthMm, ' mm') },
    { label: 'Aperture', before: target.apertureStop ? `f/${target.apertureStop}` : 'not set', after: `f/${next.apertureStop}` },
    { label: 'Focus distance', before: text(target.focusDistanceM, ' m'), after: text(next.focusDistanceM, ' m') },
    { label: 'Camera angle', before: text(target.cameraAngle), after: text(next.cameraAngle) },
    { label: 'Motion prompt', before: text(target.motionPrompt), after: text(next.motionPrompt) },
    { label: 'Clip length', before: text(target.clipSeconds, ' s'), after: text(next.clipSeconds, ' s') },
    { label: 'Sketch', before: target.sketchUrl ? 'a picture' : 'not set', after: options.frameUrl ? 'the picture from the stage' : target.sketchUrl ? 'a picture' : 'not set' },
  ];
  return { shot: next, changes: all.filter((entry) => entry.before !== entry.after) };
};

/** The storyboard shot a score shot belongs to: the same id (after an import), else the same place in the order. Undefined: none. */
export const matchStoryboardShot = (score: ChoreographyScore, shot: ChoreographyShotScore, shotPrompts: ShotPrompt[]): ShotPrompt | undefined =>
  shotPrompts.find((entry) => entry.shotId && entry.shotId === shot.id) ?? shotPrompts[[...score.shots].sort((a, b) => a.startSec - b.startSec).indexOf(shot)];

/** Sends to one storyboard shot (by its number), or makes a new shot at the end when `target` is null. */
export const sendMove = (shotPrompts: ShotPrompt[], target: number | null, score: ChoreographyScore, shot: ChoreographyShotScore, options: SendOptions = {}): { shotPrompts: ShotPrompt[]; shotNumber: number; changes: FieldChange[] } => {
  if (target === null) {
    const number = shotPrompts.reduce((max, entry) => Math.max(max, entry.shot || 0), 0) + 1;
    const blank: ShotPrompt = { shot: number, shotLabel: shot.label || shot.id, prompt: '', description: shot.label || shot.id, characters: [], environment: null };
    const made = applyMove(blank, score, shot, { ...options, clipLength: true });
    return { shotPrompts: [...shotPrompts, made.shot], shotNumber: number, changes: made.changes };
  }
  const index = shotPrompts.findIndex((entry) => entry.shot === target);
  if (index < 0) throw new Error(`Storyboard shot ${target} does not exist.`);
  const made = applyMove(shotPrompts[index], score, shot, options);
  return { shotPrompts: shotPrompts.map((entry, i) => (i === index ? made.shot : entry)), shotNumber: target, changes: made.changes };
};
