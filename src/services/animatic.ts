import { screenOrder } from '../utils/shotOrder.ts';
// Animatic: the storyboard pictures played in order with a time on each, so the pacing of a film can be judged before any clip is made (audit C-038, L-20).
// Pure: takes the shots and returns a plan; the player draws it.

export type AnimaticShotInput = {
  shot: number;
  imageUrl?: string;
  description?: string;
  voiceoverText?: string;
  sceneNumber?: number;
  sceneSlugline?: string;
};

export type AnimaticFrame = {
  shot: number;
  imageUrl: string;
  start: number;
  end: number;
  /** What is said or shown, for the caption under the picture. */
  caption: string;
  sceneNumber?: number;
  sceneSlugline?: string;
};

export type AnimaticPlan = { frames: AnimaticFrame[]; duration: number; skipped: number[] };

export type AnimaticOptions = {
  /** Seconds for a shot with no narration (the production format's typical shot length). */
  defaultSeconds?: number;
  /** Spoken words per second, to time a shot by its narration. */
  wordsPerSecond?: number;
  /** A shot is never shorter than this. */
  minSeconds?: number;
  /** A shot is never longer than this. */
  maxSeconds?: number;
};

const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** How long one shot stays on screen: its narration at the speaking pace plus a breath, or the default when there is none. */
export const shotSeconds = (shot: AnimaticShotInput, options: AnimaticOptions = {}): number => {
  const { defaultSeconds = 4, wordsPerSecond = 2.5, minSeconds = 1.5, maxSeconds = 20 } = options;
  const words = countWords(shot.voiceoverText || '');
  const seconds = words > 0 ? words / Math.max(0.5, wordsPerSecond) + 0.5 : defaultSeconds;
  return Math.round(Math.min(maxSeconds, Math.max(minSeconds, seconds)) * 10) / 10;
};

/** The animatic of the shots that have a picture, in shot order. Shots without a picture are listed in `skipped`. */
export const planAnimatic = (shots: AnimaticShotInput[], options: AnimaticOptions = {}): AnimaticPlan => {
  const frames: AnimaticFrame[] = [];
  const skipped: number[] = [];
  let cursor = 0;
  for (const shot of screenOrder(shots)) {
    if (!shot.imageUrl) { skipped.push(shot.shot); continue; }
    const length = shotSeconds(shot, options);
    frames.push({
      shot: shot.shot,
      imageUrl: shot.imageUrl,
      start: Math.round(cursor * 10) / 10,
      end: Math.round((cursor + length) * 10) / 10,
      caption: (shot.voiceoverText || shot.description || '').trim(),
      sceneNumber: shot.sceneNumber,
      sceneSlugline: shot.sceneSlugline,
    });
    cursor += length;
  }
  return { frames, duration: Math.round(cursor * 10) / 10, skipped };
};

/** The frame on screen at a time (the last one stays after the end); null for an empty plan. */
export const frameAt = (plan: AnimaticPlan, time: number): AnimaticFrame | null => {
  if (plan.frames.length === 0) return null;
  const t = Math.max(0, time);
  return plan.frames.find((frame) => t >= frame.start && t < frame.end) ?? plan.frames[plan.frames.length - 1];
};

/** m:ss for the player. */
export const formatAnimaticTime = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};
