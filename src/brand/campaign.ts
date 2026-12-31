/**
 * Brand campaigns (plan 103, ADD-09): one brief becomes a plan of posters, thumbnails, stories, swipe posts and a short video. The user edits and
 * approves the plan before a picture is paid for, and can lock, replace or remake each item alone. Pure code: the model calls are passed in.
 */
import type { DesignCanvasState } from '../types';
import { DESIGN_TEMPLATES, buildDesignFromTemplate, getDesignTemplate, type DesignWords } from '../data/designTemplates.ts';
import { bannedWordsIn, brandPictureRules, brandTextRules, readableOn, resolveBrandColours, type BrandIdentity } from '../services/brandIdentity.ts';

export type CampaignFormat = 'poster' | 'post' | 'story' | 'thumbnail' | 'carousel' | 'video';
export const CAMPAIGN_FORMATS: Array<{ id: CampaignFormat; label: string; shape: '4:5' | '1:1' | '9:16' | '16:9'; hint: string }> = [
  { id: 'poster', label: 'Poster', shape: '4:5', hint: 'One strong picture and few words' },
  { id: 'post', label: 'Square post', shape: '1:1', hint: 'For a feed' },
  { id: 'story', label: 'Story', shape: '9:16', hint: 'Fills the phone' },
  { id: 'thumbnail', label: 'Thumbnail', shape: '16:9', hint: 'For a YouTube video' },
  { id: 'carousel', label: 'Swipe post', shape: '4:5', hint: 'Three to six pages, one point each' },
  { id: 'video', label: 'Short video', shape: '9:16', hint: '12 seconds, moving text on your picture' },
];
export const campaignFormat = (id: CampaignFormat) => CAMPAIGN_FORMATS.find((format) => format.id === id) ?? CAMPAIGN_FORMATS[0];

export type CampaignPage = { headline: string; line: string };
export type CampaignItem = {
  id: string;
  format: CampaignFormat;
  words: DesignWords;
  /** The pages of a swipe post, or the three points of a short video. */
  pages: CampaignPage[];
  /** What the picture shows, in words. */
  picture: string;
  /** The user's own picture from the Media Bin; then no picture is made. */
  ownMediaId?: string;
  /** The picture that was made, in the Media Bin. */
  mediaId?: string;
  templateId: string;
  /** The finished, editable design: one page, or one for each page of a swipe post. */
  designs?: DesignCanvasState[];
  videoPath?: string;
  locked?: boolean;
  error?: string;
};
export type Campaign = { id: string; brief: string; language: string; kitId: string | null; items: CampaignItem[]; approved: boolean; updatedAt: string };

export const TEMPLATES_BY_FORMAT: Record<CampaignFormat, string[]> = {
  poster: ['poster-event', 'poster-film', 'poster-hindi'],
  post: ['post-product', 'post-offer', 'post-hindi'],
  story: ['story-full', 'story-split', 'story-hindi'],
  thumbnail: ['thumbnail', 'thumbnail-bar', 'thumbnail-split', 'thumbnail-hindi'],
  carousel: ['carousel-page'],
  video: ['campaign-short'],
};
export const campaignTemplates = (format: CampaignFormat): Array<{ id: string; name: string }> =>
  TEMPLATES_BY_FORMAT[format].map((id) => ({ id, name: getDesignTemplate(id)?.name ?? 'Three points' }));

const LIMITS = { headline: 60, line: 120, button: 24, picture: 700 } as const;
/** How a saved campaign text reads: one line, no spaces at the ends. A box being typed in keeps its own text (audit F-0017). */
export const cut = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const isFormat = (value: unknown): value is CampaignFormat => CAMPAIGN_FORMATS.some((format) => format.id === value);
let counter = 0;
const newId = (): string => { counter += 1; return `ci-${Date.now().toString(36)}-${counter}`; };

export const newCampaignItem = (format: CampaignFormat, words: Partial<DesignWords> = {}, more: Partial<CampaignItem> = {}): CampaignItem => ({
  id: newId(), format, words: { headline: '', line: '', button: '', ...words }, pages: [], picture: '', templateId: TEMPLATES_BY_FORMAT[format][0], ...more,
});

