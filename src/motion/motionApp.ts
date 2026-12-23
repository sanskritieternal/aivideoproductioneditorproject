/** The real services behind the Motion graphics page: the text model, the picture models, the voice, the store and the desktop export. */
import type { MediaItem } from '../types';
import type { PromoImages } from '../promo/promoRender';
import { hasClippingBridge, hearingRoute, pictureRoute, textRoute } from '../clipping/clippingApp';
import { wordsOfPart } from '../clipping/transcriptParts';
import { createIdbBackend } from '../series/idbBackend';
import { withListCopy } from '../services/diskCopyApp';
import { createMemoryBackend } from '../series/store';
import { reelMediaItem } from '../reel/reelSession';
import { MOTION_MAX_SECONDS } from '../promo/promoSchema';
import { drawPlainPicture, plainPictureModels } from '../services/plainPicture';
import { pageVoiceSettings } from '../services/pageVoiceSource';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { getBase64FromUrl } from '../utils/helpers';
import { changeByWords, type SceneData, type SceneFrame } from './change';
import { boundsOf, cutOut } from './cutOut';
import { cleanFilm, filmTemplate, filmTrack, templatePictures } from './film';
import { lookOf } from './looks';
import { buildPlanPrompt, buildTalkPrompt, parsePlan, parseTalkPlan } from './plan';
import type { MotionFilm, MotionLookId, MotionPicture, MotionScene, SceneVoice } from './motionTypes';

const backend = typeof indexedDB === 'undefined' ? createMemoryBackend() : withListCopy('motion', 'motion film', (onCreated) => createIdbBackend(indexedDB, 'ai-video-motion', 'The motion films', onCreated));
export const listFilms = async (): Promise<MotionFilm[]> => (await backend.getAll()).map(cleanFilm).filter((film): film is MotionFilm => film !== null).sort((a, b) => b.updatedAt - a.updatedAt);
export const saveFilm = (film: MotionFilm): Promise<void> => backend.put(film.id, film as never);
export const removeFilm = (id: string): Promise<void> => backend.remove(id);

const spend = (route: { free: boolean; provider: string }) => {
  if (route.free) return;
  const gate = checkSpend({ items: 1, provider: route.provider });
  if (!gate.ok) throw new Error(gate.reason || 'The spending limit stops this request.');
  recordSpend({ items: 1, provider: route.provider });
};
const askText = async (prompt: string): Promise<string> => {
  const route = textRoute();
  if (!route.ready) throw new Error(route.reason || 'Choose a text model in Settings.');
  spend(route);
  return (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);
};

