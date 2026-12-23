/**
 * The ad sets, and the run that is going on. Both live outside the page: a run goes on when the page is closed, and its finished ads still find their set.
 */
import { useSyncExternalStore } from 'react';
import type { AiChangeRecord, MediaItem } from '../types';
import { createIdbBackend } from '../series/idbBackend';
import { withListCopy } from '../services/diskCopyApp';
import { createMemoryBackend } from '../series/store';
import { textRoute } from '../clipping/clippingApp';
import { drawPlainPicture } from '../services/plainPicture';
import { checkLikeness } from '../services/aiChange';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { makeReferenceVideo, referenceVideoModels, type ReferenceVideoModel } from '../services/referenceVideo';
import { priceText } from '../services/priceLine';
import { getBase64FromUrl } from '../utils/helpers';
import { adLabel, adPictures, adPrompt, cleanAdSet, newAdId, splitAd } from './adRules';
import { runAds } from './adRun';
import type { AdReference, AdReferenceKind, AdSet } from './adTypes';

const store = (name: string, what: string) => (typeof indexedDB === 'undefined' ? createMemoryBackend() : withListCopy(name.replace('ai-video-', ''), what.replace(/^The (kept )?/, ''), (onCreated) => createIdbBackend(indexedDB, name, what, onCreated)));
const setsStore = store('ai-video-ads', 'The ads');
const peopleStore = store('ai-video-ad-presenters', 'The kept presenters');

export type AdRunState = { setId: string; status: Record<string, string>; failed: Record<string, string>; total: number; done: number; stopping: boolean; running: boolean };
type State = { sets: AdSet[] | null; people: AdReference[]; run: AdRunState | null; error: string };
let state: State = { sets: null, people: [], run: null, error: '' };
const listeners = new Set<() => void>();
const put = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); };
export const useAds = (): State => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => state);
const say = (error: unknown): string => (error instanceof Error ? error.message : String(error));

let loading: Promise<void> | null = null;
export const loadAds = (): Promise<void> => {
  loading ??= (async () => {
    try {
      const [sets, people] = await Promise.all([setsStore.getAll(), peopleStore.getAll()]);
      // The address of a finished video ends with the app that made it.
      put({ sets: sets.map(cleanAdSet).filter((set): set is AdSet => set !== null).map((set) => ({ ...set, takes: set.takes.map(({ url: _url, ...take }) => take) })).sort((a, b) => b.updatedAt - a.updatedAt), people: people as unknown as AdReference[], error: '' });
    } catch (error) { loading = null; put({ error: say(error) }); }
  })();
  return loading;
};
const waiting = new Map<string, ReturnType<typeof setTimeout>>();
const save = (id: string) => {
  clearTimeout(waiting.get(id));
  waiting.set(id, setTimeout(() => {
    waiting.delete(id);
    const set = state.sets?.find((entry) => entry.id === id);
    if (set) setsStore.put(id, set as never).then(() => { if (state.error.startsWith('The ads are not saved')) put({ error: '' }); }, (error: unknown) => put({ error: `The ads are not saved: ${say(error)}` }));
  }, 400));
};
export const addSet = (set: AdSet): void => { put({ sets: [set, ...(state.sets ?? [])] }); save(set.id); };
export const changeSet = (id: string, change: (set: AdSet) => AdSet): void => { put({ sets: (state.sets ?? []).map((set) => (set.id === id ? { ...change(set), updatedAt: Date.now() } : set)) }); save(id); };
export const deleteSet = async (id: string): Promise<void> => { clearTimeout(waiting.get(id)); waiting.delete(id); await setsStore.remove(id); put({ sets: (state.sets ?? []).filter((set) => set.id !== id) }); };
export const keepPerson = async (person: AdReference): Promise<void> => { await peopleStore.put(person.id, person as never); put({ people: [...state.people.filter((entry) => entry.id !== person.id), person] }); };
export const forgetPerson = async (id: string): Promise<void> => { await peopleStore.remove(id); put({ people: state.people.filter((entry) => entry.id !== id) }); };

// ---- Pictures and text ----

