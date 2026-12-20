// Convert a picture to an SVG through fal.ai (plan 69, APP-580). Pure logic with injected network calls, so it is tested without a key.
// The real calls (runFalQueue, download, shrinking a picture) are wired in convertToSvgClient.ts.
//
// Defaults come from the plan, read from fal's pages and NOT yet proven with a real call (Stage 0, owner row O-85):
// Standard = Recraft vectorize, $0.01 a picture; Detailed = Unlimited-SVG, $0.10 per 1,000 output tokens, always sent with max_tokens.

import { sanitizeSvg } from './svgSanitize.ts';

export type ConvertChoice = 'standard' | 'detailed';

/**
 * Whether a MediaItem (or any `url`/`name` pair) is the SVG this tool makes: a `data:image/svg+xml` picture, or (once collected into a
 * project folder) a file whose name ends `.svg`. MediaItem has no separate "kind" for SVG (its `type` stays `'image'`, like a PNG or
 * JPEG), so this is the one place that tells an SVG picture apart from a raster one, matching the check the result cards already use
 * (ImageGenerationWorkspace.tsx: `item.url.startsWith('data:image/svg')`).
 */
export const isSvgPicture = (item: { url?: string; name?: string } | null | undefined): boolean => {
  if (!item) return false;
  if (item.url && /^data:image\/svg/i.test(item.url)) return true;
  if (item.name && /\.svg$/i.test(item.name)) return true;
  return false;
};

export const CONVERT_MODELS = {
  standard: { endpoint: 'fal-ai/recraft/vectorize', label: 'Recraft Vectorize (Standard)', priceNote: '$0.01 a picture' },
  detailed: { endpoint: 'baidu/unlimited-svg', label: 'Unlimited-SVG (Detailed)', priceNote: '$0.10 per 1,000 tokens' },
} as const;

export const STANDARD_PRICE_USD = 0.01;
/** Whole cents per 100,000 tokens would lose precision, so cost is kept as tokens * 10 / 100,000 dollars. */
export const DETAILED_LIMITS = [4000, 10000, 30720] as const;
export const DEFAULT_DETAILED_LIMIT = 10000;
const MIN_TOKENS = 64;
const MAX_TOKENS = 30720;

const tokenCost = (tokens: number) => (tokens * 10) / 100_000;

export const detailedMaxCost = (limit: number) => tokenCost(limit);
export const detailedActualCost = (outputTokens: number | undefined): number | undefined =>
  typeof outputTokens === 'number' && Number.isFinite(outputTokens) && outputTokens >= 0 ? tokenCost(outputTokens) : undefined;
export const formatDollars = (usd: number) => `$${usd.toFixed(2)}`;

const clampLimit = (value: number | undefined) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_DETAILED_LIMIT;
  return Math.min(MAX_TOKENS, Math.max(MIN_TOKENS, Math.round(value)));
};

export type ConvertOptions = { tokenLimit?: number; temperature?: number; seed?: number };

export const buildRequest = (choice: ConvertChoice, imageUrl: string, options: ConvertOptions): Record<string, any> => {
  if (choice === 'standard') return { image_url: imageUrl };
  const body: Record<string, any> = { image_url: imageUrl, max_tokens: clampLimit(options.tokenLimit) };
  if (typeof options.temperature === 'number' && Number.isFinite(options.temperature)) body.temperature = Math.min(1, Math.max(0, options.temperature));
  if (typeof options.seed === 'number' && Number.isFinite(options.seed)) body.seed = Math.round(options.seed);
  return body;
};

// Recraft's stated input limits (fal's page, 2026-12-10). Unlimited-SVG states none, so the same limits are used for both.
const MIN_SHORT_SIDE_EXCLUSIVE = 256;
const MAX_LONG_SIDE = 4095;
const MAX_PIXELS = 15_900_000;
const MAX_BYTES = 5_000_000;
const SAFE_BYTES = 4_000_000;
const NATIVE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

