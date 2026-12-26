/**
 * Which route a picture request of the analysis tools takes, and what to tell the user about it.
 *
 * The tools call the app's own image analysis (analyzeImage / analyzeImages in geminiService), so they follow the same setting as Check frames
 * and the continuity review: Settings, Agents, Picture checks. "Claude Code" sends the pictures through the user's Claude Code sign-in
 * with no Gemini key; "Gemini" uses the Gemini key, or the local vision model when that is what the app is set to use for images
 * (the Quick Scan route, planAnalysisRoute). There is no automatic fallback.
 */
import { getPictureCheckProvider, type PictureCheckProvider } from '../services/pictureCheckProvider.ts';
import { planAnalysisRoute, readAnalysisRouteState, type AnalysisRouteState } from '../services/analysisRouting.ts';

export const IMAGE_MODEL_FLASH = 'gemini-3.8-flash';

export type ImageRoute = {
  ready: boolean;
  kind: 'gemini' | 'claude-code' | 'local' | 'other' | 'picture-api';
  /** Shown on the page and written to the CSV's model column, for example "Claude Code" or "Gemini · gemini-3.8-flash". */
  label: string;
  /** Why it cannot run. Empty when ready. */
  reason: string;
  /** A caution that does not stop the run. */
  warning?: string;
};

export const planImageRoute = (input: { provider: PictureCheckProvider; state: AnalysisRouteState; hasClaudeBridge: boolean }): ImageRoute => {
  if (input.provider === 'api') {
    const api = input.state.pictureCheck?.viaApi;
    return api?.available
      ? { ready: true, kind: 'picture-api', label: api.label, reason: '' }
      : { ready: false, kind: 'picture-api', label: api?.label || 'Hosted model', reason: api?.reason || 'The model chosen for Picture checks is not available. Choose another in Settings, AI providers, Models.' };
  }
  if (input.provider === 'claude-code') {
    return input.hasClaudeBridge
      ? { ready: true, kind: 'claude-code', label: 'Claude Code', reason: '' }
      : { ready: false, kind: 'claude-code', label: 'Claude Code', reason: 'Checking pictures with Claude Code works in the desktop app only. Choose Gemini under Settings, Agents, Picture checks.' };
  }
  const route = planAnalysisRoute('quick', input.state, IMAGE_MODEL_FLASH);
  if (!route.ready) {
    return {
      ready: false, kind: 'other', label: 'Not connected',
      reason: 'No model that reads pictures is connected. In Settings, Agents, Picture checks, choose Claude Code (it needs no key, only your Claude Code sign-in), or add a Gemini API key, or choose a local vision model in Local AI.',
    };
  }
  return {
    ready: true,
    kind: route.provider === 'gemini' ? 'gemini' : route.provider === 'local' ? 'local' : 'other',
    label: route.label,
    reason: '',
    ...(route.warning ? { warning: route.warning } : {}),
  };
};

/**
 * Extra tries the tools add for a failing request. The Claude Code route has no retry of its own, so a request is tried up to 3 times.
 * Every other route goes through analyzeImage, which already retries a failing request 5 times with growing waits; a third layer would
 * only multiply that to minutes for one bad picture, so a request that still fails there is marked failed and can be retried by hand.
 */
export const requestRetries = (route: Pick<ImageRoute, 'kind'>): number => (route.kind === 'claude-code' || route.kind === 'picture-api' ? 2 : 0);

export const retryNote = (route: Pick<ImageRoute, 'kind'>): string => (route.kind === 'claude-code'
  ? 'Each request is tried up to 3 times; one that still fails never stops the others.'
  : 'The app\'s model client already retries a failing request several times; one that still fails is marked failed, never stops the others, and can be retried by hand.');

/** The route right now, from the app's settings. */
export const readImageRoute = (): ImageRoute => planImageRoute({
  provider: getPictureCheckProvider(),
  state: readAnalysisRouteState(),
  hasClaudeBridge: typeof window !== 'undefined' && typeof (window as unknown as { electron?: { localAgents?: { generateText?: unknown } } }).electron?.localAgents?.generateText === 'function',
});
