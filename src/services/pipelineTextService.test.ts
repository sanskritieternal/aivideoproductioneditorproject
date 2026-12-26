import test from 'node:test';
import assert from 'node:assert/strict';
import {
  withPipelineText,
  canUseCodexText,
  getPipelineTextSelection,
  getResolvedPipelineTextSelection,
  setCurrentProjectTextOverride,
  setPipelineTextSelection,
  classifyPipelineTextError,
} from './pipelineTextService.ts';

test('text-only routing excludes media and tool requests', () => {
  assert.equal(canUseCodexText({model:'gemini-flash',contents:'Write a logline'}), true);
  assert.equal(canUseCodexText({model:'imagen',contents:'Draw a castle'}), false);
  assert.equal(canUseCodexText({contents:[{parts:[{inlineData:{mimeType:'image/png',data:'AA=='}}]}]}), false);
  assert.equal(canUseCodexText({contents:'Text',config:{tools:[{functionDeclarations:[]}]}}), false);
});

test('signed-in text bridge preserves JSON responses and rejects invalid JSON', async () => {
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  let calls = 0, output = '```json\n{"beats":["Protect the village"]}\n```';
  (globalThis as any).localStorage = {getItem: () => 'codex'};
  (globalThis as any).window = {electron:{localAgents:{generateText: async ({prompt}: {prompt:string}) => {
    calls++; assert.match(prompt, /Write beats/); return {text:output};
  }}}};
  try {
    const ai = withPipelineText({models:{generateContent:async () => ({text:'original-provider'})}} as any);
    const params = {contents:'Write beats',config:{responseMimeType:'application/json'}};
    const result = await ai.models.generateContent(params);
    assert.deepEqual(JSON.parse(result.text!), {beats:['Protect the village']});
    assert.equal(calls,1);
    const image = await ai.models.generateContent({model:'imagen',contents:'Draw'});
    assert.equal(image.text,'original-provider');
    assert.equal(calls,1);
    output = 'not JSON';
    await assert.rejects(() => ai.models.generateContent(params), /malformed structured output/);
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('legacy Codex choice migrates without changing connection type', () => {
  const previousStorage = globalThis.localStorage;
  (globalThis as any).localStorage = { getItem: (key: string) => key === 'pipeline_text_provider' ? 'codex' : null };
  try { assert.deepEqual(getPipelineTextSelection(), { providerId: 'codex-agent' }); }
  finally { (globalThis as any).localStorage = previousStorage; }
});

test('project override wins without overwriting the global preference', () => {
  const previousStorage = globalThis.localStorage;
  const values = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => values.set(key, value) };
  try {
    setPipelineTextSelection({ providerId: 'gemini-api' });
    setCurrentProjectTextOverride({ enabled: true, selection: { providerId: 'local-server', modelId: 'qwen-local' } });
    assert.deepEqual(getResolvedPipelineTextSelection(), { selection: { providerId: 'local-server', modelId: 'qwen-local' }, source: 'project' });
    assert.deepEqual(getPipelineTextSelection(), { providerId: 'gemini-api' });
    assert.equal(JSON.stringify(getResolvedPipelineTextSelection()).includes('key'), false);
  } finally {
    setCurrentProjectTextOverride(null);
    (globalThis as any).localStorage = previousStorage;
  }
});

test('an explicit unavailable Gemini route never falls back to another connection', async () => {
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  const values = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => values.set(key, value) };
  (globalThis as any).window = {};
  try {
    setPipelineTextSelection({ providerId: 'gemini-api' });
    const ai = withPipelineText({ models: { generateContent: async () => ({ text: 'unexpected fallback' }) } } as any);
    await assert.rejects(() => ai.models.generateContent({ contents: 'Write a scene' }), /Gemini API key/);
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('Codex text requests forward bounded cancellation to the desktop bridge', async () => {
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  const values = new Map([['pipeline_text_provider_v2', JSON.stringify({ providerId: 'codex-agent' })]]);
  let cancelledId = '';
  let rejectRequest: (error: Error) => void = () => {};
  (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) || null };
  (globalThis as any).window = { electron: { localAgents: {
    generateText: ({ requestId }: any) => new Promise((_resolve, reject) => { rejectRequest = reject; assert.match(requestId, /^pipeline-text-/); }),
    cancelText: ({ requestId }: any) => { cancelledId = requestId; rejectRequest(new Error('Pipeline text request cancelled.')); },
  } } };
  try {
    const controller = new AbortController();
    const ai = withPipelineText({ models: { generateContent: async () => ({ text: 'wrong' }) } } as any);
    const pending = ai.models.generateContent({ contents: 'Plan scene', config: { abortSignal: controller.signal, timeoutMs: 2000 } });
    controller.abort();
    await assert.rejects(() => pending, /cancelled/);
    assert.match(cancelledId, /^pipeline-text-/);
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('pipeline errors expose recoverable categories', () => {
  assert.equal(classifyPipelineTextError(new Error('429 quota exceeded')).kind, 'quota');
  assert.equal(classifyPipelineTextError(new Error('invalid JSON')).kind, 'malformed-output');
  assert.equal(classifyPipelineTextError(new Error('request timed out')).kind, 'timeout');
  assert.equal(classifyPipelineTextError(new Error('request cancelled')).kind, 'cancelled');
});

test('structured output must satisfy required fields before it reaches callers', async () => {
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  (globalThis as any).localStorage = { getItem: (key: string) => key === 'pipeline_text_provider_v2' ? JSON.stringify({ providerId: 'codex-agent' }) : null };
  (globalThis as any).window = { electron: { localAgents: { generateText: async () => ({ text: '{"shots":[]}' }) } } };
  try {
    const ai = withPipelineText({ models: { generateContent: async () => ({ text: 'wrong' }) } } as any);
    await assert.rejects(() => ai.models.generateContent({
      contents: 'Plan',
      config: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object', required: ['analysis'], properties: { analysis: { type: 'object' } } } },
    }), /analysis is required/);
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('Claude Code can be chosen as the text provider, and a signed-out CLI fails at once with the reason', async () => {
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  const values = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => values.set(key, value) };
  let agentsLogin = 'unknown';
  let asked: string | null = null;
  (globalThis as any).window = { electron: { localAgents: {
    list: async () => [{ id: 'claude-code', installed: true, login: agentsLogin }],
    generateText: async ({ agent }: { agent: string }) => { asked = agent; return { text: '{"ok":true}' }; },
  } } };
  try {
    assert.deepEqual(setPipelineTextSelection({ providerId: 'claude-code-agent' }), { providerId: 'claude-code-agent' });
    const ai = withPipelineText({ models: { generateContent: async () => ({ text: 'original' }) } } as any);
    const params = { contents: 'Write beats', config: { responseMimeType: 'application/json' } };
    await assert.rejects(() => ai.models.generateContent(params), /Claude Code is installed but not signed in/);
    assert.equal(asked, null, 'no request was sent to the CLI');
    agentsLogin = 'likely';
    const result = await ai.models.generateContent(params);
    assert.deepEqual(JSON.parse(result.text!), { ok: true });
    assert.equal(asked, 'claude-code');
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('errors that repeating cannot fix are not retried', async () => {
  const { isPermanentPipelineTextError } = await import('./pipelineTextService.ts');
  assert.equal(isPermanentPipelineTextError(new Error('Codex is installed but not signed in on this computer.')), true);
  assert.equal(isPermanentPipelineTextError(new Error('Claude Code is not installed. Open Settings.')), true);
  assert.equal(isPermanentPipelineTextError(new Error('Pipeline text request cancelled.')), true);
  assert.equal(isPermanentPipelineTextError(new Error('429 quota exceeded')), false);
  assert.equal(isPermanentPipelineTextError('503 overloaded'), false);
});

test('any chosen CLI agent counts as a text provider that needs no Gemini key', async () => {
  const { isAgentTextReady } = await import('./pipelineTextService.ts');
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  const choose = (providerId: string) => { (globalThis as any).localStorage = { getItem: (key: string) => key === 'pipeline_text_provider_v2' ? JSON.stringify({ providerId }) : null }; };
  (globalThis as any).window = { electron: { localAgents: { generateText: async () => ({ text: '' }) } } };
  try {
    for (const id of ['codex-agent', 'gemini-cli-agent', 'claude-code-agent']) { choose(id); assert.equal(isAgentTextReady(), true, id); }
    choose('gemini-api');
    assert.equal(isAgentTextReady(), false);
    (globalThis as any).window = {};
    choose('claude-code-agent');
    assert.equal(isAgentTextReady(), false, 'no desktop bridge, no agent');
  } finally {
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});

test('a hosted provider chosen for pipeline text is kept, described, and asked at its own address with its own key (plan 107)', async () => {
  const { getPipelineTextAvailability, describePipelineTextSelection } = await import('./pipelineTextService.ts');
  const previousStorage = globalThis.localStorage;
  const previousWindow = (globalThis as any).window;
  const previousFetch = globalThis.fetch;
  const values = new Map<string, string>([['deepseek_api_key', 'sk-test-123']]);
  (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) };
  (globalThis as any).window = { localStorage: (globalThis as any).localStorage };
  const calls: Array<{ url: string; auth: string | null; model: string }> = [];
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization ?? null, model: JSON.parse(init.body).model });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'hello from deepseek' }, finish_reason: 'stop' }], model: 'deepseek-chat' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    setPipelineTextSelection({ providerId: 'local-server', modelId: 'deepseek-chat', remoteProviderId: 'deepseek' });
    assert.deepEqual(getPipelineTextSelection(), { providerId: 'local-server', modelId: 'deepseek-chat', remoteProviderId: 'deepseek' });
    assert.equal(getPipelineTextAvailability().available, true);
    assert.match(describePipelineTextSelection(), /DeepSeek · deepseek-chat · api-key/);
    const ai = withPipelineText({ models: { generateContent: async () => ({ text: 'unexpected fallback' }) } } as any);
    const answer = await ai.models.generateContent({ contents: 'Write a logline' });
    assert.equal(answer.text, 'hello from deepseek');
    assert.deepEqual(calls, [{ url: 'https://api.deepseek.com/v1/chat/completions', auth: 'Bearer sk-test-123', model: 'deepseek-chat' }]);
    // No key: the task says so and nothing is sent anywhere else.
    values.delete('deepseek_api_key');
    assert.equal(getPipelineTextAvailability().available, false);
    assert.match(getPipelineTextAvailability().reason, /Add an API key for DeepSeek/);
    await assert.rejects(() => ai.models.generateContent({ contents: 'Write a logline' }), /Add an API key for DeepSeek/);
    assert.equal(calls.length, 1);
    // Choosing the local server again leaves the hosted provider.
    setPipelineTextSelection({ providerId: 'local-server', modelId: 'qwen3.5:4b' });
    assert.deepEqual(getPipelineTextSelection(), { providerId: 'local-server', modelId: 'qwen3.5:4b' });
  } finally {
    globalThis.fetch = previousFetch;
    (globalThis as any).localStorage = previousStorage;
    (globalThis as any).window = previousWindow;
  }
});
