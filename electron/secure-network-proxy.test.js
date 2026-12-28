const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { handleRemoteRequest, validateTarget, isAllowedHost, isPublicAddress, createPublicLookup, setApprovedHosts, addApprovedHost, listApprovedHosts, normalizeApprovedHost } = require('./secure-network-proxy');

test('request bridge permits only known HTTPS hosts resolving to public addresses', async () => {
  const publicLookup = async () => [{ address: '8.8.8.8' }];
  assert.equal(isAllowedHost('api.replicate.com'), true);
  assert.equal(isAllowedHost('api.replicate.com.evil.test'), false);
  assert.equal(isPublicAddress('127.0.0.1'), false);
  assert.equal(isPublicAddress('192.168.1.2'), false);
  assert.equal(isPublicAddress('192.0.2.1'), false);
  assert.equal(isPublicAddress('198.18.0.1'), false);
  assert.equal(isPublicAddress('::ffff:10.0.0.1'), false);
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
  assert.equal((await validateTarget('https://api.replicate.com/v1/predictions', publicLookup)).hostname, 'api.replicate.com');
  await assert.rejects(validateTarget('http://api.replicate.com/', publicLookup));
  await assert.rejects(validateTarget('https://api.replicate.com.evil.test/', publicLookup));
  await assert.rejects(validateTarget('https://api.replicate.com/', async () => [{ address: '127.0.0.1' }]));
});

test('TLS connection lookup rejects a private address even after target validation', async () => {
  const connectionLookup = createPublicLookup(async () => [{ address: '127.0.0.1', family: 4 }]);
  await assert.rejects(new Promise((resolve, reject) => {
    connectionLookup('api.replicate.com', {}, (error, address) => error ? reject(error) : resolve(address));
  }), /public addresses/);
});

