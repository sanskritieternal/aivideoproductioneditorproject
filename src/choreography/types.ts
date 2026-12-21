/**
 * Choreography Sketchbook (plan: see tasks.md) — self-contained types for the "choreography as code"
 * text score. Deliberately independent of Scene Map / 3D Previs: no imports from those pages, and no
 * imports from src/previs/*. Only plain data shapes live here.
 */

/** A named thing placed on the stage (a character mark, a prop, a set piece). */
export interface ChoreographyEntity {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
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
}

/** A full score: the entities on stage and the list of shots that play them. */
export interface ChoreographyScore {
  entities: ChoreographyEntity[];
  shots: ChoreographyShotScore[];
}

/** What the page keeps and hands back through onChange: the score, as typed text. */
export interface ChoreographyState {
  scoreText: string;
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
