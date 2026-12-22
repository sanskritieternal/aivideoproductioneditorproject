import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEndpointRecords, listEndpointChoices, type CustomEndpoint } from './customEndpoints.ts';
import { cropToShape } from './endpointPicture.ts';
import { mappingFor, runEndpointMedia, endpointPictureSupport, endpointTakesImage, endpointVideoShape, type EndpointHttp } from './endpointRunner.ts';
import { mappingProblem, OPENAI_MAPPINGS, type EndpointMedia } from './endpointMapping.ts';
import { isVeoStudioOnline, veoStudioInput, veoStudioMapping } from './veoStudioOnline.ts';

// What Fetch models saved for every type on the owner's machine.
const ALL = ['omni-10', 'veo-3.1-lite', 'nano-banana-3', 'nano-banana-2.1', 'nano-banana-lite'].map((id) => ({ id, label: id }));
const saved = (media: EndpointMedia, extra: Partial<CustomEndpoint> = {}): CustomEndpoint => ({
  id: `ep-veo-${media}`, label: `veo ${media}`, baseUrl: 'https://api.veostudio.net/v1', models: ALL, ...(media === 'text' ? {} : { media }), ...extra,
});
const storageWith = (endpoints: CustomEndpoint[]) => ({ getItem: () => JSON.stringify(endpoints), setItem: () => {}, removeItem: () => {} });

test('only an OpenAI-compatible endpoint on the VEO Studio address is treated as VEO Studio', () => {
  assert.ok(isVeoStudioOnline(saved('image')));
  assert.ok(!isVeoStudioOnline({ baseUrl: 'https://api.example.com/v1' }));
  assert.ok(!isVeoStudioOnline({ baseUrl: 'https://api.veostudio.net.example.com/v1' }));
  assert.ok(!isVeoStudioOnline(saved('image', { format: 'json' })));
  assert.equal(mappingFor(saved('image', { baseUrl: 'https://api.example.com/v1' })), OPENAI_MAPPINGS.image);
});

test('each saved endpoint offers only the models of its kind, and text offers none', () => {
  const storage = storageWith(['text', 'image', 'video', 'audio'].map((media) => saved(media as EndpointMedia)));
  const ids = (media: EndpointMedia) => listEndpointChoices(media, storage).map((choice) => choice.modelId);
  assert.deepEqual(ids('text'), []);
  assert.deepEqual(ids('image'), ['nano-banana-3', 'nano-banana-2.1', 'nano-banana-lite']);
  assert.deepEqual(ids('video'), ['veo-3.1-lite', 'omni-10']);
  assert.deepEqual(ids('audio'), ['voiceover']);
  assert.deepEqual(buildEndpointRecords(saved('text')), []);
});

test('the mappings are valid and lengths follow the model', () => {
  for (const media of ['image', 'video', 'audio'] as const) assert.equal(mappingProblem(veoStudioMapping(media), media), null);
  assert.deepEqual(endpointVideoShape(saved('video'), 'omni-10').durations, [10]);
  assert.deepEqual(endpointVideoShape(saved('video'), 'veo-3.1-lite').durations, [4, 6, 8]);
  assert.deepEqual(endpointVideoShape(saved('video'), 'veo-3.1-lite').aspectRatios, ['16:9', '9:16']);
});

test('a request is fitted to what the API accepts', () => {
  const video = veoStudioInput({}, 'video', { prompt: 'x', model: 'nano-banana-3', aspectRatio: '1:1', durationSeconds: 5 });
  assert.deepEqual([video.model, video.aspectRatio, video.durationSeconds], ['veo-3.1-lite', '16:9', 4]);
  assert.equal(veoStudioInput({}, 'video', { prompt: 'x', model: 'omni-10', aspectRatio: '9:16', durationSeconds: 4 }).durationSeconds, 10);
  assert.equal(veoStudioInput({}, 'image', { prompt: 'x', model: 'nano-banana-lite', aspectRatio: '21:9' }).aspectRatio, '16:9');
  const text = 'A line that is long enough to be read aloud.';
  assert.equal(veoStudioInput({}, 'audio', { prompt: text, model: 'voiceover', voice: 'en-US-AriaNeural' }).voice, 'en-us-andrew');
  assert.equal(veoStudioInput({}, 'audio', { prompt: text, model: 'voiceover', voice: 'en-gb-sonia' }).voice, 'en-gb-sonia');
  // Premium and Standard ids are one word (APP-597); a capitalised or underscored name is another engine's.
  for (const voice of ['grace', 'heart', 'alloy', 'zh-cn-liaoning-xiaobei']) assert.equal(veoStudioInput({}, 'audio', { prompt: text, model: 'voiceover', voice }).voice, voice);
  for (const voice of ['Kore', 'af_heart', 'Microsoft Zira Desktop']) assert.equal(veoStudioInput({ voice: 'grace' }, 'audio', { prompt: text, model: 'voiceover', voice }).voice, 'grace');
  assert.equal(veoStudioInput({ veo: { voiceType: 'premium' } }, 'audio', { prompt: text, model: 'voiceover' }).voice, 'grace');
  assert.throws(() => veoStudioInput({}, 'audio', { prompt: 'Too short.', model: 'voiceover' }), /20 characters/);
});

