/**
 * What can the editor make right now? The rules behind the Overview tab of Settings > AI providers (APP-429).
 *
 * Pure data in, plain facts out, so a test can read it: no browser, no storage. The modal passes in what it already
 * knows (which providers have a saved key, the endpoints, the chosen defaults) and shows the answer.
 *
 * A task is `ready` when its default can run, `partly` when something else could make it but the default cannot
 * (a key is missing, or the default is something this page cannot check), and `missing` when nothing can.
 */
import type { EndpointMedia } from './endpointMapping.ts';
import { VOICE_DEFAULT_CHOICES } from './voiceDefaults.ts';

export type AiTaskId = 'image' | 'video' | 'voice' | 'music' | 'subtitles' | 'text';
export type ReadinessStatus = 'ready' | 'partly' | 'missing';
export type SettingsTab = 'overview' | 'connect' | 'endpoints' | 'defaults' | 'models';

/** Registry provider ids that can do each task with a key. Order is the order they are listed in. */
export const TASK_PROVIDERS: Readonly<Record<AiTaskId, readonly string[]>> = {
  image: ['gemini', 'fal', 'replicate', 'xai', 'higgsfield', 'machgen'],
  video: ['gemini', 'fal', 'replicate', 'xai', 'higgsfield', 'machgen'],
  voice: ['elevenlabs', 'replicate'],
  music: ['replicate', 'sonauto', 'elevenlabs'],
  subtitles: ['gemini', 'elevenlabs', 'deepgram'],
  text: ['gemini', 'openai-api', 'anthropic', 'openrouter', 'deepseek', 'moonshot', 'zai', 'xai'],
};

export const TASK_LABELS: Readonly<Record<AiTaskId, string>> = {
  image: 'Images', video: 'Video', voice: 'Voice', music: 'Music', subtitles: 'Subtitles', text: 'Text',
};

export const TASK_ORDER: readonly AiTaskId[] = ['image', 'video', 'voice', 'music', 'subtitles', 'text'];

/** The endpoint kind that serves each task. */
const TASK_ENDPOINT_MEDIA: Readonly<Record<AiTaskId, EndpointMedia | null>> = {
  image: 'image', video: 'video', voice: 'audio', music: null, subtitles: null, text: 'text',
};

export type ReadinessEndpoint = { id: string; label: string; media: EndpointMedia };

export type ReadinessInput = {
  /** Registry provider ids that have a saved key (or are signed in). */
  configured: ReadonlySet<string>;
  endpoints: readonly ReadinessEndpoint[];
  /** The chosen defaults, as saved by Settings. */
  defaults: { image: string; video: string; voice: string; music: string };
  /** The subtitle transcription choice. */
  transcription: string;
  /** Can the production pipeline's chosen text connection run, and what is it called. */
  text: { available: boolean; label: string; reason?: string };
  /** Display names of registry providers, by id. */
  providerLabels: Readonly<Record<string, string>>;
};

export type TaskReadiness = {
  id: AiTaskId;
  label: string;
  status: ReadinessStatus;
  /** One line under the tile title. */
  headline: string;
  /** What the default is, in words. */
  defaultLabel: string;
  connected: { id: string; label: string }[];
  notConnected: { id: string; label: string }[];
  endpoints: { id: string; label: string }[];
  /** Set when the task needs the owner to do something. */
  attention?: string;
  /** Where the fix is. */
  fixTab: SettingsTab;
};

/** Why a task needs a key, in plain words. Shown instead of a recommendation. */
const WHY_KEY: Readonly<Record<AiTaskId, string>> = {
  image: 'pictures are drawn by an outside AI service, which charges your own account',
  video: 'clips are made by an outside AI service, which charges your own account',
  voice: 'spoken lines are made by an outside voice service (the free Edge, Windows and offline voices on the Voice page need no key)',
  music: 'music is made by an outside AI service',
  subtitles: 'turning speech into text is done by an outside service (Whisper on this computer needs no key)',
  text: 'the script, prompts and assistant run on a language model',
};

