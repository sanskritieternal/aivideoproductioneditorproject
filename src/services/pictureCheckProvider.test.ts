import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  askClaudeAboutPictures, getPictureCheckProvider, isPictureCheckViaClaude, PICTURE_CHECK_PROVIDER_KEY,
  setPictureCheckProvider, shrinkPictureForClaude,
} from './pictureCheckProvider.ts';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, String(value)); }, removeItem: (key: string) => { data.delete(key); } };
};
const install = (localAgents?: Record<string, unknown>) => {
  (globalThis as any).localStorage = memory();
  (globalThis as any).window = { electron: localAgents ? { localAgents } : undefined };
};
const picture = { base64: 'QUJD', mimeType: 'image/png', label: 'current frame' };

test('Gemini is the default, the choice is kept, and anything unknown reads as Gemini', () => {
  install();
  assert.equal(getPictureCheckProvider(), 'gemini');
  assert.equal(isPictureCheckViaClaude(), false);
  assert.equal(setPictureCheckProvider('claude-code'), 'claude-code');
  assert.equal(getPictureCheckProvider(), 'claude-code');
  assert.equal(isPictureCheckViaClaude(), true);
  // A setting saved by an earlier build (only the first key) with a value nobody knows reads as Gemini.
  (globalThis as any).localStorage.removeItem('picture_check_selection_v2');
  (globalThis as any).localStorage.setItem(PICTURE_CHECK_PROVIDER_KEY, 'something-else');
  assert.equal(getPictureCheckProvider(), 'gemini');
  assert.equal(setPictureCheckProvider('nonsense' as any), 'gemini');
});

test('a picture question goes to Claude Code with the pictures, no tools asked for, and the answer comes back', async () => {
  let sent: any;
  install({
    list: async () => [],
    generateText: async (payload: any) => { sent = payload; return { text: '  The clock shows 3:15.  ' }; },
  });
  const answer = await askClaudeAboutPictures('What time does the clock show?', [picture], { timeoutMs: 90000 });
  assert.equal(answer, '  The clock shows 3:15.  ');
  assert.equal(sent.agent, 'claude-code');
  assert.equal(sent.prompt, 'What time does the clock show?');
  assert.deepEqual(sent.images, [picture]);
  assert.equal(sent.timeoutMs, 90000);
  assert.match(sent.requestId, /^picture-check-/);
});

test('a failed Claude request is reported without the Electron wording, and Gemini is not asked instead', async () => {
  let calls = 0;
  install({
    list: async () => [],
    generateText: async () => { calls += 1; throw new Error("Error invoking remote method 'localAgents:generateText': Error: Claude Code is not signed in or its sign-in was refused."); },
  });
  await assert.rejects(() => askClaudeAboutPictures('q', [picture]), (error: Error) => {
    assert.equal(error.message, 'Claude Code is not signed in or its sign-in was refused.');
    return true;
  });
  assert.equal(calls, 1, 'no retry on a failed request');
});

test('without the desktop bridge, with no picture, or when Claude Code is installed but signed out, the reason is a sentence', async () => {
  install();
  await assert.rejects(() => askClaudeAboutPictures('q', [picture]), /desktop app only/);
  install({ list: async () => [], generateText: async () => ({ text: 'x' }) });
  await assert.rejects(() => askClaudeAboutPictures('q', []), /no picture/);
  install({ list: async () => [{ id: 'claude-code', installed: true, login: 'unknown' }], generateText: async () => ({ text: 'x' }) });
  await assert.rejects(() => askClaudeAboutPictures('q', [picture]), /not signed in/);
});

test('outside a browser a picture is passed on as it is', async () => {
  delete (globalThis as any).document;
  assert.deepEqual(await shrinkPictureForClaude(picture), picture);
});

