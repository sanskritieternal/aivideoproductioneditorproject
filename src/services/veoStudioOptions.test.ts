import assert from 'node:assert/strict';
import test from 'node:test';
import { saveEndpoint, type CustomEndpoint } from './customEndpoints.ts';
import { probeEndpoint, requestSummary, runEndpointMedia, type EndpointHttp } from './endpointRunner.ts';
import { cancelVeoJob, deleteVeoJob, listVeoJobs, readVeoVoices, veoStudioProbeNote } from './veoStudioAccount.ts';
import {
  cleanVeoOptions, veoStudioMapping, veoStudioOptionFields, veoStudioOptionsProblem, veoStudioPicturePlan, type EndpointPicture,
} from './veoStudioOnline.ts';

const ALL = ['omni-10', 'veo-3.1-lite', 'nano-banana-3', 'nano-banana-2.1', 'nano-banana-lite'].map((id) => ({ id, label: id }));
const veo = (media: 'image' | 'video' | 'audio', extra: Partial<CustomEndpoint> = {}): CustomEndpoint => ({
  id: `ep-veo-${media}`, label: `veo ${media}`, baseUrl: 'https://api.veostudio.net/v1', models: ALL, media, ...extra,
});
const picture = (name: string): EndpointPicture => ({ base64: `iVBORw0KGgo${name}`, mimeType: 'image/png', name });
const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, text: JSON.stringify(body) });

test('saved options are cleaned, and a value out of range is refused', () => {
  assert.deepEqual(cleanVeoOptions({ quality: '4k', autoRewrite: 'yes', thinking: 'high', voiceType: 'global', speed: 1.5, instructions: '  calm  ' }),
    { thinking: 'high', voiceType: 'global', speed: 1.5, instructions: 'calm' });
  assert.equal(veoStudioOptionsProblem({ speed: 3, voiceType: 'global' }), 'Voice speed must be between 0.5 and 2.');
  assert.match(veoStudioOptionsProblem({ voiceType: 'premium', instructions: 'x'.repeat(401) }) || '', /up to 400 characters/);
  assert.match(veoStudioOptionsProblem({ speed: 1 }) || '', /Pick the voice type/);
  assert.equal(veoStudioOptionsProblem({ voiceType: 'premium', instructions: 'calm' }), null);
});

test('each option goes only to the model or voice that takes it', () => {
  assert.deepEqual(veoStudioOptionFields('video', 'veo-3.1-lite', 'first_last_frame', { quality: '1080p', autoRewrite: true }),
    { mode: 'first_last_frame', quality: '1080p', auto_rewrite: true });
  assert.deepEqual(veoStudioOptionFields('video', 'omni-10', 'text_to_video', { quality: '1080p' }), { mode: 'text_to_video' });
  assert.deepEqual(veoStudioOptionFields('image', 'nano-banana-2.1', undefined, { thinking: 'medium' }), { thinking: 'medium' });
  assert.deepEqual(veoStudioOptionFields('image', 'nano-banana-3', undefined, { thinking: 'medium' }), {});
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, { voiceType: 'global', speed: 1.25, instructions: 'x' }), { type: 'global', speed: 1.25 });
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, { voiceType: 'premium', speed: 1.25, instructions: 'calm' }), { type: 'premium', instructions: 'calm' });
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, {}), {});
  // A voice of another type than the saved one is sent without the type and its settings (APP-597).
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, { voiceType: 'premium', instructions: 'calm' }, 'hi-in-madhur'), {});
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, { voiceType: 'global', speed: 1.25 }, 'grace'), {});
  assert.deepEqual(veoStudioOptionFields('audio', 'voiceover', undefined, { voiceType: 'standard', speed: 1.25 }, 'heart'), { type: 'standard', speed: 1.25 });
});

test('the mode follows the pictures: text, start, frames or ingredients', () => {
  assert.equal(veoStudioPicturePlan('video', 'veo-3.1-lite', '16:9', {}).mode, 'text_to_video');
  assert.equal(veoStudioPicturePlan('video', 'veo-3.1-lite', '16:9', { imageBase64: 'iVBORw0KGgoA' }).mode, 'image_to_video');
  assert.equal(veoStudioPicturePlan('video', 'veo-3.1-lite', '16:9', { imageBase64: 'iVBORw0KGgoA', endImage: picture('end') }).mode, 'first_last_frame');
  assert.equal(veoStudioPicturePlan('video', 'veo-3.1-lite', '16:9', { references: [picture('a')] }).mode, 'ingredients');
  assert.equal(veoStudioPicturePlan('image', 'nano-banana-3', '16:9', {}).mode, undefined);
});

