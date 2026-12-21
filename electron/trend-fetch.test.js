const test = require('node:test');
const assert = require('node:assert/strict');
const { run, check, ALLOWED_HOSTS } = require('./trend-fetch');

const response = (status, body) => ({ status, ok: status >= 200 && status < 300, arrayBuffer: async () => Buffer.from(body) });

test('only https addresses of the known search services are allowed', () => {
  assert.ok(check({ url: 'https://api.gdeltproject.org/api/v2/doc/doc?query=x' }));
  for (const host of ALLOWED_HOSTS) assert.ok(check({ url: `https://${host}/x` }), host);
  assert.throws(() => check({ url: 'http://api.gdeltproject.org/x' }), /https/);
  assert.throws(() => check({ url: 'https://example.com/x' }), /not one of the trend sources/);
  assert.throws(() => check({ url: 'file:///C:/secret.txt' }), /https/);
  assert.throws(() => check({ url: 'nonsense' }), /not a web address/);
  assert.throws(() => check({ url: 'https://serpapi.com/x', method: 'DELETE' }), /GET and POST/);
  assert.throws(() => check(null), /No address/);
  // a look-alike host is not the service
  assert.throws(() => check({ url: 'https://serpapi.com.evil.test/x' }), /not one of the trend sources/);
});

test('a request is made with the headers and body, and the text comes back', async () => {
  let seen;
  const result = await run({ url: 'https://api.tavily.com/search', method: 'POST', headers: { Authorization: 'Bearer k', Host: 'evil', Cookie: 'x' }, body: '{"query":"q"}' }, async (url, options) => { seen = { url, options }; return response(200, '{"results":[]}'); });
  assert.deepEqual(result, { ok: true, status: 200, text: '{"results":[]}' });
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.body, '{"query":"q"}');
  assert.equal(seen.options.headers.Authorization, 'Bearer k');
  assert.equal(seen.options.headers.Host, undefined);
  assert.equal(seen.options.headers.Cookie, undefined);
  assert.equal(seen.options.redirect, 'manual');
});

test('a GET carries no body; a refusal or a failure comes back as an error, never a throw', async () => {
  let body = 'unset';
  await run({ url: 'https://serpapi.com/search.json', body: 'ignored' }, async (_url, options) => { body = options.body; return response(200, '{}'); });
  assert.equal(body, undefined);
  assert.equal((await run({ url: 'https://example.com/x' }, async () => response(200, ''))).ok, false);
  const redirect = await run({ url: 'https://serpapi.com/x' }, async () => response(302, ''));
  assert.equal(redirect.ok, false);
  assert.match(redirect.error, /redirect/);
  const failed = await run({ url: 'https://serpapi.com/x' }, async () => { throw new Error('offline'); });
  assert.deepEqual([failed.ok, failed.error], [false, 'offline']);
  const bad = await run({ url: 'https://serpapi.com/x' }, async () => response(401, '{"error":"bad key"}'));
  assert.deepEqual([bad.ok, bad.status, bad.text], [false, 401, '{"error":"bad key"}']);
});

test('an answer over the size limit is refused', async () => {
  const big = 'x'.repeat(2 * 1024 * 1024 + 1);
  const result = await run({ url: 'https://serpapi.com/x' }, async () => response(200, big));
  assert.equal(result.ok, false);
  assert.match(result.error, /too large/);
});