const labelOf = (input: ReadinessInput, id: string): string => input.providerLabels[id] || id;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Which provider the default needs a key from, or null when it needs none or cannot be told. */
const defaultNeed = (task: AiTaskId, input: ReadinessInput): { providerId?: string; label: string; unchecked?: string; custom?: boolean; any?: boolean } => {
  const { defaults } = input;
  if (task === 'image' || task === 'video') {
    const value = defaults[task];
    if (value === 'auto') return { label: 'Automatic', any: true };
    if (value === 'custom') return { label: 'Your own endpoint', custom: true };
    if (value === 'local') return { label: 'Local ComfyUI', unchecked: 'Local ComfyUI is set up on the Local AI page; this page cannot tell if it is running.' };
    return { providerId: value, label: labelOf(input, value) };
  }
  if (task === 'voice') {
    if (defaults.voice === 'custom') return { label: 'Your voice endpoint', custom: true };
    if (defaults.voice === 'minimax') return { providerId: 'replicate', label: 'MiniMax voice (Replicate key)' };
    const engine = VOICE_DEFAULT_CHOICES.find((choice) => choice.id === defaults.voice);
    if (defaults.voice === 'sarvam') return { providerId: 'sarvam', label: 'Sarvam voice' };
    // A Voice-page engine that needs no key here (Edge, Windows, offline) or whose key lives on the Voice page (Azure) cannot be checked from Settings.
    if (engine && engine.id !== 'elevenlabs' && engine.id !== 'gemini') return { label: engine.label, unchecked: engine.note || 'This engine is set up on the Voice page; this page cannot tell if it is.' };
    if (engine?.id === 'gemini') return { providerId: 'gemini', label: engine.label };
    return { providerId: 'elevenlabs', label: labelOf(input, 'elevenlabs') };
  }
  if (task === 'music') {
    if (defaults.music === 'eleven-music') return { providerId: 'elevenlabs', label: 'Eleven Music' };
    return defaults.music === 'sonauto-v3'
      ? { providerId: 'sonauto', label: 'Sonauto v3' }
      : { providerId: 'replicate', label: 'Lyria 2 (Replicate key)' };
  }
  if (task === 'subtitles') {
    switch (input.transcription) {
      case 'elevenlabs-scribe-v3': return { providerId: 'elevenlabs', label: 'ElevenLabs Scribe v3' };
      case 'deepgram': return { providerId: 'deepgram', label: 'Deepgram Nova-3' };
      case 'local-whisper': return { label: 'Whisper on this computer', unchecked: 'The offline model is installed on the Voice page; this page cannot tell if it is.' };
      default: return { providerId: 'gemini', label: 'Gemini Flash' };
    }
  }
  return { label: input.text.label };
};

const readTask = (task: AiTaskId, input: ReadinessInput): TaskReadiness => {
  const label = TASK_LABELS[task];
  const ids = TASK_PROVIDERS[task];
  const connected = ids.filter((id) => input.configured.has(id)).map((id) => ({ id, label: labelOf(input, id) }));
  const notConnected = ids.filter((id) => !input.configured.has(id)).map((id) => ({ id, label: labelOf(input, id) }));
  const media = TASK_ENDPOINT_MEDIA[task];
  const endpoints = media ? input.endpoints.filter((endpoint) => endpoint.media === media).map(({ id, label: name }) => ({ id, label: name })) : [];
  const need = defaultNeed(task, input);
  const base = { id: task, label, connected, notConnected, endpoints, defaultLabel: need.label };
  const anything = connected.length + endpoints.length > 0;

  if (task === 'text') {
    if (input.text.available) return { ...base, status: 'ready', headline: input.text.label, fixTab: 'defaults' };
    if (anything) return { ...base, status: 'partly', headline: `${input.text.label} cannot run`, attention: `Text: ${input.text.reason || 'the chosen connection cannot run'} Another text provider is connected; choose it under Agents.`, fixTab: 'connect' };
    return { ...base, status: 'missing', headline: 'No key yet', attention: 'Text cannot run yet: the script, prompts and assistant run on a language model. A Gemini key, Codex, Claude Code or a local model all work.', fixTab: 'connect' };
  }

  let ready = false;
  if (need.any) ready = anything;
  else if (need.custom) ready = endpoints.length > 0;
  else if (need.providerId) ready = input.configured.has(need.providerId);
  else if (need.unchecked) ready = true;

  if (ready) {
    const others = need.providerId ? Math.max(0, connected.length - 1) : connected.length;
    const spare = [others ? `${others} more ready` : '', endpoints.length && !need.custom ? plural(endpoints.length, 'endpoint', 'endpoints') : ''].filter(Boolean).join(', ');
    return { ...base, status: 'ready', headline: `${need.label}${need.unchecked ? ' (not checked)' : ''}${spare ? ` · ${spare}` : ''}`, fixTab: 'defaults' };
  }
  if (anything) {
    const names = [...connected.map((c) => c.label), ...endpoints.map((e) => e.label)].slice(0, 3).join(', ');
    return {
      ...base, status: 'partly', headline: `Default ${need.label} is not connected`,
      attention: `${label}: the default is ${need.label}, which has no key. ${names} can make it; pick one under Defaults.`,
      fixTab: 'defaults',
    };
  }
  return {
    ...base, status: 'missing', headline: 'Nothing connected',
    attention: `${label} cannot be made yet: ${WHY_KEY[task]}. It needs a key from ${notConnected.slice(0, 2).map((p) => p.label).join(' or ') || 'a provider'}, or an endpoint of your own.`,
    fixTab: 'connect',
  };
};