export type PictureInfo = { width: number; height: number; bytes: number; mimeType: string };
export type PictureCheck =
  | { ok: true; action: 'use' }
  | { ok: true; action: 'shrink'; maxSide: number }
  | { ok: false; reason: string };

export const checkPicture = (info: PictureInfo): PictureCheck => {
  const mime = (info.mimeType || '').toLowerCase();
  if (mime.includes('svg')) return { ok: false, reason: 'This is already an SVG. Pick a PNG, JPEG or WebP picture to convert.' };
  const { width, height, bytes } = info;
  if (!(width > 0) || !(height > 0)) return { ok: false, reason: 'The size of this picture could not be read, so it cannot be converted.' };
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  if (short <= MIN_SHORT_SIDE_EXCLUSIVE) {
    return { ok: false, reason: `This picture is too small to convert: its short side is ${short} px and it needs to be more than ${MIN_SHORT_SIDE_EXCLUSIVE} px.` };
  }
  const tooBig = long > MAX_LONG_SIDE || width * height > MAX_PIXELS || bytes >= MAX_BYTES;
  if (!tooBig && NATIVE_TYPES.has(mime)) return { ok: true, action: 'use' };
  let scale = 1;
  if (long > MAX_LONG_SIDE) scale = Math.min(scale, MAX_LONG_SIDE / long);
  if (width * height > MAX_PIXELS) scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (width * height)));
  if (bytes >= MAX_BYTES) scale = Math.min(scale, Math.sqrt(SAFE_BYTES / bytes));
  const maxSide = Math.max(MIN_SHORT_SIDE_EXCLUSIVE + 1, Math.floor(long * scale));
  return { ok: true, action: 'shrink', maxSide };
};

export type ConvertDeps = {
  /** Runs the fal queue for an endpoint and returns its answer. */
  run: (model: string, input: Record<string, any>) => Promise<any>;
  /** Downloads the result address as text. */
  download: (url: string) => Promise<string>;
};

export type ConvertResult = {
  svg: string;
  model: string;
  choice: ConvertChoice;
  /** Dollars spent: the flat price for Standard, output tokens at the Detailed rate (undefined when fal gave no token count). */
  costUsd: number | undefined;
  outputTokens?: number;
  /** Detailed reached its token limit, so the drawing may be cut off. */
  incomplete: boolean;
};

const resultUrl = (answer: any): string | null => {
  const image = answer?.image;
  if (typeof image === 'string') return image;
  if (image && typeof image.url === 'string') return image.url;
  return null;
};

export const convertToSvg = async (
  request: { imageUrl: string; choice: ConvertChoice } & ConvertOptions,
  deps: ConvertDeps,
): Promise<ConvertResult> => {
  const model = CONVERT_MODELS[request.choice].endpoint;
  const body = buildRequest(request.choice, request.imageUrl, request);
  const answer = await deps.run(model, body);
  const url = resultUrl(answer);
  if (!url) throw new Error('fal.ai returned no picture, so nothing was saved. You were possibly still charged: check your fal.ai usage.');
  if (!/^https:\/\//i.test(url)) throw new Error('fal.ai gave a result address that is not a secure web address, so it was not downloaded.');
  // fal's addresses do not last: download at once, and decide it is SVG from the content, not from content_type (the example says image/png).
  const text = await deps.download(url);
  const cleaned = sanitizeSvg(text);
  if (cleaned.ok === false) throw new Error(cleaned.reason);
  const outputTokens = typeof answer?.output_tokens === 'number' ? answer.output_tokens : undefined;
  const limit = clampLimit(request.tokenLimit);
  return {
    svg: cleaned.svg,
    model,
    choice: request.choice,
    costUsd: request.choice === 'standard' ? STANDARD_PRICE_USD : detailedActualCost(outputTokens),
    outputTokens,
    incomplete: request.choice === 'detailed' && typeof outputTokens === 'number' && outputTokens >= limit,
  };
};