export type PlanRequest = { brief: string; language: string; brand: string; identity?: BrandIdentity; wanted: Partial<Record<CampaignFormat, number>> };
export const MAX_CAMPAIGN_ITEMS = 20;
export const wantedTotal = (wanted: PlanRequest['wanted']): number => Object.values(wanted).reduce((sum, count) => sum + Math.max(0, Math.floor(count || 0)), 0);

export const buildCampaignPrompt = (request: PlanRequest): string => {
  const list = CAMPAIGN_FORMATS.filter((format) => (request.wanted[format.id] ?? 0) > 0).map((format) => `- ${request.wanted[format.id]} x "${format.id}" (${format.label}, ${format.shape}): ${format.hint}`);
  return [
    'You plan a small advertising campaign. Write the plan as JSON only, with no other text.',
    brandTextRules(request.brand, request.identity),
    `The brief from the brand owner: """${request.brief.trim()}"""`,
    `Language of every word the viewer reads: ${request.language}.`,
    `Make exactly these items:\n${list.join('\n')}`,
    'Rules:',
    `- headline: at most ${LIMITS.headline} characters. line: at most ${LIMITS.line}. button: at most ${LIMITS.button}.`,
    '- Say only what the brief and the brand text say. Never invent a price, a discount, a number, an award, a review or a customer.',
    '- Every item says one thing, and no two items say the same thing.',
    '- picture: in English, what the picture shows: subject, place, light and camera. No words, letters or logos in the picture, and leave a calm area for text.',
    '- pages: for "carousel" 3 to 6 pages, for "video" exactly 3 points; each {"headline","line"}. For every other item an empty list.',
    'Shape: {"items":[{"format":"poster","headline":"","line":"","button":"","picture":"","pages":[]}]}',
  ].join('\n');
};

const jsonIn = (reply: string): unknown => {
  const start = reply.indexOf('{'); const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try { return JSON.parse(reply.slice(start, end + 1)); } catch { return undefined; }
};

const HINDI = /[\u0900-\u097F]/;
const pickTemplate = (format: CampaignFormat, headline: string, nth: number): string => {
  const all = TEMPLATES_BY_FORMAT[format];
  const hindi = all.filter((id) => id.endsWith('-hindi'));
  const fits = HINDI.test(headline) && hindi.length ? [...hindi, ...all.filter((id) => !hindi.includes(id))] : all.filter((id) => !hindi.includes(id));
  return (fits.length ? fits : all)[nth % (fits.length || all.length)];
};

/** Reads the model's plan. Items of a kind or number that was not asked for are left out; what is missing is said. */
export const parseCampaignPlan = (reply: string, wanted: PlanRequest['wanted']): { items: CampaignItem[]; missing: string[] } => {
  const data = jsonIn(reply) as { items?: unknown } | undefined;
  const counts: Partial<Record<CampaignFormat, number>> = {};
  const items: CampaignItem[] = [];
  for (const raw of Array.isArray(data?.items) ? data.items : []) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    if (!isFormat(entry.format)) continue;
    const headline = cut(entry.headline, LIMITS.headline);
    const nth = counts[entry.format] ?? 0;
    if (!headline || nth >= (wanted[entry.format] ?? 0)) continue;
    counts[entry.format] = nth + 1;
    const pages = (Array.isArray(entry.pages) ? entry.pages : []).flatMap((page: unknown) => {
      const p = (page ?? {}) as Record<string, unknown>;
      const title = cut(p.headline, LIMITS.headline);
      return title ? [{ headline: title, line: cut(p.line, LIMITS.line) }] : [];
    });
    items.push(newCampaignItem(entry.format, { headline, line: cut(entry.line, LIMITS.line), button: cut(entry.button, LIMITS.button) }, {
      picture: cut(entry.picture, LIMITS.picture),
      pages: entry.format === 'carousel' ? pages.slice(0, 6) : entry.format === 'video' ? pages.slice(0, 3) : [],
      templateId: pickTemplate(entry.format, headline, nth),
    }));
  }
  const missing = CAMPAIGN_FORMATS.flatMap((format) => { const short = (wanted[format.id] ?? 0) - (counts[format.id] ?? 0); return short > 0 ? [`${short} x ${format.label}`] : []; });
  return { items, missing };
};

