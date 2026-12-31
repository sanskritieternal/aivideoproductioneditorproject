/**
 * The work of the B-roll page as one store for the whole app, so a clip that is being made is not lost when the user opens another page. Everything outside
 * (network, models, files, the timeline) comes in through `deps`, so the tests use made-up services.
 */
import type { ClipWord } from '../clipping/clipTypes.ts';
import { planParts } from '../clipping/transcriptParts.ts';
import type { StudioToolContext } from '../mcp/toolModules.ts';
import type { MediaItem, StoryBible, TimelineClip } from '../types';
import { LINES_PER_ASK, buildIdeasPrompt, clipRange, linesFromScript, linesFromSubtitles, linesFromWords, placeBroll, readIdeas } from './brollLines.ts';
import { stockProvider, stockRecord } from './stockProviders.ts';
import type { BrollLine, Orientation, ShotIdea, StockProviderId, StockVideo } from './brollTypes.ts';

export type BrollDeps = {
  search: (provider: StockProviderId, words: string, orientation: Orientation) => Promise<StockVideo[]>;
  /** Fetches the file and gives its address on this computer. */
  fetchFile: (video: StockVideo, onProgress: (fraction: number) => void) => Promise<string>;
  hear: (media: MediaItem, range: { start: number; end: number }) => Promise<ClipWord[]>;
  askText: (prompt: string) => Promise<string>;
  makeVideo: (routeId: string, input: { prompt: string; seconds: number; orientation: Orientation }, onProgress: (message: string) => void) => Promise<{ item: MediaItem; model: string }>;
  /** Throws when the spending limit is reached. Called before each paid request. */
  spend: (what: 'hear' | 'text' | 'video', routeId?: string, items?: number) => void;
  startTask: (label: string) => { update: (patch: { message?: string; progress?: number }) => void; complete: (message?: string) => void; fail: (error: unknown) => void };
  now: () => string;
  newId: () => string;
  /** Goes up when another project is opened. */
  project?: () => number;
  /** An "add to the Media Bin" for the project open now, to be used when a long job ends. */
  keepMedia?: () => ((item: MediaItem) => void) | undefined;
};

export type BrollState = {
  provider: StockProviderId;
  orientation: Orientation;
  from: { kind: 'clip'; id: string } | { kind: 'script' } | null;
  lines: BrollLine[];
  ideas: Record<string, ShotIdea>;
  lineId: string;
  query: string;
  results: StockVideo[];
  /** What was searched last, so an empty result can be told from no search. */
  searched: string;
  busy: '' | 'hear' | 'ideas' | 'search' | 'place';
  progress: number;
  /** AI clips being made now. */
  making: Array<{ id: string; prompt: string; message: string }>;
  keepSound: boolean;
};

const START: BrollState = { provider: 'pexels', orientation: 'landscape', from: null, lines: [], ideas: {}, lineId: '', query: '', results: [], searched: '', busy: '', progress: 0, making: [], keepSound: false };