const dataUrlOf = async (url: string): Promise<string> => { const { base64, mimeType } = await getBase64FromUrl(url); return `data:${mimeType};base64,${base64}`; };
export const loadPicture = (url: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('That file is not a picture the editor can read. Use a PNG, JPEG or WebP file.'));
  image.src = url;
});
/** A picture ready for a scene: at most 1600 pixels, its plain background cut away when it has one. */
export const preparePicture = async (url: string, name: string): Promise<MotionPicture> => {
  const image = await loadPicture(await dataUrlOf(url));
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('The picture could not be prepared.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (!cutOut(pixels.data, canvas.width, canvas.height)) return { name, url: canvas.toDataURL('image/png') };
  const kept = boundsOf(pixels.data, canvas.width, canvas.height);
  if (!kept) return { name, url: canvas.toDataURL('image/png') };
  canvas.width = kept.w;
  canvas.height = kept.h;
  ctx.putImageData(pixels, -kept.x, -kept.y);
  return { name, url: canvas.toDataURL('image/png') };
};

export const makePlan = async (film: MotionFilm, size: { count: number; seconds: number }): Promise<{ title: string; scenes: MotionScene[] }> => {
  if (film.talk) return parseTalkPlan(await askText(buildTalkPrompt(film.talk.words, film.language)), film.talk.words, film.talk.duration);
  let photo = '';
  if (film.from === 'product' && film.pictures.product) {
    const route = pictureRoute();
    // Without a picture model the plan is made from the words alone.
    if (route.ready) {
      spend(route);
      const { base64, mimeType } = await getBase64FromUrl(film.pictures.product.url);
      photo = await (await import('../services/geminiService')).analyzeImages('Describe the product in this photo in at most 80 words: its form, colours, material and parts. Say only what can be seen. No praise, no guesses about quality, price or use.', [{ base64, mimeType }] as never);
    }
  }
  return parsePlan(await askText(buildPlanPrompt({ from: film.from, text: film.text, language: film.language, ...size, photo })));
};

export const drawScenePicture = async (film: MotionFilm, scene: MotionScene, look: MotionLookId, model: string): Promise<MotionPicture> => {
  // A model that can look at pictures sees the product, so a drawn product stays that product.
  const references = scene.beat.useProduct && film.pictures.product && (plainPictureModels().find((entry) => entry.id === model)?.references ?? 0) > 0 ? [film.pictures.product.url] : undefined;
  const item = await drawPlainPicture({ model, prompt: `${lookOf(look).picture} ${scene.beat.picture.trim()}`, aspectRatio: '1:1', references });
  return preparePicture(item.url, scene.beat.picture.slice(0, 60));
};

export const talkReady = hasClippingBridge;
export { hearingRoute };
/** The sound of a talking video and its words. */
export const readTalk = async (file: File, duration: number): Promise<NonNullable<MotionFilm['talk']>> => {
  if (!hasClippingBridge()) throw new Error('Reading a video needs the desktop app.');
  if (!(duration > 0)) throw new Error('The length of this video could not be read.');
  if (duration > MOTION_MAX_SECONDS) throw new Error(`This video is ${Math.round(duration / 60)} minutes long; the longest is ${MOTION_MAX_SECONDS / 60} minutes. AI Clipping can cut it first.`);
  const filePath = window.electron?.analysisTools?.pathForFile(file) ?? '';
  if (!filePath) throw new Error('Choose the video from a folder on this computer.');
  const part = await window.electron!.clipping!.audioPart({ filePath, start: 0, seconds: duration });
  if (!part.ok || !part.base64) throw new Error(part.error || 'The sound could not be read from the video.');
  const mimeType = part.mimeType || 'audio/flac';
  spend(hearingRoute(duration / 60));
  const { transcribeAudioWithSelectedProvider } = await import('../services/transcriptionService');
  const { words } = wordsOfPart(await transcribeAudioWithSelectedProvider({ base64: part.base64, mimeType }), duration);
  if (!words.length) throw new Error('No speech was found in this video.');
  return { name: file.name, url: `data:${mimeType};base64,${part.base64}`, duration, words };
};

export const speakScene = async (scene: MotionScene, voiceName: string): Promise<SceneVoice> => {
  const text = scene.beat.say.trim();
  const { speakScripted } = await import('../services/voiceScripted');
  const item = await speakScripted(text, pageVoiceSettings(voiceName));
  if (!item.duration) throw new Error('The voice came back without a length. Try again.');
  return { url: await dataUrlOf(item.url), duration: item.duration, words: item.wordTimings ?? [], text };
};

export const changeScene = (scene: SceneData, frame: SceneFrame, request: string) => changeByWords(scene, frame, request, askText);

const pictures = new Map<string, Promise<HTMLImageElement>>();
/** The pictures of some scenes, decoded and kept. */
export const filmImages = async (film: MotionFilm, scenes: MotionScene[], look: MotionLookId = film.look): Promise<PromoImages> => {
  const out: PromoImages = {};
  for (const { field, url } of templatePictures(film, scenes, look)) {
    let found = pictures.get(url);
    if (!found) { found = loadPicture(url); pictures.set(url, found); if (pictures.size > 80) pictures.delete(pictures.keys().next().value as string); }
    try { out[field] = await found; } catch { pictures.delete(url); }
  }
  return out;
};

const bytesOf = async (url: string): Promise<Uint8Array> => { const { base64 } = await getBase64FromUrl(url); return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)); };
export const exportFilm = async (film: MotionFilm, jobId: string, onProgress: (fraction: number) => void): Promise<{ item: MediaItem; path: string } | null> => {
  const bridge = window.electron?.promo;
  if (!bridge) throw new Error('Making the video needs the desktop app.');
  const template = filmTemplate(film);
  const track = filmTrack(film);
  const off = bridge.onProgress((data) => { if (data.jobId === jobId) onProgress(data.fraction); });
  try {
    const images = Object.fromEntries(await Promise.all(templatePictures(film).map(async ({ field, url }) => [field, await bytesOf(url)] as const)));
    const audio = track ? {
      track: { ...track, clips: track.clips.map((clip) => ({ ...clip, url: '', mime: /^data:([^;,]+)/.exec(clip.url)?.[1] })) }, clipBytes: await Promise.all(track.clips.map((clip) => bytesOf(clip.url))),
      ...(film.captions ? { captionStyleId: lookOf(film.look).captionStyleId } : {}),
    } : undefined;
    const done = await bridge.render({ jobId, template, values: {}, images, ...(audio ? { audio } : {}), suggestedName: film.name || 'Motion graphics' });
    if (done.canceled) return null;
    if (!done.ok || !done.path) throw new Error(done.error || 'The video could not be made.');
    return { path: done.path, item: { ...reelMediaItem(done.path, done.seconds ?? template.durationSec, film.name || 'Motion graphics'), generatedBy: 'Motion graphics' } };
  } finally { off(); }
};
