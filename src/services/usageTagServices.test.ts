// APP-826: the scene, shot and job tag handed to a generator lands on the usage entry it records, with no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// The services reach src/config/env.ts through the Supabase client; it reads Vite's import.meta.env, which does not exist here.
const nodeRequire = createRequire(import.meta.url);
const envPath = nodeRequire.resolve('../config/env.ts');
nodeRequire.cache[envPath] = { id: envPath, filename: envPath, loaded: true, exports: { env: { supabase: { url: '', anonKey: '' }, hocuspocus: {}, brave: {}, isElectron: false } } } as any;

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => { store.set(key, String(value)); },
  removeItem: (key: string) => { store.delete(key); },
};
store.set('replicate_api_key', 'r8_test');
store.set('fal_api_key', 'fal_test');
store.set('xai_api_key', 'xai_test');
store.set('higgsfield_api_key', 'id:secret');
store.set('machgen_api_key', 'MGA_test');
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 Electron/30.0.0 Test' }, configurable: true });

const PICTURE = 'https://cdn.example.test/out.png';
const CLIP = 'https://cdn.example.test/out.mp4';
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
(globalThis as any).fetch = async (input: any, init?: any) => {
  const url = String(typeof input === 'string' ? input : input?.url || input);
  const method = String(init?.method || 'GET').toUpperCase();
  const isVideo = /video|seedance|kling|happy|ltx|veo|p-video|wan/i.test(url);
  if (url.includes('api.replicate.com') && method === 'POST') return json({ id: 'p1', status: 'starting', urls: { get: 'https://api.replicate.com/v1/predictions/p1?video=' + (isVideo ? 1 : 0) } });
  if (url.includes('api.replicate.com')) return json({ status: 'succeeded', output: url.includes('video=1') ? CLIP : PICTURE });
  if (url.startsWith('https://fal.run/')) return json({ images: [{ url: PICTURE }], image: { url: PICTURE }, video: { url: CLIP } });
  if (url.includes('queue.fal.run') && method === 'POST') return json({ request_id: 'f1', status: 'COMPLETED', response_url: 'https://queue.fal.run/result/f1' });
  if (url.includes('queue.fal.run')) return json({ images: [{ url: PICTURE }], image: { url: PICTURE }, video: { url: CLIP } });
  if (url.includes('api.x.ai') && url.includes('/images/')) return json({ data: [{ url: PICTURE }] });
  if (url.includes('api.x.ai') && method === 'POST') return json({ request_id: 'x1' });
  if (url.includes('api.x.ai')) return json({ status: 'done', url: CLIP });
  if (url.includes('api.higgsfield.ai')) return json({ status: 'completed', request_id: 'h1', images: [{ url: PICTURE }], video: { url: CLIP } });
  if (url.includes('api.machgen.ai') && url.endsWith('/generate')) return json({ task_id: 'm1' });
  if (url.includes('api.machgen.ai') && url.includes('/tasks/')) return json({ task_id: 'm1', status: 'COMPLETED', task_output: { image: PICTURE, video: CLIP }, metadata: { duration_secs: 5 } });
  if (url.endsWith('.mp4')) return new Response(new Uint8Array([0, 0, 0, 24]), { status: 200, headers: { 'content-type': 'video/mp4' } });
  return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'content-type': 'image/png' } });
};

const tag = { sceneNumber: 3, shot: 7, jobId: 'shot-image:7:abc', attempt: 2 };
const other = { sceneNumber: 4, shot: 1, jobId: 'shot-image:1:zzz', attempt: 1 };
const picture = { base64: 'iVBORw0KGgo=', mimeType: 'image/png' };