/** A picture at most 1536 pixels wide or high: enough for every model, and small enough to keep. */
export const shrinkPicture = async (url: string): Promise<string> => {
  const { base64, mimeType } = await getBase64FromUrl(url);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const next = new Image(); next.onload = () => resolve(next); next.onerror = () => reject(new Error('That file is not a picture the editor can read. Use a PNG, JPEG or WebP file.')); next.src = `data:${mimeType};base64,${base64}`; });
  const scale = Math.min(1, 1536 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The picture could not be prepared.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
};
const DRAW: Record<AdReferenceKind, string> = {
  presenter: 'Photo of one invented adult who does not look like any real or famous person, standing, seen from the knees up, facing the camera, plain light background, soft daylight, no text:',
  place: 'Photo of an empty place without people and without text, natural light, seen at eye height:',
  product: 'Product photo on a plain white background, the whole product in the picture, no text around it:',
  other: 'Photo of one thing on a plain white background, no text:',
};
export const drawReference = async (kind: AdReferenceKind, words: string, model: string, aspect: AdSet['aspect']): Promise<string> =>
  shrinkPicture((await drawPlainPicture({ model, prompt: `${DRAW[kind]} ${words.trim()}`, aspectRatio: kind === 'place' ? aspect : kind === 'presenter' ? '9:16' : '1:1' })).url);

export const askAdText = async (prompt: string): Promise<string> => {
  const route = textRoute();
  if (!route.ready) throw new Error(route.reason || 'Choose a text model in Settings.');
  if (!route.free) { const gate = checkSpend({ items: 1, provider: route.provider }); if (!gate.ok) throw new Error(gate.reason || 'The spending limit stops this request.'); recordSpend({ items: 1, provider: route.provider }); }
  return (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);
};

// ---- The run ----

export const modelOf = (set: AdSet, fallback: string): ReferenceVideoModel => { const models = referenceVideoModels(); return models.find((model) => model.id === set.model) ?? models.find((model) => model.id === fallback) ?? models[0]; };
export const promptFor = (set: AdSet, model: ReferenceVideoModel, ad: string): string => adPrompt(set, ad, model.nameOf);
export const stopRun = (): void => { if (state.run?.running) put({ run: { ...state.run, stopping: true } }); };
export const clearRun = (): void => { if (!state.run?.running) put({ run: null }); };

/** Starts the paid run. The caller has checked adProblems and asked the user. Finished ads go to `keep` (the Media Bin) at once, so none is lost. */
export const startRun = async (set: AdSet, model: ReferenceVideoModel, ads: string[], keep: (item: MediaItem) => void): Promise<void> => {
  if (state.run?.running) throw new Error('A run is going on. Wait for it, or stop it.');
  put({ run: { setId: set.id, status: Object.fromEntries(ads.map((ad) => [ad, 'Waiting'])), failed: {}, total: ads.length, done: 0, stopping: false, running: true } });
  const mark = (patch: (run: AdRunState) => Partial<AdRunState>) => { if (state.run) put({ run: { ...state.run, ...patch(state.run) } }); };
  let started = 0;
  await runAds(ads, {
    stopped: () => Boolean(state.run?.stopping),
    onStart: (ad) => mark((run) => ({ status: { ...run.status, [ad]: 'Making the video…' } })),
    make: async (ad) => {
      const prompt = promptFor(set, model, ad);
      const item = await makeReferenceVideo({ model: model.id, prompt, seconds: set.seconds, aspectRatio: set.aspect, pictures: adPictures(set, ad) }, started++);
      const person = set.references.find((reference) => reference.id === splitAd(ad).presenter);
      const consent = checkLikeness(person?.who, person?.person ?? '').consent;
      const record: AiChangeRecord | undefined = consent ? { kind: 'ad-presenter', provider: model.id.endsWith('-fal') ? 'fal' : 'endpoint', model: model.label, at: new Date().toISOString(), consent } : undefined;
      return { prompt, item: { ...item, name: `${`Ad ${adLabel(set, ad)}`.replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)}.mp4`, prompt, ...(record ? { aiChange: record } : {}) } };
    },
    onDone: (ad, { prompt, item }) => {
      keep(item);
      changeSet(set.id, (now) => ({ ...now, takes: [...now.takes, { id: newAdId('take'), ad, prompt, model: model.id, modelLabel: model.label, seconds: set.seconds, cost: priceText(model.price(set.seconds)), mediaName: item.name, url: item.url }] }));
      mark((run) => ({ done: run.done + 1, status: { ...run.status, [ad]: '' } }));
    },
    onFail: (ad, reason) => mark((run) => ({ done: run.done + 1, status: { ...run.status, [ad]: '' }, failed: { ...run.failed, [ad]: reason } })),
  });
  mark((run) => ({ running: false, status: {} }));
};
