import test from 'node:test';
import assert from 'node:assert/strict';
import { getModelTestResult, MODEL_TEST_RESULTS_KEY, runModelTest, TEST_PICTURE_BASE64 } from './modelTest.ts';

const memory = (seed: Record<string, string> = {}) => {
  const data = new Map<string, string>(Object.entries(seed));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, String(value)); }, removeItem: (key: string) => { data.delete(key); } };
};
const install = (seed: Record<string, string>) => {
  const store = memory(seed);
  (globalThis as any).localStorage = store;
  (globalThis as any).window = { localStorage: store };
  return store;
};
const answer = (content: unknown, ok = true, status = 200) => async () => ({ ok, status, text: JSON.stringify(ok ? { choices: [{ message: { content } }] } : { error: { message: content } }) }) as any;
const clock = () => { let t = 1000; return () => (t += 50); };

test('a text test sends one tiny request at the provider address with its own key, and a word back is kept as worked', async () => {
  const store = install({ deepseek_api_key: 'sk-secret-1' });
  const sent: any[] = [];
  const result = await runModelTest('deepseek', 'deepseek-chat', 'text', {
    store, now: clock(),
    http: (async (url: string, init: any) => { sent.push({ url, auth: init.headers?.Authorization, body: init.body }); return answer('OK')(); }) as any,
  });
  assert.equal(result.ok, true);
  assert.equal(result.note, 'OK');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(sent[0].auth, 'Bearer sk-secret-1');
  assert.equal(sent[0].body.model, 'deepseek-chat');
  assert.equal(sent[0].body.max_tokens, 16);
  assert.equal(getModelTestResult('deepseek', 'deepseek-chat', 'text', store)?.ok, true);
  assert.equal(getModelTestResult('deepseek', 'deepseek-chat', 'picture', store), undefined);
});

test('a picture test sends the red square and passes only when the answer names red', async () => {
  const store = install({ moonshot_api_key: 'sk-secret-2' });
  let body: any;
  const seen = async (_url: string, init: any) => { body = init.body; return answer('Red.')(); };
  const good = await runModelTest('moonshot', 'kimi-k3', 'picture', { store, now: clock(), http: seen as any });
  assert.equal(good.ok, true);
  const parts = body.messages[0].content;
  assert.equal(parts.find((part: any) => part.type === 'image_url').image_url.url, `data:image/png;base64,${TEST_PICTURE_BASE64}`);
  const blind = await runModelTest('moonshot', 'kimi-k3', 'picture', { store, now: clock(), http: answer('I cannot see an image.') as any });
  assert.equal(blind.ok, false);
  assert.match(blind.note, /not red/);
  assert.equal(getModelTestResult('moonshot', 'kimi-k3', 'picture', store)?.ok, false);
});

test('a refused request shows the provider reason, never the key, and is kept as failed', async () => {
  const store = install({ deepseek_api_key: 'sk-secret-3' });
  const result = await runModelTest('deepseek', 'deepseek-chat', 'text', { store, now: clock(), http: answer('Invalid key sk-secret-3 for this account', false, 401) as any });
  assert.equal(result.ok, false);
  assert.match(result.note, /Invalid key \[key\] for this account/);
  assert.doesNotMatch(JSON.stringify(store.getItem(MODEL_TEST_RESULTS_KEY)), /sk-secret-3/);
});

test('no key, no answer text, a thrown error and an unknown provider each fail with a reason and send nothing they should not', async () => {
  const store = install({});
  let calls = 0;
  const counting = (async () => { calls += 1; return answer('OK')(); }) as any;
  const noKey = await runModelTest('deepseek', 'deepseek-chat', 'text', { store, http: counting });
  assert.equal(noKey.ok, false);
  assert.match(noKey.note, /Add an API key for DeepSeek/);
  assert.equal(calls, 0);
  const unknown = await runModelTest('no-such-provider', 'x', 'text', { store, http: counting });
  assert.match(unknown.note, /not available/);
  const keyed = install({ deepseek_api_key: 'sk-secret-4' });
  assert.match((await runModelTest('deepseek', 'deepseek-chat', 'text', { store: keyed, http: answer('   ') as any })).note, /no text/);
  const thrown = await runModelTest('deepseek', 'deepseek-chat', 'text', { store: keyed, http: (async () => { throw new Error('timed out after sk-secret-4 seconds'); }) as any });
  assert.equal(thrown.ok, false);
  assert.match(thrown.note, /timed out after \[key\] seconds/);
});

test('a damaged stored result reads as no result', () => {
  const store = install({ [MODEL_TEST_RESULTS_KEY]: '{not json' });
  assert.equal(getModelTestResult('deepseek', 'deepseek-chat', 'text', store), undefined);
});
