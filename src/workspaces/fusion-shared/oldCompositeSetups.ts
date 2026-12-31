// Node Studio and the Natron panel were folded into the composition views (audit WP-45, L-47). A setup saved with the
// project becomes a composition: plates, keyer, grade, transform and merge. The old data stays in the project.
import { createComposition, createNode, type CompBlendMode, type CompNode } from './compModel.ts';
import type { CompositionExt } from './compModelExt.ts';
import { deriveNatronCompositeSettings, type NatronCompositorGraph } from '../../utils/natronCompositorGraph.ts';
import type { MediaItem } from '../../types';

export type SizedMedia = MediaItem & { width?: number; height?: number };
type Saved = { studioGraph?: NatronCompositorGraph; natron?: NatronCompositorGraph; studioEffects?: Array<{ label?: string }>; convertedAt?: number };
const saved = (value: unknown): Saved => (value && typeof value === 'object' ? (value as Saved) : {});

export const needsConversion = (graphs: unknown): boolean => {
  const data = saved(graphs);
  return !data.convertedAt && Boolean(data.studioGraph?.nodes || data.natron?.nodes || data.studioEffects?.length);
};

const channels = (key: string, values: number[]) => Object.fromEntries(values.map((value, i) => [`${key}_${'rgb'[i]}`, value]));
const hexColor = (hex: string) => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) || 0) / 255);

const toComposition = (graph: NatronCompositorGraph, name: string, media: SizedMedia[]): CompositionExt | null => {
  const s = deriveNatronCompositeSettings(graph);
  const find = (id: string) => media.find((item) => item.id === id);
  const background = find(s.backgroundMediaId);
  const foreground = find(s.foregroundMediaId);
  if (!background && !foreground) return null;
  const nodes: CompNode[] = [];
  const add = (node: CompNode) => { node.x = nodes.length * 160; nodes.push(node); return node.id; };
  const bg = background ? add(createNode('media', { id: 'bg', name: 'Background', mediaId: background.id })) : null;
  let fg: string | null = null;
  if (foreground) {
    fg = add(createNode('media', { id: 'fg', name: 'Foreground', mediaId: foreground.id }));
    const float = (id: string, op: string, params: Record<string, number | string | boolean>) => {
      fg = add(createNode('nk', { id, name: op, inputs: { input: fg, a: null, mask: null }, params: { op, ...params } }));
    };
    if (s.keyer.enabled) float('key', 'ChromaKeyer', { ...channels('screenColor', hexColor(s.keyer.keyColor)), tolerance: s.keyer.tolerance, softness: Math.max(0.001, s.keyer.softness), despill: s.keyer.despill, premultiply: true });
    const { exposure, gamma, saturation } = s.grade;
    // Saturation first: the Natron panel changed saturation before exposure and gamma.
    if (saturation !== 1) float('saturation', 'Saturation', { saturation });
    if (exposure !== 0 || gamma !== 1) float('grade', 'Grade', { ...channels('multiply', Array(3).fill(2 ** exposure)), ...channels('gamma', Array(3).fill(gamma)) });
    const { translateX, translateY, scale, rotation } = s.transform;
    fg = add(createNode('transform', { id: 'move', name: 'Transform', inputs: { input: fg }, params: { x: translateX, y: translateY, scale, rotation, anchorX: 0, anchorY: 0, opacity: 1 } }));
  }
  const blend = (s.blendMode === 'source-over' ? 'normal' : s.blendMode) as CompBlendMode;
  const merge = add(createNode('merge', { id: 'merge', name: 'Merge', inputs: { bg, fg: s.mergeDisabled ? null : fg, mask: null }, params: { blend, opacity: s.opacity } }));
  add(createNode('output', { id: 'output', name: 'MediaOut', inputs: { input: merge } }));
  const size = background || foreground!;
  return createComposition({ name, nodes, outputNodeId: 'output', ...(size.width && size.height ? { width: size.width, height: size.height } : {}) }) as CompositionExt;
};

export const convertOldSetups = (graphs: unknown, media: SizedMedia[]): { comps: CompositionExt[]; dropped: string[] } => {
  const data = saved(graphs);
  const comps = [
    data.studioGraph?.nodes ? toComposition(data.studioGraph, 'From Node Studio', media) : null,
    data.natron?.nodes ? toComposition(data.natron, 'From Natron panel', media) : null,
  ].filter((comp): comp is CompositionExt => Boolean(comp));
  return { comps, dropped: (data.studioEffects || []).map((effect) => effect.label || 'effect') };
};

/** The media with the pixel size of each picture a setup uses, so the composition gets the plate's size. */
export const withPictureSizes = async (graphs: unknown, media: MediaItem[]): Promise<SizedMedia[]> => {
  const data = saved(graphs);
  const used = new Set([data.studioGraph, data.natron].flatMap((graph) => graph?.nodes.map((node) => node.mediaId) || []));
  return Promise.all(media.map((item) => (!used.has(item.id) || !item.url ? item : new Promise<SizedMedia>((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ ...item, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(item);
    image.src = item.url!;
  }))));
};
