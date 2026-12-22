/**
 * Direct publishing to YouTube (plan 103, ADD-12): one finished video goes up as a PRIVATE video, in parts, so it can be stopped and carried on.
 *
 *   youtube:start      { filePath, title, description, tags, madeForKids, syntheticMedia, thumbnailPath?, projectPath? }
 *   youtube:resume     { id }        youtube:stop { id }        youtube:remove { id }
 *   youtube:list       () -> the uploads of this computer      youtube:pickThumbnail () -> { path, name, bytes } | null
 *   youtube:progress   (main -> page) one upload as the page may see it
 *
 * Rules kept here, in the main process, so that nothing on the page can go around them:
 *   - the privacy is always "private"; there is no parameter for it;
 *   - every new upload is confirmed in a native dialog that shows account, file, title and privacy (a script or an agent cannot press it);
 *   - the token, the client secret and the upload address (which works like a token) never reach the page, a log or an error text.
 *
 * Checked against developers.google.com/youtube/v3 on 2026-12-23: guides/using_resumable_upload_protocol, docs/videos, docs/thumbnails/set.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { PROVIDERS, createStore } = require('./publish-accounts');
const { isVideoName } = require('./publish-files');

const PRIVACY = 'private';
const UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
/** Any of these lets the app upload. */
const UPLOAD_SCOPES = [UPLOAD_SCOPE, 'https://www.googleapis.com/auth/youtube', 'https://www.googleapis.com/auth/youtube.force-ssl'];
const ENDPOINTS = {
  token: PROVIDERS.youtube.tokenUrl,
  videos: 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
  thumbnails: 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set',
};
const isGoogleUploadAddress = (address) => {
  try { const url = new URL(address); return url.protocol === 'https:' && !url.port && !url.username && /(^|\.)googleapis\.com$/.test(url.hostname); } catch { return false; }
};
/** Every part but the last must be a multiple of 256 KB. */
const PART_BYTES = 4 * 1024 * 1024;
const MAX_VIDEO_BYTES = 256 * 1000 * 1000 * 1000;
const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
const TRIES = 5;
const TITLE_MAX = 100;
const DESCRIPTION_MAX_BYTES = 5000;
const TAGS_MAX = 500;

class UploadError extends Error {
  constructor(message, code = 'failed') { super(message); this.name = 'UploadError'; this.code = code; }
}

/** Tags as YouTube counts them: a comma between tags, and two quotation marks around a tag with a space. */
const tagsLength = (tags) => tags.reduce((sum, tag) => sum + tag.length + (/\s/.test(tag) ? 2 : 0), 0) + Math.max(0, tags.length - 1);