export const createBrollStore = (deps: BrollDeps) => {
  let state = START;
  let studio: StudioToolContext | null = null;
  let linesOf = deps.project?.() ?? 0;
  const heard = new Map<string, ClipWord[]>();
  const listeners = new Set<() => void>();
  const set = (patch: Partial<BrollState>) => { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); };
  const need = (): StudioToolContext => { if (!studio) throw new Error('Open a project first.'); return studio; };
  const during = async <T>(busy: BrollState['busy'], work: () => Promise<T>): Promise<T> => {
    if (state.busy) throw new Error('Wait until the running step is finished.');
    set({ busy, progress: 0 });
    try { return await work(); } finally { set({ busy: '', progress: 0 }); }
  };
  const clipAndMedia = (clipId: string): { clip: TimelineClip; media: MediaItem } => {
    const { timelineClips, mediaItems } = need().getState();
    const clip = timelineClips.find((entry) => entry.id === clipId);
    const media = clip && mediaItems.find((entry) => entry.id === clip.mediaId);
    if (!clip || !media || media.type === 'image') throw new Error('Choose a clip with sound from the timeline.');
    return { clip, media };
  };
  const heardKey = (clip: TimelineClip) => { const range = clipRange(clip); return `${clip.mediaId}|${range.start.toFixed(2)}|${range.end.toFixed(2)}`; };
  const setLines = (from: BrollState['from'], lines: BrollLine[]) => { set({ from, lines, ideas: {}, lineId: '' }); return lines; };
  const lineNow = () => state.lines.find((line) => line.id === state.lineId);

  const actions = {
    connect: (context: StudioToolContext | undefined) => {
      studio = context ?? null;
      // The lines and their timeline times belong to the project they were read from (audit F-0301).
      const now = deps.project?.() ?? 0;
      if (now === linesOf) return;
      linesOf = now;
      heard.clear();
      set({ from: null, lines: [], ideas: {}, lineId: '', results: [], searched: '' });
    },
    setSettings: (patch: Partial<Pick<BrollState, 'provider' | 'orientation' | 'query' | 'keepSound'>>) => {
      if (patch.provider) stockProvider(patch.provider);
      const changed = (patch.provider && patch.provider !== state.provider) || (patch.orientation && patch.orientation !== state.orientation);
      set({ ...patch, ...(changed ? { results: [], searched: '' } : {}) });
    },
    /** The words that are there already: the clip's subtitles or its saved word times. Gives false when the clip must be heard first. */
    useClip: (clipId: string): boolean => {
      const { clip, media } = clipAndMedia(clipId);
      const words = heard.get(heardKey(clip)) ?? (media.wordTimings?.length ? media.wordTimings : null);
      const lines = words ? linesFromWords(clip, words) : linesFromSubtitles(clip, need().getState().timelineClips);
      setLines({ kind: 'clip', id: clipId }, lines ?? []);
      return Boolean(lines);
    },
    useScript: () => {
      const script = (need().getState().extras.storyBible as StoryBible | undefined)?.script ?? '';
      const lines = linesFromScript(script);
      if (!lines.length) throw new Error('This project has no script yet.');
      setLines({ kind: 'script' }, lines);
    },
    hear: (clipId: string) => during('hear', async () => {
      const { clip, media } = clipAndMedia(clipId);
      const key = heardKey(clip);
      if (!heard.has(key)) { { const range = clipRange(clip); deps.spend('hear', undefined, planParts(range.end - range.start).length); } heard.set(key, await deps.hear(media, clipRange(clip))); }
      const lines = linesFromWords(clip, heard.get(key)!);
      setLines({ kind: 'clip', id: clipId }, lines);
      if (!lines.length) throw new Error('No speech was heard in this clip.');
    }),
    /** Asks for the lines that have no idea yet, so nothing is paid for twice. */
    suggest: () => during('ideas', async () => {
      const open = state.lines.filter((line) => !state.ideas[line.id]);
      if (!state.lines.length) throw new Error('Choose a clip or the script first.');
      if (!open.length) throw new Error('Every line has an idea already.');
      const lines = state.lines;
      for (let first = 0; first < open.length; first += LINES_PER_ASK) {
        const part = open.slice(first, first + LINES_PER_ASK);
        deps.spend('text');
        const ideas = readIdeas(await deps.askText(buildIdeasPrompt(part)), part);
        // The user may have chosen another text in the meantime.
        if (state.lines !== lines) return;
        set({ ideas: { ...state.ideas, ...Object.fromEntries(ideas.map((idea) => [idea.lineId, idea])) } });
      }
    }),
    select: (lineId: string) => {
      if (!state.lines.some((line) => line.id === lineId)) throw new Error('Unknown line.');
      set({ lineId, query: state.ideas[lineId]?.search ?? state.query });
    },
    search: (words?: string) => during('search', async () => {
      const query = (words ?? state.query).trim();
      set({ query, results: [], searched: '' });
      const { provider, orientation } = state;
      set({ results: await deps.search(provider, query, orientation), searched: query });
    }),
    /** Fetches the video and puts it above the main clip, at the chosen line or at the playhead. */
    place: (key: string) => during('place', async () => {
      const video = state.results.find((entry) => entry.key === key);
      if (!video) throw new Error('Unknown video. Search again.');
      const context = need();
      const line = lineNow();
      const at = { start: line?.start ?? context.getState().playheadPosition, seconds: line?.start !== undefined ? line.end! - line.start : 5, keepSound: state.keepSound };
      const url = await deps.fetchFile(video, (progress) => set({ progress }));
      let media = context.getState().mediaItems.find((item) => item.stockSource?.id === video.id && item.stockSource.source === stockProvider(video.provider).name);
      if (!media) {
        media = { id: `stock-${video.key}-${deps.newId()}`, name: video.name, type: 'video', url, source: 'upload', duration: video.seconds || undefined, stockSource: stockRecord(video, deps.now()) };
        context.actions.addMediaItem(media);
      }
      return actions.put(media, at);
    }),
    put: (media: MediaItem, at: { start: number; seconds: number; keepSound?: boolean }) => {
      const context = need();
      const { timelineClips, timelineTracks } = context.getState();
      const made = placeBroll(timelineClips, timelineTracks, media, at, deps.newId);
      if (made.tracks !== timelineTracks) context.actions.setTimelineTracks(made.tracks);
      context.actions.setTimelineClips(made.clips);
      context.actions.selectClip(made.clipId);
      return { clipId: made.clipId, trackId: made.trackId, start: made.start, end: made.end, mediaId: media.id, credit: media.stockSource };
    },
    /** Puts a clip that is in the project already above the main clip. */
    putAgain: (mediaId: string) => {
      const context = need();
      const media = context.getState().mediaItems.find((item) => item.id === mediaId && item.stockSource);
      if (!media) throw new Error('This clip is not in the project any more.');
      const line = lineNow();
      return actions.put(media, { start: line?.start ?? context.getState().playheadPosition, seconds: line?.start !== undefined ? line.end! - line.start : 5, keepSound: state.keepSound });
    },
    /** Makes a clip with a video model. It goes to the media bin and to the list on the page; the user puts it on the timeline. */
    make: async (routeId: string, prompt: string, seconds: number) => {
      const context = need();
      const wish = prompt.trim();
      if (!wish) throw new Error('Write what the clip should show.');
      deps.spend('video', routeId);
      const keep = deps.keepMedia?.();
      const id = deps.newId();
      const task = deps.startTask(`B-roll: ${wish.slice(0, 50)}`);
      set({ making: [...state.making, { id, prompt: wish, message: 'Started' }] });
      try {
        const { item, model } = await deps.makeVideo(routeId, { prompt: wish, seconds, orientation: state.orientation }, (message) => {
          task.update({ message });
          set({ making: state.making.map((entry) => (entry.id === id ? { ...entry, message } : entry)) });
        });
        const media: MediaItem = { ...item, name: wish.slice(0, 60), duration: item.duration || seconds, stockSource: { kind: 'ai', source: 'AI', id: item.id, author: model, licence: "The rules of the model's provider", address: '', addedAt: deps.now() } };
        if (keep) keep(media); else context.actions.addMediaItem(media);
        task.complete('The clip is in the media bin');
        return media;
      } catch (error) { task.fail(error); throw error; } finally { set({ making: state.making.filter((entry) => entry.id !== id) }); }
    },
  };
  return { getState: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, actions };
};
export type BrollStore = ReturnType<typeof createBrollStore>;
