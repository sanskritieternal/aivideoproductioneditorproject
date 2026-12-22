/** Motion graphics and paper-collage explainers (plan 103, ADD-04): a film is a list of scenes. A scene is what it says and shows (the beat), and how it is drawn. */
import type { PromoLayer } from '../promo/promoTypes.ts';
import type { TimedWord } from '../services/voiceTiming.ts';

export type BeatShow = 'words' | 'list' | 'picture' | 'number' | 'bars' | 'line' | 'pie';
export const BEAT_SHOWS: Array<{ id: BeatShow; label: string }> = [
  { id: 'words', label: 'Words' }, { id: 'list', label: 'List' }, { id: 'picture', label: 'Picture' }, { id: 'number', label: 'Counting number' },
  { id: 'bars', label: 'Bar chart' }, { id: 'line', label: 'Line chart' }, { id: 'pie', label: 'Pie chart' },
];
export const isChart = (show: BeatShow): boolean => show === 'bars' || show === 'line' || show === 'pie';

export type Beat = {
  show: BeatShow;
  heading: string;
  /** A second, smaller line, or the lines of a list. */
  detail: string;
  /** What the voice says. */
  say: string;
  /** What the picture shows, for the picture model. */
  picture: string;
  /** The user's own product photo instead of a drawn picture. */
  useProduct?: boolean;
  values: number[];
  labels: string[];
  prefix: string;
  suffix: string;
  /** Figures the source does not hold, that the user said are right. */
  confirmed?: string[];
};

export type SceneVoice = { url: string; duration: number; words: TimedWord[]; /** What was said: a changed text needs a new voice. */ text: string };

export type MotionScene = {
  id: string;
  seconds: number;
  beat: Beat;
  /** The layers after a change by hand or by words. Without them the look draws the beat. */
  layers?: PromoLayer[];
  background?: string;
  voice?: SceneVoice;
};

export type MotionPicture = { name: string; url: string };
export type MotionLookId = 'clean' | 'collage' | 'bold' | 'night';

export type MotionFilm = {
  version: 1;
  id: string;
  name: string;
  /** What it is made from. */
  from: 'topic' | 'video' | 'product';
  text: string;
  language: string;
  aspect: '16:9' | '9:16';
  look: MotionLookId;
  /** The beat list was read and accepted; before that nothing is made. */
  approved: boolean;
  scenes: MotionScene[];
  /** Pictures by id: "product", or "<scene id>:<look id>", or "<scene id>:own". */
  pictures: Record<string, MotionPicture>;
  /** The sound of the talking video this film follows. */
  talk?: { name: string; url: string; duration: number; words: TimedWord[] };
  captions: boolean;
  updatedAt: number;
};

export const MIN_SCENE_SECONDS = 1.5;
export const MAX_SCENE_SECONDS = 60;
export const MAX_SCENES = 40;
