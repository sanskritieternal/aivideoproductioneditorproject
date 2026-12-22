import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatCompletionRequest,
  cleanLocalText,
  geminiSchemaToJsonSchema,
  isLocalServable,
  localHttp,
  shouldUseLocalLlm,
} from './localLlmService.ts';

const ready = { provider: 'ollama' as const, baseUrl: 'http://127.0.0.1:11434', model: 'qwen3.5:9b', textProvider: 'local' as const };

test('Gemini schemas become JSON Schema', () => {
  const schema = geminiSchemaToJsonSchema({
    type: 'OBJECT',
    propertyOrdering: ['title', 'shots'],
    properties: {
      title: { type: 'STRING', nullable: true },
      shots: { type: 'ARRAY', items: { type: 'OBJECT', properties: { duration: { type: 'NUMBER' } }, required: ['duration'] } },
    },
    required: ['shots'],
  });
  assert.deepEqual(schema, {
    type: 'object',
    properties: {
      title: { type: ['string', 'null'] },
      shots: { type: 'array', items: { type: 'object', properties: { duration: { type: 'number' } }, required: ['duration'] } },
    },
    required: ['shots'],
  });
});

test('local HTTP forwards custom headers through the desktop bridge', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let received: unknown;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { electron: { localAi: { request: async (payload: unknown) => { received = payload; return { ok: true, status: 200, body: '{"ok":true}' }; } } } },
  });
  try {
    const result = await localHttp('http://127.0.0.1:8080/generate', { method: 'POST', headers: { Authorization: 'Bearer test-only' }, body: { prompt: 'test' } });
    assert.equal(result.ok, true);
    assert.deepEqual(received, { url: 'http://127.0.0.1:8080/generate', method: 'POST', headers: { Authorization: 'Bearer test-only' }, body: { prompt: 'test' }, timeoutMs: undefined });
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('browser local HTTP refuses redirects away from the local server', async () => {
  const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let redirectMode: RequestRedirect | undefined;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'fetch', { configurable: true, value: async (_url: string, init: RequestInit) => {
    redirectMode = init.redirect;
    return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  } });
  try {
    const result = await localHttp('http://127.0.0.1:8080/generate');
    assert.equal(result.ok, true);
    assert.equal(redirectMode, 'error');
  } finally {
    if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
    else delete (globalThis as { fetch?: unknown }).fetch;
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('a JSON request carries the system instruction, history and schema', () => {
  const body = buildChatCompletionRequest({
    contents: 'Break this script down.',
    config: {
      systemInstruction: 'You are a script supervisor.',
      responseMimeType: 'application/json',
      responseSchema: { type: 'OBJECT', properties: { scenes: { type: 'ARRAY', items: { type: 'STRING' } } } },
      temperature: 0.2,
      maxOutputTokens: 2048,
    },
  }, 'qwen3.5:9b', 'ollama');
  assert.equal(body.model, 'qwen3.5:9b');
  assert.deepEqual(body.messages, [
    { role: 'system', content: 'You are a script supervisor.' },
    { role: 'user', content: 'Break this script down.' },
  ]);
  assert.equal(body.temperature, 0.2);
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.response_format.type, 'json_schema');
  assert.deepEqual(body.response_format.json_schema.schema, { type: 'object', properties: { scenes: { type: 'array', items: { type: 'string' } } } });
});

test('JSON without a schema: json_object, except on LM Studio', () => {
  const params = { contents: 'List three shots as JSON.', config: { responseMimeType: 'application/json' } };
  assert.deepEqual(buildChatCompletionRequest(params, 'm', 'ollama').response_format, { type: 'json_object' });
  assert.equal(buildChatCompletionRequest(params, 'm', 'lmstudio').response_format, undefined);
});

test('function calls and responses map to tool calls with matching ids', () => {
  const body = buildChatCompletionRequest({
    contents: [
      { role: 'user', parts: [{ text: 'Add a shot.' }] },
      { role: 'model', parts: [{ functionCall: { name: 'add_shot', args: { scene: 2 } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'add_shot', response: { ok: true } } }] },
    ],
    config: { tools: [{ functionDeclarations: [{ name: 'add_shot', description: 'Adds a shot', parameters: { type: 'OBJECT', properties: { scene: { type: 'INTEGER' } } } }] }] },
  }, 'm', 'ollama');
  const assistant = body.messages[1];
  assert.equal(assistant.role, 'assistant');
  const callId = assistant.tool_calls[0].id;
  assert.equal(assistant.tool_calls[0].function.name, 'add_shot');
  assert.equal(assistant.tool_calls[0].function.arguments, '{"scene":2}');
  assert.deepEqual(body.messages[2], { role: 'tool', tool_call_id: callId, content: '{"ok":true}' });
  assert.deepEqual(body.tools[0].function.parameters, { type: 'object', properties: { scene: { type: 'integer' } } });
});

test('images are sent as data URLs; video and audio stay with Gemini', () => {
  const image = { inlineData: { mimeType: 'image/png', data: 'AAAA' } };
  const body = buildChatCompletionRequest({ contents: [{ role: 'user', parts: [{ text: 'Describe' }, image] }] }, 'm', 'ollama');
  assert.deepEqual(body.messages[0].content, [
    { type: 'text', text: 'Describe' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
  ]);
  assert.equal(isLocalServable({ model: 'gemini-3.8-flash', contents: [{ role: 'user', parts: [image] }] }), true);
  assert.equal(isLocalServable({ model: 'gemini-3.8-flash', contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'video/mp4', data: 'x' } }] }] }), false);
  assert.equal(isLocalServable({ model: 'gemini-3.8-flash', contents: [{ role: 'user', parts: [{ fileData: { fileUri: 'files/1', mimeType: 'video/mp4' } }] }] }), false);
  assert.equal(isLocalServable({ model: 'gemini-3-pro-image', contents: 'a cat' }), false);
  assert.equal(isLocalServable({ model: 'gemini-3.8-flash', contents: 'hi', config: { responseModalities: ['IMAGE'] } }), false);
});

