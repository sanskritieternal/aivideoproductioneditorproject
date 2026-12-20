// The browser side of Convert to SVG (plan 69, APP-580): reads the picture, shrinks it if fal's limits need it, runs the conversion through the
// fal queue (progress and Cancel in the Activity drawer), downloads the answer and makes the library picture. The rules live in convertToSvg.ts.

import type { MediaItem } from '../types';
import { blobToBase64 } from '../utils/blobRegistry';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { providerFetch } from './providerAbort';
import { runFalQueue } from './falAiService';
import {
  CONVERT_MODELS,
  checkPicture,
  convertToSvg,
  type ConvertChoice,
  type ConvertResult,
} from './convertToSvg';
import { MAX_SVG_BYTES } from './svgSanitize';

export const hasFalKeyForConvert = () => {
  try {
    return Boolean(window.localStorage.getItem('fal_api_key'));
  } catch {
    return false;
  }
};

const loadBitmap = (blob: Blob): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void }> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight, draw: (ctx, w, h) => { ctx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); } });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The picture could not be read, so it cannot be converted.')); };
    img.src = url;
  });

const toDataUrl = async (blob: Blob, mimeType: string) => `data:${mimeType};base64,${await blobToBase64(blob)}`;

/** The picture as an address fal can read: the original when it is within the limits, otherwise a smaller PNG or JPEG copy. */
export const preparePictureForSvg = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The picture could not be read, so it cannot be converted.');
  const blob = await response.blob();
  const bitmap = await loadBitmap(blob);
  const check = checkPicture({ width: bitmap.width, height: bitmap.height, bytes: blob.size, mimeType: blob.type });
  if (check.ok === false) throw new Error(check.reason);
  if (check.action === 'use') return toDataUrl(blob, blob.type);
  const scale = Math.min(1, check.maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The picture could not be resized, so it cannot be converted.');
  bitmap.draw(ctx, width, height);
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!out) throw new Error('The picture could not be resized, so it cannot be converted.');
  return toDataUrl(out, 'image/png');
};

const downloadText = async (url: string): Promise<string> => {
  const response = await providerFetch(url);
  if (!response.ok) throw new Error(`The converted file could not be downloaded (${response.status}).`);
  const text = await response.text();
  if (text.length > MAX_SVG_BYTES) throw new Error('The converted file is larger than 5 MB, so it was not saved.');
  return text;
};

const svgDataUrl = (svg: string) => {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/svg+xml;base64,${btoa(binary)}`;
};

export type ConvertedPicture = { item: MediaItem; result: ConvertResult };

export const convertPicture = async (
  source: Pick<MediaItem, 'url' | 'name'>,
  choice: ConvertChoice,
  tokenLimit?: number,
  usage?: UsageTag,
): Promise<ConvertedPicture> => {
  const imageUrl = await preparePictureForSvg(source.url);
  const result = await convertToSvg({ imageUrl, choice, tokenLimit }, { run: (model, input) => runFalQueue(model, input), download: downloadText });
  recordUsage({
    provider: 'fal',
    model: result.model,
    kind: 'edit',
    units: choice === 'standard' ? 1 : (result.outputTokens ?? 0) / 1000,
    unitLabel: choice === 'standard' ? 'request' : '1k tokens',
    note: `Convert to SVG (${CONVERT_MODELS[choice].label})`,
    ...usageFields(usage),
  });
  const base = (source.name || 'picture').replace(/\.[a-z0-9]{2,5}$/i, '');
  const item: MediaItem = {
    id: `svg-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    name: `${base}.svg`,
    type: 'image',
    url: svgDataUrl(result.svg),
    source: 'generated',
    generatedBy: `Convert to SVG (${CONVERT_MODELS[choice].label})`,
  };
  return { item, result };
};
