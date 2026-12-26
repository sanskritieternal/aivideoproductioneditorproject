/**
 * Which provider and model each Analysis pass will run on, and why a pass
 * cannot run. This mirrors the routing in geminiService (getAiClient →
 * withPipelineText → withLocalLlm); it does not add a fallback. A pass that
 * is not ready here would fail there, so callers can stop before any upload
 * or request is made.
 *
 * Also holds the tolerant reader for neurocinematics results, because local
 * models often return incomplete JSON.
 */
import { getGoogleModelProvider } from './googleModelProvider.ts';
import { getLocalLlmConfig, isLocalLlmReady, localHttp } from './localLlmService.ts';
import { describePictureCheck, getPictureCheckAvailability, getPictureCheckProvider } from './pictureCheckProvider.ts';
import { getPipelineTextAvailability, getResolvedPipelineTextSelection } from './pipelineTextService.ts';
import type { NeurocinematicsAnalysisResult } from '../types';

export type AnalysisPass = 'quick' | 'deep' | 'audio' | 'audience';
export type AnalysisRouteProvider = 'gemini' | 'local' | 'codex' | 'gemini-cli' | 'claude-code' | 'replicate' | 'picture-api';
/** Whether the chosen local model reads images. 'unknown' is allowed to run with a warning. */
export type LocalVision = 'yes' | 'no' | 'unknown';

export type AnalysisRouteState = {
  hasGeminiKey: boolean;
  hasReplicateKey: boolean;
  googleViaReplicate: boolean;
  local: { ready: boolean; model: string; textProvider: 'gemini' | 'local'; vision: LocalVision };
  /** Settings, Agents, Picture checks. When it is Claude Code, pictures go to the user's Claude Code sign-in and no Gemini key is needed. */
  pictureCheck?: { viaClaude: boolean; hasBridge: boolean; /** Picture checks is a hosted provider chosen in Models: its label, and whether its key is saved. */ viaApi?: { label: string; available: boolean; reason: string } };
  text: { providerId: 'gemini-api' | 'local-server' | 'codex-agent' | 'gemini-cli-agent' | 'claude-code-agent'; modelId?: string; available: boolean; reason: string };
};

export type AnalysisRoute = {
  pass: AnalysisPass;
  ready: boolean;
  provider: AnalysisRouteProvider | null;
  /** Provider and model as shown on the page, for example "Local model · qwen3.5". */
  label: string;
  model: string;
  /** Why the pass cannot run. Empty when ready. */
  reason: string;
  /** A caution that does not stop the pass. */
  warning?: string;
};

export const ANALYSIS_PASS_LABELS: Record<AnalysisPass, string> = {
  quick: 'Quick Scan',
  deep: 'Deep Analysis',
  audio: 'Audio Pass',
  audience: 'Audience Fit',
};

const VISION_NAME_HINT = /vision|vl\b|-vl|llava|gemma3|gemma4|qwen3\.5|qwen3\.6|mistral-small|minicpm-v|moondream|pixtral/i;

/** A guess from the model name alone. It can confirm vision but never rules it out. */
export const guessLocalVision = (model: string): LocalVision => (VISION_NAME_HINT.test(model) ? 'yes' : 'unknown');

const visionCache = new Map<string, LocalVision>();
const visionKey = (baseUrl: string, model: string) => `${baseUrl}|${model}`;

/** Record what a server said about a model (see probeLocalModelVision in localLlmService). */
export const rememberLocalVision = (baseUrl: string, model: string, vision: LocalVision) => {
  visionCache.set(visionKey(baseUrl, model), vision);
};

export const recallLocalVision = (baseUrl: string, model: string): LocalVision | null =>
  visionCache.get(visionKey(baseUrl, model)) ?? null;

/**
 * Ask the local server whether the chosen model reads images, and remember the
 * answer. Ollama reports capabilities per model; other servers do not, so the
 * model name is the only clue there. Never throws.
 */
export const resolveLocalVision = async (config = getLocalLlmConfig()): Promise<LocalVision> => {
  if (!isLocalLlmReady(config)) return 'unknown';
  const known = recallLocalVision(config.baseUrl, config.model);
  if (known) return known;
  let vision = guessLocalVision(config.model);
  if (config.provider === 'ollama') {
    try {
      const result = await localHttp(`${config.baseUrl.replace(/\/+$/, '')}/api/show`, { body: { model: config.model }, timeoutMs: 4000 });
      const capabilities = result.ok ? JSON.parse(result.text || '{}')?.capabilities : null;
      if (Array.isArray(capabilities) && capabilities.length > 0) {
        vision = capabilities.some((entry: unknown) => String(entry).toLowerCase() === 'vision') ? 'yes' : 'no';
      }
    } catch { /* server not reachable or an older version: keep the guess */ }
  }
  rememberLocalVision(config.baseUrl, config.model, vision);
  return vision;
};

const hasStored = (key: string) => {
  try { return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(key)?.trim()); } catch { return false; }
};

const googleViaReplicate = () => {
  try { return getGoogleModelProvider() === 'replicate'; } catch { return false; }
};

