// Direct publishing to YouTube (ADD-12) against a fake YouTube that this file starts on this computer. Google is never contacted.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { createStore } = require('./publish-accounts');
const { createUploads, videoResource, looksLikeVideo, confirmText, isGoogleUploadAddress, register, UPLOAD_SCOPE } = require('./youtube-upload');

const PART = 256 * 1024;
const safe = { encrypt: (text) => Buffer.from(`enc:${Buffer.from(text).toString('hex')}`), decrypt: (buffer) => Buffer.from(buffer.toString('utf8').replace(/^enc:/, ''), 'hex').toString('utf8') };

/** A small YouTube: it takes the bytes, tells how many it has, and can be told to fail. */
const fakeYouTube = async (plan = {}) => {
  const state = { sessions: 0, received: Buffer.alloc(0), resource: null, total: 0, thumbnail: null, tokens: 0, puts: 0, expired: false, log: [], ...plan };
  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', async () => {
      const body = Buffer.concat(chunks);
      const json = (status, data, headers = {}) => { response.writeHead(status, { 'content-type': 'application/json', ...headers }); response.end(JSON.stringify(data)); };
      state.log.push(`${request.method} ${request.url.split('?')[0]}`);
      if (request.url === '/token') {
        state.tokens += 1;
        const form = new URLSearchParams(body.toString());
        assert.equal(form.get('grant_type'), 'refresh_token');
        if (state.refuseToken) return json(400, { error: 'invalid_grant' });
        return json(200, { access_token: `ACCESS-${state.tokens}`, expires_in: 3600, scope: state.scope ?? UPLOAD_SCOPE });
      }
      if (!/^Bearer ACCESS-/.test(request.headers.authorization || '')) return json(401, {});
      if (request.url.startsWith('/videos')) {
        if (state.refuse) return json(403, { error: { message: 'no', errors: [{ reason: state.refuse }] } });
        state.sessions += 1; state.resource = JSON.parse(body.toString()); state.total = Number(request.headers['x-upload-content-length']); state.received = Buffer.alloc(0); state.expired = false;
        response.writeHead(200, { location: `http://127.0.0.1:${server.address().port}/session/SECRET-ADDRESS-${state.sessions}` }); return response.end();
      }
      if (request.url.startsWith('/session/')) {
        if (state.expired) return json(404, {});
        const range = request.headers['content-range'];
        const finished = () => json(201, { id: 'vid_12345', status: { privacyStatus: state.answersPrivacy ?? state.resource.status.privacyStatus } });
        const more = () => { response.writeHead(308, state.received.length ? { range: `bytes=0-${state.received.length - 1}` } : {}); response.end(); };
        if (range.startsWith('bytes */')) return state.received.length === state.total ? finished() : more();
        state.puts += 1;
        const [, from] = /bytes (\d+)-/.exec(range);
        assert.equal(Number(from), state.received.length, 'the parts follow each other');
        const act = state.onPut ? await state.onPut(state.puts, state) : '';
        if (act === 'busy') return json(503, {});
        if (act === 'half') { state.received = Buffer.concat([state.received, body.subarray(0, body.length / 2)]); request.socket.destroy(); return undefined; }
        state.received = Buffer.concat([state.received, body]);
        if (act === 'lost-answer') { request.socket.destroy(); return undefined; }
        return state.received.length === state.total ? finished() : more();
      }
      if (request.url.startsWith('/thumb')) { if (state.refuseThumb) return json(403, { error: { message: 'Verify the channel' } }); state.thumbnail = { url: request.url, type: request.headers['content-type'], bytes: body.length }; return json(200, {}); }
      return json(404, {});
    });
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { state, origin, close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
};

