/**
 * Sends one generation request to a custom endpoint and reads the answer (APP-398).
 *
 * Both request formats end up here as a mapping (see endpointMapping.ts). The
 * transport is passed in (`localHttp` in the app): a local or LAN address goes
 * through the desktop's local bridge, an internet address through the page's
 * fetch, which the desktop only lets through to hosts the user allowed.
 *
 * The key is only ever sent to the origin of the endpoint's own base URL. A
 * result link that points somewhere else is fetched without it.
 */
import { forgetJob } from './providerJobLedger.ts';
import { keepJob } from './paidJobs.ts';
import { endpointFormat, endpointMedia, endpointTakesAudio, fetchEndpointModels, isLocalHostName, validateEndpointBaseUrl, type CustomEndpoint } from './customEndpoints.ts';
import { readCustomVideoField, waitForCustomVideoJob, type CustomVideoJobState } from './customVideoEndpoint.ts';
import { OPENAI_MAPPINGS, renderBody, renderTemplate, type EndpointFormat, type EndpointMapping, type EndpointMedia } from './endpointMapping.ts';
import type { LocalHttpResult, RawBody } from './localLlmService.ts';
import {
  isVeoStudioHost, isVeoStudioOnline, veoStudioAspectRatios, veoStudioDurations, veoStudioInput, veoStudioMapping, veoStudioPicturePlan, veoStudioPictureSupport, veoStudioReply,
  VEO_STUDIO_UPLOAD_LIMIT, VEO_STUDIO_UPLOAD_PATH, VEO_STUDIO_UPLOAD_TYPES, type EndpointPicture, type PictureSupport, type VeoPicturePlan,
  cleanVeoOptions, veoStudioOptionFields, veoStudioOptionsProblem,
} from './veoStudioOnline.ts';
import { cancelVeoJob, veoStudioProbeNote } from './veoStudioAccount.ts';

export type EndpointHttp = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: unknown; rawBody?: RawBody; timeoutMs?: number }) => Promise<LocalHttpResult>;

export type EndpointInput = {
  prompt: string;
  model: string;
  system?: string;
  aspectRatio?: string;
  durationSeconds?: number;
  voice?: string;
  speed?: number;
  imageBase64?: string;
  imageMimeType?: string;
  /** A voice track (avatar clips): only a custom JSON video endpoint whose request has {{audioBase64}} takes one. */
  audioBase64?: string;
  audioMimeType?: string;
  /** A frame the clip should end on, and pictures that show who or what is in it. Only some services take them. */
  endImage?: EndpointPicture;
  references?: readonly EndpointPicture[];
  /** Video, VEO Studio online only: the size of this clip. It wins over the quality saved on the endpoint. */
  quality?: '720p' | '1080p';
};

export type EndpointRunOptions = {
  http: EndpointHttp;
  apiKey?: string;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (message: string) => void;
  /** Told once what a request carried, just before it is sent (see requestSummary). */
  onRequest?: (summary: string) => void;
  isCancelled?: () => boolean;
  /** Fits a picture to what the service accepts (type, size and, for frames, shape). The app's version draws on a canvas. */
  preparePicture?: (picture: EndpointPicture, wanted: { fitAspect?: string; exactSize?: string; maxBytes: number; types: readonly string[] }) => Promise<EndpointPicture>;
};

export type EndpointMediaResult = { base64: string; mimeType: string };

/**
 * One line that says what a request carried, so a dropped start frame shows at once (plan 52, step 2).
 * Built from the request as it is sent: `extra` holds the upload ids of a VEO Studio request, and a
 * custom JSON request has a picture only when its body names {{imageBase64}}.
 */
export const requestSummary = (endpoint: CustomEndpoint, request: EndpointInput, extra: Record<string, unknown> | undefined, mapping: EndpointMapping, form: boolean): string => {
  const veo = isVeoStudioOnline(endpoint);
  let start: string;
  let end = false;
  let references = 0;
  let mode = '';
  if (veo) {
    start = extra && (extra.image || extra.first_frame) ? 'yes' : 'no';
    end = Boolean(extra && extra.last_frame);
    references = Array.isArray(extra?.images) ? (extra!.images as unknown[]).length : 0;
    mode = typeof extra?.mode === 'string' ? extra.mode : '';
  } else if (!request.imageBase64) start = 'no';
  else if (form || (endpointFormat(endpoint) === 'json' && mapping.requestBody.includes('{{imageBase64}}'))) start = 'yes';
  else start = 'NO (this endpoint\'s request has no place for a picture)';
  return `${endpoint.label}: model ${request.model}${mode ? `, mode ${mode}` : ''}, start frame ${start}${end ? ', end frame yes' : ''}${references ? `, ${references} reference picture${references === 1 ? '' : 's'}` : ''}, prompt ${request.prompt.length} characters.`;
};

