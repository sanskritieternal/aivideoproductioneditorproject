/**
 * VEO Studio's online API (https://veostudio.net/docs/api), used through a custom
 * endpoint (APP-415). Its address answers an OpenAI-style model list but not
 * OpenAI-style generation requests, so an endpoint saved as "OpenAI-compatible"
 * with that address is sent VEO Studio's own requests instead, and offers only the
 * models of its kind. Nothing saved is rewritten, and a Custom JSON endpoint is
 * left exactly as typed.
 *
 * Pictures (start and end frames, reference pictures) are uploaded first with
 * `POST /uploads`, and the request then carries their ids (APP-417). The options
 * a saved endpoint keeps (quality, auto rewrite, thinking, voice type, speed and
 * instructions) are added to the request only where the model or voice takes them.
 *
 * This is not the VEO Studio desktop app's local API Engine (veoStudioVideo.ts).
 *
 * Pure code (no browser, no app state), so it runs under node's test runner.
 */
import type { CustomEndpoint, CustomEndpointModel } from './customEndpoints.ts';
import type { EndpointMapping, EndpointMedia } from './endpointMapping.ts';

export const VEO_STUDIO_ONLINE_HOST = 'api.veostudio.net';

export const isVeoStudioOnline = (endpoint: Pick<CustomEndpoint, 'baseUrl' | 'format'>): boolean => {
  if ((endpoint.format || 'openai') !== 'openai') return false;
  try { return new URL(endpoint.baseUrl).hostname.toLowerCase() === VEO_STUDIO_ONLINE_HOST; } catch { return false; }
};

/**
 * An endpoint on the VEO Studio host in any format. A custom JSON endpoint on that host keeps its own request, but the lengths
 * a model takes are the service's (Omni 10 makes 10 second clips only), whatever lengths the mapping lists (APP-493).
 */
export const isVeoStudioHost = (endpoint: Pick<CustomEndpoint, 'baseUrl'>): boolean => {
  try { return new URL(endpoint.baseUrl).hostname.toLowerCase() === VEO_STUDIO_ONLINE_HOST; } catch { return false; }
};

type FileMedia = Exclude<EndpointMedia, 'text'>;

/** The first model of a kind is the one used when a picker holds a model of another kind. */
const MODELS: Record<FileMedia, CustomEndpointModel[]> = {
  image: [
    { id: 'nano-banana-3', label: 'Nano Banana 3' },
    { id: 'nano-banana-2.1', label: 'Nano Banana 2.1' },
    { id: 'nano-banana-lite', label: 'Nano Banana Lite' },
  ],
  video: [
    { id: 'veo-3.1-lite', label: 'Veo 3.1 Lite' },
    { id: 'omni-10', label: 'Omni 10' },
  ],
  // The voice API has no models; the voice is a setting of the request.
  audio: [{ id: 'voiceover', label: 'Voiceover' }],
};

/** The saved models that fit the endpoint's kind, or the documented ones when none of them does. VEO Studio has no text API. */
export const veoStudioModels = (media: EndpointMedia, saved: readonly CustomEndpointModel[]): CustomEndpointModel[] => {
  if (media === 'text') return [];
  const fitting = MODELS[media].filter((model) => saved.some((item) => item.id === model.id));
  return fitting.length ? fitting : MODELS[media];
};

const REPLY_KEY: Record<FileMedia, string> = { image: 'image', video: 'video', audio: 'voiceover' };
const PATH: Record<FileMedia, string> = { image: 'images', video: 'videos', audio: 'voiceovers' };
const BODY: Record<FileMedia, string> = {
  image: '{"prompt":"{{prompt}}","model":"{{model}}","aspect_ratio":"{{aspectRatio}}"}',
  video: '{"prompt":"{{prompt}}","model":"{{model}}","aspect_ratio":"{{aspectRatio}}","duration":"{{durationSeconds}}"}',
  audio: '{"text":"{{prompt}}","voice":"{{voice}}"}',
};
const POLLING: Record<FileMedia, { pollIntervalMs: number; maxPolls: number }> = {
  image: { pollIntervalMs: 3000, maxPolls: 100 },
  video: { pollIntervalMs: 5000, maxPolls: 180 },
  audio: { pollIntervalMs: 3000, maxPolls: 200 },
};

