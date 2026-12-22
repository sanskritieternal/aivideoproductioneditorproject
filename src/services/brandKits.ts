// Brand kits: what is stamped on a finished video for one channel. A kit holds up to four
// logos (one per corner) and, later, an opening and a closing clip. Kits belong to the app,
// not to a project; a project only stores the id of the kit it uses. A kit also holds the brand
// itself (brandIdentity.ts): colours, fonts, tone, caption look and words that are never used.
//
// The placement maths lives here so the player preview and the export place a logo the same way.

import { cleanBrandIdentity, type BrandIdentity } from './brandIdentity.ts';

export type BrandCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export const BRAND_CORNERS: BrandCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
export const BRAND_CORNER_LABELS: Record<BrandCorner, string> = {
  'top-left': 'Top left', 'top-right': 'Top right', 'bottom-left': 'Bottom left', 'bottom-right': 'Bottom right',
};

export type BrandAsset = {
  /** Absolute path of the copy kept in the app's data folder. */
  path: string;
  /** file:// URL of the same file, for showing it in the editor. */
  url: string;
  /** Name of the file the user chose. */
  name: string;
};

export type BrandLogo = BrandAsset & {
  corner: BrandCorner;
  /** Width as a percentage of the frame width. */
  sizePercent: number;
  /** Distance from the two nearest edges, in pixels on a 1080-pixel-high frame. */
  marginPx: number;
  /** 0 to 1. */
  opacity: number;
};

export type BrandKit = {
  id: string;
  name: string;
  logos: BrandLogo[];
  intro?: BrandAsset;
  outro?: BrandAsset;
  /** Colours, fonts, tone and words. Kits made before plan 103 have none. */
  identity?: BrandIdentity;
  updatedAt: string;
};

export const BRAND_LOGO_DEFAULTS = { sizePercent: 12, marginPx: 40, opacity: 1 };
export const BRAND_LOGO_LIMITS = { sizePercent: [2, 60], marginPx: [0, 400], opacity: [0.05, 1] } as const;
/** Margins are entered for a frame this high and scale with the real frame. */
export const BRAND_REFERENCE_HEIGHT = 1080;
export const MAX_BRAND_KITS = 100;

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number) => {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const isCorner = (value: unknown): value is BrandCorner => BRAND_CORNERS.includes(value as BrandCorner);

const cleanAsset = (value: unknown): BrandAsset | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const entry = value as Record<string, unknown>;
  const path = text(entry.path, 1000);
  const url = text(entry.url, 2000);
  if (!path || !url) return undefined;
  return { path, url, name: text(entry.name) || path.split(/[\\/]/).pop() || 'file' };
};

export const cleanBrandLogo = (value: unknown): BrandLogo | undefined => {
  const asset = cleanAsset(value);
  const entry = (value || {}) as Record<string, unknown>;
  if (!asset || !isCorner(entry.corner)) return undefined;
  return {
    ...asset,
    corner: entry.corner,
    sizePercent: clamp(entry.sizePercent, BRAND_LOGO_LIMITS.sizePercent, BRAND_LOGO_DEFAULTS.sizePercent),
    marginPx: clamp(entry.marginPx, BRAND_LOGO_LIMITS.marginPx, BRAND_LOGO_DEFAULTS.marginPx),
    opacity: clamp(entry.opacity, BRAND_LOGO_LIMITS.opacity, BRAND_LOGO_DEFAULTS.opacity),
  };
};

/** Keeps only well-formed kits: one logo per corner, at most four. */
export const cleanBrandKits = (value: unknown): BrandKit[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const kits: BrandKit[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const id = text(entry.id, 80);
    if (!/^[a-z0-9-]{3,80}$/i.test(id) || seen.has(id)) continue;
    seen.add(id);
    const corners = new Set<BrandCorner>();
    const logos: BrandLogo[] = [];
    for (const candidate of Array.isArray(entry.logos) ? entry.logos : []) {
      const logo = cleanBrandLogo(candidate);
      if (!logo || corners.has(logo.corner)) continue;
      corners.add(logo.corner);
      logos.push(logo);
    }
    logos.sort((a, b) => BRAND_CORNERS.indexOf(a.corner) - BRAND_CORNERS.indexOf(b.corner));
    kits.push({
      id,
      name: text(entry.name, 80) || 'Untitled kit',
      logos,
      intro: cleanAsset(entry.intro),
      outro: cleanAsset(entry.outro),
      ...(cleanBrandIdentity(entry.identity) ? { identity: cleanBrandIdentity(entry.identity) } : {}),
      updatedAt: text(entry.updatedAt, 40) || new Date(0).toISOString(),
    });
    if (kits.length >= MAX_BRAND_KITS) break;
  }
  return kits;
};

export const newBrandKitId = (now = Date.now(), random = Math.random()) => `kit-${now.toString(36)}-${Math.floor(random * 0xfffff).toString(36)}`;

