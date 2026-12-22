/** A motion film as one template for the promo renderer (preview and export), with its sound; and the safe reading of a saved film. */
import type { PromoLayer, PromoTemplate } from '../promo/promoTypes.ts';
import { validatePromoTemplate, MOTION_MAX_SECONDS } from '../promo/promoSchema.ts';
import { checkContrast } from '../promo/promoContrast.ts';
import { planLines, splitScriptIntoLines } from '../reel/linePlanner.ts';
import type { ReelVoiceTrack } from '../reel/reelVoice.ts';
import { estimateWordTimings } from '../services/voiceTiming.ts';
import { composeScene, lookOf } from './looks.ts';
import { BEAT_SHOWS, MAX_SCENE_SECONDS, MIN_SCENE_SECONDS, isChart, type Beat, type MotionFilm, type MotionLookId, type MotionScene } from './motionTypes.ts';

const round = (value: number): number => Math.round(value * 1000) / 1000;
/** Quiet before and after what a scene says. */
export const VOICE_BEFORE = 0.25;
export const VOICE_AFTER = 0.45;

/** How long a scene is: as long as its voice needs, or its own time. */
export const sceneSeconds = (scene: MotionScene): number => {
  const voice = scene.voice && scene.voice.text === scene.beat.say.trim() ? scene.voice : null;
  return round(voice ? Math.max(MIN_SCENE_SECONDS, voice.duration + VOICE_BEFORE + VOICE_AFTER) : scene.seconds);
};
export const filmSeconds = (film: MotionFilm): number => round(film.scenes.reduce((sum, scene) => sum + sceneSeconds(scene), 0));

/** Which picture a scene shows: the user's own, else the one drawn for the look, else (while looks are compared) one drawn for another look. */
export const pictureKey = (film: Pick<MotionFilm, 'pictures' | 'look'>, scene: MotionScene, look: MotionLookId = film.look): string => {
  if (scene.beat.show !== 'picture') return '';
  if (film.pictures[`${scene.id}:own`]) return `${scene.id}:own`;
  if (scene.beat.useProduct && film.pictures.product) return 'product';
  if (film.pictures[`${scene.id}:${look}`]) return `${scene.id}:${look}`;
  return Object.keys(film.pictures).find((key) => key.startsWith(`${scene.id}:`)) ?? '';
};
/** A field id for a picture key. */
export const fieldOf = (key: string): string => (key ? `p_${key.replace(/[^A-Za-z0-9]/g, '_')}` : '');

export const sceneLayers = (film: MotionFilm, scene: MotionScene, look: MotionLookId = film.look): PromoLayer[] =>
  (scene.layers && look === film.look ? scene.layers : composeScene(scene, lookOf(look), film.aspect, fieldOf(pictureKey(film, scene, look))));

/** The film, or some of its scenes in some look, as a template. The renderer checks it again before an export. */
export const filmTemplate = (film: MotionFilm, scenes: MotionScene[] = film.scenes, look: MotionLookId = film.look): PromoTemplate => {
  const style = lookOf(look);
  let at = 0;
  const fields = new Map<string, string>();
  const out = scenes.map((scene) => {
    const start = round(at);
    at += sceneSeconds(scene);
    const key = pictureKey(film, scene, look);
    if (key) fields.set(fieldOf(key), key);
    return { start, end: round(at), ...(scene.background && look === film.look ? { background: scene.background } : {}), layers: sceneLayers(film, scene, look) };
  });
  return {
    id: 'motion-film', name: film.name || 'Motion graphics', category: 'business', aspect: film.aspect, durationSec: round(at) || 1, background: style.background,
    ...(style.stepFps ? { stepFps: style.stepFps } : {}), ...(style.grain ? { grain: true } : {}),
    fields: Array.from(fields.keys(), (id) => ({ id, kind: 'image' as const, label: 'Picture' })), scenes: out,
  };
};
export const templatePictures = (film: MotionFilm, scenes: MotionScene[] = film.scenes, look: MotionLookId = film.look): Array<{ field: string; key: string; url: string }> => {
  const keys = new Set(scenes.map((scene) => pictureKey(film, scene, look)).filter(Boolean));
  return Array.from(keys, (key) => ({ field: fieldOf(key), key, url: film.pictures[key].url }));
};

