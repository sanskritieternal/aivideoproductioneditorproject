import type { SceneWallShotCard } from '../types';

/**
 * The shot cards of a scene after a new analysis: every card there stays (hand-made and edited ones too). Only
 * when the script now has more shots than there are cards are the extra ones added (F-0096).
 */
export const keepShotCards = (previous: SceneWallShotCard[], extracted: SceneWallShotCard[]): SceneWallShotCard[] => {
  if (previous.length === 0) return extracted;
  const titles = new Set(previous.map((card) => card.title.trim().toLowerCase()));
  const added = extracted.slice(previous.length).filter((card) => !titles.has(card.title.trim().toLowerCase()));
  return added.length ? [...previous, ...added] : previous;
};