export const createBrandKit = (name: string, existing: BrandKit[], id = newBrandKitId(), now = new Date()): BrandKit => {
  const base = text(name, 80) || 'New brand kit';
  const taken = new Set(existing.map((kit) => kit.name.toLowerCase()));
  let label = base;
  for (let count = 2; taken.has(label.toLowerCase()); count += 1) label = `${base} ${count}`;
  return { id, name: label, logos: [], updatedAt: now.toISOString() };
};

const touch = (kit: BrandKit, now = new Date()): BrandKit => ({ ...kit, updatedAt: now.toISOString() });

/** Puts a logo in its corner, replacing the one that was there. */
export const setBrandLogo = (kit: BrandKit, logo: BrandLogo, now = new Date()): BrandKit => {
  const clean = cleanBrandLogo(logo);
  if (!clean) return kit;
  const logos = [...kit.logos.filter((entry) => entry.corner !== clean.corner), clean]
    .sort((a, b) => BRAND_CORNERS.indexOf(a.corner) - BRAND_CORNERS.indexOf(b.corner));
  return touch({ ...kit, logos }, now);
};

export const updateBrandLogo = (kit: BrandKit, corner: BrandCorner, patch: Partial<Pick<BrandLogo, 'sizePercent' | 'marginPx' | 'opacity'>>, now = new Date()): BrandKit => {
  const current = kit.logos.find((entry) => entry.corner === corner);
  return current ? setBrandLogo(kit, { ...current, ...patch }, now) : kit;
};

export const removeBrandLogo = (kit: BrandKit, corner: BrandCorner, now = new Date()): BrandKit =>
  touch({ ...kit, logos: kit.logos.filter((entry) => entry.corner !== corner) }, now);

export type BrandClipSlot = 'intro' | 'outro';
export const BRAND_CLIP_LABELS: Record<BrandClipSlot, string> = { intro: 'Opening clip', outro: 'Closing clip' };

/** Sets the opening or closing clip of a kit; pass null to remove it. */
export const setBrandClip = (kit: BrandKit, slot: BrandClipSlot, asset: BrandAsset | null, now = new Date()): BrandKit => {
  const next: BrandKit = { ...kit };
  if (asset && asset.path && asset.url) next[slot] = { path: asset.path, url: asset.url, name: asset.name || 'clip' };
  else delete next[slot];
  return touch(next, now);
};

/** Changes some of the brand's colours, fonts and words. An empty value removes that one. */
export const setBrandIdentity = (kit: BrandKit, patch: Partial<BrandIdentity>, now = new Date()): BrandKit => {
  const { identity: _old, ...rest } = kit;
  const identity = cleanBrandIdentity({ ...kit.identity, ...patch });
  return touch({ ...rest, ...(identity ? { identity } : {}) }, now);
};

export const findBrandKit = (kits: BrandKit[], id: string | null | undefined): BrandKit | null =>
  (id ? kits.find((kit) => kit.id === id) || null : null);

// ---------------------------------------------------------------------------
// Placement

export type LogoBox = { x: number; y: number; width: number; margin: number };

/**
 * Where a logo sits on a frame of the given size, in pixels. The height follows the image's own
 * shape, so only the width is fixed here; pass `logoHeight` to get `y` for the bottom corners.
 */
export const placeBrandLogo = (logo: Pick<BrandLogo, 'corner' | 'sizePercent' | 'marginPx'>, frameWidth: number, frameHeight: number, logoHeight = 0): LogoBox => {
  const width = Math.max(2, Math.round((frameWidth * logo.sizePercent) / 100));
  const margin = Math.round((frameHeight * logo.marginPx) / BRAND_REFERENCE_HEIGHT);
  const right = logo.corner.endsWith('right');
  const bottom = logo.corner.startsWith('bottom');
  return {
    width, margin,
    x: right ? frameWidth - width - margin : margin,
    y: bottom ? frameHeight - logoHeight - margin : margin,
  };
};

/** What the export needs for each logo: no URLs, and the margin as a share of the frame height. */
export type ExportBrandLogo = { path: string; corner: BrandCorner; scalePercent: number; marginFraction: number; opacity: number };

export const toExportLogos = (kit: BrandKit | null | undefined): ExportBrandLogo[] => (kit?.logos || []).map((logo) => ({
  path: logo.path,
  corner: logo.corner,
  scalePercent: logo.sizePercent,
  marginFraction: Number((logo.marginPx / BRAND_REFERENCE_HEIGHT).toFixed(5)),
  opacity: logo.opacity,
}));

/** Everything the export needs from a kit: the logos, and the clips joined before and after the film. */
export type ExportBrand = { logos: ExportBrandLogo[]; introPath: string | null; outroPath: string | null };
export const toExportBrand = (kit: BrandKit | null | undefined): ExportBrand => ({
  logos: toExportLogos(kit),
  introPath: kit?.intro?.path || null,
  outroPath: kit?.outro?.path || null,
});