export const veoStudioMapping = (media: FileMedia): EndpointMapping => {
  const key = REPLY_KEY[media];
  return {
    submitPath: PATH[media],
    requestBody: BODY[media],
    jobIdField: `${key}.id`,
    statusField: `${key}.status`,
    statusPath: `${PATH[media]}/{{jobId}}`,
    resultUrlField: `${key}.download_url`,
    errorField: `${key}.error`,
    completeValues: ['completed'],
    failureValues: ['failed', 'canceled', 'expired'],
    ...POLLING[media],
  };
};

/** The docs show no reply for creating an image or a voiceover, so a reply without the wrapper is read as the item itself. */
export const veoStudioReply = (media: FileMedia, payload: unknown): unknown => {
  const key = REPLY_KEY[media];
  const reply = payload as Record<string, unknown> | null;
  return reply && typeof reply === 'object' && !reply[key] && typeof reply.id === 'string' ? { [key]: reply } : payload;
};

/** Clip lengths of a video model. Veo 3.1 Lite renders reference pictures at 8 seconds only. */
export const veoStudioDurations = (modelId: string | undefined, withReferences = false): number[] => (modelId === 'omni-10' ? [10] : withReferences ? [8] : [4, 6, 8]);

/** The options a saved VEO Studio endpoint keeps. Each one is sent only where the API takes it (see veoStudioOptionFields). */
export type VeoStudioOptions = {
  /** Video. 1080p is for Veo 3.1 Lite only, and needs a plan that allows it. */
  quality?: '720p' | '1080p';
  /** Video. Rewords a prompt the safety filter refused, and retries. */
  autoRewrite?: boolean;
  /** Image. Only Nano Banana 2.1 takes thinking levels. */
  thinking?: 'low' | 'medium' | 'high';
  /** Voice. Left out, the type follows from the voice. */
  voiceType?: 'premium' | 'global' | 'standard';
  /** Voice. Global and standard voices only: 0.5 to 2. */
  speed?: number;
  /** Voice. Premium voices only: up to 400 characters. */
  instructions?: string;
};

export const VEO_QUALITIES: readonly string[] = ['720p', '1080p'];
export const VEO_THINKING_LEVELS: readonly string[] = ['low', 'medium', 'high'];
export const VEO_VOICE_TYPES: readonly string[] = ['premium', 'global', 'standard'];
export const VEO_SPEED_RANGE = { min: 0.5, max: 2 } as const;
export const VEO_INSTRUCTIONS_MAX = 400;

/** Keeps only the known, filled-in options of a saved endpoint. */
export const cleanVeoOptions = (raw: unknown): VeoStudioOptions => {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const options: VeoStudioOptions = {};
  if (VEO_QUALITIES.includes(String(source.quality))) options.quality = source.quality as VeoStudioOptions['quality'];
  if (source.autoRewrite === true) options.autoRewrite = true;
  if (VEO_THINKING_LEVELS.includes(String(source.thinking))) options.thinking = source.thinking as VeoStudioOptions['thinking'];
  if (VEO_VOICE_TYPES.includes(String(source.voiceType))) options.voiceType = source.voiceType as VeoStudioOptions['voiceType'];
  if (typeof source.speed === 'number' && Number.isFinite(source.speed)) options.speed = source.speed;
  if (typeof source.instructions === 'string' && source.instructions.trim()) options.instructions = source.instructions.trim();
  return options;
};

/** Why a saved option cannot be used, or null. Options that a model or voice does not take are skipped, not refused. */
export const veoStudioOptionsProblem = (options: VeoStudioOptions): string | null => {
  if (options.speed !== undefined && (options.speed < VEO_SPEED_RANGE.min || options.speed > VEO_SPEED_RANGE.max)) return 'Voice speed must be between 0.5 and 2.';
  if (options.instructions && options.instructions.length > VEO_INSTRUCTIONS_MAX) return `Voice instructions can be up to ${VEO_INSTRUCTIONS_MAX} characters.`;
  if ((options.speed !== undefined || options.instructions) && !options.voiceType) return 'Pick the voice type before setting a speed or instructions.';
  return null;
};

