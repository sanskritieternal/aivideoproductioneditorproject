/**
 * The real services behind the AI Clipping page, and the one store the whole app shares (so a run goes on while the user is on another page).
 * Every request that can cost money passes the spending limits here; what is free (this computer, a signed-in agent, a local server) does not count.
 */
import { analyzeImages, generateTextWithGemini3Pro } from '../services/geminiService';
import { getGoogleModelProvider } from '../services/googleModelProvider';
import { PIPELINE_TEXT_PROVIDERS, assertAgentSignedIn, describePipelineTextSelection, getPipelineTextAvailability, getResolvedPipelineTextSelection } from '../services/pipelineTextService';
import type { PriceAsk } from '../services/priceLine';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { startTask } from '../services/taskCenter';
import { DEEPGRAM_MODEL_ID, ELEVENLABS_SCRIBE_MODEL_ID, getTranscriptionProvider, transcribeAudioWithSelectedProvider } from '../services/transcriptionService';
import { IMAGE_MODEL_FLASH, readImageRoute } from '../analysisTools/routes';
import { createClippingStore, type ClippingDeps } from './clippingStore';

const NEEDS_DESKTOP = 'AI Clipping reads and writes video files, so it works in the desktop app only.';
const bridge = () => { const clipping = window.electron?.clipping; if (!clipping) throw new Error(NEEDS_DESKTOP); return clipping; };
const tools = () => { const analysis = window.electron?.analysisTools; if (!analysis) throw new Error(NEEDS_DESKTOP); return analysis; };
export const hasClippingBridge = (): boolean => typeof window !== 'undefined' && Boolean(window.electron?.clipping && window.electron?.analysisTools);
const failed = (error: string | undefined, fallback: string) => new Error(error || fallback);

export type ServiceRoute = { label: string; free: boolean; ready: boolean; reason: string; price: PriceAsk; provider: string };

/** Who turns the sound into words now, and what that costs. */
export const hearingRoute = (minutes: number): ServiceRoute => {
  const provider = getTranscriptionProvider();
  if (provider === 'local-whisper') return { label: 'Whisper on this computer', free: true, ready: true, reason: '', provider: 'local', price: { free: 'Free: it runs on this computer. An hour can take a long time.' } };
  const [label, price, model] = provider === 'elevenlabs-scribe-v3' ? ['ElevenLabs Scribe', 'elevenlabs', ELEVENLABS_SCRIBE_MODEL_ID] as const
    : provider === 'deepgram' ? ['Deepgram', 'deepgram', DEEPGRAM_MODEL_ID] as const : ['Gemini', 'gemini', IMAGE_MODEL_FLASH] as const;
  return { label, free: false, ready: true, reason: '', provider: price, price: { provider: price, kind: 'audio', model, units: minutes } };
};

/** Who chooses the moments: the text model from Settings. */
export const textRoute = (): ServiceRoute => {
  if (getGoogleModelProvider() === 'replicate') return { label: 'Gemini through Replicate', free: false, ready: true, reason: '', provider: 'replicate', price: { provider: 'replicate', kind: 'other', model: 'gemini-3.1-pro' } };
  const { selection } = getResolvedPipelineTextSelection();
  const provider = PIPELINE_TEXT_PROVIDERS.find((entry) => entry.id === selection.providerId)!;
  const { available, reason } = getPipelineTextAvailability(selection);
  const free = provider.connectionType !== 'api-key';
  return { label: describePipelineTextSelection(selection).split(' · ').slice(0, 2).join(' · '), free, ready: available, reason, provider: free ? 'local' : 'gemini', price: free ? { free: provider.billingNote } : { provider: 'gemini', kind: 'other', model: 'gemini-3.1-pro-preview' } };
};

/** Who looks at the pictures for the speaker: the picture model from Settings. */
export const pictureRoute = (): ServiceRoute => {
  const route = readImageRoute();
  const free = route.kind === 'claude-code' || route.kind === 'local';
  return { label: route.label, free, ready: route.ready, reason: route.reason, provider: free ? 'local' : 'gemini', price: free ? { free: route.kind === 'local' ? 'Free: a model on this computer.' : 'Uses your Claude Code sign-in and its limits.' } : { provider: 'gemini', kind: 'analysis', model: IMAGE_MODEL_FLASH } };
};

