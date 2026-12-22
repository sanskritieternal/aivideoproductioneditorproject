/** One store for the whole app: the drafts (kept on this computer, one per project) and the uploads, so an upload goes on while the user is on another page. */
import { useSyncExternalStore } from 'react';
import { startTask, type TaskHandle } from '../services/taskCenter.ts';
import { emptyDraft, uploadPercent } from './youtubeDraft.ts';
import type { YouTubeBridge, YouTubeDraft, YouTubeUpload } from './youtubeTypes.ts';

const DRAFTS_KEY = 'youtube_drafts_v1';
const MOST_DRAFTS = 20;
type State = { uploads: YouTubeUpload[]; drafts: Record<string, YouTubeDraft> };

const readDrafts = (): Record<string, YouTubeDraft> => {
  try { const data = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}'); return data && typeof data === 'object' ? data : {}; } catch { return {}; }
};
let state: State = { uploads: [], drafts: {} };
let loaded = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); };
export const youtubeBridge = (): YouTubeBridge | null => (typeof window !== 'undefined' && window.electron?.youtube) || null;
const tasks = new Map<string, TaskHandle>();

const follow = (upload: YouTubeUpload) => {
  set({ uploads: state.uploads.some((entry) => entry.id === upload.id) ? state.uploads.map((entry) => (entry.id === upload.id ? upload : entry)) : [upload, ...state.uploads] });
  let task = tasks.get(upload.id);
  if (upload.status === 'uploading') {
    if (!task) { task = startTask({ label: `YouTube: ${upload.title}`, kind: 'upload', cancelLabel: 'Stop', cancel: () => { void youtubeBridge()?.stop({ id: upload.id }); } }); tasks.set(upload.id, task); }
    task.update({ progress: uploadPercent(upload) / 100, message: `${uploadPercent(upload)}% sent` });
  } else if (task) {
    tasks.delete(upload.id);
    if (upload.status === 'done') task.complete('On YouTube, as private'); else if (upload.status === 'stopped') task.cancel(); else task.fail(new Error(upload.error));
  }
};

const ensure = () => {
  if (loaded) return;
  loaded = true;
  state = { ...state, drafts: readDrafts() };
  const bridge = youtubeBridge();
  if (!bridge) return;
  bridge.onProgress(follow);
  void bridge.list().then((answer) => { if (answer.ok && answer.uploads) set({ uploads: [...state.uploads, ...answer.uploads.filter((upload) => !state.uploads.some((entry) => entry.id === upload.id))] }); }).catch(() => undefined);
};

export const getYouTubeState = (): State => { ensure(); return state; };
export const useYouTube = (): State => useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, getYouTubeState, getYouTubeState);

export const setDraft = (project: string, draft: YouTubeDraft | null): void => {
  ensure();
  const { [project]: _old, ...others } = state.drafts;
  // The newest draft is last; only the last few are kept.
  const drafts = Object.fromEntries([...Object.entries(others), ...(draft ? [[project, draft] as const] : [])].slice(-MOST_DRAFTS));
  set({ drafts });
  try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts)); } catch { /* storage full: the draft stays until the app closes */ }
};
export const patchDraft = (project: string, patch: Partial<YouTubeDraft>, start: YouTubeDraft = emptyDraft()): YouTubeDraft => {
  const next = { ...(getYouTubeState().drafts[project] ?? start), ...patch };
  setDraft(project, next);
  return next;
};

/** Runs one request to the main process. A "no" in the dialog is not an error. */
const ask = async (work: (bridge: YouTubeBridge) => ReturnType<YouTubeBridge['stop']>): Promise<{ canceled: boolean }> => {
  const bridge = youtubeBridge();
  if (!bridge) throw new Error('Uploading to YouTube needs the desktop app.');
  const answer = await work(bridge);
  if (!answer.ok && answer.error) throw new Error(answer.error);
  if (answer.upload) follow(answer.upload);
  return { canceled: Boolean(answer.canceled) };
};
export const youtubeActions = {
  /** The main process shows the confirmation. It is called by the button only: there is no agent tool for it. */
  start: (project: string, draft: YouTubeDraft) => ask((bridge) => bridge.start({ ...draft, projectPath: project })),
  resume: (id: string) => ask((bridge) => bridge.resume({ id })),
  stop: (id: string) => ask((bridge) => bridge.stop({ id })),
  remove: async (id: string) => { await ask((bridge) => bridge.remove({ id })); set({ uploads: state.uploads.filter((entry) => entry.id !== id) }); },
};
