import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateWithCustomVideoAdapter, getCustomVideoAdapterConfig, getCustomVideoDurationConfig, pingCustomVideoAdapter, setCustomVideoAdapterConfig, validateCustomVideoAdapterConfig, type CustomVideoAdapterConfig } from './customVideoAdapter.ts';

const config: CustomVideoAdapterConfig = {
  baseUrl: 'http://127.0.0.1:8899',
  submitPath: '/generate',
  requestBody: '{"prompt":"{{prompt}}","seconds":"{{durationSeconds}}","image":"{{imageBase64}}"}',
  statusPath: '/jobs/{{jobId}}',
  jobIdField: 'data.id',
  statusField: 'data.status',
  videoUrlField: 'data.output.url',
  errorField: 'data.error',
  authHeader: 'Authorization',
  authValue: 'Bearer test-only',
};

test('custom JSON API submits, polls and downloads with authentication and typed placeholders', async () => {
  const calls: Array<{ url: string; init: any }> = [];
  const responses = [
    { ok: true, status: 202, text: JSON.stringify({ data: { id: 'job-1', status: 'queued' } }) },
    { ok: true, status: 200, text: JSON.stringify({ data: { status: 'completed', output: { url: '/files/job-1.mp4' } } }) },
    { ok: true, status: 200, text: '', base64: 'AAAA', contentType: 'video/mp4' },
  ];
  const item = await generateWithCustomVideoAdapter(config, { prompt: 'A "bright" scene', durationSeconds: 8 }, {
    sleep: async () => {},
    http: async (url, init) => { calls.push({ url, init }); return responses.shift()!; },
  });
  assert.deepEqual(calls.map((call) => call.url), ['http://127.0.0.1:8899/generate', 'http://127.0.0.1:8899/jobs/job-1', 'http://127.0.0.1:8899/files/job-1.mp4']);
  assert.deepEqual(calls[0].init.body, { prompt: 'A "bright" scene', seconds: 8, image: '' });
  assert.ok(calls.every((call) => call.init.headers?.Authorization === 'Bearer test-only'));
  assert.match(item.url, /^blob:/);
  assert.equal((await fetch(item.url)).headers.get('content-type'), 'video/mp4');
  URL.revokeObjectURL(item.url);
  assert.equal(item.type, 'video');
});

test('custom API supports a synchronous base64 result', async () => {
  const item = await generateWithCustomVideoAdapter({ ...config, statusPath: undefined, videoBase64Field: 'video' }, { prompt: 'A tree' }, {
    http: async () => ({ ok: true, status: 200, text: JSON.stringify({ video: 'AQID' }) }),
  });
  assert.deepEqual(new Uint8Array(await (await fetch(item.url)).arrayBuffer()), new Uint8Array([1, 2, 3]));
  URL.revokeObjectURL(item.url);
});

test('custom API preserves a WebM data URL media type', async () => {
  const item = await generateWithCustomVideoAdapter({ ...config, videoBase64Field: 'video' }, { prompt: 'A tree' }, {
    http: async () => ({ ok: true, status: 200, text: JSON.stringify({ video: 'data:video/webm;base64,AQID' }) }),
  });
  assert.match(item.name, /\.webm$/);
  assert.equal((await fetch(item.url)).headers.get('content-type'), 'video/webm');
  URL.revokeObjectURL(item.url);
});

test('custom API maps an array of output videos', async () => {
  const item = await generateWithCustomVideoAdapter({ ...config, videoUrlField: 'data.outputs[0].url' }, { prompt: 'A tree' }, {
    http: async (url) => url.endsWith('/generate')
      ? { ok: true, status: 200, text: JSON.stringify({ data: { outputs: [{ url: '/clip.mp4' }] } }) }
      : { ok: true, status: 200, text: '', base64: 'AQID', contentType: 'video/mp4' },
  });
  assert.deepEqual(new Uint8Array(await (await fetch(item.url)).arrayBuffer()), new Uint8Array([1, 2, 3]));
  URL.revokeObjectURL(item.url);
});

test('completed jobs can download from a configured path without an output URL', async () => {
  const urls: string[] = [];
  const replies = [
    { ok: true, status: 202, text: JSON.stringify({ data: { id: 'job/1', status: 'queued' } }) },
    { ok: true, status: 200, text: JSON.stringify({ data: { status: 'completed' } }) },
    { ok: true, status: 200, text: '', base64: 'AQID', contentType: 'video/mp4' },
  ];
  const item = await generateWithCustomVideoAdapter({ ...config, downloadPath: '/jobs/{{jobId}}/download' }, { prompt: 'A tree' }, {
    sleep: async () => {},
    http: async (url) => { urls.push(url); return replies.shift()!; },
  });
  assert.deepEqual(urls, [
    'http://127.0.0.1:8899/generate',
    'http://127.0.0.1:8899/jobs/job%2F1',
    'http://127.0.0.1:8899/jobs/job%2F1/download',
  ]);
  URL.revokeObjectURL(item.url);
});

