/**
 * Pictures of a public web page for Reel Maker's "From a website" tab (plan 33, phase 2): the page is opened in a hidden, throw-away browser
 * window in the main process and photographed at a few scroll positions.
 *
 *   captureSite(url, { createWindow, lookupHost?, log? }) -> { ok: true, pictures: [{ name, mime, bytes, width, height }], finalUrl } | { ok: false, error }
 *
 * What it will and will not do (the page's own scripts DO run, because most sites draw nothing without them):
 *   - the same address rules as the page reader (electron/site-reader.js): https only, a host name, no user name, password or port, and only
 *     hosts that resolve to public addresses; this window may not be used to reach this computer or a private network;
 *   - the window has NOTHING of the user's: its own empty in-memory session (no cookies, no sign-ins, no saved passwords), no preload, no
 *     Node, the sandbox on, no permissions (camera, location, notifications, ...), no downloads, no pop-up windows;
 *   - every request the page makes is checked before it is sent: https to a public host or an inline data address, nothing else (no http, no
 *     local or private address, no sockets); a request that fails the check is cancelled and counted;
 *   - at most 4 pictures of the first page, 1280 x 800 (a desktop view), at the top and then down the page; the window is destroyed afterwards.
 *   - not proof against a host that answers this program's address check with a public address and the browser's own look-up with a private one
 *     (DNS rebinding): the window holds no cookies or keys and the page can only make anonymous requests, the same exposure as opening the page
 *     in any browser.
 * It does not decide whether the user may use the pictures: the page shows the rights notice and asks for a tick first.
 * Pure of Electron (the window comes from `createWindow`), so it runs under node's test runner with a fake window.
 */

const { lookup } = require('node:dns').promises;
const { isIP } = require('node:net');
const { isPublicAddress } = require('./secure-network-proxy');
const { checkUrl } = require('./site-reader');
const localOnly = require('./local-only');

const VIEW = { width: 1280, height: 800 };
const MAX_SHOTS = 4;
const LOAD_TIMEOUT_MS = 25_000;
const SETTLE_MS = 1500;
const SCROLL_MS = 600;
const MAX_PICTURE_BYTES = 3 * 1024 * 1024;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The check applied to every request the page makes. Returns a function that says yes or no for an address, remembering each host's answer. */
const createRequestPolicy = (lookupHost = lookup) => {
  const verdicts = new Map();
  const hostIsPublic = (host) => {
    const name = host.replace(/^\[|\]$/g, '').toLowerCase();
    if (!verdicts.has(name)) {
      verdicts.set(name, (async () => {
        if (isIP(name)) return isPublicAddress(name);
        if (!name.includes('.') || name === 'localhost' || name.endsWith('.localhost') || name.endsWith('.local') || name.endsWith('.internal')) return false;
        try {
          const addresses = await lookupHost(name, { all: true });
          return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address));
        } catch { return false; }
      })());
    }
    return verdicts.get(name);
  };
  return async (rawUrl) => {
    let url;
    try { url = new URL(rawUrl); } catch { return false; }
    if (url.protocol === 'data:') return true;
    if (url.protocol !== 'https:') return false;
    return hostIsPublic(url.hostname);
  };
};

/** Fits the page's own pictures to the same limits: JPEG bytes within the cap. */
const toPicture = (image, name) => {
  let bytes = image.toJPEG(84);
  if (bytes.length > MAX_PICTURE_BYTES) bytes = image.toJPEG(60);
  const size = typeof image.getSize === 'function' ? image.getSize() : { width: VIEW.width, height: VIEW.height };
  return { name, mime: 'image/jpeg', bytes, width: size.width, height: size.height };
};

const scrollPositions = (pageHeight) => {
  const step = Math.round(VIEW.height * 0.9);
  const positions = [0];
  for (let y = step; positions.length < MAX_SHOTS && y + VIEW.height * 0.35 < pageHeight; y += step) positions.push(y);
  return positions;
};

const loadPage = (webContents, url, timeoutMs) => new Promise((resolve, reject) => {
  const done = (fn, value) => { clearTimeout(timer); webContents.removeListener('did-finish-load', onLoad); webContents.removeListener('did-fail-load', onFail); fn(value); };
  const onLoad = () => done(resolve);
  const onFail = (_event, code, description, _url, isMainFrame) => { if (isMainFrame !== false && code !== -3) done(reject, new Error(`The page did not load (${description || code}).`)); };
  const timer = setTimeout(() => done(reject, new Error('The page took too long to load.')), timeoutMs);
  webContents.on('did-finish-load', onLoad);
  webContents.on('did-fail-load', onFail);
  Promise.resolve(webContents.loadURL(url)).catch((error) => { if (!/ERR_ABORTED/.test(String(error && error.message))) done(reject, new Error(`The page did not load (${error && error.message ? error.message : error}).`)); });
});

