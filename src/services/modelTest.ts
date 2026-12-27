/**
 * The Test button on the Models page (plan 107). One tiny request to the model the person is about to rely on, so "Live output verified" is
 * something that was seen, not assumed. Text: ask for one word. Picture: send a small red square and ask its colour. The result is kept per
 * provider, model and job so the page can show "Worked on 27 Dec" or the reason it failed. It uses the person's own key and address, never
 * another provider, and never prints the key.
 */
import { resolveTextTarget } from './customEndpoints.ts';
import { localHttp } from './localLlmService.ts';
import { buildHostedPictureRequest } from './pictureCheckProvider.ts';
import { emitModelChoiceChanged } from './modelChoiceEvents.ts';

export type ModelTestJob = 'text' | 'picture';
export type ModelTestResult = { ok: boolean; at: string; ms: number; note: string };

export const MODEL_TEST_RESULTS_KEY = 'model_test_results_v1';

/** A 32 by 32 picture of one solid red colour. */
export const TEST_PICTURE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGO4IyJCU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAJ3LED3QqzauAAAAAElFTkSuQmCC';

type StoreLike = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): StoreLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

const resultKey = (providerId: string, modelId: string, job: ModelTestJob) => `${providerId}|${modelId}|${job}`;

const readAll = (store: StoreLike | null): Record<string, ModelTestResult> => {
  try {
    const parsed = JSON.parse(store?.getItem(MODEL_TEST_RESULTS_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
};

export const getModelTestResult = (providerId: string, modelId: string, job: ModelTestJob, store: StoreLike | null = defaultStore()): ModelTestResult | undefined => {
  const found = readAll(store)[resultKey(providerId, modelId, job)];
  return found && typeof found.ok === 'boolean' && typeof found.at === 'string' ? found : undefined;
};

const saveResult = (providerId: string, modelId: string, job: ModelTestJob, result: ModelTestResult, store: StoreLike | null) => {
  if (!store) return;
  const all = readAll(store);
  all[resultKey(providerId, modelId, job)] = result;
  try { store.setItem(MODEL_TEST_RESULTS_KEY, JSON.stringify(all)); } catch { /* storage full: the result simply is not kept */ }
};

/** The words a failed test shows: short, no key, no raw page. */
const cleanReason = (text: string, secret: string) => {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  return (secret ? flat.split(secret).join('[key]') : flat).slice(0, 240);
};

export type RunModelTestOptions = {
  http?: typeof localHttp;
  store?: StoreLike | null;
  now?: () => number;
  timeoutMs?: number;
};

/**
 * Run one test. Never throws: every failure comes back as a result with the reason, and is kept the same way as a success.
 * A success needs an answer with text; for pictures the answer must also name the colour red, so a model that cannot see the picture fails.
 */
export const runModelTest = async (providerId: string, modelId: string, job: ModelTestJob, options: RunModelTestOptions = {}): Promise<ModelTestResult> => {
  const store = options.store === undefined ? defaultStore() : options.store;
  const now = options.now || (() => Date.now());
  const started = now();
  const finish = (ok: boolean, note: string): ModelTestResult => {
    const result: ModelTestResult = { ok, at: new Date(now()).toISOString(), ms: Math.max(0, now() - started), note };
    saveResult(providerId, modelId, job, result, store);
    emitModelChoiceChanged();
    return result;
  };
  const target = resolveTextTarget(providerId);
  if (!target) return finish(false, 'This provider is not available any more.');
  if (!modelId) return finish(false, 'No model id to test.');
  if (target.json) return finish(false, 'A custom JSON endpoint has its own request format, so it cannot be tested here.');
  if (!target.apiKey && !target.local) return finish(false, `Add an API key for ${target.label} first.`);
  const body = job === 'picture'
    ? buildHostedPictureRequest(modelId, 'What colour is this picture? Answer with one word.', [{ base64: TEST_PICTURE_BASE64, mimeType: 'image/png' }])
    : { model: modelId, messages: [{ role: 'user', content: 'Reply with the single word OK.' }] };
  const http = options.http || localHttp;
  let reply: Awaited<ReturnType<typeof localHttp>>;
  try {
    reply = await http(`${target.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : undefined,
      body: { ...body, max_tokens: 16 },
      timeoutMs: options.timeoutMs || 60000,
    });
  } catch (error) {
    return finish(false, cleanReason(error instanceof Error ? error.message : String(error), target.apiKey) || 'The request did not complete.');
  }
  let data: any = null;
  try { data = JSON.parse(reply.text || 'null'); } catch { /* handled below */ }
  if (!reply.ok) return finish(false, cleanReason(data?.error?.message || data?.message || reply.text || `HTTP ${reply.status}`, target.apiKey));
  const content = data?.choices?.[0]?.message?.content;
  const answer = typeof content === 'string' ? content : Array.isArray(content) ? content.map((part: any) => part?.text || '').join('') : '';
  if (!answer.trim()) return finish(false, 'The model answered with no text.');
  if (job === 'picture' && !/red/i.test(answer)) return finish(false, `It answered "${cleanReason(answer, target.apiKey).slice(0, 80)}", not red: it may not be able to read pictures.`);
  return finish(true, cleanReason(answer, target.apiKey).slice(0, 80));
};