const setup = async (t, plan = {}, options = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-upload-test-'));
  const video = path.join(root, 'film.mp4');
  const bytes = Buffer.alloc(PART * 3 + 1000, 7); bytes.write('ftypisom', 4, 'latin1'); for (let i = 0; i < bytes.length; i += 997) if (i > 16) bytes[i] = i % 251;
  fs.writeFileSync(video, bytes);
  const accounts = createStore({ root, ...safe });
  await accounts.setCredentials('youtube', { clientId: 'ID' });
  await accounts.saveAccount('youtube', { token: 'REFRESH-SECRET', channelTitle: 'My Films' });
  const you = await fakeYouTube(plan);
  t.after(async () => { await you.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const asked = [];
  const seen = [];
  const make = () => createUploads({
    root, ...safe, fetchImpl: fetch, partBytes: PART, wait: async () => {}, onChange: (upload) => seen.push(upload),
    confirm: async (facts) => { asked.push(facts); return options.answer ?? true; },
    endpoints: { token: `${you.origin}/token`, videos: `${you.origin}/videos`, thumbnails: `${you.origin}/thumb` }, isUploadAddress: (address) => address.startsWith(`${you.origin}/session/`),
  });
  return { root, video, bytes, you, asked, seen, make, accounts, input: { filePath: video, title: 'My film', description: 'A story.', tags: ['fox', 'short film'], madeForKids: false, syntheticMedia: true } };
};

test('a video goes up whole, as private, after the owner has seen account, file, title and privacy', async (t) => {
  const s = await setup(t);
  const uploads = s.make();
  const picture = path.join(s.root, 'thumb.png'); fs.writeFileSync(picture, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(100)]));
  const started = await uploads.start({ ...s.input, thumbnailPath: picture, privacyStatus: 'public', privacy: 'public' });
  const end = await started.done;
  assert.equal(end.status, 'done');
  assert.equal(end.url, 'https://youtu.be/vid_12345');
  assert.ok(s.you.state.received.equals(s.bytes), 'YouTube has exactly the bytes of the file');
  assert.deepEqual(s.you.state.resource, { snippet: { title: 'My film', description: 'A story.', tags: ['fox', 'short film'] }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true } });
  assert.deepEqual({ url: s.you.state.thumbnail.url, type: s.you.state.thumbnail.type }, { url: '/thumb?videoId=vid_12345', type: 'image/png' });
  assert.equal(s.asked.length, 1);
  const text = confirmText(s.asked[0]).detail;
  for (const part of ['My Films', 'film.mp4', 'My film', 'Private']) assert.ok(text.includes(part), part);
  const progress = s.seen.map((entry) => entry.sent);
  assert.deepEqual([...new Set(progress)], [0, PART, PART * 2, PART * 3, s.bytes.length]);
});

test('without a yes nothing is sent, not even the sign-in', async (t) => {
  const s = await setup(t, {}, { answer: false });
  assert.deepEqual(await s.make().start(s.input), { ok: false, canceled: true });
  assert.deepEqual(s.you.state.log, []);
  assert.deepEqual(await s.make().list(), []);
});

test('every new upload asks again, and says when the same file went up before', async (t) => {
  const s = await setup(t);
  const uploads = s.make();
  await (await uploads.start(s.input)).done;
  await (await uploads.start(s.input)).done;
  assert.deepEqual(s.asked.map((facts) => facts.uploadedBefore), [false, true]);
});

test('stop, close the app, resume: only the missing bytes are sent and there is one video', async (t) => {
  let uploads;
  let id;
  const s = await setup(t, { onPut: async (n) => { if (n === 2) await uploads.stop(id); return ''; } });
  uploads = s.make();
  const started = await uploads.start(s.input); id = started.upload.id;
  assert.equal((await started.done).status, 'stopped');
  s.you.state.onPut = null;
  const again = s.make(); // a new start of the app
  assert.equal((await again.list())[0].status, 'stopped');
  const resumed = await again.resume(id);
  assert.equal((await resumed.done).status, 'done');
  assert.ok(s.you.state.received.equals(s.bytes));
  assert.equal(s.you.state.sessions, 1);
  assert.equal(s.asked.length, 1, 'the same confirmed upload is not asked twice');
  await assert.rejects(again.resume(id), /up already/);
});

