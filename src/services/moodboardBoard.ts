// One moodboard (audit WP-45, L-47). A project had a flat picture list (storyBible.moodboard) and a board with categories.
// The board is the one that is read and written; the old list is joined into it once and then kept in the file as it was.
import { createDefaultCategorizedMoodboard, type CategorizedMoodboard, type MoodboardItem } from '../data/moodboardTypes.ts';
import type { StoryBible } from '../types';

type Bible = Pick<StoryBible, 'moodboard' | 'categorizedMoodboard'>;
export type MoodboardPicture = { id: string; url: string; label?: string };

const isPicture = (item: MoodboardItem) => Boolean(item.url) && item.kind !== 'text' && item.kind !== 'note';

/** The board as it stands. A project that has not been joined yet shows its old pictures in "Uncategorized". */
export const boardOf = (bible: Bible): CategorizedMoodboard => {
  const board = bible.categorizedMoodboard;
  if (board?.oldListAdded) return board;
  const base = board || createDefaultCategorizedMoodboard();
  const ids = new Set(base.items.map((item) => item.id));
  const urls = new Set(base.items.map((item) => item.url).filter(Boolean));
  const old = (bible.moodboard || [])
    .filter((item) => !ids.has(item.id) && !(item.url && urls.has(item.url)))
    .map((item): MoodboardItem => ({ id: item.id, kind: 'image', url: item.url, label: item.label, categoryId: 'uncategorized' }));
  return { ...base, items: [...base.items, ...old], oldListAdded: true };
};

/** Every picture of the board, in any category. */
export const moodboardPictures = (bible: Bible): MoodboardPicture[] =>
  boardOf(bible).items.filter(isPicture).map((item) => ({ id: item.id, url: item.url!, ...(item.label ? { label: item.label } : {}) }));

export const addMoodboardPictures = <T extends Bible>(bible: T, pictures: MoodboardPicture[]): T => {
  const board = boardOf(bible);
  const added = pictures.map((picture): MoodboardItem => ({ ...picture, kind: 'image', categoryId: 'uncategorized', createdAt: new Date().toISOString(), sourceType: 'upload' }));
  return { ...bible, categorizedMoodboard: { ...board, items: [...board.items, ...added] } };
};

/** Takes pictures off the board: the given ones, or all of them. Text and notes stay. */
export const removeMoodboardPictures = <T extends Bible>(bible: T, ids?: string[]): { bible: T; removed: MoodboardItem[] } => {
  const board = boardOf(bible);
  const gone = (item: MoodboardItem) => isPicture(item) && (!ids || ids.includes(item.id));
  return { bible: { ...bible, categorizedMoodboard: { ...board, items: board.items.filter((item) => !gone(item)) } }, removed: board.items.filter(gone) };
};

export const restoreMoodboardItems = <T extends Bible>(bible: T, items: MoodboardItem[]): T => {
  const board = boardOf(bible);
  const here = new Set(board.items.map((item) => item.id));
  return { ...bible, categorizedMoodboard: { ...board, items: [...board.items, ...items.filter((item) => !here.has(item.id))] } };
};