const captureSite = async (raw, { createWindow, lookupHost = lookup, wait = sleep, loadTimeoutMs = LOAD_TIMEOUT_MS } = {}) => {
  let url;
  try { url = checkUrl(raw); } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  const allow = createRequestPolicy(lookupHost);
  if (!(await allow(url.toString()))) return { ok: false, error: 'That address is not a public website.' };
  const win = createWindow({ allow });
  const wc = win.webContents;
  try {
    await loadPage(wc, url.toString(), loadTimeoutMs);
    const finalUrl = wc.getURL ? wc.getURL() : url.toString();
    // The page may have moved to another host while loading (redirects are checked by the request policy as they are made); say where it ended.
    await wait(SETTLE_MS);
    const pageHeight = Number(await wc.executeJavaScript('Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)', true)) || VIEW.height;
    // The page's own scrollbar is part of a photograph of the window (seen live 2026-12-03: a bar down the right edge of the python.org and obsidian.md pictures,
    // and hiding it with injected CSS did not work). Its width is measured on the page and cut off the right edge of every picture.
    const [innerWidth, clientWidth] = ((await wc.executeJavaScript('[window.innerWidth, document.documentElement.clientWidth]', true)) || []).map(Number);
    const barWidth = innerWidth > 0 && clientWidth > 0 && innerWidth - clientWidth > 0 && innerWidth - clientWidth < 40 ? innerWidth - clientWidth : 0;
    const host = (() => { try { return new URL(finalUrl).hostname.replace(/^www\./, ''); } catch { return url.hostname; } })();
    const pictures = [];
    for (const y of scrollPositions(pageHeight)) {
      await wc.executeJavaScript(`window.scrollTo(0, ${Math.max(0, Math.round(y))}); true`, true);
      await wait(y === 0 ? 200 : SCROLL_MS);
      let image = await wc.capturePage();
      if (!image || (typeof image.isEmpty === 'function' && image.isEmpty())) continue;
      if (barWidth > 0 && typeof image.crop === 'function' && typeof image.getSize === 'function') {
        const size = image.getSize();
        const cut = Math.round(barWidth * (size.width / innerWidth));
        if (cut > 0 && cut < size.width / 4) image = image.crop({ x: 0, y: 0, width: size.width - cut, height: size.height });
      }
      pictures.push(toPicture(image, pictures.length === 0 ? `${host} (top of the page)` : `${host} (down the page, ${pictures.length})`));
    }
    if (!pictures.length) return { ok: false, error: 'The page showed nothing that could be photographed.' };
    return { ok: true, pictures, finalUrl };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try { win.destroy(); } catch { /* already gone */ }
  }
};

/**
 * The real window: hidden, with nothing of the user's in it. `allow(url)` is the request policy above; requests it refuses are cancelled.
 */
const makeWindowFactory = ({ BrowserWindow, session }) => ({ allow }) => {
  const partition = `reel-capture-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; // no "persist:" prefix: memory only
  const win = new BrowserWindow({
    width: VIEW.width, height: VIEW.height, useContentSize: true, show: false, skipTaskbar: true, backgroundColor: '#ffffff', title: 'Reel Maker page capture',
    webPreferences: { partition, nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, backgroundThrottling: false, webviewTag: false, spellcheck: false, javascript: true },
  });
  const ses = session.fromPartition(partition);
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  if (ses.setPermissionCheckHandler) ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (event) => event.preventDefault());
  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    if (localOnly.isEnabled() && !localOnly.isLocalUrl(details.url)) { callback({ cancel: true }); return; }
    allow(details.url).then((yes) => callback({ cancel: !yes }), () => callback({ cancel: true }));
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.setMenuBarVisibility(false);
  win.on('closed', () => { try { void ses.clearStorageData(); } catch { /* gone */ } });
  return win;
};

const register = ({ ipcMain, BrowserWindow, session, capture = captureSite }) => {
  const factory = makeWindowFactory({ BrowserWindow, session });
  let busy = false;
  ipcMain.handle('reel:captureSite', async (_event, payload) => {
    if (busy) return { ok: false, error: 'A page is already being photographed.' };
    busy = true;
    try {
      const result = await capture(payload && payload.url, { createWindow: factory });
      if (!result.ok) return result;
      return { ok: true, finalUrl: result.finalUrl, pictures: result.pictures.map((p) => ({ name: p.name, mime: p.mime, base64: p.bytes.toString('base64'), width: p.width, height: p.height })) };
    } finally { busy = false; }
  });
};

module.exports = { captureSite, createRequestPolicy, makeWindowFactory, register, scrollPositions, VIEW, MAX_SHOTS };