/** What stops an export, in plain words. */
export const filmProblems = (film: MotionFilm): string[] => {
  if (!film.scenes.length) return ['There are no scenes yet.'];
  const total = filmSeconds(film);
  if (total > MOTION_MAX_SECONDS) return [`The film is ${Math.round(total)} seconds long; the longest is ${MOTION_MAX_SECONDS}. Remove a scene or shorten the words.`];
  const template = filmTemplate(film);
  const checked = validatePromoTemplate(template, MOTION_MAX_SECONDS);
  if (!checked.ok) return checked.problems.slice(0, 3).map((problem) => `${problem.path}: ${problem.message}`);
  return [
    ...film.scenes.map((scene, i) => (scene.beat.show === 'picture' && !scene.layers && !pictureKey(film, scene) ? `Scene ${i + 1} has no picture yet.` : '')).filter(Boolean),
    ...checkContrast(template, {}).map((problem) => `Scene ${problem.scene + 1}: "${problem.text}" is hard to read (${problem.foreground} on ${problem.background}).`),
  ];
};

const captionLines = (said: string) => splitScriptIntoLines(said).map((line) => ({ text: line, role: 'body' as const, keyWords: [] as string[] }));

/** The voice of the whole film, laid out on its clock; null when nothing is spoken. */
export const filmTrack = (film: MotionFilm): ReelVoiceTrack | null => {
  const total = filmSeconds(film);
  if (film.talk) {
    const words = film.talk.words;
    return { clips: [{ index: 0, url: film.talk.url, offset: 0, duration: film.talk.duration, timing: 'voice' }], words, lines: planLines(captionLines(film.talk.words.map((word) => word.text).join(' ')), { words }), totalSeconds: Math.max(total, film.talk.duration) };
  }
  let at = 0;
  const clips: ReelVoiceTrack['clips'] = [];
  const words: ReelVoiceTrack['words'] = [];
  const lines: ReturnType<typeof captionLines> = [];
  for (const scene of film.scenes) {
    const text = scene.beat.say.trim();
    if (scene.voice && text && scene.voice.text === text) {
      const offset = round(at + VOICE_BEFORE);
      const count = text.split(/\s+/).length;
      const own = scene.voice.words.length === count ? scene.voice.words : estimateWordTimings(text, scene.voice.duration, 0);
      clips.push({ index: clips.length, url: scene.voice.url, offset, duration: scene.voice.duration, timing: own === scene.voice.words ? 'voice' : 'estimated' });
      for (const word of own) words.push({ ...word, start: round(offset + word.start), end: round(offset + word.end) });
      lines.push(...captionLines(text));
    }
    at += sceneSeconds(scene);
  }
  return clips.length ? { clips, words, lines: planLines(lines, { words }), totalSeconds: total } : null;
};
export const scenesToSpeak = (film: MotionFilm): MotionScene[] => (film.talk ? [] : film.scenes.filter((scene) => scene.beat.say.trim() && scene.voice?.text !== scene.beat.say.trim()));
export const scenesToDraw = (film: MotionFilm): MotionScene[] => film.scenes.filter((scene) => scene.beat.show === 'picture' && scene.beat.picture.trim() && !film.pictures[`${scene.id}:own`] && !(scene.beat.useProduct && film.pictures.product) && !film.pictures[`${scene.id}:${film.look}`]);

let count = 0;
export const newMotionId = (now = Date.now()): string => `m${now.toString(36)}${(count += 1).toString(36)}`;
export const newFilm = (id = newMotionId()): MotionFilm => ({ version: 1, id, name: '', from: 'topic', text: '', language: 'English', aspect: '16:9', look: 'clean', approved: false, scenes: [], pictures: {}, captions: true, updatedAt: 0 });

