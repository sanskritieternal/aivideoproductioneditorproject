import test from 'node:test';
import assert from 'node:assert/strict';
import { TREND_SOURCES, activeSources, isSourceOn, isSourceReady, searchTrendSources, trendSourceOf, type TrendDeps, type TrendRequest, type TrendResponse } from './trendSources.ts';

const NOW = new Date('2026-12-21T00:00:00Z');
const ok = (body: unknown): TrendResponse => ({ ok: true, status: 200, text: typeof body === 'string' ? body : JSON.stringify(body) });
const deps = (answer: (request: TrendRequest) => TrendResponse, keys: Record<string, string> = {}): TrendDeps & { seen: TrendRequest[] } => {
  const seen: TrendRequest[] = [];
  return { seen, fetch: async (request) => { seen.push(request); return answer(request); }, key: (field) => keys[field] ?? '', now: () => NOW };
};
const src = (id: string) => trendSourceOf(id)!;

test('there are eight sources, each with a label, a note and a page to get a key', () => {
  assert.deepEqual(TREND_SOURCES.map((source) => source.id), ['brave', 'gdelt', 'youtube', 'newsapi', 'reddit', 'tavily', 'serpapi', 'google-trends']);
  for (const source of TREND_SOURCES) assert.ok(source.label && source.about && source.note && /^https:\/\//.test(source.href), source.id);
});

test('a source without its key does not call the web and says what is missing', async () => {
  for (const id of ['brave', 'youtube', 'newsapi', 'tavily', 'serpapi', 'google-trends', 'reddit']) {
    const d = deps(() => ok({}));
    const result = await src(id).search('lanterns', 'trending', d);
    assert.equal(result.ok, false, id);
    assert.match(result.error!, /Settings, Trend sources/, id);
    assert.equal(d.seen.length, 0, id);
  }
});

test('GDELT needs no key and reads its articles', async () => {
  const d = deps(() => ok({ articles: [{ url: 'https://news.example.org/a', title: 'Paper lanterns return', domain: 'news.example.org' }, { url: 'ftp://bad', title: 'Skipped' }, { url: 'https://x.test/b', title: '' }] }));
  const result = await src('gdelt').search('paper lanterns', 'trending', d);
  assert.deepEqual(result.hits, [{ url: 'https://news.example.org/a', title: 'Paper lanterns return', snippet: 'From news.example.org', source: 'gdelt' }]);
  assert.match(d.seen[0].url, /^https:\/\/api\.gdeltproject\.org\/api\/v2\/doc\/doc\?/);
  assert.match(d.seen[0].url, /timespan=7d/);
  assert.match(d.seen[0].url, /sourcelang%3Aenglish/);
  // an empty body (nothing matched) is an empty list, not an error
  assert.deepEqual((await src('gdelt').search('rare words here', 'upcoming', deps(() => ok('')))).hits, []);
  assert.equal((await src('gdelt').search('ab', 'trending', d)).ok, false);
});

test('YouTube asks for the most viewed recent videos, or for upcoming premieres', async () => {
  const answer = () => ok({ items: [{ id: { videoId: 'abc123' }, snippet: { title: 'Lantern craft', description: 'How to', channelTitle: 'Crafts' } }, { id: {}, snippet: { title: 'no id' } }] });
  const trending = deps(answer, { youtube_data_api_key: 'K' });
  const result = await src('youtube').search('lanterns', 'trending', trending);
  assert.deepEqual(result.hits, [{ url: 'https://www.youtube.com/watch?v=abc123', title: 'Lantern craft', snippet: 'How to', source: 'youtube' }]);
  assert.match(trending.seen[0].url, /order=viewCount/);
  assert.match(trending.seen[0].url, /publishedAfter=2026-11-21/);
  assert.match(trending.seen[0].url, /key=K/);
  const upcoming = deps(answer, { youtube_data_api_key: 'K' });
  await src('youtube').search('lanterns', 'upcoming', upcoming);
  assert.match(upcoming.seen[0].url, /eventType=upcoming/);
  assert.doesNotMatch(upcoming.seen[0].url, /order=viewCount/);
});

test('NewsAPI sends the key in a header and reports its own error message', async () => {
  const d = deps(() => ok({ status: 'ok', articles: [{ url: 'https://n.test/1', title: 'Headline', description: 'Text' }, { url: 'https://n.test/2', title: '[Removed]' }] }), { newsapi_api_key: 'NK' });
  const result = await src('newsapi').search('kites', 'trending', d);
  assert.equal(result.hits.length, 1);
  assert.equal(d.seen[0].headers!['X-Api-Key'], 'NK');
  assert.doesNotMatch(d.seen[0].url, /NK/);
  const refused = await src('newsapi').search('kites', 'trending', deps(() => ok({ status: 'error', message: 'Your API key is invalid.' }), { newsapi_api_key: 'x' }));
  assert.match(refused.error!, /invalid/);
});

test('Reddit signs in with the app id and secret, then searches, and skips adult posts', async () => {
  const d = deps((request) => request.url.includes('access_token')
    ? ok({ access_token: 'TOK' })
    : ok({ data: { children: [{ data: { title: 'Lantern festival tips', permalink: '/r/crafts/comments/1/x/', subreddit_name_prefixed: 'r/crafts', selftext: 'Great ideas' } }, { data: { title: 'Adult', permalink: '/r/x/2/', over_18: true } }] } }),
  { reddit_client_id: 'ID', reddit_client_secret: 'SECRET' });
  const result = await src('reddit').search('lanterns', 'trending', d);
  assert.deepEqual(result.hits, [{ url: 'https://www.reddit.com/r/crafts/comments/1/x/', title: 'Lantern festival tips', snippet: 'r/crafts - Great ideas', source: 'reddit' }]);
  assert.equal(d.seen[0].method, 'POST');
  assert.equal(d.seen[0].body, 'grant_type=client_credentials');
  assert.equal(d.seen[0].headers!.Authorization, `Basic ${Buffer.from('ID:SECRET').toString('base64')}`);
  assert.equal(d.seen[1].headers!.Authorization, 'Bearer TOK');
  assert.match(d.seen[1].url, /^https:\/\/oauth\.reddit\.com\/search\?/);
  assert.match((await src('reddit').search('x', 'trending', deps(() => ok({}), { reddit_client_id: 'ID', reddit_client_secret: 'S' }))).error!, /sign-in token/);
});

test('Tavily posts a JSON search with the key as a bearer token', async () => {
  const d = deps(() => ok({ results: [{ title: 'Result', url: 'https://t.test/1', content: 'Words' }] }), { tavily_api_key: 'TK' });
  const result = await src('tavily').search('kites', 'trending', d);
  assert.equal(result.hits[0].snippet, 'Words');
  assert.equal(d.seen[0].headers!.Authorization, 'Bearer TK');
  assert.equal(JSON.parse(d.seen[0].body!).topic, 'news');
  const up = deps(() => ok({ results: [] }), { tavily_api_key: 'TK' });
  await src('tavily').search('kites', 'upcoming', up);
  assert.equal(JSON.parse(up.seen[0].body!).query, 'upcoming kites');
});

test('SerpAPI reads Google News for trending and Google results for upcoming', async () => {
  const news = deps(() => ok({ news_results: [{ title: 'News item', link: 'https://s.test/1', source: { name: 'The Paper' } }] }), { serpapi_api_key: 'SK' });
  const first = await src('serpapi').search('kites', 'trending', news);
  assert.deepEqual(first.hits, [{ url: 'https://s.test/1', title: 'News item', snippet: 'The Paper', source: 'serpapi' }]);
  assert.match(news.seen[0].url, /engine=google_news/);
  const organic = deps(() => ok({ organic_results: [{ title: 'Event', link: 'https://s.test/2', snippet: 'In March' }] }), { serpapi_api_key: 'SK' });
  assert.equal((await src('serpapi').search('kites', 'upcoming', organic)).hits[0].snippet, 'In March');
  assert.match(organic.seen[0].url, /engine=google&/);
  assert.match((await src('serpapi').search('k', 'trending', deps(() => ok({ error: 'Invalid API key.' }), { serpapi_api_key: 'x' }))).error!, /Invalid API key/);
});

test('Google Trends turns rising searches into pages that open in Google Trends', async () => {
  const d = deps(() => ok({ related_queries: { rising: [{ query: 'paper lantern kit', value: '+250%' }, { query: '' }] } }), { serpapi_api_key: 'SK' });
  const result = await src('google-trends').search('lanterns', 'trending', d);
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].title, 'Rising search: paper lantern kit');
  assert.match(result.hits[0].url, /^https:\/\/trends\.google\.com\/trends\/explore\?q=paper%20lantern%20kit/);
  assert.match(d.seen[0].url, /engine=google_trends/);
  assert.match(d.seen[0].url, /RELATED_QUERIES/);
});

