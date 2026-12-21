/**
 * The screen's side of the trend sources: where the keys and switches are kept (the browser's local storage, as for every other key of the app), and how
 * the web request is made (the main process in the desktop app, so no cross-origin limits; the browser's own fetch in the web build).
 */
import { TREND_SOURCES, activeSources, isSourceOn, isSourceReady, searchTrendSources, type MergedTrendResult, type TrendChoices, type TrendDeps, type TrendKind, type TrendRequest, type TrendResponse, type TrendSource } from './trendSources';

export const TREND_CHOICES_KEY = 'trend_sources_on_v1';

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export const readTrendChoices = (): TrendChoices => {
  try { const value = JSON.parse(storage()?.getItem(TREND_CHOICES_KEY) ?? '{}'); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
};
export const saveTrendChoices = (choices: TrendChoices): void => { storage()?.setItem(TREND_CHOICES_KEY, JSON.stringify(choices)); };

export const readTrendKey = (field: string): string => storage()?.getItem(field) ?? '';
export const saveTrendKey = (field: string, value: string): void => {
  const trimmed = value.trim();
  if (trimmed) storage()?.setItem(field, trimmed); else storage()?.removeItem(field);
};

const fetchViaMain = async (request: TrendRequest): Promise<TrendResponse> => {
  const bridge = typeof window !== 'undefined' ? window.electron?.trends : undefined;
  if (bridge) return bridge.fetch(request);
  try {
    const response = await fetch(request.url, { method: request.method ?? 'GET', headers: request.headers, body: request.method === 'POST' ? request.body : undefined });
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch (error) {
    // The web build is stopped by the browser's cross-origin rules; the desktop app makes the request in its main process instead.
    return { ok: false, status: 0, text: '', error: 'The browser blocked the request. Trend sources work in the desktop app.' };
  }
};

export const trendDeps = (): TrendDeps => ({ fetch: fetchViaMain, key: readTrendKey, now: () => new Date() });

/** The sources a search would use now. */
export const activeTrendSources = (): TrendSource[] => activeSources(readTrendChoices(), { key: readTrendKey });

export const trendSourceStatus = (source: TrendSource): { on: boolean; ready: boolean } => ({ on: isSourceOn(source, readTrendChoices()), ready: isSourceReady(source, { key: readTrendKey }) });

/** Searches every active source and merges the pages. Throws a readable message when no source can be used or every one failed. */
export const searchTrends = async (query: string, kind: TrendKind): Promise<MergedTrendResult> => {
  const sources = activeTrendSources();
  if (!sources.length) throw new Error('No trend source is ready. Switch one on or add a key in Settings, Trend sources.');
  const merged = await searchTrendSources(sources, query, kind, trendDeps());
  if (!merged.hits.length) {
    const errors = merged.report.filter((line) => line.error).map((line) => line.error);
    throw new Error(errors.length ? errors.join(' ') : 'The trend sources found nothing. Try another type.');
  }
  return merged;
};

/** Tests one source with a short query, for the Test button of Settings. */
export const testTrendSource = async (source: TrendSource): Promise<{ ok: boolean; text: string }> => {
  const merged = await searchTrendSources([source], 'video', 'trending', trendDeps(), 3);
  const line = merged.report[0];
  return line.ok ? { ok: true, text: `Works: ${line.count} page${line.count === 1 ? '' : 's'} found.` } : { ok: false, text: line.error ?? 'It did not work.' };
};

export { TREND_SOURCES };