const reply = (value: unknown, status = 200) => ({ ok: status < 400, status, text: JSON.stringify(value), contentType: 'application/json' });

test('an endpoint saved as OpenAI-compatible sends VEO Studio requests and follows the job', async () => {
  for (const wrapped of [true, false]) {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    const item = { id: 'job-1', status: 'queued', error: null, download_url: null };
    const http: EndpointHttp = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body });
      if (init.method === 'POST') return reply(wrapped ? { success: true, image: item } : { success: true, ...item });
      if (url.endsWith('/images/job-1')) return reply({ success: true, image: { ...item, status: 'completed', download_url: 'https://files.example.com/a.png?sig=1' } });
      return { ok: true, status: 200, text: '', base64: 'iVBORw0KGgoAAAA', contentType: 'image/png' };
    };
    const result = await runEndpointMedia(saved('image'), { prompt: 'A calm river', model: 'nano-banana-3', aspectRatio: '16:9' }, { http, apiKey: 'k', sleep: async () => {} });
    assert.equal(result.mimeType, 'image/png');
    assert.equal(calls[0].url, 'https://api.veostudio.net/v1/images');
    assert.deepEqual(calls[0].body, { prompt: 'A calm river', model: 'nano-banana-3', aspect_ratio: '16:9' });
  }
});

test('a failed job, a refused request and a blocked download say why', async () => {
  const run = (http: EndpointHttp) => runEndpointMedia(saved('video'), { prompt: 'A calm river', model: 'veo-3.1-lite' }, { http, apiKey: 'secret-key', sleep: async () => {} });
  await assert.rejects(run(async () => reply({ success: true, video: { id: 'j', status: 'failed', error: 'The safety filter refused it.' } })), /safety filter/);
  await assert.rejects(run(async () => reply({ success: false, error: 'Daily limit reached', errorCode: 'DAILY_LIMIT_REACHED' }, 429)), /HTTP 429: Daily limit reached/);
  await assert.rejects(run(async (_url, init = {}) => (init.method === 'POST'
    ? reply({ success: true, video: { id: 'j', status: 'completed', download_url: 'https://store.example.com/v.mp4?sig=abc' } })
    : { ok: false, status: 502, text: 'Remote host is not allowed by the desktop request bridge.' })), (error: Error) => /store\.example\.com returned HTTP 502/.test(error.message) && !error.message.includes('sig=abc'));
});

const picture = (name: string) => ({ base64: `iVBORw0KGgo${name}`, mimeType: 'image/png', name });

const recorder = (media: 'image' | 'video') => {
  const calls: Array<{ url: string; body: any }> = [];
  let uploads = 0;
  const http: EndpointHttp = async (url, init = {}) => {
    calls.push({ url, body: init.body });
    if (url.endsWith('/uploads')) return reply({ success: true, id: `up-${++uploads}.jpg`, expires_in_hours: 24 }, 201);
    if (init.method === 'POST') return reply({ success: true, [media]: { id: 'j', status: 'completed', download_url: 'https://api.veostudio.net/v1/files/out' } });
    return { ok: true, status: 200, text: '', base64: media === 'image' ? 'iVBORw0KGgoAAAA' : 'AAAA', contentType: media === 'image' ? 'image/png' : 'video/mp4' };
  };
  return { calls, http };
};

test('which pictures each model takes', () => {
  assert.deepEqual(endpointPictureSupport(saved('video'), 'veo-3.1-lite'), { startFrame: true, endFrame: true, references: 3 });
  assert.deepEqual(endpointPictureSupport(saved('video'), 'omni-10'), { startFrame: true, endFrame: false, references: 10 });
  assert.deepEqual(endpointPictureSupport(saved('image'), 'nano-banana-3'), { startFrame: false, endFrame: false, references: 5 });
  assert.equal(endpointTakesImage(saved('audio'), 'voiceover'), false);
  // Any other OpenAI-compatible server takes one picture for an image; a custom JSON one only where its body has a place.
  assert.equal(endpointPictureSupport(saved('image', { baseUrl: 'https://api.example.com/v1' })).references, 1);
  assert.equal(endpointTakesImage(saved('image', { baseUrl: 'https://api.example.com/v1', format: 'json', mapping: { submitPath: 'g', requestBody: '{}' } })), false);
  assert.ok(buildEndpointRecords(saved('video'))[0].tasks.includes('image-to-video'));
});

