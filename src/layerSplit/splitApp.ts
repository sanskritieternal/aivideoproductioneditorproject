/** The real services behind Split into Layers: background removal and the fill models of the Photo page, and the picture model from Settings. */
import { readImageRoute } from '../analysisTools/routes';
import { loadPictureFiles } from '../analysisTools/pictureIo';
import { pictureRoute } from '../clipping/clippingApp';
import { readCompStore, writeCompStore } from '../mcp/modules/fusionTools';
import type { StudioToolContext } from '../mcp/toolModules';
import { ASSISTANT_UNSAVED_ID_KEY } from '../services/assistantConversations';
import { editImageWithFalNanoBanana2 } from '../services/falAiService';
import { analyzeImages } from '../services/geminiService';
import { assertAgentSignedIn } from '../services/pipelineTextService';
import type { PriceAsk } from '../services/priceLine';
import { inpaintWithFlux2Pro, inpaintWithNanoBanana, inpaintWithZTurboInpaint, removeBackgroundWithRembg } from '../services/replicateService';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { startTask } from '../services/taskCenter';
import type { DesignCanvasState, MediaItem } from '../types';
import { getBase64FromUrl } from '../utils/helpers';
import { upsertComp } from '../workspaces/fusion-shared/compPersist';
import { photoEditor } from '../workspaces/photo-pro/editorStore';
import { availableFillModels } from '../workspaces/photo-pro/fillModels';
import { createHistory } from '../workspaces/photo-pro/history';
import { createDoc, makeRasterLayer } from '../workspaces/photo-pro/layers';
import { layersToComposition, layersToDesign, type LayerFile } from './layerDelivery';
import { FIND_PROMPT, createSplitStore, type SplitDeps, type SplitResult, type SplitStore } from './splitSession';
import type { Box, Pixels } from './splitCore';

/** The longest side the page works with. A larger picture is made smaller first, and the page says so. */
const MOST_PIXELS = 3000;
const FILL_PROMPT = 'Fill the see-through areas of this picture with only the background that is around them, as if nothing had ever stood there. Do not add people, animals, objects or text. Change nothing else.';

