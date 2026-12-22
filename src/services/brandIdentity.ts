/**
 * The brand itself (plan 103, ADD-09): colours, fonts, tone, the caption look and the words the brand never uses. It is part of a brand kit and
 * goes into every picture, poster and script that is made for the brand. Pure code; the kit is saved by brandKitStore.ts.
 */
export type BrandColourRole = 'main' | 'second' | 'accent' | 'background' | 'text';
export const BRAND_COLOUR_ROLES: Array<{ id: BrandColourRole; label: string; hint: string }> = [
  { id: 'main', label: 'Main', hint: 'Big shapes and buttons' },
  { id: 'second', label: 'Second', hint: 'Goes beside the main colour' },
  { id: 'accent', label: 'Accent', hint: 'Small things that must stand out' },
  { id: 'background', label: 'Background', hint: 'Behind everything' },
  { id: 'text', label: 'Text', hint: 'Words on the background' },
];
export type BrandColours = Partial<Record<BrandColourRole, string>>;

export type BrandIdentity = {
  colours?: BrandColours;
  /** Ids of BRAND_FONTS. */
  headingFont?: string;
  bodyFont?: string;
  /** How the brand speaks: "warm, plain, a little funny". */
  tone?: string;
  audience?: string;
  /** What the brand sells or does, in its own words. */
  about?: string;
  captionStyleId?: string;
  website?: string;
  /** Words and phrases that must never be in a text of this brand. */
  bannedWords?: string[];
};

/**
 * Fonts by the job they do. Each stack ends in a font for Hindi (the app ships Noto Sans Devanagari) and a general one, so a text never turns into
 * empty boxes on a computer that lacks the first font.
 */
export const BRAND_FONTS: Array<{ id: string; label: string; stack: string }> = [
  { id: 'clean', label: 'Clean (Segoe UI, Inter)', stack: 'Inter, "Segoe UI", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif' },
  { id: 'strong', label: 'Strong (Arial Black, Impact)', stack: '"Arial Black", Impact, "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif' },
  { id: 'classic', label: 'Classic (Georgia)', stack: 'Georgia, "Times New Roman", "Noto Sans Devanagari", "Nirmala UI", serif' },
  { id: 'round', label: 'Friendly (Trebuchet)', stack: '"Trebuchet MS", Verdana, "Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 'plain', label: 'Plain (Arial)', stack: 'Arial, Helvetica, "Noto Sans Devanagari", "Nirmala UI", sans-serif' },
  { id: 'typed', label: 'Typewriter (Courier New)', stack: '"Courier New", "Noto Sans Devanagari", "Nirmala UI", monospace' },
];
export const brandFontStack = (id: string | undefined): string => (BRAND_FONTS.find((font) => font.id === id) ?? BRAND_FONTS[0]).stack;

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export const brandHex = (value: unknown): string | undefined => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text(value, 9));
  if (!match) return undefined;
  const hex = match[1].length === 3 ? match[1].split('').map((c) => c + c).join('') : match[1];
  return `#${hex.toUpperCase()}`;
};

/** Words from a list or from one line with commas or line breaks; each once. */
export const cleanWordList = (value: unknown): string[] => {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,\n]/) : [];
  const seen = new Set<string>();
  const words: string[] = [];
  for (const part of parts) {
    const word = text(part, 60);
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    words.push(word);
  }
  return words.slice(0, 60);
};

export const cleanBrandIdentity = (value: unknown): BrandIdentity | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const out: BrandIdentity = {};
  const colours: BrandColours = {};
  for (const role of BRAND_COLOUR_ROLES) {
    const colour = brandHex((raw.colours as Record<string, unknown> | undefined)?.[role.id]);
    if (colour) colours[role.id] = colour;
  }
  if (Object.keys(colours).length) out.colours = colours;
  for (const key of ['headingFont', 'bodyFont'] as const) if (BRAND_FONTS.some((font) => font.id === raw[key])) out[key] = raw[key] as string;
  for (const [key, max] of [['tone', 400], ['audience', 300], ['about', 600], ['captionStyleId', 80], ['website', 300]] as const) {
    const kept = text(raw[key], max);
    if (kept) out[key] = kept;
  }
  const words = cleanWordList(raw.bannedWords);
  if (words.length) out.bannedWords = words;
  return Object.keys(out).length ? out : undefined;
};

const channel = (value: number): number => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = (hex: string): number => 0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16));
/** 1 (the same) to 21 (black on white). Text needs 4.5, large text 3. */
export const contrastRatio = (a: string, b: string): number => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
/** The wanted colour when it can be read on the background, else black or white, whichever reads better. */
export const readableOn = (background: string, wanted?: string, least = 4.5): string => {
  if (wanted && contrastRatio(background, wanted) >= least) return wanted;
  return contrastRatio(background, '#FFFFFF') >= contrastRatio(background, '#111111') ? '#FFFFFF' : '#111111';
};

/** Every colour filled in: what the kit says, and quiet stand-ins for the rest. */
export const resolveBrandColours = (colours: BrandColours | undefined): Record<BrandColourRole, string> => {
  const main = colours?.main ?? '#2563EB';
  const background = colours?.background ?? '#111827';
  return { main, second: colours?.second ?? main, accent: colours?.accent ?? '#F97316', background, text: readableOn(background, colours?.text) };
};

const escape = (word: string): string => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The banned words a text holds, as whole words ("free" is not found in "freedom"), in any script. */
export const bannedWordsIn = (value: string, words: string[] | undefined): string[] =>
  (words ?? []).filter((word) => new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${escape(word)}(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'iu').test(value));

/** What a text model is told about the brand. Empty when the kit says nothing. */
export const brandTextRules = (name: string, identity: BrandIdentity | undefined): string => {
  const lines = [`Brand: ${name}.`];
  if (identity?.about) lines.push(`What it does: ${identity.about}`);
  if (identity?.audience) lines.push(`Audience: ${identity.audience}`);
  if (identity?.tone) lines.push(`Tone of voice: ${identity.tone}`);
  if (identity?.bannedWords?.length) lines.push(`Never use these words: ${identity.bannedWords.join(', ')}.`);
  return lines.join('\n');
};

/** What a picture model is told: the colours only. Words are set as real text afterwards, so the picture must hold none. */
export const brandPictureRules = (identity: BrandIdentity | undefined): string => {
  const colours = identity?.colours;
  const named = colours ? BRAND_COLOUR_ROLES.filter((role) => role.id !== 'text' && colours[role.id]).map((role) => `${colours[role.id]} (${role.label.toLowerCase()})`) : [];
  return `${named.length ? `Colour palette: ${named.join(', ')}. ` : ''}No text, no letters, no logo and no watermark anywhere in the picture.`;
};
