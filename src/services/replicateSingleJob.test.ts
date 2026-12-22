// FIX-01 and FIX-02 (APP-975, APP-976): one click makes one paid Replicate job, a slow job is waited for, and a restart picks it up. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const envPath = nodeRequire.resolve('../config/env.ts');
nodeRequire.cache[envPath] = { id: envPath, filename: envPath, loaded: true, exports: { env: { supabase: { url: '', anonKey: '' }, hocuspocus: {}, brave: {}, isElectron: false } } } as any;

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => { store.set(key, String(value)); },
  removeItem: (key: string) => { store.delete(key); },
};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 Electron/30.0.0 Test' }, configurable: true });
// Waiting between checks takes no time here; what is counted is the checks and the jobs.
(globalThis as any).setTimeout = (fn: (...args: any[]) => void, _ms?: number, ...args: any[]) => setImmediate(fn, ...args);

const OUT = 'https://cdn.example.test/out.png';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Scenario = { post?: (n: number) => Response; poll?: (n: number, id: string) => Response | Promise<Response> };
let posts: string[] = [];
let polls = 0;
let scenario: Scenario = {};
(globalThis as any).fetch = async (input: any, init?: any) => {
  const url = decodeURIComponent(String(typeof input === 'string' ? input : input?.url || input));
  const method = String(init?.method || 'GET').toUpperCase();
  if (url.includes('api.replicate.com') && url.includes('/cancel')) return json({});
  if (url.includes('api.replicate.com') && method === 'POST') {
    posts.push(url);
    const id = `job${posts.length}`;
    return scenario.post?.(posts.length) ?? json({ id, status: 'starting', urls: { get: `https://api.replicate.com/v1/predictions/${id}` } }, 201);
  }
  if (url.includes('api.replicate.com')) { polls += 1; return scenario.poll ? scenario.poll(polls, url.split('/').pop()!) : json({ status: 'processing' }); }
  return new Response(new Blob(['x'], { type: 'image/png' }), { status: 200 });
};
const start = (next: Scenario) => {
  store.clear();
  store.set('replicate_api_key', 'r8_test');
  posts = []; polls = 0; scenario = next;
};

const r = await import('./replicateService.ts') as any;
const img = { base64: 'AAAA', mimeType: 'image/png' };
const wav = { base64: 'AAAA', mimeType: 'audio/wav' };
const CLIP = 'https://cdn.example.test/in.mp4';
const calls: Record<string, () => Promise<unknown>> = {
  generateImageWithGemini3ProReplicate: () => r.generateImageWithGemini3ProReplicate('p'),
  generateSpeechWithMinimax: () => r.generateSpeechWithMinimax('p'),
  upscaleImageWithTopaz: () => r.upscaleImageWithTopaz(img),
  generateMusicWithLyria2: () => r.generateMusicWithLyria2('p'),
  generateImageWithRunwayGen4Turbo: () => r.generateImageWithRunwayGen4Turbo('p'),
  generateImageWithControlNet: () => r.generateImageWithControlNet('p', img),
  generateImageWithControlNetScribble: () => r.generateImageWithControlNetScribble('p', img),
  generateImageWithControlNetNormal: () => r.generateImageWithControlNetNormal('p', img),
  generateImageWithGemini3ProReplicateOnly: () => r.generateImageWithGemini3ProReplicateOnly('p'),
  generateImageWithNanoBananaPro: () => r.generateImageWithNanoBananaPro('p'),
  upscaleImage: () => r.upscaleImage(img),
  upscaleImageWithCrystal: () => r.upscaleImageWithCrystal(img),
  upscaleImageWithClarity: () => r.upscaleImageWithClarity(img),
  upscaleVideoWithCrystal: () => r.upscaleVideoWithCrystal(CLIP),
  upscaleVideoWithTopaz: () => r.upscaleVideoWithTopaz(CLIP),
  separateAudioWithDemucs: () => r.separateAudioWithDemucs(wav),
  removeBackgroundWithRembg: () => r.removeBackgroundWithRembg(img),
  restoreFaceWithGfpgan: () => r.restoreFaceWithGfpgan(img),
  restoreFaceWithRestoreFormer: () => r.restoreFaceWithRestoreFormer(img),
  interpolateVideoWithRife: () => r.interpolateVideoWithRife(CLIP),
  generateDepthMapWithDpt: () => r.generateDepthMapWithDpt(img),
  generateModelWithRodin: () => r.generateModelWithRodin('p', img),
  generateVideoWithVeoReplicate: () => r.generateVideoWithVeoReplicate('p'),
  generateImageWithGptImage15: () => r.generateImageWithGptImage15('p'),
  generateImageWithFluxKlein: () => r.generateImageWithFluxKlein('p'),
  generateImageWithFlux2Turbo: () => r.generateImageWithFlux2Turbo('p'),
  generateImageWithZTurbo: () => r.generateImageWithZTurbo('p'),
  generateImageWithZImage: () => r.generateImageWithZImage('p'),
  generateTextWithGemini3ProReplicate: () => r.generateTextWithGemini3ProReplicate('p', { systemPrompt: 's' }),
  generateTextWithGpt5NanoReplicate: () => r.generateTextWithGpt5NanoReplicate('p'),
};

