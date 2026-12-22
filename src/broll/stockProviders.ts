/**
 * Free stock video from Pexels and Pixabay. Both need the user's own free key. The key goes only into the request to that service and never into an error text.
 * Pixabay asks apps to keep an answer for 24 hours; both answers are kept that long, so the same search does not use up the limit.
 */
import type { Orientation, StockProviderId, StockSourceRecord, StockVideo } from './brollTypes.ts';

export type StockProvider = { id: StockProviderId; name: string; keyName: string; licence: string; licenceUrl: string; site: string; fileHost: string };
export const STOCK_PROVIDERS: readonly StockProvider[] = [
  { id: 'pexels', name: 'Pexels', keyName: 'pexels_api_key', licence: 'Pexels License', licenceUrl: 'https://www.pexels.com/license/', site: 'https://www.pexels.com', fileHost: 'videos.pexels.com' },
  { id: 'pixabay', name: 'Pixabay', keyName: 'pixabay_api_key', licence: 'Pixabay Content License', licenceUrl: 'https://pixabay.com/service/license-summary/', site: 'https://pixabay.com', fileHost: 'cdn.pixabay.com' },
];
export const stockProvider = (id: string): StockProvider => {
  const found = STOCK_PROVIDERS.find((entry) => entry.id === id);
  if (!found) throw new Error('Choose Pexels or Pixabay.');
  return found;
};

const PER_PAGE = 24;
const KEEP_MS = 24 * 60 * 60_000;
const CACHE_KEY = 'stock_video_searches_v1';
const MOST_SEARCHES = 40;
type Kept = Record<string, { at: number; videos: StockVideo[] }>;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const pageStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const readKept = (store: Store | null, now: number): Kept => {
  try { return Object.fromEntries(Object.entries(JSON.parse(store?.getItem(CACHE_KEY) || '{}') as Kept).filter(([, entry]) => now - entry.at < KEEP_MS)); } catch { return {}; }
};

export const stockKey = (id: StockProviderId, store: Store | null = pageStore()): string => (store?.getItem(stockProvider(id).keyName) || '').trim();

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const httpsUrl = (value: unknown, hosts?: string[]): string => {
  try { const url = new URL(text(value)); return url.protocol === 'https:' && (!hosts || hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) ? url.href : ''; } catch { return ''; }
};

type FileChoice = { url: string; width: number; height: number };
/** Full HD is enough: the smallest file whose short side has 1080 lines, else the largest there is. */
const bestFile = (files: FileChoice[]): FileChoice | undefined => {
  const short = (file: FileChoice) => Math.min(file.width, file.height);
  const sorted = [...files].sort((a, b) => short(a) - short(b));
  return sorted.find((file) => short(file) >= 1080) ?? sorted[sorted.length - 1];
};

type Json = Record<string, any>;
export const readPexels = (data: Json): StockVideo[] => (Array.isArray(data?.videos) ? data.videos : []).flatMap((video: Json) => {
  const file = bestFile((Array.isArray(video?.video_files) ? video.video_files : [])
    .filter((entry: Json) => entry?.file_type === 'video/mp4' && entry.width > 0 && entry.height > 0)
    .map((entry: Json) => ({ url: httpsUrl(entry.link, ['videos.pexels.com']), width: entry.width, height: entry.height })).filter((entry: FileChoice) => entry.url));
  const pageUrl = httpsUrl(video?.url, ['pexels.com']);
  if (!file || !pageUrl || !/^\d+$/.test(String(video.id))) return [];
  const words = pageUrl.split('/').filter(Boolean).pop()!.replace(/-?\d+$/, '').replace(/-/g, ' ').trim();
  return [{
    key: `pexels-${video.id}`, provider: 'pexels' as const, id: String(video.id), name: words || `Pexels video ${video.id}`, seconds: Number(video.duration) || 0, width: file.width, height: file.height,
    picture: httpsUrl(video.image), pageUrl, author: text(video.user?.name) || 'Pexels creator', authorUrl: httpsUrl(video.user?.url, ['pexels.com']), fileUrl: file.url,
  }];
});