/** The video resource that is sent. Throws with a plain reason when something is missing or too long. */
const videoResource = ({ title, description, tags, madeForKids, syntheticMedia }) => {
  const cleanTitle = String(title || '').trim();
  const cleanDescription = String(description || '').trim();
  const cleanTags = [...new Set((Array.isArray(tags) ? tags : []).map((tag) => String(tag).trim().replace(/^#/, '')).filter(Boolean))];
  if (!cleanTitle) throw new UploadError('Write a title first.', 'invalid');
  if (Array.from(cleanTitle).length > TITLE_MAX) throw new UploadError(`The title is too long. YouTube allows ${TITLE_MAX} characters.`, 'invalid');
  if (/[<>]/.test(cleanTitle) || /[<>]/.test(cleanDescription)) throw new UploadError('YouTube does not allow the signs < and > in the title or the description.', 'invalid');
  if (Buffer.byteLength(cleanDescription, 'utf8') > DESCRIPTION_MAX_BYTES) throw new UploadError(`The description is too long. YouTube allows about ${DESCRIPTION_MAX_BYTES} letters (fewer in Hindi or Gujarati).`, 'invalid');
  if (tagsLength(cleanTags) > TAGS_MAX) throw new UploadError(`The tags are too long together. YouTube allows ${TAGS_MAX} characters.`, 'invalid');
  if (typeof madeForKids !== 'boolean') throw new UploadError('Choose if the video is made for kids.', 'invalid');
  if (typeof syntheticMedia !== 'boolean') throw new UploadError('Choose if the video has realistic AI-made or changed content.', 'invalid');
  return {
    snippet: { title: cleanTitle, description: cleanDescription, ...(cleanTags.length ? { tags: cleanTags } : {}) },
    status: { privacyStatus: PRIVACY, selfDeclaredMadeForKids: madeForKids, containsSyntheticMedia: syntheticMedia },
  };
};

/** Is this really a video file? By its first bytes, not by its name. */
const looksLikeVideo = (head) => {
  if (head.length < 12) return false;
  if (head.toString('latin1', 4, 8) === 'ftyp' || ['moov', 'mdat', 'wide', 'free'].includes(head.toString('latin1', 4, 8))) return true; // MP4, MOV, M4V
  return head.readUInt32BE(0) === 0x1a45dfa3; // WebM, MKV
};
const pictureType = (head) => {
  if (head.length > 8 && head.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (head.length > 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  return '';
};
const readHead = async (file, bytes = 16) => {
  const handle = await fs.open(file, 'r');
  try { const buffer = Buffer.alloc(bytes); const { bytesRead } = await handle.read(buffer, 0, bytes, 0); return buffer.subarray(0, bytesRead); } finally { await handle.close(); }
};

const REASONS = {
  quotaExceeded: 'The daily limit of your Google app is used up. Try again tomorrow.',
  uploadLimitExceeded: 'YouTube says this channel has uploaded too many videos for now. Try again tomorrow.',
  youtubeSignupRequired: 'This Google account has no YouTube channel yet. Make one on YouTube first.',
  invalidTitle: 'YouTube did not accept the title.',
  invalidDescription: 'YouTube did not accept the description.',
  invalidTags: 'YouTube did not accept the tags.',
  accessNotConfigured: 'Turn on "YouTube Data API v3" for your app in the Google Cloud console, then try again.',
};
const SIGN_IN_AGAIN = 'The YouTube sign-in is no longer valid. Sign in again, then press Resume.';
const NEEDS_PERMISSION = 'This YouTube sign-in may not upload videos. Sign in again and allow "Manage your YouTube videos", then press Resume.';

/** A plain sentence from an error answer. Only YouTube's own short reason and message are used, never an address or a header. */
const errorFrom = async (response) => {
  let data = {};
  try { data = await response.json(); } catch { data = {}; }
  const error = data && data.error && typeof data.error === 'object' ? data.error : {};
  const reason = (Array.isArray(error.errors) && error.errors[0] && error.errors[0].reason) || '';
  if (response.status === 401) return new UploadError(SIGN_IN_AGAIN, 'needs-sign-in');
  if (['insufficientPermissions', 'insufficientScopes', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'].includes(reason)) return new UploadError(NEEDS_PERMISSION, 'needs-permission');
  if (REASONS[reason]) return new UploadError(REASONS[reason]);
  const said = String(error.message || '').replace(/<[^>]*>/g, '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 200);
  return new UploadError(`YouTube refused the request (${response.status})${said ? `: ${said}` : '.'}`);
};

const createUploads = ({
  root, encrypt, decrypt, confirm, fetchImpl, onChange = () => {}, checkPath = async () => {},
  endpoints = ENDPOINTS, isUploadAddress = isGoogleUploadAddress, partBytes = PART_BYTES, wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }), now = () => Date.now(),
}) => {
  const mayRead = async (target) => { try { await checkPath(target); } catch (error) { throw new UploadError(error instanceof Error ? error.message : 'This file cannot be read.', 'invalid'); } };
  const accounts = createStore({ root, encrypt, decrypt });
  const file = path.join(root, 'youtube-uploads.json');
  const running = new Map();
  let records = null;
  let access = null; // { token, until, account }

  const load = async () => {
    if (records) return records;
    try { const data = JSON.parse(await fs.readFile(file, 'utf8')); records = Array.isArray(data.uploads) ? data.uploads : []; } catch { records = []; }
    // An upload that was running when the app closed is simply stopped: it can be carried on.
    for (const record of records) if (record.status === 'uploading') record.status = 'stopped';
    return records;
  };
  let writing = Promise.resolve();
  const save = () => {
    writing = writing.catch(() => {}).then(async () => {
      await fs.mkdir(root, { recursive: true });
      await fs.writeFile(`${file}.tmp`, JSON.stringify({ uploads: records }, null, 2), 'utf8');
      await fs.rename(`${file}.tmp`, file);
    });
    return writing;
  };
  /** What the page may see: no upload address. */
  const publicView = (record) => { const { session: _session, lastPart: _lastPart, account, ...rest } = record; return { ...rest, account: account.title }; };
  const change = async (record, patch) => { Object.assign(record, patch, { updatedAt: new Date(now()).toISOString() }); await save(); onChange(publicView(record)); };

  const accountNow = async () => {
    const entry = (await accounts.read()).accounts.youtube;
    if (!entry) throw new UploadError('Sign in to YouTube first.', 'needs-sign-in');
    return { title: entry.channelTitle || 'your YouTube account', since: entry.connectedAt };
  };

  /** A short-lived token for the calls, made from the saved sign-in. Kept in memory only. */
  const accessToken = async (account, fresh = false) => {
    if (!fresh && access && access.account === account.since && access.until > now() + 60_000) return access.token;
    const { clientId, clientSecret } = await accounts.credentials('youtube');
    const refresh = await accounts.token('youtube');
    if (!clientId || !refresh) throw new UploadError(SIGN_IN_AGAIN, 'needs-sign-in');
    let response;
    try {
      response = await fetchImpl(endpoints.token, {
        method: 'POST', redirect: 'error', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refresh, ...(clientSecret ? { client_secret: clientSecret } : {}) }).toString(),
      });
    } catch { throw new UploadError('Google could not be reached. Check the internet connection, then press Resume.', 'offline'); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) {
      if (response.status >= 500) throw new UploadError('Google did not answer. Press Resume in a few minutes.', 'offline');
      throw new UploadError(SIGN_IN_AGAIN, 'needs-sign-in');
    }
    if (typeof data.scope === 'string' && !data.scope.split(/\s+/).some((scope) => UPLOAD_SCOPES.includes(scope))) throw new UploadError(NEEDS_PERMISSION, 'needs-permission');
    access = { token: data.access_token, until: now() + (Number(data.expires_in) || 3600) * 1000, account: account.since };
    return access.token;
  };

  /** Waits before the next try: longer each time, and not at all once the user has pressed Stop. */
  const pause = (attempt, signal) => Promise.race([wait(Math.min(30_000, 1000 * 2 ** (attempt - 1))), new Promise((resolve) => { if (signal.aborted) resolve(); else signal.addEventListener('abort', resolve, { once: true }); })]);

  /** One request. A lost connection or a 5xx comes back as { lost: true } after a pause, so the caller can first ask how far the upload is. */
  const send = async (record, build, signal, attempt = 1) => {
    for (let renewed = false; ; renewed = true) {
      const token = await accessToken(record.account);
      let response = null;
      try {
        const { url, init } = build();
        response = await fetchImpl(url, { ...init, redirect: 'manual', headers: { ...init.headers, authorization: `Bearer ${token}` }, signal: AbortSignal.any([signal, AbortSignal.timeout(5 * 60_000)]) });
      } catch { response = null; }
      if (signal.aborted) throw new UploadError('Stopped.', 'stopped');
      if (response && response.status === 401 && !renewed) { access = null; continue; }
      if (response && ![500, 502, 503, 504].includes(response.status)) return response;
      await pause(attempt, signal);
      if (signal.aborted) throw new UploadError('Stopped.', 'stopped');
      return { lost: true };
    }
  };

  const openSession = async (record, signal) => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await send(record, () => ({
        url: endpoints.videos,
        init: { method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(record.bytes), 'x-upload-content-type': 'video/*' }, body: JSON.stringify(record.resource) },
      }), signal, attempt);
      if (response.lost) { if (attempt >= TRIES) throw new UploadError('YouTube could not be reached. Press Resume to try again.', 'offline'); continue; }
      if (response.status !== 200) throw await errorFrom(response);
      const address = response.headers.get('location') || '';
      if (!isUploadAddress(address)) throw new UploadError('YouTube gave no upload address. Try again later.');
      if (!encrypt) throw new UploadError('This computer cannot keep a sign-in safely, so it cannot upload.');
      await change(record, { session: encrypt(address).toString('base64'), sent: 0, lastPart: false });
      return address;
    }
  };

  /** How many bytes YouTube has: a number, or the finished video, or null when the address has expired. */
  const askProgress = async (record, address, signal) => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await send(record, () => ({ url: address, init: { method: 'PUT', headers: { 'content-range': `bytes */${record.bytes}` }, body: Buffer.alloc(0) } }), signal, attempt);
      if (response.lost) { if (attempt >= TRIES) throw new UploadError('The connection to YouTube was lost. What was sent is kept: press Resume.', 'offline'); continue; }
      if (response.status === 308) return { next: nextByte(response) };
      if (response.status === 200 || response.status === 201) return { video: await response.json() };
      if (response.status === 404 || response.status === 410) return { expired: true };
      throw await errorFrom(response);
    }
  };
  const nextByte = (response) => { const match = /bytes=0-(\d+)/.exec(response.headers.get('range') || ''); return match ? Number(match[1]) + 1 : 0; };

  const checkFile = async (record) => {
    const stat = await fs.stat(record.filePath).catch(() => null);
    if (!stat || !stat.isFile()) throw new UploadError('The video file is not there any more.');
    if (stat.size !== record.bytes || Math.round(stat.mtimeMs) !== record.modifiedMs) throw new UploadError('The video file has changed since this upload began. Remove this upload and start a new one.');
  };

  const sendFile = async (record, signal) => {
    let address = record.session && decrypt ? decrypt(Buffer.from(record.session, 'base64')) : '';
    let next = 0;
    if (address && isUploadAddress(address)) {
      const answer = await askProgress(record, address, signal);
      if (answer.video) return answer.video;
      if (answer.expired) {
        if (record.lastPart) throw new UploadError('All of the video was sent, but YouTube gave no answer. Look in YouTube Studio first: the video may be there already.');
        address = '';
      } else next = answer.next;
    } else address = '';
    if (!address) address = await openSession(record, signal);

    const handle = await fs.open(record.filePath, 'r');
    try {
      let stuck = 0;
      for (;;) {
        if (signal.aborted) throw new UploadError('Stopped.', 'stopped');
        const length = Math.min(partBytes, record.bytes - next);
        const part = Buffer.alloc(length);
        const { bytesRead } = await handle.read(part, 0, length, next);
        if (bytesRead !== length) throw new UploadError('The video file has changed since this upload began. Remove this upload and start a new one.');
        if (next + length >= record.bytes) await change(record, { lastPart: true });
        const response = await send(record, () => ({ url: address, init: { method: 'PUT', headers: { 'content-type': 'video/*', 'content-range': `bytes ${next}-${next + length - 1}/${record.bytes}` }, body: part } }), signal, stuck + 1);
        if (response.status === 200 || response.status === 201) return await response.json();
        let after = next;
        if (response.lost) {
          const answer = await askProgress(record, address, signal);
          if (answer.video) return answer.video;
          if (answer.expired) throw new UploadError('YouTube closed this upload. Press Resume to begin again.', 'offline');
          after = answer.next;
        } else if (response.status === 308) after = nextByte(response);
        else if (response.status === 404 || response.status === 410) throw new UploadError('YouTube closed this upload. Press Resume to begin again.', 'offline');
        else throw await errorFrom(response);
        stuck = after > next ? 0 : stuck + 1;
        if (stuck >= TRIES) throw new UploadError('The upload does not move on. What was sent is kept: press Resume later.', 'offline');
        next = after;
        await change(record, { sent: next });
      }
    } finally { await handle.close(); }
  };

  const setThumbnail = async (record, videoId, signal) => {
    const data = await fs.readFile(record.thumbnailPath);
    const type = pictureType(data);
    if (!type || data.length > MAX_THUMBNAIL_BYTES) throw new UploadError('The picture must be a JPG or PNG of at most 2 MB.');
    const response = await send(record, () => ({ url: `${endpoints.thumbnails}?videoId=${encodeURIComponent(videoId)}`, init: { method: 'POST', headers: { 'content-type': type }, body: data } }), signal);
    if (response.lost) throw new UploadError('YouTube did not answer.');
    if (!response.ok) throw await errorFrom(response);
  };

  const run = async (record) => {
    const controller = new AbortController();
    running.set(record.id, controller);
    try {
      await change(record, { status: 'uploading', error: '', errorCode: '' });
      await checkFile(record);
      const account = await accountNow();
      if (account.since !== record.account.since) {
        // The upload address belongs to the account that opened it. Signing in again to the same channel is fine.
        if (account.title !== record.account.title) throw new UploadError(`This upload was confirmed for ${record.account.title}, and you are now signed in as ${account.title}. Remove it and start a new one.`);
        record.account = account;
      }
      const video = await sendFile(record, controller.signal);
      const videoId = typeof video.id === 'string' && /^[A-Za-z0-9_-]{5,20}$/.test(video.id) ? video.id : '';
      const privacy = (video.status && video.status.privacyStatus) || PRIVACY;
      const notes = [];
      if (!videoId) notes.push('YouTube gave no video number. Look in YouTube Studio.');
      if (privacy !== PRIVACY) notes.push(`YouTube reports the video as "${privacy}", not private. Check it in YouTube Studio now.`);
      if (videoId && record.thumbnailPath) {
        try { await setThumbnail(record, videoId, controller.signal); } catch (error) { notes.push(`The video is up, but the thumbnail was not set: ${error.message} You can set it in YouTube Studio.`); }
      }
      await change(record, { status: 'done', sent: record.bytes, videoId, url: videoId ? `https://youtu.be/${videoId}` : '', privacy, note: notes.join(' '), session: '', finishedAt: new Date(now()).toISOString() });
    } catch (error) {
      const known = error instanceof UploadError;
      const stopped = known && error.code === 'stopped';
      await change(record, { status: stopped ? 'stopped' : 'failed', error: stopped ? '' : known ? error.message : 'The upload did not work. Press Resume to try again.', errorCode: known ? error.code : 'failed' });
    } finally { running.delete(record.id); }
    return publicView(record);
  };

  const find = async (id) => { const record = (await load()).find((entry) => entry.id === String(id)); if (!record) throw new UploadError('This upload is not in the list.'); return record; };

  return {
    list: async () => (await load()).map(publicView),
    /** Checks everything, asks the user, and only then begins. Resolves when the upload has begun (or was refused), not when it has ended; `done` ends with it. */
    async start(input) {
      const resource = videoResource(input || {});
      const filePath = String(input.filePath || '');
      if (!path.isAbsolute(filePath) || !isVideoName(filePath)) throw new UploadError('Choose the finished video file first.', 'invalid');
      await mayRead(filePath);
      const stat = await fs.stat(filePath).catch(() => null);
      if (!stat || !stat.isFile() || stat.size === 0) throw new UploadError('The video file could not be found.', 'invalid');
      if (stat.size > MAX_VIDEO_BYTES) throw new UploadError('The video file is too big for YouTube (256 GB is the most).', 'invalid');
      if (!looksLikeVideo(await readHead(filePath))) throw new UploadError('This file does not look like a video.', 'invalid');
      const thumbnailPath = String(input.thumbnailPath || '');
      if (thumbnailPath) {
        await mayRead(thumbnailPath);
        const picture = path.isAbsolute(thumbnailPath) ? await fs.stat(thumbnailPath).catch(() => null) : null;
        if (!picture || picture.size > MAX_THUMBNAIL_BYTES || !pictureType(await readHead(thumbnailPath))) throw new UploadError('The thumbnail must be a JPG or PNG of at most 2 MB.', 'invalid');
      }
      const account = await accountNow();
      await load();
      if (records.some((entry) => entry.filePath === filePath && entry.modifiedMs === Math.round(stat.mtimeMs) && entry.status === 'uploading')) throw new UploadError('This file is being uploaded now.', 'invalid');
      const before = records.find((entry) => entry.filePath === filePath && entry.modifiedMs === Math.round(stat.mtimeMs) && entry.status === 'done');
      const yes = await confirm({
        account: account.title, file: path.basename(filePath), filePath, bytes: stat.size, title: resource.snippet.title, privacy: PRIVACY,
        madeForKids: resource.status.selfDeclaredMadeForKids, syntheticMedia: resource.status.containsSyntheticMedia, thumbnail: thumbnailPath ? path.basename(thumbnailPath) : '', uploadedBefore: Boolean(before),
      });
      if (yes !== true) return { ok: false, canceled: true };
      const at = new Date(now()).toISOString();
      const record = {
        id: crypto.randomUUID(), status: 'stopped', filePath, fileName: path.basename(filePath), bytes: stat.size, modifiedMs: Math.round(stat.mtimeMs), sent: 0,
        title: resource.snippet.title, privacy: PRIVACY, resource, thumbnailPath, projectPath: String(input.projectPath || ''), account, createdAt: at, updatedAt: at, session: '', error: '', errorCode: '', note: '', videoId: '', url: '',
      };
      records = [record, ...records].slice(0, 100);
      await save();
      const done = run(record);
      return { ok: true, upload: publicView(record), done };
    },
    async resume(id) {
      const record = await find(id);
      if (running.has(record.id)) throw new UploadError('This upload is running already.');
      if (record.status === 'done') throw new UploadError('This video is up already.');
      const done = run(record);
      return { ok: true, upload: publicView(record), done };
    },
    async stop(id) { const record = await find(id); const controller = running.get(record.id); if (controller) controller.abort(); return { ok: Boolean(controller) }; },
    /** Takes the line off the list. A video that is already on YouTube stays there. */
    async remove(id) { const record = await find(id); if (running.has(record.id)) throw new UploadError('Stop the upload first.'); records = records.filter((entry) => entry !== record); await save(); return { ok: true }; },
  };
};