for (const [name, call] of Object.entries(calls)) {
  test(`${name}: a job that stays slow is sent once`, async () => {
    start({});
    await assert.rejects(call(), /still running/i);
    assert.equal(posts.length, 1);
  });
  test(`${name}: a cancelled job is sent once`, async () => {
    start({ poll: () => { throw new DOMException('The operation was aborted.', 'AbortError'); } });
    await assert.rejects(call());
    assert.equal(posts.length, 1);
  });
  test(`${name}: a failed job, or an unclear answer to the request, is sent once`, async () => {
    start({ poll: () => json({ status: 'failed', error: 'out of memory' }) });
    await assert.rejects(call(), /out of memory/);
    assert.equal(posts.length, 1);
    start({ post: () => json({ detail: 'gateway' }, 504) });
    await assert.rejects(call());
    assert.equal(posts.length, 1);
  });
  test(`${name}: only a refused input may lead to a second request`, async () => {
    start({ post: (n) => (n === 1 ? json({ detail: 'input.x is not allowed', status: 422 }, 422) : undefined as any), poll: () => json({ status: 'failed', error: 'stop here' }) });
    await assert.rejects(call());
    assert.ok(posts.length <= 2, `${posts.length} requests`);
  });
}

test('a shape refused with 422 is followed by the next shape', async () => {
  start({ post: (n) => (n === 1 ? json({ detail: 'bad input' }, 422) : undefined as any), poll: () => json({ status: 'succeeded', output: OUT }) });
  await calls.upscaleImageWithCrystal();
  assert.equal(posts.length, 2);
});

test('a busy answer (429) is asked again, because no job was made', async () => {
  start({ post: (n) => (n < 3 ? json({ detail: 'slow down' }, 429) : undefined as any), poll: () => json({ status: 'succeeded', output: OUT }) });
  await calls.upscaleImageWithCrystal();
  assert.equal(posts.length, 3);
});

test('OmniHuman finishes after 200 checks', async () => {
  start({ poll: (n) => json(n > 200 ? { status: 'succeeded', output: OUT } : { status: 'processing' }) });
  await r.generateVideoWithOmniHuman(img, wav);
  assert.equal(posts.length, 1);
  assert.ok(polls > 200);
});

test('a job left running is picked up by the next try, not sent again', async () => {
  start({});
  await assert.rejects(r.generateVideoWithOmniHuman(img, wav), /still running/i);
  scenario = { poll: (_n, id) => { assert.equal(id, 'job1'); return json({ status: 'succeeded', output: OUT }); } };
  await r.generateVideoWithOmniHuman(img, wav);
  assert.equal(posts.length, 1);
  await r.generateVideoWithOmniHuman(img, wav).catch(() => undefined);
  assert.equal(posts.length, 2, 'once collected, asking again makes a new job');
});

test('a remembered job that was cancelled or is gone gives way to one new job', async () => {
  for (const dead of [() => json({ status: 'canceled' }), () => json({ detail: 'not found' }, 404)]) {
    start({});
    await assert.rejects(r.generateVideoWithOmniHuman(img, wav), /still running/i);
    scenario = { poll: (_n, id) => (id === 'job1' ? dead() : json({ status: 'succeeded', output: OUT })) };
    await r.generateVideoWithOmniHuman(img, wav);
    assert.equal(posts.length, 2);
  }
});

test('two identical requests at the same time are two jobs (a batch of variations)', async () => {
  start({ poll: (n) => json(n > 6 ? { status: 'succeeded', output: OUT } : { status: 'processing' }) });
  await Promise.all([r.upscaleImageWithCrystal(img), r.upscaleImageWithCrystal(img)]);
  assert.equal(posts.length, 2);
});

test('a dropped connection while checking does not lose the job', async () => {
  start({ poll: (n) => { if (n < 4) throw new TypeError('fetch failed'); return json({ status: 'succeeded', output: OUT }); } });
  await calls.upscaleImageWithCrystal();
  assert.equal(posts.length, 1);
});