const canvasOf = (width: number, height: number) => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! }; };
export const toCanvas = (pixels: Pixels): HTMLCanvasElement => { const { canvas, ctx } = canvasOf(pixels.width, pixels.height); ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height), 0, 0); return canvas; };
const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('The picture could not be opened.')); image.src = url; });
/** Any address the app can read, as pixels of the wanted size. Read through base64, so the canvas may be read back. */
const pixelsFrom = async (url: string, size?: { width: number; height: number }): Promise<Pixels> => {
  const { base64, mimeType } = await getBase64FromUrl(url);
  const image = await loadImage(`data:${mimeType};base64,${base64}`);
  const { width, height } = size ?? { width: image.naturalWidth, height: image.naturalHeight };
  const { ctx } = canvasOf(width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
};
const pngOf = (pixels: Pixels) => toCanvas(pixels).toDataURL('image/png');
const base64Of = (dataUrl: string) => ({ base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: dataUrl.slice(5, dataUrl.indexOf(';')) });

export const fillModels = availableFillModels;
export const cutPrice = (count: number): PriceAsk => ({ provider: 'replicate', kind: 'image', model: 'cjwbw/rembg', units: count });
export const fillPrice = (model: string): PriceAsk => (model === 'nano-banana-2-fal' ? { provider: 'fal', kind: 'edit', model: 'fal-ai/nano-banana-2/edit', units: 1 }
  : { provider: 'replicate', kind: 'edit', units: 1, model: model === 'flux-2-pro' ? 'black-forest-labs/flux-2-pro' : model === 'z-turbo-inpaint' ? 'prunaai/z-image-turbo-inpaint' : 'google/nano-banana-pro' });
const hasKey = (name: string) => { try { return Boolean(localStorage.getItem(name)?.trim()); } catch { return false; } };
/** What is missing before the split can start, or ''. */
export const splitProblem = (model: string): string => (!hasKey('replicate_api_key') ? 'Cutting out needs a Replicate key.' : model === 'nano-banana-2-fal' && !hasKey('fal_api_key') ? 'This fill model needs a fal.ai key.' : '');

const deps: SplitDeps = {
  find: async (picture) => {
    const route = readImageRoute();
    if (!route.ready) throw new Error(route.reason || 'Choose a model for picture checks in Settings.');
    if (route.kind === 'claude-code') await assertAgentSignedIn('claude-code-agent');
    const scale = Math.min(1, 1280 / Math.max(picture.width, picture.height));
    const { canvas, ctx } = canvasOf(Math.round(picture.width * scale), Math.round(picture.height * scale));
    ctx.drawImage(toCanvas(picture), 0, 0, canvas.width, canvas.height);
    return analyzeImages(FIND_PROMPT, [base64Of(canvas.toDataURL('image/jpeg', 0.9))]);
  },
  cutOut: async (crop) => pixelsFrom((await removeBackgroundWithRembg(base64Of(pngOf(crop)))).url, crop),
  fill: async (picture, hole, model) => {
    const data = new Uint8ClampedArray(picture.data);
    for (let i = 0; i < hole.length; i += 1) if (hole[i]) data[i * 4 + 3] = 0;
    const marked = pngOf({ ...picture, data });
    const item = model === 'nano-banana-2-fal' ? (await editImageWithFalNanoBanana2(FILL_PROMPT, base64Of(marked), { resolution: '2K' }))[0]
      : model === 'flux-2-pro' ? await inpaintWithFlux2Pro(FILL_PROMPT, marked)
        : model === 'z-turbo-inpaint' ? await inpaintWithZTurboInpaint(FILL_PROMPT, marked) : await inpaintWithNanoBanana(FILL_PROMPT, marked, '2K');
    if (!item) throw new Error('The fill model gave no picture.');
    return pixelsFrom(item.url, picture);
  },
  spend: (what, model) => {
    const route = what === 'find' ? pictureRoute() : null;
    if (route?.free) return;
    const provider = route?.provider ?? (model === 'nano-banana-2-fal' ? 'fal' : 'replicate');
    const decision = checkSpend({ items: 1, provider });
    if (!decision.ok) throw new Error(decision.reason);
    recordSpend({ items: 1, provider });
  },
  startTask: (label) => startTask({ label, kind: 'image' }),
  newId: () => `part-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
};
let store: SplitStore | null = null;
export const splitStore = (): SplitStore => (store ??= createSplitStore(deps));

const openPixels = async (url: string, name: string) => {
  const { base64, mimeType } = await getBase64FromUrl(url);
  const image = await loadImage(`data:${mimeType};base64,${base64}`);
  const scale = Math.min(1, MOST_PIXELS / Math.max(image.naturalWidth, image.naturalHeight));
  const { canvas, ctx } = canvasOf(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const seen = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let clear = false;
  for (let i = 3; i < seen.length && !clear; i += 4) clear = seen[i] < 255;
  if (clear) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  const notes = [scale < 1 && `The picture was made smaller: ${canvas.width} × ${canvas.height}.`, clear && 'Its see-through parts are white now.'].filter(Boolean);
  splitStore().actions.open({ data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height }, name, notes.join(' '));
};
export const openMedia = (item: MediaItem) => openPixels(item.url, item.name);
export const openFile = async (file: File) => {
  const [picture] = (await loadPictureFiles([file])).pictures;
  if (!picture?.ok || !picture.base64) throw new Error(`${file.name} was not opened: ${picture?.reason || 'it is not a picture'}.`);
  await openPixels(`data:${picture.mimeType};base64,${picture.base64}`, picture.name);
};

export type Destination = 'PHOTO' | 'DESIGN' | 'COMPOSITING';
type Named = { name: string; box: Box; pixels: Pixels };
/** Bottom to top, the background first. */
const stack = (result: SplitResult): Named[] => [{ name: 'Background', box: { x: 0, y: 0, width: result.background.width, height: result.background.height }, pixels: result.background }, ...[...result.layers].reverse()];
const plainName = (name: string) => name.replace(/\.[a-z0-9]+$/i, '') || 'Picture';
let made = 0;

export const sendLayers = async (ctx: StudioToolContext, name: string, result: SplitResult, to: Destination): Promise<{ layers: string[] }> => {
  const layers = stack(result);
  const size = { width: result.background.width, height: result.background.height };
  const title = plainName(name);
  const stamp = `${Date.now().toString(36)}-${(made += 1)}`;
  if (to === 'PHOTO') {
    let mark: string | null = null;
    try { mark = localStorage.getItem(ASSISTANT_UNSAVED_ID_KEY); } catch { /* no storage: the photo page decides */ }
    photoEditor.syncProject(mark);
    const raster = layers.map((layer, index) => makeRasterLayer(`L-${stamp}-${index}`, layer.name, photoEditor.pixels.put(toCanvas(layer.pixels)), layer.box.width, layer.box.height, layer.box.x, layer.box.y));
    const id = `doc-${stamp}`;
    photoEditor.setSessions((sessions) => [...sessions, { id, history: createHistory(createDoc(`${title} layers`, size.width, size.height, raster), 'Open') }]);
    photoEditor.setActiveId(id);
  } else {
    const files = layers.map((layer, index): LayerFile => {
      let canvas = toCanvas(layer.pixels);
      if (to === 'COMPOSITING' && index > 0) { const full = canvasOf(size.width, size.height); full.ctx.drawImage(canvas, layer.box.x, layer.box.y); canvas = full.canvas; }
      const item: MediaItem = { id: `layer-${stamp}-${index}`, name: `${title} - ${layer.name}.png`, type: 'image', url: canvas.toDataURL('image/png'), source: 'generated', generatedBy: 'Split into Layers' };
      ctx.actions.addMediaItem(item);
      return { name: layer.name, box: layer.box, mediaId: item.id, url: item.url };
    });
    if (to === 'DESIGN') ctx.actions.setExtra('designCanvas', layersToDesign(ctx.getState().extras.designCanvas as DesignCanvasState | null, size, files));
    else {
      const comps = await readCompStore(ctx);
      const comp = layersToComposition(`${title} layers`, size, files);
      await writeCompStore(ctx, { ...comps, comps: upsertComp(comps.comps, comp), activeId: comp.id });
    }
  }
  ctx.actions.setActiveWorkspace(to);
  return { layers: layers.map((layer) => layer.name) };
};
