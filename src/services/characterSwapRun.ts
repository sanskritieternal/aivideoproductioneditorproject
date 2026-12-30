/** Runs one character swap (plan 103, ADD-02). It lives outside the page, so closing the page does not stop it. */
import type { MediaItem } from '../types';
import type { LikenessConsent } from './aiChange';
import { buildSwapInput, planSwapPieces, swapModel, swapProblem, swapUnits, type SwapModelId, type SwapPerson, type SwapPiece, type SwapResolution } from './characterSwap.ts';
import { recordUsage } from '../utils/usageTracker.ts';

export type SwapSource = { name: string; url: string; /** The used part of the video. */ start: number; seconds: number; mediaId?: string };
export type SwapRequest = {
  source: SwapSource;
  people: SwapPerson[];
  modelId: SwapModelId;
  resolution: SwapResolution;
  prompt: string;
  pieces: SwapPiece[];
  cuts: number[];
  consent: LikenessConsent;
  onStatus?: (message: string) => void;
};

type Bytes = { data: string; mimeType: string };
/** Everything that touches the outside, so a test can run the steps without a provider or a desktop app. */
export type SwapDeps = {
  load: (url: string) => Promise<Blob>;
  toBytes: (blob: Blob) => Promise<Bytes>;
  toBlob: (bytes: Bytes) => Blob;
  upload: (blob: Blob, name: string) => Promise<string>;
  run: (endpoint: string, input: Record<string, unknown>, uploadUrl: string) => Promise<string>;
  cut?: (input: Bytes & { start: number; seconds: number }) => Promise<{ ok: boolean; data?: string; error?: string }>;
  join?: (input: { clips: Array<Bytes & { seconds: number }>; fps?: number; soundFrom: Bytes }) => Promise<{ ok: boolean; data?: string; mimeType?: string; error?: string }>;
  keep: (blob: Blob) => string;
  record?: typeof recordUsage;
};

const browserDeps = async (): Promise<SwapDeps> => {
  const [{ uploadToFal, runFalClipJob }, { registerBlobUrl }] = await Promise.all([import('./falAudioService'), import('../utils/blobRegistry')]);
  const media = window.electron?.media;
  return {
    load: async (url) => { const response = await fetch(url); if (!response.ok) throw new Error(`A file could not be read (HTTP ${response.status}).`); return response.blob(); },
    toBytes: async (blob) => {
      const uri = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
      return { data: uri.replace(/^[^,]*,/, ''), mimeType: blob.type || 'video/mp4' };
    },
    toBlob: ({ data, mimeType }) => new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type: mimeType }),
    upload: uploadToFal,
    run: runFalClipJob,
    cut: media?.cutVideoData,
    join: media?.joinClips,
    keep: (blob) => registerBlobUrl(blob),
    record: recordUsage,
  };
};

