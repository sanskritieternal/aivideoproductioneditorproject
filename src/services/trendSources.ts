/**
 * Trend sources for the Topics page (Find trending, Find upcoming): eight places that say what people are reading, watching and searching for.
 * Each source turns one query into a short list of pages (title, link, a line of text). The page of Settings → Trend sources holds the keys and the
 * on/off switches; the Topics page searches every source that is on and merges the answers.
 *
 * Pure code: the web request, the keys and the clock come in through `TrendDeps`, so the tests run with stand-ins and the screen can use the
 * main process for the request (no cross-origin limits). Nothing here reads a key it was not given.
 */

export type TrendKind = 'trending' | 'upcoming';
export type TrendSourceId = 'brave' | 'gdelt' | 'youtube' | 'newsapi' | 'reddit' | 'tavily' | 'serpapi' | 'google-trends';

export type TrendHit = { url: string; title: string; snippet?: string; source: TrendSourceId };
export type TrendSearchResult = { ok: boolean; hits: TrendHit[]; error?: string };

export type TrendRequest = { url: string; method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string };
export type TrendResponse = { ok: boolean; status: number; text: string; error?: string };

export type TrendDeps = {
  fetch: (request: TrendRequest) => Promise<TrendResponse>;
  /** The saved value of a key field (empty when there is none). */
  key: (field: string) => string;
  now: () => Date;
};

export type TrendKeyField = { field: string; label: string; placeholder: string; secret?: boolean };

export type TrendSource = {
  id: TrendSourceId;
  label: string;
  /** What it finds, in a line for the Settings page. */
  about: string;
  /** The key fields it needs; none means it works with no key. */
  keys: TrendKeyField[];
  /** Where to get a key, or the page about the service. */
  href: string;
  /** A short honest line about its limits. */
  note: string;
  search: (query: string, kind: TrendKind, deps: TrendDeps) => Promise<TrendSearchResult>;
};

const LIMIT = 10;
const UA = 'AIVideoProductionEditor/1.0 (trend topics)';

const clip = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const isHttp = (url: string): boolean => /^https?:\/\/[^\s]+$/i.test(url);
const json = (text: string): unknown => { try { return JSON.parse(text); } catch { return null; } };
const fail = (error: string): TrendSearchResult => ({ ok: false, hits: [], error });
const qs = (params: Record<string, string | number | undefined>): string => Object.entries(params).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&');
const daysAgo = (now: Date, days: number): Date => new Date(now.getTime() - days * 86400000);

/** A failed answer in words: the service's own message when it gives one. */
const failure = (label: string, response: TrendResponse): TrendSearchResult => {
  if (response.error && !response.status) return fail(`${label}: ${response.error}`);
  const body = json(response.text) as Record<string, unknown> | null;
  const said = clip((body?.message ?? (body?.error as Record<string, unknown> | undefined)?.message ?? body?.error ?? body?.detail), 160);
  const why = response.status === 401 || response.status === 403 ? 'the key was not accepted' : response.status === 429 ? 'the limit was reached; try again later' : `error ${response.status}`;
  return fail(`${label}: ${why}${said ? ` (${said})` : ''}.`);
};

const keyOrFail = (label: string, deps: TrendDeps, field: string): string | TrendSearchResult => deps.key(field).trim() || fail(`${label}: add its key in Settings, Trend sources.`);

// ---- Brave Search ------------------------------------------------------------------------------------------------------------

