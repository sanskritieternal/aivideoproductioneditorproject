/**
 * Who looks at pictures for the checks (Check frames, the continuity review, the photoreal check, burst
 * analysis, the QA vision question and the assistant's "look at this picture"). Gemini is the default.
 * Claude Code can be chosen instead: the picture goes to the user's own Claude Code sign-in as an image block,
 * with no tools and no project files. There is no automatic fallback in either direction: a failed Claude
 * request is reported, it does not fall back to Gemini.
 */
import { assertAgentSignedIn } from './pipelineTextService.ts';
import { resolveTextTarget } from './customEndpoints.ts';
import { localHttp } from './localLlmService.ts';
import { emitModelChoiceChanged } from './modelChoiceEvents.ts';

/** 'api' is a hosted provider or saved endpoint chosen in Settings, AI providers, Models (its own address and key). */
export type PictureCheckProvider = 'gemini' | 'claude-code' | 'api';
export type PictureCheckSelection = { providerId: PictureCheckProvider; remoteProviderId?: string; modelId?: string };
export type PictureCheckImage = { base64: string; mimeType: string; label?: string };

export const PICTURE_CHECK_PROVIDER_KEY = 'picture_check_provider_v1';
export const PICTURE_CHECK_SELECTION_KEY = 'picture_check_selection_v2';

export const PICTURE_CHECK_PROVIDERS: ReadonlyArray<{ id: PictureCheckProvider; label: string; note: string }> = [
  { id: 'gemini', label: 'Gemini', note: 'Uses your Gemini API key and its daily limits.' },
  { id: 'claude-code', label: 'Claude Code', note: 'Uses your Claude Code sign-in and its limits, no Gemini key. About 5 to 15 seconds for one picture, 30 to 60 seconds for a continuity review (it sends several). Desktop app only.' },
];

const storage = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

/** The Picture checks choice. Gemini unless the person chose another connection in Models; a hosted choice with no provider reads as Gemini. */
export const getPictureCheckSelection = (): PictureCheckSelection => {
  const store = storage();
  try {
    const raw = store?.getItem(PICTURE_CHECK_SELECTION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.providerId === 'api' && typeof parsed.remoteProviderId === 'string' && parsed.remoteProviderId && typeof parsed.modelId === 'string' && parsed.modelId) {
      return { providerId: 'api', remoteProviderId: parsed.remoteProviderId, modelId: parsed.modelId };
    }
    if (parsed?.providerId === 'claude-code') return { providerId: 'claude-code' };
    if (parsed?.providerId === 'gemini') return { providerId: 'gemini' };
  } catch { /* use the earlier setting below */ }
  return { providerId: store?.getItem(PICTURE_CHECK_PROVIDER_KEY) === 'claude-code' ? 'claude-code' : 'gemini' };
};

export const setPictureCheckSelection = (selection: PictureCheckSelection): PictureCheckSelection => {
  const next: PictureCheckSelection = selection.providerId === 'api' && selection.remoteProviderId && selection.modelId
    ? { providerId: 'api', remoteProviderId: selection.remoteProviderId, modelId: selection.modelId }
    : { providerId: selection.providerId === 'claude-code' ? 'claude-code' : 'gemini' };
  try {
    storage()?.setItem(PICTURE_CHECK_SELECTION_KEY, JSON.stringify(next));
    // The earlier key keeps the two non-hosted choices, for anything that still reads it.
    storage()?.setItem(PICTURE_CHECK_PROVIDER_KEY, next.providerId === 'claude-code' ? 'claude-code' : 'gemini');
  } catch { /* the choice just does not persist */ }
  emitModelChoiceChanged();
  return next;
};

export const getPictureCheckProvider = (): PictureCheckProvider => getPictureCheckSelection().providerId;

export const setPictureCheckProvider = (provider: PictureCheckProvider): PictureCheckProvider => setPictureCheckSelection({ providerId: provider }).providerId;

/** True when Picture checks is Claude Code. */
export const isPictureCheckViaClaude = () => getPictureCheckProvider() === 'claude-code';

/** True when Picture checks is anything but Gemini: the picture goes to the chosen connection and never to Gemini. */
export const isPictureCheckExternal = () => getPictureCheckProvider() !== 'gemini';

export const describePictureCheck = (selection: PictureCheckSelection = getPictureCheckSelection()): string => {
  if (selection.providerId === 'claude-code') return 'Claude Code';
  if (selection.providerId === 'api') return `${resolveTextTarget(selection.remoteProviderId || '')?.label || selection.remoteProviderId} · ${selection.modelId}`;
  return 'Gemini';
};

/** Whether the chosen non-Gemini connection can be used right now, and why not. Gemini is judged by its own key elsewhere. */
export const getPictureCheckAvailability = (selection: PictureCheckSelection = getPictureCheckSelection()): { available: boolean; reason: string } => {
  if (selection.providerId === 'claude-code') {
    const bridge = typeof window !== 'undefined' && typeof (window as any).electron?.localAgents?.generateText === 'function';
    return { available: bridge, reason: bridge ? '' : 'Checking pictures with Claude Code works in the desktop app only. Choose another model for Picture checks in Settings, AI providers, Models.' };
  }
  if (selection.providerId === 'api') {
    const remote = resolveTextTarget(selection.remoteProviderId || '');
    if (!remote) return { available: false, reason: `${selection.remoteProviderId} is not available any more. Choose another model for Picture checks in Settings, AI providers, Models.` };
    const ready = Boolean(remote.apiKey) || remote.local;
    return { available: ready, reason: ready ? '' : `Add an API key for ${remote.label} in Settings, AI providers.` };
  }
  return { available: true, reason: '' };
};