/** The request fields a saved option adds for this model, voice and mode. */
export const veoStudioOptionFields = (media: FileMedia, model: string, mode: string | undefined, options: VeoStudioOptions, voice?: string): Record<string, unknown> => {
  const fields: Record<string, unknown> = {};
  if (media === 'video') {
    if (mode) fields.mode = mode;
    if (options.quality === '1080p' && model === 'veo-3.1-lite') fields.quality = '1080p';
    if (options.autoRewrite) fields.auto_rewrite = true;
  }
  if (media === 'image' && options.thinking && model === 'nano-banana-2.1') fields.thinking = options.thinking;
  // A voice of another type than the saved one goes without the type and its settings: the service takes the type from the voice.
  const otherType = Boolean(voice && options.voiceType && isGlobalVoiceId(voice) !== (options.voiceType === 'global'));
  if (media === 'audio' && !otherType) {
    if (options.voiceType) fields.type = options.voiceType;
    if (options.voiceType && options.voiceType !== 'premium' && options.speed !== undefined) fields.speed = options.speed;
    if (options.voiceType === 'premium' && options.instructions) fields.instructions = options.instructions;
  }
  return fields;
};

export type PictureSupport = { startFrame: boolean; endFrame: boolean; references: number };

/** Which pictures a model takes. */
export const veoStudioPictureSupport = (media: EndpointMedia, modelId: string | undefined): PictureSupport => {
  if (media === 'image') return { startFrame: false, endFrame: false, references: 5 };
  if (media !== 'video') return { startFrame: false, endFrame: false, references: 0 };
  return modelId === 'omni-10' ? { startFrame: true, endFrame: false, references: 10 } : { startFrame: true, endFrame: true, references: 3 };
};

export type EndpointPicture = { base64: string; mimeType: string; name?: string };
export type VeoPictureInput = { imageBase64?: string; imageMimeType?: string; endImage?: EndpointPicture; references?: readonly EndpointPicture[] };
export type VeoPicturePlan = {
  /** In upload order. `fitAspect` is set for frames: the API wants them in the clip's own shape. */
  uploads: Array<{ picture: EndpointPicture; fitAspect?: string }>;
  /** The fields of the request, from the ids the uploads answered with. */
  fields: (ids: readonly string[]) => Record<string, unknown>;
  /** The video mode the request is in (text_to_video, image_to_video, first_last_frame or ingredients). Left out for images and voices. */
  mode?: string;
};

/** Decides which pictures go with a request, and refuses a combination the API has no mode for, before anything is uploaded. */
export const veoStudioPicturePlan = (media: FileMedia, model: string, aspectRatio: string, input: VeoPictureInput): VeoPicturePlan => {
  const support = veoStudioPictureSupport(media, model);
  const label = MODELS[media].find((item) => item.id === model)?.label || model;
  const first = input.imageBase64 ? { base64: input.imageBase64, mimeType: input.imageMimeType || 'image/png' } : undefined;
  const references = (input.references || []).filter((picture) => picture.base64);
  const tooMany = (count: number) => { if (count > support.references) throw new Error(`${label} takes at most ${support.references} reference pictures. Remove ${count - support.references}.`); };
  if (media === 'audio') {
    if (first || input.endImage || references.length) throw new Error('A voiceover takes no pictures.');
    return { uploads: [], fields: () => ({}) };
  }
  if (media === 'image') {
    const pictures = references.length ? references : first ? [first] : [];
    tooMany(pictures.length);
    return { uploads: pictures.map((picture) => ({ picture })), fields: (ids) => (ids.length ? { images: [...ids] } : {}) };
  }
  const end = input.endImage?.base64 ? input.endImage : undefined;
  if (references.length && (first || end)) throw new Error('VEO Studio takes a start and end frame, or reference pictures, not both. Remove one kind.');
  if (end && !first) throw new Error('VEO Studio needs a start frame when you give an end frame.');
  if (end && !support.endFrame) throw new Error(`${label} takes no end frame. Use Veo 3.1 Lite, or remove the end frame.`);
  if (references.length) {
    tooMany(references.length);
    const names = references.map((picture, index) => picture.name?.trim() || `Reference ${index + 1}`);
    return {
      uploads: references.map((picture) => ({ picture })),
      fields: (ids) => ({ images: [...ids], ...(references.some((picture) => picture.name?.trim()) ? { image_names: names } : {}) }),
      mode: 'ingredients',
    };
  }
  if (!first) return { uploads: [], fields: () => ({}), mode: 'text_to_video' };
  const frames = end ? [first, end] : [first];
  return {
    uploads: frames.map((picture) => ({ picture, fitAspect: aspectRatio })),
    fields: (ids) => (end ? { first_frame: ids[0], last_frame: ids[1] } : { image: ids[0] }),
    mode: end ? 'first_last_frame' : 'image_to_video',
  };
};