test('a refused key, a limit and a failed request are told in words', async () => {
  const keys = { tavily_api_key: 'x' };
  assert.match((await src('tavily').search('q', 'trending', deps(() => ({ ok: false, status: 401, text: '{"detail":"Unauthorized"}' }), keys))).error!, /key was not accepted/);
  assert.match((await src('tavily').search('q', 'trending', deps(() => ({ ok: false, status: 429, text: '' }), keys))).error!, /limit was reached/);
  assert.match((await src('tavily').search('q', 'trending', deps(() => ({ ok: false, status: 0, text: '', error: 'offline' }), keys))).error!, /Tavily: offline/);
});

test('which sources are on and ready', () => {
  const d = deps(() => ok({}), { tavily_api_key: 'T', serpapi_api_key: 'S' });
  // on unless switched off, used once ready: GDELT needs no key; the others need theirs
  assert.deepEqual(activeSources({}, d).map((s) => s.id), ['gdelt', 'tavily', 'serpapi', 'google-trends']);
  assert.deepEqual(activeSources({ tavily: false, 'google-trends': false }, d).map((s) => s.id), ['gdelt', 'serpapi']);
  assert.deepEqual(activeSources({ gdelt: false }, deps(() => ok({}))).map((s) => s.id), []);
  assert.equal(isSourceReady(src('brave'), d), false);
  assert.equal(isSourceReady(src('google-trends'), d), true);
  assert.equal(isSourceOn(src('brave'), {}), true);
  assert.equal(isSourceOn(src('brave'), { brave: false }), false);
});