export const planCampaign = async (request: PlanRequest, askText: (prompt: string) => Promise<string>, kept: CampaignItem[] = []): Promise<{ items: CampaignItem[]; missing: string[] }> => {
  if (!request.brief.trim()) throw new Error('Write the brief first: what is it about, and what should people do?');
  // A locked item stays and counts as one of the wanted ones, so planning again never makes it twice.
  const left = { ...request.wanted };
  for (const item of kept) if (left[item.format]) left[item.format] = (left[item.format] as number) - 1;
  const total = wantedTotal(left);
  if (!total && !kept.length) throw new Error('Choose at least one item to make.');
  if (total + kept.length > MAX_CAMPAIGN_ITEMS) throw new Error(`One campaign holds at most ${MAX_CAMPAIGN_ITEMS} items.`);
  if (!total) return { items: kept, missing: [] };
  const { items, missing } = parseCampaignPlan(await askText(buildCampaignPrompt({ ...request, wanted: left })), left);
  if (!items.length) throw new Error('The model did not return a plan that could be read. Try again.');
  return { items: [...kept, ...items], missing };
};

const allWords = (item: CampaignItem): string => [item.words.headline, item.words.line, item.words.button, ...item.pages.flatMap((page) => [page.headline, page.line])].join('\n');
/** Numbers, prices and percentages that neither the brief nor the brand text holds: the owner must confirm or remove them. */
export const unsupportedNumbers = (item: CampaignItem, source: string): string[] => {
  const digits = (value: string) => value.replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x0966));
  const known = new Set(digits(source).match(/\d+(?:[.,]\d+)*/g) ?? []);
  return Array.from(new Set(digits(allWords(item)).match(/\d+(?:[.,]\d+)*\s*%?/g) ?? [])).map((n) => n.trim()).filter((n) => !known.has(n.replace(/\s*%$/, '')));
};
/** Why an item cannot be made yet; empty when it can. */
export const itemProblems = (item: CampaignItem, source: string, identity?: BrandIdentity): string[] => {
  const problems: string[] = [];
  if (!item.words.headline.trim()) problems.push('The headline is empty.');
  const banned = bannedWordsIn(allWords(item), identity?.bannedWords);
  if (banned.length) problems.push(`Uses a word this brand never uses: ${banned.join(', ')}.`);
  const numbers = unsupportedNumbers(item, source);
  if (numbers.length) problems.push(`Says ${numbers.map((n) => `"${n}"`).join(', ')}, which is not in your brief. Add it to the brief if it is true, or take it out.`);
  if (item.format === 'carousel' && item.pages.length < 2) problems.push('A swipe post needs at least two pages.');
  if (!item.ownMediaId && !item.picture.trim()) problems.push('Describe the picture, or choose one of your own.');
  return problems;
};
export const campaignSource = (brief: string, brand: string, identity?: BrandIdentity): string => [brief, brand, identity?.about, identity?.audience].filter(Boolean).join('\n');

export const isMade = (item: CampaignItem): boolean => (item.format === 'video' ? Boolean(item.videoPath) : Boolean(item.designs?.length));
/** The items a run makes: not locked and not made yet. */
export const itemsToMake = (items: CampaignItem[]): CampaignItem[] => items.filter((item) => !item.locked && !isMade(item));
/** How many pictures that costs: none for the user's own pictures and for pictures that are there already. */
/** `inBin`: whether a remembered picture is still in the Media Bin; one that was removed is drawn, and paid, again. */
export const picturesToPay = (items: CampaignItem[], inBin: (mediaId: string) => boolean = () => true): number => itemsToMake(items).filter((item) => !item.ownMediaId && !(item.mediaId && inBin(item.mediaId))).length;