/** Read the current connection state from settings. Safe to call without a browser. */
export const readAnalysisRouteState = (): AnalysisRouteState => {
  const local = getLocalLlmConfig();
  const { selection } = getResolvedPipelineTextSelection();
  const availability = getPipelineTextAvailability(selection);
  return {
    hasGeminiKey: Boolean(process.env.API_KEY) || hasStored('gemini_api_key'),
    hasReplicateKey: hasStored('replicate_api_key'),
    googleViaReplicate: googleViaReplicate(),
    local: {
      ready: isLocalLlmReady(local),
      model: local.model,
      textProvider: local.textProvider,
      vision: recallLocalVision(local.baseUrl, local.model) ?? guessLocalVision(local.model),
    },
    pictureCheck: {
      viaClaude: getPictureCheckProvider() === 'claude-code',
      ...(getPictureCheckProvider() === 'api' ? { viaApi: { label: describePictureCheck(), ...(({ available, reason }) => ({ available, reason }))(getPictureCheckAvailability()) } } : {}),
      hasBridge: typeof window !== 'undefined' && typeof (window as unknown as { electron?: { localAgents?: { generateText?: unknown } } }).electron?.localAgents?.generateText === 'function',
    },
    text: { providerId: selection.providerId, modelId: selection.modelId, available: availability.available, reason: availability.reason },
  };
};

const blocked = (pass: AnalysisPass, reason: string): AnalysisRoute => ({ pass, ready: false, provider: null, label: 'Not connected', model: '', reason });
const onGemini = (pass: AnalysisPass, model: string): AnalysisRoute => ({ pass, ready: true, provider: 'gemini', label: `Gemini · ${model}`, model, reason: '' });

/**
 * Plan one pass. `geminiModelId` is the model id typed on the Analysis page,
 * used only when the pass runs on Gemini.
 */
export const planAnalysisRoute = (pass: AnalysisPass, state: AnalysisRouteState, geminiModelId: string): AnalysisRoute => {
  if (pass === 'deep') {
    return state.hasGeminiKey
      ? onGemini(pass, geminiModelId)
      : blocked(pass, 'Deep Analysis sends the whole video, and only Gemini accepts video here. Add a Gemini API key in Settings, or use Quick Scan, which works on still frames.');
  }
  if (pass === 'audio') {
    return state.hasGeminiKey
      ? onGemini(pass, geminiModelId)
      : blocked(pass, 'The Audio Pass sends the sound file, and only Gemini accepts audio here. Add a Gemini API key in Settings.');
  }
  if (pass === 'quick') {
    // The Picture checks setting wins, as it does for Check frames: Claude Code reads the frames, with no Gemini key and no fallback.
    if (state.pictureCheck?.viaApi) {
      return state.pictureCheck.viaApi.available
        ? { pass, ready: true, provider: 'picture-api', label: state.pictureCheck.viaApi.label, model: state.pictureCheck.viaApi.label, reason: '' }
        : blocked(pass, state.pictureCheck.viaApi.reason);
    }
    if (state.pictureCheck?.viaClaude) {
      return state.pictureCheck.hasBridge
        ? { pass, ready: true, provider: 'claude-code', label: 'Claude Code', model: 'claude-code', reason: '' }
        : blocked(pass, 'Picture checks is set to Claude Code, which works in the desktop app only. Choose Gemini under Settings, Agents, Picture checks.');
    }
    // Image requests skip the text-provider choice and go to the local model when it is
    // the text provider, or when there is no Gemini key (see shouldUseLocalLlm).
    const useLocal = state.local.ready && (state.local.textProvider === 'local' || !state.hasGeminiKey);
    if (useLocal) {
      const model = state.local.model;
      if (state.local.vision === 'no') {
        return blocked(pass, `The local model ${model} does not read images. Choose a vision model in Local AI${state.hasGeminiKey ? ', or switch the text provider back to Gemini' : ', or add a Gemini API key in Settings'}.`);
      }
      return {
        pass, ready: true, provider: 'local', label: `Local model · ${model}`, model, reason: '',
        warning: state.local.vision === 'unknown'
          ? `Could not confirm that ${model} reads images. If the scan fails, choose a vision model in Local AI.`
          : undefined,
      };
    }
    return state.hasGeminiKey
      ? onGemini(pass, geminiModelId)
      : blocked(pass, 'Quick Scan needs a model that reads images. Add a Gemini API key in Settings, or choose a local vision model in Local AI.');
  }
  // Audience Fit is text only.
  if (state.googleViaReplicate) {
    return state.hasReplicateKey
      ? { pass, ready: true, provider: 'replicate', label: 'Replicate · Gemini 3 Pro', model: 'gemini-3-pro', reason: '' }
      : blocked(pass, 'Google models are set to run through Replicate, but there is no Replicate API key. Add one in Settings.');
  }
  if (!state.text.available) return blocked(pass, state.text.reason || 'The selected text provider is not connected.');
  if (state.text.providerId === 'local-server') {
    const model = state.text.modelId || state.local.model;
    return { pass, ready: true, provider: 'local', label: `Local model · ${model}`, model, reason: '' };
  }
  if (state.text.providerId === 'codex-agent') {
    return { pass, ready: true, provider: 'codex', label: 'Codex CLI', model: state.text.modelId || 'codex', reason: '' };
  }
  if (state.text.providerId === 'gemini-cli-agent') {
    return { pass, ready: true, provider: 'gemini-cli', label: 'Gemini CLI', model: state.text.modelId || 'gemini-cli', reason: '' };
  }
  if (state.text.providerId === 'claude-code-agent') {
    return { pass, ready: true, provider: 'claude-code', label: 'Claude Code', model: state.text.modelId || 'claude-code', reason: '' };
  }
  return onGemini(pass, geminiModelId);
};