/** Claude reads pictures up to about 1568 px on the long side and 5 MB each; larger ones are shrunk first. */
export const CLAUDE_PICTURE_MAX_SIDE = 1568;

export const shrinkPictureForClaude = async (image: PictureCheckImage): Promise<PictureCheckImage> => {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return image;
  try {
    const element = new Image();
    const loaded = new Promise<void>((resolve, reject) => { element.onload = () => resolve(); element.onerror = () => reject(new Error('decode')); });
    element.src = `data:${image.mimeType || 'image/png'};base64,${image.base64}`;
    await loaded;
    const longSide = Math.max(element.naturalWidth, element.naturalHeight);
    if (!longSide || (longSide <= CLAUDE_PICTURE_MAX_SIDE && image.base64.length < 3_000_000)) return image;
    const scale = Math.min(1, CLAUDE_PICTURE_MAX_SIDE / longSide);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(element.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(element.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return image;
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    return { ...image, mimeType: 'image/jpeg', base64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
  } catch {
    return image;
  }
};

/** Ask Claude Code about one or more pictures and return its answer as text. Throws a sentence the user can read. */
export const askClaudeAboutPictures = async (
  prompt: string,
  images: PictureCheckImage[],
  options: { timeoutMs?: number } = {},
): Promise<string> => {
  const bridge = typeof window === 'undefined' ? null : (window as any).electron?.localAgents;
  if (!bridge || typeof bridge.generateText !== 'function') throw new Error('Checking pictures with Claude Code works in the desktop app only. Choose Gemini under Settings, AI providers, Models.');
  if (images.length === 0) throw new Error('There is no picture to check.');
  await assertAgentSignedIn('claude-code-agent');
  const shrunk = await Promise.all(images.map(shrinkPictureForClaude));
  const requestId = `picture-check-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  try {
    const { text } = await bridge.generateText({
      prompt,
      images: shrunk,
      requestId,
      agent: 'claude-code',
      timeoutMs: Math.min(600000, Math.max(30000, Number(options.timeoutMs) || 180000)),
    });
    return String(text || '');
  } catch (error) {
    // Electron prefixes errors from the main process with its own wording; show only the reason.
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, ''));
  }
};

/** The request one hosted provider gets for a picture question: the pictures as data addresses, then the question. Exported so a test can check the exact shape. */
export const buildHostedPictureRequest = (model: string, prompt: string, images: PictureCheckImage[]) => ({
  model,
  messages: [{
    role: 'user',
    content: [
      ...images.flatMap((image) => [
        ...(image.label ? [{ type: 'text', text: image.label }] : []),
        { type: 'image_url', image_url: { url: `data:${image.mimeType || 'image/png'};base64,${image.base64}` } },
      ]),
      { type: 'text', text: prompt },
    ],
  }],
});

/** Ask a hosted provider or saved endpoint (OpenAI chat shape) about one or more pictures. Its own address and key; no fallback. */
export const askHostedAboutPictures = async (
  selection: PictureCheckSelection,
  prompt: string,
  images: PictureCheckImage[],
  options: { timeoutMs?: number; http?: typeof localHttp } = {},
): Promise<string> => {
  if (images.length === 0) throw new Error('There is no picture to check.');
  const remote = resolveTextTarget(selection.remoteProviderId || '');
  if (!remote) throw new Error(`${selection.remoteProviderId} is not available any more. Choose another model for Picture checks in Settings, AI providers, Models.`);
  if (!remote.apiKey && !remote.local) throw new Error(`Add an API key for ${remote.label} in Settings, AI providers. The Studio did not switch this check to another provider.`);
  if (remote.json) throw new Error(`${remote.label} is a custom JSON endpoint, which cannot take pictures. Choose another model for Picture checks.`);
  const shrunk = await Promise.all(images.map(shrinkPictureForClaude));
  const http = options.http || localHttp;
  const result = await http(`${remote.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: remote.apiKey ? { Authorization: `Bearer ${remote.apiKey}` } : undefined,
    body: buildHostedPictureRequest(selection.modelId || '', prompt, shrunk),
    timeoutMs: Math.min(600000, Math.max(30000, Number(options.timeoutMs) || 180000)),
  });
  let data: any = null;
  try { data = JSON.parse(result.text || 'null'); } catch { /* handled below */ }
  if (!result.ok) {
    const reason = String(data?.error?.message || data?.message || result.text || `HTTP ${result.status}`).replace(remote.apiKey || '\u0000', '[key]').slice(0, 300);
    throw new Error(`${remote.label} (${selection.modelId}): ${reason}`);
  }
  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((part: any) => part?.text || '').join('') : '';
  if (!text.trim()) throw new Error(`${remote.label} (${selection.modelId}) answered with no text. Check that this model can read pictures.`);
  return text;
};

/** One picture question, sent to whatever Picture checks is set to (not Gemini): Claude Code or a hosted provider. */
export const askPictureCheck = async (prompt: string, images: PictureCheckImage[], options: { timeoutMs?: number } = {}): Promise<string> => {
  const selection = getPictureCheckSelection();
  if (selection.providerId === 'api') return askHostedAboutPictures(selection, prompt, images, options);
  return askClaudeAboutPictures(prompt, images, options);
};