export const readPixabay = (data: Json): StockVideo[] => (Array.isArray(data?.hits) ? data.hits : []).flatMap((video: Json) => {
  const file = bestFile(['large', 'medium', 'small', 'tiny'].map((size) => video?.videos?.[size]).filter((entry) => entry?.width > 0 && entry.height > 0)
    .map((entry: Json) => ({ url: httpsUrl(entry.url, ['cdn.pixabay.com']), width: entry.width, height: entry.height })).filter((entry) => entry.url));
  const pageUrl = httpsUrl(video?.pageURL, ['pixabay.com']);
  if (!file || !pageUrl || !/^\d+$/.test(String(video.id))) return [];
  const author = text(video.user);
  return [{
    key: `pixabay-${video.id}`, provider: 'pixabay' as const, id: String(video.id), name: text(video.tags) || `Pixabay video ${video.id}`, seconds: Number(video.duration) || 0, width: file.width, height: file.height,
    picture: httpsUrl(video.videos?.small?.thumbnail || video.videos?.tiny?.thumbnail || video.videos?.medium?.thumbnail), pageUrl, author: author || 'Pixabay creator',
    authorUrl: author && video.user_id ? `https://pixabay.com/users/${encodeURIComponent(author)}-${Number(video.user_id)}/` : '', fileUrl: file.url,
  }];
});

const fits = (video: StockVideo, orientation: Orientation) => orientation === 'any' || (orientation === 'landscape' ? video.width >= video.height : video.height > video.width);

export type SearchDeps = { fetcher?: typeof fetch; store?: Store | null; now?: number };
export const searchStock = async (id: StockProviderId, words: string, orientation: Orientation, deps: SearchDeps = {}): Promise<StockVideo[]> => {
  const provider = stockProvider(id);
  const query = words.trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!query) throw new Error('Write what you want to see.');
  const store = deps.store === undefined ? pageStore() : deps.store;
  const key = stockKey(id, store);
  if (!key) throw new Error(`${provider.name} needs a key. It is free: add it in Settings, AI providers.`);
  const now = deps.now ?? Date.now();
  const name = `${id}|${orientation}|${query.toLowerCase()}`;
  const kept = readKept(store, now);
  if (kept[name]) return kept[name].videos;

  const url = new URL(id === 'pexels' ? 'https://api.pexels.com/v1/videos/search' : 'https://pixabay.com/api/videos/');
  if (id === 'pexels') {
    url.searchParams.set('query', query);
    if (orientation !== 'any') url.searchParams.set('orientation', orientation);
  } else {
    url.searchParams.set('key', key);
    url.searchParams.set('q', query);
    url.searchParams.set('safesearch', 'true');
  }
  url.searchParams.set('per_page', String(PER_PAGE));
  let response: Response;
  try { response = await (deps.fetcher ?? fetch)(url.toString(), id === 'pexels' ? { headers: { Authorization: key } } : {}); } catch { throw new Error(`${provider.name} could not be reached.`); }
  if (response.status === 429) throw new Error(`${provider.name} asks to wait: too many searches in a short time.`);
  // Pixabay answers 400 for a wrong key.
  if ([400, 401, 403].includes(response.status)) throw new Error(`${provider.name} did not accept the search. Check the key in Settings.`);
  if (!response.ok) throw new Error(`${provider.name} did not answer (${response.status}).`);
  let data: Json;
  try { data = await response.json(); } catch { throw new Error(`${provider.name} gave an answer the app cannot read.`); }
  const videos = (id === 'pexels' ? readPexels(data) : readPixabay(data)).filter((video) => fits(video, orientation));
  try { store?.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries([...Object.entries(kept), [name, { at: now, videos }]].slice(-MOST_SEARCHES)))); } catch { /* storage full: the search is not kept */ }
  return videos;
};

export const stockRecord = (video: StockVideo, at: string): StockSourceRecord => {
  const provider = stockProvider(video.provider);
  return { kind: 'stock', source: provider.name, id: video.id, author: video.author, authorUrl: video.authorUrl, licence: provider.licence, licenceUrl: provider.licenceUrl, address: video.pageUrl, addedAt: at };
};

/** One line for the credits of the film. */
export const creditLine = (record: StockSourceRecord): string => (record.kind === 'ai'
  ? `AI video made with ${record.author}`
  : `Video by ${record.author} on ${record.source}: ${record.address} (${record.licence})`);