export const mappingFor = (endpoint: CustomEndpoint): EndpointMapping => {
  const media = endpointMedia(endpoint);
  if (endpointFormat(endpoint) === 'openai') {
    if (media === 'text') throw new Error('OpenAI-compatible text endpoints use the chat protocol.');
    if (isVeoStudioOnline(endpoint)) return veoStudioMapping(media);
    return OPENAI_MAPPINGS[media];
  }
  if (!endpoint.mapping) throw new Error(`${endpoint.label} has no request mapping. Edit it in Settings > AI providers.`);
  return endpoint.mapping;
};

/** What the picture of an OpenAI-compatible request may be. */
const OPENAI_PICTURE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];
const OPENAI_PICTURE_LIMIT = 20 * 1024 * 1024;

/** A multipart/form-data body, built here so it goes the same way through the local bridge and the page's fetch. */
export const buildMultipart = (
  fields: Record<string, unknown>,
  file: { field: string; filename: string; mimeType: string; base64: string },
  boundary = `----studio-endpoint-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
): RawBody => {
  const text = new TextEncoder();
  const parts: Uint8Array[] = Object.entries(fields).map(([name, value]) => text.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name.replace(/["\r\n]/g, '')}"\r\n\r\n${String(value)}\r\n`));
  parts.push(
    text.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.mimeType}\r\n\r\n`),
    Uint8Array.from(atob(file.base64), (character) => character.charCodeAt(0)),
    text.encode(`\r\n--${boundary}--\r\n`),
  );
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return { contentType: `multipart/form-data; boundary=${boundary}`, bytes };
};

/** Which pictures a model of the endpoint takes. */
export const endpointPictureSupport = (endpoint: CustomEndpoint, modelId?: string): PictureSupport => {
  const media = endpointMedia(endpoint);
  if (isVeoStudioOnline(endpoint)) return veoStudioPictureSupport(media, modelId);
  // OpenAI-compatible: one reference picture for an image (images/edits), one start picture for a clip (input_reference).
  if (endpointFormat(endpoint) === 'openai') return { startFrame: media === 'video', endFrame: false, references: media === 'image' ? 1 : 0 };
  const one = endpointFormat(endpoint) === 'json' && Boolean(endpoint.mapping?.requestBody.includes('{{imageBase64}}'));
  return { startFrame: one && media === 'video', endFrame: false, references: one && media !== 'video' ? 1 : 0 };
};

/** Whether the endpoint's request has a place for a start or reference picture. */
export const endpointTakesImage = (endpoint: CustomEndpoint, modelId?: string): boolean => {
  const support = endpointPictureSupport(endpoint, modelId);
  return support.startFrame || support.references > 0;
};

/** The lengths and shapes a video endpoint is offered with. */
export const endpointVideoShape = (endpoint: CustomEndpoint, modelId?: string, withReferences = false): { durations: number[]; fallbackDuration: number; aspectRatios: string[] } => {
  if (isVeoStudioOnline(endpoint)) {
    const lengths = veoStudioDurations(modelId, withReferences);
    return { durations: lengths, fallbackDuration: lengths[lengths.length - 1], aspectRatios: veoStudioAspectRatios('video') };
  }
  const mapping = endpointFormat(endpoint) === 'openai' ? OPENAI_MAPPINGS.video : endpoint.mapping;
  const durations = isVeoStudioHost(endpoint) ? veoStudioDurations(modelId, withReferences)
    : mapping?.durationOptions?.length ? [...new Set(mapping.durationOptions)].sort((a, b) => a - b) : [2, 3, 4, 5, 6, 8, 10];
  const fallbackDuration = durations.reduce((best, seconds) => (Math.abs(seconds - 5) < Math.abs(best - 5) ? seconds : best), durations[0]);
  return { durations, fallbackDuration, aspectRatios: endpointFormat(endpoint) === 'openai' ? ['16:9', '9:16'] : ['16:9', '9:16', '1:1'] };
};

export const endpointSize = (media: 'image' | 'video' | string, aspectRatio = '16:9'): string => {
  const [w, h] = aspectRatio.split(':').map(Number);
  const shape = !w || !h || w === h ? 'square' : w > h ? 'wide' : 'tall';
  if (media === 'video') return shape === 'tall' ? '720x1280' : '1280x720';
  return shape === 'square' ? '1024x1024' : shape === 'wide' ? '1536x1024' : '1024x1536';
};

export const endpointAuthHeaders = (mapping: Pick<EndpointMapping, 'authHeader'> | undefined, apiKey: string | undefined): Record<string, string> => {
  const key = (apiKey || '').trim();
  if (!key) return {};
  const header = mapping?.authHeader || 'Authorization';
  return { [header]: header.toLowerCase() === 'authorization' && !/\s/.test(key) ? `Bearer ${key}` : key };
};

/** A path from the mapping, kept on the endpoint's own server. */
export const resolveEndpointPath = (baseUrl: string, path: string): string => {
  const base = new URL(`${baseUrl.replace(/\/+$/, '')}/`);
  if (!path.trim() || path.startsWith('//')) throw new Error('Invalid endpoint path.');
  const target = new URL(path, base);
  if (target.origin !== base.origin || target.username || target.password) throw new Error('Endpoint paths must stay on the endpoint\'s own server.');
  return target.href;
};

/** Where to fetch a result link from, and whether the key may go with it. */
export const resolveResultUrl = (baseUrl: string, link: string): { url: string; sameServer: boolean } => {
  const base = new URL(`${baseUrl.replace(/\/+$/, '')}/`);
  const target = new URL(link, base);
  if (target.username || target.password) throw new Error('The result link carries a sign-in; it was not opened.');
  if (target.origin === base.origin) return { url: target.href, sameServer: true };
  const localTarget = isLocalHostName(target.hostname);
  if (localTarget && !isLocalHostName(base.hostname)) throw new Error('An internet endpoint answered with a link to this computer or network; it was not opened.');
  if (!localTarget && target.protocol !== 'https:') throw new Error('The result link is not https; it was not opened.');
  return { url: target.href, sameServer: false };
};

const withoutKey = (text: string, apiKey?: string) => (apiKey?.trim() ? text.split(apiKey.trim()).join('[key]') : text);

const fieldString = (value: unknown, path?: string): string => {
  if (!path) return '';
  const field = readCustomVideoField(value, path);
  return typeof field === 'string' || typeof field === 'number' ? String(field) : '';
};

const httpError = (endpoint: CustomEndpoint, result: LocalHttpResult, errorField: string | undefined, apiKey?: string): Error => {
  let message = '';
  try { message = fieldString(JSON.parse(result.text), errorField) || fieldString(JSON.parse(result.text), 'error.message') || fieldString(JSON.parse(result.text), 'error'); } catch { /* not JSON */ }
  const detail = withoutKey(message || result.text || '', apiKey).slice(0, 400);
  return new Error(`${endpoint.label} returned HTTP ${result.status}${detail ? `: ${detail}` : ''}`);
};

const parseJson = (endpoint: CustomEndpoint, result: LocalHttpResult, errorField: string | undefined, apiKey?: string): unknown => {
  if (!result.ok) throw httpError(endpoint, result, errorField, apiKey);
  try { return JSON.parse(result.text); }
  catch { throw new Error(`${endpoint.label} did not answer with JSON.`); }
};

const valuesFor = (endpoint: CustomEndpoint, input: EndpointInput): Record<string, string | number> => {
  const size = endpointSize(endpointMedia(endpoint), input.aspectRatio || '16:9');
  const [width, height] = size.split('x').map(Number);
  return {
    prompt: input.prompt,
    model: input.model,
    system: input.system || '',
    aspectRatio: input.aspectRatio || '16:9',
    size,
    width,
    height,
    durationSeconds: input.durationSeconds ?? 5,
    seconds: String(input.durationSeconds ?? 5),
    voice: input.voice || endpoint.voice || 'alloy',
    speed: input.speed ?? 1,
    imageBase64: input.imageBase64 || '',
    imageMimeType: input.imageMimeType || '',
    audioBase64: input.audioBase64 || '',
    audioMimeType: input.audioMimeType || '',
  };
};

/** Uploads the pictures of a VEO Studio request, one by one, and answers with the request fields that name them. */
const uploadPictures = async (endpoint: CustomEndpoint, mapping: EndpointMapping, plan: VeoPicturePlan, options: EndpointRunOptions): Promise<Record<string, unknown>> => {
  const checked = validateEndpointBaseUrl(endpoint.baseUrl);
  if (checked.ok === false) throw new Error(`${endpoint.label}: ${checked.error}`);
  // Every picture is prepared before the first one leaves, so a bad one sends nothing.
  const ready: EndpointPicture[] = [];
  for (const { picture, fitAspect } of plan.uploads) {
    const prepared = options.preparePicture ? await options.preparePicture(picture, { fitAspect, maxBytes: VEO_STUDIO_UPLOAD_LIMIT, types: VEO_STUDIO_UPLOAD_TYPES }) : picture;
    if (!VEO_STUDIO_UPLOAD_TYPES.includes(prepared.mimeType)) throw new Error(`${endpoint.label} takes PNG, JPG or WebP pictures, not ${prepared.mimeType}.`);
    if (Math.floor((prepared.base64.length * 3) / 4) > VEO_STUDIO_UPLOAD_LIMIT) throw new Error(`${endpoint.label} takes pictures up to 8 MB. Use a smaller one.`);
    ready.push(prepared);
  }
  const ids: string[] = [];
  for (const [index, picture] of ready.entries()) {
    if (options.isCancelled?.()) throw new Error('Cancelled.');
    options.onProgress?.(`Uploading picture ${index + 1} of ${ready.length} to ${endpoint.label}…`);
    const result = await options.http(resolveEndpointPath(checked.baseUrl, VEO_STUDIO_UPLOAD_PATH), {
      method: 'POST', headers: endpointAuthHeaders(mapping, options.apiKey), body: { image_base64: picture.base64 }, timeoutMs: 120000,
    });
    const id = fieldString(parseJson(endpoint, result, 'error', options.apiKey), 'id');
    if (!id) throw new Error(`${endpoint.label} did not answer the picture upload with an id.`);
    ids.push(id);
  }
  return plan.fields(ids);
};

/**
 * The OpenAI-compatible request with a picture: the same fields as without one, sent as a form with the file. An image
 * goes to images/edits as `image`; a clip stays on videos with `input_reference`, redrawn at the clip's own size.
 */
const openAiPictureRequest = async (endpoint: CustomEndpoint, mapping: EndpointMapping, input: EndpointInput, options: EndpointRunOptions): Promise<{ path: string; rawBody: RawBody }> => {
  const video = endpointMedia(endpoint) === 'video';
  const values = valuesFor(endpoint, input);
  const picture: EndpointPicture = { base64: input.imageBase64!.replace(/^data:[^;,]+;base64,/i, ''), mimeType: input.imageMimeType || 'image/png' };
  const ready = options.preparePicture
    ? await options.preparePicture(picture, { ...(video ? { exactSize: String(values.size) } : {}), maxBytes: OPENAI_PICTURE_LIMIT, types: OPENAI_PICTURE_TYPES })
    : picture;
  if (!OPENAI_PICTURE_TYPES.includes(ready.mimeType)) throw new Error(`${endpoint.label} takes PNG, JPG or WebP pictures, not ${ready.mimeType}.`);
  if (Math.floor((ready.base64.length * 3) / 4) > OPENAI_PICTURE_LIMIT) throw new Error(`${endpoint.label} takes pictures up to 20 MB. Use a smaller one.`);
  const extension = ready.mimeType === 'image/jpeg' ? 'jpg' : ready.mimeType.split('/')[1];
  return {
    path: video ? mapping.submitPath : 'images/edits',
    rawBody: buildMultipart(renderBody(mapping.requestBody, values) as Record<string, unknown>, { field: video ? 'input_reference' : 'image', filename: `reference.${extension}`, mimeType: ready.mimeType, base64: ready.base64 }),
  };
};

const submit = async (endpoint: CustomEndpoint, mapping: EndpointMapping, input: EndpointInput, options: EndpointRunOptions, extra?: Record<string, unknown>, form?: { path: string; rawBody: RawBody }) => {
  const checked = validateEndpointBaseUrl(endpoint.baseUrl);
  if (checked.ok === false) throw new Error(`${endpoint.label}: ${checked.error}`);
  if (!input.prompt.trim()) throw new Error('Enter a prompt.');
  const values = valuesFor(endpoint, input);
  const headers = endpointAuthHeaders(mapping, options.apiKey);
  const timeoutMs = (mapping.requestTimeoutSec || 300) * 1000;
  const result = await options.http(resolveEndpointPath(checked.baseUrl, renderTemplate(form?.path ?? mapping.submitPath, values)), form
    ? { method: 'POST', headers, rawBody: form.rawBody, timeoutMs }
    : { method: 'POST', headers, body: extra ? { ...(renderBody(mapping.requestBody, values) as Record<string, unknown>), ...extra } : renderBody(mapping.requestBody, values), timeoutMs });
  return { baseUrl: checked.baseUrl, values, headers, timeoutMs, result };
};

/** A custom JSON text endpoint: one request, one text answer. */
export const runEndpointText = async (endpoint: CustomEndpoint, input: EndpointInput, options: EndpointRunOptions): Promise<string> => {
  const mapping = mappingFor(endpoint);
  const sent = await submit(endpoint, mapping, input, options);
  const payload = parseJson(endpoint, sent.result, mapping.errorField, options.apiKey);
  const text = fieldString(payload, mapping.textField);
  if (!text) throw new Error(`${endpoint.label} answered without text in "${mapping.textField}". Check the text field in the endpoint's mapping.`);
  return text;
};