export const pictureRequest = (item: CampaignItem, identity?: BrandIdentity): { prompt: string; aspectRatio: '1:1' | '16:9' | '9:16' | '3:4' } => {
  const shape = campaignFormat(item.format).shape;
  return { prompt: `${item.picture.trim().replace(/[.\s]*$/, '')}. ${brandPictureRules(identity)}`, aspectRatio: shape === '4:5' ? '3:4' : shape };
};

/** The editable design(s) of an item. A swipe post gives one design a page, numbered. */
export const buildItemDesigns = (item: CampaignItem, brand: { name: string; identity?: BrandIdentity; logo?: { url: string } }, picture?: { mediaId?: string; url: string }): DesignCanvasState[] => {
  const template = getDesignTemplate(item.templateId) ?? DESIGN_TEMPLATES.find((entry) => entry.id === TEMPLATES_BY_FORMAT[item.format][0])!;
  const base = { identity: brand.identity, logo: brand.logo, picture };
  const pages = item.format !== 'carousel'
    ? [buildDesignFromTemplate(template, { ...base, words: item.words, name: item.words.headline })]
    : item.pages.map((page, index) => buildDesignFromTemplate(template, { ...base, words: { ...page, button: `${index + 1} / ${item.pages.length}` }, name: `${item.words.headline} ${index + 1}` }));
  // A picture of the Media Bin is named, not copied: the project file would otherwise hold it once for each page.
  return pages.map((design) => ({ ...design, elements: design.elements.map(({ imageUrl, ...element }) => (element.mediaId ? element : { ...element, ...(imageUrl ? { imageUrl } : {}) })) }));
};

/** The values of the short video's promo template ("campaign-short"). */
export const videoValues = (item: CampaignItem, identity?: BrandIdentity): Record<string, string> => {
  const colours = resolveBrandColours(identity?.colours);
  const point = (index: number) => item.pages[index]?.headline ?? '';
  return {
    headline: item.words.headline, line: item.words.line, button: item.words.button || item.words.headline,
    point1: point(0), point2: point(1), point3: point(2),
    background: colours.background, text: colours.text, main: colours.main, onMain: readableOn(colours.main, colours.text), accent: colours.accent,
  };
};

const cleanPages = (value: unknown): CampaignPage[] => (Array.isArray(value) ? value : []).flatMap((page) => (page && typeof page === 'object' ? [{ headline: cut((page as CampaignPage).headline, LIMITS.headline), line: cut((page as CampaignPage).line, LIMITS.line) }] : [])).slice(0, 6);
/** Reads campaigns from a saved project; what is not a campaign is left out. */
export const normalizeCampaigns = (value: unknown): Campaign[] => (Array.isArray(value) ? value : []).flatMap((raw) => {
  if (!raw || typeof raw !== 'object' || typeof (raw as Campaign).id !== 'string') return [];
  const c = raw as Campaign;
  const items = (Array.isArray(c.items) ? c.items : []).flatMap((item) => (item && isFormat(item.format) && typeof item.id === 'string' ? [{
    ...item,
    words: { headline: cut(item.words?.headline, LIMITS.headline), line: cut(item.words?.line, LIMITS.line), button: cut(item.words?.button, LIMITS.button) },
    pages: cleanPages(item.pages), picture: cut(item.picture, LIMITS.picture),
    templateId: TEMPLATES_BY_FORMAT[item.format].includes(item.templateId) ? item.templateId : TEMPLATES_BY_FORMAT[item.format][0],
  }] : [])).slice(0, MAX_CAMPAIGN_ITEMS);
  return [{ id: c.id, brief: typeof c.brief === 'string' ? c.brief.slice(0, 4000) : '', language: typeof c.language === 'string' ? c.language : 'English', kitId: typeof c.kitId === 'string' ? c.kitId : null, items, approved: c.approved === true, updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date(0).toISOString() }];
}).slice(0, 30);
export const newCampaign = (kitId: string | null, now = new Date()): Campaign => ({ id: `campaign-${now.getTime().toString(36)}`, brief: '', language: 'English', kitId, items: [], approved: false, updatedAt: now.toISOString() });