export const planAnalysisRoutes = (
  state: AnalysisRouteState,
  models: { quick: string; deep: string; audio: string; audience: string },
): Record<AnalysisPass, AnalysisRoute> => ({
  quick: planAnalysisRoute('quick', state, models.quick),
  deep: planAnalysisRoute('deep', state, models.deep),
  audio: planAnalysisRoute('audio', state, models.audio),
  audience: planAnalysisRoute('audience', state, models.audience),
});

/** Throws the route's reason when the pass cannot run. Call before any upload or request. */
export const assertAnalysisRoute = (pass: AnalysisPass, geminiModelId: string, state = readAnalysisRouteState()): AnalysisRoute => {
  const route = planAnalysisRoute(pass, state, geminiModelId);
  if (!route.ready) throw new Error(route.reason);
  return route;
};

// ---------------------------------------------------------------------------
// Reading a neurocinematics result that may be incomplete
// ---------------------------------------------------------------------------

const FEEDBACK_KEYS = ['neurocinematics', 'kuleshovEffect', 'cognitivePsychology', 'soundDesign', 'deliberatePractice'] as const;
const SCENE_TEXT_KEYS = [
  'description', 'visualFeedback', 'soundFeedback', 'scientificPrinciple', 'mirrorNeurons', 'eventSegmentation',
  'kuleshovEffect', 'cognitivePsychology', 'psychoacoustics', 'deliberatePractice', 'improvementSuggestion',
] as const;

const text = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join('\n');
  return '';
};

/** Pull the first JSON object out of a reply that may carry fences or a preamble. */
export const extractJsonObject = (raw: string): unknown => {
  const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  try { return JSON.parse(cleaned); } catch { /* look for an object inside the text */ }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('The model did not return JSON.');
  return JSON.parse(cleaned.slice(start, end + 1));
};

/**
 * Turn whatever the model returned into a complete result. Missing parts are
 * filled with empty text and listed in `missingFields`, so a weaker model
 * gives a partial result. Throws only when nothing usable came back.
 */
export const normalizeNeurocinematicsResult = (raw: unknown): NeurocinematicsAnalysisResult => {
  const input = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const missing: string[] = [];

  const analysisProcess = text(input.analysisProcess);
  if (!analysisProcess) missing.push('how the analysis was done');

  const feedbackIn = (input.overallFeedback && typeof input.overallFeedback === 'object' ? input.overallFeedback : {}) as Record<string, unknown>;
  const overallFeedback = Object.fromEntries(FEEDBACK_KEYS.map((key) => [key, text(feedbackIn[key])])) as NeurocinematicsAnalysisResult['overallFeedback'];
  const feedbackFilled = FEEDBACK_KEYS.filter((key) => overallFeedback[key]).length;
  if (feedbackFilled === 0) missing.push('overall feedback');
  else if (feedbackFilled < FEEDBACK_KEYS.length) missing.push('part of the overall feedback');

  const scenesIn = Array.isArray(input.scenes) ? input.scenes : [];
  const scenes = scenesIn
    .filter((scene): scene is Record<string, unknown> => Boolean(scene) && typeof scene === 'object' && !Array.isArray(scene))
    .map((scene, index) => {
      const fields = Object.fromEntries(SCENE_TEXT_KEYS.map((key) => [key, text(scene[key])]));
      return { id: text(scene.id) || String(index + 1), timestamp: text(scene.timestamp), ...fields } as NeurocinematicsAnalysisResult['scenes'][number];
    })
    .filter((scene) => SCENE_TEXT_KEYS.some((key) => scene[key]));
  const thinScenes = scenes.filter((scene) => SCENE_TEXT_KEYS.some((key) => !scene[key])).length;
  if (scenes.length === 0) missing.push('scene notes');
  else if (thinScenes > 0) missing.push(`some notes in ${thinScenes} of ${scenes.length} scenes`);

  if (!analysisProcess && feedbackFilled === 0 && scenes.length === 0) {
    throw new Error('The model answered, but not in a form this page can read. Try again, or use a stronger model.');
  }
  return { analysisProcess, overallFeedback, scenes, ...(missing.length ? { missingFields: missing } : {}) };
};

export const parseNeurocinematicsResult = (raw: string): NeurocinematicsAnalysisResult => {
  let parsed: unknown;
  try {
    parsed = extractJsonObject(raw);
  } catch {
    throw new Error('The model answered, but not in a form this page can read. Try again, or use a stronger model.');
  }
  return normalizeNeurocinematicsResult(parsed);
};