test('request bridge requires its token, preserves uploads and streams the response', async () => {
  const seen = [];
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async (url, options) => {
      const chunks = [];
      if (options.body) for await (const chunk of options.body) chunks.push(chunk);
      seen.push({ url, method: options.method, body: Buffer.concat(chunks).toString(), authorization: options.headers.get('authorization') });
      return new Response('first\nsecond\n', { status: 201, headers: { 'Content-Type': 'application/x-ndjson' } });
    }, async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const endpoint = `http://127.0.0.1:${server.address().port}/fetch`;
    const denied = await fetch(endpoint, { headers: { 'X-Studio-Target': 'https://api.replicate.com/v1/predictions' } });
    assert.equal(denied.status, 403);
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/v1/predictions', Authorization: 'Bearer test' },
      body: 'hello',
    });
    assert.equal(result.status, 201);
    assert.equal(result.headers.get('content-type'), 'application/x-ndjson');
    assert.equal(await result.text(), 'first\nsecond\n');
    assert.deepEqual(seen, [{ url: 'https://api.replicate.com/v1/predictions', method: 'POST', body: 'hello', authorization: 'Bearer test' }]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('request bridge never forwards an upstream cache policy for the shared fetch URL', async () => {
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async () => new Response('ok', {
      headers: { 'Cache-Control': 'public, max-age=3600', Expires: 'Wed, 01 Jan 2031 00:00:00 GMT' },
    }), async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/' },
    });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(result.headers.get('expires'), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('request bridge preserves signed upload URL, length, and binary response bytes', async () => {
  const signedUrl = 'https://storage.googleapis.com/qa-object?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Signature=abc%2F123';
  const upload = Buffer.from([0, 1, 2, 127, 128, 255]);
  const download = Uint8Array.from([255, 128, 127, 2, 1, 0]);
  let seen;
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async (url, options) => {
      const chunks = [];
      for await (const chunk of options.body) chunks.push(chunk);
      seen = {
        url,
        method: options.method,
        length: options.headers.get('content-length'),
        body: Buffer.concat(chunks),
      };
      return new Response(download, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
    }, async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
      method: 'PUT', body: upload,
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': signedUrl },
    });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('content-type'), 'application/octet-stream');
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), Buffer.from(download));
    assert.equal(seen.url, signedUrl);
    assert.equal(seen.method, 'PUT');
    assert.equal(seen.length, String(upload.length));
    assert.deepEqual(seen.body, upload);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('request bridge rejects a redirect to an unapproved destination', async () => {
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async () => new Response(null, {
      status: 302, headers: { Location: 'http://127.0.0.1/private' },
    }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/v1/predictions' },
    });
    assert.equal(response.status, 502);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('request bridge drops provider credentials on a cross-origin redirect', async () => {
  const seen = [];
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async (url, options) => {
      seen.push({ url, authorization: options.headers.get('authorization') });
      return seen.length === 1
        ? new Response(null, { status: 302, headers: { Location: 'https://files.replicate.delivery/result.png' } })
        : new Response('image');
    }, async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/v1/file', Authorization: 'Bearer test' },
    });
    assert.equal(await result.text(), 'image');
    assert.deepEqual(seen, [
      { url: 'https://api.replicate.com/v1/file', authorization: 'Bearer test' },
      { url: 'https://files.replicate.delivery/result.png', authorization: null },
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('request bridge rejects cross-origin redirects that repeat an upload body', async () => {
  let calls = 0;
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async () => {
      calls += 1;
      return new Response(null, { status: 307, headers: { Location: 'https://files.replicate.delivery/upload' } });
    }, async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
      method: 'POST', body: 'signed body',
      headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/v1/file' },
    });
    assert.equal(result.status, 502);
    assert.equal(calls, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// APP-207: the upload is written to a temp file and read back through a stream that is opened a moment later. When the upstream
// never reads that stream (a refused redirect, a failed request), the clean-up used to delete the file while the stream was still
// opening it: the open then failed with EPERM (Windows) or ENOENT after the test had ended, and the file or its folder could stay behind.
test('the upload temp file is closed and removed when the upstream never reads it, with no error afterwards (APP-207)', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'proxy-temp-test-'));
  const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
  Object.assign(process.env, { TEMP: scratch, TMP: scratch, TMPDIR: scratch });
  const uncaught = [];
  const onUncaught = (error) => uncaught.push(error);
  process.on('uncaughtException', onUncaught);
  const leftovers = () => fs.readdirSync(scratch).filter((name) => name.startsWith('studio-upload-'));
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async () => (
      new Response(null, { status: 307, headers: { Location: 'https://files.replicate.delivery/upload' } })
    ), async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    for (let round = 0; round < 30; round += 1) {
      const result = await fetch(`http://127.0.0.1:${server.address().port}/fetch`, {
        method: 'POST', body: 'signed body',
        headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': 'https://api.replicate.com/v1/file' },
      });
      assert.equal(result.status, 502);
      await result.text();
    }
    // the clean-up runs after the response has gone out: wait for it
    for (let wait = 0; wait < 60 && leftovers().length > 0; wait += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(leftovers(), [], 'no upload folder is left behind');
    assert.deepEqual(uncaught.map((error) => error.message), [], 'no stream error after the request has ended');
  } finally {
    process.removeListener('uncaughtException', onUncaught);
    await new Promise((resolve) => server.close(resolve));
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 50 });
  }
});

test('hosted model APIs of the shared model registry are allowed, look-alike hosts are not', () => {
  for (const host of ['api.openai.com', 'api.anthropic.com', 'openrouter.ai', 'api.deepseek.com', 'api.moonshot.ai', 'open.bigmodel.cn', 'dashscope-intl.aliyuncs.com', 'api.mistral.ai', 'api.deepgram.com']) {
    assert.equal(isAllowedHost(host), true, host);
  }
  assert.equal(isAllowedHost('api.openai.com.evil.test'), false);
  assert.equal(isAllowedHost('evil-api.openai.com'), false);
});