export const runCharacterSwap = async (request: SwapRequest, given?: SwapDeps): Promise<MediaItem> => {
  const deps = given ?? await browserDeps();
  const { source, people, pieces, onStatus } = request;
  const model = swapModel(request.modelId);
  if (!pieces.length) throw new Error('This clip is too short for the model.');
  if (!request.consent) throw new Error('Say who is in the video first.');
  const whole = pieces.length === 1 && source.start < 0.05;
  if (!deps.cut && !whole) throw new Error('Only the desktop app can cut a part out of a video. Nothing was sent.');
  if (!deps.join && pieces.length > 1) throw new Error('Only the desktop app can join the parts again. Nothing was sent.');

  onStatus?.('Preparing the clip…');
  const film = await deps.load(source.url);
  const filmBytes = deps.cut ? await deps.toBytes(film) : null;
  const cut = async (start: number, seconds: number): Promise<Bytes> => {
    const part = await deps.cut!({ ...filmBytes!, start, seconds });
    if (!part.ok || !part.data) throw new Error(`The part of the video could not be cut out: ${part.error || 'unknown error'}`);
    return { data: part.data, mimeType: 'video/mp4' };
  };
  // All parts are cut before anything is paid, so a file that cannot be cut costs nothing.
  const parts: Blob[] = [];
  for (const piece of pieces) parts.push(deps.cut ? deps.toBlob(await cut(source.start + piece.start, piece.seconds)) : film);
  const original = deps.cut && deps.join ? await cut(source.start, source.seconds) : null;

  onStatus?.('Uploading…');
  const pictures: SwapPerson[] = [];
  for (const person of people) pictures.push({ ...person, imageUrl: await deps.upload(await deps.load(person.imageUrl), 'character') });

  const made: Blob[] = [];
  // Parts already made were paid for: a later failure hands them over instead of dropping them (audit F-0128).
  const failWithParts = (message: string): Error => Object.assign(new Error(made.length ? `${message} The ${made.length} part${made.length === 1 ? '' : 's'} before it ${made.length === 1 ? 'was' : 'were'} already paid and ${made.length === 1 ? 'is' : 'are'} in the Media Bin.` : message), {
    parts: made.map((blob, index): MediaItem => ({ id: `swap-part-${Date.now()}-${index}`, type: 'video', url: deps.keep(blob), source: 'generated', generatedBy: model.label, duration: pieces[index].seconds, name: `${source.name.replace(/\.[a-z0-9]{2,4}$/i, '')} (swap part ${index + 1}).mp4` })),
  });
  for (const [index, piece] of pieces.entries()) {
    const step = pieces.length > 1 ? ` (part ${index + 1} of ${pieces.length})` : '';
    onStatus?.(`${model.label} is making the clip${step}. This can take several minutes…`);
    try {
      const videoUrl = await deps.upload(parts[index], 'swap');
      const url = await deps.run(model.endpoint, buildSwapInput(model, { videoUrl, people: pictures, prompt: request.prompt, resolution: request.resolution }), videoUrl);
      const units = swapUnits([piece], request.cuts, model, request.resolution);
      deps.record?.({ provider: 'fal', model: model.endpoint, kind: 'video', units, unitLabel: 'second', note: `${model.label} character swap${step}` });
      made.push(await deps.load(url));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw failWithParts(index ? `Part ${index + 1} of ${pieces.length} failed: ${reason}` : reason);
    }
  }

  let result = made[0];
  if (original) {
    // Exact lengths and the sound of the original: the models return a slightly different length and re-encode the sound.
    onStatus?.('Putting the original sound back…');
    const clips: Array<Bytes & { seconds: number }> = [];
    for (const [index, blob] of made.entries()) clips.push({ ...await deps.toBytes(blob), seconds: pieces[index].seconds });
    const joined = await deps.join!({ clips, fps: 30, soundFrom: original });
    if (joined.ok && joined.data) result = deps.toBlob({ data: joined.data, mimeType: joined.mimeType || 'video/mp4' });
    else if (made.length > 1) throw failWithParts(`The parts could not be joined: ${joined.error || 'unknown error'}.`);
  }
  const name = people.map((person) => person.name).join(', ');
  return {
    id: `swap-${Date.now()}`, type: 'video', url: deps.keep(result), source: 'generated', generatedBy: model.label, duration: source.seconds,
    name: `${source.name.replace(/\.[a-z0-9]{2,4}$/i, '')} (${name}).mp4`,
    aiChange: { kind: 'character-swap', provider: 'fal', model: model.label, at: new Date().toISOString(), consent: request.consent, ...(source.mediaId ? { sourceMediaId: source.mediaId } : {}), sourceName: source.name },
  };
};

/** The same job without the page: reads the length and the cuts itself, and refuses what the page would refuse. Used by the agent tool. */
export const swapWholeClip = async (request: Omit<SwapRequest, 'source' | 'pieces' | 'cuts'> & { videoUrl: string; videoName: string; mediaId?: string; start?: number; seconds?: number }): Promise<MediaItem> => {
  const [{ getVideoDuration }, { findVideoCuts }] = await Promise.all([import('../utils/helpers.ts'), import('./burstVideoSplit')]);
  const { videoUrl, videoName, mediaId, start: from = 0, seconds: wanted, ...rest } = request;
  const length = await getVideoDuration(videoUrl);
  const start = Math.min(length, Math.max(0, from));
  const seconds = Math.min(length - start, wanted ?? Infinity);
  const cuts = seconds > 0 ? await findVideoCuts(videoUrl, start, seconds) : [];
  const model = swapModel(rest.modelId);
  const pieces = planSwapPieces(seconds, cuts, model);
  const problem = swapProblem({ seconds, people: rest.people.length, model, canJoin: Boolean(window.electron?.media?.joinClips), pieces });
  if (problem || !pieces) throw new Error(problem || 'This clip is too short for the model.');
  return runCharacterSwap({ ...rest, source: { name: videoName, url: videoUrl, start, seconds, ...(mediaId ? { mediaId } : {}) }, pieces, cuts });
};
