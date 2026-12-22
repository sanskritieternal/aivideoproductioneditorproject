/**
 * What can be done with a filmed clip (plan 103, IMP-03). A table, so a step can be connected without changing the page: a step with `run`
 * works on this page; a step with `opens` opens the page that has the tool.
 */
import type { ShotPrompt, Workspace } from '../types';
import type { PriceAsk } from '../services/priceLine';
import { SWAP_MODELS, swapUnits } from '../services/characterSwap.ts';

export type AfterStep = {
  id: 'lip-sync' | 'character-swap' | 'clipping';
  name: string;
  about: string;
  result: string;
  needs: 'clip' | 'clip-and-voice' | 'long-video';
  /** The control on this page. */
  run?: 'lip-sync';
  opens?: { page: Workspace; label: string };
  /** About what it costs with the first model. Null = only the page that opens shows it. */
  price: ((seconds: number, modelId?: string) => PriceAsk) | null;
};

export const AFTER_STEPS: AfterStep[] = [
  {
    id: 'lip-sync', name: 'Lip sync', about: 'Moves the mouth to fit a voice recording. It asks who is in the video first.', result: 'The result is a new take of the shot. The old take stays.',
    needs: 'clip-and-voice', run: 'lip-sync', price: null,
  },
  {
    id: 'character-swap', name: 'Character swap', about: 'Puts one of your avatars in the place of the person in a clip.', result: 'The result is a new take of the shot and is in the Media Bin. The old take stays.',
    needs: 'clip', opens: { page: 'AVATAR', label: 'Swap in this clip' }, price: (seconds) => { const model = SWAP_MODELS[0]; return { provider: 'fal', kind: 'video', model: model.endpoint, units: swapUnits([{ start: 0, seconds }], [], model) }; },
  },
  {
    id: 'clipping', name: 'Clipping', about: 'Cuts short vertical clips for posts from a finished episode.', result: 'The clips are new videos. The episode stays as it is.',
    needs: 'long-video', opens: { page: 'AI_CLIPPING', label: 'Open AI Clipping' }, price: null,
  },
];

export const filmedShots = (shots: ShotPrompt[]): ShotPrompt[] => shots.filter((shot) => Boolean(shot.videoUrl));
export const takeCount = (shot: ShotPrompt): number => new Set([...(shot.videoVersions ?? []), ...(shot.videoUrl ? [shot.videoUrl] : [])]).size;
