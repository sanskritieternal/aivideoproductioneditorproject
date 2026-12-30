/** The real services behind the Music Video page, and the one store the page and the agent tools share. */
import { getDraftProject } from '../services/pageDrafts';
import { textRoute } from '../clipping/clippingApp';
import { decodeInPage } from '../editSound/mediaSound';
import { generateTextWithGemini3Pro } from '../services/geminiService';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { startTask } from '../services/taskCenter';
import { hearClipWithServices } from '../transcriptEdit/hearApp';
import type { MediaItem } from '../types';
import { getVideoDuration } from '../utils/helpers';
import { timelineFps } from '../utils/timecode';
import { createMusicVideoStore, type MusicVideoStore } from './musicVideoStore';

const DRAFT_KEY = 'music_video_draft_v1';
let count = 0;
const newId = () => `${Date.now().toString(36)}-${(count += 1)}-${Math.random().toString(36).slice(2, 7)}`;

/** The clear picture that text clips stand on (the same kind the title tool makes). */
const titleMedia = (name: string, seconds: number): MediaItem => {
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  canvas.getContext('2d');
  return { id: `text-overlay-${newId()}`, name, type: 'image', url: canvas.toDataURL('image/png'), source: 'generated', duration: seconds, generatedBy: 'Music Video' };
};

let store: MusicVideoStore | null = null;
export const musicVideoStore = (): MusicVideoStore => {
  store ??= createMusicVideoStore({
    decode: decodeInPage,
    hear: (media, seconds, onStatus) => hearClipWithServices(media, { from: 0, to: seconds }, onStatus),
    ask: async (prompt) => {
      const route = textRoute();
      if (!route.ready) throw new Error(route.reason || 'Choose a text model in Settings.');
      if (!route.free) {
        const decision = checkSpend({ items: 1, provider: route.provider });
        if (!decision.ok) throw new Error(decision.reason);
        recordSpend({ items: 1, provider: route.provider });
      }
      return generateTextWithGemini3Pro(prompt);
    },
    // Each shot is counted by the storyboard itself when it starts; this only refuses a batch that cannot fit in the limits.
    spendProblem: (items, provider) => { const decision = checkSpend({ items, provider }); return decision.ok ? '' : decision.reason; },
    videoSeconds: getVideoDuration,
    titleMedia,
    startTask: (label, cancel) => startTask({ label, kind: 'agent', cancel, cancelLabel: 'Stop' }),
    // One draft per project. The one kept before this was for the whole computer; it is only taken over by the
    // project that holds its song (the store checks that).
    drafts: {
      read: (project) => localStorage.getItem(`${DRAFT_KEY}:${project}`) ?? localStorage.getItem(DRAFT_KEY),
      write: (text, project) => { if (text) localStorage.setItem(`${DRAFT_KEY}:${project}`, text); else localStorage.removeItem(`${DRAFT_KEY}:${project}`); },
    },
    project: getDraftProject,
    fps: timelineFps,
    newId,
  });
  return store;
};