type Entry = { provider: string; kind: string; sceneNumber?: number; shot?: number; jobId?: string; attempt?: number };
/** Runs one generator and returns every usage entry it recorded. */
const record = async (run: () => Promise<unknown>): Promise<Entry[]> => {
  const { subscribeUsage } = await import('../utils/usageTracker.ts');
  const seen: Entry[] = [];
  const off = subscribeUsage((entry) => seen.push(entry as Entry));
  try { await run(); } finally { off(); }
  return seen;
};
const carries = (entries: Entry[], expected: typeof tag, provider: string, kind: string) => {
  assert.equal(entries.length, 1, 'exactly one paid entry per call');
  assert.equal(entries[0].provider, provider);
  assert.equal(entries[0].kind, kind);
  assert.deepEqual({ sceneNumber: entries[0].sceneNumber, shot: entries[0].shot, jobId: entries[0].jobId, attempt: entries[0].attempt }, expected);
};
const bare = (entries: Entry[]) => {
  assert.equal(entries.length, 1);
  assert.equal('sceneNumber' in entries[0] || 'shot' in entries[0] || 'jobId' in entries[0] || 'attempt' in entries[0], false, 'a call without a tag records what it always did');
};

type Case = { name: string; provider: string; kind: string; run: (usage?: typeof tag) => Promise<unknown>; /** The provider waits seconds before it polls: run only the tagged call. */ slow?: boolean };
const cases: Case[] = [];
const add = (name: string, provider: string, kind: string, run: Case['run'], slow = false) => cases.push({ name, provider, kind, run, slow });

add('Replicate Z-Image', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithZImage('a cat', '16:9', { usage }));
add('Replicate Flux 2 Klein', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithFluxKlein('a cat', '16:9', undefined, { usage }));
add('Replicate Flux 2 Turbo', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithFlux2Turbo('a cat', '16:9', undefined, { usage }));
add('Replicate Seedream', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithSeedream('a cat', '16:9', '2K', { usage }));
add('Replicate Seedream with references', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithSeedreamReferences('a cat', [picture], '16:9', '2K', { usage }));
add('Replicate GPT Image 1.5', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithGptImage15('a cat', '16:9', undefined, { usage }));
add('Replicate Qwen image', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithQwenImage('a cat', '16:9', undefined, { usage }));
add('Replicate Wan 2.7 image', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithWan27ImagePro('a cat', '16:9', '1K', undefined, { usage }));
add('Replicate Seedance video', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithSeedance('a cat runs', picture, { usage }));
add('Replicate Kling video', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithKling('a cat runs', picture, { usage }));
add('Replicate Kling motion control', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithKlingMotionControl('a cat runs', picture, { base64: 'AAAA', mimeType: 'video/mp4' }, { usage }));
add('Replicate P-Video', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithPVideo('a cat runs', { image: picture, usage }));
add('Replicate LTX audio to video', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithLtxAudioToVideo({ base64: 'AAAA', mimeType: 'audio/wav' }, { prompt: 'a cat', usage }));
add('Veo on Replicate', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithVeoReplicate('a cat runs', '16:9', 'veo-3.1-fast-generate-preview', undefined, undefined, '720p', undefined, usage));

// APP-826: a representative sample of the generators left untagged in the row's own list (voice, music, upscale, inpaint, edit, depth/background/pose utilities, ControlNet, 3D) now carry the tag.
add('Replicate Flux image', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithFlux('a cat', '16:9', { usage }));
add('Replicate Minimax Speech', 'replicate', 'audio', async (usage) => (await import('./replicateService.ts')).generateSpeechWithMinimax('a cat says hi', { usage }));
add('Replicate Lyria 2 music', 'replicate', 'audio', async (usage) => (await import('./replicateService.ts')).generateMusicWithLyria2('a cat theme', { usage }));
add('Replicate Rodin 3D model', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateModelWithRodin('a cat statue', undefined, { usage }));
add('Replicate image upscale', 'replicate', 'edit', async (usage) => (await import('./replicateService.ts')).upscaleImage(picture, { usage }));
add('Replicate Nano Banana inpaint', 'replicate', 'edit', async (usage) => (await import('./replicateService.ts')).inpaintWithNanoBanana('a cat', 'data:image/png;base64,iVBORw0KGgo=', '2K', { usage }));
add('Replicate Flux edit', 'replicate', 'edit', async (usage) => (await import('./replicateService.ts')).editImageWithFlux('a cat', picture, undefined, { usage }));
add('Replicate depth map (DPT)', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateDepthMapWithDpt(picture, { usage }));
add('Replicate background removal (Rembg)', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).removeBackgroundWithRembg(picture, { usage }));
add('Replicate OpenPose', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateOpenPose(picture, { usage }));
add('Replicate ControlNet', 'replicate', 'image', async (usage) => (await import('./replicateService.ts')).generateImageWithControlNet('a cat', picture, { usage }));
add('Replicate LTX video (on Replicate)', 'replicate', 'video', async (usage) => (await import('./replicateService.ts')).generateVideoWithLtx('a cat runs', { usage }));