test('a video with a last frame sends its mode and options, and its pictures are uploaded first', async () => {
  const calls: Array<{ url: string; method?: string; body: any }> = [];
  let uploads = 0;
  const http: EndpointHttp = async (url, init = {}) => {
    calls.push({ url, method: init.method, body: init.body });
    if (url.endsWith('/uploads')) return ok({ success: true, id: `up-${++uploads}.jpg` }, 201) as any;
    if (url.endsWith('/videos')) return ok({ success: true, video: { id: 'j1', status: 'completed', download_url: 'https://api.veostudio.net/v1/files/j1.mp4' } }) as any;
    return { ok: true, status: 200, text: '', base64: 'AAAA', contentType: 'video/mp4' } as any;
  };
  await runEndpointMedia(veo('video', { veo: { quality: '1080p', autoRewrite: true } }), { prompt: 'A calm river', model: 'veo-3.1-lite', imageBase64: 'iVBORw0KGgoA', imageMimeType: 'image/png', endImage: picture('end') }, { http, apiKey: 'k', preparePicture: async (item) => item });
  const submit = calls.find((call) => call.url.endsWith('/videos') && call.method === 'POST')!;
  assert.equal(submit.body.mode, 'first_last_frame');
  assert.equal(submit.body.quality, '1080p');
  assert.equal(submit.body.auto_rewrite, true);
  assert.deepEqual([submit.body.first_frame, submit.body.last_frame], ['up-1.jpg', 'up-2.jpg']);
});

test('an options problem stops the request before any picture is uploaded', async () => {
  const calls: string[] = [];
  await assert.rejects(runEndpointMedia(veo('audio', { veo: { voiceType: 'global', speed: 9 } }), { prompt: 'A calm river of words here', model: 'voiceover' }, {
    apiKey: 'k', http: async (url) => { calls.push(url); return ok({}) as any; },
  }), /Voice speed must be between/);
  assert.deepEqual(calls, []);
});

test('cancelling a queued VEO Studio job cancels it on the server too', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  const http: EndpointHttp = async (url, init = {}) => {
    calls.push({ url, method: init.method });
    if (url.endsWith('/videos') && init.method === 'POST') return ok({ success: true, video: { id: 'j1', status: 'queued' } }) as any;
    if (url.endsWith('/cancel')) return ok({ success: true }) as any;
    return ok({}) as any;
  };
  // The user cancelled while the job was queued: the wait stops before its first status check.
  await assert.rejects(runEndpointMedia(veo('video'), { prompt: 'A calm river', model: 'veo-3.1-lite' }, {
    apiKey: 'k', http, sleep: async () => {}, isCancelled: () => true,
  }), /Cancelled/);
  assert.ok(calls.some((call) => call.url === 'https://api.veostudio.net/v1/videos/j1/cancel' && call.method === 'POST'));
});

test('the Test button of a VEO Studio voice endpoint reads the voice list and the account', async () => {
  const seen: string[] = [];
  const http: EndpointHttp = async (url) => {
    seen.push(url);
    if (url.endsWith('/voices')) return ok({ allowed: true, daily_limit: 100, used_today: 2, types: [{ id: 'global', name: 'Global', default_voice: 'en-us-andrew', supports_speed: true, voices: [{ id: 'en-us-andrew', name: 'Andrew', language: 'en-US' }] }] }) as any;
    return ok({}) as any;
  };
  const fetchFn = (async () => new Response(JSON.stringify({ data: [{ id: 'voiceover' }] }), { status: 200 })) as unknown as typeof fetch;
  const result = await probeEndpoint({ baseUrl: 'https://api.veostudio.net/v1', format: 'openai', media: 'audio', apiKey: 'k' }, { http, fetchFn });
  assert.equal(result.ok, true);
  assert.match(result.message, /1 voices in 1 types\. Voiceovers today: 2 of 100\./);
  assert.ok(seen.includes('https://api.veostudio.net/v1/account'));
});

test('the voice list is read from the documented reply, and missing parts are left out', () => {
  const list = readVeoVoices({ types: [{ id: 'premium', name: 'Premium', supports_instructions: true, voices: [{ id: 'p1', name: 'Calm', tone: 'warm' }, { name: 'no id' }] }] });
  assert.deepEqual(list.types[0].voices, [{ id: 'p1', name: 'Calm', tone: 'warm' }]);
  assert.equal(list.types[0].supportsInstructions, true);
  assert.equal(list.dailyLimit, undefined);
});

