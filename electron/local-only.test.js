// Audit WP-41: with Local only on, nothing leaves this computer.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const localOnly = require('./local-only');

test('only this computer counts as local', () => {
  for (const url of ['http://localhost:11434/v1', 'http://127.0.0.1:8188', 'http://[::1]:5/x', 'file:///c/a.png', 'data:text/plain,a', 'blob:http://x/y']) assert.ok(localOnly.isLocalUrl(url), url);
  for (const url of ['https://api.fal.ai/x', 'http://192.168.1.4:8000', 'wss://example.com/socket', 'http://127.0.0.1.evil.example/']) assert.ok(!localOnly.isLocalUrl(url), url);
});

test('the host is read from every form of connect', () => {
  assert.equal(localOnly.connectHost([{ host: 'example.com', port: 443 }]), 'example.com');
  assert.equal(localOnly.connectHost([443, 'example.com']), 'example.com');
  assert.equal(localOnly.connectHost([[{ port: 80 }, null]]), 'localhost');
  assert.equal(localOnly.connectHost([{ path: '\\\\.\\pipe\\x' }]), null);
});

test('on: a connection to another computer fails with the reason; this computer still answers', async () => {
  localOnly.guardSockets();
  localOnly.setEnabled(true);
  const server = http.createServer((_req, res) => res.end('ok'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await assert.rejects(fetch('http://example.invalid/'), (error) => /Local only is on/.test(`${error.message} ${error.cause?.message}`));
    await new Promise((resolve) => {
      http.get('http://93.184.216.34/', () => assert.fail('it went out')).on('error', (error) => { assert.match(error.message, /Local only is on/); resolve(); });
    });
    assert.equal(await (await fetch(`http://127.0.0.1:${server.address().port}/`)).text(), 'ok');
  } finally {
    server.close();
    localOnly.setEnabled(false);
  }
});