add('fal Seedance 2 image to video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalSeedanceImage('a cat runs', picture, { usage }));
add('fal Seedance 2 reference to video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalSeedanceReference('a cat runs', { images: [picture], usage }));
add('fal Happy Horse text to video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalHappyHorseText('a cat runs', { usage }));
add('fal Happy Horse image to video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalHappyHorseImage('a cat runs', picture, { usage }));
add('fal Qwen Image Max', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalQwenImageMax('a cat', { usage }));
add('fal Seedream 5 Lite', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalSeedreamV5Lite('a cat', { usage }));
add('fal Seedream 5 Pro', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalSeedreamV5Pro('a cat', { usage }));
add('fal Krea 2', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalKrea2('a cat', { usage }));
add('fal Ideogram 4', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalIdeogramV4('a cat', { usage }));
add('fal Krea 3', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalKrea3('a cat', { usage }));
add('fal FLUX.3', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalFlux3('a cat', { usage }));
add('fal GPT Image 2', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalGptImage2('a cat', { usage }));
add('fal Grok Imagine image', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalGrokImagine('a cat', { usage }));
add('fal Wan 2.7 Pro image', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalWanV27Pro('a cat', { usage }));
add('fal Nano Banana 2', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalNanoBanana2('a cat', { usage }));

// APP-826 (part): the remaining fal edit variants, the other fal video families, Seedance 2.5, Kling O3/v3, Wan 3.0 and FLUX.3 video.
add('fal Qwen Multi-Angle edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalQwenMultiAngle('a cat', picture, { usage }));
add('fal GPT Image 2 edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalGptImage2('a cat', picture, { usage }));
add('fal Nano Banana 2 edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalNanoBanana2('a cat', picture, { usage }));
add('fal Qwen Image 2.1', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalQwenImage21('a cat', { usage }));
add('fal Qwen Image 2.1 edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalQwenImage21('a cat', picture, { usage }));
add('fal Wan 2.7 Pro edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalWanV27Pro('a cat', picture, { usage }));
add('fal Grok Imagine edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalGrokImagine('a cat', picture, { usage }));
add('fal MiniMax H3 Max Reframe', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).reframeVideoWithFalH3({ base64: 'AAAA', mimeType: 'video/mp4' }, { usage }));
add('fal Kling O3', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalKlingO3('a cat runs', picture, { usage }));
add('fal Kling v3 image-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalKlingV3Image('a cat runs', picture, { usage }));
add('fal Kling v3 text-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalKlingV3Text('a cat runs', { usage }));
add('fal Creatify Aurora', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalCreatifyAurora(picture, { base64: 'AAAA', mimeType: 'audio/wav' }, { usage }));
add('fal MiniMax H3 Max Lip Sync', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalH3LipSync(picture, { base64: 'AAAA', mimeType: 'audio/wav' }, { usage }));
add('fal Grok Imagine I2V', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalGrokImagineI2V('a cat runs', picture, { usage }));
add('fal PixVerse C1 reference-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalPixverseC1Reference('a cat runs', [{ refName: 'cat', type: 'background', image: picture }], { usage }));
add('fal Wan 2.7 text-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalWanV27Text('a cat runs', { usage }));
add('fal Wan 2.7 image-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalWanV27Image('a cat runs', picture, { usage }));
add('fal Seedance 2.5 text-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalSeedance25Text('a cat runs', { usage }));
add('fal Seedance 2.5 image-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalSeedance25Image('a cat runs', picture, { usage }));
add('fal Seedance 2.5 reference-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalSeedance25Reference('a cat runs', { images: [picture], usage }));
add('fal MiniMax H3 reference-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalMinimaxH3Reference('a cat runs', { images: [picture], usage }));
add('fal FLUX.3 Klein edit', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).editImageWithFalFlux3Klein('a cat', [picture], { usage }));
add('fal FLUX.3 edit', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).editImageWithFalFlux3('a cat', [picture], { usage }));
add('fal FLUX.3 Klein text-to-image', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalFlux3Klein('a cat', { usage }));
add('fal GPT Image 2.5', 'fal', 'image', async (usage) => (await import('./falAiService.ts')).generateImageWithFalGptImage25('a cat', { usage }));
add('fal GPT Image 2.5 edit', 'fal', 'edit', async (usage) => (await import('./falAiService.ts')).editImageWithFalGptImage25('a cat', picture, { usage }));
add('fal Wan 3.0 text-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalWan30Text('a cat runs', { usage }));
add('fal Wan 3.0 image-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalWan30Image('a cat runs', picture, { usage }));
add('fal FLUX.3 text-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalFlux3Text('a cat runs', { usage }));
add('fal FLUX.3 image-to-video', 'fal', 'video', async (usage) => (await import('./falAiService.ts')).generateVideoWithFalFlux3Image('a cat runs', picture, { usage }));

add('Veo through the Gemini service (Replicate route)', 'replicate', 'video', async (usage) => (await import('./geminiService.ts')).generateVideoWithVeo('a cat runs', () => undefined, '16:9', undefined, 'veo-3.1-fast-generate-preview', '720p', undefined, usage));
add('xAI Grok video', 'xai', 'video', async (usage) => (await import('./xaiService.ts')).generateVideoWithGrok({ prompt: 'a cat runs', usage }), true);
add('MachGen video', 'machgen', 'video', async (usage) => {
  const { MACHGEN_VIDEO_MODELS } = await import('./machgenModels.ts');
  return (await import('./machgenService.ts')).generateVideoWithMachgen(Object.keys(MACHGEN_VIDEO_MODELS)[0] as any, 'a cat runs', { usage });
}, true);
add('xAI Grok image', 'xai', 'image', async (usage) => (await import('./xaiService.ts')).generateImageWithGrok('a cat', { usage }));
add('Higgsfield Soul image', 'higgsfield', 'image', async (usage) => (await import('./higgsfieldService.ts')).generateImageWithHiggsfield('soul-standard-hf', 'a cat', { usage }));
add('MachGen image', 'machgen', 'image', async (usage) => (await import('./machgenService.ts')).generateImageWithMachgen('FLUX.2-dev', 'a cat', { usage }));

for (const item of cases) {
  test(item.name + ': the tag lands on the usage entry, and no tag records as before', async () => {
    carries(await record(() => item.run(tag)), tag, item.provider, item.kind);
    if (!item.slow) bare(await record(() => item.run(undefined)));
  });
}

test('two calls at once each keep their own scene and shot (the reason the tag travels with the call)', async () => {
  const { generateImageWithZImage } = await import('./replicateService.ts');
  const entries = await record(() => Promise.all([
    generateImageWithZImage('a cat', '16:9', { usage: tag }),
    generateImageWithZImage('a dog', '16:9', { usage: other }),
  ]));
  assert.equal(entries.length, 2);
  const byJob = new Map(entries.map((entry) => [entry.jobId, entry]));
  assert.equal(byJob.get(tag.jobId)?.shot, 7);
  assert.equal(byJob.get(other.jobId)?.shot, 1);
  assert.equal(byJob.get(other.jobId)?.sceneNumber, 4);
});