test('a lost connection and a busy server are tried again from where YouTube is', async (t) => {
  const s = await setup(t, { onPut: async (n) => (n === 1 ? 'half' : n === 3 ? 'busy' : '') });
  const end = await (await s.make().start(s.input)).done;
  assert.equal(end.status, 'done');
  assert.ok(s.you.state.received.equals(s.bytes));
  assert.equal(s.you.state.sessions, 1);
});

test('when the last answer is lost the finished video is found, not sent twice', async (t) => {
  const s = await setup(t, { onPut: async (n) => (n === 4 ? 'lost-answer' : '') });
  const end = await (await s.make().start(s.input)).done;
  assert.equal(end.videoId, 'vid_12345');
  assert.equal(s.you.state.sessions, 1);
});

test('a server that never recovers ends with a plain reason and can be resumed', async (t) => {
  const s = await setup(t, { onPut: async () => 'busy' });
  const uploads = s.make();
  const end = await (await uploads.start(s.input)).done;
  assert.equal(end.status, 'failed'); assert.equal(end.errorCode, 'offline'); assert.match(end.error, /Resume/);
  s.you.state.onPut = null;
  assert.equal((await (await uploads.resume(end.id)).done).status, 'done');
});

test('an expired upload address begins again from the start', async (t) => {
  const s = await setup(t, { onPut: async (n, state) => { if (n === 2) state.expired = true; return n === 2 ? 'busy' : ''; } });
  const uploads = s.make();
  const end = await (await uploads.start(s.input)).done;
  assert.equal(end.status, 'failed');
  s.you.state.onPut = null;
  assert.equal((await (await uploads.resume(end.id)).done).status, 'done');
  assert.equal(s.you.state.sessions, 2);
  assert.ok(s.you.state.received.equals(s.bytes));
});

test('a sign-in without the upload permission says so and sends nothing', async (t) => {
  const s = await setup(t, { scope: 'https://www.googleapis.com/auth/youtube.readonly' });
  const uploads = s.make();
  const end = await (await uploads.start(s.input)).done;
  assert.equal(end.errorCode, 'needs-permission');
  assert.equal(s.you.state.sessions, 0);
  s.you.state.scope = UPLOAD_SCOPE;
  await s.accounts.saveAccount('youtube', { token: 'REFRESH-NEW', channelTitle: 'My Films' }); // signed in again, same channel
  assert.equal((await (await uploads.resume(end.id)).done).status, 'done');
});

test('a sign-in that ended, and a refusal by YouTube, are said plainly', async (t) => {
  const s = await setup(t, { refuseToken: true });
  assert.equal((await (await s.make().start(s.input)).done).errorCode, 'needs-sign-in');
  s.you.state.refuseToken = false; s.you.state.refuse = 'quotaExceeded';
  assert.match((await (await s.make().start(s.input)).done).error, /daily limit/);
});

test('an upload confirmed for one channel is never carried on with another', async (t) => {
  const s = await setup(t, { onPut: async () => 'busy' });
  const uploads = s.make();
  const end = await (await uploads.start(s.input)).done;
  await new Promise((resolve) => { setTimeout(resolve, 5); });
  await s.accounts.saveAccount('youtube', { token: 'OTHER', channelTitle: 'Other channel' });
  s.you.state.onPut = null;
  assert.match((await (await uploads.resume(end.id)).done).error, /confirmed for My Films/);
});

test('a file that changed is not carried on', async (t) => {
  const s = await setup(t, { onPut: async () => 'busy' });
  const uploads = s.make();
  const end = await (await uploads.start(s.input)).done;
  fs.appendFileSync(s.video, 'more');
  assert.match((await (await uploads.resume(end.id)).done).error, /has changed/);
});