test('custom API rejects external download URLs and reports job failures', async () => {
  await assert.rejects(generateWithCustomVideoAdapter(config, { prompt: 'A tree' }, {
    http: async () => ({ ok: true, status: 200, text: JSON.stringify({ data: { output: { url: 'https://example.com/video.mp4' } } }) }),
  }), /configured local server/);
  await assert.rejects(generateWithCustomVideoAdapter(config, { prompt: 'A tree' }, {
    sleep: async () => {},
    http: async (_url, init) => init?.method === 'POST'
      ? { ok: true, status: 202, text: JSON.stringify({ data: { id: 'job-1', status: 'queued' } }) }
      : { ok: true, status: 200, text: JSON.stringify({ data: { status: 'failed', error: 'Out of memory' } }) },
  }), /Out of memory/);
});

test('custom API rejects malformed configuration before sending a request', async () => {
  let called = false;
  await assert.rejects(generateWithCustomVideoAdapter({ ...config, baseUrl: 'http://example.com' }, { prompt: 'A tree' }, {
    http: async () => { called = true; return { ok: true, status: 200, text: '{}' }; },
  }), /localhost|127.0.0.1/);
  assert.equal(called, false);
});

test('custom video settings reject invalid mappings before saving', () => {
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, baseUrl: '' }, true), /base URL/);
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, requestBody: '{' }), /valid JSON/);
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, requestBody: '{"prompt":"{{missing}}"}' }), /Unknown custom video placeholder/);
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, statusPath: 'https://example.com/jobs/{{jobId}}' }), /configured local server/);
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, authHeader: 'Bad Header' }), /Invalid authentication header/);
  assert.doesNotThrow(() => validateCustomVideoAdapterConfig(config, true));
});

test('custom video durations can match a self-hosted model instead of the built-in list', () => {
  assert.deepEqual(getCustomVideoDurationConfig({ ...config, durationOptions: [60, 7, 14, 7] }), {
    supported: true, options: [7, 14, 60], fallback: 7,
  });
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, durationOptions: [7, 0] }), /durations/);
  assert.throws(() => validateCustomVideoAdapterConfig({ ...config, durationOptions: [7, NaN] }), /durations/);
  assert.ok(getCustomVideoDurationConfig(config).options.includes(5));
});

