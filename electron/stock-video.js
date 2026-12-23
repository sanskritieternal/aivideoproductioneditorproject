/**
 * Fetches one free stock video for the B-roll finder (plan 103, ADD-23).
 *   stockVideo:download { provider, id, url } -> { ok, path, bytes } | { ok: false, error, canceled? }
 *   stockVideo:cancel   { id }                -> { ok }
 *   event stockVideo:progress { id, received, total }
 * Only the file hosts of the two stock services are asked, redirects included; the address must resolve to a public one. The file has a size limit and its
 * first bytes must be those of a video; anything else is deleted. No key is used or needed here.
 */
const fsp = require('node:fs/promises');
const path = require('node:path');
const { looksLikeVideo } = require('./youtube-upload');

const FILE_HOSTS = { pexels: ['videos.pexels.com'], pixabay: ['cdn.pixabay.com'] };
const MAX_BYTES = 300 * 1024 * 1024;
const TIMEOUT_MS = 5 * 60_000;

const checkAddress = (provider, address) => {
  let url;
  try { url = new URL(address); } catch { throw new Error('The stock video has no usable address.'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !Object.hasOwn(FILE_HOSTS, provider) || !FILE_HOSTS[provider].includes(url.hostname)) {
    throw new Error(`The file is not on ${provider === 'pixabay' ? 'Pixabay' : 'Pexels'}'s own server, so it was not fetched.`);
  }
  return url;
};

const publicFetch = () => {
  const { Agent, fetch } = require('undici');
  const { createPublicLookup } = require('./secure-network-proxy');
  const dispatcher = new Agent({ connect: { lookup: createPublicLookup() } });
  return (url, options) => fetch(url, { ...options, dispatcher });
};

const createStockVideo = ({ folder, fetchImpl, maxBytes = MAX_BYTES, timeoutMs = TIMEOUT_MS, onProgress = () => {} }) => {
  const running = new Map();
  let doFetch = fetchImpl;

  const download = async ({ provider, id, url } = {}) => {
    const name = String(id ?? '');
    if (!/^\d{1,20}$/.test(name)) throw new Error('The stock video has no usable number.');
    let target = checkAddress(provider, url);
    const key = `${provider}-${name}`;
    if (running.has(key)) throw new Error('This video is being fetched already.');
    const variant = require('node:crypto').createHash('sha256').update(target.href).digest('hex').slice(0, 8);
    const file = path.join(folder, `${key}-${variant}.mp4`);
    const there = await fsp.stat(file).catch(() => null);
    if (there?.size) return { path: file, bytes: there.size };

    doFetch ??= publicFetch();
    const stop = new AbortController();
    running.set(key, stop);
    const timer = setTimeout(() => stop.abort(new Error('The stock service took too long.')), timeoutMs);
    const part = `${file}.part`;
    let handle = null;
    try {
      let response;
      for (let hop = 0; ; hop += 1) {
        response = await doFetch(target.href, { redirect: 'manual', signal: stop.signal });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        await response.body?.cancel().catch(() => undefined);
        if (hop >= 3) throw new Error('The stock service sent the app from one address to another too often.');
        target = checkAddress(provider, new URL(response.headers.get('location') || '', target).href);
      }
      if (!response.ok || !response.body) throw new Error(`The stock service did not give the file (${response.status}).`);
      const total = Number(response.headers.get('content-length')) || 0;
      const tooBig = () => new Error(`The file is bigger than ${Math.round(maxBytes / 1048576)} MB. Choose a smaller size.`);
      if (total > maxBytes) throw tooBig();
      await fsp.mkdir(folder, { recursive: true });
      handle = await fsp.open(part, 'w');
      let received = 0;
      let head = Buffer.alloc(0);
      let checked = false;
      for await (const chunk of response.body) {
        const bytes = Buffer.from(chunk);
        received += bytes.length;
        if (received > maxBytes) throw tooBig();
        if (!checked) {
          head = Buffer.concat([head, bytes.subarray(0, 16)]);
          if (head.length >= 12) { if (!looksLikeVideo(head)) throw new Error('The file is not a video, so it was not kept.'); checked = true; }
        }
        await handle.write(bytes);
        onProgress({ id: name, received, total });
      }
      if (!checked) throw new Error('The file is not a video, so it was not kept.');
      if (total && received !== total) throw new Error('The connection was lost before the file was complete. Try again.');
      await handle.close(); handle = null;
      await fsp.rename(part, file);
      return { path: file, bytes: received };
    } catch (error) {
      if (handle) await handle.close().catch(() => undefined);
      await fsp.rm(part, { force: true }).catch(() => undefined);
      if (stop.signal.aborted && stop.signal.reason?.canceled) throw Object.assign(new Error('Stopped.'), { canceled: true });
      if (stop.signal.aborted) throw new Error('The stock service took too long.');
      if (error?.name === 'TypeError' || error?.cause) throw new Error('The stock service could not be reached.');
      throw error;
    } finally { clearTimeout(timer); running.delete(key); }
  };
  const cancel = ({ id } = {}) => { for (const [key, stop] of running) if (key.endsWith(`-${id}`)) stop.abort(Object.assign(new Error('Stopped.'), { canceled: true })); };
  return { download, cancel };
};

const register = ({ ipcMain, app, BrowserWindow }) => {
  let service = null;
  const get = () => (service ??= createStockVideo({
    folder: path.join(app.getPath('userData'), 'stock-media'),
    onProgress: (data) => { for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('stockVideo:progress', data); },
  }));
  ipcMain.handle('stockVideo:download', async (_event, payload) => {
    try { return { ok: true, ...(await get().download(payload)) }; } catch (error) { return { ok: false, error: error.message, canceled: Boolean(error.canceled) }; }
  });
  ipcMain.handle('stockVideo:cancel', async (_event, payload) => { get().cancel(payload); return { ok: true }; });
};

module.exports = { register, createStockVideo, checkAddress, FILE_HOSTS, MAX_BYTES };