const sniffImage = (base64: string): string => {
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('UklGR')) return 'image/webp';
  if (base64.startsWith('R0lGOD')) return 'image/gif';
  return '';
};

const FALLBACK_MIME: Record<'image' | 'video' | 'audio', string> = { image: '', video: 'video/mp4', audio: 'audio/mpeg' };

const asMedia = (endpoint: CustomEndpoint, media: 'image' | 'video' | 'audio', base64: string, contentType?: string): EndpointMediaResult => {
  const embedded = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(base64);
  const data = embedded ? embedded[2] : base64;
  let mime = (embedded?.[1] || contentType || '').split(';')[0].trim().toLowerCase();
  if (!mime || mime === 'application/octet-stream' || mime === 'application/mp4' || mime === 'application/x-mp4') mime = media === 'image' ? sniffImage(data) : FALLBACK_MIME[media];
  if (!data || !mime.startsWith(`${media}/`)) throw new Error(`${endpoint.label} did not answer with ${media === 'audio' ? 'audio' : `a ${media}`}${mime ? ` (got ${mime})` : ''}.`);
  return { base64: data, mimeType: mime };
};

/** An image, video or voice endpoint: submit, wait for a queued job if there is one, then read or download the file. */
export const runEndpointMedia = async (endpoint: CustomEndpoint, input: EndpointInput, options: EndpointRunOptions): Promise<EndpointMediaResult> => {
  const media = endpointMedia(endpoint);
  if (media === 'text') throw new Error(`${endpoint.label} is a text endpoint.`);
  const mapping = mappingFor(endpoint);
  const veo = isVeoStudioOnline(endpoint);
  const referenceCount = input.references?.length || 0;
  if (!veo) {
    if (media === 'video' && endpointTakesAudio(endpoint) && !input.audioBase64) throw new Error(`${endpoint.label} needs a voice track. Add audio or voiceover text.`);
    if (input.audioBase64 && !endpointTakesAudio(endpoint)) throw new Error(`${endpoint.label} does not take audio. Remove it, or pick another model.`);
    if (input.endImage) throw new Error(`${endpoint.label} does not take an end frame. Remove it, or pick another model.`);
    if (referenceCount > 1) throw new Error(`${endpoint.label} takes one reference picture. Remove the others, or pick another model.`);
    if (referenceCount && media === 'video' && endpointFormat(endpoint) === 'openai') throw new Error(`${endpoint.label} takes a start picture, not reference pictures. Use it as the start frame, or remove it.`);
    if (referenceCount && input.imageBase64) throw new Error(`${endpoint.label} takes one picture. Remove the start frame or the reference.`);
    if ((input.imageBase64 || referenceCount) && !endpointTakesImage(endpoint)) throw new Error(`${endpoint.label} does not take a reference picture. Remove it, or pick another model.`);
  }
  // A custom JSON endpoint has one picture slot: a single reference fills it.
  const single = !veo && referenceCount && !input.imageBase64 ? { ...input, imageBase64: input.references![0].base64, imageMimeType: input.references![0].mimeType } : input;
  const request = veo ? veoStudioInput(endpoint, media, input) : single;
  if (!request.prompt.trim()) throw new Error('Enter a prompt.');
  const pictures = veo ? veoStudioPicturePlan(media, request.model, request.aspectRatio || '16:9', request) : undefined;
  // The options the endpoint keeps are checked before anything is uploaded, then sent only where the model or voice takes them.
  const veoOptions = veo ? { ...cleanVeoOptions(endpoint.veo), ...(input.quality ? { quality: input.quality } : {}) } : undefined;
  const optionsProblem = veoOptions ? veoStudioOptionsProblem(veoOptions) : null;
  if (optionsProblem) throw new Error(`${endpoint.label}: ${optionsProblem}`);
  const pictureFields = pictures?.uploads.length ? await uploadPictures(endpoint, mapping, pictures, options) : undefined;
  const extra = veoOptions
    ? { ...(pictureFields || {}), ...veoStudioOptionFields(media as Exclude<EndpointMedia, 'text'>, request.model, pictures?.mode, veoOptions, request.voice) }
    : pictureFields;
  const form = !veo && endpointFormat(endpoint) === 'openai' && media !== 'audio' && request.imageBase64
    ? await openAiPictureRequest(endpoint, mapping, request, options)
    : undefined;
  options.onProgress?.(`Sending to ${endpoint.label}…`);
  options.onRequest?.(requestSummary(endpoint, request, extra, mapping, Boolean(form)));
  const sent = await submit(endpoint, mapping, request, options, extra, form);
  if (sent.result.base64) {
    if (!sent.result.ok) throw new Error(`${endpoint.label} returned HTTP ${sent.result.status}.`);
    return asMedia(endpoint, media, sent.result.base64, sent.result.contentType);
  }

  const readState = (reply: unknown, previousId?: string): CustomVideoJobState => {
    const payload = veo ? veoStudioReply(media, reply) : reply;
    const id = fieldString(payload, mapping.jobIdField) || previousId;
    const status = fieldString(payload, mapping.statusField).toLowerCase();
    const link = fieldString(payload, mapping.resultUrlField);
    const base64 = fieldString(payload, mapping.base64Field);
    const message = fieldString(payload, mapping.errorField);
    const listed = (values: string[] | undefined, fallback: string[]) => (values?.length ? values : fallback).some((value) => value.toLowerCase() === status);
    if (status && listed(mapping.failureValues, ['failed', 'error', 'cancelled'])) return { status: 'failed', id, message: message || `${endpoint.label} reported the job as ${status}.` };
    const complete = Boolean(status) && listed(mapping.completeValues, ['complete', 'completed', 'succeeded', 'success']);
    if (link || base64) return { status: 'complete', id, videoUrl: link, videoBase64: base64 };
    if (complete && mapping.downloadPath && id) return { status: 'complete', id, videoUrl: renderTemplate(mapping.downloadPath, { ...sent.values, jobId: encodeURIComponent(id) }) };
    if (complete || !mapping.statusPath || !id) throw new Error(message || `${endpoint.label} answered without a result. Check the response fields in the endpoint's mapping.`);
    return { status: 'pending', id, message: status ? `${endpoint.label}: ${status}` : undefined };
  };

  let state = readState(parseJson(endpoint, sent.result, mapping.errorField, options.apiKey));
  if (state.status === 'failed') throw new Error(state.message);
  let keptKey = '';
  if (state.status === 'pending') {
    const kept = state.id ? keepJob({ provider: 'endpoint', id: state.id, model: endpoint.id, media, label: request.prompt, statusUrl: resolveEndpointPath(sent.baseUrl, renderTemplate(mapping.statusPath!, { ...sent.values, jobId: encodeURIComponent(state.id) })) }) : null;
    keptKey = kept ? `endpoint:${state.id}` : '';
    try {
    state = await waitForCustomVideoJob(state, async (id) => {
      const url = resolveEndpointPath(sent.baseUrl, renderTemplate(mapping.statusPath!, { ...sent.values, jobId: encodeURIComponent(id) }));
      const response = await options.http(url, { headers: sent.headers, timeoutMs: sent.timeoutMs });
      if (response.base64) {
        if (!response.ok) throw new Error(`${endpoint.label} returned HTTP ${response.status}.`);
        return { status: 'complete', id, videoBase64: `data:${response.contentType?.split(';')[0] || FALLBACK_MIME[media]};base64,${response.base64}` };
      }
      return readState(parseJson(endpoint, response, mapping.errorField, options.apiKey), id);
    }, { maxPolls: mapping.maxPolls, intervalMs: mapping.pollIntervalMs, sleep: options.sleep, onProgress: options.onProgress, isCancelled: options.isCancelled });
    } catch (error) {
      // A VEO Studio job the user cancelled is cancelled on the server too. The server refuses a job that already runs; that is not an error here.
      if (veo && media !== 'audio' && options.isCancelled?.() && state.id) {
        await cancelVeoJob(sent.baseUrl, media === 'video' ? 'videos' : 'images', state.id, sent.headers, options.http).catch(() => false);
      }
      throw error;
    } finally {
      kept?.stop();
    }
  }
  if (state.videoBase64) {
    if (keptKey) forgetJob(keptKey);
    return asMedia(endpoint, media, state.videoBase64);
  }

  const target = resolveResultUrl(sent.baseUrl, state.videoUrl!);
  options.onProgress?.(`Downloading from ${endpoint.label}…`);
  const downloaded = await options.http(target.url, { headers: target.sameServer ? sent.headers : {}, timeoutMs: 300000 });
  // The host is named (never the signed link): a result on a host the desktop app does not allow fails here.
  if (!downloaded.ok) throw new Error(`${endpoint.label}: the download from ${new URL(target.url).hostname} returned HTTP ${downloaded.status}${downloaded.text ? `: ${withoutKey(downloaded.text, options.apiKey).slice(0, 160)}` : ''}.`);
  if (!downloaded.base64) throw new Error(`${endpoint.label}: the download did not return a media file.`);
  if (keptKey) forgetJob(keptKey);
  return asMedia(endpoint, media, downloaded.base64, downloaded.contentType);
};

