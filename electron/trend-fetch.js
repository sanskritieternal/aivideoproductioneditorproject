// Trend sources (the Topics page, Find trending / Find upcoming): one small web request made by the main process on behalf of the screen, so the
// search services are not blocked by the browser's cross-origin rules. It only talks to the search services the app knows (a fixed list of
// hosts), over https, with a time limit and a size limit, and it never follows a redirect to another host. Keys are sent by the screen in the
// request, as they are for any other service; nothing is stored here.

const ALLOWED_HOSTS = new Set([
  'api.search.brave.com',
  'api.gdeltproject.org',
  'www.googleapis.com',
  'newsapi.org',
  'www.reddit.com',
  'oauth.reddit.com',
  'api.tavily.com',
  'serpapi.com',
]);
const TIMEOUT_MS = 20000;
const MAX_BYTES = 2 * 1024 * 1024;
const METHODS = new Set(['GET', 'POST']);

/** Checks a request from the screen; returns the URL object, or throws with a message the screen can show. */
const check = (request) => {
  if (!request || typeof request.url !== 'string') throw new Error('No address to fetch.');
  let url;
  try { url = new URL(request.url); } catch { throw new Error('That is not a web address.'); }
  if (url.protocol !== 'https:') throw new Error('Only https addresses are allowed.');
  if (!ALLOWED_HOSTS.has(url.hostname)) throw new Error(`${url.hostname} is not one of the trend sources.`);
  const method = (request.method || 'GET').toUpperCase();
  if (!METHODS.has(method)) throw new Error('Only GET and POST are allowed.');
  return { url, method };
};

const cleanHeaders = (headers) => {
  const out = {};
  for (const [key, value] of Object.entries(headers || {})) {
    if (typeof value !== 'string') continue;
    if (/^(host|content-length|connection|cookie)$/i.test(key)) continue;
    out[key] = value;
  }
  return out;
};

/** Makes the request. Resolves with { ok, status, text } or { ok: false, error }; it never rejects. */
const run = async (request, fetchImpl = globalThis.fetch) => {
  let checked;
  try { checked = check(request); } catch (error) { return { ok: false, status: 0, text: '', error: error.message }; }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(checked.url.toString(), {
      method: checked.method,
      headers: cleanHeaders(request.headers),
      body: checked.method === 'POST' && typeof request.body === 'string' ? request.body : undefined,
      redirect: 'manual',
      signal: controller.signal,
    });
    if (response.status >= 300 && response.status < 400) return { ok: false, status: response.status, text: '', error: 'The service answered with a redirect, which is not followed.' };
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_BYTES) return { ok: false, status: response.status, text: '', error: 'The answer was too large.' };
    return { ok: response.ok, status: response.status, text: buffer.toString('utf8') };
  } catch (error) {
    return { ok: false, status: 0, text: '', error: error.name === 'AbortError' ? 'The service did not answer in time.' : (error.message || 'The request failed.') };
  } finally { clearTimeout(timer); }
};

const register = ({ ipcMain }) => {
  ipcMain.handle('trends:fetch', (_event, request) => run(request));
};

module.exports = { register, run, check, ALLOWED_HOSTS };