export const buildAiReadiness = (input: ReadinessInput): TaskReadiness[] => TASK_ORDER.map((task) => readTask(task, input));

/**
 * The lines for the "needs attention" box, most urgent first (nothing connected before a wrong default).
 * When three or more tasks have nothing at all, one line stands for them: six copies of "add a key" is noise.
 */
export const attentionLines = (tasks: readonly TaskReadiness[]): { task: AiTaskId | 'many'; text: string; fixTab: SettingsTab }[] => {
  const withNote = tasks.filter((task) => task.attention);
  const missing = withNote.filter((task) => task.status === 'missing');
  const rest = withNote.filter((task) => task.status !== 'missing').map((task) => ({ task: task.id as AiTaskId | 'many', text: task.attention!, fixTab: task.fixTab }));
  if (missing.length >= 3) {
    const names = missing.map((task) => task.label.toLowerCase());
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    return [{ task: 'many', text: `Nothing is connected for ${list}. Each of these is made by an outside AI service, so it needs a key from a provider that offers it, or an endpoint of your own.`, fixTab: 'connect' }, ...rest];
  }
  return [...missing.map((task) => ({ task: task.id as AiTaskId | 'many', text: task.attention!, fixTab: task.fixTab })), ...rest];
};

export type SearchHit = { kind: 'task' | 'provider' | 'endpoint'; id: string; title: string; detail: string; status?: string; tab: SettingsTab };

export type SearchableCard = { id: string; providerId?: string; label: string; usedFor: string };

/** Find a task, provider or endpoint by any word of its name or what it is used for. */
export const searchSettings = (
  query: string,
  tasks: readonly TaskReadiness[],
  cards: readonly SearchableCard[],
  endpoints: readonly ReadinessEndpoint[],
  configured: ReadonlySet<string>,
): SearchHit[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const hits: SearchHit[] = [];
  for (const task of tasks) {
    if (matches(`${task.label} ${task.defaultLabel}`)) hits.push({ kind: 'task', id: task.id, title: task.label, detail: task.headline, status: task.status, tab: 'overview' });
  }
  for (const card of cards) {
    if (matches(`${card.label} ${card.usedFor} ${card.providerId || ''}`)) {
      const on = card.providerId ? configured.has(card.providerId) : false;
      hits.push({ kind: 'provider', id: card.id, title: card.label, detail: card.usedFor, status: on ? 'connected' : 'no key', tab: 'connect' });
    }
  }
  for (const endpoint of endpoints) {
    if (matches(`${endpoint.label} ${endpoint.media === 'audio' ? 'voice' : endpoint.media} endpoint`)) {
      hits.push({ kind: 'endpoint', id: endpoint.id, title: endpoint.label, detail: `Your ${endpoint.media === 'audio' ? 'voice' : endpoint.media} endpoint`, tab: 'endpoints' });
    }
  }
  return hits;
};