export type EndpointProbeResult = { ok: boolean; message: string };

/**
 * The Test button of an endpoint. It sends no prompt: an OpenAI-compatible endpoint is asked for its model list,
 * a custom JSON one only whether its server answers. Neither proves that generation works, and the message says so.
 */
export const probeEndpoint = async (
  target: { baseUrl: string; format: EndpointFormat; media?: EndpointMedia; mapping?: Pick<EndpointMapping, 'authHeader'>; apiKey?: string },
  deps: { http: EndpointHttp; fetchFn?: typeof fetch },
): Promise<EndpointProbeResult> => {
  const checked = validateEndpointBaseUrl(target.baseUrl);
  if (checked.ok === false) return { ok: false, message: checked.error };
  const apiKey = (target.apiKey || '').trim();
  if (target.format === 'openai') {
    const result = await fetchEndpointModels({ baseUrl: checked.baseUrl, apiKey }, deps.fetchFn);
    if (result.ok === false) return { ok: false, message: withoutKey(result.error, apiKey) };
    // VEO Studio also answers its account and, for voices, its voice list: those are checked here, still with no prompt.
    const note = isVeoStudioOnline({ baseUrl: checked.baseUrl, format: 'openai' })
      ? ` ${await veoStudioProbeNote(target.media ?? '', checked.baseUrl, endpointAuthHeaders(target.mapping, apiKey), deps.http)}`
      : '';
    return { ok: true, message: `The server listed ${result.models.length} model${result.models.length === 1 ? '' : 's'}. No prompt was sent.${note}` };
  }
  try {
    const result = await deps.http(checked.baseUrl, { method: 'GET', headers: endpointAuthHeaders(target.mapping, apiKey), timeoutMs: 8000 });
    if (result.status === 401 || result.status === 403) return { ok: false, message: `The server refused the key (HTTP ${result.status}).` };
    return { ok: true, message: `The server answered (HTTP ${result.status}). No prompt was sent, so generation is not proven.` };
  } catch (error) {
    return { ok: false, message: withoutKey(error instanceof Error ? error.message : String(error), apiKey) };
  }
};
