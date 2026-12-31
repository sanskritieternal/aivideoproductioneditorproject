// A template or a campaign design takes the place of the one design a project holds (audit F-0021): it asks
// first, and the design it replaced can be brought back.

import { getDraftProject, keptValue } from './pageDrafts.ts';
import type { DesignCanvasState } from '../types';

const MAX_KEPT = 10;
const kept = () => keptValue<DesignCanvasState[]>('design', getDraftProject(), 'replaced', () => []);

export const replaceQuestion = (current: DesignCanvasState | null | undefined): string | null => {
  const layers = current?.elements?.length ?? 0;
  return layers ? `This replaces the design with ${layers} layer${layers === 1 ? '' : 's'}. "Undo replace" on the Design page brings it back.` : null;
};

export const rememberDesign = (current: DesignCanvasState | null | undefined) => {
  if (current?.elements?.length) kept().set((list) => [...list, current].slice(-MAX_KEPT));
};

export const takeBackDesign = (): DesignCanvasState | undefined => {
  const last = kept().get().at(-1);
  if (last) kept().set((list) => list.slice(0, -1));
  return last;
};

export const subscribeDesignUndo = (listener: () => void) => kept().subscribe(listener);
export const replacedCount = () => kept().get().length;