test('routing: local when chosen, or when there is no Gemini key', () => {
  const text = { model: 'gemini-3.1-pro-preview', contents: 'Write a logline.' };
  assert.equal(shouldUseLocalLlm(text, true, ready), true);
  assert.equal(shouldUseLocalLlm(text, true, { ...ready, textProvider: 'gemini' }), false);
  assert.equal(shouldUseLocalLlm(text, false, { ...ready, textProvider: 'gemini' }), true);
  assert.equal(shouldUseLocalLlm(text, false, { ...ready, model: '' }), false);
});

test('local answers lose reasoning tags and JSON fences', () => {
  assert.equal(cleanLocalText('<think>plan</think>\n```json\n{"a":1}\n```', true), '{"a":1}');
  assert.equal(cleanLocalText('<think>x</think>Hello', false), 'Hello');
});

test('a hosted provider chosen on the Models page is called over HTTPS with its own key, and never falls back silently', async () => {
  const { generateContentWithLocalLlm, setLocalLlmConfig, getLocalLlmConfig } = await import('./localLlmService.ts');
  const data: Record<string, string> = {};
  (globalThis as any).window = { localStorage: { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; }, removeItem: (k: string) => { delete data[k]; } } };
  (globalThis as any).localStorage = (globalThis as any).window.localStorage;
  const realFetch = globalThis.fetch;
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push({ url, headers: init.headers });
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  try {
    const config = setLocalLlmConfig({ provider: 'openai-compatible', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', textProvider: 'local', remoteProviderId: 'deepseek' });
    assert.equal(config.remoteProviderId, 'deepseek');
    await assert.rejects(generateContentWithLocalLlm({ contents: 'hello' }, config), /Add an API key for DeepSeek/);
    assert.equal(calls.length, 0, 'no request without a key');
    data.deepseek_api_key = 'sk-test';
    const answer = await generateContentWithLocalLlm({ contents: 'hello' }, config);
    assert.equal(answer.text, 'hi');
    assert.equal(calls[0].url, 'https://api.deepseek.com/v1/chat/completions');
    assert.equal(calls[0].headers.Authorization, 'Bearer sk-test');
    // Choosing a local model afterwards leaves the hosted provider.
    const local = setLocalLlmConfig({ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'llama3' });
    assert.equal(local.remoteProviderId, undefined);
    assert.equal(getLocalLlmConfig().remoteProviderId, undefined);
  } finally {
    globalThis.fetch = realFetch;
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
  }
});

test('a failed chat request keeps the reason a gateway hides in error.metadata.raw, and says which provider failed', async () => {
  const { describeServerError, generateContentWithLocalLlm } = await import('./localLlmService.ts');
  const limited = { error: { message: 'Provider returned error', code: 429, metadata: { raw: 'google/gemma:free is temporarily rate-limited upstream. Please retry shortly.', provider_name: 'Google AI Studio' } } };
  assert.equal(describeServerError(limited, '', 429), 'Provider returned error: Google AI Studio says google/gemma:free is temporarily rate-limited upstream. Please retry shortly.');
  assert.equal(describeServerError({ error: { message: 'bad key' } }, '', 401), 'bad key');
  assert.equal(describeServerError({ error: 'plain text error' }, '', 500), 'plain text error');
  assert.equal(describeServerError(null, 'raw body', 502), 'raw body');
  assert.equal(describeServerError(null, '', 503), 'HTTP 503');
  assert.equal(describeServerError({ error: { message: 'x', metadata: { raw: { a: 1 } } } }, '', 400), 'x: {"a":1}');
  assert.ok(describeServerError({ error: { message: 'm', metadata: { raw: 'r'.repeat(2000) } } }, '', 400).length <= 600);

  const data: Record<string, string> = { openrouter_api_key: 'sk-test' };
  (globalThis as any).window = { localStorage: { getItem: (k: string) => data[k] ?? null, setItem: () => {}, removeItem: () => {} } };
  (globalThis as any).localStorage = (globalThis as any).window.localStorage;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify(limited), { status: 429, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
  try {
    const config = { provider: 'openai-compatible' as const, baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemma:free', textProvider: 'local' as const, remoteProviderId: 'openrouter' };
    await assert.rejects(generateContentWithLocalLlm({ contents: 'hi' }, config), /^Error: OpenRouter \(google\/gemma:free\): Provider returned error: Google AI Studio says .*rate-limited/);
    await assert.rejects(generateContentWithLocalLlm({ contents: 'hi' }, { ...config, remoteProviderId: undefined, baseUrl: 'https://x.example.com' }), /^Error: Local model \(/);
  } finally {
    globalThis.fetch = realFetch;
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
  }
});
