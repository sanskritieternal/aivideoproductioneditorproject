/** Where the finished layers can go, as plain data: a design canvas and a composition. No canvas or network here. */
import type { DesignCanvasPreset, DesignCanvasState } from '../types';
import { DESIGN_CANVAS_PRESETS, addDesignElement, createDefaultDesignState } from '../utils/designCanvas.ts';
import { newMediaLayer } from '../workspaces/fusion-ae/aeOps.ts';
import { createComposition, type Composition } from '../workspaces/fusion-shared/compModel.ts';
import { arrangeFlow } from '../workspaces/fusion-shared/compModelExt.ts';
import type { Box } from './splitCore.ts';

export type LayerFile = { name: string; box: Box; mediaId: string; url: string };

export const nearestPreset = (width: number, height: number): DesignCanvasPreset =>
  (Object.keys(DESIGN_CANVAS_PRESETS) as DesignCanvasPreset[]).reduce((best, preset) => {
    const off = (id: DesignCanvasPreset) => Math.abs(Math.log(DESIGN_CANVAS_PRESETS[id].width / DESIGN_CANVAS_PRESETS[id].height / (width / height)));
    return off(preset) < off(best) ? preset : best;
  });

/** The layers as picture elements, bottom to top, all at one scale. A design that has something on it keeps it: the layers go on top. */
export const layersToDesign = (current: DesignCanvasState | null | undefined, picture: { width: number; height: number }, files: LayerFile[]): DesignCanvasState => {
  let state = current?.elements?.length ? current : createDefaultDesignState(nearestPreset(picture.width, picture.height));
  const scale = Math.min(state.width / picture.width, state.height / picture.height);
  const left = (state.width - picture.width * scale) / 2;
  const top = (state.height - picture.height * scale) / 2;
  for (const file of files) {
    state = addDesignElement(state, {
      type: 'image', name: file.name, mediaId: file.mediaId, imageUrl: file.url,
      x: left + file.box.x * scale, y: top + file.box.y * scale, width: file.box.width * scale, height: file.box.height * scale,
    });
  }
  return state;
};

/** A composition of the size of the picture. Its files are as large as the picture, because a composition fits every picture to its frame. */
export const layersToComposition = (name: string, picture: { width: number; height: number }, files: Array<Pick<LayerFile, 'name' | 'mediaId'>>): Composition => {
  let comp = createComposition({ name, width: picture.width, height: picture.height });
  for (const file of files) comp = newMediaLayer(comp, { id: file.mediaId, name: file.name, type: 'image' }).comp;
  return arrangeFlow(comp);
};
