const test = require('node:test');
const assert = require('node:assert/strict');
const { downloadWebPicture } = require('./web-picture');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const answer = (body, init) => async () => new Response(body, init);

test('a picture from any public https site is downloaded', async () => {
  const result = await downloadWebPicture('https://i.pinimg.com/a.png', { fetchImpl: answer(PNG) });
  assert.equal(result.mime, 'image/png');
  assert.deepEqual(result.bytes, PNG);
});

test('only https addresses on the public internet are reached', async () => {
  const never = async () => assert.fail('no request should be made');
  for (const url of ['http://example.com/a.png', 'file:///C:/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://192.168.1.1/a.png', 'https://user:pw@example.com/a.png', 'https://example.com:8443/a.png']) {
    await assert.rejects(() => downloadWebPicture(url, { fetchImpl: never }), url);
  }
});

test('a redirect is checked like the first address', async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return new Response(null, { status: 302, headers: { location: 'https://10.0.0.5/secret' } });
  };
  await assert.rejects(() => downloadWebPicture('https://example.com/a.png', { fetchImpl }), /public internet/);
  assert.equal(seen.length, 1);
});

test('anything that is not a picture, or too large, is refused', async () => {
  await assert.rejects(() => downloadWebPicture('https://example.com/a.png', { fetchImpl: answer('<svg/>', { headers: { 'content-type': 'image/png' } }) }), /did not give a picture/);
  await assert.rejects(() => downloadWebPicture('https://example.com/a.png', { fetchImpl: answer(PNG), maxBytes: 4 }), /larger/);
  await assert.rejects(() => downloadWebPicture('https://example.com/a.png', { fetchImpl: answer('', { status: 404 }) }), /404/);
});