test('custom video configuration persists without changing provider choices', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) },
  } });
  try {
    setCustomVideoAdapterConfig(config);
    assert.deepEqual(getCustomVideoAdapterConfig(), config);
    assert.equal(storage.has('ai_provider_defaults_v1'), false);
    assert.throws(() => setCustomVideoAdapterConfig({ ...config, baseUrl: 'https://example.com' }), /localhost|127.0.0.1/);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('custom video adapter completes against a real loopback HTTP server', async () => {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    if (request.headers.authorization !== 'Bearer test-only') {
      response.writeHead(401).end('Unauthorized');
    } else if (request.url === '/generate') {
      response.writeHead(202, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: { id: 'j1', status: 'queued' } }));
    } else if (request.url === '/jobs/j1') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: { status: 'completed', output: { url: '/files/j1.mp4' } } }));
    } else if (request.url === '/files/j1.mp4') {
      response.writeHead(200, { 'Content-Type': 'video/mp4' }).end(Buffer.from([0, 1, 2, 3]));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Server port unavailable.');
    const item = await generateWithCustomVideoAdapter({ ...config, baseUrl: `http://127.0.0.1:${address.port}`, pollIntervalMs: 0 }, { prompt: 'A tree' });
    assert.deepEqual(requests, ['POST /generate', 'GET /jobs/j1', 'GET /files/j1.mp4']);
    assert.deepEqual(new Uint8Array(await (await fetch(item.url)).arrayBuffer()), new Uint8Array([0, 1, 2, 3]));
    URL.revokeObjectURL(item.url);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('custom video generation uses the desktop local bridge for every request', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const requests: Array<{ url: string; method?: string; headers?: Record<string, string>; body?: unknown }> = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { localAi: {
    request: async (payload: { url: string; method?: string; headers?: Record<string, string>; body?: unknown }) => {
      requests.push(payload);
      if (payload.url.endsWith('/generate')) return { ok: true, status: 202, body: JSON.stringify({ data: { id: 'bridge-job', status: 'queued' } }) };
      if (payload.url.endsWith('/jobs/bridge-job')) return { ok: true, status: 200, body: JSON.stringify({ data: { status: 'completed', output: { url: '/files/bridge.mp4' } } }) };
      return { ok: true, status: 200, base64: 'AQID', contentType: 'video/mp4' };
    },
  } } } });
  try {
    const item = await generateWithCustomVideoAdapter({ ...config, pollIntervalMs: 0 }, { prompt: 'Bridge test' });
    assert.deepEqual(requests.map((request) => request.url), [
      'http://127.0.0.1:8899/generate',
      'http://127.0.0.1:8899/jobs/bridge-job',
      'http://127.0.0.1:8899/files/bridge.mp4',
    ]);
    assert.equal(requests[0].method, 'POST');
    assert.equal(requests[0].headers?.Authorization, 'Bearer test-only');
    assert.ok(requests.every((request) => request.headers?.Authorization === 'Bearer test-only'));
    assert.deepEqual(new Uint8Array(await (await fetch(item.url)).arrayBuffer()), new Uint8Array([1, 2, 3]));
    URL.revokeObjectURL(item.url);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('pingCustomVideoAdapter treats any HTTP response as reachable, even an error status', async () => {
  const server = createServer((_req, res) => { res.writeHead(404); res.end('not found'); });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  try {
    const result = await pingCustomVideoAdapter({ ...config, baseUrl: `http://127.0.0.1:${port}` });
    assert.equal(result.ok, true);
    assert.match(result.message, /404/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('pingCustomVideoAdapter reports an unreachable server distinctly from a missing base URL', async () => {
  const unconfigured = await pingCustomVideoAdapter({ ...config, baseUrl: '' });
  assert.equal(unconfigured.ok, false);
  assert.match(unconfigured.message, /no base url/i);

  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const deadPort = (probe.address() as { port: number }).port;
  await new Promise((resolve) => probe.close(resolve));

  const unreachable = await pingCustomVideoAdapter({ ...config, baseUrl: `http://127.0.0.1:${deadPort}` });
  assert.equal(unreachable.ok, false);
  assert.match(unreachable.message, /could not reach|refused|fetch/i);
});

test('the auth value is kept in its own slot and not inside the settings JSON; an older inline value is moved once (L-10)', async () => {
  const { getCustomVideoAdapterConfig, setCustomVideoAdapterConfig, CUSTOM_VIDEO_AUTH_STORAGE_KEY } = await import('./customVideoAdapter.ts');
  const memory = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); }, removeItem: (k: string) => { memory.delete(k); } } } });
  try {
    setCustomVideoAdapterConfig({ baseUrl: 'http://127.0.0.1:8000', submitPath: '/submit', requestBody: '{"prompt":"{{prompt}}"}', authHeader: 'X-Api-Key', authValue: 'sk-secret-123' } as never);
    assert.doesNotMatch(memory.get('custom_video_adapter_v1') || '', /sk-secret-123/);
    assert.equal(memory.get(CUSTOM_VIDEO_AUTH_STORAGE_KEY), 'sk-secret-123');
    assert.equal(getCustomVideoAdapterConfig().authValue, 'sk-secret-123');
    // an older version stored it inline
    memory.clear();
    memory.set('custom_video_adapter_v1', JSON.stringify({ baseUrl: 'http://127.0.0.1:8000', submitPath: '/submit', requestBody: '{}', authHeader: 'X-Api-Key', authValue: 'old-inline' }));
    assert.equal(getCustomVideoAdapterConfig().authValue, 'old-inline');
    assert.doesNotMatch(memory.get('custom_video_adapter_v1') || '', /old-inline/);
    assert.equal(memory.get(CUSTOM_VIDEO_AUTH_STORAGE_KEY), 'old-inline');
    // clearing it removes the slot
    setCustomVideoAdapterConfig({ baseUrl: 'http://127.0.0.1:8000', submitPath: '/submit', requestBody: '{}' } as never);
    assert.equal(memory.has(CUSTOM_VIDEO_AUTH_STORAGE_KEY), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original); else delete (globalThis as { window?: unknown }).window;
  }
});

test('a job refused at submit says the server\'s reason', async () => {
  await assert.rejects(generateWithCustomVideoAdapter({ ...config, errorField: 'error' }, { prompt: 'A tree' }, {
    http: async () => ({ ok: true, status: 200, text: JSON.stringify({ id: 'x', status: 'failed', error: 'Out of memory' }) }),
  }), /Out of memory/);
});