test('a refused thumbnail does not lose the video, and a video that is not private is reported', async (t) => {
  const s = await setup(t, { refuseThumb: true, answersPrivacy: 'unlisted' });
  const picture = path.join(s.root, 'thumb.jpg'); fs.writeFileSync(picture, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  const end = await (await s.make().start({ ...s.input, thumbnailPath: picture })).done;
  assert.equal(end.status, 'done');
  assert.match(end.note, /thumbnail was not set/); assert.match(end.note, /not private/);
});

test('no token, secret or upload address reaches the page, the saved list or an error', async (t) => {
  const s = await setup(t, { onPut: async (n) => (n === 2 ? 'busy' : '') });
  const uploads = s.make();
  await (await uploads.start(s.input)).done;
  const shown = JSON.stringify([s.seen, await uploads.list()]) + fs.readFileSync(path.join(s.root, 'youtube-uploads.json'), 'utf8');
  for (const secret of ['ACCESS-', 'REFRESH-SECRET', 'SECRET-ADDRESS']) assert.equal(shown.includes(secret), false, secret);
});

test('the details are checked: both choices must be made, and the limits hold', () => {
  const ok = { title: 'T', description: '', tags: [], madeForKids: true, syntheticMedia: false };
  assert.equal(videoResource(ok).status.privacyStatus, 'private');
  assert.throws(() => videoResource({ ...ok, madeForKids: undefined }), /made for kids/);
  assert.throws(() => videoResource({ ...ok, syntheticMedia: undefined }), /AI-made/);
  assert.throws(() => videoResource({ ...ok, title: ' ' }), /title/);
  assert.throws(() => videoResource({ ...ok, title: 'x'.repeat(101) }), /100/);
  assert.throws(() => videoResource({ ...ok, description: 'a < b' }), /signs/);
  assert.throws(() => videoResource({ ...ok, tags: ['x'.repeat(499), 'y z'] }), /500/);
});

test('only a real video file and a Google address are accepted', async (t) => {
  assert.equal(looksLikeVideo(Buffer.from('<html><body>hello')), false);
  assert.equal(looksLikeVideo(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(isGoogleUploadAddress('https://www.googleapis.com/upload/x'), true);
  for (const bad of ['http://www.googleapis.com/x', 'https://googleapis.com.evil.test/x', 'https://evil.test/', 'nonsense']) assert.equal(isGoogleUploadAddress(bad), false, bad);
  const s = await setup(t);
  const fake = path.join(s.root, 'page.mp4'); fs.writeFileSync(fake, '<html>this is not a film</html>');
  await assert.rejects(s.make().start({ ...s.input, filePath: fake }), /does not look like a video/);
  await assert.rejects(s.make().start({ ...s.input, filePath: path.join(s.root, 'none.mp4') }), /could not be found/);
  assert.equal(s.asked.length, 0);
});

test('the app asks in a native dialog whose first and Escape button is Cancel', async (t) => {
  const s = await setup(t);
  const root = path.join(s.root, 'publish-accounts'); fs.mkdirSync(root);
  const accounts = createStore({ root, ...safe }); await accounts.setCredentials('youtube', { clientId: 'ID' }); await accounts.saveAccount('youtube', { token: 'R', channelTitle: 'My Films' });
  const handlers = {};
  const shown = [];
  register({
    ipcMain: { handle: (name, work) => { handlers[name] = work; } }, app: { getPath: () => s.root }, BrowserWindow: { fromWebContents: () => null },
    dialog: { showMessageBox: async (...args) => { shown.push(args.at(-1)); return { response: 0 }; } },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: safe.encrypt, decryptString: safe.decrypt }, fetchImpl: () => { throw new Error('nothing may be sent'); },
  });
  const answer = await handlers['youtube:start']({ sender: null }, s.input);
  assert.deepEqual(answer, { ok: false, canceled: true });
  assert.equal(shown[0].defaultId, 0); assert.equal(shown[0].cancelId, 0); assert.equal(shown[0].buttons[0], 'Cancel');
  assert.match(shown[0].detail, /Account: My Films/);
});