const brave: TrendSource = {
  id: 'brave', label: 'Brave Search', about: 'Web and news search.', href: 'https://api-dashboard.search.brave.com/',
  keys: [{ field: 'brave_search_api_key', label: 'API key', placeholder: 'BSA_…', secret: true }],
  note: 'A free plan exists; the same key serves the research step.',
  search: async (query, kind, deps) => {
    const key = keyOrFail('Brave Search', deps, 'brave_search_api_key'); if (typeof key !== 'string') return key;
    const path = kind === 'trending' ? 'news/search' : 'web/search';
    const response = await deps.fetch({ url: `https://api.search.brave.com/res/v1/${path}?${qs({ q: query, count: LIMIT, country: 'us', search_lang: 'en', freshness: kind === 'trending' ? 'pw' : undefined })}`, headers: { Accept: 'application/json', 'X-Subscription-Token': key } });
    if (!response.ok) return failure('Brave Search', response);
    const body = json(response.text) as { results?: Array<Record<string, unknown>>; web?: { results?: Array<Record<string, unknown>> } } | null;
    const list = body?.results ?? body?.web?.results ?? [];
    return { ok: true, hits: list.map((item) => ({ url: String(item.url ?? ''), title: clip(item.title, 200), snippet: clip(item.description, 240), source: 'brave' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- GDELT -------------------------------------------------------------------------------------------------------------------

const gdelt: TrendSource = {
  id: 'gdelt', label: 'GDELT', about: 'News articles from around the world, as they are published.', href: 'https://www.gdeltproject.org/data.html#doctools',
  keys: [], note: 'Free, no key. It allows about one request every five seconds, and it searches news only.',
  search: async (query, kind, deps) => {
    const words = query.replace(/["&|()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (words.length < 3) return fail('GDELT: the search words are too short.');
    const response = await deps.fetch({ url: `https://api.gdeltproject.org/api/v2/doc/doc?${qs({ query: `${words} sourcelang:english`, mode: 'artlist', format: 'json', maxrecords: LIMIT, sort: kind === 'trending' ? 'hybridrel' : 'datedesc', timespan: kind === 'trending' ? '7d' : '1m' })}` });
    if (!response.ok) return failure('GDELT', response);
    // GDELT answers with an empty body (or a line of text) when nothing matches.
    const body = json(response.text) as { articles?: Array<Record<string, unknown>> } | null;
    return { ok: true, hits: (body?.articles ?? []).map((item) => ({ url: String(item.url ?? ''), title: clip(item.title, 200), snippet: clip(item.domain, 80) ? `From ${clip(item.domain, 80)}` : undefined, source: 'gdelt' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- YouTube Data API --------------------------------------------------------------------------------------------------------

const youtube: TrendSource = {
  id: 'youtube', label: 'YouTube Data API', about: 'The most viewed recent videos, and upcoming premieres and live events.', href: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
  keys: [{ field: 'youtube_data_api_key', label: 'API key', placeholder: 'AIzaSy…', secret: true }],
  note: 'Free quota of 10,000 units a day; each search costs 100.',
  search: async (query, kind, deps) => {
    const key = keyOrFail('YouTube Data API', deps, 'youtube_data_api_key'); if (typeof key !== 'string') return key;
    const base = { part: 'snippet', type: 'video', maxResults: LIMIT, q: query, key };
    const params = kind === 'trending' ? { ...base, order: 'viewCount', publishedAfter: daysAgo(deps.now(), 30).toISOString() } : { ...base, eventType: 'upcoming' };
    const response = await deps.fetch({ url: `https://www.googleapis.com/youtube/v3/search?${qs(params)}` });
    if (!response.ok) return failure('YouTube Data API', response);
    const body = json(response.text) as { items?: Array<{ id?: { videoId?: string }; snippet?: Record<string, unknown> }> } | null;
    return { ok: true, hits: (body?.items ?? []).map((item) => ({ url: item.id?.videoId ? `https://www.youtube.com/watch?v=${item.id.videoId}` : '', title: clip(item.snippet?.title, 200), snippet: clip(item.snippet?.description, 240) || (clip(item.snippet?.channelTitle, 80) ? `Channel: ${clip(item.snippet?.channelTitle, 80)}` : undefined), source: 'youtube' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- NewsAPI -----------------------------------------------------------------------------------------------------------------

const newsapi: TrendSource = {
  id: 'newsapi', label: 'NewsAPI', about: 'Headlines and articles from thousands of publishers.', href: 'https://newsapi.org/register',
  keys: [{ field: 'newsapi_api_key', label: 'API key', placeholder: 'NewsAPI key', secret: true }],
  note: 'The free plan is for development and delays articles by a day; a paid plan is needed for anything more.',
  search: async (query, kind, deps) => {
    const key = keyOrFail('NewsAPI', deps, 'newsapi_api_key'); if (typeof key !== 'string') return key;
    const params = kind === 'trending'
      ? { q: query, sortBy: 'popularity', pageSize: LIMIT, language: 'en', from: daysAgo(deps.now(), 7).toISOString().slice(0, 10) }
      : { q: `${query} upcoming`, sortBy: 'publishedAt', pageSize: LIMIT, language: 'en', from: daysAgo(deps.now(), 14).toISOString().slice(0, 10) };
    const response = await deps.fetch({ url: `https://newsapi.org/v2/everything?${qs(params)}`, headers: { 'X-Api-Key': key } });
    if (!response.ok) return failure('NewsAPI', response);
    const body = json(response.text) as { status?: string; message?: string; articles?: Array<Record<string, unknown>> } | null;
    if (body?.status === 'error') return fail(`NewsAPI: ${clip(body.message, 160) || 'the request was refused'}.`);
    return { ok: true, hits: (body?.articles ?? []).map((item) => ({ url: String(item.url ?? ''), title: clip(item.title, 200), snippet: clip(item.description, 240), source: 'newsapi' as const })).filter((hit) => isHttp(hit.url) && hit.title && hit.title !== '[Removed]') };
  },
};

// ---- Reddit ------------------------------------------------------------------------------------------------------------------

const reddit: TrendSource = {
  id: 'reddit', label: 'Reddit', about: 'The most talked-about posts of the week.', href: 'https://www.reddit.com/prefs/apps',
  keys: [{ field: 'reddit_client_id', label: 'Client ID', placeholder: 'App client ID' }, { field: 'reddit_client_secret', label: 'Client secret', placeholder: 'App secret', secret: true }],
  note: 'Make a "script" app on your Reddit account. Reddit limits automatic use and asks that it follows its API terms.',
  search: async (query, kind, deps) => {
    const id = deps.key('reddit_client_id').trim(); const secret = deps.key('reddit_client_secret').trim();
    if (!id || !secret) return fail('Reddit: add its client ID and secret in Settings, Trend sources.');
    const basic = typeof btoa === 'function' ? btoa(`${id}:${secret}`) : Buffer.from(`${id}:${secret}`).toString('base64');
    const token = await deps.fetch({ url: 'https://www.reddit.com/api/v1/access_token', method: 'POST', headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA }, body: 'grant_type=client_credentials' });
    if (!token.ok) return failure('Reddit', token);
    const access = (json(token.text) as { access_token?: string } | null)?.access_token;
    if (!access) return fail('Reddit: it did not give a sign-in token. Check the client ID and secret.');
    const response = await deps.fetch({ url: `https://oauth.reddit.com/search?${qs({ q: kind === 'upcoming' ? `${query} upcoming` : query, sort: kind === 'trending' ? 'top' : 'new', t: kind === 'trending' ? 'week' : 'month', limit: LIMIT, type: 'link', raw_json: 1 })}`, headers: { Authorization: `Bearer ${access}`, 'User-Agent': UA } });
    if (!response.ok) return failure('Reddit', response);
    const body = json(response.text) as { data?: { children?: Array<{ data?: Record<string, unknown> }> } } | null;
    return { ok: true, hits: (body?.data?.children ?? []).map((child) => child.data ?? {}).filter((post) => !post.over_18).map((post) => ({ url: typeof post.permalink === 'string' ? `https://www.reddit.com${post.permalink}` : '', title: clip(post.title, 200), snippet: [clip(post.subreddit_name_prefixed, 60), clip(post.selftext, 180)].filter(Boolean).join(' - ') || undefined, source: 'reddit' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- Tavily ------------------------------------------------------------------------------------------------------------------

const tavily: TrendSource = {
  id: 'tavily', label: 'Tavily', about: 'A search service made for AI tools, with news and general modes.', href: 'https://app.tavily.com/',
  keys: [{ field: 'tavily_api_key', label: 'API key', placeholder: 'tvly-…', secret: true }],
  note: 'A free monthly allowance exists; searches beyond it are paid.',
  search: async (query, kind, deps) => {
    const key = keyOrFail('Tavily', deps, 'tavily_api_key'); if (typeof key !== 'string') return key;
    const response = await deps.fetch({ url: 'https://api.tavily.com/search', method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(kind === 'trending' ? { query, topic: 'news', days: 7, max_results: LIMIT, search_depth: 'basic' } : { query: `upcoming ${query}`, topic: 'general', max_results: LIMIT, search_depth: 'basic' }) });
    if (!response.ok) return failure('Tavily', response);
    const body = json(response.text) as { results?: Array<Record<string, unknown>> } | null;
    return { ok: true, hits: (body?.results ?? []).map((item) => ({ url: String(item.url ?? ''), title: clip(item.title, 200), snippet: clip(item.content, 240), source: 'tavily' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- SerpAPI -----------------------------------------------------------------------------------------------------------------

const serpapi: TrendSource = {
  id: 'serpapi', label: 'SerpAPI', about: 'Google News (trending) and Google search (upcoming).', href: 'https://serpapi.com/manage-api-key',
  keys: [{ field: 'serpapi_api_key', label: 'API key', placeholder: 'SerpAPI key', secret: true }],
  note: 'A small free monthly allowance exists. The same key serves Google Trends below.',
  search: async (query, kind, deps) => {
    const key = keyOrFail('SerpAPI', deps, 'serpapi_api_key'); if (typeof key !== 'string') return key;
    const news = kind === 'trending';
    const response = await deps.fetch({ url: `https://serpapi.com/search.json?${qs(news ? { engine: 'google_news', q: query, gl: 'us', hl: 'en', api_key: key } : { engine: 'google', q: `upcoming ${query}`, num: LIMIT, gl: 'us', hl: 'en', api_key: key })}` });
    if (!response.ok) return failure('SerpAPI', response);
    const body = json(response.text) as { error?: string; news_results?: Array<Record<string, unknown>>; organic_results?: Array<Record<string, unknown>> } | null;
    if (body?.error) return fail(`SerpAPI: ${clip(body.error, 160)}.`);
    const list = (news ? body?.news_results : body?.organic_results) ?? [];
    return { ok: true, hits: list.slice(0, LIMIT).map((item) => ({ url: String(item.link ?? ''), title: clip(item.title, 200), snippet: clip(item.snippet, 240) || clip((item.source as Record<string, unknown> | undefined)?.name, 80) || undefined, source: 'serpapi' as const })).filter((hit) => isHttp(hit.url) && hit.title) };
  },
};

// ---- Google Trends (through SerpAPI) -----------------------------------------------------------------------------------------

const googleTrends: TrendSource = {
  id: 'google-trends', label: 'Google Trends', about: 'Searches that are rising for your topic.', href: 'https://serpapi.com/google-trends-api',
  keys: [], note: 'Google has no public Trends API, so this reads Google Trends through SerpAPI and uses the SerpAPI key above.',
  search: async (query, kind, deps) => {
    const key = deps.key('serpapi_api_key').trim();
    if (!key) return fail('Google Trends: it uses the SerpAPI key; add it in Settings, Trend sources.');
    const response = await deps.fetch({ url: `https://serpapi.com/search.json?${qs({ engine: 'google_trends', q: query, data_type: 'RELATED_QUERIES', date: kind === 'trending' ? 'now 7-d' : 'today 3-m', geo: 'US', api_key: key })}` });
    if (!response.ok) return failure('Google Trends', response);
    const body = json(response.text) as { error?: string; related_queries?: { rising?: Array<Record<string, unknown>>; top?: Array<Record<string, unknown>> } } | null;
    if (body?.error) return fail(`Google Trends: ${clip(body.error, 160)}.`);
    const list = (body?.related_queries?.rising?.length ? body.related_queries.rising : body?.related_queries?.top) ?? [];
    return { ok: true, hits: list.slice(0, LIMIT).map((item) => {
      const text = clip(item.query, 120);
      const value = clip(item.value ?? item.extracted_value, 30);
      return { url: `https://trends.google.com/trends/explore?${qs({ q: text, geo: 'US' })}`, title: `Rising search: ${text}`, snippet: value ? `Search interest ${value} in Google Trends.` : undefined, source: 'google-trends' as const };
    }).filter((hit) => hit.title !== 'Rising search: ') };
  },
};

export const TREND_SOURCES: readonly TrendSource[] = [brave, gdelt, youtube, newsapi, reddit, tavily, serpapi, googleTrends];

export const trendSourceOf = (id: string): TrendSource | undefined => TREND_SOURCES.find((source) => source.id === id);

/** A source is ready when every one of its key fields has a value (a source with no keys is always ready; Google Trends needs the SerpAPI key). */
export const isSourceReady = (source: TrendSource, deps: Pick<TrendDeps, 'key'>): boolean =>
  (source.id === 'google-trends' ? [{ field: 'serpapi_api_key' }] : source.keys).every((key) => deps.key(key.field).trim().length > 0);

// ---- what is switched on ------------------------------------------------------------------------------------------------------

export type TrendChoices = Partial<Record<TrendSourceId, boolean>>;

/** Every source is on unless you switched it off; it is only used once it is ready (its key is saved). */
export const isSourceOn = (source: TrendSource, choices: TrendChoices): boolean => choices[source.id] ?? true;

/** The sources a search will use: switched on and ready. */
export const activeSources = (choices: TrendChoices, deps: Pick<TrendDeps, 'key'>): TrendSource[] => TREND_SOURCES.filter((source) => isSourceOn(source, choices) && isSourceReady(source, deps));

// ---- searching them all -------------------------------------------------------------------------------------------------------

export type MergedTrendResult = {
  hits: TrendHit[];
  /** One line for each source that was searched: how many pages it gave, or why it failed. */
  report: Array<{ id: TrendSourceId; label: string; ok: boolean; count: number; error?: string }>;
};

const keyOf = (url: string): string => url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

/** Searches every given source and merges the pages: one from each source in turn, a page already seen is skipped, at most `max` in all. */
export const searchTrendSources = async (sources: readonly TrendSource[], query: string, kind: TrendKind, deps: TrendDeps, max = 12): Promise<MergedTrendResult> => {
  const results = await Promise.all(sources.map(async (source) => {
    try { return { source, result: await source.search(query, kind, deps) }; } catch (error) { return { source, result: fail(`${source.label}: ${error instanceof Error ? error.message : String(error)}`) }; }
  }));
  const report = results.map(({ source, result }) => ({ id: source.id, label: source.label, ok: result.ok, count: result.hits.length, ...(result.error ? { error: result.error } : {}) }));
  const queues = results.map(({ result }) => [...result.hits]);
  const seen = new Set<string>();
  const hits: TrendHit[] = [];
  while (hits.length < max && queues.some((queue) => queue.length)) {
    for (const queue of queues) {
      const hit = queue.shift();
      if (!hit || seen.has(keyOf(hit.url))) continue;
      seen.add(keyOf(hit.url)); hits.push(hit);
      if (hits.length >= max) break;
    }
  }
  return { hits, report };
};