let runItems = 0;
let count = 0;

const deps: ClippingDeps = {
  audioPart: async (part) => {
    const answer = await bridge().audioPart(part);
    if (!answer.ok || !answer.base64) throw failed(answer.error, 'The sound could not be read from the video.');
    return { base64: answer.base64, mimeType: answer.mimeType || 'audio/flac' };
  },
  transcribe: (audio) => transcribeAudioWithSelectedProvider(audio),
  // The model on this computer uses all its power for one part; a service answers three at once.
  transcribeAtOnce: () => (getTranscriptionProvider() === 'local-whisper' ? 1 : 3),
  askText: async (prompt) => {
    const route = textRoute();
    if (!route.ready) throw failed(route.reason, 'Choose a text model in Settings.');
    return generateTextWithGemini3Pro(prompt);
  },
  readPictures: async (prompt, pictures) => {
    const route = readImageRoute();
    if (!route.ready) throw failed(route.reason, 'Choose a model for picture checks in Settings.');
    if (route.kind === 'claude-code') await assertAgentSignedIn('claude-code-agent');
    return analyzeImages(prompt, pictures);
  },
  extractFrames: async (filePath, times, maxWidth) => (await tools().extractFrames({ filePath, times, maxWidth })).frames,
  detectCuts: async (filePath, jobId) => {
    const answer = await tools().detectCuts({ filePath, jobId });
    if (!answer.ok) throw failed(answer.error, answer.canceled ? 'Stopped.' : 'The video could not be read.');
    return answer.cuts ?? [];
  },
  cancelCuts: (jobId) => { void tools().cancel({ jobId }); },
  chooseFolder: async () => {
    const answer = await bridge().chooseFolder();
    if (!answer.ok && !answer.canceled) throw failed(answer.error, 'The folder could not be opened.');
    return answer.folder ?? null;
  },
  exportClip: async (payload, onProgress) => {
    const off = bridge().onProgress((data) => { if (data.jobId === payload.jobId) onProgress(data.fraction); });
    try {
      const answer = await bridge().exportClip(payload);
      if (!answer.ok || !answer.path) throw failed(answer.error, answer.canceled ? 'Stopped.' : 'The clip could not be written.');
      return { path: answer.path, seconds: answer.seconds ?? 0 };
    } finally { off(); }
  },
  cancelExport: (jobId) => { void bridge().cancel({ jobId }); },
  drafts: {
    list: async () => (hasClippingBridge() ? (await bridge().drafts({ action: 'list' })).drafts ?? [] : []),
    save: async (draft) => { const answer = await bridge().drafts({ action: 'save', draft }); if (!answer.ok) throw failed(answer.error, 'it could not be written'); },
    read: async (id) => (await bridge().drafts({ action: 'read', id })).draft ?? null,
    remove: async (id) => { const answer = await bridge().drafts({ action: 'remove', id }); if (!answer.ok) throw failed(answer.error, 'It could not be deleted.'); },
  },
  spend: (what) => {
    const route = what === 'transcription' ? hearingRoute(0) : what === 'text' ? textRoute() : pictureRoute();
    if (route.free) return;
    const decision = checkSpend({ items: 1, provider: route.provider, runItems });
    if (!decision.ok) throw new Error(decision.reason);
    recordSpend({ items: 1, provider: route.provider });
    runItems += 1;
  },
  startTask: ({ label, kind, cancel }) => { runItems = 0; return startTask({ label, kind, cancel, cancelLabel: 'Stop' }); },
  newId: () => `${Date.now().toString(36)}-${(count += 1)}-${Math.random().toString(36).slice(2, 8)}`,
};

let store: ReturnType<typeof createClippingStore> | null = null;
export const clippingStore = () => { store ??= createClippingStore(deps); return store; };

/** A small copy of one clip, for a file the page cannot play itself. */
export const previewBlob = async (filePath: string, start: number, end: number): Promise<Blob> => {
  const answer = await bridge().preview({ filePath, start, end });
  if (!answer.ok || !answer.bytes) throw failed(answer.error, 'The video could not be shown.');
  return new Blob([new Uint8Array(answer.bytes)], { type: answer.mimeType || 'video/mp4' });
};