test('every picture check in the Gemini service asks which provider is chosen before it touches the Gemini client', () => {
  const source = readFileSync(new URL('./geminiService.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const name of ['analyzeImages', 'analyzeImage', 'reviewShotVisualContinuity']) {
    const start = source.indexOf(`export const ${name} = async`);
    assert.ok(start >= 0, `${name} not found`);
    const body = source.slice(start, source.indexOf('\n};', start));
    const viaClaude = body.indexOf('isPictureCheckExternal()');
    const client = body.indexOf('getAiClient()');
    assert.ok(viaClaude >= 0, `${name} does not check the picture provider`);
    assert.ok(client < 0 || viaClaude < client, `${name} opens the Gemini client first`);
  }
  // No fallback: the Claude branch of the continuity review never calls Gemini.
  const review = source.slice(source.indexOf('export const reviewShotVisualContinuity'));
  const claudeBranch = review.slice(review.indexOf('isPictureCheckExternal()'), review.indexOf('if (shouldUseReplicateForGoogleModels())'));
  assert.ok(!/getAiClient|generateContent/.test(claudeBranch));
});

test('the Photoreal check does not demand a Gemini key when Claude Code is the chosen picture checker', () => {
  const source = readFileSync(new URL('../workspaces/ImageGenerationWorkspace.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf('const handlePhotorealCheck = async () => {');
  assert.ok(start >= 0);
  const body = source.slice(start, source.indexOf('\n  };', start));
  assert.match(body, /if \(!isPictureCheckExternal\(\) && !hasGeminiKey\(\)\) \{/);
  assert.ok(!/if \(!hasGeminiKey\(\)\)/.test(body), 'no key gate that ignores the picture provider');
});

test('a hosted model chosen for picture checks keeps its choice, is sent the pictures at its own address with its own key, and never falls back to Gemini', async () => {
  const { getPictureCheckSelection, setPictureCheckSelection, askPictureCheck, getPictureCheckAvailability, isPictureCheckExternal, buildHostedPictureRequest, describePictureCheck } = await import('./pictureCheckProvider.ts');
  install();
  const store = (globalThis as any).localStorage;
  (globalThis as any).window = { localStorage: store };
  store.setItem('moonshot_api_key', 'sk-moon');
  assert.deepEqual(setPictureCheckSelection({ providerId: 'api', remoteProviderId: 'moonshot', modelId: 'kimi-k3' }), { providerId: 'api', remoteProviderId: 'moonshot', modelId: 'kimi-k3' });
  assert.deepEqual(getPictureCheckSelection(), { providerId: 'api', remoteProviderId: 'moonshot', modelId: 'kimi-k3' });
  assert.equal(isPictureCheckExternal(), true);
  assert.equal(isPictureCheckViaClaude(), false);
  assert.equal(describePictureCheck(), 'Kimi (Moonshot) · kimi-k3');
  assert.equal(getPictureCheckAvailability().available, true);
  const request = buildHostedPictureRequest('kimi-k3', 'Is it the same person?', [picture]);
  assert.equal(request.messages[0].content.at(-1)?.type, 'text');
  assert.deepEqual(request.messages[0].content.find((part: any) => part.type === 'image_url'), { type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } });
  const previousFetch = globalThis.fetch;
  const sent: any[] = [];
  globalThis.fetch = (async (url: string, init: any) => { sent.push({ url: String(url), auth: init?.headers?.Authorization, model: JSON.parse(init.body).model }); return new Response(JSON.stringify({ choices: [{ message: { content: 'Same person.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  try {
    assert.equal(await askPictureCheck('Is it the same person?', [picture]), 'Same person.');
    assert.deepEqual(sent, [{ url: 'https://api.moonshot.ai/v1/chat/completions', auth: 'Bearer sk-moon', model: 'kimi-k3' }]);
    store.removeItem('moonshot_api_key');
    assert.equal(getPictureCheckAvailability().available, false);
    await assert.rejects(() => askPictureCheck('Same?', [picture]), /Add an API key for Kimi/);
    assert.equal(sent.length, 1);
  } finally { globalThis.fetch = previousFetch; }
  // Picking Gemini or Claude Code again leaves the hosted model; an incomplete hosted choice reads as Gemini.
  assert.equal(setPictureCheckSelection({ providerId: 'api', remoteProviderId: 'moonshot' }).providerId, 'gemini');
  assert.equal(setPictureCheckSelection({ providerId: 'claude-code' }).providerId, 'claude-code');
});