test('listing and deleting jobs use the documented paths, and a bad id is refused', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  const http = async (url: string, init: { method?: string } = {}) => { calls.push({ url, method: init.method }); return { ok: true, status: 200, text: '{"items":[]}' }; };
  assert.deepEqual(await listVeoJobs('https://api.veostudio.net/v1', 'videos', {}, http, { limit: 500, before: '2026-12-01T00:00:00Z' }), { items: [] });
  assert.equal(calls[0].url, 'https://api.veostudio.net/v1/videos?limit=100&before=2026-12-01T00%3A00%3A00Z');
  await deleteVeoJob('https://api.veostudio.net/v1', 'images', 'img-1', {}, http);
  assert.deepEqual(calls[1], { url: 'https://api.veostudio.net/v1/images/img-1', method: 'DELETE' });
  await assert.rejects(deleteVeoJob('https://api.veostudio.net/v1', 'images', '../x', {}, http), /not a VEO Studio job id/);
  assert.equal(await cancelVeoJob('https://api.veostudio.net/v1', 'videos', 'j1', {}, http), true);
  assert.equal(await veoStudioProbeNote('video', 'https://api.veostudio.net/v1', {}, async () => ok({}) as any), 'The account answered.');
});

test('the options are saved on a VEO Studio endpoint only, and an invalid set is refused', () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); }, removeItem: (key: string) => { stored.delete(key); } };
  const saved = saveEndpoint({ label: 'VEO voice', baseUrl: 'https://api.veostudio.net/v1', models: [{ id: 'voiceover', label: 'Voiceover' }], media: 'audio', format: 'openai', veo: { voiceType: 'standard', speed: 1.5 } }, storage);
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.ok && saved.endpoint.veo, { voiceType: 'standard', speed: 1.5 });
  const refused = saveEndpoint({ label: 'VEO voice', baseUrl: 'https://api.veostudio.net/v1', models: [{ id: 'voiceover', label: 'Voiceover' }], media: 'audio', format: 'openai', veo: { voiceType: 'standard', speed: 5 } }, storage);
  assert.deepEqual(refused.ok, false);
  const other = saveEndpoint({ label: 'Other voice', baseUrl: 'https://api.example.com/v1', models: [{ id: 'v', label: 'v' }], media: 'audio', format: 'openai', veo: { voiceType: 'standard' } }, storage);
  assert.equal(other.ok && other.endpoint.veo, undefined);
});

test('the request line says whether a start frame went out, so a dropped frame shows', () => {
  const veoEndpoint = veo('video');
  const withFrame = requestSummary(veoEndpoint, { prompt: 'A calm river', model: 'veo-3.1-lite', imageBase64: 'iVBORw0KGgoA' }, { image: 'up-1.jpg', mode: 'image_to_video' }, veoStudioMapping('video'), false);
  assert.match(withFrame, /start frame yes, /);
  assert.match(withFrame, /mode image_to_video/);
  const dropped = requestSummary(veoEndpoint, { prompt: 'A calm river', model: 'veo-3.1-lite', imageBase64: 'iVBORw0KGgoA' }, {}, veoStudioMapping('video'), false);
  assert.match(dropped, /start frame no, /);
  const jsonNoSlot: CustomEndpoint = { id: 'ep-json', label: 'Custom', baseUrl: 'https://api.example.com/v1', models: ALL, media: 'video', format: 'json', mapping: { submitPath: 'videos', requestBody: '{"prompt":"{{prompt}}"}' } };
  const jsonLine = requestSummary(jsonNoSlot, { prompt: 'A calm river', model: 'veo-3.1-lite', imageBase64: 'iVBORw0KGgoA' }, undefined, jsonNoSlot.mapping!, false);
  assert.match(jsonLine, /start frame NO \(this endpoint/);
});

test('a size asked for one clip wins over the quality saved on the endpoint', async () => {
  const sentQuality = async (saved: '720p' | '1080p', asked?: '720p' | '1080p') => {
    const calls: Array<{ url: string; method?: string; body: any }> = [];
    const http: EndpointHttp = async (url, init = {}) => {
      calls.push({ url, method: init.method, body: init.body });
      if (url.endsWith('/videos')) return ok({ success: true, video: { id: 'j1', status: 'completed', download_url: 'https://api.veostudio.net/v1/files/j1.mp4' } }) as any;
      return { ok: true, status: 200, text: '', base64: 'AAAA', contentType: 'video/mp4' } as any;
    };
    await runEndpointMedia(veo('video', { veo: { quality: saved } }), { prompt: 'A calm river', model: 'veo-3.1-lite', quality: asked }, { http, apiKey: 'k', preparePicture: async (item) => item });
    return calls.find((call) => call.url.endsWith('/videos') && call.method === 'POST')!.body.quality;
  };
  assert.equal(await sentQuality('720p', '1080p'), '1080p');
  assert.equal(await sentQuality('1080p', '720p'), undefined, '720p is the service default, so no field is sent');
  assert.equal(await sentQuality('1080p'), '1080p', 'no ask keeps the saved quality');
});