export const VEO_STUDIO_UPLOAD_PATH = 'uploads';
export const VEO_STUDIO_UPLOAD_LIMIT = 8 * 1024 * 1024;
export const VEO_STUDIO_UPLOAD_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

const nearest = (values: readonly number[], wanted: number) => values.reduce((best, value) => (Math.abs(value - wanted) < Math.abs(best - wanted) ? value : best), values[0]);

const ASPECTS: Record<'image' | 'video', string[]> = { image: ['16:9', '9:16', '1:1', '4:3', '3:4'], video: ['16:9', '9:16'] };

export const veoStudioAspectRatios = (media: 'image' | 'video'): string[] => [...ASPECTS[media]];

const ratio = (aspect: string) => { const [w, h] = aspect.split(':').map(Number); return w && h ? w / h : 16 / 9; };

const aspectFor = (media: 'image' | 'video', wanted: string): string => (ASPECTS[media].includes(wanted) ? wanted
  : ASPECTS[media].reduce((best, value) => (Math.abs(Math.log(ratio(value) / ratio(wanted))) < Math.abs(Math.log(ratio(best) / ratio(wanted))) ? value : best), ASPECTS[media][0]));

export const VEO_STUDIO_DEFAULT_VOICE = 'en-us-andrew';

/** A Global voice id carries its language: hi-in-madhur, zh-cn-liaoning-xiaobei. Premium and Standard ids are one word: grace, heart. */
const isGlobalVoiceId = (voice: string) => /^[a-z]{2,3}(-[a-z0-9]+){2,}$/.test(voice);

/**
 * Whether a voice name is sent to VEO Studio as written. Another engine's name (en-US-AriaNeural, Kore, af_heart) is not; a word
 * that is no VEO voice is refused by the service with a message, rather than swapped here without one (APP-597).
 */
export const isVeoStudioVoiceId = (voice: string) => isGlobalVoiceId(voice) || /^[a-z]+$/.test(voice);

/** The voice used when a page names none VEO Studio can take: the endpoint's own, else the default of its voice type. */
const fallbackVoice = (endpoint: Pick<CustomEndpoint, 'voice' | 'veo'>): string => endpoint.voice?.trim()
  || (endpoint.veo?.voiceType === 'premium' ? 'grace' : endpoint.veo?.voiceType === 'standard' ? 'heart' : VEO_STUDIO_DEFAULT_VOICE);

/** Fits what a page asks for to what the API accepts. */
export const veoStudioInput = <T extends { prompt: string; model: string; aspectRatio?: string; durationSeconds?: number; voice?: string; references?: readonly EndpointPicture[] }>(endpoint: Pick<CustomEndpoint, 'voice' | 'veo'>, media: FileMedia, input: T): T => {
  const model = MODELS[media].some((item) => item.id === input.model) ? input.model : MODELS[media][0].id;
  if (media === 'audio') {
    if (input.prompt.trim().length < 20) throw new Error('VEO Studio needs at least 20 characters of text for a voiceover.');
    const asked = (input.voice || '').trim();
    return { ...input, model, voice: isVeoStudioVoiceId(asked) ? asked : fallbackVoice(endpoint) };
  }
  return {
    ...input,
    model,
    aspectRatio: aspectFor(media, input.aspectRatio || '16:9'),
    ...(media === 'video' ? { durationSeconds: nearest(veoStudioDurations(model, Boolean(input.references?.length)), input.durationSeconds ?? 8) } : {}),
  };
};