test('a start frame, two frames and reference pictures are uploaded and named in the request', async () => {
  const run = async (input: object) => {
    const { calls, http } = recorder('video');
    const fitted: Array<string | undefined> = [];
    await runEndpointMedia(saved('video'), { prompt: 'A calm river', model: 'veo-3.1-lite', aspectRatio: '9:16', durationSeconds: 4, ...input }, { http, apiKey: 'k', preparePicture: async (item, wanted) => { fitted.push(wanted.fitAspect); return item; } });
    return { uploads: calls.filter((call) => call.url === 'https://api.veostudio.net/v1/uploads'), body: calls.find((call) => call.url.endsWith('/videos'))!.body, fitted };
  };
  const one = await run({ imageBase64: 'iVBORw0KGgoA', imageMimeType: 'image/png' });
  assert.deepEqual(one.uploads[0].body, { image_base64: 'iVBORw0KGgoA' });
  assert.deepEqual([one.body.image, one.body.duration, one.fitted], ['up-1.jpg', 4, ['9:16']]);
  const two = await run({ imageBase64: 'iVBORw0KGgoA', imageMimeType: 'image/png', endImage: picture('end') });
  assert.deepEqual([two.body.first_frame, two.body.last_frame, two.body.image], ['up-1.jpg', 'up-2.jpg', undefined]);
  const refs = await run({ references: [picture('Zara'), picture('Momo')] });
  assert.deepEqual([refs.body.images, refs.body.image_names, refs.body.duration, refs.fitted], [['up-1.jpg', 'up-2.jpg'], ['Zara', 'Momo'], 8, [undefined, undefined]]);
  assert.equal((await run({})).uploads.length, 0);
});

test('an image request carries up to five reference pictures', async () => {
  const { calls, http } = recorder('image');
  await runEndpointMedia(saved('image'), { prompt: 'The same woman at night', model: 'nano-banana-3', references: [picture('a'), picture('b')] }, { http, apiKey: 'k' });
  assert.deepEqual(calls.find((call) => call.url.endsWith('/images'))!.body.images, ['up-1.jpg', 'up-2.jpg']);
});

test('combinations the API has no mode for are refused before anything is sent', async () => {
  const refused = async (media: 'image' | 'video', model: string, input: object, message: RegExp) => {
    const { calls, http } = recorder(media);
    await assert.rejects(runEndpointMedia(saved(media), { prompt: 'A calm river', model, ...input }, { http, apiKey: 'k' }), message);
    assert.equal(calls.length, 0);
  };
  const start = { imageBase64: 'iVBORw0KGgoA', imageMimeType: 'image/png' };
  await refused('video', 'veo-3.1-lite', { endImage: picture('end') }, /needs a start frame/);
  await refused('video', 'omni-10', { ...start, endImage: picture('end') }, /takes no end frame/);
  await refused('video', 'veo-3.1-lite', { ...start, references: [picture('a')] }, /not both/);
  await refused('video', 'veo-3.1-lite', { references: ['a', 'b', 'c', 'd'].map(picture) }, /at most 3/);
  await refused('image', 'nano-banana-3', { references: ['a', 'b', 'c', 'd', 'e', 'f'].map(picture) }, /at most 5/);
  await refused('video', 'veo-3.1-lite', { imageBase64: 'R0lGODlh', imageMimeType: 'image/gif' }, /PNG, JPG or WebP/);
});

test('a refused upload stops the request', async () => {
  const calls: string[] = [];
  await assert.rejects(runEndpointMedia(saved('video'), { prompt: 'A calm river', model: 'veo-3.1-lite', imageBase64: 'iVBORw0KGgoA', imageMimeType: 'image/png' },
    { apiKey: 'k', http: async (url) => { calls.push(url); return reply({ success: false, error: 'The picture is over 8 MB.', errorCode: 'FILE_TOO_LARGE' }, 400); } }), /over 8 MB/);
  assert.deepEqual(calls, ['https://api.veostudio.net/v1/uploads']);
});

test('a frame is cut to the clip shape from the middle, and one that fits is left alone', () => {
  assert.deepEqual(cropToShape(1000, 1000, '16:9'), { x: 0, y: 219, width: 1000, height: 563 });
  assert.deepEqual(cropToShape(1920, 1080, '9:16'), { x: 656, y: 0, width: 608, height: 1080 });
  assert.equal(cropToShape(1376, 768, '16:9'), null);
  assert.equal(cropToShape(1280, 720, '16:9'), null);
});

test('a custom JSON endpoint on the VEO Studio host still gets the service\'s lengths: Omni 10 is 10 seconds only (APP-493)', () => {
  const json = saved('video', { format: 'json', mapping: { submitPath: 'videos', requestBody: '{"prompt":"{{prompt}}"}', durationOptions: [4, 6, 8] } });
  assert.deepEqual(endpointVideoShape(json, 'omni-10').durations, [10]);
  assert.equal(endpointVideoShape(json, 'omni-10').fallbackDuration, 10);
  assert.deepEqual(endpointVideoShape(json, 'veo-3.1-lite').durations, [4, 6, 8]);
  // Other hosts keep the lengths of their own mapping.
  const other = { ...json, baseUrl: 'https://api.example.com/v1', mapping: { ...json.mapping!, durationOptions: [3, 7] } };
  assert.deepEqual(endpointVideoShape(other, 'omni-10').durations, [3, 7]);
});
