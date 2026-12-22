/**
 * Choreography Sketchbook (plan: see tasks.md) — self-contained types for the "choreography as code"
 * text score. Only plain data shapes live here.
 */

/** What an entity is meant to represent, used by the renderer to choose a mesh shape. */
export type ChoreographyEntityKind = 'character' | 'prop' | 'marker';

/** A named thing placed on the stage (a character mark, a prop, a set piece). */
export interface ChoreographyEntity {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Optional: chooses the mesh shape (capsule / box / ring+cross). Absent = today's sphere. */
  kind?: ChoreographyEntityKind;
  /** Optional free-text material look, e.g. 'mannequin' | 'edges' | 'wireframe' | 'solid' | 'glass' | 'tape' | 'glow'. */
  style?: string;
  /** Optional hex color, e.g. '#4da6ff'. Absent = today's default blue. */
  color?: string;
  /** Optional 3D model of this project (`ChoreographyModel.id`), drawn in place of the simple shape. */
  model?: string;
  /** Height of the model in metres. Absent = as large as the file says. */
  sizeM?: number;
  /** Turn of the model around the upright axis, in degrees. */
  turnDeg?: number;
}

/** A GLB file the user picked. It is kept inside the project. */
export interface ChoreographyModel {
  /** The word used in the score, `model=<id>`. */
  id: string;
  fileName: string;
  bytes: number;
  dataBase64: string;
}

/** How the camera moves through a shot. Absent = 'cut' (today's hard-pose-for-the-whole-shot behavior). */
export type ChoreographyManeuver =
  | 'cut'
  | 'dolly'
  | 'arc'
  | 'swoop'
  | 'orbit'
  | 'sweep'
  | 'spiral'
  | 'dive'
  | 'recoil'
  | 'spline';

/** Named easing curve applied to a shot's progress before interpolateManeuver. Absent = 'smooth'. */
export type ChoreographyEasing =
  | 'linear'
  | 'smooth'
  | 'easeIn'
  | 'easeOut'
  | 'cruise'
  | 'accel'
  | 'deccel'
  | 'expo'
  | 'pop';

/** Rotation direction for orbit/spiral maneuvers. Absent = 'cw'. */
export type ChoreographyDirection = 'cw' | 'ccw';

/** Stylized rig sketch drawn alongside a shot's camera path. Absent = no rig drawn. */
export type ChoreographyRig = 'tripod' | 'track' | 'spline';

/** A second, independent camera for a shot (the "observer" track). */
export interface ChoreographyObserverCamera {
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  focalLengthMm: number;
  apertureStop: number;
  focusM?: number;
  focusToM?: number;
}

/** One shot of the score: a camera position, where it looks, its lens, and when it plays. */
export interface ChoreographyShotScore {
  id: string;
  label?: string;
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  focalLengthMm: number;
  apertureStop: number;
  startSec: number;
  durationSec: number;
  /** Distance to the sharp point, in metres. Absent = the look-at point is sharp. */
  focusM?: number;
  /** The focus moves to this distance during the shot. */
  focusToM?: number;
  /** Camera maneuver for motion within the shot. Absent = 'cut' (today's exact behavior). */
  maneuver?: ChoreographyManeuver;
  /** Easing curve for progress within the shot. Absent = 'smooth'. */
  easing?: ChoreographyEasing;
  /** Camera roll, in degrees. Absent = 0. */
  roll?: number;
  /** Waypoints for the 'spline' maneuver, in stage order. */
  waypoints?: { x: number; y: number; z: number }[];
  /** Turns for 'orbit' / 'spiral'. Absent = 1. */
  revolutions?: number;
  /** Rotation direction for 'orbit' / 'spiral'. Absent = 'cw'. */
  direction?: ChoreographyDirection;
  /** A stylized rig sketch to draw for this shot's camera path. Absent = none drawn. */
  rig?: ChoreographyRig;
  /** A second, independently-posed camera for this shot (the "observer" track). Absent = none. */
  observerCamera?: ChoreographyObserverCamera;
}

/** A full score: the entities on stage and the list of shots that play them. */
export interface ChoreographyScore {
  entities: ChoreographyEntity[];
  shots: ChoreographyShotScore[];
}

/** One score kept in the page's small built-in library, named by the person who saved it. */
export interface SavedChoreographyScore {
  id: string;
  name: string;
  scoreText: string;
  updatedAt: string;
}

/** What the page keeps and hands back through onChange: the score, as typed text, plus the
 * person's own saved scores (optional: older projects simply have none yet). */
export interface ChoreographyState {
  scoreText: string;
  savedScores?: SavedChoreographyScore[];
  models?: ChoreographyModel[];
}

/** A short, valid example score shown the first time someone opens the page. */
export const EMPTY_CHOREOGRAPHY_STATE: ChoreographyState = {
  scoreText: `entity hero 0 0 0
entity door 2 0 -3

shot wide
  cam 0 1.6 5
  lookAt 0 1 0
  focal 35
  aperture 4
  time 0 4

shot close
  cam 1 1.5 1.5
  lookAt 0 1 0
  focal 85
  aperture 1.8
  time 4 3
`,
};
