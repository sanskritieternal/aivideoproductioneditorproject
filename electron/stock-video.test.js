// The stock video download (ADD-23) with a made-up network: nothing is fetched.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStockVideo } = require('./stock-video');

const VIDEO = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(5000, 3)]);
const FILE = 'https://videos.pexels.com/video-files/12/a.mp4';
const setup = (t, answers, options = {}) => {
  const folder = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stock-video-test-')), 'stock');
  t.after(() => fs.rmSync(path.dirname(folder), { recursive: true, force: true }));
  const asked = [];
  const fetchImpl = async (url, init) => { asked.push(url); const answer = answers[url]; if (!answer) throw new TypeError('fetch failed'); return answer(init); };
  const files = () => (fs.existsSync(folder) ? fs.readdirSync(folder) : []);
  return { folder, asked, files, service: createStockVideo({ folder, fetchImpl, ...options }) };
};

test('a video is saved once and used again', async (t) => {
  const s = setup(t, { [FILE]: () => new Response(VIDEO, { headers: { 'content-length': String(VIDEO.length) } }) });
  const first = await s.service.download({ provider: 'pexels', id: '12', url: FILE });
  assert.ok(fs.readFileSync(first.path).equals(VIDEO));
  assert.deepEqual(await s.service.download({ provider: 'pexels', id: '12', url: FILE }), first);
  assert.equal(s.asked.length, 1);
});

test('only the own file host of the service is asked, also after a redirect', async (t) => {
  const s = setup(t, { [FILE]: () => new Response(null, { status: 302, headers: { location: 'https://evil.test/a.mp4' } }) });
  for (const url of ['https://evil.test/a.mp4', 'http://videos.pexels.com/a.mp4', 'https://videos.pexels.com:8443/a.mp4', 'https://videos.pexels.com.evil.test/a.mp4', 'https://cdn.pixabay.com/a.mp4', 'file:///C:/a.mp4', 'https://127.0.0.1/a.mp4']) {
    await assert.rejects(s.service.download({ provider: 'pexels', id: '12', url }), /own server/, url);
  }
  assert.equal(s.asked.length, 0);
  await assert.rejects(s.service.download({ provider: 'pexels', id: '12', url: FILE }), /own server/);
  assert.deepEqual(s.asked, [FILE]);
  await assert.rejects(s.service.download({ provider: 'other', id: '12', url: FILE }), /own server/);
  await assert.rejects(s.service.download({ provider: 'pexels', id: '../x', url: FILE }), /number/);
});

test('a page, a picture or an empty answer is not kept', async (t) => {
  for (const body of ['<html>please sign in to continue</html>', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(50)]), '']) {
    const s = setup(t, { [FILE]: () => new Response(body, { headers: { 'content-type': 'video/mp4' } }) });
    await assert.rejects(s.service.download({ provider: 'pexels', id: '12', url: FILE }), /not a video/);
    assert.deepEqual(s.files(), []);
  }
});

test('the size limit holds with and without a stated size, and nothing half stays behind', async (t) => {
  for (const headers of [{ 'content-length': '5012' }, {}]) {
    const s = setup(t, { [FILE]: () => new Response(VIDEO, { headers }) }, { maxBytes: 1000 });
    await assert.rejects(s.service.download({ provider: 'pexels', id: '12', url: FILE }), /bigger than/);
    assert.deepEqual(s.files(), []);
  }
  const cut = setup(t, { [FILE]: () => new Response(VIDEO, { headers: { 'content-length': '9000' } }) });
  await assert.rejects(cut.service.download({ provider: 'pexels', id: '12', url: FILE }), /connection was lost/);
  assert.deepEqual(cut.files(), []);
});

test('it can be stopped, and an unreachable service is said plainly', async (t) => {
  const s = setup(t, { [FILE]: ({ signal }) => new Response(new ReadableStream({ start(controller) { controller.enqueue(VIDEO); signal.addEventListener('abort', () => controller.error(signal.reason)); } })) });
  const work = s.service.download({ provider: 'pexels', id: '12', url: FILE });
  setTimeout(() => s.service.cancel({ id: '12' }), 60);
  await assert.rejects(work, (error) => error.canceled === true);
  assert.deepEqual(s.files(), []);
  await assert.rejects(s.service.download({ provider: 'pexels', id: '13', url: 'https://videos.pexels.com/none.mp4' }), /could not be reached/);
});