test('user-approved hosts are allowed only as exact host names, never addresses or paths', async () => {
  setApprovedHosts([]);
  try {
    assert.equal(isAllowedHost('llm.example.org'), false);
    assert.equal(addApprovedHost('LLM.Example.org'), 'llm.example.org');
    assert.equal(isAllowedHost('llm.example.org'), true);
    assert.equal(isAllowedHost('sub.llm.example.org'), false);
    assert.equal(isAllowedHost('example.org'), false);
    for (const bad of ['127.0.0.1', '10.0.0.5', 'localhost', 'https://llm.example.org', 'llm.example.org/v1', 'llm example.org', '', null, '*.example.org']) {
      assert.equal(normalizeApprovedHost(bad), '', String(bad));
      assert.equal(addApprovedHost(bad), '', String(bad));
    }
    assert.deepEqual(listApprovedHosts(), ['llm.example.org']);
    setApprovedHosts(['a.example.com', 'bad host', 'a.example.com', '192.168.1.1']);
    assert.deepEqual(listApprovedHosts(), ['a.example.com']);
    const publicLookup = async () => [{ address: '8.8.8.8' }];
    assert.equal((await validateTarget('https://a.example.com/v1/models', publicLookup)).hostname, 'a.example.com');
    await assert.rejects(validateTarget('http://a.example.com/v1/models', publicLookup));
    await assert.rejects(validateTarget('https://a.example.com/v1/models', async () => [{ address: '10.0.0.1' }]));
  } finally {
    setApprovedHosts([]);
  }
});

test('managed keys: the bridge swaps the placeholder for the key on the provider\'s own host and nowhere else, and stops when switched off', async () => {
  const { setKeySource } = require('./secure-network-proxy');
  const { PLACEHOLDER } = require('./key-injection');
  const seen = [];
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, 'secret', async (url, options) => {
      seen.push({ url, authorization: options.headers.get('authorization') });
      return new Response('ok');
    }, async (raw) => new URL(raw));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = (target, authorization) => fetch(`${origin}/fetch`, { headers: { 'X-Studio-Proxy-Token': 'secret', 'X-Studio-Target': target, Authorization: authorization } }).then((r) => r.text());
  try {
    setKeySource((name) => (name === 'replicate_api_key' ? 'r8_REAL' : name === 'gemini_api_key' ? 'AIzaREAL' : undefined));
    await call('https://api.replicate.com/v1/predictions', `Bearer ${PLACEHOLDER}`);
    await call('https://generativelanguage.googleapis.com/v1/models?key=' + PLACEHOLDER, 'none');
    await call('https://api.x.ai/v1/chat', `Bearer ${PLACEHOLDER}`);
    await call('https://evil.example.com/steal', `Bearer ${PLACEHOLDER}`);
    assert.equal(seen[0].authorization, 'Bearer r8_REAL');
    assert.equal(seen[1].url, 'https://generativelanguage.googleapis.com/v1/models?key=AIzaREAL');
    assert.equal(seen[2].authorization, `Bearer ${PLACEHOLDER}`, 'no xai key stored: the placeholder goes through unchanged');
    assert.equal(seen[3].authorization, `Bearer ${PLACEHOLDER}`, 'another host never gets a key');
    setKeySource(null);
    await call('https://api.replicate.com/v1/predictions', `Bearer ${PLACEHOLDER}`);
    assert.equal(seen[4].authorization, `Bearer ${PLACEHOLDER}`, 'switched off: nothing is swapped');
  } finally {
    setKeySource(null);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('the Set Design 3D libraries are allowed, look-alike hosts are not', () => {
  for (const host of ['api.polyhaven.com', 'dl.polyhaven.org', 'cdn.polyhaven.com', 'ambientcg.com', 'acg-download.struffelproductions.com', 'api.si.edu', '3d-api.si.edu']) {
    assert.equal(isAllowedHost(host), true, host);
  }
  for (const host of ['api.polyhaven.com.evil.test', 'evilambientcg.com', 'struffelproductions.com', 'si.edu.evil.test']) {
    assert.equal(isAllowedHost(host), false, host);
  }
});

test('the depth model host of the Compositing page is allowed, with its CDN, and nothing that only looks like it (APP-713)', () => {
  for (const host of ['huggingface.co', 'hf.co', 'us.aws.cdn.hf.co']) assert.equal(isAllowedHost(host), true, host);
  for (const host of ['huggingface.co.evil.test', 'evilhf.co', 'hf.co.evil.test']) assert.equal(isAllowedHost(host), false, host);
});