test('merging takes one page from each source in turn, drops a repeated page and reports each source', async () => {
  const mk = (id: string, ...urls: string[]) => ({ ...src('gdelt'), id: id as 'gdelt', label: id, search: async () => ({ ok: true, hits: urls.map((url, i) => ({ url, title: `${id} ${i}`, source: id as 'gdelt' })) }) });
  const broken = { ...src('gdelt'), id: 'brave' as const, label: 'Broken', search: async () => { throw new Error('boom'); } };
  const merged = await searchTrendSources([mk('a', 'https://x.test/1', 'https://x.test/2'), mk('b', 'https://www.x.test/1/', 'https://y.test/9'), broken], 'q', 'trending', deps(() => ok({})), 4);
  assert.deepEqual(merged.hits.map((hit) => hit.url), ['https://x.test/1', 'https://x.test/2', 'https://y.test/9']);
  assert.deepEqual(merged.report.map((line) => [line.label, line.ok, line.count]), [['a', true, 2], ['b', true, 2], ['Broken', false, 0]]);
  assert.match(merged.report[2].error!, /boom/);
  assert.equal((await searchTrendSources([mk('a', 'https://x.test/1', 'https://x.test/2', 'https://x.test/3')], 'q', 'trending', deps(() => ok({})), 2)).hits.length, 2);
});