const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`);
/** The text of the confirmation. The four facts the owner must see come first. */
const confirmText = (facts) => ({
  message: 'Upload this video to YouTube?',
  detail: [
    `Account: ${facts.account}`, `File: ${facts.file} (${size(facts.bytes)})`, `Title: ${facts.title}`, 'Privacy: Private (only you can see it)', '',
    `Made for kids: ${facts.madeForKids ? 'Yes' : 'No'}`, `Realistic AI-made or changed content: ${facts.syntheticMedia ? 'Yes' : 'No'}`, `Thumbnail: ${facts.thumbnail || 'YouTube chooses one'}`,
    ...(facts.uploadedBefore ? ['', 'You have uploaded this same file before. YouTube will have it twice.'] : []),
  ].join('\n'),
});

const register = ({ ipcMain, app, dialog, BrowserWindow, safeStorage, assertNotSensitivePath, fetchImpl }) => {
  let uploads = null;
  let sender = null;
  const get = () => {
    if (uploads) return uploads;
    const available = Boolean(safeStorage && safeStorage.isEncryptionAvailable());
    uploads = createUploads({
      root: path.join(app.getPath('userData'), 'publish-accounts'),
      encrypt: available ? (text) => safeStorage.encryptString(text) : null,
      decrypt: available ? (buffer) => safeStorage.decryptString(buffer) : null,
      fetchImpl: fetchImpl || ((...args) => fetch(...args)),
      checkPath: async (target) => { if (assertNotSensitivePath) await assertNotSensitivePath(target); },
      confirm: async (facts) => {
        const answer = await dialog.showMessageBox((sender && BrowserWindow.fromWebContents(sender)) || undefined, { type: 'question', title: 'Upload to YouTube', ...confirmText(facts), buttons: ['Cancel', 'Upload as private'], defaultId: 0, cancelId: 0, noLink: true });
        return answer.response === 1;
      },
      onChange: (upload) => { try { if (sender && !sender.isDestroyed()) sender.send('youtube:progress', upload); } catch { /* window closed */ } },
    });
    return uploads;
  };
  const guard = (work) => async (event, payload) => {
    sender = event.sender;
    try { const { done, ...answer } = (await work(payload || {})) || {}; if (done) done.catch(() => {}); return answer; } catch (error) {
      return { ok: false, error: error instanceof UploadError ? error.message : 'YouTube uploading did not work.', code: error instanceof UploadError ? error.code : 'failed' };
    }
  };
  ipcMain.handle('youtube:list', guard(async () => ({ ok: true, uploads: await get().list() })));
  ipcMain.handle('youtube:start', guard((payload) => get().start(payload)));
  ipcMain.handle('youtube:resume', guard(({ id }) => get().resume(id)));
  ipcMain.handle('youtube:stop', guard(({ id }) => get().stop(id)));
  ipcMain.handle('youtube:remove', guard(({ id }) => get().remove(id)));
  ipcMain.handle('youtube:pickThumbnail', guard(async () => {
    const picked = await dialog.showOpenDialog((sender && BrowserWindow.fromWebContents(sender)) || undefined, { title: 'Thumbnail for YouTube', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png'] }] });
    if (picked.canceled || !picked.filePaths[0]) return { ok: false, canceled: true };
    const stat = await fs.stat(picked.filePaths[0]);
    if (stat.size > MAX_THUMBNAIL_BYTES) throw new UploadError('The thumbnail must be a JPG or PNG of at most 2 MB.');
    return { ok: true, path: picked.filePaths[0], name: path.basename(picked.filePaths[0]), bytes: stat.size };
  }));
};

module.exports = { register, createUploads, videoResource, tagsLength, looksLikeVideo, confirmText, isGoogleUploadAddress, UploadError, PRIVACY, ENDPOINTS, UPLOAD_SCOPE };