const text = (value: unknown, most: number): string => (typeof value === 'string' ? value.replace(/\r/g, '').slice(0, most) : typeof value === 'number' ? String(value) : '');
const numbers = (value: unknown): number[] => (Array.isArray(value) ? value.map((entry) => (typeof entry === 'string' ? Number(entry.replace(/[^\d.-]/g, '')) : entry)).filter((entry): entry is number => typeof entry === 'number' && Number.isFinite(entry)).slice(0, 12) : []);
export const cleanBeat = (value: unknown): Beat | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const values = numbers(raw.values);
  let show = (BEAT_SHOWS.some((entry) => entry.id === raw.show) ? raw.show : 'words') as Beat['show'];
  // A chart or a counter without figures would be empty: it becomes words.
  if ((isChart(show) || show === 'number') && !values.length) show = 'words';
  if (show === 'pie' && (values.some((entry) => entry < 0) || !values.some((entry) => entry > 0))) show = 'bars';
  const labels = Array.isArray(raw.labels) ? raw.labels.map((label) => text(label, 40).trim()).slice(0, values.length) : [];
  const beat: Beat = {
    show, heading: text(raw.heading, 140), detail: text(Array.isArray(raw.detail) ? raw.detail.join('\n') : raw.detail, 500), say: text(raw.say, 1200), picture: text(raw.picture, 800), values, labels,
    prefix: text(raw.prefix, 6), suffix: text(raw.suffix, 12), ...(raw.useProduct === true ? { useProduct: true } : {}), ...(Array.isArray(raw.confirmed) ? { confirmed: raw.confirmed.filter((entry): entry is string => typeof entry === 'string') } : {}),
  };
  return beat.heading.trim() || beat.detail.trim() || beat.say.trim() || beat.picture.trim() ? beat : null;
};
export const clampSeconds = (value: number): number => round(Math.max(MIN_SCENE_SECONDS, Math.min(MAX_SCENE_SECONDS, Number.isFinite(value) ? value : 4)));

/** Reads a saved film; anything damaged is left out, not a crash. */
export const cleanFilm = (value: unknown): MotionFilm | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<MotionFilm>;
  if (typeof raw.id !== 'string') return null;
  const scenes: MotionScene[] = [];
  for (const entry of Array.isArray(raw.scenes) ? raw.scenes : []) {
    const beat = cleanBeat(entry?.beat);
    if (!beat || typeof entry.id !== 'string') continue;
    // A whole talking video may be one long scene.
    const scene: MotionScene = { id: entry.id, seconds: raw.talk ? round(Math.max(0.3, Number(entry.seconds) || 1)) : clampSeconds(entry.seconds), beat };
    if (Array.isArray(entry.layers)) scene.layers = entry.layers;
    if (typeof entry.background === 'string') scene.background = entry.background;
    if (entry.voice && typeof entry.voice.url === 'string' && entry.voice.duration > 0) scene.voice = entry.voice;
    scenes.push(scene);
  }
  const base = newFilm(raw.id);
  return {
    ...base, name: text(raw.name, 120), from: raw.from === 'video' || raw.from === 'product' ? raw.from : 'topic', text: text(raw.text, 20000), language: text(raw.language, 40) || 'English', aspect: raw.aspect === '9:16' ? '9:16' : '16:9',
    look: lookOf(String(raw.look)).id, approved: raw.approved === true && scenes.length > 0, scenes, captions: raw.captions !== false, updatedAt: Number(raw.updatedAt) || 0,
    pictures: Object.fromEntries(Object.entries(raw.pictures ?? {}).filter(([, picture]) => picture && typeof picture.url === 'string')),
    ...(raw.talk && typeof raw.talk.url === 'string' && raw.talk.duration > 0 ? { talk: { ...raw.talk, words: Array.isArray(raw.talk.words) ? raw.talk.words : [] } } : {}),
  };
};
